// Data tab: what is loaded and whether the last import passed its checks.
import { $ } from '../dom.js';
import { escapeHtml, formatDate } from '../format.js';
import { fetchJson, state } from '../data.js';

export function init() {}

export async function update() {
  $('upd').textContent = 'Data updated ' + formatDate(state.updated);
  const sets = [
    ...state.resultIndex.map(entry => [entry.event, entry.year, entry.rows]),
    ...state.heads.map(head => ['Head results ' + head.season, '', head.rows.length]),
    ...(state.sessions.length ? [['Training sessions', '', state.sessions.length]] : []),
  ];
  $('dTable').innerHTML = '<thead><tr><th>Set</th><th>Year</th><th class="n">Rows</th></tr></thead><tbody>'
    + sets.map(([name, year, rows]) => `<tr><td>${escapeHtml(name)}</td><td>${escapeHtml(year)}</td><td class="n">${rows}</td></tr>`).join('')
    + '</tbody>';

  const report = await fetchJson('data/import.json').catch(() => null);
  if (!report) return;
  const status = report.status === 'ok' ? 'Validation passed' : 'Review required';
  $('dSrc').textContent = `Schema v${report.schema} · ${status} · ${report.rows} exported rows · ${report.duplicates.length} duplicates`;
}
