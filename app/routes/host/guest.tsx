import { Anchor, Button, Chip, Group, SegmentedControl, Stack, Text, Textarea, TextInput, Title } from '@mantine/core';
import { data, Form, Link, redirect, useNavigation } from 'react-router';
import { hostContext } from '~/hosts-only.server';
import styles from '~/host/host.module.css';
import { inviteText, ReachOut } from '~/host/reach-out';
import { ConfirmButton, Outcome } from '~/host/ui';
import { contactHistory, removeGuest, requireGuest, requireParty } from '~/hosting.server';
import { type Choice, rsvpData, saveAnswer } from '~/invites.server';
import { inviteLink } from '~/links';
import { dayLabel, stampLabel, timeLabel } from '~/when';
import type { Route } from './+types/guest';

export async function loader({ request, params, context }: Route.LoaderArgs) {
  const party = await requireParty(params.id, context.get(hostContext).id);
  const { invite, person } = await requireGuest(party.id, params.invite);
  const history = await contactHistory(invite.id);
  const last = history[0]?.at;
  return {
    party: {
      id: party.id,
      title: party.title,
      when: `${dayLabel(party.startsAt, party.timeZone)} at ${timeLabel(party.startsAt, party.timeZone)}`,
    },
    guest: {
      inviteId: invite.id,
      personId: person.id,
      name: person.name,
      phone: person.phone,
      email: person.email,
      lastContact: last ? stampLabel(last, party.timeZone) : null,
    },
    link: inviteLink(new URL(request.url).origin, party.id, invite.token),
    rsvp: rsvpData(invite, party),
    history: history.map(({ id, via, by, at }) => ({ id, via, by, at: stampLabel(at, party.timeZone) })),
  };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const me = context.get(hostContext);
  const party = await requireParty(params.id, me.id);
  const { invite } = await requireGuest(party.id, params.invite);
  const form = await request.formData();
  if (form.get('intent') === 'remove') {
    await removeGuest(party.id, invite.id);
    throw redirect(`/host/parties/${party.id}`);
  }
  const error = await saveAnswer({ invite, party }, form, me.id);
  return error ? data({ error }, { status: 400 }) : { error: null, done: 'Saved. They can still change it.' };
}

const viaText = { phone: 'Text', email: 'Email', push: 'Notification' };

export default function GuestPage({ loaderData, actionData }: Route.ComponentProps) {
  const { party, guest, link, rsvp, history } = loaderData;
  const saving = useNavigation().state !== 'idle';
  return (
    <Stack gap="lg">
      <Anchor component={Link} to={`/host/parties/${party.id}`}>
        Back to {party.title}
      </Anchor>
      <div>
        <Title order={1}>{guest.name}</Title>
        <Anchor component={Link} to={`/host/people/${guest.personId}`}>
          Contact details
        </Anchor>
      </div>
      <div className={styles.mainAndSide}>
        <div className={styles.side}>
          <ReachOut
            guest={guest}
            partyId={party.id}
            subject={party.title}
            text={inviteText(party, guest, link)}
            link={link}
          />
        </div>

        <section className={styles.main}>
          <Title order={2} size="h3">
            Answer for them
          </Title>
          <Text size="sm" mb="md">
            For when they told you in person or on the phone. Their page says you filled it in.
          </Text>
          <Form method="post" replace>
            <input type="hidden" name="details" value="yes" />
            <input type="hidden" name="nameDisplay" value={rsvp.nameDisplay} />
            <Stack>
              <SegmentedControl
                name="status"
                aria-label="Their answer"
                defaultValue={rsvp.status ?? ''}
                data={[
                  { value: 'going', label: 'Going' },
                  { value: 'maybe', label: 'Maybe' },
                  { value: 'no', label: 'Can’t go' },
                ]}
              />
              {Array.from({ length: rsvp.maxPlusOnes }, (_, i) => (
                <TextInput
                  key={i}
                  label={`Bringing (${i + 1} of ${rsvp.maxPlusOnes})`}
                  name="plusOne"
                  placeholder="Their name"
                  maxLength={60}
                  defaultValue={rsvp.plusOnes[i] ?? ''}
                />
              ))}
              <Times
                label="Gets there"
                name="arrivesAt"
                current={rsvp.arrivesAt}
                choices={[{ value: '', label: 'At the start' }, ...rsvp.arrivals]}
              />
              <Times
                label="Leaves"
                name="leavesAt"
                current={rsvp.leavesAt}
                choices={[...rsvp.departures, { value: '', label: 'At the end' }]}
              />
              <Textarea
                label="Note"
                description="Only hosts and this guest can see it."
                name="note"
                maxLength={500}
                autosize
                defaultValue={rsvp.note}
              />
              <Outcome result={saving ? undefined : actionData} />
              <Button type="submit" loading={saving}>
                Save their answer
              </Button>
            </Stack>
          </Form>
        </section>

        <Stack className={styles.side}>
          {history.length > 0 && (
            <section>
              <Title order={2} size="h3">
                Contacted
              </Title>
              {history.map(one => (
                <Text key={one.id}>
                  {one.at}: {viaText[one.via]} from {one.by ?? 'the automatic reminder'}
                </Text>
              ))}
            </section>
          )}

          <Group>
            <ConfirmButton
              label="Take off the guest list"
              question="Their link will stop working."
              confirm="Take them off"
              fields={{ intent: 'remove' }}
            />
          </Group>
        </Stack>
      </div>
    </Stack>
  );
}

function Times({
  label,
  name,
  current,
  choices,
}: {
  label: string;
  name: string;
  current: string | null;
  choices: Choice[];
}) {
  if (choices.length < 2) return null;
  return (
    <div>
      <Text size="sm" fw={500} mb={6} id={name}>
        {label}
      </Text>
      <Chip.Group defaultValue={current ?? ''}>
        <Group gap={6} role="radiogroup" aria-labelledby={name}>
          {choices.map(choice => (
            <Chip key={choice.value} name={name} value={choice.value}>
              {choice.label}
            </Chip>
          ))}
        </Group>
      </Chip.Group>
    </div>
  );
}
