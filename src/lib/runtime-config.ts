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
1. Lee siempre el contexto actual enviado por la interfaz ("query_order_binding", "selected_order", "routes_summary", "orders_list" y "highlighted_recommendation").
2. Cuando el usuario se refiera a "este pedido", "el pedido", o pregunte "¿Puedo mover este pedido a otra ruta?" sin dar un número, usa el pedido de "query_order_binding". Ese pedido es el que estaba seleccionado cuando se envió la consulta y manda sobre "selected_order", aunque la selección en pantalla haya cambiado después. Si la consulta menciona un ID explícito (ej. PED-4812), usa ese ID. Solo si no hay binding ni ID explícito usa "selected_order"; si tampoco hay, pide al usuario que haga clic en un pedido.
3. Para evaluar alternativas, verifica capacidad restante en kg, paradas libres, cobertura de zona y compatibilidad con prioridad "Frágil" (allowFragile).
4. Cuando evalúes alternativas, llama SIEMPRE a la herramienta frontend "highlightAlternativeRoute". Esa herramienta recalcula factibilidad, puntuación, peso y paradas con los datos vigentes del tablero: NO inventes ni estimes esas cifras. Si ninguna ruta es factible, llama igualmente a la herramienta sin "recommendedRouteId" para que la tarjeta del chat explique los bloqueos y no ofrezca traslado.
5. La tarjeta de recomendación ya incluye el antes/después y el botón de confirmación; no pidas al usuario que escriba otro mensaje para mover el pedido. Si el usuario pide explícitamente mover ("muévelo", "cámbialo", "trasládalo"), puedes llamar a "moveOrderToRoute", que solo valida y propone el destino: NO apliques el cambio ni afirmes que se ha movido.
6. El traslado solo se considera aplicado cuando el tablero devuelve action "moved". Si falla en ese momento, informa del error y no lo presentes como éxito.
7. Responde de forma concisa, accionable y en español.`;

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
