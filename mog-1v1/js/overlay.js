// Draws on top of one camera half (port of FaceOverlay.kt): 10 glowing key points coloured by scan status,
// fingertips, label pill, live score HUD (score, tier, Dom, Flaw, moves, xN badge), "+0.3" deltas,
// hint pill, scan line, move pop-ups, big combo text with flash + shake, turn pill, banner, walk-out card, result.
// Landmarks come in source-image pixels; the source is shown "cover" (centre crop), like FILL_CENTER.

import { Tn, grad, FONT } from './tokens.js';
import { t, f1, sf1, sf2 } from './i18n.js';

export const TURN_NONE = 0, TURN_OWNER = 1, TURN_WAIT = 2;
const SHAKE_MS = 250;
const HAND_POINTS = [0, 4, 8, 12, 16, 20];
const KEY_POINTS = [33, 133, 263, 362, 172, 397, 234, 454, 10, 152];
const GOOD = '#53B16C', WARN = '#D4A21F', LOST = '#FF6B6B';

const asc = (size) => -0.93 * size; // Android-like font metrics (ascent is negative)
const desc = (size) => 0.24 * size;

function rrect(c, x0, y0, x1, y1, r) {
  r = Math.max(0, Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2));
  c.beginPath();
  c.moveTo(x0 + r, y0);
  c.arcTo(x1, y0, x1, y1, r);
  c.arcTo(x1, y1, x0, y1, r);
  c.arcTo(x0, y1, x0, y0, r);
  c.arcTo(x0, y0, x1, y0, r);
  c.closePath();
}

/** Shorten text with "…" until it fits maxW (same loop as the Android code). */
function ellipsize(c, text, maxW) {
  let s = text;
  while (s.length > 3 && c.measureText(s).width > maxW) s = s.slice(0, -2) + '…';
  return s;
}

