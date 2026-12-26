import type { ReactNode } from 'react';
import type { ThemeId } from '~/themes';
import styles from './motif.module.css';

const arc = (top: number) => (x: number) => top + 34 * (1 - ((x - 200) / 210) ** 2);

/** A hill of blank paper along the bottom, so the art doesn't end in a ruler line. */
const hill = <path d="M-1 171 V160 Q200 128 401 160 V171 Z" fill="var(--paper)" />;

/** Drawn in a 400 × 170 box. Colors come from the theme's CSS variables. */
const motifs: Record<ThemeId, () => ReactNode> = {
  porch: () => (
    <>
      <path d="M-6 8 Q178 146 406 -2" fill="none" stroke="var(--ink)" strokeWidth="3" />
      {(
        [
          [28, 33],
          [76, 57],
          [126, 71],
          [178, 76],
          [230, 72],
          [282, 60],
          [332, 41],
          [378, 17],
        ] as const
      ).map(([x, y], i) => (
        <g key={x} className={styles.sway} style={{ transformOrigin: `${x}px ${y}px`, animationDelay: `${-i * 0.7}s` }}>
          <circle cx={x} cy={y + 27} r="27" fill="var(--pop)" opacity="0.16" />
          <rect x={x - 6} y={y - 2} width="12" height="13" rx="2" fill="var(--shadow)" />
          <path
            d={`M${x - 6} ${y + 11} C${x - 20} ${y + 24} ${x - 13} ${y + 44} ${x} ${y + 44} S${x + 20} ${y + 24} ${x + 6} ${y + 11} Z`}
            fill="var(--pop)"
          />
        </g>
      ))}
    </>
  ),
  melon: () =>
    (
      [
        [62, 72, 62, -14],
        [205, 56, 80, 8],
        [348, 76, 60, -6],
      ] as const
    ).map(([x, y, r, turn], i) => (
      <g key={x} className={styles.bob} style={{ animationDelay: `${-i * 1.3}s` }}>
        <g transform={`translate(${x} ${y}) rotate(${turn})`}>
          <path d={`M${-r} 0 A${r} ${r} 0 0 0 ${r} 0 Z`} fill="var(--pop)" />
          <path d={`M${-r * 0.88} 0 A${r * 0.88} ${r * 0.88} 0 0 0 ${r * 0.88} 0 Z`} fill="var(--card)" />
          <path d={`M${-r * 0.79} 0 A${r * 0.79} ${r * 0.79} 0 0 0 ${r * 0.79} 0 Z`} fill="#e0243f" />
          {[-0.45, -0.15, 0.15, 0.45].map(at => (
            <ellipse key={at} cx={at * r} cy={r * (0.42 - Math.abs(at) * 0.45)} rx="3" ry="5" fill="var(--ink)" />
          ))}
        </g>
      </g>
    )),
  lemonade: () => (
    <>
      <g className={styles.spin} style={{ transformOrigin: '200px -6px' }}>
        {Array.from({ length: 16 }, (_, i) => (
          <path
            key={i}
            d="M200 -6 L176 -320 L224 -320 Z"
            fill="var(--shadow)"
            opacity="0.55"
            transform={`rotate(${i * 22.5} 200 -6)`}
          />
        ))}
      </g>
      <circle cx="200" cy="-6" r="124" fill="#f2a800" />
      <circle cx="200" cy="-6" r="112" fill="var(--card)" />
      {Array.from({ length: 10 }, (_, i) => (
        <path
          key={i}
          d="M200 12 L180 82 Q200 98 220 82 Z"
          fill="var(--paper)"
          stroke="var(--paper)"
          strokeWidth="6"
          strokeLinejoin="round"
          transform={`rotate(${i * 36} 200 -6)`}
        />
      ))}
      {hill}
    </>
  ),
  fireflies: () => (
    <>
      {Array.from({ length: 26 }, (_, i) => {
        const x = -8 + i * 17;
        const height = 44 + ((i * 37) % 50);
        const tip = x + ((i * 23) % 28) - 14;
        return (
          <path
            key={i}
            d={`M${x} 172 Q${x + 3} ${172 - height * 0.6} ${tip} ${172 - height} Q${x + 10} ${172 - height * 0.5} ${x + 11} 172 Z`}
            fill="var(--shadow)"
          />
        );
      })}
      {(
        [
          [38, 62, 6],
          [92, 28, 4],
          [141, 88, 7],
          [188, 44, 5],
          [243, 78, 4],
          [270, 24, 7],
          [322, 66, 6],
          [368, 36, 4],
        ] as const
      ).map(([x, y, r], i) => (
        <g key={x} className={styles.glow} style={{ animationDelay: `${-i * 1.1}s` }}>
          <circle cx={x} cy={y} r={r * 3.2} fill="var(--pop)" opacity="0.18" />
          <circle cx={x} cy={y} r={r} fill="var(--pop)" />
        </g>
      ))}
      {hill}
    </>
  ),
  bunting: () =>
    [arc(62), arc(4)].flatMap((y, row) => [
      ...Array.from({ length: 9 }, (_, i) => {
        const x = -14 + i * 48;
        return (
          <path
            key={`${row}-${i}`}
            className={styles.sway}
            style={{ transformOrigin: `${x + 21}px ${y(x + 21)}px`, animationDelay: `${-(i + row) * 0.6}s` }}
            d={`M${x} ${y(x)} L${x + 42} ${y(x + 42)} L${x + 21} ${y(x + 21) + 50} Z`}
            fill={['var(--pop)', 'var(--card)', '#ffc42e', 'var(--ink)'][(i + row * 2) % 4]}
          />
        );
      }),
      <path
        key={`${row}-string`}
        d={`M-10 ${y(-10)} Q200 ${2 * y(200) - y(-10)} 410 ${y(410)}`}
        fill="none"
        stroke="var(--ink)"
        strokeWidth="3"
      />,
    ]),
  disco: () => (
    <>
      {[-64, -38, -13, 13, 38, 64].map((turn, i) => (
        <path
          key={turn}
          className={styles.glow}
          style={{ animationDelay: `${-i * 0.9}s` }}
          d="M200 62 L168 330 L232 330 Z"
          fill={i % 2 ? 'var(--shadow)' : 'var(--pop)'}
          fillOpacity="0.45"
          transform={`rotate(${turn} 200 62)`}
        />
      ))}
      {hill}
      <path d="M200 -4 V20" stroke="var(--ink)" strokeWidth="3" />
      <circle cx="200" cy="66" r="50" fill="var(--ink)" />
      <path d="M168 47 h13 v14 h-15 Z M205 73 h12 v14 h-12 Z M221 45 h11 l4 14 h-14 Z" fill="var(--pop)" />
      <path d="M184 95 h12 v13 l-9 -2 Z M184 45 h12 v13 h-13 Z" fill="var(--shadow)" />
      <g fill="none" stroke="var(--paper)" strokeWidth="2.5">
        <ellipse cx="200" cy="66" rx="17" ry="50" />
        <ellipse cx="200" cy="66" rx="36" ry="50" />
        <path d="M200 16 V116 M150 66 H250 M157 41 H243 M157 91 H243" />
      </g>
    </>
  ),
};

export function Motif({ theme }: { theme: ThemeId }) {
  return (
    <svg className={styles.motif} viewBox="0 0 400 170" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
      {motifs[theme]()}
    </svg>
  );
}
