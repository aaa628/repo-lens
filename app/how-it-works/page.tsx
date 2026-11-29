import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader, SOURCE_URL } from "@/components/Site";
import { pad2 } from "@/lib/ui";

export const metadata: Metadata = {
  title: "How it works",
  description: "How RepoLens picks files, parses imports, asks a model for an architecture map, and checks the answer against the repo.",
};

const STAGES = [
  {
    title: "Fetch",
    body: [
      "Two GitHub API calls get the repo's metadata and its full file tree. Lockfiles, build output, binaries, vendored code and generated files are dropped. Tests are skipped unless the repo has almost nothing else.",
      "Every remaining file gets a score: manifests, the README, entry points, API routes, data-layer files and core source score highest. RepoLens first takes the best file from each area of the codebase, then fills the rest by score, up to about 28 files and 150 KB. Caps per folder keep one big directory (or examples/) from crowding out the rest.",
    ],
  },
  {
    title: "Parse imports",
    body: [
      "A static parser reads imports and exports in TypeScript, JavaScript, Vue, Svelte, Astro, Python, Go, Rust, Java, Kotlin, Scala and Ruby. Imports are resolved against the full tree, so a link to a file RepoLens didn't download still counts. Stylesheets and images are ignored.",
    ],
  },
  {
    title: "Synthesize",
    body: [
      "The model receives the directory outline, the import graph, exported symbols, the top external packages and the selected files with line numbers. It must answer with JSON that matches a fixed schema: 5–12 modules, the links between them, up to about 8 findings, and a 5–7 step tour. Claude is the default model; OpenAI, Gemini or any OpenAI-compatible API (such as NVIDIA's) can be used instead.",
    ],
  },
  {
    title: "Ground",
    body: [
      "The answer is not taken at face value. Paths that don't exist in the repo are dropped. A link between two modules is marked import-verified when the parser found an import between their files, and import links the model missed are added. A finding must cite a real file; its line number is checked against the downloaded file, and the code shown next to it is read from that file, not copied from the model.",
    ],
  },
];

function Section({ index, title, children }: { index: number; title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-3 border-t border-line py-10 md:grid-cols-[12rem_1fr]">
      <h2 className="hud flex gap-3 text-muted">
        <span className="text-fg">[{pad2(index)}]</span>
        {title}
      </h2>
      <div className="space-y-3 text-[14px] leading-relaxed text-muted">{children}</div>
    </section>
  );
}

export default function HowItWorks() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="stipple flex-1 px-4 sm:px-6">
        <div className="mx-auto w-full max-w-[1100px] py-16 sm:py-24">
          <p className="hud text-muted">
            <span className="border border-line-strong px-1.5 py-0.5 text-fg">Docs</span> <span className="ml-2">How it works</span>
          </p>
          <h1 className="mt-6 max-w-3xl text-[clamp(2.2rem,5vw,4rem)] font-light leading-[1] tracking-[-0.04em]">
            A model writes the map. <span className="text-muted">The repo checks it.</span>
          </h1>
          <p className="mt-6 max-w-2xl text-[15px] leading-relaxed text-muted">
            RepoLens reads a repository the way a new teammate would: manifest and README first, then the entry points,
            the API surface and the data layer. Each analysis runs in four stages, and you can watch them as they happen.
          </p>

          <ol className="mt-14 grid border-l border-t border-line bg-black md:grid-cols-2">
            {STAGES.map((s, i) => (
              <li key={s.title} className="border-b border-r border-line p-6">
                <div className="flex items-baseline justify-between">
                  <span className="font-pixel text-[36px] leading-none">{pad2(i + 1)}</span>
                  <span className="hud text-dim">Stage</span>
                </div>
                <h2 className="mt-6 text-[20px] font-light tracking-[-0.01em]">{s.title}</h2>
                {s.body.map((p) => (
                  <p key={p.slice(0, 24)} className="mt-2 text-[13.5px] leading-relaxed text-muted">
                    {p}
                  </p>
                ))}
              </li>
            ))}
          </ol>

          <div className="mt-16 bg-black">
            <Section index={5} title="Reading the results">
              <p>
                <span className="text-fg">Solid links</span> are import-verified and carry a check mark in the inspector.{" "}
                <span className="text-fg">Dashed links</span> are runtime relationships the model inferred from the code,
                such as an HTTP call or a database write. Exports to Markdown and Mermaid keep the difference: solid arrows
                are verified, dotted arrows inferred.
              </p>
              <p>
                Each finding says whether its line reference was verified. Treat findings as leads, not verdicts: they are
                model output, checked only for where they point, not for whether they are right. Findings are the only
                thing drawn in <span className="text-signal-400">red</span>.
              </p>
            </Section>

            <Section index={6} title="Limits">
              <ul className="space-y-2">
                {[
                  "Public repositories only.",
                  "About 28 files are read, so a very large repo gets a partial view. The directory outline and module file counts still cover the whole tree.",
                  "An analysis takes 30–120 seconds. Results are cached for an hour, so opening the same repo again is instant.",
                  "Each visitor can start 5 new analyses an hour. Cached results and the demos don't count.",
                  "Without a GitHub token the server gets 60 GitHub API requests an hour, about 30 analyses.",
                ].map((t) => (
                  <li key={t} className="flex gap-3">
                    <span className="mt-[0.6em] size-1 shrink-0 rounded-full bg-white/60" />
                    {t}
                  </li>
                ))}
              </ul>
            </Section>

            <Section index={7} title="What leaves your browser">
              <p>
                Your browser sends the repo URL to the RepoLens server. The server downloads the files from GitHub and sends
                the selected files to the model provider the site is set up with (Anthropic, OpenAI or Google). The result is kept in server memory for up
                to an hour; it is not written to a database. The instant demos are static files and make no model calls.
              </p>
            </Section>

            <Section index={8} title="Run your own">
              <p>
                RepoLens is a standard Next.js app.{" "}
                <a href={SOURCE_URL} target="_blank" rel="noreferrer" className="text-fg underline underline-offset-4 hover:text-muted">
                  Get the source
                </a>
                , add an <code className="font-mono text-[13px] text-fg">ANTHROPIC_API_KEY</code> (and ideally a{" "}
                <code className="font-mono text-[13px] text-fg">GITHUB_TOKEN</code>) to <code className="font-mono text-[13px] text-fg">.env.local</code>,
                then run <code className="font-mono text-[13px] text-fg">npm install</code> and{" "}
                <code className="font-mono text-[13px] text-fg">npm run dev</code>. It deploys to Vercel or Netlify as is.
              </p>
            </Section>
          </div>

          <div className="mt-12 flex flex-wrap gap-3">
            <Link href="/" className="hud bg-white px-4 py-3 text-black transition hover:bg-neutral-300">
              Analyze a repo
            </Link>
            <Link href="/analyze?demo=zustand" className="hud border border-line-strong bg-black px-4 py-3 text-muted transition hover:border-white hover:text-fg">
              Open a demo
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
