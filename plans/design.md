# Design and roadmap

## Goal

A party tool you host yourself, one instance per household or friend group. It remembers guests from one party to the next, and has no shared database of people. Two instances can host one party together.

## People belong to an instance

- Each instance keeps its own list of people. Nothing is shared between instances except what a combined party needs.
- Guests need no account. A personal link opens one party, and nothing else of that guest's.
- Whoever holds a link can answer as that guest at that party, so the page never shows contact details.
- The browser remembers the invites it opened. A guest can make an account with a passkey to have them on their other devices.
- Opening a link never changes an answer. Chat apps fetch links to build previews, so only a button press counts.
- Every invite records which host sent it.

## Combined parties

One instance is the party's home. Another host's instance joins through a one-time pairing link.

- Each instance keeps its own guests' phone numbers and emails. It sends the home instance only a display name, an opaque guest ID, and the answer.
- A message to everyone goes to each joined instance, which delivers it to its own guests.
- Guests always use the instance of the host who invited them.
- Instances sign requests to each other with their own keys. Either side can unpair.
- Someone invited by both hosts shows up twice, and the hosts are asked whether it is the same person. Phone numbers are never compared, not even hashed: hashed phone numbers are easy to reverse.

## Reaching guests

Channels sit behind one interface. Hosts get a list of who hasn't answered, when they were last contacted, and one button per person.

1. The host's own phone: a text message with the guest's link filled in, ready to send. Works for everyone.
2. Push notifications.
3. Email.
4. SMS through a provider, for guests who asked for texts.

## Modules

Parts a host turns on per party: a "bringing" list, photos, and contact sharing between guests who both opted in. They live in this repo; loading third-party code at run time is out of scope.

## Look

A screen-printed gig poster: a few flat inks, wood-type titles with a misprinted second layer, and one animated drawing per theme. The question is always "Y'all coming?", and answering tears off a ticket. A theme is data in `app/themes.ts` plus a drawing in `app/poster/motif.tsx`; a test checks that its text is readable. Guest pages are plain CSS modules. Mantine is only on host pages, so guests don't download it. Every page is laid out for phones and desktops: in a wide window the poster stays put on the left and the rest sits on a second sheet beside it, and host pages use two columns.

## Decisions

- **No secret is ever in a path.** An invite is `/p/<party>#<key>`, a guest's icon opens `/home#<key>.<key>`, and a host's one-time link is `/welcome#<key>`. Browsers don't send what's after the `#`, so keys stay out of server logs, analytics, and referrers. A script in the page's head swaps the key for a cookie and takes it out of the address bar.
- **A party's address alone shows only its name, date, and look.** That's enough for a link preview. The place, details, names, and answers wait for the key.
- **Every form a guest sends says which invite it was drawn for,** so a page left open can't answer for another guest whose link to the same party was opened next in that browser.
- **A guest's data stays in their browser unless they make an account.** The invites a browser opened are in its cookie, and the server keeps no record of which belong together. A forwarded link gives away one party. It's a cookie and not `localStorage` because the server draws the pages, scripts can't read it, and Safari deletes what scripts store after a week without a visit.
- **A guest's account is only a passkey and a list of invites.** It isn't tied to a person on the hosts' list, or someone with a forwarded link could claim that guest's other parties. What the browser holds is added when they sign in, and each link opened after that. Signing out clears the browser, and deleting the account leaves the invites in it.
- **Guest accounts and hosts share nothing:** other tables, another cookie, and another secret, so no mistake with a guest's account can make them a host.
- **Notifications follow the same rule.** A device hears about the invites it holds, and about those in the account it's signed in to. The message carries that invite's link, so sending it to any other device would give the link away.
- **The Home Screen icon is the instance, not a party.** It opens the parties its browser knew when it was added. On an iPhone, the icon doesn't see links opened later in Safari, unless the guest signs in to an account in both.
- **The first host** gets in through a one-time link from `bun run add-host`. It lasts a day and is stored as a hash. Other hosts get a link made in People, which lasts three days. Hosts sign in with passkeys.
- **The session secret is derived from the push signing key,** so an instance has one secret to set up. Guests' sessions get another one, made the same way.
- **All hosts share the people list.** A party is visible only to its own hosts.
- **The outbox is a database table.** It is sent right after a host presses Send, and a schedule every five minutes retries and queues reminders. No separate queue service.
- **Channels are an interface** in `app/send.server.ts`. Push is the only one so far.
- **A party ends the same day or the next.**

## Steps

- [ ] 1. Test page. Built and deployed. Still to do: try a push on a real iPhone.
- [x] 2. First usable party: people list, create a party, co-hosts, arrival and leaving times, who hasn't answered, answering for a guest, calendar file.
- [ ] 3. Notifications: reminders and messages to guests go out by push. Still to do: email.
- [x] 4. Extras: themes, reactions, comments, bringing list, album link, "next party" list, API.
- [ ] 5. Combined parties.
- [ ] 6. Later: photo uploads, contact sharing, waitlist, SMS, a Docker build.

## Findings

- `@cloudflare/vite-plugin` 2 refuses `wrangler.jsonc`. This project uses `cloudflare.config.ts` and the `cf` tool. `cf` wants a database ID, not a name, so `scripts/database.ts` looks it up; locally the ID is made up.
- `cf build --mode` fails for React Router projects ("does not currently support `--mode`"), so the browser tests call `react-router build --mode test`.
- `cf deploy` stops in CI ("last updated via the script API") when the Worker, or a secret on it, was last changed through the API. The deploy script passes `--force`: this repo is the source of the Worker's code and settings, and secrets are kept.
- The party page with 40 guests doesn't fit the free plan's 10 ms of CPU time. Measured 2026-12-25: 80 warm loads took a median of 15 ms and at most 74 ms; 40 loads right after a deploy took a median of 18 ms and at most 221 ms. The full page with the host tools and new look, measured the same day with `cf observability tail --worker`: 80 loads took a median of 15 ms, a 90th percentile of 24 ms, and at most 367 ms. Guests' accounts didn't change it: 80 loads right after that deploy took a median of 14 ms, a 90th percentile of 40 ms, and at most 306 ms.
- The push signing key is any 32 random bytes; the public half is computed from it.
- An iPhone Home Screen app opens at the address in its manifest and doesn't share Safari's cookies, so the manifest's address holds the keys of the guest's invites after the `#`. The manifest link needs `crossorigin="use-credentials"`, or browsers fetch it without the guest's cookie. Neither has been tried on a real iPhone yet.
- D1's `batch` returns rows keyed by column name, so a join that selects two columns with the same name mixes them up. Use separate queries for those.
- D1 allows 100 variables in a query, so long inserts are split up.
- Dropping a column takes two deploys. Drizzle names every column it knows in `select()`, so the code has to forget the column first, and the migration follows once that code is live.
- better-auth refuses to start without an `account` table, even with passkeys only.
- React can't load in the Workers test runner. Keep code that needs it out of `*.server.ts` files that have tests.

## Things not to do

- No accounts that work across instances, central directory, or contact matching between instances.
- No real guest data in this repo, its tests, or its screenshots.
