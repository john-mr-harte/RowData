// Line-ups and rower history, shown inside the VIIIs tab.
import { $, setOptions, unique } from '../dom.js';
import { displayName, escapeHtml, formatDate, shortDate } from '../format.js';
import { state } from '../data.js';
import { crewPoints, eligibility, lowestLevel } from '../rules.js';

let options = []; // the line-ups in the race picker

const seatsOf = lineup => lineup.seats.map(([seat, rower, club, points]) => ({ seat: String(seat), rower, club, points }));
const rowersOf = lineup => new Set(seatsOf(lineup).filter(({ seat }) => seat !== 'Cox').map(({ rower }) => rower));

const previousOf = lineup => state.lineups
  .filter(other => other.crew === lineup.crew && other.date < lineup.date)
  .sort((a, b) => a.date.localeCompare(b.date)).at(-1);

const rowerButton = rower => `<button class="link" data-rower="${escapeHtml(rower)}">${escapeHtml(displayName(rower))}</button>`;

function renderLineup() {
  const lineup = options[+$('lRace').value];
  if (!lineup) {
    $('lInfo').textContent = 'No line-ups recorded for these crews.';
    $('lTable').innerHTML = '';
    return;
  }
  const seats = seatsOf(lineup);
  const previous = previousOf(lineup);
  const before = previous && rowersOf(previous);
  const changes = before && [...rowersOf(lineup)].filter(rower => !before.has(rower)).length;

  const { total, missing } = crewPoints(seats);
  const { limits } = state.points;
  const entered = eligibility(total, limits, '8+').find(row => row.level === lineup.level);
  const facts = [`${total} sweep points: lowest level ${lowestLevel(total, limits, '8+')}`];
  if (entered && isFinite(entered.spare)) facts.push(entered.spare >= 0 ? `${entered.spare} to spare at ${lineup.level}` : `${-entered.spare} over the ${lineup.level} limit`);
  if (missing) facts.push(`${missing} rower${missing > 1 ? 's have' : ' has'} no points listed, so the real total may be higher`);
  if (previous) facts.push(changes ? `${changes} change${changes > 1 ? 's' : ''} since ${previous.event} (${shortDate(previous.date)})` : `same eight as ${previous.event}`);
  $('lInfo').textContent = facts.join(' · ') + '.';

  $('lTable').innerHTML = '<thead><tr><th>Seat</th><th>Rower</th><th class="n">Sweep pts</th></tr></thead><tbody>'
    + seats.map(({ seat, rower, points }) => {
      const isNew = before && seat !== 'Cox' && !before.has(rower);
      return `<tr><td>${escapeHtml(seat)}</td><td>${rowerButton(rower)}${isNew ? ' <span class="tag">new</span>' : ''}</td><td class="n">${points ?? '—'}</td></tr>`;
    }).join('') + '</tbody>';
}

function renderRower() {
  const typed = $('lRower').value.trim().toLowerCase();
  const rower = typed && unique(state.lineups.flatMap(lineup => seatsOf(lineup).map(seat => seat.rower)))
    .find(name => name.toLowerCase() === typed || displayName(name).toLowerCase() === typed);
  if (!rower) {
    $('lHistory').innerHTML = '';
    $('lHistoryNote').textContent = typed ? 'Pick a name from the list.' : 'Type a name, or tap a rower above.';
    return;
  }
  const races = state.lineups
    .flatMap(lineup => seatsOf(lineup).filter(seat => seat.rower === rower).map(({ seat }) => ({ ...lineup, seat })))
    .sort((a, b) => b.date.localeCompare(a.date));
  $('lHistoryNote').textContent = `${races.length} race${races.length > 1 ? 's' : ''} for ${unique(races.map(race => race.crew)).join(', ')}.`;
  $('lHistory').innerHTML = '<thead><tr><th>Date</th><th>Event</th><th>VIII</th><th>Seat</th></tr></thead><tbody>'
    + races.map(race => `<tr><td>${formatDate(race.date)}</td><td>${escapeHtml(race.event)}</td><td>${escapeHtml(race.crew)}</td><td>${escapeHtml(race.seat)}</td></tr>`).join('')
    + '</tbody>';
}

/** Offer the line-ups of the crews picked above, newest first. */
export function showCrews(crews) {
  options = state.lineups
    .filter(lineup => crews.some(item => item.crew === lineup.crew && item.season === lineup.season))
    .sort((a, b) => b.date.localeCompare(a.date));
  setOptions($('lRace'), options.map((lineup, i) => [i, `${lineup.crew} · ${lineup.event} · ${shortDate(lineup.date)}`]), 0);
  renderLineup();
}

export function init() {
  $('lRace').addEventListener('change', renderLineup);
  $('lRower').addEventListener('input', renderRower);
  $('lTable').addEventListener('click', event => {
    const button = event.target.closest('[data-rower]');
    if (!button) return;
    $('lRower').value = displayName(button.dataset.rower);
    renderRower();
    $('lRower').scrollIntoView({ block: 'center' });
  });
}

export function update() {
  const rowers = unique(state.lineups.flatMap(lineup => lineup.seats.map(([, rower]) => rower))).sort();
  $('lRowers').innerHTML = rowers.map(rower => `<option value="${escapeHtml(displayName(rower))}">`).join('');
  renderRower();
}
