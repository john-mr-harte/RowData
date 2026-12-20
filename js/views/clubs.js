// Clubs tab: every result for one club across all competitions.
import { $, recall, remember, setOptions, unique } from '../dom.js';
import { escapeHtml, formatPercent, formatTime, prog } from '../format.js';
import { loadCompetition, resultsFor, riBenchmark, state } from '../data.js';
import { clubNames } from '../clubs.js';

const MAX_ROWS = 200;
let ready = false; // the benchmarks are in, so progs can be worked out
let byClub = null; // club -> rows; built the first time the tab is opened

const allEvents = () => unique(state.resultIndex.map(entry => entry.event));

async function loadAll() {
  $('uNote').textContent = 'Loading every competition…';
  await Promise.all(allEvents().map(loadCompetition));
  byClub = new Map();
  for (const event of allEvents()) {
    for (const row of resultsFor(event)) {
      const entry = { ...row, event, prog: prog(riBenchmark(row.class), row.t, row.dist) };
      for (const club of clubNames(row.club, event)) {
        if (!byClub.has(club)) byClub.set(club, []);
        byClub.get(club).push(entry);
      }
    }
  }
  $('uClubs').innerHTML = [...byClub.keys()].sort().map(club => `<option value="${escapeHtml(club)}">`).join('');
  if (!$('uClub').value) $('uClub').value = recall('club') || "Queen's University Belfast";
}

function render() {
  const typed = $('uClub').value.trim().toLowerCase();
  const club = [...byClub.keys()].find(name => name.toLowerCase() === typed);
  if (!club) {
    $('uFigs').innerHTML = $('uTable').innerHTML = '';
    $('uNote').textContent = 'Pick a club from the list.';
    return;
  }
  remember('club', club);
  const all = byClub.get(club);
  setOptions($('uEvent'), [['', 'All competitions'], ...unique(all.map(row => row.event)).sort()]);
  const inEvent = all.filter(row => !$('uEvent').value || row.event === $('uEvent').value);
  setOptions($('uYear'), [['', 'All years'], ...unique(inEvent.map(row => row.year)).sort((a, b) => b - a)]);
  const inYear = inEvent.filter(row => !$('uYear').value || row.year === +$('uYear').value);
  setOptions($('uClass'), [['', 'All classes'], ...unique(inYear.map(row => row.class)).sort()]);
  const rows = inYear.filter(row => !$('uClass').value || row.class === $('uClass').value)
    .sort((a, b) => b.year - a.year || a.event.localeCompare(b.event) || (b.prog ?? 0) - (a.prog ?? 0));

  const wins = rows.filter(row => row.catWin === 1).length;
  const rated = rows.filter(row => row.prog);
  const best = rated.length ? rated.reduce((a, b) => (b.prog > a.prog ? b : a)) : null;
  const figure = (label, value, note) => `<div class="fig"><span>${label}</span><b>${value}</b><span>${escapeHtml(note)}</span></div>`;
  const [first, last] = [Math.min(...rows.map(row => row.year)), Math.max(...rows.map(row => row.year))];
  $('uFigs').innerHTML = figure('Results', rows.length, first === last ? String(first) : `${first} to ${last}`)
    + figure('Wins', wins, 'category wins')
    + figure('Best prog', formatPercent(best?.prog), best ? `${best.class} ${best.event} ${best.year}` : '');
  $('uNote').textContent = rows.length > MAX_ROWS ? `Showing the latest ${MAX_ROWS} of ${rows.length}.` : '';
  $('uTable').innerHTML = '<thead><tr><th>Competition</th><th>Event</th><th>Place</th><th class="n">Time</th><th class="n">Prog</th></tr></thead><tbody>'
    + rows.slice(0, MAX_ROWS).map(row => `<tr><td>${escapeHtml(row.event)}<br><span class="note">${row.year}${row.perDay ? ' ' + escapeHtml(row.day) : ''}</span></td>`
      + `<td>${escapeHtml(row.level)} ${escapeHtml(row.class)}<br><span class="note">${escapeHtml(row.club)}</span></td>`
      + `<td>${row.catWin === 1 ? '<span class="tag">Win</span>' : escapeHtml(row.pos)}<br><span class="note nowrap">${escapeHtml(row.final)}</span></td>`
      + `<td class="n">${formatTime(row.t)}</td><td class="n">${formatPercent(row.prog)}</td></tr>`).join('') + '</tbody>';
}

/** Called when the tab is opened, so the other tabs don't wait for every results file. */
export async function open() {
  if (!ready) return; // app.js opens the tab again once the data is in
  try {
    if (!byClub) await loadAll();
    render();
  } catch {
    byClub = null;
    $('uNote').textContent = 'Could not load every competition. Check your connection and open this tab again.';
  }
}

export function init() {
  for (const id of ['uClub', 'uEvent', 'uYear', 'uClass']) $(id).addEventListener('change', () => { if (byClub) render(); });
}

export function update() {
  ready = true;
}
