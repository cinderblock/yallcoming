import type { Party } from './schema';

type CalendarParty = Pick<Party, 'id' | 'title' | 'description' | 'location' | 'startsAt' | 'endsAt' | 'cancelledAt'>;

const stamp = (time: string | number) => new Date(time).toISOString().replace(/[-:]|\.\d+/g, '');
const escape = (text: string) => text.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');

/** Lines longer than 75 bytes have to continue on the next, after a space. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  const lines = [''];
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > 75) {
      lines.push(' ');
      bytes = 1;
    }
    lines[lines.length - 1] += char;
    bytes += size;
  }
  return lines.join('\r\n');
}

/** An iCalendar file (RFC 5545) with one event. Adding it again updates the first copy. */
export function calendarFile(party: CalendarParty, link: string): string {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Yall Coming//EN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${party.id}@${new URL(link).hostname}`,
    `DTSTAMP:${stamp(Date.now())}`,
    `SEQUENCE:${Math.floor(Date.now() / 1000)}`,
    `DTSTART:${stamp(party.startsAt)}`,
    party.endsAt ? `DTEND:${stamp(party.endsAt)}` : 'DURATION:PT3H',
    `SUMMARY:${escape(party.title)}`,
    ...(party.location ? [`LOCATION:${escape(party.location)}`] : []),
    `DESCRIPTION:${escape([party.description, `Your invite: ${link}`].filter(Boolean).join('\n\n'))}`,
    `URL:${link}`,
    `STATUS:${party.cancelledAt ? 'CANCELLED' : 'CONFIRMED'}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ]
    .map(fold)
    .join('\r\n');
}
