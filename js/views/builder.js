// Crew builder tab: pick rowers, see the crew's points and which levels it can enter.
import { $, recall, remember, setOptions, unique } from '../dom.js';
import { displayName, escapeHtml, formatDate } from '../format.js';
import { state } from '../data.js';
import { BOATS, crewPoints, eligibility, lowestLevel } from '../rules.js';

const MAX_SHOWN = 40;
let crew = {}; // seat -> rower id

const boat = () => BOATS[$('bBoat').value];
const seatNames = () => [...boat().seats, ...(boat().cox ? ['Cox'] : [])];
const rowerById = id => state.points.rows.find(rower => rower.id === id);
const pointsOf = rower => rower.points[$('bList').value]?.[boat().kind === 'scull' ? 0 : 1] ?? null;
const nextSeat = () => seatNames().find(seat => crew[seat] == null);

function renderCrew() {
  remember('builder', JSON.stringify({ boat: $('bBoat').value, crew }));
  const seats = seatNames().map(seat => {
    const rower = rowerById(crew[seat]);
    return { seat, rower, points: rower ? pointsOf(rower) : null };
  });
  const filled = seats.filter(({ rower }) => rower);
  const { total, missing } = crewPoints(filled);
  const { limits } = state.points;
  const column = boat().limit;
  const rowersLeft = boat().seats.filter(seat => crew[seat] == null).length;

  const figure = (label, value, note) => `<div class="fig"><span>${label}</span><b>${value}</b><span>${note}</span></div>`;
  $('bFigs').innerHTML = figure(`${boat().kind === 'scull' ? 'Scull' : 'Sweep'} points`, total, rowersLeft ? `${rowersLeft} seat${rowersLeft > 1 ? 's' : ''} to fill` : 'Full crew')
    + eligibility(total, limits, column).filter(row => row.level !== 'Senior').map(({ level, limit, spare }) =>
      (limit === undefined
        ? figure(level, '—', 'No limit in the workbook')
        : figure(level, spare < 0 ? 'Over' : spare, `${spare < 0 ? `${-spare} over` : 'to spare'}, limit ${limit}`))).join('');
  $('bLevel').textContent = !filled.length ? 'Add rowers to see which levels the crew can enter.'
    : `Lowest level${rowersLeft ? ' so far' : ''}: ${lowestLevel(total, limits, column)}.`
      + (missing ? ` ${missing} rower${missing > 1 ? 's have' : ' has'} no points in this list.` : '');

  $('bCrew').innerHTML = '<thead><tr><th>Seat</th><th>Rower</th><th class="n">Points</th><th></th></tr></thead><tbody>'
    + seats.map(({ seat, rower, points }) => `<tr><td>${seat}</td><td>${rower ? escapeHtml(displayName(rower.name)) : '<span class="note">Empty</span>'}</td>`
      + `<td class="n">${rower && seat !== 'Cox' ? points ?? '—' : ''}</td>`
      + `<td class="n">${rower ? `<button class="link" data-remove="${seat}" aria-label="Remove ${escapeHtml(displayName(rower.name))}">Remove</button>` : ''}</td></tr>`).join('')
    + '</tbody>';
  renderCandidates();
}

function renderCandidates() {
  const words = $('bSearch').value.toLowerCase().split(/[\s,]+/).filter(Boolean);
  const [club, gender, order] = [$('bClub').value, $('bGender').value, $('bSort').value];
  const inCrew = new Set(Object.values(crew));
  const found = state.points.rows.filter(rower => !inCrew.has(rower.id)
    && (!club || rower.clubs.includes(club)) && (!gender || rower.gender === gender)
    && words.every(word => rower.name.toLowerCase().includes(word)));
  if (order !== 'name') found.sort((a, b) => ((pointsOf(b) ?? -1) - (pointsOf(a) ?? -1)) * (order === 'high' ? 1 : -1));

  const seat = nextSeat();
  $('bNext').textContent = seat ? `Tap a rower to add them at ${seat}.` : 'The crew is full. Remove someone to swap.';
  $('bFound').innerHTML = found.slice(0, MAX_SHOWN).map(rower => `<tr><td><button class="link" data-add="${rower.id}" ${seat ? '' : 'disabled'}>${escapeHtml(displayName(rower.name))}</button>`
    + `<br><span class="note">${escapeHtml(rower.clubs.join(', '))}</span></td><td class="n">${pointsOf(rower) ?? '—'}</td></tr>`).join('');
  $('bCount').textContent = found.length > MAX_SHOWN ? `Showing ${MAX_SHOWN} of ${found.length}. Search or pick a club to narrow it down.` : `${found.length} found.`;
}

function changeBoat() {
  // Keep the rowers, in order, as far as they fit. A cox only moves to another coxed boat.
  const { Cox, ...rowers } = crew;
  const ids = Object.entries(rowers).sort(([a], [b]) => seatOrder(a) - seatOrder(b)).map(([, id]) => id);
  crew = Object.fromEntries(boat().seats.slice(0, ids.length).map((seat, i) => [seat, ids[i]]));
  if (boat().cox && Cox != null) crew.Cox = Cox;
  renderCrew();
}

const seatOrder = seat => ({ Stroke: 0, Sculler: 0, Bow: 9 }[seat] ?? 9 - seat);

export function init() {
  $('bBoat').addEventListener('change', changeBoat);
  $('bList').addEventListener('change', renderCrew);
  for (const id of ['bSearch', 'bClub', 'bGender', 'bSort']) $(id).addEventListener('input', renderCandidates);
  $('bFound').addEventListener('click', event => {
    const button = event.target.closest('[data-add]');
    if (button) { crew[nextSeat()] = +button.dataset.add; renderCrew(); }
  });
  $('bCrew').addEventListener('click', event => {
    const button = event.target.closest('[data-remove]');
    if (button) { delete crew[button.dataset.remove]; renderCrew(); }
  });
  $('bClear').addEventListener('click', () => { crew = {}; renderCrew(); });
}

export function update() {
  let saved = {};
  try { saved = JSON.parse(recall('builder')) || {}; } catch { /* nothing usable saved */ }
  setOptions($('bBoat'), Object.keys(BOATS), saved.boat || '8+');
  // Champs entries use the January points, so the list published in January comes first.
  const isJanuary = date => date.slice(5, 7) === '01';
  const lists = Object.entries(state.points.dates)
    .sort(([, a], [, b]) => isJanuary(b) - isJanuary(a) || b.localeCompare(a));
  setOptions($('bList'), lists.map(([season, date]) => [season, `${formatDate(date)} (${season})`]));
  setOptions($('bClub'), [['', 'All clubs'], ...unique(state.points.rows.flatMap(rower => rower.clubs)).sort()]);
  crew = Object.fromEntries(Object.entries(saved.crew || {}).filter(([seat, id]) => seatNames().includes(seat) && rowerById(id)));
  renderCrew();
}
