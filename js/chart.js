// Season line chart for the VIIIs tab: progs by date, champs targets, and a crosshair tooltip.
import { escapeHtml, formatPercent, seasonDay, shortDate } from './format.js';

const HEIGHT = 260;
const PAD = { left: 38, right: 84, top: 14, bottom: 26 };
const SEASON_DAYS = 333; // 1 September to 31 July, so the July championships fit
const MONTHS = [['Sep', 0], ['Nov', 61], ['Jan', 122], ['Mar', 181], ['May', 242], ['Jul', 303]];
const LABEL_GAP = 13;

/** Move label positions apart so none are closer than LABEL_GAP. Expects and keeps top-to-bottom order. */
export function spreadLabels(positions) {
  const placed = [];
  for (const position of positions) placed.push(Math.max(position, (placed.at(-1) ?? -Infinity) + LABEL_GAP));
  return placed;
}

/**
 * series: [{ name, colour, points: [{ date, prog, label }] }], targets: [[level, prog]].
 * Returns nothing; draws into `svg` and shows the readout in `tooltip`.
 */
export function drawSeasonChart(svg, tooltip, series, targets) {
  tooltip.hidden = true;
  const points = series.flatMap(s => s.points.map(point => ({ ...point, series: s, day: seasonDay(point.date) })));
  svg.onpointermove = svg.onpointerleave = svg.onkeydown = svg.onblur = null;
  if (!points.length) { svg.innerHTML = ''; return; }

  const width = svg.clientWidth || 600;
  const right = width - PAD.right;
  const bottom = HEIGHT - PAD.bottom;
  const values = [...points.map(p => p.prog), ...targets.map(([, value]) => value)];
  const low = Math.min(...values) - 0.01;
  const high = Math.max(...values) + 0.01;
  const firstDay = Math.min(0, ...points.map(p => p.day)); // August races sit before the September tick
  const x = day => PAD.left + (day - firstDay) / (SEASON_DAYS - firstDay) * (right - PAD.left);
  const y = value => PAD.top + (high - value) / (high - low) * (bottom - PAD.top);
  const text = (atX, atY, value, anchor = 'start') =>
    `<text x="${atX}" y="${atY}" font-size="11" text-anchor="${anchor}" fill="var(--soft)">${value}</text>`;

  const step = high - low > 0.2 ? 0.05 : 0.02;
  const parts = [];
  for (let i = Math.ceil(low / step); i * step <= high; i++) {
    const at = y(i * step);
    parts.push(`<line x1="${PAD.left}" x2="${right}" y1="${at}" y2="${at}" stroke="var(--line)"/>`,
      text(PAD.left - 6, at + 4, Math.round(i * step * 100) + '%', 'end'));
  }
  parts.push(...MONTHS.map(([month, day]) => text(x(day), HEIGHT - 8, month)));

  const ordered = [...targets].sort((a, b) => b[1] - a[1]);
  const labelY = spreadLabels(ordered.map(([, value]) => y(value) + 4));
  ordered.forEach(([level, value], i) => parts.push(
    `<line x1="${PAD.left}" x2="${right}" y1="${y(value)}" y2="${y(value)}" stroke="var(--soft)" stroke-dasharray="2 4"/>`,
    text(right + 5, labelY[i], `${escapeHtml(level)} ${formatPercent(value)}`),
  ));

  parts.push('<line id="crosshair" stroke="var(--soft)" visibility="hidden"/>');
  for (const s of series) {
    const line = s.points.map(p => `${x(seasonDay(p.date))},${y(p.prog)}`).join(' ');
    parts.push(`<polyline fill="none" stroke="${s.colour}" stroke-width="2" stroke-linejoin="round" points="${line}"/>`);
  }
  parts.push(...points.map(p => `<circle cx="${x(p.day)}" cy="${y(p.prog)}" r="4.5" fill="${p.series.colour}" stroke="var(--bg)" stroke-width="2"/>`));
  svg.innerHTML = parts.join('');

  // Crosshair: snaps to the nearest race day and lists every crew that raced on it.
  const days = [...new Set(points.map(p => p.day))].sort((a, b) => a - b);
  const crosshair = svg.querySelector('#crosshair');
  let current = -1;
  const hide = () => { tooltip.hidden = true; crosshair.setAttribute('visibility', 'hidden'); current = -1; };
  const showDay = index => {
    current = index;
    const at = x(days[index]);
    for (const [name, value] of Object.entries({ x1: at, x2: at, y1: PAD.top, y2: bottom, visibility: 'visible' })) crosshair.setAttribute(name, value);
    tooltip.innerHTML = points.filter(p => p.day === days[index]).sort((a, b) => b.prog - a.prog)
      .map(p => `<div><i style="background:${p.series.colour}"></i><b>${formatPercent(p.prog)}</b> ${escapeHtml(p.series.name)}<br>`
        + `<span class="note">${shortDate(p.date)} · ${escapeHtml(p.label)}</span></div>`).join('');
    tooltip.hidden = false;
    const left = Math.min(Math.max(at - tooltip.offsetWidth / 2, 0), width - tooltip.offsetWidth);
    tooltip.style.left = left + 'px';
  };
  svg.onpointermove = event => {
    const at = event.clientX - svg.getBoundingClientRect().left;
    showDay(days.reduce((best, day, i) => (Math.abs(x(day) - at) < Math.abs(x(days[best]) - at) ? i : best), 0));
  };
  svg.onpointerleave = event => { if (event.pointerType === 'mouse') hide(); };
  svg.onblur = hide;
  svg.onkeydown = event => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!move) return;
    event.preventDefault();
    showDay(Math.min(days.length - 1, Math.max(0, current + move)));
  };
}
