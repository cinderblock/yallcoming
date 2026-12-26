import { expect, test } from 'vitest';
import { dayLabel, fromWallClock, hoursLabel, timeChoices, toWallClock } from '~/when';

const LA = 'America/Los_Angeles';

test.each([
  ['2027-01-09', '19:00', '2027-01-10T03:00:00.000Z'],
  ['2027-07-09', '19:00', '2027-07-10T02:00:00.000Z'],
  // The night clocks go forward: 2:30 AM doesn't exist, so it becomes 3:30.
  ['2027-03-14', '02:30', '2027-03-14T10:30:00.000Z'],
  // The night they go back: 1:30 AM happens twice, and the first one counts.
  ['2027-11-07', '01:30', '2027-11-07T08:30:00.000Z'],
])('%s %s in Los Angeles is %s', (date, time, utc) => {
  expect(fromWallClock(date, time, LA)).toBe(utc);
  if (time !== '02:30') expect(toWallClock(utc, LA)).toEqual({ date, time });
});

test('nonsense is not a time', () => {
  expect(fromWallClock('', '19:00', LA)).toBeNull();
  expect(fromWallClock('2027-13-45', '19:00', LA)).toBeNull();
});

test('labels use the party’s time zone', () => {
  const party = { startsAt: '2027-01-10T03:00:00Z', endsAt: '2027-01-10T07:30:00Z', timeZone: LA };
  expect(hoursLabel(party)).toBe('7\u00a0PM to 11:30\u00a0PM PST');
  expect(dayLabel(party.startsAt, LA, new Date('2027-01-02T00:00:00Z'))).toBe('Saturday, January 9');
  expect(dayLabel(party.startsAt, LA, new Date('2026-12-25T00:00:00Z'))).toBe('Saturday, January 9, 2027');
});

test('arrival times fall inside the party, and there are never many', () => {
  expect(timeChoices({ startsAt: '2027-01-10T03:00:00Z', endsAt: '2027-01-10T05:00:00Z' })).toEqual([
    '2027-01-10T03:30:00.000Z',
    '2027-01-10T04:00:00.000Z',
    '2027-01-10T04:30:00.000Z',
  ]);
  for (const endsAt of [null, '2027-01-10T09:00:00Z', '2027-01-12T03:00:00Z', '2027-02-12T03:00:00Z']) {
    expect(timeChoices({ startsAt: '2027-01-10T03:00:00Z', endsAt }).length).toBeLessThanOrEqual(12);
  }
});
