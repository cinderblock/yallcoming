/** Words both the database and the pages use. Apart from the tables, so that browsers don't download those. */

export const statuses = ['going', 'maybe', 'no'] as const;
export type Status = (typeof statuses)[number];

/** How a guest appears to other guests. Hosts always see the real name. */
export const nameDisplays = ['full', 'first', 'hidden'] as const;
export type NameDisplay = (typeof nameDisplays)[number];

export const audiences = ['everyone', 'coming', 'unanswered'] as const;
export type Audience = (typeof audiences)[number];

export const reactionEmoji = ['🎉', '❤️', '😂', '🔥', '🥳', '😭'] as const;

/** Marks someone to invite to the next party. An ordinary tag with its own buttons. */
export const NEXT_PARTY = 'next party';
