// Records tab: winning times by year for one competition, level and class.
import { $, recall, remember, setOptions, unique } from '../dom.js';
import { escapeHtml, formatPercent, formatTime, prog } from '../format.js';
import { loadCompetition, resultsFor, riBenchmark, state } from '../data.js';

let pickedYear = null;

const pace = row => row.t / row.dist;
const faster = (a, b) => (pace(b) < pace(a) ? b : a);
const slower = (a, b) => (pace(b) > pace(a) ? b : a);
// Some races have placings but no times; those crews never count as the fastest.
const timed = rows => rows.filter(row => row.t);
const fastestOf = rows => (timed(rows).length ? timed(rows).reduce(faster) : rows[0]);
const NON_QUALIFIER = 'Fastest non-qualifier'; // Henley: the time that just missed out

const hasPosition = row => Number.isFinite(+row.pos) && +row.pos > 0;
const progOf = row => prog(riBenchmark(row.class), row.t, row.dist);

function winnerOf(rows, isFinal, isHead) {
  const placed = rows.filter(hasPosition);
  if (isFinal) return placed.find(row => +row.pos === 1) || fastestOf(rows);
  if (isHead && placed.length) return placed.reduce((best, row) => (+row.pos < +best.pos ? row : best));
  return fastestOf(rows);
}

function fillLevels() {
  const levels = unique(resultsFor($('rComp').value).map(row => row.level)).filter(Boolean).sort();
  setOptions($('rLevel'), levels, recall('level') || 'Inter');
  fillClasses();
}

function fillClasses() {
  const rows = resultsFor($('rComp').value).filter(row => row.level === $('rLevel').value);
  setOptions($('rClass'), unique(rows.map(row => row.class)).filter(Boolean).sort(), recall('cls') || 'BM8+');
}

/**
 * At a two-day regatta (the Met) each day is its own competition, and crews from several levels
 * share a final. So rank the crews of one level on time, across all the finals of one day.
 */
function rankDay(rows, day) {
  const ranked = [];
  for (const year of unique(rows.map(row => row.year))) {
    timed(rows).filter(row => row.year === year && row.day === day).sort((a, b) => pace(a) - pace(b))
      .forEach((row, i) => ranked.push({ ...row, pos: i + 1 }));
  }
  return ranked;
}

function fillDays(rows) {
  const days = rows.some(row => row.perDay) ? unique(rows.map(row => row.day)).sort() : [];
  $('rDayBox').hidden = !days.length;
  setOptions($('rDay'), days, $('rDay').value || recall('day'));
  return $('rDay').value;
}

function figure(label, seconds, cls, note) {
  return `<div class="fig"><span>${label}</span><b>${formatTime(seconds)}</b>`
    + `<em>${formatPercent(prog(riBenchmark(cls), seconds))}</em><span>${escapeHtml(note)}</span></div>`;
}

function renderBars(winners) {
  const progs = winners.map(row => progOf(row) || 0);
  const low = Math.min(...progs.filter(Boolean)) - 0.03;
  const high = Math.max(...progs);
  $('rBars').innerHTML = winners.map((row, i) => {
    const width = progs[i] ? Math.max(4, (progs[i] - low) / (high - low) * 100) : 4;
    return `<button class="bar" data-y="${row.year}" aria-pressed="${row.year === pickedYear}"><span>${row.year}</span>`
      + `<i style="width:${width}%"></i><s>${row.t ? `${formatTime(row.t)} · ${formatPercent(progs[i] || null)}` : 'No time given'}</s></button>`;
  }).join('');
}

