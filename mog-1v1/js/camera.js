// One camera at a time (iOS runs one camera stream at a time).
// start(video, 'user'|'environment'): stops the old track first, then opens the new one.

let stream = null;
let owner = null;

export function stop() {
  if (stream) for (const tr of stream.getTracks()) { try { tr.stop(); } catch (e) { /* ignore */ } }
  stream = null;
  if (owner) { try { owner.srcObject = null; } catch (e) { /* ignore */ } }
  owner = null;
}

export async function start(video, facing) {
  stop();
  if (!navigator.mediaDevices?.getUserMedia) {
    const e = new Error(window.isSecureContext ? 'no camera api' : 'insecure');
    e.name = window.isSecureContext ? 'NotSupportedError' : 'SecurityError';
    throw e;
  }
  const s = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } },
  });
  stream = s;
  owner = video;
  video.muted = true;
  video.setAttribute('playsinline', '');
  video.setAttribute('muted', '');
  video.srcObject = s;
  await video.play().catch(() => { /* iOS: retried on the next tap */ });
  if (!video.videoWidth) {
    await new Promise((res) => {
      const done = () => { video.removeEventListener('loadedmetadata', done); res(); };
      video.addEventListener('loadedmetadata', done);
      setTimeout(done, 3000);
    });
  }
  return s;
}

export const active = () => stream;
