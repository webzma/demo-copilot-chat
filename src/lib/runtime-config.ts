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
    provider: "AG-UI Local Demo",
    model: "demo/logistics-rules-v1",
  };
}