function renderYear(rows, title, extraRows) {
  const extra = extraRows.filter(row => row.year === pickedYear).map(row => ({ ...row, pos: '–', club: NON_QUALIFIER }));
  const ordered = rows.filter(row => row.year === pickedYear).sort((a, b) => (+a.pos || 999) - (+b.pos || 999));
  // A lone result is the winner even when the source gave no position.
  const shown = ordered.length === 1 && !hasPosition(ordered[0]) ? [{ ...ordered[0], pos: 1 }] : ordered;
  const winningTime = (shown.find(row => +row.pos === 1) || shown[0]).t;
  $('rFinalH').textContent = `${pickedYear} ${title}`;
  $('rFinal').innerHTML = '<thead><tr><th>Pos</th><th>Club</th><th class="n">Time</th><th class="n">% win</th><th class="n">Prog</th></tr></thead><tbody>'
    + [...shown, ...extra].map(row => {
      const crew = row.crew && row.crew.length < 3 ? ' ' + escapeHtml(row.crew) : '';
      return `<tr><td>${escapeHtml(row.pos)}</td><td>${escapeHtml(row.club)}${crew}${row.perDay ? `<br><span class="note">${escapeHtml(row.final)}</span>` : ''}</td><td class="n">${formatTime(row.t)}</td>`
        + `<td class="n">${row.final === NON_QUALIFIER ? '—' : formatPercent(winningTime && row.t ? winningTime / row.t : null)}</td><td class="n">${formatPercent(progOf(row))}</td></tr>`;
    }).join('') + '</tbody>';
}

function render() {
  const [event, level, cls] = [$('rComp').value, $('rLevel').value, $('rClass').value];
  remember('comp', event);
  remember('level', level);
  remember('cls', cls);

  const inClass = resultsFor(event).filter(row => row.level === level && row.class === cls);
  const nonQualifiers = inClass.filter(row => row.final === NON_QUALIFIER);
  const day = fillDays(inClass);
  if (day) remember('day', day);
  const matching = day ? rankDay(inClass, day) : inClass.filter(row => row.final !== NON_QUALIFIER);
  const finals = day ? [] : matching.filter(row => row.final === 'A Final');
  const isFinal = finals.length > 0;
  const rows = isFinal ? finals : matching;
  const isHead = rows.length > 0 && rows.every(row => row.final === 'Head');
  const years = unique(rows.map(row => row.year)).sort((a, b) => a - b);
  if (!years.length) {
    $('rFigs').innerHTML = '<p class="note">No recorded winners for this choice.</p>';
    for (const id of ['rBars', 'rFinal', 'rFinalH']) $(id).innerHTML = '';
    return;
  }

  const winners = years.map(year => winnerOf(rows.filter(row => row.year === year), isFinal, isHead));
  const withTimes = timed(winners);
  const scaled = rows.some(row => row.dist !== 2000) ? ' (as 2k)' : '';
  if (!withTimes.length) $('rFigs').innerHTML = '<p class="note">No winning times recorded for this choice.</p>';
  else {
    const best = withTimes.reduce(faster);
    const worst = withTimes.reduce(slower);
    const average = withTimes.reduce((sum, row) => sum + pace(row) * 2000, 0) / withTimes.length;
    $('rFigs').innerHTML = figure('Record' + scaled, pace(best) * 2000, cls, `${best.club} ${best.year}`)
      + figure('Average winner' + scaled, average, cls, withTimes.length === 1 ? '1 year' : `${withTimes.length} years`)
      + figure('Slowest winner' + scaled, pace(worst) * 2000, cls, `${worst.club} ${worst.year}`);
  }

  if (!years.includes(pickedYear)) pickedYear = years.at(-1);
  renderBars(winners);
  renderYear(rows, day ? `${day}, all finals` : isFinal ? 'A final' : isHead ? 'head race' : 'results', nonQualifiers);
}

async function openCompetition() {
  const event = $('rComp').value;
  if (!event) return;
  $('rFigs').innerHTML = '<p class="note">Loading competition results…</p>';
  try {
    await loadCompetition(event);
  } catch {
    $('rFigs').innerHTML = '<p class="note">Could not load these results. Check your connection and try again.</p>';
    return;
  }
  if ($('rComp').value !== event) return; // another competition was picked while this one loaded
  fillLevels();
  render();
}

export function init() {
  $('rComp').addEventListener('change', openCompetition);
  $('rLevel').addEventListener('change', () => { fillClasses(); render(); });
  $('rClass').addEventListener('change', render);
  $('rDay').addEventListener('change', render);
  $('rBars').addEventListener('click', e => {
    const bar = e.target.closest('.bar');
    if (bar) { pickedYear = +bar.dataset.y; render(); }
  });
}

export function update() {
  const events = unique(state.resultIndex.map(entry => entry.event)).sort();
  setOptions($('rComp'), events, recall('comp') || 'Irish Championships');
  return openCompetition();
}
