import {
  Button,
  Fieldset,
  Group,
  SegmentedControl,
  Select,
  Stack,
  Switch,
  Text,
  Textarea,
  TextInput,
} from '@mantine/core';
import { DatePickerInput, TimePicker } from '@mantine/dates';
import type { CSSProperties } from 'react';
import { Form, useNavigation } from 'react-router';
import { Motif } from '~/poster/motif';
import type { Party } from '~/schema';
import { themeIds, themes, themeStyle } from '~/themes';
import { toWallClock } from '~/when';
import styles from './host.module.css';
import { Outcome, type Result } from './ui';

export function PartyForm({ party, timeZone, result }: { party?: Party; timeZone: string; result: Result }) {
  const saving = useNavigation().state !== 'idle';
  const start = party && toWallClock(party.startsAt, timeZone);
  const end = party?.endsAt ? toWallClock(party.endsAt, timeZone).time : '';
  return (
    <Form method="post">
      <Stack gap="lg">
        <div className={styles.split}>
          <Stack>
            <TextInput
              label="What’s it called?"
              name="title"
              size="md"
              required
              maxLength={80}
              defaultValue={party?.title}
            />
            <Group grow align="flex-start" preventGrowOverflow={false}>
              <DatePickerInput
                label="Date"
                name="date"
                required
                size="md"
                miw={190}
                firstDayOfWeek={0}
                valueFormat="ddd, MMM D, YYYY"
                placeholder="Pick a day"
                ariaLabels={{ previousMonth: 'Previous month', nextMonth: 'Next month' }}
                defaultValue={start?.date ?? null}
              />
              <TimePicker
                label="Starts"
                name="start"
                format="12h"
                withDropdown
                required
                size="md"
                miw={130}
                defaultValue={start?.time ?? '19:00'}
              />
              <TimePicker
                label="Ends (optional)"
                name="end"
                format="12h"
                withDropdown
                clearable
                size="md"
                miw={130}
                defaultValue={end}
              />
            </Group>
            <Select
              label="Time zone"
              name="timeZone"
              searchable
              allowDeselect={false}
              defaultValue={timeZone}
              data={[...new Set([timeZone, ...Intl.supportedValuesOf('timeZone')])]}
            />
            <TextInput
              label="Where"
              name="location"
              maxLength={200}
              description="Guests can tap it for a map."
              defaultValue={party?.location}
            />
            <Textarea
              label="Details"
              name="description"
              autosize
              minRows={3}
              maxLength={4000}
              defaultValue={party?.description}
            />
          </Stack>
          <Stack>
            <Fieldset legend="Look" variant="unstyled">
              <div className={styles.looks}>
                {themeIds.map(id => (
                  <label key={id} className={styles.look} style={themeStyle(id) as CSSProperties}>
                    <input type="radio" name="theme" value={id} defaultChecked={id === (party?.theme ?? 'porch')} />
                    <Motif theme={id} />
                    <span>{themes[id].name}</span>
                  </label>
                ))}
              </div>
            </Fieldset>

            <div>
              <Text fw={500} size="sm" id="plus-ones">
                People each guest can bring
              </Text>
              <SegmentedControl
                name="maxPlusOnes"
                aria-labelledby="plus-ones"
                defaultValue={String(party?.maxPlusOnes ?? 0)}
                data={['0', '1', '2', '3', '4', '5'].map(value => ({ value, label: value === '0' ? 'None' : value }))}
              />
            </div>
            <Switch label="Comments and reactions" name="comments" defaultChecked={party?.comments ?? true} />
            <Switch label="A list of what to bring" name="bringing" defaultChecked={party?.bringing ?? false} />
            <Switch
              label="Automatic reminders"
              description="Guests with notifications on get them: 7 and 2 days before if they haven’t answered, and the day before if they’re coming."
              name="reminders"
              defaultChecked={party?.reminders ?? true}
            />
            <TextInput
              label="Photo album link"
              name="albumUrl"
              inputMode="url"
              description="A shared album in Google Photos, iCloud, or anywhere else."
              placeholder="https://"
              defaultValue={party?.albumUrl}
            />
          </Stack>
        </div>
        <Outcome result={result} />
        <Button type="submit" size="md" loading={saving} className={styles.submit}>
          {party ? 'Save' : 'Create party'}
        </Button>
      </Stack>
    </Form>
  );
}
