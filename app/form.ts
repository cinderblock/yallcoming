/** Reading form fields nobody should trust. */

export const oneOf = <T extends string>(options: readonly T[], value: unknown): T | undefined =>
  options.find(option => option === value);

/** A trimmed text field, cut at `max` characters. Empty when it's missing. */
export function text(form: FormData, name: string, max: number): string {
  const value = form.get(name);
  return typeof value === 'string' ? value.trim().replace(/\r\n/g, '\n').slice(0, max) : '';
}
