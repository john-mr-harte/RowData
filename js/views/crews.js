// VIIIs tab: compare up to six crews through a season, their results, line-ups and the head ranking.
import { $, recall, remember, setOptions, unique } from '../dom.js';
import { escapeHtml, formatPercent, formatTime, prog, shortDate } from '../format.js';
import { headBenchmark, state } from '../data.js';
import { drawSeasonChart } from '../chart.js';
import * as lineups from './lineups.js';

const MAX_CREWS = 6;
let selected = []; // [{ crew, season, slot }]; the slot fixes the colour while other crews come and go

const colour = item => `var(--series-${item.slot + 1})`;
const nameOf = item => `${item.crew} ${item.season.slice(2)}`;
const seasonRows = season => state.heads.find(head => head.season === season)?.rows || [];
const withProg = row => ({ ...row, prog: prog(headBenchmark(), row.t, row.dist) });
const rowsOf = item => seasonRows(item.season).filter(row => row.crew === item.crew).map(withProg);

/** One point per date. Two races on one day are averaged, as in the workbook's dashboard. */
function pointsOf(item) {
  const rows = rowsOf(item);
  return unique(rows.map(row => row.date)).sort().map(date => {
    const races = rows.filter(row => row.date === date);
    return {
      date,
      prog: races.reduce((sum, row) => sum + row.prog, 0) / races.length,
      label: unique(races.map(row => row.event)).join(', ') + (races.length > 1 ? `, average of ${races.length}` : ''),
    };
  });
}

function drawChart() {
  const series = selected.map(item => ({ name: nameOf(item), colour: colour(item), points: pointsOf(item) }));
  drawSeasonChart($('cChart'), $('cTip'), series, Object.entries(state.bench.headTargets));
}

function renderTable() {
  const rows = selected.flatMap(item => rowsOf(item).map(row => ({ ...row, item })))
    .sort((a, b) => b.date.localeCompare(a.date) || b.prog - a.prog);
  $('cTable').innerHTML = '<thead><tr><th>Race</th><th>VIII</th><th class="n">Time</th><th class="n">Prog</th><th class="n">vs target</th></tr></thead><tbody>'
    + rows.map(row => {
      const target = state.bench.headTargets[row.level];
      const gap = target ? row.prog - target : null;
      const gapText = gap == null ? '—' : (gap >= 0 ? '+' : '') + (gap * 100).toFixed(1);
      return `<tr><td>${escapeHtml(row.event)}<br><span class="note nowrap">${shortDate(row.date)} ${row.date.slice(0, 4)}</span></td>`
        + `<td><i class="dot" style="background:${colour(row.item)}"></i>${escapeHtml(row.crew)}<br><span class="note">${escapeHtml(row.level)}</span></td>`
        + `<td class="n">${formatTime(row.t)}<br><span class="note nowrap">${row.dist} m</span></td><td class="n">${formatPercent(row.prog)}</td>`
        + `<td class="n ${gap == null ? '' : gap >= 0 ? 'up' : 'dn'}">${gapText}</td></tr>`;
    }).join('') + '</tbody>';
}

function renderRanking() {
  const [season, event] = $('cEvent').value.split('|');
  const rows = seasonRows(season).filter(row => row.event === event).map(withProg).sort((a, b) => b.prog - a.prog);
  $('cRank').innerHTML = '<thead><tr><th>#</th><th>VIII</th><th>Lvl</th><th class="n">Time</th><th class="n">Prog</th></tr></thead><tbody>'
    + rows.map((row, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(row.crew)}</td><td>${escapeHtml(row.level)}</td>`
      + `<td class="n">${formatTime(row.t)}</td><td class="n">${formatPercent(row.prog)}</td></tr>`).join('') + '</tbody>';
}

function render() {
  remember('viiis', JSON.stringify(selected));
  $('cChips').innerHTML = selected.map((item, i) => `<button class="chip" data-i="${i}" aria-label="Remove ${escapeHtml(nameOf(item))}">`
    + `<i class="dot" style="background:${colour(item)}"></i>${escapeHtml(nameOf(item))} <span aria-hidden="true">✕</span></button>`).join('')
    || '<p class="note">Pick a season and an VIII, then Add.</p>';
  $('cAdd').disabled = selected.length >= MAX_CREWS;
  $('cAdd').textContent = selected.length >= MAX_CREWS ? 'Six is the most' : 'Add';
  renderTable();
  drawChart();
  lineups.showCrews(selected);
}

function fillCrews() {
  setOptions($('cCrew'), unique(seasonRows($('cSeason').value).map(row => row.crew)).sort());
}

function add(crew, season) {
  if (!crew || selected.length >= MAX_CREWS || selected.some(item => item.crew === crew && item.season === season)) return;
  const slot = [0, 1, 2, 3, 4, 5].find(n => !selected.some(item => item.slot === n));
  selected.push({ crew, season, slot });
}

function restore(seasons) {
  let saved = [];
  try { saved = JSON.parse(recall('viiis')) || []; } catch { /* nothing usable saved */ }
  selected = [];
  for (const { crew, season } of saved) if (rowsOf({ crew, season }).length) add(crew, season);
  if (!selected.length) for (const season of seasons.slice(0, 2)) if (rowsOf({ crew: 'QUB 1st VIII', season }).length) add('QUB 1st VIII', season);
}

export function init() {
  $('cSeason').addEventListener('change', fillCrews);
  $('cAdd').addEventListener('click', () => { add($('cCrew').value, $('cSeason').value); render(); });
  $('cChips').addEventListener('click', event => {
    const chip = event.target.closest('.chip');
    if (chip) { selected.splice(+chip.dataset.i, 1); render(); }
  });
  $('cEvent').addEventListener('change', renderRanking);
  // Also redraws when the tab is first shown, because a hidden chart has no width.
  new ResizeObserver(drawChart).observe($('cChart'));
  lineups.init();
}

export function update() {
  const seasons = state.heads.map(head => head.season).sort().reverse();
  setOptions($('cSeason'), seasons);
  fillCrews();
  setOptions($('cEvent'), seasons.flatMap(season => {
    const latest = new Map(); // event -> last date, so the newest race is listed first
    for (const row of seasonRows(season)) latest.set(row.event, row.date);
    return [...latest].sort((a, b) => b[1].localeCompare(a[1])).map(([event]) => [`${season}|${event}`, `${event} · ${season}`]);
  }));
  lineups.update();
  restore(seasons);
  render();
  renderRanking();
}
