import { ArrowRight, ArrowUpRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import AnalyzeForm from "@/components/AnalyzeForm";
import { ArchViz, RadarViz, SelectionChart, TourViz } from "@/components/DotViz";
import { DemoGallery, DemoPicks, SectionLabel, SiteFooter, SiteHeader } from "@/components/Site";
import Terrain from "@/components/Terrain";
import { getDemoStats } from "@/lib/demoStats";
import { pad2 } from "@/lib/ui";
import shot from "@/public/workspace.jpg";

const FEATURES = [
  {
    viz: ArchViz,
    title: "Architecture map",
    text: "5–12 modules laid out left to right. Solid links are backed by imports a static parser found; dashed links are runtime relationships the model inferred.",
  },
  {
    viz: RadarViz,
    title: "Bug radar",
    text: "Findings ranked by severity, each with an exact file:line, the real source lines around it and a suggested fix. Findings that cite files outside the repo are dropped.",
  },
  {
    viz: TourViz,
    title: "Guided tour",
    text: "5–7 steps from the README to the entry point, the core logic, the data layer and a concrete first contribution. The map pans to each module as you go.",
  },
];

const STEPS = [
  { title: "Fetch", text: "Reads the file tree and picks about 28 high-signal files: manifests, README, entry points, routes, the data layer." },
  { title: "Parse", text: "Extracts imports for TS/JS, Python, Go, Rust, JVM languages and Ruby into a file-level dependency graph." },
  { title: "Synthesize", text: "A model groups files into modules, flags issues and writes the tour, as JSON checked against a schema." },
  { title: "Ground", text: "Every path, link and line number is checked against the repo. Code you see is always read from the real file." },
];

const READOUTS = [
  { value: "28", unit: "files", label: "Read per analysis" },
  { value: "150", unit: "KB", label: "Source budget" },
  { value: "04", unit: "passes", label: "Fetch → ground" },
];

export default function Home() {
  const stats = getDemoStats();
  const zustand = stats.find((d) => d.slug === "zustand");

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <SiteHeader overlay />

      <main className="flex-1">
        {/* ---------------- Hero: particle terrain + HUD ---------------- */}
        <section className="relative flex min-h-[100svh] flex-col overflow-hidden pt-12 lg:min-h-[max(100svh,760px)]">
          {/* Elevation axis, left edge */}
          <div aria-hidden className="hud pointer-events-none absolute inset-y-12 left-0 z-10 hidden w-14 flex-col justify-between border-r border-line py-6 pl-3 text-[9px] text-dim md:flex">
            {[4000, 3000, 2000, 1000, 0].map((v) => (
              <span key={v} className="flex items-center gap-1">
                <span className="h-px w-2 bg-line-strong" />
                {String(v).padStart(4, "0")}
              </span>
            ))}
          </div>

          <div className="mx-auto grid w-full max-w-[1400px] flex-1 gap-10 px-4 pt-10 sm:px-6 md:pl-20 lg:grid-cols-[minmax(0,1fr)_380px] lg:pt-[9vh]">
            <div className="relative z-10 max-w-[640px]">
              <div className="resolve hud mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted" style={{ ["--i" as string]: 0 }}>
                <span className="border border-line-strong px-1.5 py-0.5 text-fg">[01] Analyze</span>
                <span>Public GitHub repos</span>
                <span className="text-dim">·</span>
                <span>30–120 s</span>
              </div>
              <h1 className="text-[clamp(2.6rem,6.4vw,5.6rem)] font-light leading-[0.94] tracking-[-0.045em]">
                <span className="resolve block" style={{ ["--i" as string]: 1 }}>
                  Understand any
                </span>
                <span className="resolve block" style={{ ["--i" as string]: 2 }}>
                  codebase in
                </span>
                <span className="resolve block text-muted" style={{ ["--i" as string]: 3 }}>
                  under a minute.
                </span>
              </h1>
              <p className="resolve mt-6 max-w-md text-[14px] leading-relaxed text-muted" style={{ ["--i" as string]: 4 }}>
                Paste a public GitHub repo. Get an interactive architecture map, a bug radar with exact file:line references,
                and a guided tour for your first contribution.
              </p>
              <div className="resolve mt-8 max-w-[560px]" style={{ ["--i" as string]: 5 }}>
                <AnalyzeForm />
              </div>
            </div>

            {/* Terrain: a block of its own on phones, the whole hero backdrop from lg up */}
            <div className="relative -mx-4 h-[46svh] min-h-[300px] sm:-mx-6 lg:absolute lg:inset-0 lg:m-0 lg:h-auto">
              <Terrain focusX={0.6} className="absolute inset-0" />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black to-transparent" />
            </div>

            <DemoPicks
              stats={stats}
              slugs={["axios", "gin", "flask", "ghost-circuit"]}
              className="resolve relative z-10 self-start border border-line bg-black/80 p-3 backdrop-blur-sm max-lg:-mt-6 lg:mt-1"
            />
          </div>

          {/* Bottom readouts */}
          <div className="relative z-10 mx-auto hidden w-full max-w-[1400px] grid-cols-3 gap-6 px-6 pb-8 md:grid md:pl-20">
            {READOUTS.map((r) => (
              <div key={r.label} className="border-t border-line-strong pt-3">
                <div className="flex items-baseline gap-2">
                  <span className="font-pixel text-[44px] leading-none">{r.value}</span>
                  <span className="hud text-muted">{r.unit}</span>
                </div>
                <div className="hud mt-1 text-dim">{r.label}</div>
              </div>
            ))}
          </div>
        </section>

        {/* ---------------- Demo gallery ---------------- */}
        <section id="demos" className="scroll-mt-16 border-t border-line px-4 py-24 sm:px-6">
          <div className="mx-auto max-w-[1400px] md:pl-14">
            <SectionLabel index={2} title="Demos" aside={`${stats.length} repos · instant · no key`} />
            <DemoGallery stats={stats} />
          </div>
        </section>

        {/* ---------------- What you get ---------------- */}
        <section className="border-t border-line px-4 py-24 sm:px-6">
          <div className="mx-auto max-w-[1400px] md:pl-14">
            <SectionLabel index={3} title="Output" aside="Three views, one analysis" />
            <div className="grid grid-cols-1 border-l border-t border-line md:grid-cols-3">
              {FEATURES.map(({ viz: Viz, title, text }, i) => (
                <div key={title} className="border-b border-r border-line p-6">
                  <div className="hud flex items-center justify-between text-dim">
                    <span>{pad2(i + 1)}</span>
                    <span>View</span>
                  </div>
                  <div className="my-6 opacity-90">
                    <Viz />
                  </div>
                  <h2 className="text-[22px] font-light tracking-[-0.02em]">{title}</h2>
                  <p className="mt-2 text-[13px] leading-relaxed text-muted">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ---------------- Screenshot ---------------- */}
        <section className="px-4 pb-24 sm:px-6">
          <figure className="mx-auto max-w-[1400px] md:pl-14">
            <figcaption className="hud mb-3 flex flex-wrap items-center justify-between gap-2 text-dim">
              <span>
                <span className="text-fg">Fig.01</span> / Workspace / pmndrs/zustand
              </span>
              {zustand && (
                <span>
                  {pad2(zustand.modules)} modules · {pad2(zustand.links)} links · {pad2(zustand.verifiedLinks)} verified ·{" "}
                  <span className="text-signal-400">{pad2(zustand.findings)} findings</span>
                </span>
              )}
            </figcaption>
            <Link href="/analyze?demo=zustand" className="brackets group relative block p-2 [--bk-s:14px]">
              <div className="overflow-hidden border border-line transition group-hover:border-line-strong">
                <Image
                  src={shot}
                  alt="RepoLens workspace showing the architecture map of pmndrs/zustand, with module cards, import-verified links and the inspector panel"
                  placeholder="blur"
                  sizes="(min-width: 1440px) 1340px, 100vw"
                  className="h-auto w-full"
                />
              </div>
              <span className="hud absolute bottom-6 right-6 flex items-center gap-1.5 bg-white px-2.5 py-1.5 text-black opacity-0 transition group-hover:opacity-100">
                Open live <ArrowUpRight size={12} />
              </span>
            </Link>
          </figure>
        </section>

        {/* ---------------- Pipeline ---------------- */}
        <section className="border-t border-line px-4 py-24 sm:px-6">
          <div className="mx-auto max-w-[1400px] md:pl-14">
            <SectionLabel index={4} title="Pipeline" aside="Model output, checked against the repo" />
            <div className="grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
              <div>
                <h2 className="max-w-md text-[clamp(1.8rem,3.2vw,2.6rem)] font-light leading-[1.05] tracking-[-0.03em]">
                  The model writes the map. The repo checks it.
                </h2>
                <p className="mt-4 max-w-md text-[14px] leading-relaxed text-muted">
                  RepoLens then verifies every claim it can against the code, and shows you which parts it could verify.
                </p>
                <Link href="/how-it-works" className="hud mt-8 inline-flex items-center gap-2 border-b border-white pb-1 text-fg hover:text-muted">
                  Read the details <ArrowRight size={12} />
                </Link>
              </div>
              <ol className="grid grid-cols-1 border-l border-t border-line sm:grid-cols-2">
                {STEPS.map((s, i) => (
                  <li key={s.title} className="border-b border-r border-line p-5">
                    <div className="flex items-baseline justify-between">
                      <span className="font-pixel text-[28px] leading-none">{pad2(i + 1)}</span>
                      <span className="hud text-dim">Pass</span>
                    </div>
                    <h3 className="mt-5 text-[17px] font-normal">{s.title}</h3>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{s.text}</p>
                  </li>
                ))}
              </ol>
            </div>
            <div className="mt-16 border border-line p-5 sm:p-6">
              <SelectionChart stats={stats} />
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
