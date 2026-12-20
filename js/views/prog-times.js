// Prog times tab: the benchmark 2k times.
import { $, recall, remember, setOptions, unique } from '../dom.js';
import { escapeHtml, formatTime } from '../format.js';
import { state } from '../data.js';

function render() {
  const type = $('pType').value;
  remember('pType', type);
  // Where a class is listed twice the later row wins, as it does in the calculator.
  const rows = new Map(state.bench.rows.filter(row => row.type === type).map(row => [row.class, row]));
  $('pTable').innerHTML = '<thead><tr><th>Class</th><th class="n">2k time</th><th class="n">Split /500</th><th>Notes</th></tr></thead><tbody>'
    + [...rows.values()].map(row => `<tr><td>${escapeHtml(row.class)}</td><td class="n"><strong>${formatTime(row.t)}</strong></td>`
      + `<td class="n">${formatTime(row.split || row.t / 4)}</td><td>${escapeHtml(row.note || row.who || '')}</td></tr>`).join('')
    + '</tbody>';
}

export function init() {
  $('pType').addEventListener('change', render);
}

export function update() {
  setOptions($('pType'), unique(state.bench.rows.map(row => row.type)).sort(), recall('pType') || 'RI');
  render();
}
