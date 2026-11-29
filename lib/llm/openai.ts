import OpenAI from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import { LlmAnalysisSchema, type LlmAnalysis } from "../types";
import type { SynthesisInput, SynthesisProgress } from "./index";

export const OPENAI_DEFAULT_MODEL = "gpt-5";

export async function synthesizeWithOpenAI(
  input: SynthesisInput,
  onProgress: SynthesisProgress,
  signal?: AbortSignal,
): Promise<{ analysis: LlmAnalysis; model: string }> {
  const client = new OpenAI();
  const model = process.env.OPENAI_MODEL || OPENAI_DEFAULT_MODEL;
  onProgress(`Waiting for ${model}…`);

  let response;
  try {
    // Chat Completions, not the Responses API, so any OpenAI-compatible server (e.g. NVIDIA via OPENAI_BASE_URL) works too.
    response = await client.chat.completions.parse(
      {
        model,
        messages: [
          { role: "system", content: input.system },
          { role: "user", content: input.user },
        ],
        response_format: zodResponseFormat(LlmAnalysisSchema, "repo_analysis"),
      },
      { signal },
    );
  } catch (err) {
    if (err instanceof OpenAI.AuthenticationError) throw new Error("OpenAI API key is invalid (OPENAI_API_KEY).");
    if (err instanceof OpenAI.RateLimitError) throw new Error("OpenAI rate limit hit — wait a moment and retry.");
    if (err instanceof OpenAI.APIError) throw new Error(`OpenAI API error ${err.status ?? ""}: ${err.message}`);
    throw err;
  }

  const parsed = response.choices[0]?.message.parsed;
  if (!parsed) throw new Error("The model returned output that didn't match the analysis schema.");
  return { analysis: parsed, model: response.model };
}
