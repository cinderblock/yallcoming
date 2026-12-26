import { Alert, Anchor, Button, Group, SegmentedControl, Stack, Switch, Text, Title } from '@mantine/core';
import { useState } from 'react';
import { data, Link, useSearchParams } from 'react-router';
import { hostContext } from '~/hosts-only.server';
import { oneOf } from '~/form';
import styles from '~/host/host.module.css';
import { inviteText, ReachOut } from '~/host/reach-out';
import { ActionButton } from '~/host/ui';
import { addCoHost, guestList, hostsFor, recordContact, removeCoHost, requireParty, tagGoing } from '~/hosting.server';
import { inviteLink } from '~/links';
import { NEXT_PARTY } from '~/vocabulary';
import { dayLabel, endOf, hoursLabel, stampLabel, timeLabel } from '~/when';
import type { Route } from './+types/party';

export async function loader({ request, params, context }: Route.LoaderArgs) {
  const me = context.get(hostContext);
  const party = await requireParty(params.id, me.id);
  const [guests, { hosts, others }] = await Promise.all([guestList(party.id), hostsFor(party.id)]);
  const day = dayLabel(party.startsAt, party.timeZone);
  const hours = hoursLabel(party);
  const time = (iso: string) => timeLabel(iso, party.timeZone);
  return {
    party: { id: party.id, title: party.title, day, hours, location: party.location },
    when: `${day} at ${time(party.startsAt)}`,
    cancelled: party.cancelledAt !== null,
    over: endOf(party) < new Date(),
    origin: new URL(request.url).origin,
    hosts: hosts.map(host => ({ ...host, me: host.id === me.id })),
    others,
    guests: guests.map(guest => ({
      inviteId: guest.id,
      name: guest.name,
      phone: guest.phone,
      email: guest.email,
      token: guest.token,
      status: guest.status,
      mine: guest.invitedBy === me.id,
      inviterName: guest.inviterName,
      extra: guest.plusOnes.length,
      facts: [
        guest.plusOnes.length > 0 && `Bringing ${guest.plusOnes.join(', ')}`,
        guest.arrivesAt && `Arrives ${time(guest.arrivesAt)}`,
        guest.leavesAt && `Leaves ${time(guest.leavesAt)}`,
        guest.note && `“${guest.note}”`,
      ].filter((fact): fact is string => typeof fact === 'string' && fact !== ''),
      lastContact: guest.lastContact && stampLabel(guest.lastContact, party.timeZone),
    })),
  };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const me = context.get(hostContext);
  const party = await requireParty(params.id, me.id);
  const form = await request.formData();
  const field = (name: string) => String(form.get(name) ?? '');
  switch (form.get('intent')) {
    case 'contacted':
      await recordContact(party.id, field('invite'), oneOf(['phone', 'email'], form.get('via')) ?? 'phone', me.id);
      return { error: null };
    case 'add-host':
      await addCoHost(party.id, field('person'));
      return { error: null };
    case 'remove-host':
      await removeCoHost(party.id, field('person'));
      return { error: null };
    case 'tag-going':
      await tagGoing(party.id, NEXT_PARTY);
      return { error: null, done: 'Everyone who said they were going is on the list for the next party.' };
  }
  return data({ error: 'Unknown action' }, { status: 400 });
}

type Data = Route.ComponentProps['loaderData'];
type Row = Data['guests'][number];
const views = {
  waiting: { label: 'No answer', has: (guest: Row) => guest.status === null },
  going: { label: 'Going', has: (guest: Row) => guest.status === 'going' },
  maybe: { label: 'Maybe', has: (guest: Row) => guest.status === 'maybe' },
  no: { label: 'Can’t go', has: (guest: Row) => guest.status === 'no' },
};
type View = keyof typeof views;

