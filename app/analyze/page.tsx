import type { Metadata } from "next";
import { redirect } from "next/navigation";
import RepoLens from "@/components/RepoLens";
import { parseRepoUrl } from "@/lib/github";

type Props = { searchParams: Promise<{ repo?: string }> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { repo } = await searchParams;
  return { title: repo ?? "Analyze" };
}

export default async function AnalyzePage({ searchParams }: Props) {
  const { repo } = await searchParams;
  if (!repo) redirect("/");
  // The home form submits whatever was pasted; canonicalize it to owner/name. Unparseable input reaches the API, which explains.
  const ref = typeof repo === "string" ? parseRepoUrl(repo) : null;
  if (ref && repo !== `${ref.owner}/${ref.repo}`) redirect(`/analyze?repo=${ref.owner}/${ref.repo}`);
  return <RepoLens repo={repo} />;
}
