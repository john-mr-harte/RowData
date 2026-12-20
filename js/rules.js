// Points rules and the rate/speed model. Pure functions, unit tested.

export const LEVELS = ['Club', 'Inter', 'Senior'];

/**
 * Rowing seats, cox, which points count, and the workbook's limit column for each boat.
 * Limits work out at 250 a rower for Club and 700 for Inter, so quads and coxless fours use the 4+ column.
 */
export const BOATS = {
  '8+': { seats: ['Stroke', '7', '6', '5', '4', '3', '2', 'Bow'], cox: true, kind: 'sweep', limit: '8+' },
  '4+': { seats: ['Stroke', '3', '2', 'Bow'], cox: true, kind: 'sweep', limit: '4+' },
  '4-': { seats: ['Stroke', '3', '2', 'Bow'], cox: false, kind: 'sweep', limit: '4+' },
  '4x': { seats: ['Stroke', '3', '2', 'Bow'], cox: false, kind: 'scull', limit: '4+' },
  '4x+': { seats: ['Stroke', '3', '2', 'Bow'], cox: true, kind: 'scull', limit: '4+' },
  '2-': { seats: ['Stroke', 'Bow'], cox: false, kind: 'sweep', limit: '2x/-' },
  '2x': { seats: ['Stroke', 'Bow'], cox: false, kind: 'scull', limit: '2x/-' },
  '1x': { seats: ['Sculler'], cox: false, kind: 'scull', limit: '1x' },
};

/**
 * Each level with its limit for this boat and the points to spare.
 * Senior has no limit. `limit` is undefined for a level the workbook gives no limit for.
 */
export function eligibility(total, limits, limitColumn) {
  return LEVELS.map(level => {
    if (level === 'Senior') return { level, limit: Infinity, spare: Infinity, eligible: true };
    const limit = limits[level]?.[limitColumn] ?? undefined;
    return { level, limit, spare: limit === undefined ? undefined : limit - total, eligible: limit !== undefined && total <= limit };
  });
}

export const lowestLevel = (total, limits, limitColumn) =>
  eligibility(total, limits, limitColumn).find(row => row.eligible).level;

/** Crew points from seats of { seat, points }. Coxes do not count; `missing` is how many rowers have no points listed. */
export function crewPoints(seats) {
  const rowers = seats.filter(({ seat }) => seat !== 'Cox');
  return {
    total: rowers.reduce((sum, { points }) => sum + (points ?? 0), 0),
    missing: rowers.filter(({ points }) => points == null).length,
  };
}

/**
 * Kleshnev's constant-work-per-stroke model, as in the workbook's Rate Speed Calculator:
 * speed rises with the cube root of stroke rate.
 */
export function speedAtRate(rate, { raceTime, raceRate, raceDistance = 2000, work = 0, conditions = 0, current = 0 }) {
  const raceSpeed = raceDistance / raceTime;
  const speed = raceSpeed * Math.cbrt((1 + work) * rate / raceRate) * (1 + conditions) + current;
  return { speed, share: speed / raceSpeed, split: 500 / speed, distancePerStroke: speed * 60 / rate };
}
