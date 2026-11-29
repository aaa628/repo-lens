import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { DEMO_GROUPS, DEMOS } from "@/lib/demos";
import type { DemoStats } from "@/lib/demoStats";
import { pad2 } from "@/lib/ui";

export const SOURCE_URL = "https://github.com/aaa628/repo-lens";

/** Dot-matrix lens: a ring of dots, a bright centre and a two-dot handle. */
export function Logo({ size = 22 }: { size?: number }) {
  const ring = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2;
    // Rounded so server and client serialise identical attribute strings (no hydration mismatch).
    return [+(11 + Math.cos(a) * 6.6).toFixed(2), +(11 + Math.sin(a) * 6.6).toFixed(2)];
  });
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className="shrink-0">
      {ring.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={1.25} fill="#fff" opacity={i % 2 ? 0.55 : 1} />
      ))}
      <circle cx={11} cy={11} r={2.1} fill="#fff" />
      <circle cx={18.4} cy={18.4} r={1.5} fill="#fff" />
      <circle cx={21.6} cy={21.6} r={1.5} fill="#fff" />
    </svg>
  );
}

export function Wordmark() {
  return <span className="font-pixel text-[15px] uppercase leading-none tracking-[0.08em]">RepoLens</span>;
}

const NAV = [
  { href: "/how-it-works", label: "How it works" },
  { href: "/#demos", label: "Demos" },
];

export function SiteHeader({ overlay = false }: { overlay?: boolean }) {
  return (
    <header
      className={`z-30 flex h-12 shrink-0 items-center justify-between border-b border-line px-4 sm:px-6 ${overlay ? "absolute inset-x-0 top-0 bg-black/40 backdrop-blur-[2px]" : "relative bg-bg"}`}
    >
      <Link href="/" className="flex items-center gap-2.5">
        <Logo />
        <Wordmark />
      </Link>
      <div className="hud hidden items-center gap-2 text-dim lg:flex">
        <span className="blink size-1.5 bg-white" />
        <span>Sys.online</span>
        <span className="text-line-strong">//</span>
        <span>Public GitHub repos</span>
        <span className="text-line-strong">//</span>
        <span>Grounded in imports</span>
      </div>
      <nav className="hud flex items-center gap-4 text-muted sm:gap-6">
        {NAV.map((l) => (
          <Link key={l.href} href={l.href} className="transition hover:text-fg">
            {l.label}
          </Link>
        ))}
        <a href={SOURCE_URL} target="_blank" rel="noreferrer" className="flex items-center gap-0.5 transition hover:text-fg">
          Source <ArrowUpRight size={11} />
        </a>
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line px-4 py-8 sm:px-6">
      <div className="mx-auto flex max-w-[1400px] flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2.5">
            <Logo size={18} />
            <Wordmark />
          </div>
          <p className="hud max-w-md normal-case tracking-[0.04em] text-dim">
            Works on public GitHub repos. Findings are model output: check them before acting.
          </p>
        </div>
        <nav className="hud flex gap-6 text-dim">
          {NAV.map((l) => (
            <Link key={l.href} href={l.href} className="hover:text-fg">
              {l.label}
            </Link>
          ))}
          <a href={SOURCE_URL} target="_blank" rel="noreferrer" className="hover:text-fg">
            Source
          </a>
        </nav>
      </div>
    </footer>
  );
}

/** Compact demo list for client contexts (error screen, 404). The landing page uses the richer DemoTable. */
export function DemoLinks() {
  return (
    <div id="demos" className="w-full scroll-mt-20">
      <div className="hud mb-2 flex items-center justify-between text-dim">
        <span>Instant demos</span>
        <span>No wait · no key</span>
      </div>
      {DEMO_GROUPS.map((group) => (
        <div key={group} className="mb-3">
          <div className="hud border-b border-line pb-1 text-[9.5px] text-muted">{group}</div>
          <ul>
            {DEMOS.filter((d) => d.group === group).map((d) => (
              <li key={d.slug} className="border-b border-line">
                <Link
                  href={`/analyze?demo=${d.slug}`}
                  className="group flex items-center gap-3 px-1 py-2 font-mono text-[12px] transition hover:bg-white hover:text-black"
                >
                  <span className="truncate">{d.repo}</span>
                  <span className="ml-auto truncate text-dim group-hover:text-black/60 max-sm:hidden">{d.blurb}</span>
                  <ArrowUpRight size={12} className="shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** HUD data table of the instant demos with their real analysis numbers. */
export function DemoTable({ stats, className = "" }: { stats: DemoStats[]; className?: string }) {
  return (
    <div id="demos" className={`scroll-mt-16 ${className}`}>
      <div className="hud mb-2 flex items-center justify-between text-muted">
        <span>
          <span className="text-fg">Demo index</span> / {pad2(stats.length)} repos
        </span>
        <span className="text-dim">Instant · no key</span>
      </div>
      <table className="w-full border-collapse font-mono text-[11px] tabular-nums">
        <thead>
          <tr className="hud border-y border-line text-left text-[9.5px] text-dim">
            <th className="py-1.5 pr-2 font-normal">Repo</th>
            <th className="py-1.5 pr-2 text-right font-normal" title="Files read / files in tree">Read</th>
            <th className="py-1.5 pr-2 text-right font-normal" title="Import-verified links / all links">Links ✓</th>
            <th className="py-1.5 text-right font-normal">Bugs</th>
          </tr>
        </thead>
        {DEMO_GROUPS.map((group) => {
          const rows = stats.filter((d) => d.group === group);
          return (
            <tbody key={group}>
              <tr className="hud border-b border-line text-[9.5px] text-muted">
                <th colSpan={4} className="pt-3 pb-1.5 text-left font-normal">
                  <span className="text-fg">{group}</span> / {pad2(rows.length)}
                </th>
              </tr>
              {rows.map((d) => (
                <tr key={d.slug} className="group relative border-b border-line transition-colors hover:bg-white hover:text-black">
                  <td className="max-w-[200px] py-2 pr-2">
                    {/* The link's ::after stretches over the whole row so every cell is clickable. */}
                    <Link href={`/analyze?demo=${d.slug}`} className="block truncate after:absolute after:inset-0">
                      {d.repo}
                    </Link>
                    <span className="block truncate text-[10px] text-dim group-hover:text-black/50">
                      {d.language} · {d.blurb}
                    </span>
                  </td>
                  <td className="py-2 pr-2 text-right">
                    {d.analyzedFiles}
                    <span className="text-dim group-hover:text-black/50">/{d.totalFiles}</span>
                  </td>
                  <td className="py-2 pr-2 text-right">
                    {d.verifiedLinks}
                    <span className="text-dim group-hover:text-black/50">/{d.links}</span>
                  </td>
                  {/* Red is the alarm channel: only repos with findings get it. */}
                  <td className={`py-2 text-right ${d.findings ? "text-signal-400 group-hover:text-signal-600" : "text-dim group-hover:text-black/50"}`}>
                    {pad2(d.findings)}
                  </td>
                </tr>
              ))}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}

/** Section heading in the HUD style: index, title, hairline. */
export function SectionLabel({ index, title, aside }: { index: number; title: string; aside?: string }) {
  return (
    <div className="hud mb-8 flex items-center gap-3 text-muted">
      <span className="text-fg">[{pad2(index)}]</span>
      <span>{title}</span>
      <span className="h-px flex-1 bg-line" />
      {aside && <span className="text-dim">{aside}</span>}
    </div>
  );
}
