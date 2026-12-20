// Calc tab: time or split to prog, and target prog to time.
import { $, recall, remember, setOptions } from '../dom.js';
import { escapeHtml, formatPercent, formatTime, parseTime, prog } from '../format.js';
import { state } from '../data.js';

const figure = (label, value, note = '') => `<div class="fig"><span>${label}</span><b>${value}</b><span>${note}</span></div>`;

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
}

export function init() {
  for (const id of ['kClass', 'kDist', 'kTime', 'kSplit', 'kProg']) $(id).addEventListener('input', render);
}

export function update() {
  const options = Object.keys(state.benchTimes).sort().map(key => {
    const [type, cls] = key.split('|');
    return [key, `${cls} · ${type}`];
  });
  setOptions($('kClass'), options, recall('kClass') || 'RI|BM8+');
  render();
}
