import { Anchor, Badge, Button, Chip, Group, Stack, Text, Textarea, TextInput, Title } from '@mantine/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { data, Link, useFetcher } from 'react-router';
import styles from '~/host/host.module.css';
import { ActionButton, Outcome, type Result } from '~/host/ui';
import { parsePeople, showPhone } from '~/people';
import { addPeople, listPeople, requirePerson } from '~/people.server';
import { NEXT_PARTY } from '~/vocabulary';
import { addTag, removeTag } from '~/tags.server';
import type { Route } from './+types/people';

export async function loader() {
  return { people: await listPeople() };
}

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const intent = form.get('intent');
  if (intent === 'next' || intent === 'not-next') {
    const { id } = await requirePerson(String(form.get('person')));
    await (intent === 'next' ? addTag : removeTag)(id, NEXT_PARTY);
    return { error: null };
  }
  const { people, problems } = parsePeople(String(form.get('list') ?? ''));
  if (problems.length > 0)
    return data(
      { error: `This line needs a name, and only a phone number or email after it: ${problems[0]}` },
      { status: 400 },
    );
  if (people.length === 0) return data({ error: 'Write at least one name.' }, { status: 400 });
  await addPeople(people);
  return { error: null, done: people.length === 1 ? 'Added.' : `Added ${people.length} people.` };
}

export default function People({ loaderData: { people } }: Route.ComponentProps) {
  const [search, setSearch] = useState('');
  const [tag, setTag] = useState('');
  const tags = useMemo(() => [...new Set([NEXT_PARTY, ...people.flatMap(one => one.tags)])], [people]);
  const words = search.trim().toLowerCase();
  const shown = people.filter(
    one =>
      (!tag || one.tags.includes(tag)) &&
      [one.name, one.phone, one.email].some(field => field.toLowerCase().includes(words)),
  );
  return (
    <Stack>
      <Title order={1}>People</Title>
      <Text>Everyone you’ve invited or might. Only hosts here can see this list.</Text>
      <div className={styles.mainAndSide}>
        <div className={styles.side}>
          <AddPeople />
        </div>
        <Stack className={styles.main}>
          <TextInput
            aria-label="Search people"
            placeholder="Search"
            value={search}
            onChange={event => setSearch(event.currentTarget.value)}
          />
          <Chip.Group value={tag} onChange={value => setTag(value as string)}>
            <Group gap={6} role="radiogroup" aria-label="Filter by tag">
              <Chip value="">Everyone</Chip>
              {tags.map(one => (
                <Chip key={one} value={one}>
                  {one}
                </Chip>
              ))}
            </Group>
          </Chip.Group>
          <ul className={styles.rows}>
            {shown.map(one => {
              const next = one.tags.includes(NEXT_PARTY);
              return (
                <li key={one.id}>
                  <div className={styles.who}>
                    <Group gap="xs">
                      <Anchor component={Link} to={`/host/people/${one.id}`} fw={700}>
                        {one.name}
                      </Anchor>
                      {one.host && <Badge variant="light">Host</Badge>}
                    </Group>
                    <Text size="sm" c="dimmed">
                      {[showPhone(one.phone), one.email, ...one.tags].filter(Boolean).join(', ') || 'No phone or email'}
                    </Text>
                  </div>
                  <ActionButton
                    variant={next ? 'light' : 'default'}
                    fields={{ intent: next ? 'not-next' : 'next', person: one.id }}
                  >
                    {next ? 'Take off next party' : 'Add to next party'}
                  </ActionButton>
                </li>
              );
            })}
          </ul>
          {shown.length === 0 && <Text>{people.length === 0 ? 'Nobody yet.' : 'Nobody matches.'}</Text>}
        </Stack>
      </div>
    </Stack>
  );
}

function AddPeople() {
  const fetcher = useFetcher<Result>();
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (fetcher.state === 'idle' && fetcher.data?.error === null) form.current?.reset();
  }, [fetcher.state, fetcher.data]);
  return (
    <fetcher.Form method="post" ref={form}>
      <Stack gap="xs">
        <Textarea
          label="Add people"
          description="One per line: a name, then a phone number or email if you have one."
          placeholder="Fern Rossi, 415-555-0123"
          name="list"
          autosize
          minRows={2}
          required
        />
        <Outcome result={fetcher.data} />
        <Button type="submit" loading={fetcher.state !== 'idle'} style={{ alignSelf: 'flex-start' }}>
          Add
        </Button>
      </Stack>
    </fetcher.Form>
  );
}
