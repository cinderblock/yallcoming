import { Alert, Button, Group, Text, Title } from '@mantine/core';
import { useFetcher } from 'react-router';
import { ConfirmButton, CopyButton } from './ui';

/** A sign-in link for a new host, or for a new device of someone who already is one. */
export function HostAccess({ person, me }: { person: { id: string; name: string; host: boolean }; me: boolean }) {
  const fetcher = useFetcher<{ error: string | null; link?: string; days?: number }>();
  const link = fetcher.data?.link;
  return (
    <section>
      <Title order={2} size="h3">
        {me ? 'Sign in on another device' : 'Host access'}
      </Title>
      {!me && (
        <Text my="xs">
          {person.host
            ? `${person.name} can sign in, throw parties, and see everyone in People.`
            : `With host access, ${person.name} can throw parties and see everyone in People, phone numbers included.`}
        </Text>
      )}
      <Group>
        <fetcher.Form method="post" action={`/host/people/${person.id}`}>
          <input type="hidden" name="intent" value="host-link" />
          <Button type="submit" variant="default" loading={fetcher.state !== 'idle'}>
            {person.host ? 'Make a sign-in link' : 'Make them a host'}
          </Button>
        </fetcher.Form>
        {person.host && !me && (
          <ConfirmButton
            label="Take away host access"
            question="They’re signed out everywhere."
            confirm="Take it away"
            fields={{ intent: 'revoke' }}
          />
        )}
      </Group>
      {link && (
        <Alert mt="sm" title={me ? 'Open this link on your other device' : `Send this link to ${person.name}`}>
          <Text style={{ overflowWrap: 'anywhere' }}>{link}</Text>
          <Text size="sm" my="xs">
            It works once, for {fetcher.data?.days} days. Whoever opens it first gets in.
          </Text>
          <CopyButton text={link}>Copy link</CopyButton>
        </Alert>
      )}
    </section>
  );
}
