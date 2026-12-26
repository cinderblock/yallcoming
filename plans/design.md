# Design and roadmap

## Goal

A party tool you host yourself, one instance per household or friend group. It remembers guests from one party to the next, and has no shared database of people. Two instances can host one party together.

## People belong to an instance

- Each instance keeps its own list of people. Nothing is shared between instances except what a combined party needs.
- Guests have no account. A personal link signs them in as themselves.
- Whoever holds a link can answer as that guest, so the page never shows contact details.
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

## Steps

- [ ] 1. Test page: personal link, inviter name, RSVP, name privacy, and push signup are built. Deployed, and CPU time is measured. Still to do: try a push on a real iPhone.
- [ ] 2. First usable party: people list, create a party, co-hosts, arrival and leaving times, who hasn't answered, answering for a guest, calendar file.
- [ ] 3. Notifications: reminders, email, messages to all guests.
- [ ] 4. Extras: reactions, comments, bringing list, album link, "next party" list, API.
- [ ] 5. Combined parties.
- [ ] 6. Later: photo uploads, contact sharing, themes, waitlist, SMS, a Docker build.

## Findings

- `@cloudflare/vite-plugin` 2 refuses `wrangler.jsonc`. This project uses `cloudflare.config.ts` and the `cf` tool. `cf` wants a database ID, not a name, so `scripts/database.ts` looks it up; locally the ID is made up.
- `cf build --mode` fails for React Router projects ("does not currently support `--mode`"), so the browser tests call `react-router build --mode test`.
- `cf deploy` stops in CI ("last updated via the script API") when the Worker, or a secret on it, was last changed through the API. The deploy script passes `--force`: this repo is the source of the Worker's code and settings, and secrets are kept.
- The party page with 40 guests doesn't fit the free plan's 10 ms of CPU time. Measured 2026-12-25: 80 warm loads took a median of 15 ms and at most 74 ms; 40 loads right after a deploy took a median of 18 ms and at most 221 ms.
- The push signing key is any 32 random bytes; the public half is computed from it.
- An iPhone Home Screen app opens at the address in its manifest, so each guest's manifest points at their personal link.

## Things not to do

- No global accounts, central directory, or contact matching between instances.
- No real guest data in this repo, its tests, or its screenshots.
