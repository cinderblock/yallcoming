import { Stack, Title } from '@mantine/core';
import { data, redirect } from 'react-router';
import { hostContext } from '~/hosts-only.server';
import { PartyForm } from '~/host/party-form';
import { readParty } from '~/host/party-form.server';
import { createParty } from '~/hosting.server';
import type { Route } from './+types/new';

export function loader({ request }: Route.LoaderArgs) {
  // Cloudflare's guess from the visitor's address. Missing in local development.
  const { cf } = request as { cf?: { timezone?: string } };
  return { timeZone: cf?.timezone ?? 'America/Los_Angeles' };
}

export async function action({ request, context }: Route.ActionArgs) {
  const read = readParty(await request.formData());
  if ('error' in read) return data(read, { status: 400 });
  const id = await createParty(read.values, context.get(hostContext).id);
  throw redirect(`/host/parties/${id}/invite`);
}

export default function NewParty({ loaderData, actionData }: Route.ComponentProps) {
  return (
    <Stack>
      <Title order={1}>New party</Title>
      <PartyForm timeZone={loaderData.timeZone} result={actionData} />
    </Stack>
  );
}
