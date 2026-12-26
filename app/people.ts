/** Names, phone numbers, and email addresses as people type them. */

export interface NewPerson {
  name: string;
  phone: string;
  email: string;
}

export const cleanTag = (tag: string) => tag.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 40);

const EMAIL = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;

/** An email address in lower case, or '' if it isn't one. */
export const cleanEmail = (email: string) => (EMAIL.test(email.trim()) ? email.trim().toLowerCase() : '');

/** A number a phone can dial, or '' if it isn't one. Ten digits are taken as North American. */
export function cleanPhone(phone: string): string {
  if (!/^\+?[\d\s().-]+$/.test(phone.trim())) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return '';
  if (phone.trim().startsWith('+')) return `+${digits}`;
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  return digits;
}

/** "+14155550123" as "(415) 555-0123". Other countries' numbers stay as they are. */
export function showPhone(phone: string): string {
  const [, area, prefix, line] = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(phone) ?? [];
  return area ? `(${area}) ${prefix}-${line}` : phone;
}

/**
 * A pasted list, one person per line: a name, then a phone number, an email
 * address, both, or neither, separated by commas or tabs.
 */
export function parsePeople(list: string): { people: NewPerson[]; problems: string[] } {
  const people: NewPerson[] = [];
  const problems: string[] = [];
  for (const line of list.split('\n').map(one => one.trim())) {
    if (!line) continue;
    const person: NewPerson = { name: '', phone: '', email: '' };
    const unknown: string[] = [];
    for (const field of line.split(/[,;\t]/).map(one => one.trim().replace(/^<(.*)>$/, '$1'))) {
      const email = cleanEmail(field);
      const phone = cleanPhone(field);
      if (!field) continue;
      else if (email && !person.email) person.email = email;
      else if (phone && !person.phone) person.phone = phone;
      else if (!person.name && !/[@\d]{3}|@/.test(field)) person.name = field.slice(0, 80);
      else unknown.push(field);
    }
    if (!person.name || unknown.length > 0) problems.push(line);
    else people.push(person);
  }
  return { people, problems };
}

/** Opens the host's own messages app with the text written. `?&body=` is the form both iPhones and Androids accept. */
export const textLink = (phone: string, body: string) => `sms:${phone}?&body=${encodeURIComponent(body)}`;

export const emailLink = (email: string, subject: string, body: string) =>
  `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
