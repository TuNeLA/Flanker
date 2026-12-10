// The camera screen (port of MainActivity.kt): solo training and local 1v1 on one phone.
// iPhone runs one camera at a time, so the local 1v1 is turn-based: the back camera scans Them,
// the front camera scans You (mirrored), switching every turn (old track stopped, new one started).

import * as S from './scoring.js';
import { Tracker, Move, MOVES, blendFrom } from './moves.js';
import { comboTier } from './combo.js';
import * as Hype from './hype.js';
import * as Lines from './lines.js';
import { StickyLine } from './lines.js';
import * as Roasts from './roasts.js';
import { Overlay, TURN_NONE, TURN_OWNER, TURN_WAIT } from './overlay.js';
import { t, arr, f1, sf1, sf2 } from './i18n.js';
import { Tn } from './tokens.js';
import { h, btn, bar, face, showSheet, closeSheet, scroller, pops, toast } from './ui.js';
import * as Engine from './engine.js';
import * as Camera from './camera.js';
import * as Audio from './audio.js';
import { DEFAULT as SONG_DEFAULT, SONGS, songName } from './songs.js';
import { Players, soloHistory, pushSolo } from './players.js';
import { songPicker, openTopList, playerFace } from './sheets.js';
import * as Share from './share.js';
import { Mode, battle } from './progress.js';
import { awardsToPops, progressStore } from './app-state.js';

const ROUND_MS_DUAL = 10000;
const ROUNDS = 3;
const TURNS = ROUNDS * 2;
const TURN_MS = 8000;
const TURN_MAX_WALL_MS = 16000;
const INTRO_MS = 4000;
const TURN_SONG_MS = 2000;
const HAND_KEEP_MS = 400;
const MAX_WALL_MS = 25000;
const MIN_SAMPLES = 8;
const MATCH_DISTANCE = 0.12;

const State = { IDLE: 'IDLE', BATTLE: 'BATTLE', RESULT: 'RESULT' };
const Phase = { SOLO: 'SOLO', INTRO_THEM: 'INTRO_THEM', INTRO_YOU: 'INTRO_YOU', TURN: 'TURN' };

