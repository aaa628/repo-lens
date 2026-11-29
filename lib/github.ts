/**
 * Stage 1 — GitHub ingestion & smart pruning.
 *
 * Fetches repo metadata + the full recursive tree, filters out noise, scores every remaining
 * file by how much architectural signal it is likely to carry, and downloads the top files
 * concurrently under a total byte budget.
 */

export class GitHubError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "GitHubError";
  }
}

export type RepoRef = { owner: string; repo: string };

export type TreeEntry = { path: string; size: number };

export type RepoInfo = {
  owner: string;
  name: string;
  description: string;
  stars: number;
  primaryLanguage: string;
  topics: string[];
  htmlUrl: string;
  defaultBranch: string;
};

export type FetchedFile = {
  path: string;
  content: string;
  /** Size of the original file in bytes (before any truncation). */
  size: number;
  truncated: boolean;
};

const MAX_FILES = 28;
const MAX_TOTAL_BYTES = 150_000;
const MAX_FILE_BYTES = 24_000;
const MAX_PER_DIR = 6;
/** Flat packages keep their substance in one folder (lib/, src/requests/, fastapi/, a Go root). */
const MAX_PER_CORE_DIR = 8;
const MAX_PER_AREA = 8;
const MAX_PER_TOP = 13;
/** When src/ (or lib/, crates/…) is the whole codebase, its source may take most of the slots. */
const MAX_PER_TOP_CORE = 20;
const MAX_PER_LOW_VALUE_AREA = 3;
const FETCH_CONCURRENCY = 8;

/* ------------------------------------------------------------------ */
/* URL parsing                                                          */
/* ------------------------------------------------------------------ */

export function parseRepoUrl(input: string): RepoRef | null {
  const s = input.trim().replace(/\.git$/, "").replace(/\/+$/, "");
  // owner/repo shorthand
  const short = s.match(/^([A-Za-z0-9-_.]+)\/([A-Za-z0-9-_.]+)$/);
  if (short) return { owner: short[1], repo: short[2] };
  const m = s.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([A-Za-z0-9-_.]+)\/([A-Za-z0-9-_.]+)(?:[/?#].*)?$/i);
  if (!m) return null;
  return { owner: m[1], repo: m[2].replace(/\.git$/, "") };
}

/* ------------------------------------------------------------------ */
/* REST helpers                                                         */
/* ------------------------------------------------------------------ */

function headers(): HeadersInit {
  const h: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "RepoLens",
  };
  if (process.env.GITHUB_TOKEN) h.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return h;
}

async function gh<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`https://api.github.com${path}`, { headers: headers(), signal, cache: "no-store" });
  if (res.ok) return (await res.json()) as T;

  if (res.status === 404) {
    throw new GitHubError("Repository not found. Check the URL — private repos aren't supported.", 404);
  }
  if ((res.status === 403 || res.status === 429) && res.headers.get("x-ratelimit-remaining") === "0") {
    const reset = Number(res.headers.get("x-ratelimit-reset") ?? 0) * 1000;
    const mins = reset ? Math.max(1, Math.ceil((reset - Date.now()) / 60_000)) : null;
    throw new GitHubError(
      `GitHub API rate limit reached${mins ? ` (resets in ~${mins} min)` : ""}. ` +
        (process.env.GITHUB_TOKEN ? "" : "Set GITHUB_TOKEN to raise the limit to 5,000 requests/hour."),
      429,
    );
  }
  let detail = "";
  try {
    detail = ((await res.json()) as { message?: string }).message ?? "";
  } catch {}
  throw new GitHubError(`GitHub API error ${res.status}${detail ? `: ${detail}` : ""}`, res.status);
}

