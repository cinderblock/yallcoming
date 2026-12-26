/**
 * Adds a made-up party with 40 guests and prints one guest's personal link.
 *
 *   bun run demo-party                                       local database
 *   bun run demo-party --theme melon                         another look
 *   bun run demo-party --links 2                             links of two guests
 *   bun run demo-party --remote --url https://party.example  a deployed instance
 */
import { parseArgs } from 'node:util';
import { type ThemeId, themeIds } from '../app/themes';
import { inviteLink } from '../app/links';
import { newToken } from '../app/tokens.server';
import { quote, runSql } from './database';

const { values } = parseArgs({
  options: {
    remote: { type: 'boolean', default: false },
    url: { type: 'string' },
    theme: { type: 'string', default: 'porch' },
    links: { type: 'string', default: '1' },
  },
});
if (values.remote && !values.url) throw new Error('--remote needs --url, the address the instance answers at');
if (!themeIds.includes(values.theme as ThemeId)) throw new Error(`--theme is one of ${themeIds.join(', ')}`);
const base = values.url ?? 'http://localhost:5280';

const insert = (table: string, row: Record<string, string | null>) =>
  `INSERT INTO ${table} (${Object.keys(row).join(', ')}) VALUES (${Object.values(row).map(quote).join(', ')});`;

const FIRST = ['Ada', 'Bruno', 'Chidi', 'Dolores', 'Emeka', 'Fern', 'Goldie', 'Hiro'];
const LAST = ['Marsh', 'Okafor', 'Pine', 'Quill', 'Rossi'];

const sql: string[] = [];
const addPerson = (name: string) => {
  const id = crypto.randomUUID();
  sql.push(insert('person', { id, name }));
  return id;
};

const partyId = newToken(8);
const startsAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
startsAt.setUTCHours(3, 0, 0, 0);
sql.push(
  insert('party', {
    id: partyId,
    title: 'Backyard Movie Night',
    description: 'Bring a blanket. Popcorn’s on us.',
    location: '12 Example Lane',
    starts_at: startsAt.toISOString(),
    ends_at: new Date(startsAt.getTime() + 4 * 60 * 60 * 1000).toISOString(),
    theme: values.theme,
    max_plus_ones: '2',
    bringing: '1',
    time_zone: 'America/Los_Angeles',
  }),
);

const hosts = [addPerson('Robin Vale'), addPerson('Sasha Birch')];
for (const host of hosts) sql.push(insert('party_host', { party_id: partyId, person_id: host }));

const guests = Array.from({ length: 40 }, (_, i) =>
  addPerson(`${FIRST[i % FIRST.length]} ${LAST[Math.floor(i / FIRST.length)]}`),
);
const tokens = guests.map((guest, i) => {
  const token = newToken(16);
  // The first guest hasn't answered; that link is the one printed.
  const status = i === 0 ? null : ['going', 'going', 'maybe', 'no'][i % 4]!;
  sql.push(
    insert('invite', {
      id: crypto.randomUUID(),
      party_id: partyId,
      person_id: guest,
      invited_by: hosts[(i + 1) % 2]!,
      token,
      status,
      name_display: ['full', 'full', 'first', 'hidden'][Math.floor(i / 4) % 4]!,
      plus_ones: JSON.stringify(i % 13 === 4 ? ['Pat'] : []),
      answered_at: status && new Date(Date.now() - i * 60_000).toISOString(),
    }),
  );
  return token;
});

const items: [label: string, needed: number, by: string[]][] = [
  ['Bag of ice', 2, [guests[1]!]],
  ['Folding chairs', 1, []],
  ['Peach cobbler', 1, [guests[5]!]],
];
for (const [label, needed, by] of items) {
  const id = crypto.randomUUID();
  sql.push(insert('bring_item', { id, party_id: partyId, label, needed: String(needed) }));
  for (const person of by) sql.push(insert('bring_claim', { item_id: id, person_id: person }));
}

const comments: [string, string][] = [
  [guests[1]!, 'Is there parking, or should I walk over?'],
  [hosts[0]!, 'Plenty on the street. Watch for the sprinklers.'],
  [guests[2]!, 'What are we watching?'],
];
comments.forEach(([person, body], i) => {
  const createdAt = new Date(Date.now() - (comments.length - i) * 40 * 60_000).toISOString();
  sql.push(
    insert('comment', { id: crypto.randomUUID(), party_id: partyId, person_id: person, body, created_at: createdAt }),
  );
});
for (const [i, emoji] of ['🎉', '🎉', '🎉', '❤️', '🔥'].entries()) {
  sql.push(insert('reaction', { party_id: partyId, person_id: guests[i + 1]!, emoji }));
}

runSql(sql, !values.remote);

for (const token of tokens.slice(0, Number(values.links))) console.log(inviteLink(base, partyId, token));
