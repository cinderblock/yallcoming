# Y'all Coming

Read `plans/design.md` first: the design, the roadmap, findings, and things not to do. Keep it current.

- Pushing to `master` without asking is fine while the live site holds only made-up data. Every push deploys to it, so run the checks first and look at the live site after. Once real guests are in it, ask again.
- Checks: `bun run typecheck`, `bun run test`, `bun run test:e2e`, `bun run format:check`.
- Database changes are new files in `drizzle/`, made with `bun run db:generate`. A deploy applies them before the new code goes live, so the old code must keep working with the new tables.
- The Worker, database, secret, and domain are set up outside this repo. Changing any of those needs the owner's yes.
- This repo is public. No real names, guest data, costs, or private hosts in code, tests, screenshots, or commit messages.
