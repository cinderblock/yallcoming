import { Anchor, Button, Stack, TagsInput, Text, Textarea, TextInput, Title } from '@mantine/core';
import { data, Form, Link, redirect, useNavigation } from 'react-router';
import { createHostLink, HOST_LINK_DAYS } from '~/auth.server';
import { hostContext } from '~/hosts-only.server';
import { text } from '~/form';
import { HostAccess } from '~/host/host-access';
import styles from '~/host/host.module.css';
import { ConfirmButton, Outcome } from '~/host/ui';
import { cleanEmail, cleanPhone, showPhone } from '~/people';
import { deletePerson, requirePerson, revokeHost, updatePerson } from '~/people.server';
import { dayLabel } from '~/when';
import type { Route } from './+types/person';

export async function loader({ params, context }: Route.LoaderArgs) {
  const { invites, ...person } = await requirePerson(params.id);
  return {
    person,
    me: person.id === context.get(hostContext).id,
    invites: invites.map(one => ({ ...one, day: dayLabel(one.startsAt, one.timeZone) })),
  };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const person = await requirePerson(params.id);
  const me = person.id === context.get(hostContext).id;
  const form = await request.formData();
  switch (form.get('intent')) {
    case 'host-link': {
      const link = new URL(request.url).origin + (await createHostLink(person));
      return { error: null, link, days: HOST_LINK_DAYS };
    }
    case 'revoke':
      if (me) return data({ error: 'Another host has to do that.' }, { status: 400 });
      await revokeHost(person.id);
      return { error: null };
    case 'delete': {
      if (me) return data({ error: 'Another host has to do that.' }, { status: 400 });
      const error = await deletePerson(person.id);
      if (error) return data({ error }, { status: 400 });
      throw redirect('/host/people');
    }
  }
  const name = text(form, 'name', 80);
  const typed = { phone: text(form, 'phone', 40), email: text(form, 'email', 200) };
  const phone = cleanPhone(typed.phone);
  const email = cleanEmail(typed.email);
  if (!name) return data({ error: 'They need a name.' }, { status: 400 });
  if (typed.phone && !phone) return data({ error: 'That phone number doesn’t look right.' }, { status: 400 });
  if (typed.email && !email) return data({ error: 'That email address doesn’t look right.' }, { status: 400 });
  await updatePerson(
    person.id,
    { name, phone, email, notes: text(form, 'notes', 2000) },
    String(form.get('tags') ?? '').split(','),
  );
  return { error: null, done: 'Saved.' };
}

const statusText = { going: 'Went, or is going', maybe: 'Maybe', no: 'Couldn’t go' };

export default function PersonPage({ loaderData: { person, me, invites }, actionData }: Route.ComponentProps) {
  const saving = useNavigation().state !== 'idle';
  return (
    <Stack gap="lg">
      <Anchor component={Link} to="/host/people">
        Back to People
      </Anchor>
      <Title order={1}>{person.name}</Title>
      <div className={styles.split}>
        <Form method="post" key={person.id}>
          <Stack>
            <TextInput label="Name" name="name" required maxLength={80} defaultValue={person.name} />
            <TextInput label="Phone" name="phone" inputMode="tel" defaultValue={showPhone(person.phone)} />
            <TextInput label="Email" name="email" inputMode="email" defaultValue={person.email} />
            <TagsInput
              label="Tags"
              description="For finding a group again, like “neighbors”. Press Enter after each."
              name="tags"
              defaultValue={person.tags}
            />
            <Textarea label="Notes" name="notes" autosize minRows={2} maxLength={2000} defaultValue={person.notes} />
            <Outcome result={saving ? undefined : actionData} />
            <Button type="submit" loading={saving}>
              Save
            </Button>
          </Stack>
        </Form>

        <Stack gap="lg">
          {invites.length > 0 && (
            <section>
              <Title order={2} size="h3">
                Parties
              </Title>
              {invites.map(one => (
                <Text key={one.partyId}>
                  {one.title}, {one.day}: {one.status ? statusText[one.status] : 'No answer'}
                </Text>
              ))}
            </section>
          )}

          <HostAccess person={person} me={me} />

          {!me && (
            <ConfirmButton
              label={`Delete ${person.name}`}
              question="This also takes them off every guest list."
              confirm="Delete"
              fields={{ intent: 'delete' }}
            />
          )}
        </Stack>
      </div>
    </Stack>
  );
}
