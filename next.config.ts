import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // shiki ships WASM + many grammar chunks; keep it out of the server bundle analysis.
  serverExternalPackages: ["shiki"],
  // Old deep links (/?demo=zustand, /?repo=owner/name) now live on /analyze; the query is passed through.
  // Old links: /?repo= moved to /analyze; /?demo=<slug> and /analyze?demo=<slug> are now prebuilt /demo/<slug> pages.
  redirects: async () => [
    { source: "/", has: [{ type: "query", key: "repo" }], destination: "/analyze", permanent: false },
    ...["/", "/analyze"].map((source) => ({
      source,
      has: [{ type: "query" as const, key: "demo", value: "(?<slug>[a-z0-9-]+)" }],
      destination: "/demo/:slug",
      permanent: false,
    })),
  ],
};

export default nextConfig;
