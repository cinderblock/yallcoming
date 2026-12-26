import { expect, test } from 'vitest';
import { calendarFile } from '~/calendar';

test('the calendar file follows the format', () => {
  const file = calendarFile(
    {
      id: 'abc',
      title: 'Chili, beans; and pie',
      description: 'Bring a bowl.\nAnd a spoon. ' + 'Très bon. '.repeat(20),
      location: '12 Example Lane',
      startsAt: '2027-01-10T03:00:00Z',
      endsAt: null,
      cancelledAt: null,
    },
    'https://party.example/p/abc#token',
  );
  expect(file).toContain('\r\nDTSTART:20270110T030000Z\r\n');
  expect(file).toContain('\r\nSUMMARY:Chili\\, beans\\; and pie\r\n');
  expect(file).toContain('\r\nUID:abc@party.example\r\n');
  for (const line of file.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  expect(file.replaceAll('\r\n ', '')).toContain('Bring a bowl.\\nAnd a spoon. Très bon.');
});
