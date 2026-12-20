// Pure helpers: formatting, parsing and dates. No DOM access, so they can be unit tested.

const HTML_ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => HTML_ENTITIES[c]);

/** Seconds as m:ss.s, or an em dash when there is no time. */
export function formatTime(seconds) {
  if (seconds == null || !isFinite(seconds)) return '—';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return minutes + ':' + (rest < 10 ? '0' : '') + rest.toFixed(1);
}

/** "6:05.2" (or plain seconds) as seconds; null when empty or invalid. */
export function parseTime(value) {
  const text = String(value || '').trim();
  if (!text) return null;
  const parts = text.split(':').map(Number);
  return parts.some(isNaN) ? null : parts.reduce((total, part) => total * 60 + part, 0);
}

export const formatPercent = ratio => (ratio == null || !isFinite(ratio) ? '—' : (ratio * 100).toFixed(1) + '%');

/** "2026-11-14" as "14/11/2026". */
export const formatDate = iso => iso.split('-').reverse().join('/');

/** "2026-11-14" as "14 Nov". */
export function shortDate(iso) {
  const [, month, day] = iso.split('-').map(Number);
  return `${day} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][month - 1]}`;
}

/** The workbook's "Surname,First" as "First Surname". */
export const displayName = name => String(name).split(',').map(part => part.trim()).reverse().join(' ');

/** Days from 1 September of the season the date falls in (August counts towards the new season). */
export function seasonDay(iso) {
  const date = new Date(iso + 'T12:00:00');
  const startYear = date.getMonth() >= 7 ? date.getFullYear() : date.getFullYear() - 1;
  return Math.round((date - new Date(startYear + '-09-01T12:00:00')) / 864e5);
}

/** Prog: benchmark 2k time divided by the time scaled to 2k. */
export const prog = (benchmark, time, distance = 2000) =>
  (benchmark && time ? benchmark / (time / (distance || 2000) * 2000) : null);
