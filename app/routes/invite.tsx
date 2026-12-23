import { Alert, Button, List, SegmentedControl, Stack, Text, Title } from '@mantine/core';
import { data, Form, useNavigation } from 'react-router';
import { answerInvite, otherGuests, requireInvite } from '~/invites.server';
import { guestName } from '~/guest-name';
import { Notifications } from '~/notifications';
import { vapidPublicKey } from '~/push.server';
import { nameDisplays, statuses } from '~/schema';
import type { Route } from './+types/invite';

const oneOf = <T extends string>(options: readonly T[], value: unknown) => options.find(option => option === value);

export async function loader({ params }: Route.LoaderArgs) {
  const { invite, party, guest, inviterName } = await requireInvite(params.token);
  return {
    token: params.token,
    guestName: guest.name,
    inviterName,
    answered: invite.answeredAt !== null,
    status: invite.status,
    nameDisplay: invite.nameDisplay,
    title: party.title,
    description: party.description,
    location: party.location,
    when: new Intl.DateTimeFormat('en-US', {
      timeZone: party.timeZone,
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    }).format(new Date(party.startsAt)),
    guests: await otherGuests(party.id, invite.id),
    pushKey: vapidPublicKey(),
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  const form = await request.formData();
  const status = oneOf(statuses, form.get('status'));
  const nameDisplay = oneOf(nameDisplays, form.get('nameDisplay'));
  if (!status || !nameDisplay) return data({ error: 'Pick Going, Maybe, or Can’t go first.' }, { status: 400 });
  await answerInvite(params.token, { status, nameDisplay });
  return { error: null };
}

export function meta({ loaderData }: Route.MetaArgs) {
  if (!loaderData) return [{ title: 'Y’all Coming' }];
  return [
    { title: loaderData.title },
    { property: 'og:title', content: loaderData.title },
    { property: 'og:description', content: `${loaderData.when}. ${loaderData.inviterName} invited you.` },
    { tagName: 'link', rel: 'manifest', href: `/i/${loaderData.token}/manifest.webmanifest` },
  ];
}

function Guests({ heading, names }: { heading: string; names: string[] }) {
  if (names.length === 0) return null;
  return (
    <section>
      <Title order={2} size="h4">
        {heading} ({names.length})
      </Title>
      <List listStyleType="none" mt="xs">
        {names.map((name, i) => (
          <List.Item key={i}>{name}</List.Item>
        ))}
      </List>
    </section>
  );
}

export default function Invite({ loaderData, actionData }: Route.ComponentProps) {
  const { status } = loaderData;
  const you = `${guestName(loaderData.guestName, loaderData.nameDisplay)} (you)`;
  const saving = useNavigation().state !== 'idle';
  return (
    <Stack gap="lg">
      <header>
        <Text c="dimmed">
          Hi {loaderData.guestName}! {loaderData.inviterName} invited you to
        </Text>
        <Title order={1}>{loaderData.title}</Title>
        <Text mt="xs" fw={600}>
          {loaderData.when}
        </Text>
        {loaderData.location && <Text>{loaderData.location}</Text>}
        {loaderData.description && <Text mt="sm">{loaderData.description}</Text>}
      </header>

      <Form method="post" replace preventScrollReset>
        <Stack gap="sm">
          <Text size="sm" id="status">
            Are you coming?
          </Text>
          <SegmentedControl
            name="status"
            aria-labelledby="status"
            fullWidth
            size="md"
            defaultValue={loaderData.status ?? ''}
            data={[
              { value: 'going', label: 'Going' },
              { value: 'maybe', label: 'Maybe' },
              { value: 'no', label: 'Can’t go' },
            ]}
          />
          <Text size="sm" id="name-display">
            On the guest list, show me as (hosts always see your name)
          </Text>
          <SegmentedControl
            name="nameDisplay"
            aria-labelledby="name-display"
            fullWidth
            defaultValue={loaderData.nameDisplay}
            data={[
              { value: 'full', label: 'Full name' },
              { value: 'first', label: 'First name' },
              { value: 'hidden', label: '“A guest”' },
            ]}
          />
          <Button type="submit" loading={saving}>
            {loaderData.answered ? 'Update answer' : 'Send answer'}
          </Button>
          <div role="status">
            {actionData?.error && <Alert color="red">{actionData.error}</Alert>}
            {actionData?.error === null && !saving && (
              <Alert color="green">Saved. {loaderData.inviterName} can see it.</Alert>
            )}
          </div>
        </Stack>
      </Form>

      <Notifications token={loaderData.token} pushKey={loaderData.pushKey} />
      <Guests heading="Going" names={[...(status === 'going' ? [you] : []), ...loaderData.guests.going]} />
      <Guests heading="Maybe" names={[...(status === 'maybe' ? [you] : []), ...loaderData.guests.maybe]} />
    </Stack>
  );
}
