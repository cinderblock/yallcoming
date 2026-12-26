import { useSyncExternalStore } from 'react';

const never = () => () => {};

/** False until the page's scripts run. For buttons that do nothing without them. */
export const useHydrated = () =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
