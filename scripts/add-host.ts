/**
 * Makes a one-time link that signs someone in as a host. This is how the first
 * host of a new instance gets in, and how to recover when nobody can sign in.
 * It needs access to the database, which only the instance's owner has.
 *
 *   bun run add-host "Robin Vale"                                       local database
 *   bun run add-host "Robin Vale" --remote --url https://party.example  a deployed instance
 *
 * Someone who already hosts under that name gets a link for a new device.
 */
import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import { quote, runSql } from './database';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { remote: { type: 'boolean', default: false }, url: { type: 'string' } },
});
const name = positionals[0]?.trim();
if (!name || positionals.length > 1) throw new Error('Give the host’s name, in quotes');
if (values.remote && !values.url) throw new Error('--remote needs --url, the address the instance answers at');

const id = crypto.randomUUID();
const token = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
const hash = createHash('sha256').update(token).digest('hex');
const now = Date.now();
const expiresAt = new Date(now + 24 * 60 * 60 * 1000).toISOString();
const who = quote(name);

runSql(
  [
    // Someone who can already sign in comes first, then someone who hosts a party, then a new person.
    `INSERT INTO person (id, name) SELECT '${id}', ${who}
      WHERE NOT EXISTS (SELECT 1 FROM user WHERE name = ${who})
        AND NOT EXISTS (SELECT 1 FROM person JOIN party_host ON person_id = person.id WHERE name = ${who});`,
    `INSERT INTO user (id, name, email, created_at, updated_at)
      SELECT person.id, name, person.id || '@host.invalid', ${now}, ${now} FROM person
      LEFT JOIN party_host ON person_id = person.id
      WHERE name = ${who} AND (person.id = '${id}' OR person_id IS NOT NULL)
        AND NOT EXISTS (SELECT 1 FROM user WHERE name = ${who})
      ORDER BY person.created_at DESC LIMIT 1;`,
    `INSERT INTO host_link (hash, host_id, expires_at)
      SELECT '${hash}', id, '${expiresAt}' FROM user WHERE name = ${who} LIMIT 1;`,
  ],
  !values.remote,
);

console.log(`${values.url ?? 'http://localhost:5280'}/welcome/${token}`);