export default function PartyDashboard({ loaderData, actionData }: Route.ComponentProps) {
  const { party, guests, hosts, others, origin, over, cancelled } = loaderData;
  const [params] = useSearchParams();
  const count = (view: View) => guests.filter(views[view].has).length;
  const [view, setView] = useState<View>(count('waiting') > 0 ? 'waiting' : 'going');
  const [mineOnly, setMineOnly] = useState(false);
  const shown = guests.filter(guest => views[view].has(guest) && (!mineOnly || guest.mine));
  const heads = guests.filter(views.going.has).reduce((sum, guest) => sum + 1 + guest.extra, 0);
  const at = `/host/parties/${party.id}`;

  return (
    <Stack gap="lg">
      <header>
        <Title order={1}>{party.title}</Title>
        <Text>
          {party.day}, {party.hours}
        </Text>
        {party.location && <Text>{party.location}</Text>}
      </header>
      {cancelled && <Alert color="red">This party is cancelled.</Alert>}
      {params.has('moved') && guests.length > 0 && (
        <Alert title="The time or place changed">
          <Button component={Link} to={`${at}/messages?draft=moved`}>
            Tell the guests
          </Button>
        </Alert>
      )}
      <Group gap="xs">
        <Button component={Link} to={`${at}/invite`}>
          Invite people
        </Button>
        <Button component={Link} variant="default" to={`${at}/messages`}>
          Messages
        </Button>
        <Button component={Link} variant="default" to={`${at}/page`}>
          Party page
        </Button>
        <Button component={Link} variant="default" to={`${at}/edit`}>
          Edit
        </Button>
      </Group>

      {over && (
        <Alert title="That’s a wrap">
          <ActionButton fields={{ intent: 'tag-going' }}>
            Put everyone who said they were going on the next party’s list
          </ActionButton>
          {actionData?.error === null && 'done' in actionData && <Text mt="xs">{actionData.done}</Text>}
        </Alert>
      )}

      <section>
        <dl className={styles.tallies}>
          <div>
            <dt>coming, with who they’re bringing</dt>
            <dd>{heads}</dd>
          </div>
          <div>
            <dt>maybe</dt>
            <dd>{count('maybe')}</dd>
          </div>
          <div>
            <dt>to hear from</dt>
            <dd>{count('waiting')}</dd>
          </div>
        </dl>
      </section>

      <div className={styles.mainAndSide}>
        {guests.length === 0 ? (
          <Text>Nobody’s invited yet.</Text>
        ) : (
          <section>
            <SegmentedControl
              fullWidth
              aria-label="Which guests to show"
              value={view}
              onChange={value => setView(value as View)}
              data={(Object.keys(views) as View[]).map(value => ({
                value,
                label: (
                  <span className={styles.tab}>
                    {views[value].label} <b>{count(value)}</b>
                  </span>
                ),
              }))}
            />
            {hosts.length > 1 && (
              <Switch
                mt="md"
                label="Only guests I invited"
                checked={mineOnly}
                onChange={event => setMineOnly(event.currentTarget.checked)}
              />
            )}
            <ul className={styles.rows} style={{ marginTop: '1rem' }}>
              {shown.map(guest => (
                <GuestRow
                  key={guest.inviteId}
                  guest={guest}
                  party={{ ...party, when: loaderData.when }}
                  origin={origin}
                />
              ))}
            </ul>
            {shown.length === 0 && <Text>Nobody here.</Text>}
          </section>
        )}

        <section>
          <Title order={2} size="h3">
            Hosts
          </Title>
          <ul className={styles.rows}>
            {hosts.map(host => (
              <li key={host.id}>
                <span>
                  {host.name}
                  {host.me && ' (you)'}
                </span>
                {hosts.length > 1 && !host.me && (
                  <ActionButton variant="subtle" color="red" fields={{ intent: 'remove-host', person: host.id }}>
                    Remove
                  </ActionButton>
                )}
              </li>
            ))}
            {others.map(host => (
              <li key={host.id}>
                <Text c="dimmed">{host.name}</Text>
                <ActionButton variant="default" fields={{ intent: 'add-host', person: host.id }}>
                  Make co-host
                </ActionButton>
              </li>
            ))}
          </ul>
          {others.length === 0 && (
            <Text size="sm">
              To add a co-host, first give them host access: open them in{' '}
              <Anchor component={Link} to="/host/people" inherit>
                People
              </Anchor>
              .
            </Text>
          )}
        </section>
      </div>
    </Stack>
  );
}

function GuestRow({
  guest,
  party,
  origin,
}: {
  guest: Row;
  party: { id: string; title: string; when: string };
  origin: string;
}) {
  const link = inviteLink(origin, party.id, guest.token);
  return (
    <li>
      <div className={styles.who}>
        <Anchor component={Link} to={`/host/parties/${party.id}/guests/${guest.inviteId}`} fw={700}>
          {guest.name}
        </Anchor>
        {guest.facts.map(fact => (
          <Text key={fact} size="sm">
            {fact}
          </Text>
        ))}
        <Text size="sm" c="dimmed">
          {guest.lastContact ? `Last contacted ${guest.lastContact}` : 'Not contacted yet'}
          {!guest.mine && `. Invited by ${guest.inviterName}`}
        </Text>
      </div>
      <ReachOut
        guest={guest}
        partyId={party.id}
        subject={party.title}
        text={inviteText(party, guest, link)}
        link={link}
      />
    </li>
  );
}
