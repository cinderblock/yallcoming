import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import { type ThemeId, themeStyle } from '~/themes';
import { Motif } from './motif';
import styles from './party-card.module.css';

/** One party in a list, as a strip of its poster. */
export function PartyCard(props: {
  to: string;
  title: string;
  theme: ThemeId;
  day: string;
  note: string;
  guest?: string | null;
}) {
  const { to, title, theme, day, note, guest } = props;
  return (
    <Link to={to} className={styles.party} style={themeStyle(theme) as CSSProperties}>
      <Motif theme={theme} />
      <div className={styles.partyText}>
        <h3 className={styles.partyTitle}>{title}</h3>
        {guest && <p>For {guest}</p>}
        <p>{day}</p>
        <p className={styles.note}>{note}</p>
      </div>
    </Link>
  );
}
