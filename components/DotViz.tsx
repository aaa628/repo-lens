import type { DemoStats } from "@/lib/demoStats";
import { pad2 } from "@/lib/ui";

/* Small server-rendered dot-matrix illustrations. Everything is SVG circles, deterministic, no JS. */

const W = 280;
const H = 120;

function Field({ children, label }: { children: React.ReactNode; label: string }) {
  // Faint background lattice so every illustration sits on the same stipple as the site.
  const grid: React.ReactNode[] = [];
  for (let x = 6; x < W; x += 12) for (let y = 6; y < H; y += 12) grid.push(<circle key={`${x}-${y}`} cx={x} cy={y} r={0.7} fill="#fff" opacity={0.12} />);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={label}>
      {grid}
      {children}
    </svg>
  );
}

function dotLine(x1: number, y1: number, x2: number, y2: number, step = 5, opacity = 0.55) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const n = Math.max(1, Math.round(len / step));
  return Array.from({ length: n + 1 }, (_, i) => (
    <circle key={`${x1}${y1}${i}`} cx={x1 + ((x2 - x1) * i) / n} cy={y1 + ((y2 - y1) * i) / n} r={0.9} fill="#fff" opacity={opacity} />
  ));
}

export function ArchViz() {
  const nodes = [
    [30, 60],
    [110, 28],
    [110, 92],
    [190, 60],
    [252, 28],
    [252, 92],
  ] as const;
  const edges = [
    [0, 1, true],
    [0, 2, false],
    [1, 3, true],
    [2, 3, true],
    [3, 4, true],
    [3, 5, false],
  ] as const;
  return (
    <Field label="Module graph: six modules joined by solid verified and dotted inferred links">
      {edges.map(([a, b, solid]) => {
        const [x1, y1] = nodes[a];
        const [x2, y2] = nodes[b];
        return solid ? (
          <line key={`${a}${b}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#fff" strokeWidth={1} opacity={0.85} />
        ) : (
          <g key={`${a}${b}`}>{dotLine(x1, y1, x2, y2, 5, 0.6)}</g>
        );
      })}
      {nodes.map(([x, y], i) => (
        <g key={i}>
          <rect x={x - 11} y={y - 8} width={22} height={16} fill="#000" stroke="#fff" strokeWidth={1} opacity={i === 3 ? 1 : 0.75} />
          {[-5, 0, 5].map((dx) => (
            <circle key={dx} cx={x + dx} cy={y} r={1.2} fill="#fff" opacity={i === 3 ? 1 : 0.6} />
          ))}
        </g>
      ))}
    </Field>
  );
}

export function RadarViz() {
  const cx = 140;
  const cy = 60;
  const dots: React.ReactNode[] = [];
  [18, 34, 50].forEach((r, ri) => {
    const n = Math.round(r * 0.9);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      // The sweep: dots within ~50° behind the beam are brighter.
      const rel = ((a - 5.2 + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2);
      const op = rel > 0.86 ? 0.95 : 0.28 + ri * 0.04;
      dots.push(<circle key={`${r}-${i}`} cx={cx + Math.cos(a) * r} cy={cy + Math.sin(a) * r} r={1} fill="#fff" opacity={op} />);
    }
  });
  return (
    <Field label="Bug radar: rings with a sweep and three findings, one high severity in red">
      {dots}
      {dotLine(cx, cy, cx + Math.cos(5.2) * 54, cy + Math.sin(5.2) * 54, 4, 0.9)}
      <circle cx={cx + 30} cy={cy - 22} r={3.2} fill="#ff2a2a" />
      <circle cx={cx + 30} cy={cy - 22} r={7} fill="none" stroke="#ff2a2a" strokeWidth={0.8} opacity={0.6} />
      <circle cx={cx - 38} cy={cy + 12} r={2.4} fill="#fff" />
      <circle cx={cx + 8} cy={cy + 40} r={2} fill="#fff" opacity={0.6} />
      <text x={cx + 40} y={cy - 26} fill="#ff2a2a" fontSize={8} fontFamily="var(--font-geist-mono)" letterSpacing="0.1em">
        HIGH · L42
      </text>
    </Field>
  );
}

export function TourViz() {
  const stops = [
    [24, 88],
    [70, 40],
    [124, 76],
    [172, 30],
    [214, 70],
    [256, 34],
  ] as const;
  return (
    <Field label="Guided tour: a dotted path through six numbered stops">
      {stops.slice(1).map(([x, y], i) => (
        <g key={i}>{dotLine(stops[i][0], stops[i][1], x, y, 4.5, 0.55)}</g>
      ))}
      {stops.map(([x, y], i) => (
        <g key={i}>
          <rect x={x - 7} y={y - 7} width={14} height={14} fill={i === 2 ? "#fff" : "#000"} stroke="#fff" strokeWidth={1} />
          <text x={x} y={y + 3} textAnchor="middle" fontSize={8} fontFamily="var(--font-geist-mono)" fill={i === 2 ? "#000" : "#fff"}>
            {i + 1}
          </text>
        </g>
      ))}
    </Field>
  );
}

/**
 * Dot-bar chart: one row per demo, one dot per FILES_PER_DOT files in the tree.
 * Bright dots are files RepoLens read; dim dots are the rest of the tree.
 */
export function SelectionChart({ stats }: { stats: DemoStats[] }) {
  const FILES_PER_DOT = 4;
  const maxDots = Math.max(1, ...stats.map((d) => Math.ceil(d.totalFiles / FILES_PER_DOT)));
  return (
    <figure>
      <figcaption className="hud mb-4 flex flex-wrap items-center justify-between gap-2 text-dim">
        <span>
          <span className="text-fg">Fig.02</span> / Files read vs. files in tree
        </span>
        <span className="flex items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-white" /> read
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-white/25" /> skipped
          </span>
          <span>1 dot = {FILES_PER_DOT} files</span>
        </span>
      </figcaption>
      <div className="space-y-2.5">
        {stats.map((d, i) => {
          const total = Math.ceil(d.totalFiles / FILES_PER_DOT);
          const read = Math.max(1, Math.round(d.analyzedFiles / FILES_PER_DOT));
          return (
            <div key={d.slug} className="grid grid-cols-[1.5rem_1fr_4rem] items-center gap-3 font-mono text-[11px] sm:grid-cols-[2rem_9rem_1fr_4.5rem]">
              <span className="text-dim">{pad2(i + 1)}</span>
              <span className="truncate text-muted max-sm:hidden">{d.repo}</span>
              <div className="min-w-0">
                <span className="mb-1 block truncate text-muted sm:hidden">{d.repo}</span>
                <div className="grid gap-[2px]" style={{ gridTemplateColumns: `repeat(${maxDots}, minmax(0, 1fr))` }} aria-hidden>
                  {Array.from({ length: total }, (_, k) => (
                    <span key={k} className={`aspect-square max-w-[6px] rounded-full ${k < read ? "bg-white" : "bg-white/20"}`} />
                  ))}
                </div>
              </div>
              <span className="text-right tabular-nums">
                {d.analyzedFiles}
                <span className="text-dim">/{d.totalFiles}</span>
              </span>
            </div>
          );
        })}
      </div>
    </figure>
  );
}
