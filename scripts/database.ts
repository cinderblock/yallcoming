/** Runs `cf d1` against this project's database, local or deployed. */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DATABASE_NAME, LOCAL_DATABASE_ID, localState } from '../cloudflare.config';

function cf(args: string[]): string {
  const run = Bun.spawnSync(['bun', 'x', 'cf', ...args], { stdout: 'pipe', stderr: 'pipe' });
  if (run.exitCode !== 0) throw new Error(`cf ${args.join(' ')} failed:\n${run.stdout}${run.stderr}`);
  return run.stdout.toString();
}

function deployedId(): string {
  const databases = JSON.parse(cf(['d1', 'list', '--name', DATABASE_NAME])) as { name: string; uuid: string }[];
  const found = databases.find(database => database.name === DATABASE_NAME);
  if (!found) throw new Error(`No D1 database named ${DATABASE_NAME} in this Cloudflare account`);
  return found.uuid;
}

export function d1(command: string[], options: string[], local: boolean): string {
  const target = local ? [LOCAL_DATABASE_ID, '--local', '--persist-to', localState()] : [deployedId()];
  return cf(['d1', ...command, ...target, ...options]);
}

export const quote = (value: string | null) => (value === null ? 'NULL' : `'${value.replaceAll("'", "''")}'`);

export function runSql(statements: string[], local: boolean): void {
  const dir = mkdtempSync(join(tmpdir(), 'yallcoming-'));
  const file = join(dir, 'run.sql');
  try {
    writeFileSync(file, statements.join('\n'));
    d1(['raw'], ['--sql:file', file], local);
  } finally {
    rmSync(dir, { recursive: true });
  }
}