export async function fetchRepoInfo({ owner, repo }: RepoRef, signal?: AbortSignal): Promise<RepoInfo> {
  const r = await gh<{
    name: string;
    owner: { login: string };
    description: string | null;
    stargazers_count: number;
    language: string | null;
    topics?: string[];
    html_url: string;
    default_branch: string;
    private: boolean;
  }>(`/repos/${owner}/${repo}`, signal);
  return {
    owner: r.owner.login,
    name: r.name,
    description: r.description ?? "",
    stars: r.stargazers_count,
    primaryLanguage: r.language ?? "Unknown",
    topics: r.topics ?? [],
    htmlUrl: r.html_url,
    defaultBranch: r.default_branch,
  };
}

export async function fetchTree(
  { owner, repo }: RepoRef,
  branch: string,
  signal?: AbortSignal,
): Promise<{ entries: TreeEntry[]; truncated: boolean }> {
  const t = await gh<{ tree: { path: string; type: string; size?: number }[]; truncated: boolean }>(
    `/repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
    signal,
  );
  return {
    entries: t.tree.filter((e) => e.type === "blob").map((e) => ({ path: e.path, size: e.size ?? 0 })),
    truncated: t.truncated,
  };
}

/* ------------------------------------------------------------------ */
/* Noise filtering                                                      */
/* ------------------------------------------------------------------ */

const NOISE_DIRS = new Set([
  "node_modules", ".git", "dist", "build", "out", ".next", ".nuxt", ".svelte-kit", ".output", "coverage",
  "vendor", "__pycache__", ".venv", "venv", "env", "target", "bin", "obj", ".idea", ".vscode", ".turbo",
  ".cache", ".parcel-cache", "__snapshots__", ".yarn", ".pnpm-store", "bower_components", ".gradle",
  ".husky", ".changeset", "storybook-static", ".docusaurus", "site-packages", ".mypy_cache", ".pytest_cache",
  ".tox", "Pods", "DerivedData",
]);

const LOCKFILES = new Set([
  "package-lock.json", "yarn.lock", "pnpm-lock.yaml", "bun.lockb", "bun.lock", "Cargo.lock", "poetry.lock",
  "Gemfile.lock", "composer.lock", "go.sum", "uv.lock", "Pipfile.lock", "flake.lock", "mix.lock", "pubspec.lock",
  "npm-shrinkwrap.json", ".DS_Store", "Thumbs.db", ".gitkeep", ".keep",
]);

const BINARY_EXT = new Set([
  "png", "jpg", "jpeg", "gif", "svg", "ico", "webp", "avif", "bmp", "tiff", "psd", "woff", "woff2", "ttf",
  "eot", "otf", "mp4", "mp3", "wav", "webm", "mov", "ogg", "flac", "zip", "gz", "tgz", "tar", "rar", "7z",
  "exe", "dll", "so", "dylib", "wasm", "pdf", "jar", "class", "pyc", "pyo", "o", "a", "lib", "bin", "dat",
  "db", "sqlite", "sqlite3", "parquet", "pkl", "npy", "onnx", "pt", "h5", "keras", "ckpt", "safetensors",
  "lockb", "snap", "map", "ipynb",
]);

/** Languages whose big source files are usually hand-written rather than bundled output. */
const LARGE_SOURCE_EXT = new Set(["py", "go", "rs", "java", "kt", "scala", "rb", "php", "cs", "swift", "c", "cc", "cpp"]);

const TEST_RE = /(^|\/)(__tests__|__mocks__|tests?|spec|e2e|cypress|playwright|testdata|_?fixtures?|[\w.]+[-_](tests?|specs?)|tests?[-_][\w.-]+)(\/|$)|\.(test|spec|e2e)\.[a-z]+$|_test\.go$|(^|\/)test_[^/]+\.py$|_spec\.rb$/i;

function ext(path: string): string {
  const base = path.split("/").pop() ?? "";
  const i = base.lastIndexOf(".");
  return i > 0 ? base.slice(i + 1).toLowerCase() : "";
}

export function isNoise(path: string, size: number): boolean {
  const parts = path.split("/");
  const base = parts[parts.length - 1];
  if (parts.slice(0, -1).some((p) => NOISE_DIRS.has(p))) return true;
  if (LOCKFILES.has(base)) return true;
  if (BINARY_EXT.has(ext(path))) return true;
  if (/\.min\.(js|css)$/.test(base) || /\.(bundle|chunk)\.js$/.test(base)) return true;
  // Almost certainly generated, except hand-written core modules in languages without a bundling
  // step (FastAPI's routing.py is ~280 KB). Only the first MAX_FILE_BYTES are fetched either way.
  if (size > (LARGE_SOURCE_EXT.has(ext(path)) ? 400_000 : 250_000)) return true;
  return false;
}

export function isTest(path: string): boolean {
  return TEST_RE.test(path);
}

/* ------------------------------------------------------------------ */
/* Signal scoring                                                       */
/* ------------------------------------------------------------------ */

const SOURCE_EXT = new Set([
  "ts", "tsx", "js", "jsx", "mjs", "cjs", "mts", "cts", "py", "go", "rs", "java", "kt", "kts", "scala", "rb",
  "php", "cs", "swift", "vue", "svelte", "astro", "ex", "exs", "dart", "c", "cc", "cpp", "h", "hpp", "lua",
  "zig", "sql", "prisma", "graphql", "gql", "proto",
]);

const ROOT_MANIFESTS = new Set([
  "package.json", "pyproject.toml", "setup.py", "setup.cfg", "requirements.txt", "go.mod", "Cargo.toml",
  "pom.xml", "build.gradle", "build.gradle.kts", "Gemfile", "composer.json", "mix.exs", "pubspec.yaml",
  "deno.json", "Pipfile",
]);

const ENTRY_NAMES = /^(index|main|app|server|cli|__main__|__init__|mod|lib|manage|wsgi|asgi|program|bootstrap|entry|root|layout|page|route|router|routes)\.[a-z]+$/i;
const API_RE = /(^|\/)(api|routes?|controllers?|handlers?|endpoints?|resolvers?|rpc|trpc|graphql|middlewares?)(\/|$)|(^|\/)(api|routes?|views|urls|router|routing)\.[a-z]+$/i;
const DATA_RE = /(^|\/)(models?|db|database|prisma|schema|schemas|store|stores|repositor(y|ies)|entities|dal|orm|queries|state|redux|slices)(\/|$)|schema\.prisma$|\.(sql|prisma)$/i;
const DATA_FILE_RE = /^(db|database|prisma|schema|models?|store|storage|repository|queries|cache|redis|supabase|firebase|drizzle)\.[a-z]+$/i;
const CORE_RE = /^(src|lib|app|pkg|internal|cmd|core|server|source|packages\/[^/]+\/src|crates\/[^/]+)\//;
const CONFIG_RE = /(^|\/)(next|vite|nuxt|svelte|astro|webpack|rollup|tsup|turbo|tailwind|remix|drizzle)\.config\.[a-z]+$|(^|\/)(Dockerfile|docker-compose\.ya?ml|\.env\.example|vercel\.json|netlify\.toml|tsconfig\.json|Makefile)$/;
const LOW_VALUE_RE = /(^|\/)(examples?|docs?|docs_src|scripts|benchmarks?|bench|demo|samples?|website|site|sandbox|playground|\.github|\.devcontainer|fuzz|stories|storybook|i18n|locales?|translations?|migrations?)(\/|$)/i;
/** JVM naming conventions: the class name says what layer a file is. */
const JVM_EXT = /\.(java|kt|scala|groovy)$/;
const JVM_RESOURCES_RE = /(^|\/)src\/main\/resources\//;
const JVM_ENTRY_RE = /^(\w+Application|Main|App)\.(java|kt|scala|groovy)$/;
const JVM_API_RE = /^\w+(Controller|Resource|Endpoint|Handler|Router)\.(java|kt|scala|groovy)$/;
const JVM_DATA_RE = /^\w+(Repository|Entity|Dao|Model)\.(java|kt|scala|groovy)$/;
/** Non-code files that repeat per sub-package (adapters/*\/package.json, db/<dialect>/schema.sql). */
const REPEATABLE_EXT = new Set(["json", "yaml", "yml", "toml", "xml", "sql", "md", "html", "txt", "cfg"]);
const MAX_SAME_NAME = 2;
const MAX_HUBS_PER_DIR = 2;
const HUB_BONUS = 25;
const MIN_FILES_FOR_HUBS = 4;
const TOP_OF_ROOT_BONUS = 15;
/** An area's best file must be at least this good to be picked for coverage alone. */
const PASS1_MIN_SCORE = 30;
/** fastify.js, lib/axios.js, cobra.go, src/hono.ts: the module named after the project. */
const PROJECT_NAME_BONUS = 45;
/** A folder with this many sibling sub-folders of source is a plugin collection. */
const COLLECTION_MIN = 12;
const MAX_PER_COLLECTION = 3;
/** helpers/ and utils/ folders: small leaf functions, rarely the architecture. */
const HELPER_DIR_RE = /(^|\/)(helpers?|utils?|utilities)\//;
const MAX_PER_HELPER_DIR = 2;
/** Support modules: big or top-level, they still aren't where the architecture lives. */
const SUPPORT_FILE_RE = /^_?(utils?|helpers?|compat|constants|types|typing|errors?|exceptions)\.[a-z]+$/i;
/** Source extensions that hold data or schemas rather than logic; size says nothing about them. */
const DATA_EXT = new Set(["sql", "prisma", "graphql", "gql", "proto"]);

/**
 * Where a repo's real source lives, when that isn't a plain src/ or lib/ folder. Path-only
 * heuristics can't see these, so `selectFiles` derives them from the whole tree.
 */
export type RepoLayout = {
  /** Directory prefixes (with trailing "/") whose files are core source. Depth is measured from here. */
  sourceRoots: string[];
  /** go.mod at the repo root: root-level .go files are the main package. */
  goRootPackage: boolean;
  /**
   * The largest source files of each core directory. With no import graph yet, size is the best
   * hint at a package's hub (cobra's command.go, fastapi/routing.py, hono's context.ts).
   */
  hubs: Set<string>;
  /** Folders of many sibling plugins (src/middleware/*, adapters/*): a few members say enough. */
  collections: string[];
  /** Normalised repo name, when known (see `normName`). */
  projectName?: string;
};

const normName = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

const fileName = (p: string) => p.slice(p.lastIndexOf("/") + 1);
const isLowValueOrTest = (p: string) => LOW_VALUE_RE.test(p) || TEST_RE.test(p);

export function detectLayout(entries: TreeEntry[], repoName?: string): RepoLayout {
  const paths = entries.map((e) => e.path);
  const roots = new Set<string>();
  const has = new Set(paths);

  // Maven/Gradle: <module>/src/main/java/<common package>/ — e.g. src/main/java/org/acme/app/.
  const jvm = new Map<string, string[][]>();
  for (const p of paths) {
    const m = p.match(/^((?:[^/]+\/)*?)src\/main\/(java|kotlin|scala|groovy)\/(.+)$/);
    if (!m || !JVM_EXT.test(p) || isLowValueOrTest(m[1])) continue;
    const base = `${m[1]}src/main/${m[2]}/`;
    if (!jvm.has(base)) jvm.set(base, []);
    jvm.get(base)!.push(m[3].split("/").slice(0, -1));
  }
  for (const [base, dirs] of jvm) {
    const common: string[] = [];
    for (let i = 0; dirs.every((d) => i < d.length && d[i] === dirs[0][i]); i++) common.push(dirs[0][i]);
    roots.add(base + common.map((c) => `${c}/`).join(""));
  }

  for (const p of paths) {
    const parts = p.split("/");
    const dir = parts.slice(0, -1).join("/");
    if (isLowValueOrTest(p)) continue;
    // Rust workspaces: crates/<name>/src/ (or crates/<name>/ when the .rs files sit directly in it),
    // and any other workspace member with its own Cargo.toml.
    if (parts[0] === "crates" && parts.length >= 3 && p.endsWith(".rs")) {
      roots.add(parts[2] === "src" && parts.length >= 4 ? `crates/${parts[1]}/src/` : `crates/${parts[1]}/`);
    }
    if (parts.length >= 2 && parts[parts.length - 1] === "Cargo.toml" && paths.some((q) => q.startsWith(`${dir}/src/`))) {
      roots.add(`${dir}/src/`);
    }
    // Python packages: flat (fastapi/__init__.py) or src layout (src/requests/__init__.py).
    if (fileName(p) === "__init__.py" && !parts[0].startsWith(".")) {
      if (parts.length === 2) roots.add(`${parts[0]}/`);
      else if (parts.length === 3 && parts[0] === "src") roots.add(`src/${parts[1]}/`);
    }
  }

  const partial: RepoLayout = {
    sourceRoots: [...roots].sort((a, b) => b.length - a.length),
    goRootPackage: has.has("go.mod"),
    hubs: new Set(),
    collections: [],
    projectName: repoName ? normName(repoName) || undefined : undefined,
  };

  const byDir = new Map<string, { path: string; size: number }[]>();
  const children = new Map<string, Set<string>>();
  for (const e of entries) {
    const parts = e.path.split("/");
    const dir = parts.slice(0, -1).join("/");
    if (isCoreSource(e.path, partial)) {
      if (!byDir.has(dir)) byDir.set(dir, []);
      byDir.get(dir)!.push(e);
    }
    if (parts.length >= 3 && SOURCE_EXT.has(ext(e.path))) {
      for (let d = 1; d < parts.length - 1; d++) {
        const parent = parts.slice(0, d).join("/");
        if (!children.has(parent)) children.set(parent, new Set());
        children.get(parent)!.add(parts[d]);
      }
    }
  }
  for (const [dir, files] of byDir) {
    if (files.length < MIN_FILES_FOR_HUBS) continue; // too few to tell a hub from its helpers
    if (HELPER_DIR_RE.test(`${dir}/`)) continue; // the biggest helper is still a helper
    // Only a package's top folder has hubs; deeper folders of an app are features, not centres.
    if (!isPackageTop(dir, partial)) continue;
    const candidates = files.filter((f) => !SUPPORT_FILE_RE.test(fileName(f.path)));
    for (const f of candidates.sort((a, b) => b.size - a.size).slice(0, MAX_HUBS_PER_DIR))
      if (f.size >= 4_000) partial.hubs.add(f.path);
  }
  for (const [dir, kids] of children) {
    if (kids.size >= COLLECTION_MIN && !AREA_ROOTS.has(dir) && !partial.sourceRoots.includes(`${dir}/`)) {
      partial.collections.push(`${dir}/`);
    }
  }
  return partial;
}

/** The top folder of a source root: src/, lib/, packages/x/src/, fastapi/, a Go root package. */
function isPackageTop(dir: string, layout: RepoLayout): boolean {
  if (dir === "") return layout.goRootPackage;
  if (layout.sourceRoots.includes(`${dir}/`)) return true;
  return CORE_RE.exec(`${dir}/`)?.[0] === `${dir}/`;
}

/**
 * Docs, examples, scripts… Below a detected source root only the package-relative part counts:
 * Java package names are full of words like "samples" (org/springframework/samples/petclinic).
 */
function isLowValue(path: string, layout?: RepoLayout): boolean {
  const root = layout?.sourceRoots.find((r) => path.startsWith(r));
  return LOW_VALUE_RE.test(root ? path.slice(root.length) : path);
}

function isCoreSource(path: string, layout?: RepoLayout): boolean {
  const e = ext(path);
  if (!SOURCE_EXT.has(e) || DATA_EXT.has(e)) return false;
  if (layout?.sourceRoots.some((r) => path.startsWith(r))) return true;
  if (e === "go" && !path.includes("/") && layout?.goRootPackage) return true;
  return CORE_RE.test(path) && !JVM_RESOURCES_RE.test(path);
}

export function scoreFile(path: string, size: number, layout?: RepoLayout): number {
  const parts = path.split("/");
  const base = parts[parts.length - 1];
  const depth = parts.length - 1;
  const e = ext(path);
  const source = SOURCE_EXT.has(e);
  let score = 0;

  // Depth counts from the repo's source root when one is known, so deep package paths
  // (src/main/java/org/acme/app/owner/Owner.java) score like src/owner/Owner.ts.
  const root = source ? layout?.sourceRoots.find((r) => path.startsWith(r)) : undefined;
  const goRoot = e === "go" && depth === 0 && layout?.goRootPackage === true;
  const core = (CORE_RE.test(path) && !JVM_RESOURCES_RE.test(path)) || root !== undefined || goRoot;
  const effDepth = root !== undefined ? path.slice(root.length).split("/").length : depth;
  // Modules at the top of the package (src/context.ts, lib/application.js, fastapi/routing.py,
  // a Go root's command.go) are the core; sub-folders more often hold plugins and helpers.
  const topOfRoot = source && core && layout !== undefined && isPackageTop(parts.slice(0, -1).join("/"), layout);

  if (depth === 0 && ROOT_MANIFESTS.has(base)) score += 100;
  else if (ROOT_MANIFESTS.has(base)) score += 45; // nested manifests matter in monorepos
  if (depth === 0 && /^readme(\.md|\.rst|\.txt)?$/i.test(base)) score += 90;

  if (source) score += 20;
  else if (["md", "json", "yaml", "yml", "toml"].includes(e)) score += 4;
  else score -= 5;

  // A 1-line `__init__.py` or re-export stub carries no architecture, whatever its name.
  if ((ENTRY_NAMES.test(base) || JVM_ENTRY_RE.test(base)) && size >= 150) score += effDepth <= 2 ? 45 : 28;
  if (API_RE.test(path) || JVM_API_RE.test(base)) score += 32;
  if (DATA_RE.test(path) || DATA_FILE_RE.test(base) || JVM_DATA_RE.test(base)) score += 28;
  if (/^middleware\.[jt]s$/.test(base) && depth <= 1) score += 30;
  if (core) score += 18;
  const hub = layout?.hubs.has(path) === true;
  if (hub) score += HUB_BONUS;
  if (source && SUPPORT_FILE_RE.test(base)) score -= 6;
  else if (topOfRoot && !DATA_EXT.has(e)) score += TOP_OF_ROOT_BONUS;
  if (CONFIG_RE.test(path)) score += 22;
  if (isLowValue(path, layout)) score -= 30;
  if (base.endsWith(".d.ts")) score -= 25;
  if (/\.(stories|story)\.[a-z]+$/.test(base)) score -= 30;
  if (/^(CHANGELOG|CONTRIBUTING|CODE_OF_CONDUCT|SECURITY|LICENSE|HISTORY)/i.test(base)) score -= 40;

  score -= Math.max(0, effDepth - 2) * 4;
  if (size < 150) score -= 18;
  else if (size < 400) score -= 8;
  // Mild preference for files with some substance over one-liners (certs.py, hooks.py); it tops
  // out at 8 KB so it never favours giant files, which would eat the byte budget.
  if (source && !DATA_EXT.has(e) && size >= 1_000) score += Math.min(6, Math.round(2 * Math.log2(size / 1_000)));
  if (layout?.projectName && source && normName(base.slice(0, base.length - e.length - 1)) === layout.projectName)
    score += PROJECT_NAME_BONUS;
  if (size > 60_000 && !hub) score -= 12;

  return score;
}

export function selectFiles(entries: TreeEntry[], repoName?: string): TreeEntry[] {
  // Empty files (__init__.py, placeholders) can't tell the model anything.
  const candidates = entries.filter((e) => e.size > 0 && !isNoise(e.path, e.size));
  const nonTest = candidates.filter((e) => !isTest(e.path));
  // Only fall back to tests when the repo has almost no other source.
  const pool = nonTest.length >= 8 ? nonTest : candidates;
  const layout = detectLayout(pool, repoName);

  const ranked = pool
    .map((e) => ({ ...e, score: scoreFile(e.path, e.size, layout), core: isCoreSource(e.path, layout) }))
    .sort((a, b) => b.score - a.score || a.path.length - b.path.length);

  const chosen: TreeEntry[] = [];
  const taken = new Set<string>();
  const perDir = new Map<string, number>();
  const perArea = new Map<string, number>();
  const perTop = new Map<string, number>();
  const perName = new Map<string, number>();
  const perCollection = new Map<string, number>();
  let bytes = 0;

  const tryTake = (f: (typeof ranked)[number]): boolean => {
    if (chosen.length >= MAX_FILES || taken.has(f.path)) return false;
    const dir = f.path.includes("/") ? f.path.slice(0, f.path.lastIndexOf("/")) : "";
    const base = f.path.slice(dir ? dir.length + 1 : 0);
    const area = areaOf(f.path, layout);
    const areaCap = isLowValue(f.path, layout) ? MAX_PER_LOW_VALUE_AREA : MAX_PER_AREA;
    const top = f.path.includes("/") ? f.path.split("/")[0] : "<root>";
    // Core source gets its own, larger per-folder allowance, so README and go.mod don't use up
    // a Go root package's slots.
    const dirKey = f.core ? `${dir}/#core` : dir;
    const dirCap = f.core ? MAX_PER_CORE_DIR : MAX_PER_DIR;
    if ((perDir.get(dirKey) ?? 0) >= dirCap || (perArea.get(area) ?? 0) >= areaCap) return false;
    const collection = layout.collections.find((c) => f.path.startsWith(c));
    if (collection && (perCollection.get(collection) ?? 0) >= MAX_PER_COLLECTION) return false;
    if (HELPER_DIR_RE.test(f.path) && (perDir.get(dirKey) ?? 0) >= MAX_PER_HELPER_DIR) return false;
    // Not app/: in Next.js and Rails that is a route tree of many sibling pages.
    const topCap = f.core && top !== "app" ? MAX_PER_TOP_CORE : MAX_PER_TOP;
    if ((perTop.get(top) ?? 0) >= topCap) return false;
    // Eight adapters/*/package.json say no more than two do; the root manifest is exempt.
    const repeatable = dir !== "" && (ROOT_MANIFESTS.has(base) || REPEATABLE_EXT.has(ext(base)));
    if (repeatable && (perName.get(base) ?? 0) >= MAX_SAME_NAME) return false;
    const cost = Math.min(f.size, MAX_FILE_BYTES);
    if (bytes + cost > MAX_TOTAL_BYTES) return false;
    chosen.push({ path: f.path, size: f.size });
    taken.add(f.path);
    perDir.set(dirKey, (perDir.get(dirKey) ?? 0) + 1);
    if (collection) perCollection.set(collection, (perCollection.get(collection) ?? 0) + 1);
    perArea.set(area, (perArea.get(area) ?? 0) + 1);
    perTop.set(top, (perTop.get(top) ?? 0) + 1);
    if (repeatable) perName.set(base, (perName.get(base) ?? 0) + 1);
    bytes += cost;
    return true;
  };

  // Pass 1 — coverage: the best file from each distinct area (lib/, prisma/, app/api, …) so no
  // single folder crowds out the data layer or config.
  const bestPerArea = new Map<string, (typeof ranked)[number]>();
  for (const f of ranked) if (!bestPerArea.has(areaOf(f.path, layout))) bestPerArea.set(areaOf(f.path, layout), f);
  // Examples and docs don't earn a seat for coverage; they can still win one on score.
  const coverage = [...bestPerArea.values()].filter((f) => f.score > PASS1_MIN_SCORE && !isLowValue(f.path, layout));
  for (const f of coverage.slice(0, 14)) tryTake(f);

  // Pass 2 — fill the remaining budget by score.
  for (const f of ranked) {
    if (chosen.length >= MAX_FILES) break;
    if (f.score > 0) tryTake(f);
  }
  return chosen;
}

