import { useState } from 'react';
import { Form, useNavigation } from 'react-router';
import type { Choice, RsvpData } from '~/invites.server';
import { guestName } from '~/guest-name';
import type { NameDisplay, Status } from '~/vocabulary';
import { AsGuest } from './acting-as';
import { Problem } from './party-page';
import styles from './poster.module.css';

const answers: { value: Status; label: string; stamp: string }[] = [
  { value: 'going', label: 'Going', stamp: 'Going' },
  { value: 'maybe', label: 'Maybe', stamp: 'Maybe' },
  { value: 'no', label: 'Can’t go', stamp: 'Can’t go' },
];

export interface RsvpProps {
  rsvp: RsvpData;
  name: string;
  partyTitle: string;
  day: string;
  hours: string;
  /** The host who entered this answer, when it wasn't the guest. */
  answererName: string | null;
  result: { error: string | null; intent: string } | undefined;
}

export function Rsvp({ rsvp, name, partyTitle, day, hours, answererName, result }: RsvpProps) {
  const navigation = useNavigation();
  const sending = navigation.formData?.get('intent') === 'answer' ? navigation.formData.get('status') : null;
  const shown = (sending as Status | null) ?? rsvp.status;
  return (
    <section aria-labelledby="rsvp">
      <h2 className={styles.heading} id="rsvp">
        Y’all coming?
      </h2>
      <Form method="post" replace preventScrollReset>
        <AsGuest />
        <input type="hidden" name="intent" value="answer" />
        <div className={styles.answers} data-status={shown ?? ''}>
          {answers.map(({ value, label }) => (
            <button key={value} className={styles.answer} name="status" value={value} aria-pressed={shown === value}>
              {label}
            </button>
          ))}
        </div>
        {!rsvp.status && (
          <details className={styles.shown}>
            <summary>Who sees my name?</summary>
            <NameChoice name={name} current={rsvp.nameDisplay} />
          </details>
        )}
      </Form>
      {!rsvp.status && <Problem result={result} />}
      {rsvp.status && (
        <div className={styles.ticket}>
          <div className={styles.stub}>
            <div>
              <p className={styles.holder}>
                {name}
                {rsvp.plusOnes.length > 0 && ` +${rsvp.plusOnes.length}`}
              </p>
              <p className={styles.party}>
                {partyTitle}
                <br />
                {day}, {hours}
              </p>
            </div>
            <p key={rsvp.status} className={`${styles.stamp} ${result?.error === null ? styles.fresh : ''}`}>
              {answers.find(answer => answer.value === rsvp.status)!.stamp}
            </p>
          </div>
          <Details
            key={String(rsvp.status === 'no')}
            rsvp={rsvp}
            name={name}
            answererName={answererName}
            result={result}
          />
        </div>
      )}
    </section>
  );
}

function Details({ rsvp, name, answererName, result }: Pick<RsvpProps, 'rsvp' | 'name' | 'answererName' | 'result'>) {
  const navigation = useNavigation();
  const saving = navigation.formData?.get('intent') === 'details';
  const [edited, setEdited] = useState(false);
  const saved = !edited && !saving && result?.error === null && result.intent === 'details';
  const coming = rsvp.status !== 'no';
  return (
    <Form
      method="post"
      replace
      preventScrollReset
      className={styles.details}
      onChange={() => setEdited(true)}
      onSubmit={() => setEdited(false)}
    >
      <AsGuest />
      <input type="hidden" name="intent" value="details" />
      <input type="hidden" name="details" value="yes" />
      {answererName && <p>{answererName} answered for you. Change anything that’s wrong.</p>}
      {coming && (
        <>
          {rsvp.maxPlusOnes > 0 && (
            <fieldset className={styles.field}>
              <legend className={styles.label}>
                Bringing anyone?{' '}
                <span className={styles.hint}>
                  {rsvp.maxPlusOnes === 1 ? 'You can bring one person.' : `Up to ${rsvp.maxPlusOnes} people.`}
                </span>
              </legend>
              {Array.from({ length: rsvp.maxPlusOnes }, (_, i) => (
                <input
                  key={i}
                  className={styles.input}
                  name="plusOne"
                  defaultValue={rsvp.plusOnes[i] ?? ''}
                  maxLength={60}
                  autoComplete="off"
                  aria-label={`Name of guest ${i + 1}`}
                  placeholder="Their name"
                />
              ))}
            </fieldset>
          )}
          {rsvp.arrivals.length > 0 && (
            <details className={styles.more} open={Boolean(rsvp.arrivesAt || rsvp.leavesAt)}>
              <summary>Coming late or leaving early?</summary>
              <Chips
                label="I’ll get there"
                name="arrivesAt"
                current={rsvp.arrivesAt ?? ''}
                choices={[{ value: '', label: 'At the start' }, ...rsvp.arrivals]}
              />
              <Chips
                label="I’ll leave"
                name="leavesAt"
                current={rsvp.leavesAt ?? ''}
                choices={[...rsvp.departures, { value: '', label: 'At the end' }]}
              />
            </details>
          )}
          <NameChoice name={name} current={rsvp.nameDisplay} />
        </>
      )}
      <label className={styles.field}>
        <span className={styles.label}>
          Note to the hosts <span className={styles.hint}>Other guests can’t see it.</span>
        </span>
        <textarea
          className={styles.input}
          name="note"
          rows={2}
          maxLength={500}
          defaultValue={rsvp.note}
          placeholder={coming ? 'Allergies, or anything they should know' : ''}
        />
      </label>
      <Problem result={result} />
      <div className={styles.row}>
        <button className={styles.button} disabled={saving}>
          {saving ? 'Saving…' : 'Save'}
        </button>
        <span role="status">{saved && 'Saved. Your hosts can see it.'}</span>
      </div>
    </Form>
  );
}

function NameChoice({ name, current }: { name: string; current: NameDisplay }) {
  const choices = (['full', 'first', 'hidden'] as const)
    .map(value => ({ value: value as string, label: guestName(name, value) }))
    // Someone known by one name has nothing to shorten.
    .filter((choice, i, all) => all.findIndex(other => other.label === choice.label) === i);
  return (
    <Chips
      label="On the guest list, show me as"
      hint="Hosts always see your name."
      name="nameDisplay"
      current={choices.some(choice => choice.value === current) ? current : 'full'}
      choices={choices}
    />
  );
}

function Chips(props: { label: string; hint?: string; name: string; choices: Choice[]; current: string }) {
  const { label, hint, name, choices, current } = props;
  return (
    <fieldset className={styles.field}>
      <legend className={styles.label}>
        {label} {hint && <span className={styles.hint}>{hint}</span>}
      </legend>
      <div className={styles.chips}>
        {choices.map(choice => (
          <label key={choice.value} className={styles.chip}>
            <input type="radio" name={name} value={choice.value} defaultChecked={choice.value === current} />
            {choice.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
