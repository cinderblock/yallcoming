import { oneOf, text } from '~/form';
import type { PartyValues } from '~/hosting.server';
import { themeIds } from '~/themes';
import { fromWallClock, isTimeZone } from '~/when';

/** A party from the form, or what's wrong with it. */
export function readParty(form: FormData): { values: PartyValues } | { error: string } {
  const title = text(form, 'title', 80);
  if (!title) return { error: 'Give the party a name.' };
  const timeZone = text(form, 'timeZone', 60);
  if (!isTimeZone(timeZone)) return { error: 'Pick a time zone.' };
  const date = text(form, 'date', 10);
  const startsAt = fromWallClock(date, text(form, 'start', 5), timeZone);
  if (!startsAt) return { error: 'Pick a date and a start time.' };

  let endsAt = null;
  const end = text(form, 'end', 5);
  if (end) {
    endsAt = fromWallClock(date, end, timeZone);
    // An end that isn't after the start is in the small hours of the next day.
    if (endsAt && endsAt <= startsAt) {
      const next = new Date(Date.parse(`${date}T00:00:00Z`) + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      endsAt = fromWallClock(next, end, timeZone);
    }
    if (!endsAt) return { error: 'That end time isn’t a time.' };
  }

  const albumUrl = text(form, 'albumUrl', 500);
  if (albumUrl && !(URL.canParse(albumUrl) && new URL(albumUrl).protocol === 'https:')) {
    return { error: 'The album link should start with https://' };
  }
  return {
    values: {
      title,
      description: text(form, 'description', 4000),
      location: text(form, 'location', 200),
      startsAt,
      endsAt,
      timeZone,
      theme: oneOf(themeIds, form.get('theme')) ?? 'porch',
      maxPlusOnes: Math.min(5, Math.max(0, Math.trunc(Number(form.get('maxPlusOnes'))) || 0)),
      comments: form.has('comments'),
      bringing: form.has('bringing'),
      reminders: form.has('reminders'),
      albumUrl,
    },
  };
}
