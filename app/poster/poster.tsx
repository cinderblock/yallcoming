import type { CSSProperties, ReactNode } from 'react';
import { type ThemeId, themeStyle } from '~/themes';
import { Motif } from './motif';
import styles from './poster.module.css';

/**
 * The page every guest-facing screen is printed on. With a `lead`, a wide
 * window gets two sheets side by side: the art and the lead stay in view on
 * the left, and the rest scrolls on the right. A phone gets one column.
 */
export function Poster({ theme, lead, children }: { theme: ThemeId; lead?: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.wall} style={themeStyle(theme) as CSSProperties}>
      <main className={`${styles.poster} ${lead ? styles.pair : ''}`}>
        <div className={styles.art}>
          <Motif theme={theme} />
          {lead && <header className={styles.lead}>{lead}</header>}
        </div>
        <div className={styles.body}>
          {children}
          <p className={styles.footer}>
            Runs on <a href="https://github.com/cinderblock/yallcoming">Y’all Coming</a>, free software under the AGPL.
          </p>
        </div>
      </main>
    </div>
  );
}

export function PosterTitle({ children }: { children: string }) {
  const longest = Math.max(6, ...children.split(/\s+/).map(word => word.length));
  return (
    <h1 className={styles.title} style={{ '--longest': longest } as CSSProperties}>
      {children}
    </h1>
  );
}
