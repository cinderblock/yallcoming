# Y'all Coming

Party invitations and RSVPs that you host yourself. Your guest list stays on your own instance: there are no guest accounts and no shared directory of people.

**Status: early test.** You can open an invite, answer it, and turn on notifications. There are no host screens yet, so you can't run a real party with it. The [plan](plans/design.md) has what comes next.

## What works today

- Each guest gets a personal link. Nothing to sign up for.
- The invite names the host who actually invited that guest, co-hosts included.
- Guests answer going, maybe, or can't, and can change it later.
- Guests who are going, or might be, choose what other guests see: their full name, their first name, or "A guest".
- Guests can turn on push notifications and get one that confirms it. Sending party updates isn't built yet. On an iPhone or iPad, they first add the party to their Home Screen.

## Planned

- Host screens: create a party, manage co-hosts, and see who hasn't answered.
- Answering for a guest who told you over the phone.
- Arriving late or leaving early.
- Reminders and party updates, by push and email.
- "I'm bringing…" lists, reactions, and photos.
- Two instances hosting one party together, each keeping its own guests' contact details.

## Run it on your computer

You need [Bun](https://bun.sh).

```bash
git clone https://github.com/cinderblock/yallcoming
cd yallcoming
bun install
cp .env.example .env   # then fill in the key; the file says how
bun run dev
```

In a second terminal, add a made-up party and get a guest's link to open:

```bash
bun run demo-party
```

Notifications don't work on `localhost`. They need a deployed instance.

## Put it online

It runs on [Cloudflare Workers](https://workers.cloudflare.com) with a D1 database. There is no database server to set up. You need a Cloudflare account and a domain on it.

1. Sign in: `bunx cf auth login`.
2. Create a D1 database named `yallcoming`, near you, and a Worker named `yallcoming`.
3. Give the Worker a secret named `VAPID_PRIVATE_KEY`, made the way `.env.example` describes.
4. Attach your domain to the Worker.
5. Run `bun run build && bun run deploy`. This also updates the database.
6. Add a made-up party and get a link to open: `bun run demo-party --remote --url https://your-domain`.

To deploy on every push instead, connect your fork to the Worker with [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/). Use `bun run build` as the build command and `bun run deploy` as the deploy command.

You need Cloudflare's paid Workers plan. A party page takes about 15 ms of CPU time, and the free plan allows 10 ms.

## Develop

| Command               | What it does                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------- |
| `bun run typecheck`   | Type check                                                                                        |
| `bun run test`        | Unit tests, inside the Workers runtime                                                            |
| `bun run test:e2e`    | Builds the app and tests it in a headless browser. First time: `bunx playwright install chromium` |
| `bun run format`      | Format everything                                                                                 |
| `bun run db:generate` | Write a migration after changing `app/schema.ts`                                                  |

## License

[AGPL-3.0-or-later](LICENSE). If you run a changed version for other people, you have to offer them your source.
