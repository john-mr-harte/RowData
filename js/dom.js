// Small DOM and localStorage helpers shared by the views.
import { escapeHtml } from './format.js';

export const $ = id => document.getElementById(id);

/** Fill a <select>. Items are values or [value, label]; selects `preferred` (or the current value) if it exists. */
export function setOptions(select, items, preferred) {
  const wanted = preferred ?? select.value;
  const pairs = items.map(item => (Array.isArray(item) ? item : [item, item]));
  select.innerHTML = pairs
    .map(([value, label]) => `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`)
    .join('');
  if (pairs.some(([value]) => value == wanted)) select.value = wanted;
}

// localStorage throws in some private-browsing modes; remembering choices is optional.
export function remember(key, value) {
  try { localStorage.setItem('progs.' + key, value); } catch { /* not available */ }
}

export function recall(key) {
  try { return localStorage.getItem('progs.' + key); } catch { return null; }
}

export const unique = values => [...new Set(values)];
