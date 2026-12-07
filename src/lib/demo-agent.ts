import { randomUUID } from "node:crypto";
import { EventType, type BaseEvent, type Message } from "@ag-ui/client";
import { BuiltInAgent } from "@copilotkit/runtime/v2";
import {
  evaluateRouteAlternatives,
  type HighlightRecommendation,
  type LogisticsOrder,
  type RouteWithMetrics,
} from "./logistics-data";

interface ParsedBoardContext {
  selectedOrder: LogisticsOrder | null;
  routes: RouteWithMetrics[];
  orders: LogisticsOrder[];
  highlightedRecommendation: HighlightRecommendation | null;
}

function tryParseJson<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function extractBoardContext(
  contextEntries: Array<{ description: string; value: string }> | undefined,
): ParsedBoardContext {
  let selectedOrder: LogisticsOrder | null = null;
  let routes: RouteWithMetrics[] = [];
  let orders: LogisticsOrder[] = [];
  let highlightedRecommendation: HighlightRecommendation | null = null;

  for (const entry of contextEntries ?? []) {
    const desc = entry.description.toLowerCase();
    const parsed = tryParseJson<unknown>(entry.value);

    if (desc.includes("selected_order") || desc.includes("pedido seleccionado")) {
      if (parsed && typeof parsed === "object" && "id" in parsed) {
        selectedOrder = parsed as LogisticsOrder;
      }
    } else if (desc.includes("routes_summary") || desc.includes("rutas disponibles")) {
      if (Array.isArray(parsed)) {
        routes = parsed as RouteWithMetrics[];
      }
    } else if (desc.includes("orders_list") || desc.includes("lista de pedidos")) {
      if (Array.isArray(parsed)) {
        orders = parsed as LogisticsOrder[];
      }
    } else if (desc.includes("highlighted_recommendation") || desc.includes("ruta resaltada")) {
      if (parsed && typeof parsed === "object" && "recommendedRouteId" in parsed) {
        highlightedRecommendation = parsed as HighlightRecommendation;
      }
    }
  }

  return { selectedOrder, routes, orders, highlightedRecommendation };
}

function extractMessageText(message: Message | undefined): string {
  if (!message) return "";
  if (typeof message.content === "string") return message.content;
  if (Array.isArray(message.content)) {
    return message.content
      .map((part) => {
        if (part && typeof part === "object" && "text" in part && typeof part.text === "string") {
          return part.text;
        }
        return "";
      })
      .join(" ");
  }
  return "";
}

