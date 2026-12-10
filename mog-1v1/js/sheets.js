// Shared sheets: top list, one player (rename, song, set me, delete), song picker chips.
import { h, btn, showSheet, closeSheet, face, scroller } from './ui.js';
import { t, f1 } from './i18n.js';
import { Tn } from './tokens.js';
import * as S from './scoring.js';
import * as Lines from './lines.js';
import { SONGS, songName } from './songs.js';
import * as Audio from './audio.js';

const SONG_PREVIEW_MS = 5000;

/** Row of song chips. Tap = pick + preview. Returns {el, refresh}. */
export function songPicker(current, onPick) {
  const chips = [];
  const row = h('div', { class: 'chip-row' });
  const refresh = () => { for (const [el, id] of chips) el.classList.toggle('sel', current() === id); };
  for (const s of SONGS) {
    const c = btn(t('song_chip', songName(s.id)), 'chip', () => { onPick(s.id); refresh(); Audio.playSong(s.id, SONG_PREVIEW_MS); });
    chips.push([c, s.id]);
    row.append(c);
  }
  refresh();
  return { el: row, refresh };
}

async function setFace(el, players, p) {
  const u = await players.faceUrl(p);
  if (u && el.isConnected !== undefined) {
    const img = el.querySelector('img,.face-empty') || el;
    if (img.tagName === 'IMG') img.src = u;
    else { const n = h('img', { class: 'face-img', alt: '', src: u }); n.style.width = img.style.width; n.style.height = img.style.height; img.replaceWith(n); }
  }
}

/** A face circle that fills itself from IndexedDB. */
export function playerFace(players, p, size, ring = null) {
  const el = face(null, size, ring);
  setFace(el, players, p);
  return el;
}

export function openTopList(players) {
  showSheet((card) => {
    card.append(h('h2', { class: 'sheet-title' }, t('top_list')));
    const list = h('div', { class: 'list' });
    const sorted = [...players.all].sort((a, b) => b.best - a.best || b.elo - a.elo);
    if (!sorted.length) {
      list.append(h('div', { class: 'display-line' }, Lines.get('EMPTY_TOP_LIST')));
      list.append(h('p', { class: 'muted' }, t('top_empty')));
    }
    sorted.forEach((p, i) => list.append(playerRow(players, i + 1, p)));
    card.append(scroller(list));
    card.append(h('p', { class: 'subtle small' }, t('top_note')));
    card.append(btn(t('close'), 'primary', () => closeSheet(), { class: 'btn btn-primary wide' }));
  }, () => Audio.stopSong());
}

function playerRow(players, rank, p) {
  const name = p.isMe ? `${p.name} (${t('me')})` : p.name;
  return h('button', { type: 'button', class: 'player-row', onclick: () => openPlayer(players, p) },
    h('span', { class: 'rank', style: { color: rank <= 3 ? Tn.G2 : Tn.SUBTLE } }, String(rank)),
    playerFace(players, p, 52, p.isMe ? Tn.YOU : null),
    h('span', { class: 'mid' },
      h('span', { class: 'name' }, name),
      h('span', { class: 'line' }, t('player_line', S.tier(p.best), p.wins, p.losses, p.draws, Math.round(p.elo)))),
    h('span', { class: 'best' }, f1(p.best)));
}

export function openPlayer(players, p) {
  let armed = false;
  showSheet((card) => {
    card.append(h('div', { class: 'row center-v' },
      playerFace(players, p, 88, p.isMe ? Tn.YOU : Tn.BORDER),
      h('div', { class: 'col pad-l' },
        h('div', { class: 'h-display' }, p.name),
        h('div', { class: 'muted small' }, t('player_stats', p.best, p.last, Math.round(p.elo), players.matches(p))))));
    const field = h('input', { class: 'field', type: 'text', value: p.name, autocapitalize: 'words', enterkeyhint: 'done', maxlength: '30' });
    const body = h('div', {},
      h('label', { class: 'label' }, t('name')), field,
      h('label', { class: 'label' }, t('walkout_song')));
    let chosen = p.song;
    body.append(songPicker(() => chosen, (id) => { chosen = id; }).el);
    body.append(h('p', { class: 'subtle small' }, t('song_tap')));
    body.append(btn(t(p.isMe ? 'is_me' : 'set_me'), 'outline', () => {
      players.all.forEach((x) => { x.isMe = false; });
      p.isMe = true; players.save(); openPlayer(players, p);
    }, { class: 'btn btn-outline wide' }));
    const del = btn(t('delete'), 'danger', () => {
      if (!armed) { armed = true; del.textContent = t('delete_confirm'); return; }
      players.delete(p); openTopList(players);
    }, { class: 'btn btn-danger wide' });
    body.append(del);
    card.append(scroller(body));
    card.append(btn(t('save'), 'primary', () => {
      const n = field.value.trim();
      if (n) p.name = n;
      p.song = chosen;
      players.save();
      openTopList(players);
    }, { class: 'btn btn-primary wide' }));
  }, () => Audio.stopSong());
}
