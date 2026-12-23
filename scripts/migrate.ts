/** Applies new migrations: `bun run db:migrate --local`, or `--remote` for the deployed database. */
import { parseArgs } from 'node:util';
import { d1 } from './database';

const { values } = parseArgs({ options: { local: { type: 'boolean' }, remote: { type: 'boolean' } } });
if (Boolean(values.local) === Boolean(values.remote)) throw new Error('Say which database: --local or --remote');

console.log(d1(['migrations', 'apply'], ['--dir', 'drizzle'], values.local === true));
