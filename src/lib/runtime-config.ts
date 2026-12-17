export interface RuntimeModeInfo {
  mode: "live" | "demo";
  provider: string;
  model: string;
}

export function getRuntimeModeInfo(): RuntimeModeInfo {
  if (process.env.OPENAI_API_KEY) {
    return {
      mode: "live",
      provider: "OpenAI",
      model: process.env.COPILOT_MODEL || "openai/gpt-4o-mini",
    };
  }
  if (process.env.GOOGLE_API_KEY) {
    return {
      mode: "live",
      provider: "Google Gemini",
      model: process.env.COPILOT_MODEL || "google/gemini-3.5-flash-lite",
    };
  }
  if (process.env.ANTHROPIC_API_KEY) {
    return {
      mode: "live",
      provider: "Anthropic",
      model: process.env.COPILOT_MODEL || "anthropic/claude-sonnet-4-5",
    };
  }
  return {
    mode: "demo",
    provider: "Mastra Demo Local",
    model: "demo/logistics-rules-v1",
  };
}

/**
 * Modelos de respaldo para el agente Mastra. Se puede definir una lista
 * explícita separada por comas en COPILOT_FALLBACK_MODEL. Si no se define,
 * solo se usan otros proveedores cuyas claves ya estén configuradas.
 */
export function getFallbackModels(primaryModel: string): string[] {
  const explicit = process.env.COPILOT_FALLBACK_MODEL;
  const candidates = explicit
    ? explicit.split(",").map((model) => model.trim())
    : [
        process.env.OPENAI_API_KEY ? "openai/gpt-4o-mini" : null,
        process.env.GOOGLE_API_KEY ? "google/gemini-3.5-flash-lite" : null,
        process.env.ANTHROPIC_API_KEY ? "anthropic/claude-sonnet-4-5" : null,
      ];

  return Array.from(
    new Set(
      candidates.filter(
        (candidate): candidate is string =>
          Boolean(candidate) && candidate !== primaryModel,
      ),
    ),
  );
}
