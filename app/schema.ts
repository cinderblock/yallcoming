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
  /** Not used any more. The next release drops it; until then the running version still reads it. */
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
    /** The guest's personal link. Whoever holds it can answer as the guest, at this party only. */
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

/** Browsers of hosts that get notifications. Guests' are in `guestDevice`. */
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

// The tables below belong to better-auth, which decides their columns. Hosts and guests have
// separate ones, so nothing a guest does with their account can ever make them a host.

const authTime = () => integer({ mode: 'timestamp_ms' });

const userColumns = () => ({
  name: text().notNull(),
  /** better-auth insists on one. It is made up, and nothing is ever sent to it. */
  email: text().notNull().unique(),
  emailVerified: integer({ mode: 'boolean' }).notNull().default(false),
  image: text(),
  createdAt: authTime().notNull(),
  updatedAt: authTime().notNull(),
});

const sessionColumns = () => ({
  id: text().primaryKey(),
  token: text().notNull().unique(),
  expiresAt: authTime().notNull(),
  ipAddress: text(),
  userAgent: text(),
  createdAt: authTime().notNull(),
  updatedAt: authTime().notNull(),
});

const passkeyColumns = () => ({
  id: text().primaryKey(),
  name: text(),
  publicKey: text().notNull(),
  credentialID: text().notNull(),
  counter: integer().notNull(),
  deviceType: text().notNull(),
  backedUp: integer({ mode: 'boolean' }).notNull(),
  transports: text(),
  aaguid: text(),
  createdAt: authTime(),
});

const accountColumns = () => ({
  id: text().primaryKey(),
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

/** A person who can sign in as a host. Shares its ID with their `person` row. */
export const user = sqliteTable('user', {
  id: text()
    .primaryKey()
    .references(() => person.id, { onDelete: 'cascade' }),
  ...userColumns(),
});

const userId = () =>
  text()
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' });

export const session = sqliteTable('session', { ...sessionColumns(), userId: userId() }, t => [
  index('session_user').on(t.userId),
]);

export const passkey = sqliteTable('passkey', { ...passkeyColumns(), userId: userId() }, t => [
  index('passkey_user').on(t.userId),
  index('passkey_credential').on(t.credentialID),
]);

/**
 * A guest who wants their parties on more than one device. Not tied to a
 * `person`: an account holds the invites its owner opened, and no others.
 */
export const guestUser = sqliteTable('guest_user', { id: text().primaryKey(), ...userColumns() });

const guestUserId = () =>
  text()
    .notNull()
    .references(() => guestUser.id, { onDelete: 'cascade' });

export const guestSession = sqliteTable('guest_session', { ...sessionColumns(), userId: guestUserId() }, t => [
  index('guest_session_user').on(t.userId),
]);

export const guestPasskey = sqliteTable('guest_passkey', { ...passkeyColumns(), userId: guestUserId() }, t => [
  index('guest_passkey_user').on(t.userId),
  index('guest_passkey_credential').on(t.credentialID),
]);

/** better-auth wants these two, though nobody signs in with anything but a passkey. They stay empty. */
export const account = sqliteTable('account', { ...accountColumns(), userId: userId() });
export const guestAccount = sqliteTable('guest_account', { ...accountColumns(), userId: guestUserId() });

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

/** The invites saved to a guest's account. */
export const accountInvite = sqliteTable('account_invite', { userId: guestUserId(), inviteId: inviteId() }, t => [
  primaryKey({ columns: [t.userId, t.inviteId] }),
  index('account_invite_invite').on(t.inviteId),
]);

/** A guest's browser that gets notifications. */
export const guestDevice = sqliteTable(
  'guest_device',
  {
    /** The browser's push service URL. */
    endpoint: text().primaryKey(),
    p256dh: text().notNull(),
    auth: text().notNull(),
    /** While it's signed in, it hears about every invite in the account. Signing out forgets the device. */
    sessionId: text().references(() => guestSession.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  t => [index('guest_device_session').on(t.sessionId)],
);

/** The invites opened in a browser that gets notifications. It never hears about the guest's others. */
export const deviceInvite = sqliteTable(
  'device_invite',
  {
    endpoint: text()
      .notNull()
      .references(() => guestDevice.endpoint, { onDelete: 'cascade' }),
    inviteId: inviteId(),
  },
  t => [primaryKey({ columns: [t.endpoint, t.inviteId] }), index('device_invite_invite').on(t.inviteId)],
);
