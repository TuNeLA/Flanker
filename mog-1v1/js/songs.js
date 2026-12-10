// Walk-out songs: original synth beats (royalty-free, made for this app). Ids beat1…beat6, default beat1.
import { t } from './i18n.js';

export const DEFAULT = 'beat1';
export const SONGS = ['beat1', 'beat2', 'beat3', 'beat4', 'beat5', 'beat6'].map((id) => ({ id, file: `audio/songs/${id}.mp3` }));
export const byId = (id) => SONGS.find((s) => s.id === id) || SONGS[0];
export const songName = (id) => t('song_' + byId(id).id);
