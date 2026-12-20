// Calc tab: time or split to prog, and target prog to time.
import { $, recall, remember, setOptions } from '../dom.js';
import { escapeHtml, formatPercent, formatTime, parseTime, prog } from '../format.js';
import { state } from '../data.js';
import { speedAtRate } from '../rules.js';

const RATES = Array.from({ length: 33 }, (_, i) => 16 + i); // 16 to 48, as in the workbook
const DEFAULT_RACE_RATE = 36;

const figure = (label, value, note = '') => `<div class="fig"><span>${label}</span><b>${value}</b><span>${note}</span></div>`;

function renderSpeeds() {
  const key = $('kClass').value;
  const benchmark = state.bench.rows.find(row => `${row.type}|${row.class}` === key);
  const typed = parseTime($('sTime').value);
  const raceTime = typed || benchmark?.t;
  const raceRate = parseFloat($('sRate').value) || benchmark?.raceRate || DEFAULT_RACE_RATE;
  const piece = parseFloat($('sDist').value) || 500;
  if (!raceTime) return;
  $('sNote').textContent = `From a ${formatTime(raceTime)} 2k${typed ? '' : ' (the benchmark above)'} at rate ${raceRate}, with the same work per stroke at every rate.`;
  $('sTable').innerHTML = `<thead><tr><th>Rate</th><th class="n">Split</th><th class="n">${piece} m</th><th class="n">% race</th><th class="n">m/stroke</th></tr></thead><tbody>`
    + RATES.map(rate => {
      const at = speedAtRate(rate, { raceTime, raceRate });
      return `<tr${rate === raceRate ? ' class="mark"' : ''}><td>${rate}</td><td class="n">${formatTime(at.split)}</td><td class="n">${formatTime(piece / at.speed)}</td>`
        + `<td class="n">${formatPercent(at.share)}</td><td class="n">${at.distancePerStroke.toFixed(1)}</td></tr>`;
    }).join('') + '</tbody>';
}

function render() {
  const key = $('kClass').value;
  remember('kClass', key);
  const benchmark = state.benchTimes[key];
  const distance = parseFloat($('kDist').value) || 2000;
  const split = parseTime($('kSplit').value);
  const time = parseTime($('kTime').value) || (split ? split * distance / 500 : null);

  $('kOut').innerHTML = time
    ? figure('Prog', formatPercent(prog(benchmark, time, distance)), `vs ${escapeHtml(key.split('|').reverse().join(' '))} ${formatTime(benchmark)}`)
      + figure('Split /500', formatTime(time / distance * 500), `${formatTime(time)} for ${distance} m`)
      + figure('2k equivalent', formatTime(time / distance * 2000), `${(distance / time).toFixed(2)} m/s`)
    : '<p class="note">Enter a time or a split.</p>';

  const target = parseFloat($('kProg').value) / 100;
  $('kRev').innerHTML = benchmark && target > 0
    ? figure('Time needed', formatTime(benchmark / target * distance / 2000), `${distance} m`)
      + figure('Split', formatTime(benchmark / target / 4), 'per 500 m')
      + figure('2k time', formatTime(benchmark / target))
    : '';
  $('kNote').textContent = 'Prog = benchmark 2k time ÷ your time scaled to 2k, the same formula as the workbook.';
  renderSpeeds();
}

export function init() {
  for (const id of ['kClass', 'kDist', 'kTime', 'kSplit', 'kProg']) $(id).addEventListener('input', render);
  for (const id of ['sTime', 'sRate', 'sDist']) $(id).addEventListener('input', renderSpeeds);
}

export function update() {
  const options = Object.keys(state.benchTimes).sort().map(key => {
    const [type, cls] = key.split('|');
    return [key, `${cls} · ${type}`];
  });
  setOptions($('kClass'), options, recall('kClass') || 'RI|BM8+');
  render();
}
