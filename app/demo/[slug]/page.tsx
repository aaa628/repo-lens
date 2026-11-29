import { readFileSync } from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import Workspace from "@/components/Workspace";
import { DEMOS } from "@/lib/demos";
import type { AnalysisResult } from "@/lib/types";

type Props = { params: Promise<{ slug: string }> };

// Every demo is prebuilt at build time with its analysis baked in: served from the CDN, no function
// cold start and no client-side JSON fetch, so clicking a demo card opens it at once.
export const dynamicParams = false;
export const generateStaticParams = () => DEMOS.map((d) => ({ slug: d.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return { title: DEMOS.find((d) => d.slug === slug)?.repo };
}

export default async function DemoPage({ params }: Props) {
  const { slug } = await params;
  const data = JSON.parse(readFileSync(path.join(process.cwd(), "public/demos", `${slug}.json`), "utf8")) as AnalysisResult;
  return <Workspace data={data} isDemo />;
}
