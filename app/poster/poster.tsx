import type { CSSProperties, ReactNode } from 'react';
import { type ThemeId, themeStyle } from '~/themes';
import { Motif } from './motif';
import styles from './poster.module.css';

/** The page every guest-facing screen is printed on. */
export function Poster({ theme, children }: { theme: ThemeId; children: ReactNode }) {
  return (
    <div className={styles.wall} style={themeStyle(theme) as CSSProperties}>
      <div className={styles.poster}>
        <Motif theme={theme} />
        <main className={styles.body}>
          {children}
          <p className={styles.footer}>
            Runs on <a href="https://github.com/cinderblock/yallcoming">Y’all Coming</a>, free software under the AGPL.
          </p>
        </main>
      </div>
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
