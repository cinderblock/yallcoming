import { execFileSync } from 'node:child_process';

/** Runs one of this project's scripts and returns what it printed. */
export const script = (name: string, ...args: string[]) =>
  execFileSync('bun', ['run', '--silent', name, ...args], { encoding: 'utf8' }).trim();
