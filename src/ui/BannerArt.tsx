import type { BannerPreset } from './viewSettings';

/** Decorative header pattern. No image file. Colors are tokens, stroke opacity stays at or under 0.5. */
export function BannerArt({ preset }: { preset: BannerPreset }) {
  return (
    <div className="banner-art" data-preset={preset} aria-hidden="true">
      {preset === 'line' && <LineArt />}
      {preset === 'network' && <NetworkArt />}
    </div>
  );
}

function LineArt() {
  return (
    <svg viewBox="0 0 1440 72" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <path d="M0 50 C 180 18, 360 18, 540 50 S 900 82, 1080 50 S 1320 18, 1440 40" fill="none" stroke="var(--accent-default)" strokeOpacity={0.45} strokeWidth={1.6} />
      <path d="M0 30 C 200 8, 380 58, 560 28 S 920 6, 1100 32 S 1300 54, 1440 24" fill="none" stroke="var(--level-workspace)" strokeOpacity={0.4} strokeWidth={1.4} />
      <path d="M0 62 C 240 44, 420 70, 680 52 S 1040 34, 1440 58" fill="none" stroke="var(--border-strong)" strokeOpacity={0.5} strokeWidth={1.2} />
      <circle cx="540" cy="50" r="3" fill="var(--accent-default)" fillOpacity={0.5} />
      <circle cx="1080" cy="50" r="3" fill="var(--accent-default)" fillOpacity={0.45} />
      <circle cx="560" cy="28" r="2.5" fill="var(--level-workspace)" fillOpacity={0.45} />
      <circle cx="1100" cy="32" r="2.5" fill="var(--level-workspace)" fillOpacity={0.4} />
    </svg>
  );
}

function NetworkArt() {
  const nodes: Array<[number, number]> = [
    [80, 22], [240, 50], [400, 18], [560, 46], [720, 24], [880, 54], [1040, 20], [1200, 48], [1360, 28],
  ];
  return (
    <svg viewBox="0 0 1440 72" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {nodes.slice(0, -1).map((a, i) => {
        const b = nodes[i + 1];
        return <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="var(--accent-default)" strokeOpacity={0.4} strokeWidth={1.2} />;
      })}
      {nodes.slice(0, -2).map((a, i) => {
        const b = nodes[i + 2];
        return <line key={`s${i}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="var(--level-workspace)" strokeOpacity={0.28} strokeWidth={1} />;
      })}
      {nodes.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3" fill="var(--border-strong)" fillOpacity={0.5} />)}
    </svg>
  );
}
