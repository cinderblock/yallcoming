/** Runs `cf d1` against this project's database, local or deployed. */
import { DATABASE_NAME, LOCAL_DATABASE_ID } from '../cloudflare.config';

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
  const target = local ? [LOCAL_DATABASE_ID, '--local'] : [deployedId()];
  return cf(['d1', ...command, ...target, ...options]);
}
