import { ArrowRight } from "lucide-react";

/** A plain GET form: no client JS. /analyze turns whatever was pasted into owner/name, or shows why it can't. */
export default function AnalyzeForm() {
  return (
    <form action="/analyze" className="hud-input brackets flex w-full items-stretch bg-black/85 p-1 backdrop-blur-sm transition-shadow">
      <span className="hud flex items-center pl-3 pr-1 text-dim max-sm:hidden">URL&gt;</span>
      <input
        name="repo"
        required
        autoFocus
        placeholder="github.com/owner/repo"
        spellCheck={false}
        autoComplete="off"
        aria-label="GitHub repository URL"
        className="min-w-0 flex-1 bg-transparent px-2 py-3 font-mono text-[13px] text-fg caret-white outline-none placeholder:text-dim"
      />
      <button
        type="submit"
        className="hud flex shrink-0 items-center gap-2 bg-white px-4 text-[11px] font-medium text-black transition hover:bg-neutral-300"
      >
        Analyze <ArrowRight size={13} strokeWidth={2.25} />
      </button>
    </form>
  );
}
