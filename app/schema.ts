import { sql } from 'drizzle-orm';
import { type AnySQLiteColumn, index, integer, primaryKey, sqliteTable, text, unique } from 'drizzle-orm/sqlite-core';
import { themeIds } from './themes';
import { newToken } from './tokens.server';
import { audiences, nameDisplays, reactionEmoji, statuses } from './vocabulary';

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
  /** Contact details and notes are for hosts only. No guest page may show them. */
  phone: text().notNull().default(''),
  email: text().notNull().default(''),
  notes: text().notNull().default(''),
  /** Signs a browser in as this guest. It's in their Home Screen icon and their cookie. Made when first needed. */
  homeToken: text().unique(),
  createdAt: createdAt(),
});
export type Person = typeof person.$inferSelect;

const personId = () =>
  text()
    .notNull()
    .references(() => person.id, { onDelete: 'cascade' });

export const personTag = sqliteTable('person_tag', { personId: personId(), tag: text().notNull() }, t => [
  primaryKey({ columns: [t.personId, t.tag] }),
]);

export const party = sqliteTable('party', {
  /** In every invite link, so it's short. It isn't secret, but nobody can guess it. */
  id: text()
    .primaryKey()
    .$defaultFn(() => newToken(8)),
  title: text().notNull(),
  description: text().notNull().default(''),
  location: text().notNull().default(''),
  /** UTC, ISO 8601. */
  startsAt: text().notNull(),
  endsAt: text(),
  /** IANA zone the party happens in. Times are always shown in it. */
  timeZone: text().notNull(),
  theme: text({ enum: themeIds }).notNull().default('porch'),
  /** How many people each guest may bring along. */
  maxPlusOnes: integer().notNull().default(0),
  comments: integer({ mode: 'boolean' }).notNull().default(true),
  bringing: integer({ mode: 'boolean' }).notNull().default(false),
  reminders: integer({ mode: 'boolean' }).notNull().default(true),
  /** A shared photo album somewhere else. */
  albumUrl: text().notNull().default(''),
  cancelledAt: text(),
  createdAt: createdAt(),
});
export type Party = typeof party.$inferSelect;

const partyId = () =>
  text()
    .notNull()
    .references(() => party.id, { onDelete: 'cascade' });

export const partyHost = sqliteTable('party_host', { partyId: partyId(), personId: personId() }, t => [
  primaryKey({ columns: [t.partyId, t.personId] }),
]);

export const invite = sqliteTable(
  'invite',
  {
    id: id(),
    partyId: partyId(),
    personId: personId(),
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
    /** The host who answered for them, after a phone call for instance. Null when the guest did. */
    answeredBy: text().references(() => person.id, { onDelete: 'set null' }),
    /** Names of the people they're bringing. */
    plusOnes: text({ mode: 'json' }).$type<string[]>().notNull().default([]),
    /** Null means from the start, or until the end. */
    arrivesAt: text(),
    leavesAt: text(),
    /** For the hosts only. */
    note: text().notNull().default(''),
    createdAt: createdAt(),
  },
  t => [unique().on(t.partyId, t.personId)],
);
export type Invite = typeof invite.$inferSelect;

const inviteId = () =>
  text()
    .notNull()
    .references(() => invite.id, { onDelete: 'cascade' });

export const pushSubscription = sqliteTable(
  'push_subscription',
  {
    /** The browser's push service URL. One per installed app. */
    endpoint: text().primaryKey(),
    personId: personId(),
    p256dh: text().notNull(),
    auth: text().notNull(),
    createdAt: createdAt(),
  },
  t => [index('push_subscription_person').on(t.personId)],
);
export type PushSubscriptionRow = typeof pushSubscription.$inferSelect;

