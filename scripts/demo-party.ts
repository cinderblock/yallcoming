/**
 * Adds a made-up party with 40 guests and prints one guest's personal link.
 *
 *   bun run demo-party                                       local database
 *   bun run demo-party --remote --url https://party.example  a deployed instance
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { d1 } from './database';

const { values } = parseArgs({
  options: { remote: { type: 'boolean', default: false }, url: { type: 'string' } },
});
if (values.remote && !values.url) throw new Error('--remote needs --url, the address the instance answers at');
const base = values.url ?? 'http://localhost:5280';

const quote = (value: string | null) => (value === null ? 'NULL' : `'${value.replaceAll("'", "''")}'`);
const insert = (table: string, row: Record<string, string | null>) =>
  `INSERT INTO ${table} (${Object.keys(row).join(', ')}) VALUES (${Object.values(row).map(quote).join(', ')});`;
const newToken = () => Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64url');

const FIRST = ['Ada', 'Bruno', 'Chidi', 'Dolores', 'Emeka', 'Fern', 'Goldie', 'Hiro'];
const LAST = ['Marsh', 'Okafor', 'Pine', 'Quill', 'Rossi'];

const sql: string[] = [];
const addPerson = (name: string) => {
  const id = crypto.randomUUID();
  sql.push(insert('person', { id, name }));
  return id;
};

const partyId = crypto.randomUUID();
const startsAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
startsAt.setUTCHours(3, 0, 0, 0);
sql.push(
  insert('party', {
    id: partyId,
    title: 'Backyard Movie Night',
    description: 'Bring a blanket. Popcorn’s on us.',
    location: '12 Example Lane',
    starts_at: startsAt.toISOString(),
    time_zone: 'America/Los_Angeles',
  }),
);

const hosts = [addPerson('Robin Vale'), addPerson('Sasha Birch')];
for (const host of hosts) sql.push(insert('party_host', { party_id: partyId, person_id: host }));

const tokens = Array.from({ length: 40 }, (_, i) => {
  const token = newToken();
  // The first guest hasn't answered; that link is the one printed.
  const status = i === 0 ? null : ['going', 'going', 'maybe', 'no'][i % 4]!;
  sql.push(
    insert('invite', {
      id: crypto.randomUUID(),
      party_id: partyId,
      person_id: addPerson(`${FIRST[i % FIRST.length]} ${LAST[Math.floor(i / FIRST.length)]}`),
      invited_by: hosts[(i + 1) % 2]!,
      token,
      status,
      name_display: ['full', 'full', 'first', 'hidden'][Math.floor(i / 4) % 4]!,
      answered_at: status && new Date(Date.now() - i * 60_000).toISOString(),
    }),
  );
  return token;
});

const dir = mkdtempSync(join(tmpdir(), 'yallcoming-'));
const file = join(dir, 'demo.sql');
try {
  writeFileSync(file, sql.join('\n'));
  d1(['raw'], ['--sql:file', file], !values.remote);
} finally {
  rmSync(dir, { recursive: true });
}

console.log(`${base}/i/${tokens[0]}`);
