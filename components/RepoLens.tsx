"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { STAGES, type AnalysisResult, type ProgressEvent } from "@/lib/types";
import AnalyzeForm from "./AnalyzeForm";
import { DemoLinks, SiteHeader } from "./Site";
import Terrain from "./Terrain";
import { pad2 } from "@/lib/ui";
import Workspace from "./Workspace";

type Phase =
  | { kind: "loading"; events: ProgressEvent[]; startedAt: number }
  | { kind: "workspace"; data: AnalysisResult }
  | { kind: "error"; message: string };

/** POSTs to /api/analyze and consumes the SSE stream until a result or error frame arrives. */
async function streamAnalysis(url: string, onProgress: (e: ProgressEvent) => void, signal: AbortSignal) {
  const res = await fetch("/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
    signal,
  });
  if (!res.ok || !res.body) throw new Error(`Server error ${res.status}`);

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read().catch((e) => {
      if (signal.aborted) throw e;
      // Browsers report a cut stream as a bare "network error"; the usual cause is the host's time limit.
      throw new Error("The server stopped responding before the analysis finished, usually because it hit the host's time limit (5 minutes on Vercel's free plan). Try again, or try a smaller repo.");
    });
    if (done) break;
    buf += value;
    let idx: number;
    while ((idx = buf.indexOf("\n\n")) !== -1) {
      const frame = buf.slice(0, idx);
      buf = buf.slice(idx + 2);
      let event = "message";
      let data = "";
      for (const line of frame.split("\n")) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) data += line.slice(5).trim();
      }
      if (!data) continue; // comment / keep-alive
      const payload = JSON.parse(data);
      if (event === "progress") onProgress(payload as ProgressEvent);
      else if (event === "result") return payload as AnalysisResult;
      else if (event === "error") throw new Error((payload as { message: string }).message);
    }
  }
  throw new Error("The connection closed before the analysis finished. Please try again.");
}

async function loadDemo(slug: string, signal: AbortSignal) {
  const res = await fetch(`/demos/${slug}.json`, { signal });
  if (!res.ok) throw new Error("Demo not found");
  return (await res.json()) as AnalysisResult;
}

/** Shows a precomputed demo (`demo` slug) or streams a live analysis of `repo` (owner/name). */
export default function RepoLens({ repo, demo }: { repo?: string; demo?: string }) {
  const [phase, setPhase] = useState<Phase>({ kind: "loading", events: [], startedAt: Date.now() });

  useEffect(() => {
    const ctrl = new AbortController();
    setPhase({ kind: "loading", events: [], startedAt: Date.now() });
    const onProgress = (e: ProgressEvent) => setPhase((p) => (p.kind === "loading" ? { ...p, events: [...p.events, e] } : p));
    (demo ? loadDemo(demo, ctrl.signal) : streamAnalysis(`https://github.com/${repo}`, onProgress, ctrl.signal)).then(
      (data) => setPhase({ kind: "workspace", data }),
      (e) => !ctrl.signal.aborted && setPhase({ kind: "error", message: e instanceof Error ? e.message : "Analysis failed" }),
    );
    return () => ctrl.abort();
  }, [repo, demo]);

  if (phase.kind === "workspace") return <Workspace data={phase.data} isDemo={!!demo} />;

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      {phase.kind === "loading" ? (
        <main className="relative flex flex-1 flex-col justify-end overflow-hidden">
          <Terrain mode="scan" seed={demo ? 11 : 3} className="absolute inset-0" />
          <div className="relative mx-auto w-full max-w-[1400px] px-4 pb-8 pt-16 sm:px-6">
            <ProgressCard repo={demo ?? repo ?? ""} events={phase.events} startedAt={phase.startedAt} />
          </div>
        </main>
      ) : (
        <main className="stipple flex flex-1 items-center justify-center px-4 py-16">
          <div className="w-full max-w-2xl bg-black">
            <div className="border border-signal-500/50">
              <div className="hud flex items-center justify-between border-b border-signal-500/30 bg-signal-500/10 px-4 py-2 text-signal-300">
                <span className="flex items-center gap-2">
                  <span className="blink size-1.5 bg-signal-500" /> Analysis failed
                </span>
                <span>Err</span>
              </div>
              <div className="p-5">
                <h1 className="text-2xl font-light tracking-[-0.02em]">
                  Couldn&apos;t analyze <span className="font-mono text-[0.8em] text-fg">{repo ?? demo}</span>
                </h1>
                <p role="alert" className="mt-3 text-[13px] leading-relaxed text-signal-200/90">
                  {phase.message}
                </p>
              </div>
            </div>
            <div className="mt-8">
              <AnalyzeForm />
            </div>
            <div className="mt-10">
              <DemoLinks />
            </div>
          </div>
        </main>
      )}
    </div>
  );
}

function ProgressCard({ repo, events, startedAt }: { repo: string; events: ProgressEvent[]; startedAt: number }) {
  const [now, setNow] = useState(startedAt);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, []);

  const latest = new Map<string, ProgressEvent>();
  for (const e of events) latest.set(e.stage, e);
  const activeIdx = STAGES.findIndex((s) => latest.get(s.id)?.status !== "done");
  const elapsed = (Math.max(0, now - startedAt) / 1000).toFixed(1);
  const doneCount = STAGES.filter((s) => latest.get(s.id)?.status === "done").length;

  return (
    <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] md:items-end">
      <div>
        <div className="hud flex items-center gap-2 text-muted">
          <span className="blink size-1.5 bg-white" /> Scanning
        </div>
        <div className="mt-2 break-all font-mono text-[clamp(1.1rem,2.4vw,1.6rem)] text-fg">{repo}</div>
        <div className="mt-6 flex items-baseline gap-3">
          <span className="font-pixel text-[clamp(56px,9vw,104px)] leading-none tabular-nums">{elapsed}</span>
          <span className="hud text-muted">sec elapsed</span>
        </div>
      </div>

      <div className="border border-line-strong bg-black/85 backdrop-blur-sm">
        <div className="hud flex items-center justify-between border-b border-line px-4 py-2 text-dim">
          <span>
            <span className="text-fg">Pipeline</span> / {pad2(doneCount)} of {pad2(STAGES.length)}
          </span>
          <Link href="/" className="flex items-center gap-1 transition hover:text-fg" aria-label="Cancel">
            Cancel <X size={12} />
          </Link>
        </div>
        <ol>
          {STAGES.map((s, i) => {
            const ev = latest.get(s.id);
            const done = ev?.status === "done";
            const active = i === activeIdx;
            return (
              <li key={s.id} className={`relative flex items-start gap-3 overflow-hidden border-b border-line px-4 py-2.5 last:border-b-0 ${active ? "bg-white/[0.04]" : ""}`}>
                {active && <span className="scanline pointer-events-none absolute inset-x-0 top-0 h-6 bg-gradient-to-b from-transparent via-white/[0.06] to-transparent" />}
                <span className={`hud w-7 shrink-0 pt-px ${done || active ? "text-fg" : "text-dim"}`}>{pad2(i + 1)}</span>
                <div className="min-w-0 flex-1">
                  <div className={`text-[13px] ${done || active ? "text-fg" : "text-dim"}`}>
                    {ev ? ev.message.replace(/…$/, active ? "…" : "") : s.label}
                  </div>
                  {ev?.detail && <div className="truncate font-mono text-[11px] text-dim">{ev.detail}</div>}
                </div>
                <span className={`hud shrink-0 pt-px ${done ? "text-fg" : active ? "blink text-fg" : "text-dim"}`}>
                  {done ? "OK" : active ? "RUN" : "—"}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
