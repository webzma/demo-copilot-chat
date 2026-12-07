import { BuiltInAgent } from "@copilotkit/runtime/v2";
import { createDemoLogisticsAgent } from "./demo-agent";

export interface RuntimeModeInfo {
  mode: "live" | "demo";
  provider: string;
  model: string;
}

const LOGISTICS_SYSTEM_PROMPT = `Eres un copiloto operativo de despacho logístico en español.
El usuario trabaja en un tablero interactivo de pedidos y rutas y puede seleccionar un pedido en pantalla.

Reglas clave:
1. Lee siempre el contexto actual enviado por la interfaz (pedido seleccionado en "selected_order", rutas en "routes_summary", pedidos en "orders_list", y ruta resaltada en "highlighted_recommendation").
2. Cuando el usuario se refiera a "este pedido", "el pedido", o pregunte "¿Puedo mover este pedido a otra ruta?" sin dar un número, identifica el pedido usando "selected_order". Si no hay ninguno seleccionado, pídele que haga clic en un pedido del tablero.
3. Para evaluar alternativas, verifica capacidad restante en kg, paradas libres, cobertura de zona y compatibilidad con prioridad "Frágil" (allowFragile).
4. Cuando encuentres una buena ruta alternativa, llama SIEMPRE a la herramienta frontend "highlightAlternativeRoute" para resaltarla visualmente en el tablero antes o junto con tu explicación.
5. Si el usuario confirma o pide ejecutar el traslado ("muévelo", "confirma", "cámbialo"), llama a "moveOrderToRoute".
6. Responde de forma concisa, accionable y en español.`;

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

export function createLogisticsAgent(): BuiltInAgent {
  const info = getRuntimeModeInfo();
  if (info.mode === "live") {
    return new BuiltInAgent({
      name: "default",
      model: info.model,
      prompt: LOGISTICS_SYSTEM_PROMPT,
      maxSteps: 5,
    });
  }
  return createDemoLogisticsAgent();
}
