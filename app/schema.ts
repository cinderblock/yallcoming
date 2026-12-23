import { sql } from 'drizzle-orm';
import { index, primaryKey, sqliteTable, text, unique } from 'drizzle-orm/sqlite-core';

const id = () =>
  text()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const createdAt = () =>
  text()
    .notNull()
    .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`);

/** Everyone this instance knows, hosts included. Never leaves the instance. */
export const person = sqliteTable('person', {
  id: id(),
  name: text().notNull(),
  createdAt: createdAt(),
});

export const party = sqliteTable('party', {
  id: id(),
  title: text().notNull(),
  description: text().notNull().default(''),
  location: text().notNull().default(''),
  /** UTC, ISO 8601. */
  startsAt: text().notNull(),
  /** IANA zone the party happens in. Times are always shown in it. */
  timeZone: text().notNull(),
  createdAt: createdAt(),
});

export const partyHost = sqliteTable(
  'party_host',
  {
    partyId: text()
      .notNull()
      .references(() => party.id, { onDelete: 'cascade' }),
    personId: text()
      .notNull()
      .references(() => person.id, { onDelete: 'cascade' }),
  },
  t => [primaryKey({ columns: [t.partyId, t.personId] })],
);

export const statuses = ['going', 'maybe', 'no'] as const;
export type Status = (typeof statuses)[number];

/** How a guest appears to other guests. Hosts always see the real name. */
export const nameDisplays = ['full', 'first', 'hidden'] as const;
export type NameDisplay = (typeof nameDisplays)[number];

export const invite = sqliteTable(
  'invite',
  {
    id: id(),
    partyId: text()
      .notNull()
      .references(() => party.id, { onDelete: 'cascade' }),
    personId: text()
      .notNull()
      .references(() => person.id, { onDelete: 'cascade' }),
    /** The host who added this guest, who is not always the party's main host. */
    invitedBy: text()
      .notNull()
      .references(() => person.id),
    /** The guest's personal link. Whoever holds it can answer as the guest. */
    token: text().notNull().unique(),
    /** Null until the guest answers. */
    status: text({ enum: statuses }),
    nameDisplay: text({ enum: nameDisplays }).notNull().default('full'),
    answeredAt: text(),
    createdAt: createdAt(),
  },
  t => [unique().on(t.partyId, t.personId)],
);

export const pushSubscription = sqliteTable(
  'push_subscription',
  {
    /** The browser's push service URL. One per installed app. */
    endpoint: text().primaryKey(),
    personId: text()
      .notNull()
      .references(() => person.id, { onDelete: 'cascade' }),
    p256dh: text().notNull(),
    auth: text().notNull(),
    createdAt: createdAt(),
  },
  t => [index('push_subscription_person').on(t.personId)],
);
export type PushSubscriptionRow = typeof pushSubscription.$inferSelect;
