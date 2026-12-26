import { Alert, Anchor, Button, Code, Group, Stack, Text, TextInput, Title } from '@mantine/core';
import { and, asc, eq } from 'drizzle-orm';
import { data, Form, Link, redirect, useFetcher } from 'react-router';
import { createApiKey } from '~/api.server';
import { authFor } from '~/auth.server';
import { hostContext } from '~/hosts-only.server';
import { db } from '~/db.server';
import { text } from '~/form';
import { HostAccess } from '~/host/host-access';
import styles from '~/host/host.module.css';
import { ConfirmButton, CopyButton } from '~/host/ui';
import { useNotifications } from '~/notifications';
import { listHosts } from '~/people.server';
import { vapidPublicKey } from '~/push.server';
import { apiKey } from '~/schema';
import type { Route } from './+types/settings';

export async function loader({ request, context }: Route.LoaderArgs) {
  const me = context.get(hostContext);
  const [hosts, keys] = await Promise.all([
    listHosts(),
    db
      .select({ id: apiKey.id, name: apiKey.name, lastUsedAt: apiKey.lastUsedAt })
      .from(apiKey)
      .where(eq(apiKey.hostId, me.id))
      .orderBy(asc(apiKey.createdAt)),
  ]);
  return { me, hosts, keys, origin: new URL(request.url).origin, pushKey: vapidPublicKey() };
}

export async function action({ request, context }: Route.ActionArgs) {
  const me = context.get(hostContext);
  const form = await request.formData();
  if (form.get('intent') === 'sign-out') {
    const { headers } = await authFor(request).api.signOut({ headers: request.headers, returnHeaders: true });
    throw redirect('/sign-in', { headers });
  }
  if (form.get('intent') === 'delete-key') {
    await db.delete(apiKey).where(and(eq(apiKey.id, String(form.get('key'))), eq(apiKey.hostId, me.id)));
    return { error: null };
  }
  const name = text(form, 'name', 60);
  if (!name) return data({ error: 'Name the key after what will use it.' }, { status: 400 });
  return { error: null, key: await createApiKey(me.id, name) };
}

export default function Settings({ loaderData: { me, hosts, keys, origin, pushKey } }: Route.ComponentProps) {
  return (
    <Stack gap="xl">
      <Group justify="space-between">
        <Title order={1}>Settings</Title>
        <Form method="post" reloadDocument>
          <Button type="submit" variant="default" name="intent" value="sign-out">
            Sign out
          </Button>
        </Form>
      </Group>
      <div className={styles.split} style={{ rowGap: '2.5rem' }}>
        <HostNotifications pushKey={pushKey} />
        <HostAccess person={{ ...me, host: true }} me />
        <section>
          <Title order={2} size="h3">
            Hosts here
          </Title>
          {hosts.map(host => (
            <Text key={host.id}>
              <Anchor component={Link} to={`/host/people/${host.id}`} inherit>
                {host.name}
              </Anchor>
              {host.id === me.id && ' (you)'}
            </Text>
          ))}
          <Text size="sm">To add one, open them in People.</Text>
        </section>
        <ApiKeys keys={keys} origin={origin} />
      </div>
    </Stack>
  );
}

function HostNotifications({ pushKey }: { pushKey: string }) {
  const { state, turnOn } = useNotifications('/host/push', pushKey);
  if (state === 'checking' || state === 'unsupported') return null;
  return (
    <section>
      <Title order={2} size="h3">
        Notifications
      </Title>
      <Text mb="xs">Hear about it when guests you invited answer or comment.</Text>
      {state === 'install' && <Text>In Safari, tap Share, then “Add to Home Screen”, and open the new icon.</Text>}
      {state === 'blocked' && <Text>They’re blocked. Allow them for this site in your browser or phone settings.</Text>}
      {state === 'on' && <Text>They’re on for this device.</Text>}
      {state === 'failed' && <Alert color="red">That didn’t work. Try again.</Alert>}
      {(state === 'off' || state === 'working' || state === 'failed') && (
        <Button loading={state === 'working'} onClick={turnOn}>
          Turn on notifications
        </Button>
      )}
    </section>
  );
}

function ApiKeys({ keys, origin }: { keys: { id: string; name: string }[]; origin: string }) {
  const fetcher = useFetcher<{ error: string | null; key?: string }>();
  const key = fetcher.data?.key;
  return (
    <section>
      <Title order={2} size="h3">
        API keys
      </Title>
      <Text mb="xs">Let a script or a phone shortcut add people, for the next party’s list or anything else.</Text>
      <ul className={styles.rows}>
        {keys.map(one => (
          <li key={one.id}>
            <span>{one.name}</span>
            <ConfirmButton
              label="Delete"
              question="Whatever uses it stops working."
              confirm="Delete it"
              fields={{ intent: 'delete-key', key: one.id }}
            />
          </li>
        ))}
      </ul>
      <fetcher.Form method="post">
        <Group align="flex-end">
          <TextInput label="What’s it for?" name="name" required maxLength={60} error={fetcher.data?.error} />
          <Button type="submit" variant="default" loading={fetcher.state !== 'idle'}>
            Make a key
          </Button>
        </Group>
      </fetcher.Form>
      {key && (
        <Alert mt="sm" title="Copy this key now. It isn’t shown again.">
          <Text style={{ overflowWrap: 'anywhere' }}>{key}</Text>
          <CopyButton text={key} my="xs">
            Copy key
          </CopyButton>
          <Text size="sm">To add someone to the next party’s list:</Text>
          <Code block>{`curl ${origin}/api/people \\
  -H "Authorization: Bearer ${key}" \\
  -d '{"name": "Fern Rossi", "phone": "415-555-0123", "tags": ["next party"]}'`}</Code>
        </Alert>
      )}
    </section>
  );
}
