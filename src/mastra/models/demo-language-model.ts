import { randomUUID } from "node:crypto";
import type { MastraModelConfig } from "@mastra/core/llm";
import {
  evaluateRouteAlternatives,
  type HighlightRecommendation,
  type LogisticsOrder,
  type QueryOrderBinding,
  type RouteWithMetrics,
} from "../../lib/logistics-data";

export const DEMO_MODEL_ID = "demo/logistics-rules-v1";

interface ParsedBoardContext {
  selectedOrder: LogisticsOrder | null;
  queryBinding: QueryOrderBinding | null;
  routes: RouteWithMetrics[];
  orders: LogisticsOrder[];
  highlightedRecommendation: HighlightRecommendation | null;
}

interface PromptContentPart {
  type?: string;
  text?: string;
  toolName?: string;
  output?: unknown;
  value?: unknown;
  result?: unknown;
}

interface PromptMessage {
  role?: string;
  content?: string | PromptContentPart[];
}

interface DemoModelCallOptions {
  prompt?: PromptMessage[];
  tools?: Array<{ name?: string }>;
  abortSignal?: AbortSignal;
}

type DemoResponse =
  | { kind: "text"; text: string }
  | { kind: "tool"; toolName: string; args: Record<string, unknown> };

const CONTEXT_MARKER =
  "Contexto actual del tablero enviado por la interfaz";

function tryParseJson<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/**
 * El processor de contexto inyecta el estado AG-UI como mensajes de sistema
 * con secciones `## descripcion` + JSON. Reconstruimos aquí esas entradas
 * para reutilizar exactamente las reglas deterministas del modo demo.
 */
function extractContextEntries(prompt: PromptMessage[]): Array<{
  description: string;
  value: string;
}> {
  const entries: Array<{ description: string; value: string }> = [];

  for (const message of prompt) {
    if (
      message.role !== "system" ||
      typeof message.content !== "string" ||
      !message.content.includes(CONTEXT_MARKER)
    ) {
      continue;
    }

    let currentDescription: string | null = null;
    let currentValueLines: string[] = [];

    const flush = () => {
      if (currentDescription === null) return;
      entries.push({
        description: currentDescription,
        value: currentValueLines.join("\n").trim(),
      });
    };

    for (const line of message.content.split("\n")) {
      if (line.startsWith("## ")) {
        flush();
        currentDescription = line.slice(3);
        currentValueLines = [];
      } else if (currentDescription !== null) {
        currentValueLines.push(line);
      }
    }
    flush();
  }

  return entries;
}

function extractBoardContext(prompt: PromptMessage[]): ParsedBoardContext {
  const entries = extractContextEntries(prompt);
  let selectedOrder: LogisticsOrder | null = null;
  let queryBinding: QueryOrderBinding | null = null;
  let routes: RouteWithMetrics[] = [];
  let orders: LogisticsOrder[] = [];
  let highlightedRecommendation: HighlightRecommendation | null = null;

  for (const entry of entries) {
    const desc = entry.description.toLowerCase();
    const parsed = tryParseJson<unknown>(entry.value);

    if (
      desc.includes("query_order_binding") ||
      desc.includes("pedido ligado a la consulta")
    ) {
      if (parsed && typeof parsed === "object" && "orderId" in parsed) {
        queryBinding = parsed as QueryOrderBinding;
      }
    } else if (
      desc.includes("selected_order") ||
      desc.includes("pedido seleccionado")
    ) {
      if (parsed && typeof parsed === "object" && "id" in parsed) {
        selectedOrder = parsed as LogisticsOrder;
      }
    } else if (
      desc.includes("routes_summary") ||
      desc.includes("rutas disponibles")
    ) {
      if (Array.isArray(parsed)) {
        routes = parsed as RouteWithMetrics[];
      }
    } else if (
      desc.includes("orders_list") ||
      desc.includes("lista de pedidos")
    ) {
      if (Array.isArray(parsed)) {
        orders = parsed as LogisticsOrder[];
      }
    } else if (
      desc.includes("highlighted_recommendation") ||
      desc.includes("ruta resaltada")
    ) {
      if (
        parsed &&
        typeof parsed === "object" &&
        "recommendedRouteId" in parsed
      ) {
        highlightedRecommendation = parsed as HighlightRecommendation;
      }
    }
  }

  return {
    selectedOrder,
    queryBinding,
    routes,
    orders,
    highlightedRecommendation,
  };
}

