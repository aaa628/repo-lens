import { readFileSync } from "node:fs";
import path from "node:path";
import { DEMOS, type DemoEntry } from "./demos";
import type { AnalysisResult } from "./types";

export type DemoStats = DemoEntry & {
  totalFiles: number;
  analyzedFiles: number;
  kb: number;
  modules: number;
  links: number;
  verifiedLinks: number;
  findings: number;
  language: string;
  stars: number;
};

/**
 * Server-only: reads the precomputed demo analyses so marketing pages can show real numbers.
 * The pages that call this are static, so it runs at build time and ships no JSON to the client.
 */
export function getDemoStats(): DemoStats[] {
  return DEMOS.map((d) => {
    const a = JSON.parse(readFileSync(path.join(process.cwd(), "public/demos", `${d.slug}.json`), "utf8")) as AnalysisResult;
    return {
      ...d,
      totalFiles: a.stats.totalFiles,
      analyzedFiles: a.stats.analyzedFiles,
      kb: Math.round(a.stats.analyzedBytes / 1024),
      modules: a.nodes.length,
      links: a.edges.length,
      verifiedLinks: a.edges.filter((e) => e.grounded).length,
      findings: a.bugs.length,
      language: a.repoMeta.primaryLanguage,
      stars: a.repoMeta.stars,
    };
  });
}