function safeInsets() {
  const probe = h('div', { style: { position: 'fixed', left: '0', top: '0', width: '1px', visibility: 'hidden',
    paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' } });
  document.body.append(probe);
  const cs = getComputedStyle(probe);
  const top = parseFloat(cs.paddingTop) || 0, bottom = parseFloat(cs.paddingBottom) || 0;
  probe.remove();
  return { top: Math.max(top, 8), bottom: Math.max(bottom, 8) };
}

/** One person: one camera half. */
class Side {
  constructor(isThem, half) {
    this.isThem = isThem;
    this.half = half;
    this.video = half.querySelector('video');
    this.ov = new Overlay(half.querySelector('canvas'), isThem);
    this.mirror = !isThem;
    this.dark = false; this.lumaTick = 0;
    this.lightLine = new StickyLine('BAD_LIGHT');
    this.noFaceLine = new StickyLine('NO_FACE');
    this.prevPts = null; this.prevTs = 0; this.handTick = 0; this.lastHands = []; this.lastHandsTs = 0;
    this.live = new S.LiveScore();
    this.moves = new Tracker();
    this.recent = [];
    this.bestCanvas = document.createElement('canvas');
    this.player = null; this.song = SONG_DEFAULT; this.displayName = '';
    this.frozen = false;
    this.resetRoundData();
  }

  resetRoundData() {
    this.best = null; this.bestPts = null; this.bestOverall = -1;
    this.frames = []; this.history = []; this.collecting = false;
    this.finalScore = 0; this.geoScore = 0; this.summary = null; this.sig = null;
    this.roundGeo = new Array(ROUNDS).fill(NaN); this.roundMoves = new Array(ROUNDS).fill(0); this.turnHistStart = 0;
    this.validNow = false; this.faceNow = false;
  }

  resetRound() {
    this.unfreeze();
    this.resetRoundData();
    this.moves.resetRound();
    this.ov.setResult(null); this.ov.setScanning(false); this.ov.setMoves(0);
    this.ov.setIntro(null); this.ov.setTurn(TURN_NONE, null); this.ov.setCombo(0, 0);
  }

  /** New live camera feed. keepMoves keeps the move points + neutral face (camera switch inside a battle). */
  resetLive(keepMoves = false) {
    this.live.reset(); this.recent = []; this.validNow = false; this.faceNow = false;
    this.prevPts = null;
    if (!keepMoves) this.moves.reset();
    this.ov.setLive(null, null, null, null);
    this.ov.setHands(null);
  }

  freeze() {
    if (!this.best) return;
    this.frozen = true;
    this.ov.freeze = this.best;
    this.ov.setFace(this.bestPts, this.best.width, this.best.height, 'PERFECT');
    this.ov.hint = null;
    this.video.classList.add('hidden');
  }

  unfreeze() { this.frozen = false; this.ov.freeze = null; this.video.classList.remove('hidden'); }
}

/** Square face crop (out px) around the landmarks of the best frame, as a canvas. */
function faceCrop(s, out = 256) {
  const b = s.best, p = s.bestPts;
  if (!b || !p) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const q of p) { minX = Math.min(minX, q.x); minY = Math.min(minY, q.y); maxX = Math.max(maxX, q.x); maxY = Math.max(maxY, q.y); }
  const size = Math.min(Math.floor(Math.max(maxX - minX, maxY - minY) * 1.35), Math.min(b.width, b.height));
  if (size < 16) return null;
  const cx = Math.floor((minX + maxX) / 2), cy = Math.floor((minY + maxY) / 2);
  const x = Math.max(0, Math.min(b.width - size, cx - Math.floor(size / 2)));
  const y = Math.max(0, Math.min(b.height - size, cy - Math.floor(size / 2)));
  const c = document.createElement('canvas');
  c.width = c.height = out;
  c.getContext('2d').drawImage(b, x, y, size, size, 0, 0, out, out);
  return c;
}

/** Normal CDF (Abramowitz-Stegun), for the estimated mog rank. */
function phi(z) {
  const tt = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const p = d * tt * (0.3193815 + tt * (-0.3565638 + tt * (1.781478 + tt * (-1.821256 + tt * 1.330274))));
  return z > 0 ? 1 - p : p;
}

export function openGame(root, mode, onExit) {
  const solo = mode === 'solo';
  const players = new Players();
  const insets = safeInsets();

  // ---------------------------------------------------------------- DOM
  const half = (cls) => h('div', { class: `half ${cls}` }, h('video', { class: 'cam', playsinline: true, muted: true, autoplay: true }), h('canvas', { class: 'ov' }));
  const themHalf = half('them'), youHalf = half('you');
  const divider = h('div', { class: 'divider' });
  const halves = h('div', { class: 'halves' }, themHalf, divider, youHalf);
  const mogText = h('span', { class: 'mog-text' }, '');
  const mogSub = h('span', { class: 'mog-sub' }, '');
  const ring = h('div', { class: 'mog-ring' });
  const mogBtn = h('button', { type: 'button', class: 'mog-btn', 'aria-label': t('mog') }, ring, h('span', { class: 'mog-inner' }, mogText, mogSub));
  const bannerTitle = h('div', { class: 'banner-title' });
  const bannerSub = h('div', { class: 'banner-sub' });
  const bannerRoast = h('div', { class: 'banner-roast hidden' });
  const bannerLine = h('div', { class: 'banner-line hidden' });
  const roundStrip = h('div', { class: 'round-strip hidden' });
  const shareChip = btn(t('x_share'), 'chip', () => doShare());
  shareChip.classList.add('hidden');
  const bannerBox = h('div', { class: 'banner-box hidden' }, bannerTitle, bannerSub, bannerRoast, bannerLine, roundStrip, shareChip);
  const detailsBtn = btn(t('breakdown'), 'outline', () => (solo ? openReport() : openBreakdown()));
  const saveBtn = btn(t('save'), 'outline', () => { if (!saved) openSave(); });
  const againBtn = btn(t('rematch'), 'primary', () => toIdle());
  const bottomBar = h('div', { class: 'bottom-bar hidden' }, detailsBtn, saveBtn, againBtn);
  const flipChip = btn(t('flip'), 'chip', () => { if (state !== State.IDLE) return; soloBack = !soloBack; bindSolo(); });
  const topListChip = btn(t('top_list'), 'chip', () => { if (state !== State.BATTLE) openTopList(players); });
  // Solo: Top list + Flip sit left and right of the SCAN button (the HUD card owns the top-left corner).
  const bottomChips = h('div', { class: 'bottom-chips' }, solo ? topListChip : null, solo ? flipChip : null);
  const topRow = h('div', { class: 'top-row' },
    solo ? null : topListChip,
    btn('✕', 'chip', () => onExit(), { class: 'btn btn-chip icon', 'aria-label': t('w_back') }));
  const note = h('div', { class: 'note hidden' }, t('w_one_cam_note'));
  const gateTitle = h('div', { class: 'gate-title' }, t('app_name'));
  const gateMsg = h('p', { class: 'gate-msg' }, t('w_loading_ai'));
  const gateSub = h('p', { class: 'gate-sub' }, t('w_loading_hint'));
  const gateSpin = h('div', { class: 'spinner' });
  const gateBtn = btn(t('w_tap_start'), 'primary', () => retry(), { class: 'btn btn-primary wide hidden' });
  const gate = h('div', { class: 'gate' }, gateTitle, gateSpin, gateMsg, gateSub, gateBtn);
  const screen = h('div', { class: `game ${solo ? 'solo' : 'duo'}` }, halves, mogBtn, bannerBox, bottomBar, bottomChips, topRow, note, gate);
  root.replaceChildren(screen);

  const them = new Side(true, themHalf);
  const you = new Side(false, youHalf);
  const sides = [them, you];
  them.ov.label = t('them'); them.ov.labelColor = Tn.THEM;
  you.ov.label = t('you'); you.ov.labelColor = Tn.YOU;

  // ---------------------------------------------------------------- state
  let state = State.IDLE, phase = Phase.SOLO;
  let remainingMs = 0, lastTick = 0, battleStart = 0, tipIndex = 0, tipAt = 0, phaseEnd = 0;
  let turnIdx = 0, turnOwner = null, turnWallStart = 0, saved = false;
  let soloBack = false, soloPrevLast = null, soloPrevBest = null;
  let activeBack = !solo; // which camera runs (duo starts with the back camera on Them)
  let faceEng = null, handEng = null;
  let alive = true;
  let camBusy = false, camOk = false, switching = false;
  let shareReady = null; // Promise of the prepared share card
  let shareFile = null; // the prepared card, once ready
  let wakeLock = null;
  let mogProgress = -1;

  const proc = document.createElement('canvas');
  const pctx = proc.getContext('2d');
  const lumaCv = document.createElement('canvas'); lumaCv.width = lumaCv.height = 24;
  const lctx = lumaCv.getContext('2d', { willReadFrequently: true });

  // ---------------------------------------------------------------- layout
  function applyLayout() {
    screen.classList.toggle('solo', solo);
    them.ov.topInset = insets.top;
    them.ov.bottomInset = 64;
    you.ov.topInset = solo ? insets.top : 64;
    if (state !== State.RESULT) you.ov.bottomInset = solo ? insets.bottom + 150 : insets.bottom;
    you.ov.label = t(solo && soloBack ? 'them' : 'you');
    you.ov.labelColor = solo && soloBack ? Tn.THEM : Tn.YOU;
    if (state === State.IDLE) setMog(t(solo ? 'train' : 'mog'), null);
    bottomChips.classList.toggle('hidden', !solo || state !== State.IDLE);
    note.classList.toggle('hidden', solo || state !== State.IDLE);
    for (const s of sides) s.ov.resize();
  }

  function setMog(text, sub) {
    mogText.textContent = text;
    mogSub.textContent = sub || '';
    mogSub.classList.toggle('hidden', !sub);
  }

  function setProgress(p) {
    mogProgress = p;
    if (p < 0) { ring.style.background = 'none'; return; }
    const deg = Math.max(0, Math.min(1, p)) * 360;
    ring.style.background = `conic-gradient(${Tn.TEXT} ${deg}deg, rgba(240,236,233,0.18) ${deg}deg)`;
  }

  // ---------------------------------------------------------------- engines + camera
  function showGate(msg, sub, withButton, spinning) {
    gate.classList.remove('hidden');
    gateMsg.textContent = msg;
    gateSub.textContent = sub || '';
    gateBtn.classList.toggle('hidden', !withButton);
    gateSpin.classList.toggle('hidden', !spinning);
  }
  const hideGate = () => gate.classList.add('hidden');

  async function boot() {
    showGate(t('w_loading_ai'), t('w_loading_hint'), false, true);
    // Camera and model load in parallel.
    const cam = startCamera();
    try {
      faceEng = await Engine.loadFace();
    } catch (e) {
      console.error('[mog] face model', e);
      Engine.resetEngines();
      if (alive) showGate(t('w_ai_failed'), String(e?.message || e).slice(0, 120), true, false);
      return;
    }
    Engine.loadHands().then((he) => { handEng = he; });
    await cam;
    if (alive && camOk) hideGate();
  }

  async function retry() {
    Audio.unlock();
    if (!faceEng) { boot(); return; }
    showGate(t('w_loading_ai'), '', false, true);
    await startCamera();
    if (camOk) hideGate();
  }

  function camError(e) {
    console.warn('[mog] camera', e);
    camOk = false;
    const name = e?.name || '';
    let msg = t('camera_error');
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') msg = t('w_camera_denied_ios');
    else if (name === 'SecurityError') msg = t('w_camera_https');
    showGate(msg, t('w_camera_why_web'), true, false);
    gateBtn.textContent = t('allow_camera');
  }

  async function startCamera() {
    if (solo) return bindSolo();
    return bindSingle(activeBack);
  }

  /** Solo: one camera into the "you" side. Front by default; back to scan a friend. */
  async function bindSolo() {
    you.mirror = !soloBack;
    you.video.classList.toggle('mirror', you.mirror);
    you.resetLive(); them.resetLive();
    applyLayout();
    camBusy = true;
    try {
      await Camera.start(you.video, soloBack ? 'environment' : 'user');
      camOk = true;
      watchVideo(you);
    } catch (e) { camError(e); } finally { camBusy = false; }
  }

  async function bindSingle(back, keepMoves = false) {
    const side = back ? them : you;
    const other = back ? you : them;
    activeBack = back;
    switching = true;
    side.resetLive(keepMoves);
    side.ov.hint = t('w_switching');
    side.mirror = !back;
    side.video.classList.toggle('mirror', side.mirror);
    other.resetLive(keepMoves);
    other.ov.setFace(null, 1, 1, 'LOST');
    other.ov.hint = other.frozen ? null : t('waiting_turn');
    other.video.classList.add('idle');
    side.video.classList.remove('idle');
    camBusy = true;
    try {
      await Camera.start(side.video, back ? 'environment' : 'user');
      if (activeBack !== back) return; // a newer switch won
      camOk = true;
      watchVideo(side);
    } catch (e) { camError(e); } finally { camBusy = false; switching = false; }
  }

  const isLive = (s) => (solo ? s === you : activeBack === s.isThem);

  // ---------------------------------------------------------------- analysis
  const hasRvfc = 'requestVideoFrameCallback' in HTMLVideoElement.prototype;
  let watched = null;
  let watchGen = 0;

  function watchVideo(s) {
    watched = s;
    const gen = ++watchGen; // one frame-callback chain at a time
    const v = s.video;
    if (hasRvfc) {
      const step = () => {
        if (!alive || gen !== watchGen || !v.srcObject) return;
        analyze(s);
        v.requestVideoFrameCallback(step);
      };
      v.requestVideoFrameCallback(step);
    }
  }

  let lastRafAnalyze = 0, lastVideoTime = -1;
  function rafAnalyze(now) {
    // Fallback when requestVideoFrameCallback is missing: ~30 fps, only new frames.
    if (hasRvfc || !watched) return;
    if (now - lastRafAnalyze < 30) return;
    const v = watched.video;
    if (v.currentTime === lastVideoTime) return;
    lastVideoTime = v.currentTime;
    lastRafAnalyze = now;
    analyze(watched);
  }

  function analyze(s) {
    const v = s.video;
    if (!faceEng || state === State.RESULT || !isLive(s) || !v.videoWidth || v.readyState < 2) return;
    const vw = v.videoWidth, vh = v.videoHeight;
    const longSide = Math.max(vw, vh);
    const f = longSide > 720 ? 640 / longSide : 1;
    const w = Math.round(vw * f), hh = Math.round(vh * f);
    if (proc.width !== w || proc.height !== hh) { proc.width = w; proc.height = hh; }
    pctx.setTransform(s.mirror ? -1 : 1, 0, 0, 1, s.mirror ? w : 0, 0);
    pctx.drawImage(v, 0, 0, w, hh);
    pctx.setTransform(1, 0, 0, 1, 0, 0);
    const now = performance.now();
    let pts = null, frame = null, blend = null;
    try {
      const det = faceEng.detect(proc, w, hh);
      pts = det?.pts || null;
      if (det && Object.keys(det.blend).length) blend = blendFrom(det.blend);
      frame = pts ? S.measure(pts, w, hh, s.prevPts, now - s.prevTs) : null;
    } catch (e) { console.warn('[mog] detect', e); }
    s.prevPts = pts; s.prevTs = now;
    if (s.lumaTick++ % 10 === 0) {
      try {
        lctx.drawImage(proc, 0, 0, 24, 24);
        const d = lctx.getImageData(0, 0, 24, 24).data;
        let sum = 0;
        for (let i = 0; i < d.length; i += 4) sum += Hype.luma(d[i], d[i + 1], d[i + 2]);
        s.dark = sum / (d.length / 4) < Hype.DARK_LUMA;
      } catch (e) { s.dark = false; }
    }
    // Hands: only with a face, and only every 2nd frame (keep the last result between).
    let hands = [];
    if (pts && handEng) {
      s.handTick++;
      if (s.handTick % 2 === 0) {
        try { hands = handEng.detect(proc, w, hh); } catch (e) { console.warn('[mog] hands', e); }
        s.lastHands = hands; s.lastHandsTs = now;
      } else if (now - s.lastHandsTs < HAND_KEEP_MS) hands = s.lastHands;
    } else s.lastHands = [];
    onFrame(s, w, hh, pts, frame, blend, hands, now);
  }

  function onFrame(s, w, hh, pts, frame, blend, hands, now) {
    if (state === State.RESULT || !isLive(s) || (state === State.BATTLE && !s.collecting && s.frozen)) return;
    if (switching && !pts) return;
    s.ov.setFace(pts, w, hh, frame?.status || 'LOST');
    s.ov.setHands(hands.length ? hands : null);
    s.validNow = frame?.usable === true;
    s.faceNow = !!pts;
    // Moves: during the turn of this side (hand + head moves also on turned faces).
    if (state === State.BATTLE && s.moves.isActive) {
      if (pts) {
        const hits = s.moves.updateFull(frame?.usable ? blend : null, pts, hands, now);
        if (hits.length) showHits(s, hits);
      }
      s.ov.setMoves(s.moves.bonus);
    } else if (blend && frame?.usable) {
      s.moves.learn(blend);
    }
    if (frame && frame.usable) {
      s.recent.push(frame);
      if (s.recent.length > 24) s.recent.shift();
      const accepted = s.live.push(frame.overall, now);
      const score = s.live.score;
      const sum = S.summarize(s.recent);
      const tr = sum ? S.traits(sum.values, sum.scores) : null;
      s.ov.setLive(score, score != null ? S.tier(score) : null, tr ? goodName(tr.dominant) : null, tr ? flawName(tr.flaw, tr.flawLow) : null, now);
      if (state === State.BATTLE && s.collecting) {
        s.frames.push(frame);
        if (accepted && score != null) s.history.push(score);
        if (frame.overall > s.bestOverall) {
          const b = s.bestCanvas;
          if (b.width !== w || b.height !== hh) { b.width = w; b.height = hh; }
          b.getContext('2d').drawImage(proc, 0, 0);
          s.best = b; s.bestPts = pts; s.bestOverall = frame.overall;
        }
      }
    } else if (!frame) {
      s.ov.setLive(null, null, null, null, now);
    }
    s.ov.hint = hintFor(s, pts, frame);
  }

  /** Pop-ups for the moves that landed on one frame: move pill + funny line + big combo text + sound. */
  function showHits(s, hits) {
    const names = arr('move_names');
    const name = hits.filter((x) => x.move !== Move.COMBO || hits.length === 1).map((x) => names[x.move.ordinal] || x.move.name).join(' + ');
    const points = hits.reduce((a, x) => a + x.points, 0);
    s.ov.popMove(name, points, Hype.hitLine(hits));
    const pos = hits.filter((x) => x.points > 0);
    const best = pos.length ? Math.max(...pos.map((x) => x.mult)) : null;
    if (best != null) s.ov.popCombo(arr('combo_tiers')[comboTier(best)], best);
    Audio.sfx((best ?? 1) >= 2 ? Audio.SFX.BOOM : Audio.SFX.HIT);
    Audio.buzz((best ?? 1) >= 3 ? 40 : 15);
  }

  function hintFor(s, pts, f) {
    if (state === State.BATTLE && phase === Phase.TURN && turnOwner && s !== turnOwner) {
      return pts ? t('wait_hint') : t(s.isThem ? 'no_face_them' : 'no_face_you');
    }
    if (s.dark) return s.lightLine.get();
    if (!pts || !f) {
      // Them: keep the plain "point the back camera" help. You: a funny line.
      return s.isThem || (solo && soloBack) ? t('no_face_them') : s.noFaceLine.get();
    }
    const r = f.reasons;
    let reasonText = null;
    if (r.has('CLOSER')) reasonText = t('hint_closer');
    else if (r.has('FARTHER')) reasonText = t('hint_farther');
    else if (r.has('STRAIGHT')) reasonText = t('look_straight');
    else if (r.has('LEVEL')) reasonText = t('hint_level');
    else if (r.has('CENTER')) reasonText = t('hint_center');
    else if (r.has('STILL')) reasonText = t('hold_still');
    if (reasonText) return reasonText;
    if (state === State.BATTLE && s.collecting) { const tips = arr('tips'); return tips[tipIndex % tips.length]; }
    return t('ready');
  }

  const goodName = (m) => arr('metric_good')[m.ordinal];
  const flawName = (m, low) => arr(low ? 'metric_low' : 'metric_high')[m.ordinal];

  // ---------------------------------------------------------------- battle flow
  mogBtn.addEventListener('click', () => {
    Audio.unlock();
    if (state === State.IDLE) startBattle();
  });

  function startBattle() {
    if (!faceEng || !camOk) return;
    them.resetRound(); you.resetRound();
    saved = false;
    state = State.BATTLE;
    hideResultUi();
    note.classList.add('hidden');
    topRow.classList.add('hidden');
    bottomChips.classList.add('hidden');
    mogBtn.disabled = true;
    setMog(t('battle'), null);
    battleStart = performance.now();
    lastTick = battleStart;
    tipIndex = 0; tipAt = battleStart;
    turnOwner = null;
    if (solo) {
      phase = Phase.SOLO;
      remainingMs = ROUND_MS_DUAL;
      you.moves.start(battleStart);
      you.collecting = true;
      you.ov.setScanning(true);
    } else {
      // Walk-out: them first (song + name card), then you.
      prepareIntro();
      if (!activeBack) bindSingle(true);
      phase = Phase.INTRO_THEM;
      phaseEnd = battleStart + INTRO_MS;
      them.ov.setIntro(introCard(them));
      Audio.playSong(them.song, INTRO_MS);
      setMog(t('vs'), them.displayName);
    }
    setProgress(0);
    Audio.buzz(10);
  }

  /** Who plays: "me" for You; a saved player with a close face signature for Them, else "Challenger". */
  function prepareIntro() {
    const me = players.me();
    you.player = me;
    you.song = me?.song || SONG_DEFAULT;
    you.displayName = me?.name || t('you');
    const sum = S.summarize(them.recent);
    const sigThem = sum ? S.signature(sum.values) : null;
    const cand = players.suggestions(sigThem).find((p) => p.id !== me?.id);
    const close = sigThem && cand?.signature && S.distance(cand.signature, sigThem) < MATCH_DISTANCE;
    them.player = close ? cand : null;
    them.song = them.player?.song || SONGS.find((x) => x.id !== you.song).id;
    them.displayName = them.player?.name || t('challenger');
  }

  function introCard(s) {
    const tr = s.live.score != null ? S.tier(s.live.score) : s.player?.best > 0 ? S.tier(s.player.best) : null;
    return { name: s.displayName, tier: tr, song: songName(s.song) };
  }

  /** Turn i (0…TURNS-1): them on even turns, you on odd turns. */
  function startTurn(i) {
    const now = performance.now();
    turnIdx = i;
    const owner = i % 2 === 0 ? them : you;
    const other = owner === them ? you : them;
    turnOwner = owner;
    phase = Phase.TURN;
    // One camera: switch to the turn owner; the other half shows its best frame.
    other.collecting = false;
    other.ov.setScanning(false);
    if (activeBack !== owner.isThem) bindSingle(owner.isThem, true);
    owner.unfreeze();
    other.freeze();
    owner.collecting = true;
    owner.ov.setScanning(true);
    owner.turnHistStart = owner.history.length;
    other.moves.endTurn();
    owner.moves.startTurn(now);
    const round = Math.floor(i / 2) + 1;
    owner.ov.setTurn(TURN_OWNER, t('turn_pill', round, t('turn_go')));
    other.ov.setTurn(TURN_WAIT, t('turn_pill', round, t('turn_wait')));
    other.ov.setCombo(0, 0);
    owner.ov.popBanner(t(owner.isThem ? 'their_turn' : 'your_turn'), t('round_n', round, ROUNDS),
      Lines.get(owner.isThem ? 'THEIR_TURN' : 'YOUR_TURN', { name: them.displayName }), now);
    Audio.playSong(owner.song, TURN_SONG_MS);
    Audio.sfx(Audio.SFX.WHOOSH, 0.8);
    remainingMs = TURN_MS;
    turnWallStart = now;
    setMog(secondsText(remainingMs), owner.displayName);
    Audio.buzz(10);
  }

  /** Turn over: keep the owner's round numbers, then next turn or the result. */
  function finishTurn() {
    const owner = turnOwner;
    if (!owner) return;
    const r = Math.max(0, Math.min(ROUNDS - 1, Math.floor(turnIdx / 2)));
    owner.roundMoves[r] = owner.moves.turnPoints();
    const from = Math.max(0, Math.min(owner.history.length, owner.turnHistStart));
    const slice = owner.history.slice(from);
    owner.roundGeo[r] = slice.length ? S.trimmedMean(slice) : owner.live.score ?? NaN;
    owner.moves.endTurn();
    owner.ov.setCombo(0, 0);
    if (turnIdx + 1 < TURNS) startTurn(turnIdx + 1); else endBattle();
  }

  function updateBattle(now) {
    if (state !== State.BATTLE) return;
    const dt = now - lastTick;
    lastTick = now;
    if (now - tipAt > 2200) { tipIndex++; tipAt = now; }
    const wall = now - battleStart;
    for (const s of sides) s.ov.setCombo(s.moves.combo(now), s.moves.comboLeft(now));
    switch (phase) {
      case Phase.INTRO_THEM:
        setProgress(0);
        if (now >= phaseEnd) {
          them.ov.setIntro(null);
          you.ov.setIntro(introCard(you), now);
          Audio.playSong(you.song, INTRO_MS);
          setMog(t('vs'), you.displayName);
          phase = Phase.INTRO_YOU;
          phaseEnd = now + INTRO_MS;
        }
        break;
      case Phase.INTRO_YOU:
        setProgress(0);
        if (now >= phaseEnd) { you.ov.setIntro(null); startTurn(0); }
        break;
      case Phase.TURN: {
        const owner = turnOwner;
        if (!owner) return;
        // The clock runs while the owner's face is seen (turned faces count: side profile flex).
        if (owner.faceNow) remainingMs -= dt;
        setProgress((turnIdx + 1 - remainingMs / TURN_MS) / TURNS);
        mogText.textContent = secondsText(remainingMs);
        if (remainingMs <= 0 || now - turnWallStart > TURN_MAX_WALL_MS) finishTurn();
        break;
      }
      case Phase.SOLO:
        if (you.validNow) remainingMs -= dt;
        setProgress(1 - remainingMs / ROUND_MS_DUAL);
        mogText.textContent = secondsText(remainingMs);
        if (remainingMs <= 0) endSolo();
        else if (wall > MAX_WALL_MS) { if (you.history.length >= MIN_SAMPLES) endSolo(); else fail(false); }
        break;
      default:
    }
  }

  /** "Face 6.2 · Moves +0.35" under the tier, or null without moves. */
  const movesExtra = (s) => (s.moves.earned.size === 0 ? null : t('moves_extra', s.geoScore, sf2(s.moves.bonus)));
  const secondsText = (ms) => (Math.max(0, ms) / 1000).toFixed(1);

  function endBattle() {
    if (!them.history.length || !them.best) { fail(true); return; }
    if (!you.history.length || !you.best) { fail(false); return; }
    Audio.stopSong();
    turnOwner = null;
    for (const s of sides) {
      s.moves.endTurn();
      s.geoScore = S.roundScore(s.history);
      s.finalScore = Math.max(1, Math.min(10, s.geoScore + s.moves.bonus));
      s.summary = S.summarize(s.frames);
      s.sig = s.summary ? S.signature(s.summary.values) : null;
      s.collecting = false;
      s.ov.setScanning(false);
      s.ov.setTurn(TURN_NONE, null);
      s.ov.setCombo(0, 0);
      s.ov.setHands(null);
    }
    state = State.RESULT;
    Camera.stop();
    them.freeze(); you.freeze();
    fillRoundStrip();

    const diff = you.finalScore - them.finalScore;
    const level = S.marginLevel(diff);
    const draw = level === 0;
    them.ov.setResult({ score: them.finalScore, tier: S.tier(them.finalScore), winner: !draw && diff < 0, draw, name: null, extra: movesExtra(them) });
    you.ov.setResult({ score: you.finalScore, tier: S.tier(you.finalScore), winner: !draw && diff > 0, draw, name: null, extra: movesExtra(you) });
    you.ov.bottomInset = insets.bottom + 84;

    bannerTitle.textContent = t(draw ? 'verdict_draw' : diff > 0 ? 'verdict_you_mog' : 'verdict_mogged');
    const words = arr('margin_words');
    bannerSub.textContent = draw ? words[0] : `${words[level]} · ${sf1(diff)}`;
    bannerRoast.textContent = Roasts.verdict(level, diff > 0);
    bannerRoast.classList.remove('hidden');
    bannerLine.textContent = Lines.get(Hype.resultCat(diff));
    bannerLine.classList.remove('hidden');
    shareChip.classList.remove('hidden');
    Audio.sfx(draw ? Audio.SFX.WHOOSH : diff > 0 ? Audio.SFX.ROAR : Audio.SFX.LOSE);
    pops(awardsToPops(progressStore().recordBattle(battle(Mode.DUO, !draw && diff > 0, you.finalScore,
      you.moves.hits.map((x) => x.move), Math.max(0, ...you.moves.hits.map((x) => x.mult))))));
    roundStrip.classList.remove('hidden');
    detailsBtn.textContent = t('breakdown');
    againBtn.textContent = t('rematch');
    saveBtn.classList.remove('hidden');
    saveBtn.textContent = t('save');
    saveBtn.classList.remove('dimmed');
    mogBtn.classList.add('hidden');
    setProgress(-1);
    bannerBox.classList.remove('hidden');
    bannerBox.classList.remove('pop-in'); void bannerBox.offsetWidth; bannerBox.classList.add('pop-in');
    bottomBar.classList.remove('hidden');
    topRow.classList.remove('hidden');
    Audio.buzz(30);
    prepareShareDuo();
  }

  /** R1 R2 R3 cells: turn score (face during the turn + moves of the turn), them · you; winner coloured. */
  function fillRoundStrip() {
    roundStrip.replaceChildren();
    const f = (v) => (Number.isNaN(v) ? '–' : f1(v));
    for (let r = 0; r < ROUNDS; r++) {
      const a = them.roundGeo[r] + them.roundMoves[r];
      const b = you.roundGeo[r] + you.roundMoves[r];
      const win = Number.isNaN(a) || Number.isNaN(b) || Math.abs(a - b) < 0.05 ? 0 : a > b ? 1 : 2;
      const cell = h('div', { class: 'round-cell', 'aria-label': t('rounds_title') + ' ' + t('round_cell', r + 1, f(a), f(b)) }, t('round_cell', r + 1, f(a), f(b)));
      if (win === 1) { cell.style.background = Tn.THEM; cell.style.color = Tn.ON_PRIMARY; }
      if (win === 2) { cell.style.background = Tn.YOU; cell.style.color = Tn.ON_PRIMARY; }
      roundStrip.append(cell);
    }
  }

  function endSolo() {
    const s = you;
    if (!s.history.length || !s.best) { fail(false); return; }
    s.geoScore = S.roundScore(s.history);
    s.finalScore = Math.max(1, Math.min(10, s.geoScore + s.moves.bonus));
    s.summary = S.summarize(s.frames);
    s.sig = s.summary ? S.signature(s.summary.values) : null;
    s.collecting = false;
    s.moves.endTurn();
    s.ov.setScanning(false);
    state = State.RESULT;
    s.freeze();
    s.ov.setResult({ score: s.finalScore, tier: S.tier(s.finalScore), winner: false, draw: false, name: null, extra: movesExtra(s) });
    s.ov.bottomInset = insets.bottom + 84;

    // Own progress only when scanning yourself (front camera).
    if (!soloBack) {
      const hist = soloHistory();
      soloPrevLast = hist.length ? hist[hist.length - 1] : null;
      soloPrevBest = hist.length ? Math.max(...hist) : null;
      pushSolo(s.finalScore);
      const me = players.me();
      if (me) {
        const crop = faceCrop(s);
        if (crop && (s.finalScore >= me.best || !me.hasFace)) players.saveFace(me, crop);
        players.recordSolo(me, s.finalScore, s.sig);
      }
    } else { soloPrevLast = null; soloPrevBest = null; }

    pops(awardsToPops(progressStore().recordBattle(battle(Mode.SOLO, false, s.finalScore,
      s.moves.hits.map((x) => x.move), Math.max(0, ...s.moves.hits.map((x) => x.mult))))));
    Audio.sfx(Audio.SFX.ROAR, 0.6);

    mogBtn.classList.add('hidden');
    setProgress(-1);
    detailsBtn.textContent = t('report');
    againBtn.textContent = t('again');
    saveBtn.classList.add('hidden');
    s.ov.setCombo(0, 0);
    s.ov.setHands(null);
    bottomBar.classList.remove('hidden');
    topRow.classList.remove('hidden');
    Audio.buzz(30);
    prepareShareSolo();
    openReport();
  }

  function fail(themSide) {
    toIdle();
    bannerTitle.textContent = t('fail_title');
    bannerSub.textContent = t(themSide ? 'fail_them' : 'fail_you');
    bannerRoast.classList.add('hidden');
    bannerLine.classList.add('hidden');
    shareChip.classList.add('hidden');
    roundStrip.classList.add('hidden');
    bannerBox.classList.remove('hidden');
    mogBtn.classList.add('hidden');
    setTimeout(() => { if (state === State.IDLE && alive) { bannerBox.classList.add('hidden'); mogBtn.classList.remove('hidden'); } }, 2600);
  }

  function toIdle() {
    closeSheet();
    Audio.stopSong();
    turnOwner = null;
    state = State.IDLE;
    them.resetRound(); you.resetRound();
    hideResultUi();
    topRow.classList.remove('hidden');
    mogBtn.classList.remove('hidden');
    mogBtn.disabled = false;
    setProgress(-1);
    shareReady = null; shareFile = null;
    applyLayout();
    if (solo) { if (!Camera.active()) bindSolo(); }
    else if (!activeBack || !Camera.active()) bindSingle(true);
  }

  function hideResultUi() {
    for (const e of [bannerLine, shareChip, bannerBox, bottomBar, roundStrip]) e.classList.add('hidden');
  }

  // ---------------------------------------------------------------- report (solo)
  function openReport() {
    const s = you;
    const sum = s.summary;
    if (!sum) return;
    const score = s.finalScore;
    const tierName = S.tier(score);
    const names = arr('metric_names');
    showSheet((card) => {
      const content = h('div', { class: 'report' });
      content.append(h('div', { class: 'row center-v' }, face(faceCrop(s), 80, Tn.YOU),
        h('div', { class: 'col pad-l' }, h('div', { class: 'big-score' }, f1(score)), h('div', { class: 'muted bold' }, `${tierName} · /10`))));
      content.append(h('div', { class: 'headline' }, Roasts.headline(tierName)));
      const top = Math.max(1, Math.min(99, Math.round((1 - phi((score - 5.6) / 1.1)) * 100)));
      content.append(h('p', { class: 'muted' }, t('rank_est', top)));
      if (!soloBack) {
        const others = players.all.filter((p) => !p.isMe && p.best > 0);
        if (others.length) content.append(h('p', { class: 'muted' }, t('rank_list', others.filter((p) => score > p.best).length, others.length)));
      }
      const pb = soloPrevBest, last = soloPrevLast;
      let progress = null;
      if (pb != null && score > pb) progress = t('pb', sf1(score - pb));
      else if (last != null) progress = t('vs_last', sf1(score - last));
      if (progress) content.append(h('p', { class: 'bold', style: { color: last == null || score >= last ? Tn.GOOD : Tn.DANGER } }, progress));

      const order = S.METRICS.map((_, i) => i).sort((a, b) => sum.scores[b] - sum.scores[a]);
      const strengths = order.filter((i) => sum.scores[i] >= 7.0).slice(0, 3);
      const weak = [...order].reverse().filter((i) => sum.scores[i] < 7.0).slice(0, 3);

      content.append(h('h3', { class: 'section', style: { color: Tn.GOOD } }, '✓  ' + t('what_mogs')));
      if (!strengths.length) content.append(h('p', { class: 'muted' }, t('no_strengths')));
      for (const i of strengths) content.append(reportItem(names[i], f1(sum.scores[i]), Roasts.good(i), null, Tn.GOOD));

      content.append(h('h3', { class: 'section', style: { color: Tn.DANGER } }, '✗  ' + t('what_mogged')));
      if (!weak.length) content.append(h('p', { class: 'muted' }, Roasts.noFlaws()));
      for (const i of weak) {
        const m = S.METRICS[i];
        const low = sum.values[i] <= (m.lo + m.hi) / 2;
        content.append(reportItem(names[i], f1(sum.scores[i]), Roasts.bad(i, low), Roasts.tip(i, low), Tn.DANGER));
      }

      const moveNames = arr('move_names');
      content.append(h('h3', { class: 'section' }, t('moves_title', sf2(s.moves.bonus))));
      for (const hit of s.moves.hits) {
        const m = hit.move;
        const label = hit.mult > 1 ? t('hit_mult', moveNames[m.ordinal], hit.mult) : moveNames[m.ordinal];
        content.append(reportItem(label, sf2(hit.points), Roasts.move(m.ordinal), null, m.positive ? Tn.GOOD : Tn.DANGER));
      }
      const missed = MOVES.filter((m) => m.positive && !m.extra && !s.moves.earned.has(m));
      if (missed.length) content.append(h('p', { class: 'muted small' }, t('moves_missed', missed.map((m) => `${moveNames[m.ordinal]} ${sf2(m.bonus)}`).join(', '))));

      content.append(h('h3', { class: 'section' }, t('all_stats')));
      const byWeight = S.METRICS.map((_, i) => i).sort((a, b) => S.METRICS[b].weight - S.METRICS[a].weight);
      for (const i of byWeight) {
        content.append(h('div', { class: 'stat-row' },
          h('div', { class: 'row' }, h('span', { class: 'bold grow' }, names[i]), h('span', { class: 'muted bold num' }, f1(sum.scores[i]))),
          bar(sum.scores[i], Tn.YOU, true)));
      }
      content.append(h('p', { class: 'subtle small footer-note' }, Roasts.footer()));
      card.append(scroller(content));
      card.append(h('div', { class: 'btn-row' },
        btn(t('close'), 'outline', () => closeSheet()),
        btn(t('x_share'), 'outline', () => doShare()),
        btn(t('again'), 'primary', () => toIdle())));
    });
  }

  function reportItem(name, scoreText, line, tip, accent) {
    return h('div', { class: 'report-item' },
      h('div', { class: 'row' }, h('span', { class: 'bold grow', style: { color: accent } }, name), h('span', { class: 'muted bold num' }, scoreText)),
      h('div', { class: 'item-line' }, line),
      tip ? h('div', { class: 'muted small tip' }, t('fix_prefix') + ' ' + tip) : null);
  }

  // ---------------------------------------------------------------- breakdown (1v1)
  function openBreakdown() {
    const st = them.summary, sy = you.summary;
    if (!st || !sy) return;
    showSheet((card) => {
      card.append(h('h2', { class: 'sheet-title' }, t('breakdown')));
      card.append(h('div', { class: 'legend' },
        h('span', { class: 'sw', style: { background: Tn.THEM } }), h('span', { class: 'muted bold' }, t('them')),
        h('span', { class: 'sw', style: { background: Tn.YOU } }), h('span', { class: 'muted bold' }, t('you'))));
      const list = h('div', {});
      list.append(metricRow(t('total'), them.finalScore, you.finalScore, true));
      list.append(h('p', { class: 'muted bold' }, t('moves_row', sf2(them.moves.bonus), sf2(you.moves.bonus))));
      const names = arr('metric_names'), hints = arr('metric_hints');
      const order = S.METRICS.map((_, i) => i).sort((a, b) => S.METRICS[b].weight - S.METRICS[a].weight);
      for (const i of order) list.append(metricRow(names[i], st.scores[i], sy.scores[i], false, hints[i]));
      list.append(h('p', { class: 'subtle small footer-note' }, t('footnote', st.frames, sy.frames)));
      card.append(scroller(list));
      card.append(btn(t('close'), 'primary', () => closeSheet(), { class: 'btn btn-primary wide' }));
    });
  }

  function metricRow(name, a, b, bold, hint = null) {
    const win = Math.abs(a - b) < 0.05 ? 0 : a > b ? 1 : 2;
    return h('div', { class: 'metric-row' },
      h('div', { class: 'row center-v' }, h('span', { class: bold ? 'h-display grow' : 'bold grow' }, name), h('span', { class: 'muted bold num' }, `${f1(a)}  ·  ${f1(b)}`)),
      hint ? h('div', { class: 'subtle small' }, hint) : null,
      bar(a, Tn.THEM, win === 1), bar(b, Tn.YOU, win === 2));
  }

  // ---------------------------------------------------------------- save (1v1)
  function openSave() {
    const cropThem = faceCrop(them), cropYou = faceCrop(you);
    const pickThem = { player: null, newName: '', isNew: false, song: SONG_DEFAULT };
    const pickYou = { player: null, newName: '', isNew: false, song: SONG_DEFAULT };
    const me = players.me();
    if (me) pickYou.player = me; else pickYou.isNew = true;
    const bestThem = players.suggestions(them.sig).find((p) => p.id !== me?.id);
    const closeEnough = bestThem?.signature && them.sig && S.distance(bestThem.signature, them.sig) < MATCH_DISTANCE;
    const knownThem = them.player && players.all.some((p) => p.id === them.player.id) && them.player.id !== me?.id ? them.player : null;
    if (knownThem) pickThem.player = knownThem; else if (closeEnough) pickThem.player = bestThem; else pickThem.isNew = true;
    pickThem.song = pickThem.player?.song || them.song;
    pickYou.song = pickYou.player?.song || you.song;

    showSheet((card) => {
      card.append(h('h2', { class: 'sheet-title' }, t('save_title')));
      card.append(h('p', { class: 'muted small' }, t('save_sub')));
      card.append(scroller(
        pickSection(t('them'), Tn.THEM, cropThem, them.finalScore, them.sig, pickThem, false),
        pickSection(t('you'), Tn.YOU, cropYou, you.finalScore, you.sig, pickYou, true)));
      card.append(btn(t('save'), 'primary', () => {
        const a = resolvePick(pickThem, false); if (!a) return;
        const b = resolvePick(pickYou, true); if (!b) return;
        if (a.id === b.id) { toast(t('same_player')); return; }
        a.song = pickThem.song; b.song = pickYou.song;
        const oldA = a.best, oldB = b.best;
        players.record(a, them.finalScore, them.sig, b, you.finalScore, you.sig);
        // Keep the photo from the best scan.
        if (cropThem && (them.finalScore >= oldA || !a.hasFace)) players.saveFace(a, cropThem);
        if (cropYou && (you.finalScore >= oldB || !b.hasFace)) players.saveFace(b, cropYou);
        saved = true;
        saveBtn.textContent = t('saved');
        saveBtn.classList.add('dimmed');
        them.ov.setResult({ ...them.ov.result, winner: you.finalScore + 0.15 <= them.finalScore, draw: false, name: a.name });
        you.ov.setResult({ ...you.ov.result, winner: you.finalScore >= them.finalScore + 0.15, draw: false, name: b.name });
        closeSheet();
      }, { class: 'btn btn-primary wide' }));
    }, () => Audio.stopSong());
  }

  function resolvePick(p, isMe) {
    if (!p.isNew) return p.player;
    const name = p.newName.trim();
    if (!name) { toast(t('need_name')); return null; }
    return players.create(name, isMe && !players.me());
  }

  function pickSection(title, color, crop, score, sig, pick, isYou) {
    const box = h('div', { class: 'pick' });
    box.append(h('div', { class: 'row center-v' }, face(crop, 56, color),
      h('div', { class: 'col pad-l' }, h('div', { class: 'bold big' }, title), h('div', { class: 'muted small' }, `${f1(score)} · ${S.tier(score)}`))));
    const field = h('input', { class: 'field', type: 'text', placeholder: t(isYou ? 'your_name' : 'their_name'), autocapitalize: 'words', enterkeyhint: 'done', maxlength: '30' });
    field.value = pick.newName;
    field.addEventListener('input', () => { pick.newName = field.value; });
    const chips = h('div', { class: 'chip-row' });
    const chipViews = [];
    let refreshSongs = () => {};
    const refresh = () => {
      for (const [v, isSel] of chipViews) v.classList.toggle('sel', isSel());
      field.classList.toggle('hidden', !pick.isNew);
    };
    let list = players.suggestions(sig);
    if (isYou) list = [...list].sort((a, b) => Number(b.isMe) - Number(a.isMe));
    for (const pl of list.slice(0, 12)) {
      const c = h('button', { type: 'button', class: 'btn btn-chip player-chip', onclick: () => {
        pick.player = pl; pick.isNew = false; pick.song = pl.song; refresh(); refreshSongs();
      } }, playerFace(players, pl, 36), h('span', {}, pl.isMe ? `${pl.name} (${t('me')})` : pl.name));
      chipViews.push([c, () => !pick.isNew && pick.player?.id === pl.id]);
      chips.append(c);
    }
    const newChip = btn(t('new_player'), 'chip', () => { pick.isNew = true; pick.player = null; refresh(); field.focus(); });
    chipViews.push([newChip, () => pick.isNew]);
    chips.append(newChip);
    box.append(chips, field, h('label', { class: 'label' }, t('walkout_song')));
    const sp = songPicker(() => pick.song, (id) => { pick.song = id; });
    refreshSongs = sp.refresh;
    box.append(sp.el);
    refresh();
    return box;
  }

  // ---------------------------------------------------------------- share
  function prepareShareDuo() {
    const diff = you.finalScore - them.finalScore;
    const level = S.marginLevel(diff);
    const draw = level === 0;
    shareFile = null;
    shareReady = Share.prepare({
      title: t(draw ? 'verdict_draw' : diff > 0 ? 'verdict_you_mog' : 'verdict_mogged'),
      left: { name: you.displayName || t('you'), score: you.finalScore, face: faceCrop(you, 512), color: Tn.YOU },
      right: { name: them.displayName || t('them'), score: them.finalScore, face: faceCrop(them, 512), color: Tn.THEM },
      winner: draw ? 0 : diff > 0 ? 1 : 2,
      rankLine: `${arr('margin_words')[level]} · ${sf1(diff)}`,
      caption: Lines.get('SHARE_CAPTION', { score: f1(you.finalScore), rank: S.tier(you.finalScore) }),
    }).then((f) => { shareFile = f; return f; }).catch((e) => { console.warn('[mog] share card', e); return null; });
  }

  function prepareShareSolo() {
    const s = you;
    const tierName = S.tier(s.finalScore);
    shareFile = null;
    shareReady = Share.prepare({
      title: t('x_share_solo_title'),
      left: { name: soloBack ? t('them') : players.me()?.name || t('you'), score: s.finalScore, face: faceCrop(s, 512), color: soloBack ? Tn.THEM : Tn.YOU },
      right: null,
      winner: 0,
      rankLine: Roasts.headline(tierName),
      caption: Lines.get('SHARE_CAPTION', { score: f1(s.finalScore), rank: tierName }),
    }).then((f) => { shareFile = f; return f; }).catch((e) => { console.warn('[mog] share card', e); return null; });
  }

  function doShare() {
    if (state !== State.RESULT) return;
    // Use the ready file at once so the share sheet opens inside the tap (iOS rule).
    if (shareFile) { Share.share(shareFile); return; }
    shareReady?.then((f) => { shareFile = f; Share.share(f); });
  }

  // ---------------------------------------------------------------- loops + lifecycle
  let raf = 0;
  function frame(now) {
    if (!alive) return;
    rafAnalyze(now);
    updateBattle(now);
    for (const s of sides) {
      if (!solo || s === you) s.ov.draw(now);
    }
    raf = requestAnimationFrame(frame);
  }

  const onResize = () => { for (const s of sides) s.ov.resize(); };
  window.addEventListener('resize', onResize);

  async function lockScreen() {
    try { wakeLock = await navigator.wakeLock?.request('screen'); } catch (e) { wakeLock = null; }
  }

  function onVisibility() {
    if (document.hidden) {
      Audio.stopSong();
      if (state === State.BATTLE) toIdle();
      Camera.stop();
      camOk = false;
    } else if (alive && state !== State.RESULT) {
      lockScreen();
      startCamera().then(() => { if (camOk) hideGate(); });
    }
  }
  document.addEventListener('visibilitychange', onVisibility);

  // Debug hook for the headless smoke test (?debug=1): lets it fire fake move hits.
  if (new URLSearchParams(location.search).has('debug')) window.__mogGame = { them, you, showHits, Move };

  applyLayout();
  you.video.classList.add('mirror');
  if (!solo) you.video.classList.add('idle');
  if (!solo) note.classList.remove('hidden');
  raf = requestAnimationFrame(frame);
  lockScreen();
  boot();

  return function close() {
    alive = false;
    cancelAnimationFrame(raf);
    closeSheet();
    Audio.stopSong();
    Camera.stop();
    window.removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', onVisibility);
    try { wakeLock?.release(); } catch (e) { /* ignore */ }
  };
}
