import { type ReactNode, useEffect, useRef } from 'react';
import { useFetcher } from 'react-router';
import type { PartyPageData } from '~/invites.server';
import { AsGuest } from './acting-as';
import { Poster, PosterTitle } from './poster';
import styles from './poster.module.css';

type Result = { error: string | null } | undefined;

/**
 * A party's page. Guests get it with their RSVP and notification sections
 * passed in; hosts see the same page as a preview, without them.
 */
export function PartyPage({
  party,
  intro,
  calendar,
  rsvp,
  after,
  moderating = false,
}: {
  party: PartyPageData;
  intro: ReactNode;
  calendar?: ReactNode;
  rsvp?: ReactNode;
  after?: ReactNode;
  /** Hosts can take down anything, and say what's needed. */
  moderating?: boolean;
}) {
  return (
    <Poster
      theme={party.theme}
      lead={
        <>
          <p className={styles.from}>{intro}</p>
          <PosterTitle>{party.title}</PosterTitle>
          <p className={styles.when}>
            {party.day}
            <br />
            {party.hours}
          </p>
          {party.location && (
            <p className={styles.where}>
              <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(party.location)}`}>
                {party.location}
              </a>
            </p>
          )}
          {calendar}
        </>
      }
    >
      {party.cancelled && <p className={styles.notice}>This party is cancelled.</p>}
      {rsvp}
      {party.description && <p className={styles.description}>{party.description}</p>}

      {party.albumUrl && (
        <section>
          <h2 className={styles.heading}>Photos</h2>
          <a href={party.albumUrl}>Open the shared album</a>
        </section>
      )}

      {party.updates.length > 0 && (
        <section>
          <h2 className={styles.heading}>From your hosts</h2>
          <ul className={styles.posts}>
            {party.updates.map(update => (
              <li key={update.id}>
                <div className={styles.by}>
                  <b>{update.from}</b>
                  <span>{update.at}</span>
                </div>
                <p>{update.body}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <WhoIsComing party={party} />
      {party.items && <Bringing items={party.items} moderating={moderating} />}
      {party.comments && party.reactions && (
        <Talk comments={party.comments} reactions={party.reactions} moderating={moderating} />
      )}
      {after}
    </Poster>
  );
}

function WhoIsComing({ party: { going, maybe, hosts } }: { party: PartyPageData }) {
  return (
    <section>
      <h2 className={styles.heading}>
        Who’s coming
        {going.count > 0 && <span className={styles.count}>{going.count}</span>}
      </h2>
      {going.guests.length > 0 ? (
        <ul className={styles.names}>
          {going.guests.map((guest, i) => (
            <li key={i}>
              {guest.you ? <b>{guest.name} (you)</b> : guest.name}
              {guest.plus > 0 && ` +${guest.plus}`}
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.description}>Nobody’s going yet.</p>
      )}
      {maybe.guests.length > 0 && (
        <p className={styles.maybe}>
          <b>Maybe:</b> {maybe.guests.map(guest => (guest.you ? `${guest.name} (you)` : guest.name)).join(', ')}
        </p>
      )}
      <p className={styles.maybe}>
        <b>{hosts.length === 1 ? 'Host:' : 'Hosts:'}</b> {hosts.join(', ')}
      </p>
    </section>
  );
}

function Bringing({ items, moderating }: { items: NonNullable<PartyPageData['items']>; moderating: boolean }) {
  return (
    <section>
      <h2 className={styles.heading}>What to bring</h2>
      {items.length > 0 && (
        <ul className={styles.items}>
          {items.map(item => (
            <BringItem key={item.id} item={item} moderating={moderating} />
          ))}
        </ul>
      )}
      <Adder needing={moderating} />
    </section>
  );
}

type Item = NonNullable<PartyPageData['items']>[number];

function BringItem({ item, moderating }: { item: Item; moderating: boolean }) {
  const fetcher = useFetcher<Result>();
  const missing = item.needed - item.by.length;
  const button = moderating
    ? { intent: 'delete-item', text: 'Remove', label: `Remove ${item.label}`, quiet: true }
    : item.mine
      ? { intent: 'unclaim', text: 'Not bringing it', label: `Stop bringing ${item.label}`, quiet: true }
      : missing > 0 && { intent: 'claim', text: 'I’ll bring it', label: `Bring ${item.label}`, quiet: false };
  return (
    <li>
      <div>
        <p>
          <b>{item.label}</b>
        </p>
        <p>
          {[item.by.join(', '), missing > 0 && (item.needed > 1 ? `${missing} more needed` : 'Nobody yet')]
            .filter(Boolean)
            .join('. ')}
        </p>
      </div>
      {button && (
        <fetcher.Form method="post">
          <AsGuest />
          <input type="hidden" name="item" value={item.id} />
          <button
            className={button.quiet ? styles.quiet : styles.button}
            name="intent"
            value={button.intent}
            aria-label={button.label}
            disabled={fetcher.state !== 'idle'}
          >
            {button.text}
          </button>
        </fetcher.Form>
      )}
    </li>
  );
}

/** Empties a form once what was in it is saved. */
function useClearedForm(fetcher: { state: string; data: Result }) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (fetcher.state === 'idle' && fetcher.data?.error === null) form.current?.reset();
  }, [fetcher.state, fetcher.data]);
  return form;
}

function Adder({ needing }: { needing: boolean }) {
  const fetcher = useFetcher<Result>();
  const form = useClearedForm(fetcher);
  return (
    <fetcher.Form method="post" ref={form}>
      <AsGuest />
      <input type="hidden" name="intent" value={needing ? 'need' : 'bring'} />
      <div className={styles.adder}>
        <input
          className={styles.input}
          name="label"
          maxLength={80}
          required
          aria-label={needing ? 'Something you need' : 'What you’re bringing'}
          placeholder={needing ? 'We need… (ice x2)' : 'I’m bringing…'}
        />
        <button className={styles.button} disabled={fetcher.state !== 'idle'}>
          Add
        </button>
      </div>
      <Problem result={fetcher.data} />
    </fetcher.Form>
  );
}

function Talk({
  comments,
  reactions,
  moderating,
}: {
  moderating: boolean;
  comments: NonNullable<PartyPageData['comments']>;
  reactions: NonNullable<PartyPageData['reactions']>;
}) {
  const fetcher = useFetcher<Result>();
  const form = useClearedForm(fetcher);
  return (
    <section>
      <h2 className={styles.heading}>Say something</h2>
      <div className={styles.composer}>
        <div className={styles.reactions}>
          {reactions.map(reaction => (
            <Reaction key={reaction.emoji} {...reaction} />
          ))}
        </div>
        <fetcher.Form method="post" ref={form} className={styles.composer} style={{ width: '100%', margin: 0 }}>
          <AsGuest />
          <input type="hidden" name="intent" value="comment" />
          <textarea
            className={styles.input}
            name="body"
            maxLength={1000}
            required
            rows={2}
            aria-label="Comment"
            placeholder="Everyone invited can read this"
          />
          <button className={styles.button} disabled={fetcher.state !== 'idle'}>
            Post
          </button>
          <Problem result={fetcher.data} />
        </fetcher.Form>
      </div>
      <ul className={styles.posts}>
        {comments.map(comment => (
          <li key={comment.id}>
            <div className={styles.by}>
              <b>{comment.name}</b>
              <span>
                {comment.host && 'Host, '}
                {comment.at}
              </span>
              {(comment.mine || moderating) && <DeleteComment id={comment.id} />}
            </div>
            <p>{comment.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function DeleteComment({ id }: { id: string }) {
  const fetcher = useFetcher<Result>();
  return (
    <fetcher.Form method="post">
      <AsGuest />
      <input type="hidden" name="comment" value={id} />
      <button className={styles.quiet} name="intent" value="delete-comment" disabled={fetcher.state !== 'idle'}>
        Delete
      </button>
    </fetcher.Form>
  );
}

const emojiNames: Record<string, string> = {
  '🎉': 'Party popper',
  '❤️': 'Heart',
  '😂': 'Laughing',
  '🔥': 'Fire',
  '🥳': 'Party face',
  '😭': 'Crying',
};

function Reaction({ emoji, count, mine }: { emoji: string; count: number; mine: boolean }) {
  const fetcher = useFetcher<Result>();
  // Shown at once; the server's answer replaces it.
  const pending = fetcher.state !== 'idle';
  const pressed = pending ? !mine : mine;
  const total = count + (pending ? (mine ? -1 : 1) : 0);
  return (
    <fetcher.Form method="post">
      <AsGuest />
      <input type="hidden" name="emoji" value={emoji} />
      <button
        className={styles.reaction}
        name="intent"
        value="react"
        aria-pressed={pressed}
        aria-label={`${emojiNames[emoji]}, ${total}`}
        disabled={pending}
      >
        <span aria-hidden="true">{emoji}</span>
        {total > 0 && <span aria-hidden="true">{total}</span>}
      </button>
    </fetcher.Form>
  );
}

export function Problem({ result }: { result: Result }) {
  return <div role="alert">{result?.error && <p className={styles.error}>{result.error}</p>}</div>;
}
