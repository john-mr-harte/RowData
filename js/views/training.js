// Training tab: sessions with raw and rate-adjusted progs.
import { $, recall, remember, setOptions, unique } from '../dom.js';
import { escapeHtml, formatDate, formatPercent } from '../format.js';
import { state } from '../data.js';

const MAX_ROWS = 300;
const FILTERS = ['tClass', 'tYear', 'tEvent'];

function render() {
  const [cls, year, session] = FILTERS.map(id => $(id).value);
  FILTERS.forEach(id => remember(id, $(id).value));
  const rows = state.sessions
    .filter(row => (!cls || row.class === cls) && (!year || row.date.startsWith(year))
      && (!session || row.shell === session || row.comment === session))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, MAX_ROWS);
  $('tTable').innerHTML = '<thead><tr><th>Date</th><th>Session</th><th>Class</th><th class="n">Dist</th><th class="n">Rate</th><th class="n">Prog</th><th class="n">Rate adj.</th></tr></thead><tbody>'
    + rows.map(row => {
      const shell = row.shell === '-' ? '' : row.shell;
      const name = [shell, String(row.comment).slice(0, 32)].filter(Boolean).join(' · ') || row.dataset;
      const crew = row.names && row.names !== shell ? `<br><span class="note">${escapeHtml(row.names)}</span>` : '';
      return `<tr><td>${formatDate(row.date)}</td><td>${escapeHtml(name)}${crew}</td><td>${escapeHtml(row.class)}</td>`
        + `<td class="n">${row.distance ? row.distance + ' m' : ''}</td>`
        + `<td class="n">${row.rate ?? '—'}${row.raceRate ? '/' + row.raceRate : ''}</td>`
        + `<td class="n">${formatPercent(row.prog)}</td><td class="n">${formatPercent(row.rateAdjProg)}</td></tr>`;
    }).join('') + '</tbody>';
}

export function init() {
  FILTERS.forEach(id => $(id).addEventListener('change', render));
}

export function update() {
  const values = pick => unique(state.sessions.map(pick).filter(Boolean)).sort();
  setOptions($('tClass'), [['', 'All classes'], ...values(row => row.class)], recall('tClass') || '');
  setOptions($('tYear'), [['', 'All years'], ...values(row => row.date.slice(0, 4)).reverse()], recall('tYear') || '');
  setOptions($('tEvent'), [['', 'All sessions'], ...values(row => row.shell || row.comment)], recall('tEvent') || '');
  render();
}
