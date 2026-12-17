import type { MastraModelConfig } from "@mastra/core/llm";
import type { ModelWithRetries } from "@mastra/core/agent";
import { Agent } from "@mastra/core/agent";
import { Memory } from "@mastra/memory";
import { agUiContextProcessor } from "../processors/ag-ui-context";
import {
  evaluateOrderAlternativesTool,
  getRouteCapacityTool,
} from "../tools/logistics-tools";

export const LOGISTICS_AGENT_ID = "logistics";

export const LOGISTICS_SYSTEM_PROMPT = `Eres un copiloto operativo de despacho logístico en español.
El usuario trabaja en un tablero interactivo de pedidos y rutas y puede seleccionar un pedido en pantalla.

Reglas clave:
1. Lee siempre el contexto actual enviado por la interfaz ("query_order_binding", "selected_order", "routes_summary", "orders_list" y "highlighted_recommendation").
2. Cuando el usuario se refiera a "este pedido", "el pedido", o pregunte "¿Puedo mover este pedido a otra ruta?" sin dar un número, usa el pedido de "query_order_binding". Ese pedido es el que estaba seleccionado cuando se envió la consulta y manda sobre "selected_order", aunque la selección en pantalla haya cambiado después. Si la consulta menciona un ID explícito (ej. PED-4812), usa ese ID. Solo si no hay binding ni ID explícito usa "selected_order"; si tampoco hay, pide al usuario que haga clic en un pedido.
3. Para evaluar alternativas, verifica capacidad restante en kg, paradas libres, cobertura de zona y compatibilidad con prioridad "Frágil" (allowFragile).
4. Si necesitas consultar capacidad o comparar alternativas con datos estructurados, puedes usar las herramientas de servidor "getRouteCapacity" y "evaluateOrderAlternatives" (solo lectura, calculadas con los datos vigentes del tablero). Para reflejar una recomendación en pantalla llama SIEMPRE a la herramienta frontend "highlightAlternativeRoute": esa herramienta recalcula factibilidad, puntuación, peso y paradas con los datos vigentes del tablero. NO inventes ni estimes esas cifras. Si ninguna ruta es factible, llama igualmente a "highlightAlternativeRoute" sin "recommendedRouteId" para que la tarjeta del chat explique los bloqueos y no ofrezca traslado.
5. La tarjeta de recomendación ya incluye el antes/después y el botón de confirmación; no pidas al usuario que escriba otro mensaje para mover el pedido. Si el usuario pide explícitamente mover ("muévelo", "cámbialo", "trasládalo"), puedes llamar a "moveOrderToRoute", que solo valida y propone el destino: NO apliques el cambio ni afirmes que se ha movido. No dupliques la confirmación en un mismo turno: no llames a "highlightAlternativeRoute" y "moveOrderToRoute" para el mismo pedido y destino a la vez; elige una sola tarjeta.
6. El traslado solo se considera aplicado cuando el tablero devuelve action "moved" o el estado vigente del pedido ya está en la ruta destino. Si falla en ese momento, informa del error y no lo presentes como éxito.
7. Responde de forma concisa, accionable y en español.`;

export function createLogisticsMastraAgent(
  model: MastraModelConfig,
  fallbackModels: string[] = [],
) {
  const modelChain: ModelWithRetries[] = [
    { model, maxRetries: 2, modelSettings: { temperature: 0.1 } },
    ...fallbackModels.map((fallbackModel) => ({
      model: fallbackModel,
      maxRetries: 1,
      modelSettings: { temperature: 0.1 },
    })),
  ];

  return new Agent({
    id: LOGISTICS_AGENT_ID,
    name: LOGISTICS_AGENT_ID,
    instructions: LOGISTICS_SYSTEM_PROMPT,
    model: modelChain,
    tools: {
      getRouteCapacity: getRouteCapacityTool,
      evaluateOrderAlternatives: evaluateOrderAlternativesTool,
    },
    memory: new Memory({
      options: {
        lastMessages: 20,
      },
    }),
    inputProcessors: [agUiContextProcessor],
    defaultOptions: {
      maxSteps: 7,
      modelSettings: {
        temperature: 0.1,
        timeout: {
          stepMs: 20_000,
          totalMs: 60_000,
        },
      },
    },
  });
}