function getLastConversationMessage(
  prompt: PromptMessage[],
): PromptMessage | undefined {
  for (let index = prompt.length - 1; index >= 0; index -= 1) {
    const role = prompt[index]?.role;
    if (role === "user" || role === "tool") {
      return prompt[index];
    }
  }
  return undefined;
}

function extractMessageText(message: PromptMessage | undefined): string {
  if (!message) return "";
  if (typeof message.content === "string") return message.content;
  if (Array.isArray(message.content)) {
    return message.content
      .map((part) => {
        if (part?.type === "text" && typeof part.text === "string") {
          return part.text;
        }
        return "";
      })
      .join(" ");
  }
  return "";
}

function extractToolResultValue(
  message: PromptMessage | undefined,
): Record<string, unknown> | null {
  if (!message) return null;

  if (typeof message.content === "string") {
    const parsed = tryParseJson<unknown>(message.content);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  }

  if (!Array.isArray(message.content)) return null;

  const toolResult = message.content.find(
    (part) => part?.type === "tool-result",
  );
  if (!toolResult) return null;

  let value: unknown = toolResult.result;

  if (toolResult.output && typeof toolResult.output === "object") {
    const output = toolResult.output as { type?: string; value?: unknown };
    if (output.type === "json" || output.type === "error-json") {
      value = output.value;
    } else if (output.type === "text" || output.type === "error-text") {
      value =
        typeof output.value === "string"
          ? (tryParseJson<unknown>(output.value) ?? output.value)
          : output.value;
    } else if (output.type === "content" && Array.isArray(output.value)) {
      const text = output.value
        .map((item) => {
          if (
            item &&
            typeof item === "object" &&
            "text" in item &&
            typeof item.text === "string"
          ) {
            return item.text;
          }
          return "";
        })
        .join("");
      value = tryParseJson<unknown>(text) ?? text;
    }
  }

  if (
    typeof value === "string" &&
    (value.trim().startsWith("{") || value.trim().startsWith("["))
  ) {
    value = tryParseJson<unknown>(value) ?? value;
  }

  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function evaluateDemoTurn(options: DemoModelCallOptions): DemoResponse {
  const prompt = options.prompt ?? [];
  const lastMessage = getLastConversationMessage(prompt);
  const availableTools = new Set(
    (options.tools ?? [])
      .map((tool) => tool?.name)
      .filter((name): name is string => typeof name === "string"),
  );
  const board = extractBoardContext(prompt);

  // Follow-up turn right after a frontend tool executed in the browser
  if (lastMessage?.role === "tool") {
    const result = extractToolResultValue(lastMessage);

    if (result?.ok === false) {
      const orderId = String(result.orderId ?? "");
      const action = String(result.action ?? "");
      const error = String(
        result.error ??
          "La operación no se pudo completar con los datos vigentes.",
      );
      const blockers = Array.isArray(result.blockers)
        ? result.blockers.map((blocker) => String(blocker))
        : [];
      const isMoveRejected = action === "move_rejected";

      return {
        kind: "text",
        text:
          (isMoveRejected
            ? `No se ha movido${orderId ? ` **${orderId}**` : " el pedido"}: la ruta destino no es compatible.\n\n`
            : `No hay una ruta válida${orderId ? ` para **${orderId}**` : ""} en este momento.\n\n`) +
          `${error}\n` +
          (blockers.length
            ? `\n${blockers.map((blocker) => `- ${blocker}`).join("\n")}\n`
            : "") +
          `\nNo se ha resaltado ninguna ruta ni se ofrece el traslado en la tarjeta.`,
      };
    }

    if (result?.action === "highlighted") {
      const orderId = String(result.orderId ?? "");
      const routeId = String(result.recommendedRouteId ?? "");
      const routeCode = String(result.routeCode ?? routeId);
      const routeName = String(result.routeName ?? routeId);
      const reason = String(result.reason ?? "");
      const score = typeof result.score === "number" ? result.score : null;
      const projectedWeight =
        typeof result.projectedWeightKg === "number"
          ? result.projectedWeightKg
          : null;
      const maxWeight =
        typeof result.maxWeightKg === "number" ? result.maxWeightKg : null;
      const utilization =
        typeof result.projectedUtilizationPct === "number"
          ? result.projectedUtilizationPct
          : null;
      const projectedStops =
        typeof result.projectedStops === "number"
          ? result.projectedStops
          : null;
      const maxStops =
        typeof result.maxStops === "number" ? result.maxStops : null;
      const remainingAfter =
        typeof result.remainingWeightAfterKg === "number"
          ? result.remainingWeightAfterKg
          : null;
      const isBest = result.isBest === true;

      const lines = [
        `He analizado el pedido **${orderId}** de tu consulta con los datos vigentes del tablero.\n`,
        `${isBest ? "La mejor alternativa es" : "La alternativa resaltada es"} **${routeCode} (${routeName})**:`,
        `- **Motivo:** ${reason}`,
        score !== null ? `- **Puntuación:** ${score}/100` : null,
        projectedWeight !== null && maxWeight !== null
          ? `- **Carga proyectada:** ${projectedWeight}/${maxWeight} kg${
              utilization !== null ? ` (${utilization}%)` : ""
            }`
          : null,
        projectedStops !== null && maxStops !== null
          ? `- **Paradas:** ${projectedStops}/${maxStops}`
          : null,
        remainingAfter !== null
          ? `- **Margen tras el traslado:** quedarían **${remainingAfter} kg** disponibles`
          : null,
        `\nPuedes confirmar el traslado directamente en la tarjeta, sin escribir otro mensaje. El tablero volverá a validar la ruta antes de mover.`,
      ].filter((line): line is string => Boolean(line));

      return { kind: "text", text: lines.join("\n") };
    }

    if (result?.action === "move_pending_confirmation") {
      const orderId = String(result.orderId ?? "");
      const fromCode = String(result.fromRouteCode ?? result.fromRouteId ?? "");
      const toCode = String(result.targetRouteCode ?? result.targetRouteId ?? "");

      return {
        kind: "text",
        text:
          `He preparado el traslado de **${orderId}** de **${fromCode}** a **${toCode}** con los datos vigentes.\n\n` +
          `Todavía **no se ha aplicado**: revisa el destino y pulsa **Confirmar traslado a ${toCode}** en la tarjeta. El tablero volverá a validar la compatibilidad al confirmar.`,
      };
    }

    if (result?.action === "moved") {
      const orderId = String(result.orderId ?? "");
      const fromCode = String(result.fromCode ?? result.fromRouteId ?? "");
      const toCode = String(result.toCode ?? result.toRouteId ?? "");
      return {
        kind: "text",
        text: `Listo: el pedido **${orderId}** se ha reasignado de **${fromCode}** a **${toCode}** y el tablero ha recalculado la ocupación de ambas rutas.`,
      };
    }

    if (result?.action === "cleared") {
      return {
        kind: "text",
        text: "He quitado el resaltado de recomendación en el tablero. Selecciona otro pedido cuando quieras analizar una nueva alternativa.",
      };
    }

    return {
      kind: "text",
      text: "Acción completada en el tablero. ¿Quieres revisar otro pedido o comparar la capacidad de las rutas?",
    };
  }

  const userText = extractMessageText(lastMessage).trim();
  const lower = userText.toLowerCase();

  // Check if user wants to clear highlight
  if (
    (lower.includes("limpia") ||
      lower.includes("quita") ||
      lower.includes("descarta") ||
      lower.includes("oculta")) &&
    availableTools.has("clearRouteHighlight")
  ) {
    return { kind: "tool", toolName: "clearRouteHighlight", args: {} };
  }

  // Resolution priority for "este pedido":
  // 1. An explicit ID written in the message.
  // 2. The order bound to this query when it was submitted.
  // 3. The order currently selected on screen (fallback only).
  const orderIdMatch = userText.match(/PED-\d+/i);
  const explicitOrder = orderIdMatch
    ? board.orders.find(
        (order) =>
          order.id.toUpperCase() === orderIdMatch[0].toUpperCase(),
      ) ?? null
    : null;
  const boundOrder =
    board.queryBinding && board.queryBinding.orderId
      ? board.orders.find(
          (order) => order.id === board.queryBinding?.orderId,
        ) ??
        board.queryBinding.order ??
        null
      : null;
  const targetOrder = explicitOrder ?? boundOrder ?? board.selectedOrder;

  // Summary question about routes capacity without needing a selected order
  if (
    !targetOrder &&
    (lower.includes("capacidad") ||
      lower.includes("rutas") ||
      lower.includes("estado"))
  ) {
    if (board.routes.length === 0) {
      return {
        kind: "text",
        text: "Todavía no recibo rutas desde el tablero. Recarga la vista o selecciona un pedido.",
      };
    }
    const summaryLines = board.routes
      .map(
        (route) =>
          `- **${route.id}** (${route.name}): ${route.currentWeightKg}/${route.maxWeightKg} kg (${route.utilizationPct}%), ${route.remainingStops} paradas libres`,
      )
      .join("\n");
    return {
      kind: "text",
      text: `Este es el estado actual de ocupación en el tablero:\n\n${summaryLines}\n\nHaz clic en cualquier pedido para que evalúe si conviene moverlo a otra ruta.`,
    };
  }

  if (!targetOrder) {
    return {
      kind: "text",
      text: "No veo ningún pedido seleccionado ahora mismo en el tablero. Haz clic en cualquier tarjeta de pedido (por ejemplo **PED-4812**) y vuelve a preguntarme «¿Puedo mover este pedido a otra ruta?».",
    };
  }

  const evaluations = evaluateRouteAlternatives(targetOrder, board.routes);
  const bestFeasible = evaluations.find((evaluation) => evaluation.feasible);

  // Check if user explicitly asked to move/confirm/assign the order
  const wantsToMove =
    /\b(mu[eé]velo|moverlo|mueve|c[aá]mbialo|cambia|confirma|aplica|traslada|as[ií]gnalo|reasigna)\b/i.test(
      userText,
    ) && !userText.includes("?");

  if (wantsToMove && availableTools.has("moveOrderToRoute")) {
    const routeMatch = userText.match(/RUTA-(?:MAD-)?0?\d+/i);
    let chosenRoute = bestFeasible?.route ?? null;

    if (routeMatch) {
      const normalized = routeMatch[0].toUpperCase();
      chosenRoute =
        board.routes.find(
          (route) =>
            route.id.toUpperCase() === normalized ||
            route.code.toUpperCase() === normalized,
        ) ?? chosenRoute;
    } else if (board.highlightedRecommendation?.orderId === targetOrder.id) {
      chosenRoute =
        board.routes.find(
          (route) =>
            route.id ===
            board.highlightedRecommendation?.recommendedRouteId,
        ) ?? chosenRoute;
    }

    if (!chosenRoute) {
      return {
        kind: "text",
        text: `No encontré una ruta válida disponible para mover **${targetOrder.id}**.`,
      };
    }

    const evalForChosen = evaluations.find(
      (evaluation) => evaluation.route.id === chosenRoute?.id,
    );
    if (evalForChosen && !evalForChosen.feasible) {
      return {
        kind: "text",
        text: `No es seguro mover **${targetOrder.id}** a **${chosenRoute.id}**: ${evalForChosen.blockers.join(" ")}`,
      };
    }

    return {
      kind: "tool",
      toolName: "moveOrderToRoute",
      args: {
        orderId: targetOrder.id,
        targetRouteId: chosenRoute.id,
      },
    };
  }

  // Default: evaluate and highlight the best alternative route on the
  // board. If none is feasible, still call the tool so the chat card
  // explains the blockers instead of only writing text.
  if (availableTools.has("highlightAlternativeRoute")) {
    return {
      kind: "tool",
      toolName: "highlightAlternativeRoute",
      args: {
        orderId: targetOrder.id,
        ...(bestFeasible
          ? { recommendedRouteId: bestFeasible.route.id }
          : {}),
      },
    };
  }

  if (!bestFeasible) {
    const blockersSummary = evaluations
      .map(
        (evaluation) =>
          `- **${evaluation.route.id}:** ${evaluation.blockers.join(" ")}`,
      )
      .join("\n");
    return {
      kind: "text",
      text: `He revisado el pedido **${targetOrder.id}** (${targetOrder.customer}, ${targetOrder.weightKg} kg, prioridad **${targetOrder.priority}**), pero ninguna ruta alternativa cumple todas las restricciones:\n\n${blockersSummary}`,
    };
  }

  const reason = bestFeasible.reasons.slice(0, 2).join(" ");

  return {
    kind: "text",
    text: `El pedido seleccionado es **${targetOrder.id}**. La mejor alternativa es **${bestFeasible.route.id} (${bestFeasible.route.name})**: ${reason}`,
  };
}

function estimateUsage(text: string) {
  const tokens = Math.max(1, Math.ceil(text.length / 4));
  return {
    inputTokens: 0,
    outputTokens: tokens,
    totalTokens: tokens,
  };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createTextStream(
  response: Extract<DemoResponse, { kind: "text" }>,
  options: DemoModelCallOptions,
): ReadableStream {
  const textId = `text-${randomUUID()}`;
  const chunks: string[] = [];
  const chunkSize = 24;
  const text = response.text;
  for (let index = 0; index < text.length; index += chunkSize) {
    chunks.push(text.slice(index, index + chunkSize));
  }
  if (chunks.length === 0) chunks.push("");

  let started = false;
  let chunkIndex = 0;

  return new ReadableStream({
    async pull(controller) {
      if (!started) {
        started = true;
        controller.enqueue({ type: "stream-start", warnings: [] });
        controller.enqueue({ type: "text-start", id: textId });
      }

      if (options.abortSignal?.aborted) {
        controller.close();
        return;
      }

      if (chunkIndex < chunks.length) {
        const delta = chunks[chunkIndex];
        chunkIndex += 1;
        if (delta) {
          controller.enqueue({ type: "text-delta", id: textId, delta });
        }
        if (chunkIndex < chunks.length) {
          await delay(10);
        }
        return;
      }

      controller.enqueue({ type: "text-end", id: textId });
      controller.enqueue({
        type: "finish",
        finishReason: "stop",
        usage: estimateUsage(text),
      });
      controller.close();
    },
  });
}

function createToolStream(
  response: Extract<DemoResponse, { kind: "tool" }>,
  toolCallId: string,
  serializedArgs: string,
): ReadableStream {
  return new ReadableStream({
    start(controller) {
      controller.enqueue({ type: "stream-start", warnings: [] });
      controller.enqueue({
        type: "tool-input-start",
        id: toolCallId,
        toolName: response.toolName,
      });
      controller.enqueue({
        type: "tool-input-delta",
        id: toolCallId,
        delta: serializedArgs,
      });
      controller.enqueue({
        type: "tool-input-end",
        id: toolCallId,
      });
      controller.enqueue({
        type: "tool-call",
        toolCallId,
        toolName: response.toolName,
        input: serializedArgs,
      });
      controller.enqueue({
        type: "finish",
        finishReason: "tool-calls",
        usage: estimateUsage(serializedArgs),
      });
      controller.close();
    },
  });
}

/**
 * Modelo local determinista compatible con el protocolo LanguageModelV2 de
 * Mastra. Permite que el modo demo use el mismo agente Mastra, Memory,
 * LibSQL y tools sin necesitar API keys ni salir a la red.
 */
export function createDemoLanguageModel(): MastraModelConfig {
  const demoModel = {
    specificationVersion: "v2" as const,
    provider: "demo",
    modelId: "logistics-rules-v1",
    supportedUrls: {},

    async doGenerate(options: DemoModelCallOptions) {
      const response = evaluateDemoTurn(options);

      if (response.kind === "tool") {
        return {
          content: [
            {
              type: "tool-call" as const,
              toolCallId: `call_${randomUUID().slice(0, 8)}`,
              toolName: response.toolName,
              input: JSON.stringify(response.args),
            },
          ],
          finishReason: "tool-calls" as const,
          usage: estimateUsage(JSON.stringify(response.args)),
          warnings: [],
        };
      }

      return {
        content: [{ type: "text" as const, text: response.text }],
        finishReason: "stop" as const,
        usage: estimateUsage(response.text),
        warnings: [],
      };
    },

    async doStream(options: DemoModelCallOptions) {
      const response = evaluateDemoTurn(options);
      const stream =
        response.kind === "tool"
          ? createToolStream(
              response,
              `call_${randomUUID().slice(0, 8)}`,
              JSON.stringify(response.args),
            )
          : createTextStream(response, options);

      return { stream };
    },
  };

  return demoModel as unknown as MastraModelConfig;
}
