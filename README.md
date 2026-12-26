# Y'all Coming

Party invitations and RSVPs that you host yourself. Your guest list stays on your own instance: guests don't need an account, and there is no shared directory of people.

![Y’all coming? Porch lights on a dark blue poster](public/cards/porch.png)

**Status: early.** You can plan a party, invite people, and hear back. It hasn't been used for a real party yet. The [plan](plans/design.md) has what comes next.

## For guests

- A personal link, with nothing to sign up for. It names the host who invited them.
- Answer going, maybe, or can't go. Add who's coming along, and when you'll arrive and leave.
- Choose what other guests see: your full name, your first name, or "A guest".
- Claim something to bring, leave a comment, or react.
- Add the party to a calendar, or open the address in a map.
- Find every party again in the browser that opened it. To have them on other devices too, make an account with a passkey: no email, no password.
- Turn on notifications. On an iPhone or iPad, add Y'all Coming to the Home Screen first.

## For hosts

- Six looks for the party page.
- One list of people, kept from party to party, with tags such as "next party".
- Text or email each guest their link from your own phone, with the message already written.
- See who hasn't answered and when you last reached out, and answer for someone who told you in person.
- Message everyone who might come, or only those who haven't answered. Automatic reminders go to guests with notifications on.
- Co-hosts. Each invite names the host who sent it.
- Sign in with a passkey. There are no passwords.

## Planned

- Sending email from the app.
- Two instances hosting one party together, each keeping its own guests' contact details.
- Photo uploads. For now, a party can link to a shared album.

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

To see the host's side, make yourself a host and open the link it prints:

```bash
bun run add-host "Your Name"
```

Notifications don't work on `localhost`. They need a deployed instance.

## Put it online

It runs on [Cloudflare Workers](https://workers.cloudflare.com) with a D1 database. There is no database server to set up. You need a Cloudflare account and a domain on it.

1. Sign in: `bunx cf auth login`.
2. Create a D1 database named `yallcoming`, near you, and a Worker named `yallcoming`.
3. Give the Worker a secret named `VAPID_PRIVATE_KEY`, made the way `.env.example` describes.
4. Attach your domain to the Worker.
5. Run `bun run build && bun run deploy`. This also updates the database.
6. Make yourself the first host: `bun run add-host "Your Name" --remote --url https://your-domain`. Open the link it prints within a day. You can add more hosts from People.

To deploy on every push instead, connect your fork to the Worker with [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/). Use `bun run build` as the build command and `bun run deploy` as the deploy command.

You need Cloudflare's paid Workers plan. A party page takes about 15 ms of CPU time, and the free plan allows 10 ms.

## Add people from a script

Make an API key in Settings, then:

```bash
curl https://your-domain/api/people \
  -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{ "name": "Fern Rossi", "phone": "415-555-0123", "tags": ["next party"] }'
```

`GET /api/people?tag=next+party` returns the list.

## Develop

| Command                 | What it does                                                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------------- |
| `bun run typecheck`     | Type check                                                                                        |
| `bun run test`          | Unit tests, inside the Workers runtime                                                            |
| `bun run test:e2e`      | Builds the app and tests it in a headless browser. First time: `bunx playwright install chromium` |
| `bun run format`        | Format everything                                                                                 |
| `bun scripts/images.ts` | Redraw the app icons and link previews                                                            |
| `bun run db:generate`   | Write a migration after changing `app/schema.ts`                                                  |

## License

[AGPL-3.0-or-later](LICENSE). If you run a changed version for other people, you have to offer them your source.
