import { waitUntil } from 'cloudflare:workers';
import { Anchor, Button, Radio, Stack, Text, Textarea, Title } from '@mantine/core';
import { data, Form, Link, redirect, useNavigation } from 'react-router';
import { hostContext } from '~/hosts-only.server';
import { oneOf, text } from '~/form';
import styles from '~/host/host.module.css';
import { ReachOut } from '~/host/reach-out';
import { Outcome } from '~/host/ui';
import { guestList, messagesFor, requireParty } from '~/hosting.server';
import { inviteLink } from '~/links';
import { type Audience, audiences } from '~/vocabulary';
import { queueMessage, sendQueued } from '~/send.server';
import { dayLabel, hoursLabel, stampLabel } from '~/when';
import type { Route } from './+types/messages';

export async function loader({ request, params, context }: Route.LoaderArgs) {
  const party = await requireParty(params.id, context.get(hostContext).id);
  const [messages, guests] = await Promise.all([messagesFor(party.id), guestList(party.id)]);
  const { origin, searchParams } = new URL(request.url);
  const when = `${dayLabel(party.startsAt, party.timeZone)}, ${hoursLabel(party)}`;
  const drafts: Record<string, string> = {
    moved: `New details: ${when}${party.location && `, at ${party.location}`}.`,
    cancelled: `${party.title} is cancelled. Sorry, everyone.`,
  };
  const waiting = guests.filter(guest => guest.status === null).length;
  const no = guests.filter(guest => guest.status === 'no').length;
  return {
    party: { id: party.id, title: party.title },
    origin,
    draft: drafts[searchParams.get('draft') ?? ''] ?? '',
    counts: { everyone: guests.length - no, coming: guests.length - no - waiting, unanswered: waiting },
    messages: messages.map(({ createdAt, ...rest }) => ({ ...rest, at: stampLabel(createdAt, party.timeZone) })),
  };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const me = context.get(hostContext);
  const party = await requireParty(params.id, me.id);
  const form = await request.formData();
  const body = text(form, 'body', 1000);
  const audience = oneOf(audiences, form.get('audience'));
  if (!body || !audience) return data({ error: 'Write a message, and pick who gets it.' }, { status: 400 });
  await queueMessage({ partyId: party.id, sentBy: me.id, audience, body });
  waitUntil(sendQueued(new URL(request.url).origin));
  throw redirect(`/host/parties/${party.id}/messages`);
}

const audienceText: Record<Audience, string> = {
  everyone: 'Everyone, except those who can’t go',
  coming: 'Going and maybe',
  unanswered: 'Haven’t answered',
};
const reminderText = {
  week: 'Automatic, a week before',
  'two-days': 'Automatic, two days before',
  'day-before': 'Automatic, the day before',
};

export default function Messages({ loaderData, actionData }: Route.ComponentProps) {
  const { party, origin, draft, counts, messages } = loaderData;
  const sending = useNavigation().state !== 'idle';
  return (
    <Stack gap="lg">
      <Anchor component={Link} to={`/host/parties/${party.id}`}>
        Back to {party.title}
      </Anchor>
      <Title order={1}>Messages</Title>
      <div className={styles.split}>
        <Form method="post" key={messages.length}>
          <Stack>
            <Textarea
              label="Message"
              description="They see it on the party page, and as a notification if they turned those on. For anyone else, you get a message ready to text or email."
              name="body"
              autosize
              minRows={3}
              maxLength={1000}
              required
              defaultValue={draft}
            />
            <Radio.Group name="audience" label="Who gets it" defaultValue="everyone">
              <Stack gap="xs" mt="xs">
                {audiences.map(value => (
                  <Radio key={value} value={value} label={`${audienceText[value]} (${counts[value]})`} />
                ))}
              </Stack>
            </Radio.Group>
            <Outcome result={actionData} />
            <Button type="submit" loading={sending}>
              Send
            </Button>
          </Stack>
        </Form>

        <Stack gap="lg">
          {messages.map(message => (
            <section key={message.id}>
              <Text size="sm" c="dimmed">
                {message.reminder ? reminderText[message.reminder] : message.by}, {message.at}
              </Text>
              <Text style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{message.body}</Text>
              <Text size="sm">
                To {audienceText[message.audience].toLowerCase()}. {message.sent} notified
                {message.pending > 0 && `, ${message.pending} on the way`}
                {message.unreached.length > 0 && `, ${message.unreached.length} not reached`}.
              </Text>
              {message.unreached.length > 0 && (
                <details>
                  <summary>Send it to them yourself</summary>
                  <ul className={styles.rows}>
                    {message.unreached.map(guest => {
                      const link = inviteLink(origin, party.id, guest.token);
                      return (
                        <li key={guest.inviteId}>
                          <span className={styles.who}>{guest.name}</span>
                          <ReachOut
                            guest={guest}
                            partyId={party.id}
                            subject={party.title}
                            text={`${party.title}: ${message.body} ${link}`}
                            link={link}
                          />
                        </li>
                      );
                    })}
                  </ul>
                </details>
              )}
            </section>
          ))}
        </Stack>
      </div>
    </Stack>
  );
}
