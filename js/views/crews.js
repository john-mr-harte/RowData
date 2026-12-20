// VIIIs tab: one eight's progs through the season, results table and head-race ranking.
import { $, recall, remember, setOptions, unique } from '../dom.js';
import { escapeHtml, formatPercent, formatTime, prog, seasonDay } from '../format.js';
import { headBenchmark, state } from '../data.js';

const CHART_HEIGHT = 240;
const PAD = { left: 40, right: 10, top: 10, bottom: 26 };
const SEASON_DAYS = 300;
const COLOURS = { current: 'var(--red)', previous: 'var(--blue)', compare: 'var(--ok)' };

const withProg = row => ({ ...row, prog: prog(headBenchmark(), row.t, row.dist) });

const crewRows = name => state.heads
  .flatMap(({ season, rows }) => rows.filter(row => row.crew === name).map(row => ({ ...withProg(row), season })))
  .sort((a, b) => a.date.localeCompare(b.date));

/** The crew's latest two seasons, plus the comparison crew's latest season. */
function buildSeries() {
  const bySeason = crew => {
    const rows = crewRows(crew);
    return unique(rows.map(row => row.season)).sort().reverse()
      .map(season => ({ name: `${crew} ${season}`, rows: rows.filter(row => row.season === season), dash: '' }));
  };
  const colours = [COLOURS.current, COLOURS.previous];
  const series = bySeason($('cCrew').value).slice(0, 2).map((s, i) => ({ ...s, colour: colours[i] }));
  const [other] = bySeason($('cCmp').value);
  if (other) series.push({ ...other, colour: COLOURS.compare, dash: '5 4' });
  return series;
}

function drawChart() {
  const svg = $('cChart');
  const series = buildSeries();
  const points = series.flatMap(s => s.rows);
  if (!points.length) {
    svg.innerHTML = '';
    $('cKey').textContent = 'No head results for this crew yet.';
    return;
  }

  const targets = Object.entries(state.bench.headTargets);
  const values = [...points.map(row => row.prog), ...targets.map(([, value]) => value)];
  const low = Math.min(...values) - 0.02;
  const high = Math.max(...values) + 0.01;
  const right = (svg.clientWidth || 600) - PAD.right;
  const xOfDay = day => PAD.left + day / SEASON_DAYS * (right - PAD.left);
  const x = row => xOfDay(seasonDay(row.date));
  const y = value => PAD.top + (high - value) / (high - low) * (CHART_HEIGHT - PAD.top - PAD.bottom);
  const gridLine = (value, style) => `<line x1="${PAD.left}" x2="${right}" y1="${y(value)}" y2="${y(value)}" ${style}/>`;
  const label = (atX, atY, text, anchor = 'start', fill = 'var(--soft)') =>
    `<text x="${atX}" y="${atY}" font-size="11" text-anchor="${anchor}" fill="${fill}">${text}</text>`;

  const parts = [];
  for (let value = Math.ceil(low * 50) / 50; value <= high; value += 0.02) {
    parts.push(gridLine(value, 'stroke="var(--line)"'), label(PAD.left - 4, y(value) + 4, Math.round(value * 100) + '%', 'end'));
  }
  ['Sep', 'Nov', 'Jan', 'Mar', 'May'].forEach((month, i) => parts.push(label(xOfDay(i * 61), CHART_HEIGHT - 6, month)));
  for (const [level, value] of targets) {
    parts.push(gridLine(value, 'stroke="var(--soft)" stroke-dasharray="2 4"'), label(right, y(value) - 3, `${escapeHtml(level)} champs target`, 'end'));
  }
  for (const { rows, colour, dash } of series) {
    const line = rows.map(row => `${x(row)},${y(row.prog)}`).join(' ');
    parts.push(`<polyline fill="none" stroke="${colour}" stroke-width="2.5" stroke-dasharray="${dash}" points="${line}"/>`);
    parts.push(...rows.map(row => `<circle cx="${x(row)}" cy="${y(row.prog)}" r="4" fill="${colour}"/>`));
  }
  const best = points.reduce((a, b) => (b.prog > a.prog ? b : a));
  parts.push(
    `<circle cx="${x(best)}" cy="${y(best.prog)}" r="7" fill="var(--bg)" stroke="${COLOURS.current}" stroke-width="3"/>`,
    label(x(best), y(best.prog) - 10, `Best ${formatPercent(best.prog)}`, 'middle', 'var(--ink)'),
  );
  svg.innerHTML = parts.join('');
  $('cKey').innerHTML = series.map(s => `<span style="color:${s.colour};font-weight:600">● ${escapeHtml(s.name)}</span>`).join(' &nbsp; ')
    + ' · dotted lines: champs target progs';
}

function renderTable() {
  const body = crewRows($('cCrew').value).reverse().map(row => {
    const target = state.bench.headTargets[row.level];
    const gap = target ? row.prog - target : null;
    const gapText = gap == null ? '—' : (gap >= 0 ? '+' : '') + (gap * 100).toFixed(1);
    const gapClass = gap == null ? '' : gap >= 0 ? 'up' : 'dn';
    const [, month, day] = row.date.split('-');
    return `<tr><td>${day}/${month}<br><span class="note">${escapeHtml(row.season)}</span></td>`
      + `<td>${escapeHtml(row.event)}<br><span class="note">${escapeHtml(row.dist)} m</span></td><td>${escapeHtml(row.level)}</td>`
      + `<td class="n">${formatTime(row.t)}</td><td class="n">${formatPercent(row.prog)}</td><td class="n ${gapClass}">${gapText}</td></tr>`;
  }).join('');
  $('cTable').innerHTML = '<thead><tr><th>Date</th><th>Head</th><th>Lvl</th><th class="n">Time</th><th class="n">Prog</th><th class="n">vs target</th></tr></thead>'
    + `<tbody>${body}</tbody>`;
}

function renderRanking() {
  const [season, event] = $('cEvent').value.split('|');
  const rows = (state.heads.find(head => head.season === season)?.rows || [])
    .filter(row => row.event === event)
    .map(withProg)
    .sort((a, b) => b.prog - a.prog);
  $('cRank').innerHTML = '<thead><tr><th>#</th><th>VIII</th><th>Lvl</th><th class="n">Time</th><th class="n">Prog</th></tr></thead><tbody>'
    + rows.map((row, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(row.crew)}</td><td>${escapeHtml(row.level)}</td>`
      + `<td class="n">${formatTime(row.t)}</td><td class="n">${formatPercent(row.prog)}</td></tr>`).join('') + '</tbody>';
}

function render() {
  remember('crew', $('cCrew').value);
  remember('cmp', $('cCmp').value);
  renderTable();
  drawChart();
}

export function init() {
  $('cCrew').addEventListener('change', render);
  $('cCmp').addEventListener('change', render);
  $('cEvent').addEventListener('change', renderRanking);
  // Also redraws when the tab is first shown, because a hidden chart has no width.
  new ResizeObserver(drawChart).observe($('cChart'));
}

export function update() {
  const crews = unique(state.heads.flatMap(head => head.rows.map(row => row.crew))).sort();
  setOptions($('cCrew'), crews, recall('crew') || 'QUB 1st VIII');
  setOptions($('cCmp'), [['', 'None'], ...crews], recall('cmp') || '');
  const races = [...state.heads]
    .sort((a, b) => b.season.localeCompare(a.season))
    .flatMap(({ season, rows }) => unique(rows.map(row => row.event))
      .sort((a, b) => b.localeCompare(a))
      .map(event => [`${season}|${event}`, `${event} · ${season}`]));
  setOptions($('cEvent'), races);
  render();
  renderRanking();
}
