// Small DOM helpers: elements, buttons, bottom sheets, award pops, toasts.
import { Tn } from './tokens.js';

/** h('div', {class: 'x', onclick}, child, 'text', ...) */
export function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (k === 'text') e.textContent = v;
    else if (k === 'html') e.innerHTML = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) {
    if (c == null || c === false) continue;
    e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return e;
}

/** Button. style: primary | outline | danger | gradient | chip */
export function btn(label, style, onClick, extra = {}) {
  return h('button', { type: 'button', class: `btn btn-${style}`, onclick: (ev) => { ev.stopPropagation(); onClick?.(ev); }, ...extra }, label);
}

/** Horizontal progress bar 0..10 (or 0..1 with max = 1). */
export function bar(value, color, leading = true, max = 10) {
  const f = Math.max(0.02, Math.min(1, value / max));
  return h('div', { class: 'bar' }, h('div', { class: 'bar-fill', style: { width: `${f * 100}%`, background: color, opacity: leading ? 1 : 0.55 } }));
}

/** Round face picture: src = canvas | url | null. */
export function face(src, size, ring = null) {
  let inner;
  if (src instanceof HTMLCanvasElement) {
    inner = h('img', { class: 'face-img', alt: '', src: src.toDataURL('image/jpeg', 0.85) });
  } else if (typeof src === 'string') {
    inner = h('img', { class: 'face-img', alt: '', src });
  } else {
    inner = h('div', { class: 'face-img face-empty' });
  }
  inner.style.width = inner.style.height = size + 'px';
  if (!ring) return inner;
  return h('div', { class: 'face-ring', style: { borderColor: ring } }, inner);
}

// ---------------------------------------------------------------- sheets

let sheet = null;
let onSheetClose = null;

/** Bottom sheet. build(card) fills it. Returns the card. */
export function showSheet(build, onClose = null) {
  closeSheet();
  const card = h('div', { class: 'sheet-card', role: 'dialog', 'aria-modal': 'true', onclick: (e) => e.stopPropagation() });
  const dim = h('div', { class: 'sheet-dim', onclick: () => closeSheet() }, card);
  build(card);
  document.body.append(dim);
  requestAnimationFrame(() => dim.classList.add('open'));
  sheet = dim;
  onSheetClose = onClose;
  return card;
}

export function closeSheet() {
  if (!sheet) return;
  const s = sheet; sheet = null;
  const cb = onSheetClose; onSheetClose = null;
  s.remove();
  cb?.();
}

export const sheetOpen = () => !!sheet;

/** Scroll area inside a sheet. */
export const scroller = (...kids) => h('div', { class: 'sheet-scroll' }, ...kids);

// ---------------------------------------------------------------- pops + toast

const popQueue = [];
let popBusy = false;

/** Gradient cards at the top (streak, daily challenge, badge). One after another, 2.6 s each. */
export function pops(list) {
  for (const p of list) popQueue.push(p);
  if (!popBusy) nextPop();
}

function nextPop() {
  const p = popQueue.shift();
  if (!p) { popBusy = false; return; }
  popBusy = true;
  const card = h('div', { class: 'pop', role: 'status' }, h('div', { class: 'pop-title' }, p.title), p.sub ? h('div', { class: 'pop-sub' }, p.sub) : null);
  document.body.append(card);
  requestAnimationFrame(() => card.classList.add('in'));
  setTimeout(() => { card.classList.remove('in'); setTimeout(() => { card.remove(); nextPop(); }, 280); }, 2600);
}

export function toast(msg) {
  const e = h('div', { class: 'toast', role: 'status' }, msg);
  document.body.append(e);
  requestAnimationFrame(() => e.classList.add('in'));
  setTimeout(() => { e.classList.remove('in'); setTimeout(() => e.remove(), 250); }, 2200);
}

export { Tn };
