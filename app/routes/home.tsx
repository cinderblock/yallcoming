import { Poster, PosterTitle } from '~/poster/poster';
import styles from '~/poster/poster.module.css';

export const meta = () => [{ title: 'Y’all Coming' }, { name: 'theme-color', content: '#1b2a6b' }];

export default function Home() {
  return (
    <Poster theme="porch">
      <PosterTitle>Y’all coming?</PosterTitle>
      <p className={styles.description}>Got an invite? Open the link your host sent you.</p>
      <p className={styles.description}>
        Throwing the party? <a href="/host">Host sign-in</a>
      </p>
    </Poster>
  );
}
