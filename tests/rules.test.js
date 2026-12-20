import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BOATS, crewPoints, eligibility, lowestLevel, speedAtRate } from '../js/rules.js';
import { clubNames } from '../js/clubs.js';

const limits = { Club: { '8+': 2000, '2x/-': null }, Inter: { '8+': 5600, '2x/-': 1400 } };

test('crew points leave out the cox and count missing rowers', () => {
  const seats = [{ seat: 'Stroke', points: 580 }, { seat: '7', points: null }, { seat: 'Cox', points: 900 }];
  assert.deepEqual(crewPoints(seats), { total: 580, missing: 1 });
});

test('lowest level includes crews exactly on the limit', () => {
  assert.equal(lowestLevel(2000, limits, '8+'), 'Club');
  assert.equal(lowestLevel(2001, limits, '8+'), 'Inter');
  assert.equal(lowestLevel(5601, limits, '8+'), 'Senior');
  assert.equal(eligibility(1500, limits, '8+')[0].spare, 500);
});

test('a level with no limit in the workbook is never called eligible', () => {
  assert.equal(eligibility(0, limits, '2x/-')[0].limit, undefined);
  assert.equal(lowestLevel(0, limits, '2x/-'), 'Inter');
});

test('every boat allows 250 points a rower at Club and 700 at Inter', () => {
  const { limits: sheet } = JSON.parse(readFileSync(new URL('../data/points.json', import.meta.url)));
  for (const [name, { seats, limit }] of Object.entries(BOATS)) {
    assert.equal(sheet.Club[limit], 250 * seats.length, `Club ${name}`);
    assert.equal(sheet.Inter[limit], 700 * seats.length, `Inter ${name}`);
  }
});

test('training speed matches the workbook for a 6:12 at rate 38', () => {
  const at16 = speedAtRate(16, { raceTime: 372, raceRate: 38 });
  assert.ok(Math.abs(at16.speed - 4.029636309508768) < 1e-9);
  assert.ok(Math.abs(at16.share - 0.7495123535686309) < 1e-9);
  assert.ok(Math.abs(at16.distancePerStroke - 15.11113616065788) < 1e-9);
  assert.ok(Math.abs(at16.split - 124.081) < 0.001);
  assert.equal(speedAtRate(38, { raceTime: 372, raceRate: 38 }).share, 1);
});

test('club spellings are merged', () => {
  const cases = [
    ['UGBC A', '', ['University of Galway']],
    ['Univ of Galway (IRL) (A)', 'Met Regatta', ['University of Galway']],
    ['QUBBC A-Harte', '', ["Queen's University Belfast"]],
    ['Queen’s (B)', 'BUCS Regatta', ["Queen's University Belfast"]],
    ['ULRC / Shandon A', '', ['University of Limerick', 'Shandon']],
    ["Skibbereen R.C. (O'Donovan)", '', ['Skibbereen RC']],
    ['Lee, Sheehan, M', '', ['Lee']],
    ['Heriot-Watt', 'BUCS Head', ['Heriot-Watt University']],
    ['Durham Univ (A)', 'Met Regatta', ['Durham University']],
    ['Durham (B)', 'BUCS Head', ['Durham University']],
    ['University of Saint Andrews', 'HWR TT', ['St Andrews University']],
    ['Oxford Brookes Univ', 'Met Regatta', ['Oxford Brookes University']],
    ['', '', []],
  ];
  for (const [entry, event, expected] of cases) assert.deepEqual(clubNames(entry, event), expected, entry);
});

test('clubs with similar names stay apart', () => {
  assert.notDeepEqual(clubNames('Belfast RC'), clubNames('Belfast BC'));
  assert.notDeepEqual(clubNames('Reading RC', 'Met Regatta'), clubNames('Reading', 'BUCS Regatta'));
  assert.notDeepEqual(clubNames('Galway'), clubNames('UGBC'));
});