async function* streamTextResponse(text: string): AsyncGenerator<BaseEvent> {
  const messageId = randomUUID();
  const chunkSize = 24;

  for (let i = 0; i < text.length; i += chunkSize) {
    yield {
      type: EventType.TEXT_MESSAGE_CHUNK,
      role: "assistant",
      messageId,
      delta: text.slice(i, i + chunkSize),
    };
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

function* emitToolCall(
  toolName: string,
  args: Record<string, unknown>,
): Generator<BaseEvent> {
  const parentMessageId = randomUUID();
  const toolCallId = `call_${randomUUID().slice(0, 8)}`;

  yield {
    type: EventType.TOOL_CALL_START,
    parentMessageId,
    toolCallId,
    toolCallName: toolName,
  };
  yield {
    type: EventType.TOOL_CALL_ARGS,
    toolCallId,
    delta: JSON.stringify(args),
  };
  yield {
    type: EventType.TOOL_CALL_END,
    toolCallId,
  };
}

export function createDemoLogisticsAgent(): BuiltInAgent {
  return new BuiltInAgent({
    name: "default",
    type: "custom",
    factory: async function* (ctx) {
      const messages = ctx.input.messages ?? [];
      const lastMessage = messages[messages.length - 1];
      const availableTools = new Set((ctx.input.tools ?? []).map((t) => t.name));
      const board = extractBoardContext(ctx.input.context);

      // Follow-up turn right after a frontend tool executed in the browser
      if (lastMessage?.role === "tool") {
        const result = tryParseJson<Record<string, unknown>>(
          typeof lastMessage.content === "string" ? lastMessage.content : "",
        );

        if (result?.action === "highlighted") {
          const orderId = String(result.orderId ?? "");
          const routeId = String(result.recommendedRouteId ?? "");
          const routeName = String(result.routeName ?? routeId);
          const reason = String(result.reason ?? "");
          const remainingAfter = result.remainingWeightAfterKg;

          yield* streamTextResponse(
            `He analizado el pedido **${orderId}** que tienes seleccionado en pantalla.\n\n` +
              `Sí, puedes moverlo. He resaltado en el tablero la ruta **${routeId} (${routeName})** como la mejor alternativa:\n` +
              `- **Motivo:** ${reason}\n` +
              (remainingAfter !== undefined
                ? `- **Margen tras el traslado:** quedarían **${remainingAfter} kg** disponibles.\n\n`
                : "\n") +
              `Si te encaja, dime **"Muévelo a esa ruta"** o pulsa **"Confirmar traslado aquí"** directamente en la tarjeta resaltada.`,
          );
          return;
        }

        if (result?.action === "moved") {
          const orderId = String(result.orderId ?? "");
          const fromRouteId = String(result.fromRouteId ?? "");
          const toRouteId = String(result.toRouteId ?? "");
          yield* streamTextResponse(
            `Listo: he reasignado el pedido **${orderId}** desde **${fromRouteId}** hacia **${toRouteId}** y he recalculado la ocupación de ambas rutas en el tablero.`,
          );
          return;
        }

        if (result?.action === "cleared") {
          yield* streamTextResponse(
            "He quitado el resaltado de recomendación en el tablero. Selecciona otro pedido cuando quieras analizar una nueva alternativa.",
          );
          return;
        }

        yield* streamTextResponse(
          "Acción completada en el tablero. ¿Quieres revisar otro pedido o comparar la capacidad de las rutas?",
        );
        return;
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
        yield* emitToolCall("clearRouteHighlight", {});
        return;
      }

      // Check if user mentioned an explicit order ID in text, otherwise use selectedOrder from context
      const orderIdMatch = userText.match(/PED-\d+/i);
      const explicitOrder = orderIdMatch
        ? board.orders.find((o) => o.id.toUpperCase() === orderIdMatch[0].toUpperCase()) ?? null
        : null;
      const targetOrder = explicitOrder ?? board.selectedOrder;

      // Summary question about routes capacity without needing a selected order
      if (
        !targetOrder &&
        (lower.includes("capacidad") || lower.includes("rutas") || lower.includes("estado"))
      ) {
        if (board.routes.length === 0) {
          yield* streamTextResponse(
            "Todavía no recibo rutas desde el tablero. Recarga la vista o selecciona un pedido.",
          );
          return;
        }
        const summaryLines = board.routes
          .map(
            (r) =>
              `- **${r.id}** (${r.name}): ${r.currentWeightKg}/${r.maxWeightKg} kg (${r.utilizationPct}%), ${r.remainingStops} paradas libres`,
          )
          .join("\n");
        yield* streamTextResponse(
          `Este es el estado actual de ocupación en el tablero:\n\n${summaryLines}\n\nHaz clic en cualquier pedido para que evalúe si conviene moverlo a otra ruta.`,
        );
        return;
      }

      if (!targetOrder) {
        yield* streamTextResponse(
          "No veo ningún pedido seleccionado ahora mismo en el tablero. Haz clic en cualquier tarjeta de pedido (por ejemplo **PED-4812**) y vuelve a preguntarme «¿Puedo mover este pedido a otra ruta?».",
        );
        return;
      }

      const evaluations = evaluateRouteAlternatives(targetOrder, board.routes);
      const bestFeasible = evaluations.find((ev) => ev.feasible);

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
              (r) =>
                r.id.toUpperCase() === normalized ||
                r.code.toUpperCase() === normalized,
            ) ?? chosenRoute;
        } else if (board.highlightedRecommendation?.orderId === targetOrder.id) {
          chosenRoute =
            board.routes.find(
              (r) => r.id === board.highlightedRecommendation?.recommendedRouteId,
            ) ?? chosenRoute;
        }

        if (!chosenRoute) {
          yield* streamTextResponse(
            `No encontré una ruta válida disponible para mover **${targetOrder.id}**.`,
          );
          return;
        }

        const evalForChosen = evaluations.find((e) => e.route.id === chosenRoute?.id);
        if (evalForChosen && !evalForChosen.feasible) {
          yield* streamTextResponse(
            `No es seguro mover **${targetOrder.id}** a **${chosenRoute.id}**: ${evalForChosen.blockers.join(" ")}`,
          );
          return;
        }

        yield* emitToolCall("moveOrderToRoute", {
          orderId: targetOrder.id,
          targetRouteId: chosenRoute.id,
          reason:
            evalForChosen?.reasons.slice(0, 2).join(" ") ||
            "Reasignación solicitada desde el copiloto.",
        });
        return;
      }

      // Default: evaluate and highlight the best alternative route on the board
      if (!bestFeasible) {
        const blockersSummary = evaluations
          .map((ev) => `- **${ev.route.id}:** ${ev.blockers.join(" ")}`)
          .join("\n");
        yield* streamTextResponse(
          `He revisado el pedido **${targetOrder.id}** (${targetOrder.customer}, ${targetOrder.weightKg} kg, prioridad **${targetOrder.priority}**), pero ninguna ruta alternativa cumple todas las restricciones:\n\n${blockersSummary}`,
        );
        return;
      }

      const reason = bestFeasible.reasons.slice(0, 2).join(" ");

      if (availableTools.has("highlightAlternativeRoute")) {
        yield* emitToolCall("highlightAlternativeRoute", {
          orderId: targetOrder.id,
          recommendedRouteId: bestFeasible.route.id,
          reason,
          score: bestFeasible.score,
          projectedWeightKg: bestFeasible.projectedWeightKg,
          projectedStops: bestFeasible.route.currentStops + 1,
        });
        return;
      }

      yield* streamTextResponse(
        `El pedido seleccionado es **${targetOrder.id}**. La mejor alternativa es **${bestFeasible.route.id} (${bestFeasible.route.name})**: ${reason}`,
      );
    },
  });
}