const AREA_ROOTS = new Set(["src", "app", "lib", "packages", "apps", "pkg", "internal", "cmd", "server", "client", "source", "crates"]);

/** Coarse "area" of the codebase a file belongs to: top-level dir, or second level under src/app/lib/... */
function areaOf(path: string, layout?: RepoLayout): string {
  if (layout?.goRootPackage && !path.includes("/") && path.endsWith(".go")) return "<go root package>";
  const root = layout?.sourceRoots.find((r) => path.startsWith(r));
  if (root) {
    const rest = path.slice(root.length).split("/");
    return rest.length > 1 ? root + rest[0] : root;
  }
  const parts = path.split("/");
  if (parts.length === 1) return "<root>";
  if (AREA_ROOTS.has(parts[0]) && parts.length > 2) return `${parts[0]}/${parts[1]}`;
  return parts[0];
}

/* ------------------------------------------------------------------ */
/* Content fetching                                                     */
/* ------------------------------------------------------------------ */

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx]);
    }
  });
  await Promise.all(workers);
  return out;
}

export async function fetchContents(
  { owner, repo }: RepoRef,
  branch: string,
  files: TreeEntry[],
  signal?: AbortSignal,
): Promise<FetchedFile[]> {
  const results = await mapLimit(files, FETCH_CONCURRENCY, async (f): Promise<FetchedFile | null> => {
    const url = `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(branch)}/${f.path
      .split("/")
      .map(encodeURIComponent)
      .join("/")}`;
    try {
      const res = await fetch(url, {
        signal,
        cache: "no-store",
        headers: process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : undefined,
      });
      if (!res.ok) return null;
      let content = await res.text();
      if (content.includes("\u0000")) return null; // binary that slipped through
      let truncated = false;
      if (content.length > MAX_FILE_BYTES) {
        const cut = content.lastIndexOf("\n", MAX_FILE_BYTES);
        content = content.slice(0, cut > 0 ? cut : MAX_FILE_BYTES);
        truncated = true;
      }
      return { path: f.path, content, size: f.size, truncated };
    } catch (err) {
      if (signal?.aborted) throw err;
      return null;
    }
  });
  return results.filter((r): r is FetchedFile => r !== null);
}

/* ------------------------------------------------------------------ */
/* Pruned directory outline for the prompt                              */
/* ------------------------------------------------------------------ */

export function buildOutline(entries: TreeEntry[], maxLines = 320): string {
  const paths = entries.filter((e) => !isNoise(e.path, e.size)).map((e) => e.path).sort();
  if (paths.length <= maxLines) return paths.join("\n");

  // Too many files: list directories with file counts, plus the files of shallow directories.
  const dirCounts = new Map<string, number>();
  for (const p of paths) {
    const parts = p.split("/");
    for (let d = 1; d < parts.length; d++) {
      const dir = parts.slice(0, d).join("/");
      dirCounts.set(dir, (dirCounts.get(dir) ?? 0) + 1);
    }
  }
  const lines: string[] = [];
  for (const p of paths) {
    if (p.split("/").length <= 2) lines.push(p);
  }
  for (const [dir, n] of [...dirCounts].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (dir.split("/").length <= 3) lines.push(`${dir}/  (${n} files)`);
  }
  return lines.sort().slice(0, maxLines).join("\n") + (lines.length > maxLines ? `\n… (${lines.length - maxLines} more entries)` : "");
}
