import { ArrowRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { DEMO_GROUPS, DEMOS } from "@/lib/demos";
import type { DemoStats } from "@/lib/demoStats";
import { formatStars, pad2 } from "@/lib/ui";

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

/** Verified share of a demo's links as a row of dots: filled = import-verified. */
function LinkDots({ verified, total }: { verified: number; total: number }) {
  return (
    <span aria-hidden className="flex flex-wrap gap-[3px]">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`size-[5px] ${i < verified ? "bg-current" : "border border-current opacity-40"}`} />
      ))}
    </span>
  );
}

/** The demo gallery: one card per repo, grouped, most-starred first (the order of lib/demos.ts). */
export function DemoGallery({ stats }: { stats: DemoStats[] }) {
  return (
    <div className="space-y-12">
      {DEMO_GROUPS.map((group) => {
        const cards = stats.filter((d) => d.group === group);
        return (
          <div key={group}>
            <div className="hud mb-3 flex items-center gap-3 text-muted">
              <span className="text-fg">{group}</span>
              <span className="h-px flex-1 bg-line" />
              <span className="text-dim">{pad2(cards.length)}</span>
            </div>
            <ul className="grid grid-cols-1 border-l border-t border-line sm:grid-cols-2 lg:grid-cols-4">
              {cards.map((d) => {
                const [owner, name] = d.repo.split("/");
                return (
                  <li key={d.slug} className="border-b border-r border-line">
                    <Link
                      href={`/analyze?demo=${d.slug}`}
                      className="group flex h-full flex-col p-5 transition-colors hover:bg-white hover:text-black"
                    >
                      <div className="hud flex items-center justify-between text-dim group-hover:text-black/60">
                        <span>{d.language}</span>
                        <span>★ {formatStars(d.stars)}</span>
                      </div>
                      <div className="mt-6 font-mono text-[12px] text-dim group-hover:text-black/60">{owner}/</div>
                      <div className="truncate text-[26px] font-light leading-tight tracking-[-0.02em]">{name}</div>
                      <p className="mt-1 text-[13px] text-muted group-hover:text-black/70">{d.blurb}</p>
                      <div className="mt-auto border-t border-line pt-3 group-hover:border-black/20">
                        <div title={`${d.verifiedLinks} of ${d.links} module links import-verified`}>
                          <LinkDots verified={d.verifiedLinks} total={d.links} />
                        </div>
                        <dl className="mt-3 grid grid-cols-3 gap-2">
                          {[
                            { label: "Modules", value: pad2(d.modules), alarm: false },
                            { label: "Verified", value: `${d.verifiedLinks}/${d.links}`, alarm: false },
                            // Red is the alarm channel: only repos with findings get it.
                            { label: d.findings === 1 ? "Finding" : "Findings", value: pad2(d.findings), alarm: d.findings > 0 },
                          ].map((m) => (
                            <div key={m.label}>
                              <dd className={`font-mono text-[15px] tabular-nums ${m.alarm ? "text-signal-400 group-hover:text-signal-600" : ""}`}>{m.value}</dd>
                              <dt className="hud text-[9px] text-dim group-hover:text-black/60">{m.label}</dt>
                            </div>
                          ))}
                        </dl>
                      </div>
                      <span className="hud mt-4 flex items-center gap-1.5 text-dim group-hover:text-black">
                        Open demo <ArrowUpRight size={11} />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

/** Compact hero panel: a few one-click demos and a jump to the full gallery. */
export function DemoPicks({ stats, slugs, className = "" }: { stats: DemoStats[]; slugs: string[]; className?: string }) {
  const picks = slugs.map((s) => stats.find((d) => d.slug === s)).filter((d): d is DemoStats => !!d);
  return (
    <div className={className}>
      <div className="hud mb-2 flex items-center justify-between text-muted">
        <span className="text-fg">Try a demo</span>
        <span className="text-dim">Instant · no key</span>
      </div>
      <ul className="border-t border-line">
        {picks.map((d) => (
          <li key={d.slug} className="border-b border-line">
            <Link
              href={`/analyze?demo=${d.slug}`}
              className="group flex items-center gap-3 px-1 py-2.5 font-mono text-[12px] transition hover:bg-white hover:text-black"
            >
              <span className="truncate">{d.repo}</span>
              <span className="ml-auto shrink-0 text-dim group-hover:text-black/60">{d.language}</span>
              <ArrowUpRight size={12} className="shrink-0" />
            </Link>
          </li>
        ))}
      </ul>
      <a href="#demos" className="hud mt-3 inline-flex items-center gap-2 border-b border-white pb-1 text-fg hover:text-muted">
        Browse all {stats.length} demos <ArrowRight size={12} />
      </a>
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
