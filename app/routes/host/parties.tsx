import { Button, Group, Stack, Text, Title } from '@mantine/core';
import { Link } from 'react-router';
import { hostContext } from '~/hosts-only.server';
import { listParties } from '~/hosting.server';
import styles from '~/host/host.module.css';
import { PartyCard } from '~/poster/party-card';
import { dayLabel } from '~/when';
import type { Route } from './+types/parties';

export async function loader({ context }: Route.LoaderArgs) {
  const { upcoming, past } = await listParties(context.get(hostContext).id);
  const card = ({ party, going, maybe, invited, answered }: (typeof upcoming)[number]) => ({
    id: party.id,
    title: party.title,
    theme: party.theme,
    day: dayLabel(party.startsAt, party.timeZone),
    note: party.cancelledAt
      ? 'Cancelled'
      : invited === 0
        ? 'Nobody invited yet'
        : `${going} going, ${maybe} maybe, ${invited - answered} to hear from`,
  });
  return { upcoming: upcoming.map(card), past: past.map(card) };
}

function Cards({ parties }: { parties: Route.ComponentProps['loaderData']['upcoming'] }) {
  return (
    <div className={styles.cards}>
      {parties.map(({ id, ...party }) => (
        <PartyCard key={id} to={`/host/parties/${id}`} {...party} />
      ))}
    </div>
  );
}

export default function Parties({ loaderData: { upcoming, past } }: Route.ComponentProps) {
  return (
    <Stack>
      <Group justify="space-between">
        <Title order={1}>Parties</Title>
        <Button component={Link} to="/host/new">
          New party
        </Button>
      </Group>
      {upcoming.length === 0 && <Text>Nothing coming up. Time to fix that.</Text>}
      <Cards parties={upcoming} />
      {past.length > 0 && (
        <>
          <Title order={2} size="h3" mt="md">
            Past
          </Title>
          <Cards parties={past} />
        </>
      )}
    </Stack>
  );
}
