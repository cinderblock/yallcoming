import { Alert, Anchor, Group, Stack, Title } from '@mantine/core';
import { data, Link, redirect } from 'react-router';
import { hostContext } from '~/hosts-only.server';
import { PartyForm } from '~/host/party-form';
import { readParty } from '~/host/party-form.server';
import { ActionButton, ConfirmButton } from '~/host/ui';
import { deleteParty, requireParty, updateParty } from '~/hosting.server';
import type { Route } from './+types/edit';

export async function loader({ params, context }: Route.LoaderArgs) {
  return { party: await requireParty(params.id, context.get(hostContext).id) };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const party = await requireParty(params.id, context.get(hostContext).id);
  const form = await request.formData();
  switch (form.get('intent')) {
    case 'cancel':
      await updateParty(party.id, { cancelledAt: new Date().toISOString() });
      throw redirect(`/host/parties/${party.id}/messages?draft=cancelled`);
    case 'uncancel':
      await updateParty(party.id, { cancelledAt: null });
      throw redirect(`/host/parties/${party.id}`);
    case 'delete':
      await deleteParty(party.id);
      throw redirect('/host');
  }
  const read = readParty(form);
  if ('error' in read) return data(read, { status: 400 });
  await updateParty(party.id, read.values);
  const { startsAt, location } = read.values;
  const moved = Date.parse(startsAt) !== Date.parse(party.startsAt) || location !== party.location;
  throw redirect(`/host/parties/${party.id}${moved ? '?moved=1' : ''}`);
}

export default function EditParty({ loaderData: { party }, actionData }: Route.ComponentProps) {
  return (
    <Stack>
      <Anchor component={Link} to={`/host/parties/${party.id}`}>
        Back to {party.title}
      </Anchor>
      <Title order={1}>Edit party</Title>
      {party.cancelledAt && (
        <Alert color="red" title="This party is cancelled">
          <ActionButton fields={{ intent: 'uncancel' }}>It’s back on</ActionButton>
        </Alert>
      )}
      <PartyForm party={party} timeZone={party.timeZone} result={actionData} />
      <Group mt="xl">
        {!party.cancelledAt && (
          <ConfirmButton
            label="Cancel the party"
            question="Guests’ pages will say it’s cancelled."
            confirm="Cancel it"
            fields={{ intent: 'cancel' }}
          />
        )}
        <ConfirmButton
          label="Delete the party"
          question="Its answers and comments go too, and guests’ links stop working."
          confirm="Delete it"
          fields={{ intent: 'delete' }}
        />
      </Group>
    </Stack>
  );
}