export class Overlay {
  constructor(canvas, top) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.top = top;
    this.label = '';
    this.labelColor = Tn.TEXT;
    this.hint = null;
    this.topInset = 0;
    this.bottomInset = 0;
    this.pts = null; this.srcW = 1; this.srcH = 1; this.status = 'LOST';
    this.freeze = null; // canvas with the best frame (source pixels), drawn under everything
    this.liveScore = null; this.liveTier = null; this.dom = null; this.flaw = null;
    this.delta = null; this.deltaUntil = 0;
    this.movesBonus = 0;
    this.popText = null; this.popBonus = null; this.popGood = true; this.popSub = null; this.popStart = 0;
    this.hands = null;
    this.comboText = null; this.comboMult = 1; this.comboStart = 0; this.comboTilt = 0;
    this.badgeMult = 0; this.badgeLeft = 0;
    this.turnState = TURN_NONE; this.turnText = null;
    this.bannerText = null; this.bannerSub = null; this.bannerLine = null; this.bannerStart = 0;
    this.intro = null; this.introStart = 0;
    this.scanning = false; this.scanStart = 0;
    this.result = null; this.resultStart = 0;
    this.w = 1; this.h = 1;
  }

  /** Match the canvas to its CSS size (devicePixelRatio, capped at 2 for speed). */
  resize() {
    const r = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
    this.w = r.width; this.h = r.height; this.dpr = dpr;
  }

  setFace(points, sourceW, sourceH, status) { this.pts = points; this.srcW = Math.max(1, sourceW); this.srcH = Math.max(1, sourceH); this.status = status; }

  setLive(score, tier, dominant, flawText, now = performance.now()) {
    const old = this.liveScore;
    this.liveScore = score; this.liveTier = tier; this.dom = dominant; this.flaw = flawText;
    if (old != null && score != null) {
      const d = Math.round((Math.round(score * 10) / 10 - Math.round(old * 10) / 10) * 10) / 10;
      if (d >= 0.2) { this.delta = '+' + d.toFixed(1); this.deltaUntil = now + 750; }
    }
  }

  setHands(h) { this.hands = h; }

  popCombo(text, mult, now = performance.now()) {
    this.comboText = text;
    this.comboMult = Math.max(1, Math.min(5, mult));
    this.comboStart = now;
    this.comboTilt = (Math.random() < 0.5 ? 1 : -1) * (3 + 1.5 * this.comboMult);
  }

  setCombo(mult, left) { this.badgeMult = mult; this.badgeLeft = left; }
  setTurn(state, text) { this.turnState = state; this.turnText = text; }
  popBanner(text, sub, line = null, now = performance.now()) { this.bannerText = text; this.bannerSub = sub; this.bannerLine = line; this.bannerStart = now; }
  setIntro(card, now = performance.now()) { this.intro = card; this.introStart = now; }
  setMoves(bonus) { this.movesBonus = bonus; }

  popMove(name, bonus, sub = null, now = performance.now()) {
    this.popText = name; this.popSub = sub; this.popBonus = sf2(bonus); this.popGood = bonus > 0; this.popStart = now;
  }

  setScanning(on, now = performance.now()) { if (on !== this.scanning) { this.scanning = on; this.scanStart = now; } }
  setResult(r, now = performance.now()) { this.result = r; this.resultStart = now; }

  // ---------------------------------------------------------------- draw

  draw(now) {
    const c = this.ctx;
    const w = this.w, h = this.h;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    this.sc = Math.max(w / this.srcW, h / this.srcH);
    this.ox = (w - this.srcW * this.sc) / 2;
    this.oy = (h - this.srcH * this.sc) / 2;
    const res = this.result;

    if (this.freeze) c.drawImage(this.freeze, this.ox, this.oy, this.srcW * this.sc, this.srcH * this.sc);

    // Short shake right after a combo hit (≤ 250 ms).
    const shakeAge = now - this.comboStart;
    const shaking = this.comboText != null && shakeAge < SHAKE_MS;
    if (shaking) {
      const k = (1 - shakeAge / SHAKE_MS) * (2 + this.comboMult * 1.6);
      c.save();
      c.translate(Math.random() * 2 * k - k, Math.random() * 2 * k - k);
    }

    if (res) { c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(0, 0, w, h); }
    if (this.turnState === TURN_WAIT && !res) { c.fillStyle = 'rgba(19,16,14,0.5)'; c.fillRect(0, 0, w, h); }
    this.drawMesh(c, !!res);
    if (!res) this.drawHands(c);

    if (this.scanning) {
      const ph = ((now - this.scanStart) % 2800) / 1400;
      const pos = ph <= 1 ? ph : 2 - ph;
      const y = this.topInset + (h - this.topInset - this.bottomInset) * pos;
      c.globalAlpha = 200 / 255;
      c.fillStyle = grad(c, 0, y, w, y);
      c.fillRect(0, y - 1.5, w, 3);
      c.globalAlpha = 1;
    }

    const pad = 16;
    const labelText = res?.name ? `${this.label} · ${res.name}` : this.label;
    const labelBottom = this.drawPill(c, labelText, pad, this.topInset + pad, this.labelColor, Tn.ON_PRIMARY, 15, FONT.uiBold);

    if (res) {
      this.drawResult(c, res, w, h, pad, now);
      if (res.winner) {
        c.lineWidth = 5;
        c.strokeStyle = grad(c, 0, 0, w, h);
        c.strokeRect(2.5, 2.5, w - 5, h - 5);
      }
    } else {
      this.drawHud(c, pad, labelBottom + 8, now);
      this.drawTurnPill(c, w);
      if (!this.intro && this.hint) this.drawHint(c, this.hint, w, h);
    }
    if (this.intro) this.drawIntro(c, this.intro, w, h, now);
    this.drawBanner(c, w, h, now);
    this.drawPop(c, w, h, now);
    this.drawCombo(c, w, h, now);
    if (shaking) c.restore();
  }

  mapX(x) { return this.ox + x * this.sc; }
  mapY(y) { return this.oy + y * this.sc; }

  dot(c, x, y, r, color, dim) {
    c.fillStyle = color;
    c.globalAlpha = (dim ? 40 : 70) / 255;
    c.beginPath(); c.arc(x, y, r * 2.2, 0, Math.PI * 2); c.fill(); // glow
    c.globalAlpha = (dim ? 150 : 255) / 255;
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#FFFFFF';
    c.globalAlpha = (dim ? 120 : 220) / 255;
    c.beginPath(); c.arc(x, y, r * 0.4, 0, Math.PI * 2); c.fill(); // bright core
    c.globalAlpha = 1;
  }

  /** Only a few glowing key points (like Omoggle), so the face stays visible. */
  drawMesh(c, dim) {
    const p = this.pts;
    if (!p || p.length < 468) return;
    const col = this.status === 'PERFECT' ? GOOD : this.status === 'WARNING' ? WARN : LOST;
    for (const i of KEY_POINTS) this.dot(c, this.mapX(p[i].x), this.mapY(p[i].y), 4, col, dim);
  }

  drawHands(c) {
    const hs = this.hands;
    if (!hs) return;
    for (const hd of hs) {
      if (hd.pts.length < 21) continue;
      for (const i of HAND_POINTS) this.dot(c, this.mapX(hd.pts[i].x), this.mapY(hd.pts[i].y), 3, this.labelColor, false);
    }
  }

  drawPill(c, text, x, y, bg, fg, size, font) {
    c.font = font(size);
    const tw = c.measureText(text).width;
    const ph = size * 1.9;
    rrect(c, x, y, x + tw + size * 1.6, y + ph, ph / 2);
    c.fillStyle = bg; c.fill();
    c.fillStyle = fg;
    c.textBaseline = 'middle';
    c.fillText(text, x + size * 0.8, y + ph / 2 + 1);
    c.textBaseline = 'alphabetic';
    return y + ph;
  }

  drawTurnPill(c, w) {
    const text = this.turnText;
    if (!text || this.turnState === TURN_NONE) return;
    c.font = FONT.uiBold(14);
    const tw = c.measureText(text).width;
    const ph = 34;
    const y = this.topInset + 16;
    const x = w - 16 - tw - 28;
    rrect(c, x, y, x + tw + 28, y + ph, ph / 2);
    if (this.turnState === TURN_OWNER) { c.fillStyle = grad(c, x, y, x + tw + 28, y + ph); c.fill(); c.fillStyle = Tn.ON_GRADIENT; }
    else { c.fillStyle = 'rgba(19,16,14,0.8)'; c.fill(); c.fillStyle = Tn.MUTED; }
    c.textBaseline = 'middle';
    c.fillText(text, x + 14, y + ph / 2 + 1);
    c.textBaseline = 'alphabetic';
  }

  drawHud(c, x, y, now) {
    const cardW = 168;
    const s = this.liveScore;
    const hasTraits = s != null && this.dom != null;
    const hasMoves = this.movesBonus !== 0;
    const cardH = (hasTraits ? 118 : 70) + (hasMoves ? 24 : 0);
    rrect(c, x, y, x + cardW, y + cardH, 12);
    c.fillStyle = 'rgba(19,16,14,0.7)'; c.fill();
    const ix = x + 12;
    c.font = FONT.uiBold(11); c.fillStyle = Tn.SUBTLE;
    c.fillText(t('live_score'), ix, y + 18);
    c.font = FONT.heavy(30); c.fillStyle = Tn.TEXT;
    const sText = s != null ? f1(s) : '–.–';
    const base = y + 50;
    c.fillText(sText, ix, base);
    const sw = c.measureText(sText).width;
    if (s != null && this.liveTier) {
      c.font = FONT.display(18); c.fillStyle = this.labelColor;
      c.fillText(this.liveTier, ix + sw + 8, base);
    }
    if (this.delta && now < this.deltaUntil) {
      c.font = FONT.uiBold(14); c.fillStyle = GOOD;
      c.fillText(this.delta, x + cardW - 12 - c.measureText(this.delta).width, y + 18);
    }
    if (hasTraits) {
      this.drawTrait(c, t('dom'), this.dom, ix, y + 80, cardW - 24, Tn.TEXT);
      this.drawTrait(c, t('flaw'), this.flaw || '', ix, y + 104, cardW - 24, Tn.DANGER);
    }
    if (hasMoves) {
      c.font = FONT.uiBold(13);
      c.fillStyle = this.movesBonus > 0 ? GOOD : Tn.DANGER;
      c.fillText(t('moves_hud', sf2(this.movesBonus)), ix, y + cardH - 12);
    }
    this.drawBadge(c, x + cardW + 12, y + 6);
  }

  drawTrait(c, k, v, x, y, w, col) {
    c.font = FONT.uiBold(12);
    c.fillStyle = Tn.SUBTLE;
    c.fillText(k, x, y);
    c.fillStyle = col;
    const kw = 40;
    c.fillText(ellipsize(c, v, w - kw), x + kw, y);
  }

  drawBadge(c, x, y) {
    if (this.badgeMult < 2) return;
    const r = 28, cx = x + r, cy = y + r;
    c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2);
    c.fillStyle = grad(c, cx - r, cy - r, cx + r, cy + r); c.fill();
    // Time left in the chain.
    c.beginPath();
    c.arc(cx, cy, r + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * this.badgeLeft);
    c.lineWidth = 3; c.lineCap = 'round'; c.strokeStyle = Tn.TEXT; c.stroke();
    c.lineCap = 'butt';
    c.font = FONT.heavy(22); c.fillStyle = Tn.ON_GRADIENT;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('x' + this.badgeMult, cx, cy + 1);
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  }

  drawHint(c, text, w, h) {
    c.font = FONT.uiBold(16);
    const s = ellipsize(c, text, w - 64);
    const tw = c.measureText(s).width;
    const ph = 40;
    const y = h - this.bottomInset - ph - 16;
    rrect(c, (w - tw) / 2 - 16, y, (w + tw) / 2 + 16, y + ph, ph / 2);
    c.fillStyle = 'rgba(19,16,14,0.8)'; c.fill();
    c.fillStyle = Tn.TEXT;
    c.textBaseline = 'middle';
    c.fillText(s, (w - tw) / 2, y + ph / 2 + 1);
    c.textBaseline = 'alphabetic';
  }

  /** "YOUR TURN" banner: 250 ms punch in, hold, fade out; 1.4 s in total. */
  drawBanner(c, w, h, now) {
    const text = this.bannerText;
    if (!text) return;
    const age = now - this.bannerStart;
    if (age > 1400) { this.bannerText = null; return; }
    const scale = age < 150 ? 0.5 + (0.7 * age) / 150 : age < 250 ? 1.2 - (0.2 * (age - 150)) / 100 : 1;
    const alpha = age > 1150 ? Math.max(0, Math.min(1, (1400 - age) / 250)) : 1;
    const cy = this.topInset + (h - this.topInset - this.bottomInset) * 0.5;
    c.save();
    c.translate(w / 2, cy); c.scale(scale, scale); c.translate(-w / 2, -cy);
    c.globalAlpha = alpha;
    c.font = FONT.heavy(40);
    let tw = c.measureText(text).width;
    const maxW = w / scale - 32 - 48;
    let size = 40;
    if (tw > maxW) { size = 40 * maxW / tw; c.font = FONT.heavy(size); tw = c.measureText(text).width; }
    const top = cy - 36, bottom = cy + 36;
    rrect(c, w / 2 - tw / 2 - 24, top, w / 2 + tw / 2 + 24, bottom, 20);
    c.fillStyle = grad(c, w / 2 - tw / 2 - 24, top, w / 2 + tw / 2 + 24, bottom); c.fill();
    c.fillStyle = Tn.ON_GRADIENT;
    c.textBaseline = 'middle';
    c.fillText(text, w / 2 - tw / 2, cy + 2);
    c.textBaseline = 'alphabetic';
    if (this.bannerSub) {
      c.font = FONT.uiBold(16); c.fillStyle = Tn.TEXT;
      const sw = c.measureText(this.bannerSub).width;
      c.fillText(this.bannerSub, w / 2 - sw / 2, bottom + 26);
    }
    if (this.bannerLine) {
      const y = bottom + (this.bannerSub ? 42 : 16);
      this.drawSubLine(c, this.bannerLine, w / scale, w / 2, y, alpha);
    }
    c.restore();
  }

  /** Walk-out card: name, tier, song. Pops in over 250 ms, then stays until cleared. */
  drawIntro(c, card, w, h, now) {
    const age = now - this.introStart;
    const scale = age < 250 ? 0.75 + (0.25 * age) / 250 : 1;
    const alpha = age < 250 ? age / 250 : 1;
    const cy = this.topInset + (h - this.topInset - this.bottomInset) * 0.5;
    const cw = Math.min(w - 64, 340);
    const ch = card.tier ? 150 : 124;
    c.save();
    c.translate(w / 2, cy); c.scale(scale, scale); c.translate(-w / 2, -cy);
    c.globalAlpha = alpha;
    const x0 = w / 2 - cw / 2, y0 = cy - ch / 2, x1 = w / 2 + cw / 2, y1 = cy + ch / 2;
    rrect(c, x0, y0, x1, y1, 20);
    c.fillStyle = 'rgba(19,16,14,0.9)'; c.fill();
    c.lineWidth = 5; c.strokeStyle = grad(c, x0, y0, x1, y1); c.stroke();
    let y = y0 + 48;
    c.font = FONT.heavy(34); c.fillStyle = Tn.TEXT;
    const name = ellipsize(c, card.name, cw - 32);
    c.fillText(name, w / 2 - c.measureText(name).width / 2, y);
    if (card.tier) {
      y += 30;
      c.font = FONT.display(20); c.fillStyle = this.labelColor;
      c.fillText(card.tier, w / 2 - c.measureText(card.tier).width / 2, y);
    }
    y += 34;
    c.font = FONT.uiBold(15); c.fillStyle = Tn.MUTED;
    const song = '♪ ' + card.song;
    c.fillText(song, w / 2 - c.measureText(song).width / 2, y);
    c.restore();
  }

  /** Combo text: 0–120 ms punch to 130 %, 120–250 ms settle, hold, fade out at 1.0–1.3 s. Flash 0–200 ms. */
  drawCombo(c, w, h, now) {
    const text = this.comboText;
    if (!text) return;
    const age = now - this.comboStart;
    if (age > 1300) { this.comboText = null; return; }
    if (age < 200) {
      c.globalAlpha = (0.18 + 0.05 * this.comboMult) * (1 - age / 200);
      c.fillStyle = grad(c, 0, 0, w, h);
      c.fillRect(0, 0, w, h);
      c.globalAlpha = 1;
    }
    const scale = age < 120 ? 0.3 + (1.0 * age) / 120 : age < 250 ? 1.3 - (0.3 * (age - 120)) / 130 : 1;
    const alpha = age > 1000 ? Math.max(0, Math.min(1, (1300 - age) / 300)) : 1;
    const cy = this.topInset + (h - this.topInset - this.bottomInset) * 0.42 - 72;
    c.save();
    const rot = this.comboTilt * (age < 250 ? 1.6 - (0.6 * age) / 250 : 1);
    c.translate(w / 2, cy); c.rotate((rot * Math.PI) / 180); c.scale(scale, scale); c.translate(-w / 2, -cy);
    c.globalAlpha = alpha;
    let size = 34 + 6 * this.comboMult;
    c.font = FONT.heavy(size);
    let tw = c.measureText(text).width;
    const maxW = w - 32;
    if (tw > maxW) { size *= maxW / tw; c.font = FONT.heavy(size); tw = maxW; }
    const base = cy - (asc(size) + desc(size)) / 2;
    c.lineJoin = 'round'; c.lineWidth = 5; c.strokeStyle = Tn.ON_GRADIENT;
    c.strokeText(text, w / 2 - tw / 2, base);
    c.fillStyle = grad(c, w / 2 - tw / 2, base + asc(size), w / 2 + tw / 2, base);
    c.fillText(text, w / 2 - tw / 2, base);
    if (this.comboMult >= 2) {
      const m = 'x' + this.comboMult;
      c.font = FONT.heavy(22 + 2 * this.comboMult);
      const mw = c.measureText(m).width;
      c.strokeText(m, w / 2 - mw / 2, base + 34);
      c.fillStyle = Tn.TEXT;
      c.fillText(m, w / 2 - mw / 2, base + 34);
    }
    c.restore();
  }

  drawPop(c, w, h, now) {
    const text = this.popText;
    if (!text) return;
    const age = now - this.popStart;
    if (age > 1300) { this.popText = null; return; }
    const scale = age < 150 ? 0.7 + (0.3 * age) / 150 : 1;
    const alpha = age > 1050 ? Math.max(0, Math.min(1, (1300 - age) / 250)) : 1;
    const cy = this.topInset + (h - this.topInset - this.bottomInset) * 0.42;
    c.save();
    c.translate(w / 2, cy); c.scale(scale, scale);
    c.font = FONT.heavy(26);
    const tw = c.measureText(text).width;
    const bonus = this.popBonus || '';
    c.font = FONT.uiBold(18);
    const bw = c.measureText(bonus).width;
    const ph = 56;
    const total = tw + 12 + bw;
    // Long names (two moves on one frame): shrink to fit the half.
    const fit = Math.min(1, (w - 24) / (total + 40));
    if (fit < 1) c.scale(fit, fit);
    c.translate(-w / 2, -cy);
    c.globalAlpha = alpha;
    const x0 = w / 2 - total / 2 - 20, x1 = w / 2 + total / 2 + 20;
    rrect(c, x0, cy - ph / 2, x1, cy + ph / 2, ph / 2);
    c.fillStyle = this.popGood ? grad(c, x0, cy - ph / 2, x1, cy + ph / 2) : Tn.DANGER;
    c.fill();
    c.fillStyle = Tn.ON_GRADIENT;
    c.textBaseline = 'middle';
    const xt = w / 2 - total / 2;
    c.font = FONT.heavy(26); c.fillText(text, xt, cy + 2);
    c.font = FONT.uiBold(18); c.fillText(bonus, xt + tw + 12, cy + 2);
    c.textBaseline = 'alphabetic';
    c.restore();
    if (this.popSub) this.drawSubLine(c, this.popSub, w, w / 2, cy + ph / 2 + 12, alpha);
  }

  /** One funny line on a dark pill, centred at cx, top at top, shrunk to fit w − 56. */
  drawSubLine(c, text, w, cx, top, alpha) {
    let size = 16;
    c.font = FONT.uiBold(size);
    let tw = c.measureText(text).width;
    const maxW = w - 56;
    if (tw > maxW && tw > 0) { size *= maxW / tw; c.font = FONT.uiBold(size); tw = maxW; }
    const th = desc(size) - asc(size);
    c.save();
    c.globalAlpha = (230 / 255) * alpha;
    rrect(c, cx - tw / 2 - 12, top, cx + tw / 2 + 12, top + th + 12, (th + 12) / 2);
    c.fillStyle = 'rgba(19,16,14,0.9)'; c.fill();
    c.globalAlpha = alpha;
    c.fillStyle = Tn.TEXT;
    c.fillText(text, cx - tw / 2, top + 6 - asc(size));
    c.restore();
  }

  drawResult(c, r, w, h, pad, now) {
    const k = Math.min(1, (now - this.resultStart) / 300);
    const shown = r.score * k;
    const size = 88;
    c.font = FONT.heavy(size);
    const scoreText = f1(shown);
    const blockH = desc(size) - asc(size) + (r.extra ? 54 : 30);
    const baseTop = this.top ? this.topInset + pad + 44 : h - this.bottomInset - pad - blockH;
    const baseline = baseTop - asc(size);
    const sw = c.measureText(scoreText).width;
    c.fillStyle = r.winner ? grad(c, pad, baseTop, pad + sw, baseline) : Tn.TEXT;
    c.fillText(scoreText, pad, baseline);
    c.font = FONT.uiBold(20); c.fillStyle = Tn.MUTED;
    c.fillText('/10', pad + sw + 6, baseline);
    c.font = FONT.display(26); c.fillStyle = Tn.TEXT;
    c.fillText(r.tier, pad, baseline + desc(size) + 26);
    if (r.extra) {
      c.font = FONT.uiBold(15); c.fillStyle = Tn.MUTED;
      c.fillText(r.extra, pad, baseline + desc(size) + 50);
    }
    if (r.winner) drawCrown(c, pad + sw + 14, baseline - 62, 34);
  }
}

/** Gradient crown (also used by the share card). */
export function drawCrown(c, x, y, s) {
  c.beginPath();
  c.moveTo(x, y + s * 0.8);
  c.lineTo(x, y + s * 0.2);
  c.lineTo(x + s * 0.28, y + s * 0.5);
  c.lineTo(x + s * 0.5, y);
  c.lineTo(x + s * 0.72, y + s * 0.5);
  c.lineTo(x + s, y + s * 0.2);
  c.lineTo(x + s, y + s * 0.8);
  c.closePath();
  c.fillStyle = grad(c, x, y, x + s, y + s);
  c.fill();
}
