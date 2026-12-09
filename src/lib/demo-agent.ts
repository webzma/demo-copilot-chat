import { randomUUID } from "node:crypto";
import { EventType, type BaseEvent, type Message } from "@ag-ui/client";
import { BuiltInAgent } from "@copilotkit/runtime/v2";
import {
  evaluateRouteAlternatives,
  type HighlightRecommendation,
  type LogisticsOrder,
  type QueryOrderBinding,
  type RouteWithMetrics,
} from "./logistics-data";

interface ParsedBoardContext {
  selectedOrder: LogisticsOrder | null;
  queryBinding: QueryOrderBinding | null;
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
  let queryBinding: QueryOrderBinding | null = null;
  let routes: RouteWithMetrics[] = [];
  let orders: LogisticsOrder[] = [];
  let highlightedRecommendation: HighlightRecommendation | null = null;

  for (const entry of contextEntries ?? []) {
    const desc = entry.description.toLowerCase();
    const parsed = tryParseJson<unknown>(entry.value);

    if (
      desc.includes("query_order_binding") ||
      desc.includes("pedido ligado a la consulta")
    ) {
      if (parsed && typeof parsed === "object" && "orderId" in parsed) {
        queryBinding = parsed as QueryOrderBinding;
      }
    } else if (desc.includes("selected_order") || desc.includes("pedido seleccionado")) {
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

  return {
    selectedOrder,
    queryBinding,
    routes,
    orders,
    highlightedRecommendation,
  };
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

        if (result?.ok === false) {
          const orderId = String(result.orderId ?? "");
          const action = String(result.action ?? "");
          const error = String(
            result.error ?? "La operación no se pudo completar con los datos vigentes.",
          );
          const blockers = Array.isArray(result.blockers)
            ? result.blockers.map((blocker) => String(blocker))
            : [];
          const isMoveRejected = action === "move_rejected";

          yield* streamTextResponse(
            (isMoveRejected
              ? `No se ha movido${orderId ? ` **${orderId}**` : " el pedido"}: la ruta destino no es compatible.\n\n`
              : `No hay una ruta válida${orderId ? ` para **${orderId}**` : ""} en este momento.\n\n`) +
              `${error}\n` +
              (blockers.length
                ? `\n${blockers.map((blocker) => `- ${blocker}`).join("\n")}\n`
                : "") +
              `\nNo se ha resaltado ninguna ruta ni se ofrece el traslado en la tarjeta.`,
          );
          return;
        }

        if (result?.action === "highlighted") {
          const orderId = String(result.orderId ?? "");
          const routeId = String(result.recommendedRouteId ?? "");
          const routeCode = String(result.routeCode ?? routeId);
          const routeName = String(result.routeName ?? routeId);
          const reason = String(result.reason ?? "");
          const score = typeof result.score === "number" ? result.score : null;
          const projectedWeight =
            typeof result.projectedWeightKg === "number" ? result.projectedWeightKg : null;
          const maxWeight =
            typeof result.maxWeightKg === "number" ? result.maxWeightKg : null;
          const utilization =
            typeof result.projectedUtilizationPct === "number"
              ? result.projectedUtilizationPct
              : null;
          const projectedStops =
            typeof result.projectedStops === "number" ? result.projectedStops : null;
          const maxStops = typeof result.maxStops === "number" ? result.maxStops : null;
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

          yield* streamTextResponse(lines.join("\n"));
          return;
        }

        if (result?.action === "move_pending_confirmation") {
          const orderId = String(result.orderId ?? "");
          const fromCode = String(result.fromRouteCode ?? result.fromRouteId ?? "");
          const toCode = String(result.targetRouteCode ?? result.targetRouteId ?? "");

          yield* streamTextResponse(
            `He preparado el traslado de **${orderId}** de **${fromCode}** a **${toCode}** con los datos vigentes.\n\n` +
              `Todavía **no se ha aplicado**: revisa el destino y pulsa **Confirmar traslado a ${toCode}** en la tarjeta. El tablero volverá a validar la compatibilidad al confirmar.`,
          );
          return;
        }

        if (result?.action === "moved") {
          const orderId = String(result.orderId ?? "");
          const fromCode = String(result.fromCode ?? result.fromRouteId ?? "");
          const toCode = String(result.toCode ?? result.toRouteId ?? "");
          yield* streamTextResponse(
            `Listo: el pedido **${orderId}** se ha reasignado de **${fromCode}** a **${toCode}** y el tablero ha recalculado la ocupación de ambas rutas.`,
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

      // Resolution priority for "este pedido":
      // 1. An explicit ID written in the message.
      // 2. The order bound to this query when it was submitted.
      // 3. The order currently selected on screen (fallback only).
      const orderIdMatch = userText.match(/PED-\d+/i);
      const explicitOrder = orderIdMatch
        ? board.orders.find((o) => o.id.toUpperCase() === orderIdMatch[0].toUpperCase()) ?? null
        : null;
      const boundOrder =
        board.queryBinding && board.queryBinding.orderId
          ? board.orders.find((o) => o.id === board.queryBinding?.orderId) ??
            board.queryBinding.order ??
            null
          : null;
      const targetOrder = explicitOrder ?? boundOrder ?? board.selectedOrder;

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
        });
        return;
      }

      // Default: evaluate and highlight the best alternative route on the
      // board. If none is feasible, still call the tool so the chat card
      // explains the blockers instead of only writing text.
      if (availableTools.has("highlightAlternativeRoute")) {
        yield* emitToolCall("highlightAlternativeRoute", {
          orderId: targetOrder.id,
          ...(bestFeasible ? { recommendedRouteId: bestFeasible.route.id } : {}),
        });
        return;
      }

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

      yield* streamTextResponse(
        `El pedido seleccionado es **${targetOrder.id}**. La mejor alternativa es **${bestFeasible.route.id} (${bestFeasible.route.name})**: ${reason}`,
      );
    },
  });
}
