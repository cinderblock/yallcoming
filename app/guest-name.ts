import type { NameDisplay } from './vocabulary';

/** A guest's name as other guests see it. */
export function guestName(name: string, display: NameDisplay): string {
  switch (display) {
    case 'full':
      return name;
    case 'first':
      return name.trim().split(/\s+/)[0]!;
    case 'hidden':
      return 'A guest';
  }
}
