/** Dates and times. Stored as UTC, always shown in the party's own time zone. */

const HOUR = 60 * 60 * 1000;

const formatters = new Map<string, Intl.DateTimeFormat>();
/** Making a formatter is slow, so each is made once. */
function formatter(timeZone: string, name: string, options: Intl.DateTimeFormatOptions) {
  const key = `${timeZone} ${name}`;
  let found = formatters.get(key);
  if (!found) formatters.set(key, (found = new Intl.DateTimeFormat('en-US', { timeZone, ...options })));
  return found;
}

function part(timeZone: string, name: string, options: Intl.DateTimeFormatOptions, type: string, date: Date): string {
  return formatter(timeZone, name, options)
    .formatToParts(date)
    .find(p => p.type === type)!.value;
}

/** "7 PM", "7:30 PM". */
export function timeLabel(iso: string, timeZone: string): string {
  return formatter(timeZone, 'time', { hour: 'numeric', minute: '2-digit' })
    .format(new Date(iso))
    .replace(':00', '')
    .replace(/\s/g, '\u00a0');
}

/** "Saturday, January 9", with the year when it isn't this year. */
export function dayLabel(iso: string, timeZone: string, now = new Date()): string {
  const date = new Date(iso);
  const year = (d: Date) => part(timeZone, 'year', { year: 'numeric' }, 'year', d);
  const day = formatter(timeZone, 'day', { weekday: 'long', month: 'long', day: 'numeric' }).format(date);
  return year(date) === year(now) ? day : `${day}, ${year(date)}`;
}

/** "7 PM to 11 PM PST". */
export function hoursLabel(party: { startsAt: string; endsAt: string | null; timeZone: string }): string {
  const { startsAt, endsAt, timeZone } = party;
  const zone = part(timeZone, 'zone', { hour: 'numeric', timeZoneName: 'short' }, 'timeZoneName', new Date(startsAt));
  const start = timeLabel(startsAt, timeZone);
  return `${endsAt ? `${start} to ${timeLabel(endsAt, timeZone)}` : start} ${zone}`;
}

/** "Jan 9, 7:32 PM", for comments and messages. */
export function stampLabel(iso: string, timeZone: string): string {
  return formatter(timeZone, 'stamp', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(
    new Date(iso),
  );
}

/** When the party counts as over. Without an end time, six hours in. */
export function endOf(party: { startsAt: string; endsAt: string | null }): Date {
  return new Date(party.endsAt ?? Date.parse(party.startsAt) + 6 * HOUR);
}

/** Times a guest can pick for arriving late or leaving early: at most a dozen, evenly spaced. */
export function timeChoices(party: { startsAt: string; endsAt: string | null }): string[] {
  const start = Date.parse(party.startsAt);
  const length = endOf(party).getTime() - start;
  const step = [0.5, 1, 2, 4, 12, 24].map(hours => hours * HOUR).find(ms => length / ms <= 12) ?? length / 12;
  const choices = [];
  for (let at = start + step; at < start + length; at += step) choices.push(new Date(at).toISOString());
  return choices;
}

/** A UTC time as a clock on the wall there shows it: `{ date: '2027-01-09', time: '19:00' }`. */
export function toWallClock(iso: string, timeZone: string): { date: string; time: string } {
  const parts = formatter(timeZone, 'wall', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find(p => p.type === type)!.value;
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` };
}

/** The other way around. A time skipped when clocks go forward lands an hour later. Null if it isn't a time. */
export function fromWallClock(date: string, time: string, timeZone: string): string | null {
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || !/^\d\d:\d\d$/.test(time)) return null;
  const wanted = Date.parse(`${date}T${time}:00Z`);
  if (Number.isNaN(wanted)) return null;
  const offsetAt = (at: number) => {
    const wall = toWallClock(new Date(at).toISOString(), timeZone);
    return Date.parse(`${wall.date}T${wall.time}:00Z`) - at;
  };
  // A day either side of a clock change has the offsets before and after it.
  const candidates = [-24, 24].map(hours => wanted - offsetAt(wanted + hours * HOUR));
  return new Date(candidates.find(at => at + offsetAt(at) === wanted) ?? candidates[0]!).toISOString();
}

export function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return value !== '';
  } catch {
    return false;
  }
}
