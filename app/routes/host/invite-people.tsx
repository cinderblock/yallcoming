import { Anchor, Button, Checkbox, Chip, Group, Stack, Text, Textarea, TextInput, Title } from '@mantine/core';
import { useMemo, useState } from 'react';
import { data, Form, Link, redirect, useNavigation } from 'react-router';
import { hostContext } from '~/hosts-only.server';
import styles from '~/host/host.module.css';
import { Outcome } from '~/host/ui';
import { guestList, hostsFor, invitePeople, requireParty } from '~/hosting.server';
import { parsePeople } from '~/people';
import { addPeople, listPeople } from '~/people.server';
import { NEXT_PARTY } from '~/vocabulary';
import { removeTag } from '~/tags.server';
import type { Route } from './+types/invite-people';

export async function loader({ params, context }: Route.LoaderArgs) {
  const party = await requireParty(params.id, context.get(hostContext).id);
  const [people, guests, { hosts }] = await Promise.all([listPeople(), guestList(party.id), hostsFor(party.id)]);
  const here = new Set([...guests.map(guest => guest.personId), ...hosts.map(host => host.id)]);
  return {
    party: { id: party.id, title: party.title },
    people: people.filter(one => !here.has(one.id)).map(({ id, name, tags }) => ({ id, name, tags })),
  };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const me = context.get(hostContext);
  const party = await requireParty(params.id, me.id);
  const form = await request.formData();
  const list = String(form.get('list') ?? '');
  const { people, problems } = parsePeople(list);
  if (problems.length > 0)
    return data(
      { error: `This line needs a name, and only a phone number or email after it: ${problems[0]}` },
      { status: 400 },
    );

  const known = new Set((await listPeople()).map(one => one.id));
  const picked = form
    .getAll('person')
    .map(String)
    .filter(id => known.has(id));
  const added = await addPeople(people);
  const everyone = [...new Set([...picked, ...added])];
  if (everyone.length === 0) return data({ error: 'Pick someone, or add someone new.' }, { status: 400 });
  await invitePeople(party.id, everyone, me.id);
  // This is the next party they were waiting for.
  await Promise.all(everyone.map(id => removeTag(id, NEXT_PARTY)));
  throw redirect(`/host/parties/${party.id}`);
}

export default function InvitePeople({ loaderData: { party, people }, actionData }: Route.ComponentProps) {
  const saving = useNavigation().state !== 'idle';
  const tags = useMemo(() => [...new Set(people.flatMap(one => one.tags))].sort(), [people]);
  const [tag, setTag] = useState<string | null>(tags.includes(NEXT_PARTY) ? NEXT_PARTY : null);
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const shown = people.filter(
    one => (!tag || one.tags.includes(tag)) && one.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const allShown = shown.length > 0 && shown.every(one => picked.includes(one.id));
  const toggleShown = () => {
    const ids = shown.map(one => one.id);
    setPicked(allShown ? picked.filter(id => !ids.includes(id)) : [...new Set([...picked, ...ids])]);
  };

  return (
    <Stack>
      <Anchor component={Link} to={`/host/parties/${party.id}`}>
        Back to {party.title}
      </Anchor>
      <Title order={1}>Invite people</Title>
      <Text>Nothing is sent yet. Next you get everyone’s link, and a message ready to text or email.</Text>
      <Form method="post">
        <Stack>
          {/* Kept apart from the checkboxes, so a search doesn't drop people already picked. */}
          {picked.map(id => (
            <input key={id} type="hidden" name="person" value={id} />
          ))}
          <div className={styles.split}>
            <Textarea
              label="New people"
              description="One per line: a name, then a phone number or email if you have one."
              placeholder={'Fern Rossi, 415-555-0123\nHiro Pine, hiro@mail.example'}
              name="list"
              autosize
              minRows={3}
            />
            {people.length > 0 && (
              <section>
                <Title order={2} size="h3" mb="xs">
                  People you know
                </Title>
                <TextInput
                  aria-label="Search people"
                  placeholder="Search"
                  value={search}
                  onChange={event => setSearch(event.currentTarget.value)}
                />
                {tags.length > 0 && (
                  <Chip.Group value={tag ?? ''} onChange={value => setTag((value as string) || null)}>
                    <Group gap={6} mt="sm" role="radiogroup" aria-label="Filter by tag">
                      <Chip value="">Everyone</Chip>
                      {tags.map(one => (
                        <Chip key={one} value={one}>
                          {one}
                        </Chip>
                      ))}
                    </Group>
                  </Chip.Group>
                )}
                <Button variant="subtle" my="xs" px={0} onClick={toggleShown} disabled={shown.length === 0}>
                  {allShown ? 'Clear these' : `Pick all ${shown.length}`}
                </Button>
                <Stack gap="sm">
                  {shown.map(one => (
                    <Checkbox
                      key={one.id}
                      size="md"
                      label={one.name}
                      checked={picked.includes(one.id)}
                      onChange={event =>
                        setPicked(
                          event.currentTarget.checked ? [...picked, one.id] : picked.filter(other => other !== one.id),
                        )
                      }
                    />
                  ))}
                </Stack>
              </section>
            )}
          </div>
          <Outcome result={actionData} />
          <Button type="submit" size="md" loading={saving} className={styles.sticky}>
            {picked.length > 0 ? `Add to the guest list (${picked.length} picked)` : 'Add to the guest list'}
          </Button>
        </Stack>
      </Form>
    </Stack>
  );
}