/** Every time a guest was contacted about a party, by a host or automatically. */
export const contact = sqliteTable(
  'contact',
  {
    id: id(),
    inviteId: inviteId(),
    via: text({ enum: ['phone', 'push', 'email'] }).notNull(),
    /** Null when it was automatic. */
    sentBy: text().references(() => person.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  t => [index('contact_invite').on(t.inviteId)],
);

export const message = sqliteTable(
  'message',
  {
    id: id(),
    partyId: partyId(),
    /** Null for automatic reminders. */
    sentBy: text().references(() => person.id, { onDelete: 'set null' }),
    /** Which automatic reminder this is, so each goes out once. Null for messages hosts write. */
    reminder: text({ enum: ['week', 'two-days', 'day-before'] }),
    audience: text({ enum: audiences }).notNull(),
    body: text().notNull(),
    createdAt: createdAt(),
  },
  t => [unique().on(t.partyId, t.reminder)],
);

/** One guest's copy of a message. Doubles as the queue of what is still to send. */
export const delivery = sqliteTable(
  'delivery',
  {
    messageId: text()
      .notNull()
      .references(() => message.id, { onDelete: 'cascade' }),
    inviteId: inviteId(),
    /** `unreachable`: no channel works for them, so a host has to text them. */
    state: text({ enum: ['pending', 'sent', 'unreachable', 'failed'] })
      .notNull()
      .default('pending'),
    attempts: integer().notNull().default(0),
    /** Not before this. Pushed forward when a sender takes it, so two never send it at once. */
    nextAttemptAt: createdAt(),
  },
  t => [
    primaryKey({ columns: [t.messageId, t.inviteId] }),
    index('delivery_queue').on(t.state, t.nextAttemptAt),
    index('delivery_invite').on(t.inviteId),
  ],
);

export const comment = sqliteTable(
  'comment',
  { id: id(), partyId: partyId(), personId: personId(), body: text().notNull(), createdAt: createdAt() },
  t => [index('comment_party').on(t.partyId, t.createdAt)],
);

export const reaction = sqliteTable(
  'reaction',
  { partyId: partyId(), personId: personId(), emoji: text({ enum: reactionEmoji }).notNull() },
  t => [primaryKey({ columns: [t.partyId, t.personId, t.emoji] })],
);

/** Something to bring. Hosts list what's needed, and guests can add their own. */
export const bringItem = sqliteTable(
  'bring_item',
  {
    id: id(),
    partyId: partyId(),
    label: text().notNull(),
    /** How many people should bring it. */
    needed: integer().notNull().default(1),
    /** Null when a host listed it. */
    addedBy: text().references(() => person.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  t => [index('bring_item_party').on(t.partyId)],
);

export const bringClaim = sqliteTable(
  'bring_claim',
  {
    itemId: text()
      .notNull()
      .references(() => bringItem.id, { onDelete: 'cascade' }),
    personId: personId(),
  },
  t => [primaryKey({ columns: [t.itemId, t.personId] })],
);

/** What the instance learned about itself. `origin`: its address, for links in messages sent on a schedule. */
export const setting = sqliteTable('setting', { key: text().primaryKey(), value: text().notNull() });

const hostId = () =>
  text()
    .notNull()
    .references((): AnySQLiteColumn => user.id, { onDelete: 'cascade' });

/** For scripts and shortcuts. Acts as the host who made it. Only a hash is kept. */
export const apiKey = sqliteTable('api_key', {
  id: id(),
  hostId: hostId(),
  name: text().notNull(),
  hash: text().notNull().unique(),
  createdAt: createdAt(),
  lastUsedAt: text(),
});

/** A one-time link that lets a host add a passkey: their first one, or one for a new device. */
export const hostLink = sqliteTable('host_link', {
  hash: text().primaryKey(),
  hostId: hostId(),
  expiresAt: text().notNull(),
});

// The tables below belong to better-auth, which decides their columns.

const authTime = () => integer({ mode: 'timestamp_ms' });
const userId = () =>
  text()
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' });

/** A person who can sign in as a host. Shares its ID with their `person` row. */
export const user = sqliteTable('user', {
  id: text()
    .primaryKey()
    .references(() => person.id, { onDelete: 'cascade' }),
  name: text().notNull(),
  /** better-auth insists on one. It is made up, and nothing is ever sent to it. */
  email: text().notNull().unique(),
  emailVerified: integer({ mode: 'boolean' }).notNull().default(false),
  image: text(),
  createdAt: authTime().notNull(),
  updatedAt: authTime().notNull(),
});

export const session = sqliteTable(
  'session',
  {
    id: text().primaryKey(),
    userId: userId(),
    token: text().notNull().unique(),
    expiresAt: authTime().notNull(),
    ipAddress: text(),
    userAgent: text(),
    createdAt: authTime().notNull(),
    updatedAt: authTime().notNull(),
  },
  t => [index('session_user').on(t.userId)],
);

export const account = sqliteTable('account', {
  id: text().primaryKey(),
  userId: userId(),
  accountId: text().notNull(),
  providerId: text().notNull(),
  accessToken: text(),
  refreshToken: text(),
  idToken: text(),
  accessTokenExpiresAt: authTime(),
  refreshTokenExpiresAt: authTime(),
  scope: text(),
  password: text(),
  createdAt: authTime().notNull(),
  updatedAt: authTime().notNull(),
});

export const verification = sqliteTable(
  'verification',
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: authTime().notNull(),
    createdAt: authTime().notNull(),
    updatedAt: authTime().notNull(),
  },
  t => [index('verification_identifier').on(t.identifier)],
);

export const passkey = sqliteTable(
  'passkey',
  {
    id: text().primaryKey(),
    userId: userId(),
    name: text(),
    publicKey: text().notNull(),
    credentialID: text().notNull(),
    counter: integer().notNull(),
    deviceType: text().notNull(),
    backedUp: integer({ mode: 'boolean' }).notNull(),
    transports: text(),
    aaguid: text(),
    createdAt: authTime(),
  },
  t => [index('passkey_user').on(t.userId), index('passkey_credential').on(t.credentialID)],
);
