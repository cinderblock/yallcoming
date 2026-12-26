import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import { type ThemeId, themeStyle } from '~/themes';
import { Motif } from './motif';
import styles from './party-card.module.css';

/** One party in a list, as a strip of its poster. */
export function PartyCard(props: { to: string; title: string; theme: ThemeId; day: string; note: string }) {
  const { to, title, theme, day, note } = props;
  return (
    <Link to={to} className={styles.party} style={themeStyle(theme) as CSSProperties}>
      <Motif theme={theme} />
      <div className={styles.partyText}>
        <h3 className={styles.partyTitle}>{title}</h3>
        <p>{day}</p>
        <p>{note}</p>
      </div>
    </Link>
  );
}
