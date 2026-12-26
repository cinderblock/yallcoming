import styles from './poster.module.css';

/** For a browser that isn't signed in as a guest. `openKey` in `app/links.ts` picks which line shows. */
export function OpenInvite() {
  return (
    <div role="status" className={styles.description}>
      <p className={styles.keyNone}>Got an invite? Open the link your host sent you.</p>
      <p className={styles.keyOpening}>Opening your invite…</p>
      <p className={styles.keyBad}>This link doesn’t work. Ask your host for a new one.</p>
      <p className={styles.keyFailed}>
        Couldn’t open your invite. Check your internet connection, then refresh the page.
      </p>
      <noscript>Your invite needs JavaScript. Turn it on in your browser settings, then refresh the page.</noscript>
    </div>
  );
}
