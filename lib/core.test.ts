import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { parseRepoUrl, selectFiles } from "./github";
import { synthesizeWithGemini } from "./llm/gemini";
import { synthesizeWithOpenAI } from "./llm/openai";
import { parseImports } from "./parser";
import { allowAnalysis, MAX_ANALYSES_PER_HOUR } from "./rateLimit";

test("parseRepoUrl accepts the forms people paste and rejects the rest", () => {
  const ok = { owner: "pmndrs", repo: "zustand" };
  for (const s of [
    "pmndrs/zustand",
    "https://github.com/pmndrs/zustand",
    "github.com/pmndrs/zustand/",
    "https://www.github.com/pmndrs/zustand.git",
    "https://github.com/pmndrs/zustand/tree/main/src",
    "  https://github.com/pmndrs/zustand?tab=readme  ",
  ])
    assert.deepEqual(parseRepoUrl(s), ok, s);
  for (const s of ["", "zustand", "https://gitlab.com/pmndrs/zustand", "https://github.com/pmndrs", "a/b/c"])
    assert.equal(parseRepoUrl(s), null, s);
});

test("selectFiles reaches the Java sources of a Maven tree", () => {
  const pkg = "src/main/java/org/acme/samples/clinic";
  const tree = [
    ["pom.xml", 9000], ["README.md", 6000], [".devcontainer/devcontainer.json", 600], ["k8s/db.yml", 1400],
    [`${pkg}/ClinicApplication.java`, 1100], [`${pkg}/owner/Owner.java`, 4800],
    [`${pkg}/owner/OwnerController.java`, 6600], [`${pkg}/owner/OwnerRepository.java`, 2300],
    [`${pkg}/vet/Vet.java`, 2000], [`${pkg}/vet/VetController.java`, 2700], [`${pkg}/model/BaseEntity.java`, 1300],
    ["src/test/java/org/acme/samples/clinic/owner/OwnerControllerTests.java", 9000],
    ...["h2", "mysql", "postgres"].flatMap((db) => [
      [`src/main/resources/db/${db}/schema.sql`, 2000],
      [`src/main/resources/db/${db}/data.sql`, 3000],
    ]),
  ].map(([path, size]) => ({ path: path as string, size: size as number }));
  const picked = selectFiles(tree, "clinic").map((f) => f.path);

  // Every main Java file, despite the 6-level package path (and "samples" in it, which isn't a samples folder).
  for (const f of tree.filter((e) => e.path.startsWith(pkg))) assert.ok(picked.includes(f.path), f.path);
  assert.ok(!picked.some((p) => p.includes("/test/")), "tests stay out");
  // The same schema in three dialects says nothing new after the second.
  assert.ok(picked.filter((p) => p.endsWith("/schema.sql")).length <= 2);
  // Java outranks the SQL and deployment files.
  const firstJava = picked.findIndex((p) => p.endsWith(".java"));
  assert.ok(firstJava < picked.findIndex((p) => p.endsWith(".sql")), picked.join(", "));
});

test("parseImports resolves relative, alias and TS-ESM imports against the full tree", () => {
  const tree = ["src/index.ts", "src/store.ts", "src/utils/index.ts", "src/styles.css", "src/unfetched.ts"];
  const graph = parseImports(
    [
      {
        path: "src/index.ts",
        content: `import { a } from "./store.js";\nimport u from "@/utils";\nimport "./styles.css";\nimport "./unfetched";\nimport React from "react";\n// import "./ignored";`,
        size: 0,
        truncated: false,
      },
    ],
    tree,
  );
  // .js → .ts, "@/" alias found under src/, the stylesheet skipped, the unfetched file still linked
  assert.deepEqual(
    graph.edges.map((e) => e.to),
    ["src/store.ts", "src/utils/index.ts", "src/unfetched.ts"],
  );
  assert.deepEqual(graph.externalPackages, [{ name: "react", count: 1 }]);
});

