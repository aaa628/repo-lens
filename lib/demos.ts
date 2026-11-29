export type DemoEntry = { slug: string; repo: string; blurb: string };

/** Pre-computed analyses served from /public/demos/<slug>.json — zero wait, no API key needed. */
export const DEMOS: DemoEntry[] = [
  { slug: "zustand", repo: "pmndrs/zustand", blurb: "React state library" },
  { slug: "express", repo: "expressjs/express", blurb: "Node web framework" },
  { slug: "taxonomy", repo: "shadcn-ui/taxonomy", blurb: "Full-stack Next.js app" },
  { slug: "ghost-circuit", repo: "aaa628/ghost-circuit-", blurb: "Reddit racing game" },
  { slug: "flare-ai", repo: "aaa628/flare-ai", blurb: "NASA fire-data explorer" },
  { slug: "axios", repo: "axios/axios", blurb: "HTTP client" },
  { slug: "koa", repo: "koajs/koa", blurb: "Node middleware framework" },
  { slug: "fastify", repo: "fastify/fastify", blurb: "Fast Node web framework" },
  { slug: "ky", repo: "sindresorhus/ky", blurb: "Fetch-based HTTP client" },
  { slug: "flask", repo: "pallets/flask", blurb: "Python web framework" },
  { slug: "requests", repo: "psf/requests", blurb: "Python HTTP library" },
  { slug: "click", repo: "pallets/click", blurb: "Python CLI toolkit" },
  { slug: "gin", repo: "gin-gonic/gin", blurb: "Go web framework" },
  { slug: "echo", repo: "labstack/echo", blurb: "Go web framework" },
  { slug: "sinatra", repo: "sinatra/sinatra", blurb: "Ruby web DSL" },
];
