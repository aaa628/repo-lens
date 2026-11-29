"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import type { BundledLanguage } from "shiki";

/**
 * Monochrome TextMate theme to match the site: syntax is carried by brightness and weight, not hue.
 * Keywords are white, strings light grey, comments dim italic. Red stays reserved for the cited line.
 */
const THEME = {
  name: "repolens-mono",
  type: "dark" as const,
  colors: { "editor.background": "#000000", "editor.foreground": "#bdbdbd" },
  tokenColors: [
    { settings: { foreground: "#bdbdbd" } },
    { scope: ["comment", "punctuation.definition.comment"], settings: { foreground: "#5a5a5a", fontStyle: "italic" } },
    { scope: ["keyword", "storage", "storage.type", "keyword.control", "keyword.operator.new", "keyword.operator.expression"], settings: { foreground: "#ffffff", fontStyle: "bold" } },
    { scope: ["string", "string.template", "punctuation.definition.string"], settings: { foreground: "#e2e2e2" } },
    { scope: ["constant.numeric", "constant.language", "constant.character"], settings: { foreground: "#ffffff" } },
    { scope: ["entity.name.function", "support.function", "meta.function-call entity.name.function"], settings: { foreground: "#f5f5f5" } },
    { scope: ["entity.name.type", "entity.name.class", "support.type", "support.class", "entity.other.inherited-class"], settings: { foreground: "#d9d9d9", fontStyle: "underline" } },
    { scope: ["variable.parameter", "meta.parameter"], settings: { foreground: "#a8a8a8", fontStyle: "italic" } },
    { scope: ["variable.other.property", "meta.object-literal.key", "support.variable.property"], settings: { foreground: "#a0a0a0" } },
    { scope: ["entity.name.tag", "support.class.component"], settings: { foreground: "#ffffff" } },
    { scope: ["entity.other.attribute-name"], settings: { foreground: "#9a9a9a", fontStyle: "italic" } },
    { scope: ["punctuation", "meta.brace", "keyword.operator"], settings: { foreground: "#6e6e6e" } },
  ],
};

// One shared highlighter on Shiki's JS regex engine: the default WASM engine is a ~150 KB (gzipped) download.
let highlighter: ReturnType<typeof createShiki> | undefined;
async function createShiki() {
  const [{ createHighlighter }, { createJavaScriptRegexEngine }] = await Promise.all([
    import("shiki"),
    import("shiki/engine/javascript"),
  ]);
  return createHighlighter({ themes: [THEME], langs: [], engine: createJavaScriptRegexEngine({ forgiving: true }) });
}

/** Client-side Shiki highlighting with real line numbers and an optional highlighted line. */
export default function CodeBlock({
  code,
  language,
  startLine = 1,
  highlightLine,
  file,
  href,
}: {
  code: string;
  language: string;
  startLine?: number;
  highlightLine?: number;
  file?: string;
  href?: string;
}) {
  const [html, setHtml] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const shiki = await (highlighter ??= createShiki());
      const render = (lang: string) =>
        shiki.codeToHtml(code, {
          lang,
          theme: THEME.name,
          transformers: [
            {
              line(node, line) {
                if (highlightLine && line + startLine - 1 === highlightLine) this.addClassToHast(node, "hl");
              },
            },
          ],
        });
      const lang = language === "docker" ? "dockerfile" : language;
      let out: string;
      try {
        await shiki.loadLanguage(lang as BundledLanguage);
        out = render(lang);
      } catch {
        out = render("text");
      }
      if (!cancelled) setHtml(out);
    })();
    return () => {
      cancelled = true;
    };
  }, [code, language, startLine, highlightLine]);

  return (
    <div className="overflow-hidden border border-line bg-black">
      {file && (
        <div className="flex items-center justify-between gap-2 border-b border-line bg-white/[0.03] px-3 py-1.5">
          {href ? (
            <a href={href} target="_blank" rel="noreferrer" className="truncate font-mono text-[11px] text-muted hover:text-fg">
              {file}
              {startLine > 1 ? `:${startLine}` : ""}
            </a>
          ) : (
            <span className="truncate font-mono text-[11px] text-muted">{file}</span>
          )}
          <button
            onClick={() => {
              void navigator.clipboard.writeText(code);
              setCopied(true);
              setTimeout(() => setCopied(false), 1200);
            }}
            className="shrink-0 p-1 text-dim hover:bg-white hover:text-black"
            aria-label="Copy code"
          >
            {copied ? <Check size={12} /> : <Copy size={12} />}
          </button>
        </div>
      )}
      <div className="code-block scroll-thin max-h-[320px] overflow-auto" style={{ ["--start" as string]: startLine - 1 }}>
        {html ? (
          <div dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <pre>
            <code>
              {code.split("\n").map((l, i) => (
                <span key={i}>
                  <span className="line">{l}</span>
                  {"\n"}
                </span>
              ))}
            </code>
          </pre>
        )}
      </div>
    </div>
  );
}
