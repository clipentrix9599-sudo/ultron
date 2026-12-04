import { GoogleGenAI, type GenerateContentParameters } from "@google/genai";

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in environment variables.");
  }
  return new GoogleGenAI({ apiKey });
}

export function getCandidateModels(): string[] {
  const configured = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
  const fallbacks = ["gemini-3.5-flash-lite", "gemini-2.5-flash"];
  return Array.from(new Set([configured, ...fallbacks]));
}

/**
 * Calls Gemini `generateContent` using the configured model (`gemini-2.5-flash`
 * by default) and automatically falls back to `gemini-3.5-flash-lite` if the API
 * returns 404 model-not-found for new API keys.
 */
export async function generateWithFallback(
  params: Omit<GenerateContentParameters, "model">
) {
  const ai = getGeminiClient();
  const models = getCandidateModels();
  let lastError: unknown;

  for (const model of models) {
    try {
      const response = await ai.models.generateContent({
        ...params,
        model,
      });
      return { response, model };
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isModelNotFound =
        msg.includes("404") ||
        msg.includes("NOT_FOUND") ||
        msg.includes("no longer available");
      if (!isModelNotFound) {
        throw err;
      }
    }
  }

  throw lastError;
}
