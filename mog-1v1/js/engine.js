// MediaPipe Face + Hand Landmarker (VIDEO mode) from @mediapipe/tasks-vision on jsDelivr.
// Models are hosted with the app (models/*.task). GPU delegate first, CPU fallback
// (also at run time when the GPU throws). "?cpu=1" in the URL forces the CPU.

export const MP_VERSION = '0.10.21';
const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}`;

let vision = null; // module
let fileset = null;

async function loadVision() {
  if (!vision) vision = await import(/* webpackIgnore: true */ `${CDN}/vision_bundle.mjs`);
  if (!fileset) fileset = await vision.FilesetResolver.forVisionTasks(`${CDN}/wasm`);
  return vision;
}

const forceCpu = () => { try { return new URLSearchParams(location.search).get('cpu') === '1'; } catch (e) { return false; } };

class Engine {
  constructor(kind) { this.kind = kind; this.lm = null; this.usingGpu = false; this.lastTs = 0; this.failedGpu = false; }

  options(delegate) {
    const base = { modelAssetPath: this.kind === 'face' ? 'models/face_landmarker.task' : 'models/hand_landmarker.task', delegate };
    if (this.kind === 'face') {
      return { baseOptions: base, runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true,
        minFaceDetectionConfidence: 0.3, minFacePresenceConfidence: 0.3, minTrackingConfidence: 0.3 };
    }
    return { baseOptions: base, runningMode: 'VIDEO', numHands: 2,
      minHandDetectionConfidence: 0.4, minHandPresenceConfidence: 0.4, minTrackingConfidence: 0.4 };
  }

  async create(delegate) {
    const v = await loadVision();
    const Cls = this.kind === 'face' ? v.FaceLandmarker : v.HandLandmarker;
    return Cls.createFromOptions(fileset, this.options(delegate));
  }

  async init() {
    if (!forceCpu()) {
      try { this.lm = await this.create('GPU'); this.usingGpu = true; console.info(`[mog] ${this.kind} engine ready (GPU)`); return this; } catch (e) {
        console.warn(`[mog] ${this.kind} GPU failed, using CPU`, e);
      }
    }
    this.lm = await this.create('CPU');
    this.usingGpu = false;
    console.info(`[mog] ${this.kind} engine ready (CPU)`);
    return this;
  }

  ts() { const t = Math.max(Math.floor(performance.now()), this.lastTs + 1); this.lastTs = t; return t; }

  /** GPU broke at run time: switch to CPU once (async; frames are skipped meanwhile). */
  fallback(e) {
    if (!this.usingGpu || this.failedGpu) throw e;
    console.warn(`[mog] ${this.kind} GPU detect failed, switching to CPU`, e);
    this.failedGpu = true;
    const old = this.lm; this.lm = null;
    try { old?.close(); } catch (x) { /* ignore */ }
    this.create('CPU').then((lm) => { this.lm = lm; this.usingGpu = false; this.lastTs = 0; })
      .catch((x) => console.error('[mog] CPU fallback failed', x));
  }
}

export class FaceEngine extends Engine {
  constructor() { super('face'); }
  /** One face in pixels of the source: {pts:[{x,y}], blend:{name:score}} or null. */
  detect(src, w, h) {
    if (!this.lm) return null;
    let res;
    try { res = this.lm.detectForVideo(src, this.ts()); } catch (e) { this.fallback(e); return null; }
    const face = res.faceLandmarks?.[0];
    if (!face) return null;
    const pts = new Array(face.length);
    for (let i = 0; i < face.length; i++) pts[i] = { x: face[i].x * w, y: face[i].y * h };
    const blend = {};
    const cats = res.faceBlendshapes?.[0]?.categories;
    if (cats) for (const c of cats) blend[c.categoryName] = c.score;
    return { pts, blend };
  }
}

export class HandEngine extends Engine {
  constructor() { super('hand'); }
  /** Hands in pixels of the source: [{pts, isRight}]. */
  detect(src, w, h) {
    if (!this.lm) return [];
    let res;
    try { res = this.lm.detectForVideo(src, this.ts()); } catch (e) { this.fallback(e); return []; }
    const out = [];
    const all = res.landmarks || [];
    const sides = res.handedness || res.handednesses || [];
    for (let i = 0; i < all.length; i++) {
      const lm = all[i];
      if (lm.length < 21) continue;
      const right = String(sides[i]?.[0]?.categoryName || '').toLowerCase() === 'right';
      out.push({ pts: lm.map((p) => ({ x: p.x * w, y: p.y * h })), isRight: right });
    }
    return out;
  }
}

let facePromise = null, handPromise = null;
/** Starts loading once; resolves to the FaceEngine. */
export function loadFace() { if (!facePromise) facePromise = new FaceEngine().init(); return facePromise; }
/** Hands load after the face (game works without them). */
export function loadHands() {
  if (!handPromise) handPromise = loadFace().then(() => new HandEngine().init()).catch((e) => { console.error('[mog] hand model', e); return null; });
  return handPromise;
}
/** Retry after a failure. */
export function resetEngines() { facePromise = null; handPromise = null; vision = null; fileset = null; }
