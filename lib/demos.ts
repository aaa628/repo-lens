export const DEMO_GROUPS = ["Web frameworks", "Libraries", "Full apps"] as const;
export type DemoGroup = (typeof DEMO_GROUPS)[number];
export type DemoEntry = { slug: string; repo: string; blurb: string; group: DemoGroup };

/**
 * Pre-computed analyses served from /public/demos/<slug>.json — zero wait, no API key needed.
 * Listed by group, most-starred first within each group; pages render them in this order.
 */
export const DEMOS: DemoEntry[] = [
  { slug: "gin", repo: "gin-gonic/gin", blurb: "Fast HTTP router", group: "Web frameworks" },
  { slug: "flask", repo: "pallets/flask", blurb: "Micro framework", group: "Web frameworks" },
  { slug: "express", repo: "expressjs/express", blurb: "Minimalist framework", group: "Web frameworks" },
  { slug: "fastify", repo: "fastify/fastify", blurb: "Low-overhead server", group: "Web frameworks" },
  { slug: "koa", repo: "koajs/koa", blurb: "Async middleware", group: "Web frameworks" },
  { slug: "echo", repo: "labstack/echo", blurb: "Minimalist framework", group: "Web frameworks" },
  { slug: "sinatra", repo: "sinatra/sinatra", blurb: "Web DSL", group: "Web frameworks" },
  { slug: "axios", repo: "axios/axios", blurb: "HTTP client", group: "Libraries" },
  { slug: "zustand", repo: "pmndrs/zustand", blurb: "React state", group: "Libraries" },
  { slug: "requests", repo: "psf/requests", blurb: "HTTP for humans", group: "Libraries" },
  { slug: "click", repo: "pallets/click", blurb: "CLI toolkit", group: "Libraries" },
  { slug: "ky", repo: "sindresorhus/ky", blurb: "Fetch-based client", group: "Libraries" },
  { slug: "taxonomy", repo: "shadcn-ui/taxonomy", blurb: "Next.js app", group: "Full apps" },
  { slug: "ghost-circuit", repo: "aaa628/ghost-circuit-", blurb: "Reddit racing game", group: "Full apps" },
  { slug: "flare-ai", repo: "aaa628/flare-ai", blurb: "NASA fire data", group: "Full apps" },
];
