// Share result card (port of ShareCard.kt): 1080×1350 PNG with scores, winner, tier, a funny caption, app name,
// face crops. Shared with navigator.share({files}) (iOS Safari supports it); download as a fallback.
// Privacy rule: only faces of people at this phone.
import { Tn, grad, FONT } from './tokens.js';
import { t, f1 } from './i18n.js';
import { tier } from './scoring.js';
import { toast } from './ui.js';

export const W = 1080, H = 1350;

function text(c, s, cx, base, size, font, color) {
  c.font = font(size); c.fillStyle = color;
  let w = c.measureText(s).width;
  if (w > W - 80) { c.font = font(size * (W - 80) / w); w = c.measureText(s).width; }
  c.fillText(s, cx - w / 2, base);
}

function wrapText(c, s, cx, base, size, font, color, maxW) {
  c.font = font(size); c.fillStyle = color;
  const lines = [];
  let cur = '';
  for (const word of s.split(' ')) {
    const tt = cur ? cur + ' ' + word : word;
    if (c.measureText(tt).width <= maxW || !cur) cur = tt; else { lines.push(cur); cur = word; }
  }
  if (cur) lines.push(cur);
  lines.slice(0, 3).forEach((l, i) => c.fillText(l, cx - c.measureText(l).width / 2, base + i * size * 1.25));
}

function crown(c, cx, top, w) {
  const hh = w * 0.55;
  c.beginPath();
  c.moveTo(cx - w / 2, top + hh); c.lineTo(cx - w / 2, top + hh * 0.25); c.lineTo(cx - w / 4, top + hh * 0.6);
  c.lineTo(cx, top); c.lineTo(cx + w / 4, top + hh * 0.6); c.lineTo(cx + w / 2, top + hh * 0.25); c.lineTo(cx + w / 2, top + hh);
  c.closePath();
  c.fillStyle = grad(c, cx - w / 2, top, cx + w / 2, top + hh); c.fill();
}

function person(c, who, cx, top, size, isWinner) {
  const r = size / 2, cy = top + r;
  c.beginPath(); c.arc(cx, cy, r + 14, 0, Math.PI * 2);
  c.lineWidth = isWinner ? 16 : 8;
  c.strokeStyle = isWinner ? grad(c, cx - r, cy - r, cx + r, cy + r) : who.color;
  c.stroke();
  if (who.face) {
    c.save();
    c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.clip();
    c.drawImage(who.face, cx - r, cy - r, size, size);
    c.restore();
  } else {
    c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fillStyle = Tn.SURFACE_2; c.fill();
    text(c, (who.name[0] || '?').toUpperCase(), cx, cy + size * 0.13, size * 0.38, FONT.heavy, who.color);
  }
  if (isWinner) crown(c, cx, top - 70, 120);
  c.font = FONT.uiBold(44);
  let name = who.name;
  while (name.length > 3 && c.measureText(name).width > size + 120) name = name.slice(0, -2) + '…';
  text(c, name, cx, cy + r + 80, 44, FONT.uiBold, who.color);
  text(c, f1(who.score), cx, cy + r + 200, 120, FONT.heavy, Tn.TEXT);
  text(c, tier(who.score), cx, cy + r + 260, 40, FONT.uiBold, Tn.MUTED);
}

/**
 * d = {title, left: {name, score, face: canvas|null, color}, right: same|null, winner: 0|1|2, rankLine, caption}
 * Returns the card canvas.
 */
export function render(d) {
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  c.fillStyle = Tn.BG; c.fillRect(0, 0, W, H);
  c.fillStyle = grad(c, 0, 0, W, 0); c.fillRect(0, 0, W, 18);
  text(c, t('app_name').toUpperCase(), W / 2, 110, 54, FONT.heavy, Tn.TEXT);

  // Verdict title on a gradient pill.
  c.font = FONT.heavy(104);
  let tw = c.measureText(d.title).width;
  const maxTitle = W - 140;
  const ts = tw > maxTitle ? 104 * maxTitle / tw : 104;
  c.font = FONT.heavy(ts); tw = c.measureText(d.title).width;
  const x0 = W / 2 - tw / 2 - 48, y0 = 170, x1 = W / 2 + tw / 2 + 48, y1 = 170 + ts * 1.45;
  const rr = (y1 - y0) / 2;
  c.beginPath();
  c.moveTo(x0 + rr, y0); c.arcTo(x1, y0, x1, y1, rr); c.arcTo(x1, y1, x0, y1, rr); c.arcTo(x0, y1, x0, y0, rr); c.arcTo(x0, y0, x1, y0, rr);
  c.fillStyle = grad(c, x0, y0, x1, y1); c.fill();
  c.fillStyle = Tn.ON_GRADIENT;
  c.textBaseline = 'middle';
  c.fillText(d.title, W / 2 - tw / 2, (y0 + y1) / 2 + 4);
  c.textBaseline = 'alphabetic';

  const top = 470;
  if (!d.right) person(c, d.left, W / 2, top, 360, d.winner === 1);
  else {
    person(c, d.left, W * 0.27, top, 300, d.winner === 1);
    person(c, d.right, W * 0.73, top, 300, d.winner === 2);
    text(c, 'VS', W / 2, top + 170, 64, FONT.heavy, Tn.MUTED);
  }
  text(c, d.rankLine, W / 2, 1080, 44, FONT.uiBold, Tn.TEXT);
  wrapText(c, '“' + d.caption + '”', W / 2, 1160, 46, FONT.display, Tn.MUTED, W - 140);
  c.fillStyle = grad(c, 0, 0, W, 0); c.fillRect(0, H - 18, W, 18);
  text(c, t('x_share_footer'), W / 2, H - 52, 34, FONT.uiBold, Tn.SUBTLE);
  return cv;
}

/** Renders the card to a PNG File (do this before the tap, so the share call stays inside the tap). */
export async function prepare(d) {
  const cv = render(d);
  const blob = await new Promise((res) => cv.toBlob(res, 'image/png'));
  if (!blob) throw new Error('toBlob failed');
  return { file: new File([blob], `mog1v1_${Date.now()}.png`, { type: 'image/png' }), text: d.caption + ' #mog1v1' };
}

/** Share sheet with the image; download fallback. Call from a tap. */
export async function share(prepared) {
  if (!prepared) { toast(t('x_share_failed')); return; }
  const { file, text: caption } = prepared;
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], text: caption });
      return;
    }
  } catch (e) {
    if (e?.name === 'AbortError') return; // user closed the share sheet
    console.warn('[mog] share', e);
  }
  try {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url; a.download = file.name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    toast(t('w_download'));
  } catch (e) { toast(t('x_share_failed')); }
}
