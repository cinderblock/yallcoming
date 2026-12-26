import { createContext, useContext } from 'react';

/** The invite this page was drawn for, so that a form can't answer for whoever's link was opened since. */
const context = createContext<string | null>(null);
export const ActingAs = context.Provider;

/** Goes in every form a guest can send. On a host's page it's nothing. */
export function AsGuest() {
  const invite = useContext(context);
  return invite && <input type="hidden" name="as" value={invite} />;
}