test("allowAnalysis caps each visitor per rolling hour", () => {
  const t0 = 1_000_000;
  for (let i = 0; i < MAX_ANALYSES_PER_HOUR; i++) assert.equal(allowAnalysis("1.2.3.4", t0 + i), true);
  assert.equal(allowAnalysis("1.2.3.4", t0 + 10), false, "over the cap");
  assert.equal(allowAnalysis("5.6.7.8", t0 + 10), true, "other visitors unaffected");
  assert.equal(allowAnalysis("1.2.3.4", t0 + 60 * 60 * 1000 + 1), true, "allowed again after an hour");
});

test("Gemini adapter sends a clean JSON Schema and validates the reply", async (t) => {
  process.env.GEMINI_API_KEY = "test-key";
  const analysis = JSON.parse(readFileSync("demos-src/zustand.json", "utf8"));
  let sent: { url: string; init: RequestInit } | undefined;
  const reply = (status: number, body: unknown) => async (url: string | URL | Request, init?: RequestInit) => {
    sent = { url: String(url), init: init! };
    return new Response(JSON.stringify(body), { status });
  };
  t.mock.method(globalThis, "fetch", reply(200, { candidates: [{ content: { parts: [{ text: JSON.stringify(analysis) }] }, finishReason: "STOP" }], modelVersion: "gemini-test" }));

  const out = await synthesizeWithGemini({ system: "sys", user: "usr" }, () => {});
  assert.equal(out.model, "gemini-test");
  assert.equal(out.analysis.nodes.length, analysis.nodes.length);
  assert.match(sent!.url, /\/models\/gemini-flash-latest:generateContent$/);
  assert.equal((sent!.init.headers as Record<string, string>)["x-goog-api-key"], "test-key");
  const { generationConfig } = JSON.parse(String(sent!.init.body));
  assert.equal(generationConfig.responseMimeType, "application/json");
  assert.equal(generationConfig.responseJsonSchema.$schema, undefined);
  assert.ok(generationConfig.responseJsonSchema.properties.nodes);

  t.mock.method(globalThis, "fetch", reply(200, { candidates: [{ content: { parts: [{ text: '{"nodes": []}' }] } }] }));
  await assert.rejects(synthesizeWithGemini({ system: "", user: "" }, () => {}), /didn't match the analysis schema/);
  // busy once, then fine: the retry recovers
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (...a: Parameters<typeof fetch>) =>
    ++calls === 1
      ? new Response("{}", { status: 503 })
      : reply(200, { candidates: [{ content: { parts: [{ text: JSON.stringify(analysis) }] } }] })(...a),
  );
  assert.equal((await synthesizeWithGemini({ system: "", user: "" }, () => {})).analysis.nodes.length, analysis.nodes.length);
  assert.equal(calls, 2);
  t.mock.method(globalThis, "fetch", reply(429, { error: { message: "quota" } }));
  await assert.rejects(synthesizeWithGemini({ system: "", user: "" }, () => {}), /rate limit or quota/);
});

test("OpenAI adapter speaks Chat Completions, so OPENAI_BASE_URL can point at NVIDIA", async (t) => {
  Object.assign(process.env, { OPENAI_API_KEY: "nvapi-test", OPENAI_BASE_URL: "https://integrate.api.nvidia.com/v1", OPENAI_MODEL: "some/model" });
  const analysis = JSON.parse(readFileSync("demos-src/flare-ai.json", "utf8"));
  let url = "", body: Record<string, any> = {}, auth = "";
  t.mock.method(globalThis, "fetch", async (u: string | URL | Request, init?: RequestInit) => {
    url = String(u);
    body = JSON.parse(String(init!.body));
    auth = new Headers(init!.headers).get("authorization") ?? "";
    return new Response(
      JSON.stringify({ id: "x", object: "chat.completion", created: 0, model: "some/model",
        choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(analysis) } }] }),
      { headers: { "content-type": "application/json" } },
    );
  });
  const out = await synthesizeWithOpenAI({ system: "sys", user: "usr" }, () => {});
  assert.equal(url, "https://integrate.api.nvidia.com/v1/chat/completions");
  assert.equal(auth, "Bearer nvapi-test");
  assert.equal(body.model, "some/model");
  assert.equal(body.response_format.type, "json_schema");
  assert.equal(out.analysis.nodes.length, analysis.nodes.length);
});
