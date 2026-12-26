import { Button, Group } from '@mantine/core';
import { useFetcher } from 'react-router';
import { emailLink, textLink } from '~/people';
import { CopyButton } from './ui';

/**
 * One guest, one tap: opens the host's own messages or mail app with the words
 * and the guest's link filled in, and notes that they were contacted.
 */
export function ReachOut(props: {
  guest: { inviteId: string; phone: string; email: string };
  partyId: string;
  subject: string;
  text: string;
  link: string;
}) {
  const { guest, partyId, subject, text, link } = props;
  const fetcher = useFetcher();
  const note = (via: 'phone' | 'email') =>
    void fetcher.submit(
      { intent: 'contacted', invite: guest.inviteId, via },
      { method: 'post', action: `/host/parties/${partyId}` },
    );
  return (
    <Group gap="xs">
      {guest.phone && (
        <Button component="a" href={textLink(guest.phone, text)} onClick={() => note('phone')}>
          Text
        </Button>
      )}
      {guest.email && (
        <Button
          component="a"
          variant={guest.phone ? 'default' : 'filled'}
          href={emailLink(guest.email, subject, text)}
          onClick={() => note('email')}
        >
          Email
        </Button>
      )}
      <CopyButton text={link}>Copy link</CopyButton>
    </Group>
  );
}

const firstName = (name: string) => name.trim().split(/\s+/)[0]!;

/** What a host sends one guest. The second time is a nudge. */
export function inviteText(
  party: { title: string; when: string },
  guest: { name: string; lastContact: string | null },
  link: string,
): string {
  return guest.lastContact
    ? `Hi ${firstName(guest.name)}! Can you make it to ${party.title}, ${party.when}? You can answer here: ${link}`
    : `Hi ${firstName(guest.name)}! You’re invited to ${party.title}, ${party.when}. Details and RSVP: ${link}`;
}
