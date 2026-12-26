import { Alert, Button, type ButtonProps, createTheme, Group, type MantineColorsTuple, Text } from '@mantine/core';
import { type ReactNode, useEffect, useState } from 'react';
import { useFetcher } from 'react-router';

/** The porch theme's blue. */
const porch: MantineColorsTuple = [
  '#eef0fb',
  '#d9ddf2',
  '#b0b8e6',
  '#8490da',
  '#606fd0',
  '#495acb',
  '#3d50c9',
  '#2f41b2',
  '#2839a0',
  '#1b2a6b',
];

export const hostTheme = createTheme({
  colors: { porch },
  primaryColor: 'porch',
  primaryShade: { light: 9, dark: 5 },
  defaultRadius: 6,
  fontFamily: 'var(--body)',
  headings: { fontFamily: 'var(--body)', fontWeight: '800' },
});

export type Result = { error: string | null; done?: string } | undefined;

/** What came of a form: what was wrong, or that it's done. */
export function Outcome({ result }: { result: Result }) {
  return (
    <div role="status">
      {result?.error && <Alert color="red">{result.error}</Alert>}
      {result?.error === null && result.done && <Alert color="green">{result.done}</Alert>}
    </div>
  );
}

/** A button that posts one thing to a route, and shows an error under itself. */
export function ActionButton(
  props: ButtonProps & { fields: Record<string, string>; to?: string; children: ReactNode },
) {
  const { fields, to, children, ...button } = props;
  const fetcher = useFetcher<Result>();
  return (
    <fetcher.Form method="post" action={to}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <Button type="submit" loading={fetcher.state !== 'idle'} {...button}>
        {children}
      </Button>
      {fetcher.data?.error && (
        <Text size="sm" c="red" role="alert">
          {fetcher.data.error}
        </Text>
      )}
    </fetcher.Form>
  );
}

/** For things that can't be undone: asks in place, right where the button was. */
export function ConfirmButton(props: {
  label: string;
  question: string;
  confirm: string;
  fields: Record<string, string>;
  to?: string;
}) {
  const { label, question, confirm, fields, to } = props;
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Button variant="subtle" color="red" onClick={() => setAsking(true)}>
        {label}
      </Button>
    );
  }
  return (
    <Group gap="xs" role="group" aria-label={question}>
      <Text size="sm">{question}</Text>
      <ActionButton color="red" fields={fields} to={to}>
        {confirm}
      </ActionButton>
      <Button variant="default" autoFocus onClick={() => setAsking(false)}>
        Keep
      </Button>
    </Group>
  );
}

export function CopyButton({ text, children, ...button }: ButtonProps & { text: string; children: ReactNode }) {
  const [state, setState] = useState<'ready' | 'copied' | 'failed'>('ready');
  useEffect(() => {
    if (state === 'ready') return;
    const timer = setTimeout(() => setState('ready'), 2000);
    return () => clearTimeout(timer);
  }, [state]);
  return (
    <Button
      variant="default"
      {...button}
      onClick={() =>
        void navigator.clipboard.writeText(text).then(
          () => setState('copied'),
          () => setState('failed'),
        )
      }
    >
      <span aria-live="polite">{{ ready: children, copied: 'Copied', failed: 'Couldn’t copy' }[state]}</span>
    </Button>
  );
}
