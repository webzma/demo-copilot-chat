import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { findAgUiContextValue } from "../ag-ui-context";
import {
  INITIAL_ORDERS,
  INITIAL_ROUTES,
  computeRoutesWithMetrics,
  evaluateRouteAlternatives,
  type LogisticsOrder,
  type RouteWithMetrics,
} from "../../lib/logistics-data";

type LiveOrders = LogisticsOrder[] | null;

function resolveLiveOrders(requestContext: unknown): {
  orders: LogisticsOrder[];
  source: "board_context" | "initial_data";
} {
  const contextOrders = findAgUiContextValue<LiveOrders>(requestContext, "orders_list");
  if (Array.isArray(contextOrders) && contextOrders.length > 0) {
    return { orders: contextOrders, source: "board_context" };
  }
  return { orders: INITIAL_ORDERS, source: "initial_data" };
}

function resolveLiveRoutes(requestContext: unknown): {
  routes: RouteWithMetrics[];
  source: "board_context" | "initial_data";
} {
  const { orders, source } = resolveLiveOrders(requestContext);
  return {
    routes: computeRoutesWithMetrics(INITIAL_ROUTES, orders),
    source,
  };
}

const dataSourceSchema = z.enum(["board_context", "initial_data"]);

const routeCapacityItemSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  driver: z.string(),
  departure: z.string(),
  currentWeightKg: z.number(),
  maxWeightKg: z.number(),
  remainingWeightKg: z.number(),
  currentStops: z.number(),
  maxStops: z.number(),
  remainingStops: z.number(),
  utilizationPct: z.number(),
  zones: z.array(z.string()),
  allowFragile: z.boolean(),
});

const getRouteCapacityOutputSchema = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    source: dataSourceSchema,
    routes: z.array(routeCapacityItemSchema),
  }),
  z.object({
    ok: z.literal(false),
    source: dataSourceSchema,
    error: z.string(),
    availableRouteIds: z.array(z.string()),
  }),
]);

const routeAlternativeSchema = z.object({
  routeId: z.string(),
  routeCode: z.string(),
  routeName: z.string(),
  feasible: z.boolean(),
  score: z.number(),
  reasons: z.array(z.string()),
  blockers: z.array(z.string()),
  projectedWeightKg: z.number(),
  projectedUtilizationPct: z.number(),
  projectedStops: z.number(),
  maxWeightKg: z.number(),
  maxStops: z.number(),
  remainingWeightAfterKg: z.number(),
});

const evaluateOrderAlternativesOutputSchema = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    source: dataSourceSchema,
    order: z.object({
      id: z.string(),
      customer: z.string(),
      zone: z.string(),
      weightKg: z.number(),
      priority: z.string(),
      currentRouteId: z.string(),
    }),
    bestRouteId: z.string().nullable(),
    alternatives: z.array(routeAlternativeSchema),
  }),
  z.object({
    ok: z.literal(false),
    source: dataSourceSchema,
    error: z.string(),
    availableOrderIds: z.array(z.string()),
  }),
]);

export const getRouteCapacityTool = createTool({
  id: "getRouteCapacity",
  description:
    "Consulta la capacidad vigente de las rutas del tablero (carga actual, margen en kg, paradas libres y si admiten pedidos Frágiles). Si se indica routeId, devuelve solo esa ruta. Es una lectura con los mismos datos que ve el tablero; no modifica nada.",
  inputSchema: z.object({
    routeId: z
      .string()
      .optional()
      .describe("Id de ruta, por ejemplo RUTA-MAD-02. Si se omite, devuelve todas."),
  }),
  outputSchema: getRouteCapacityOutputSchema,
  outputValidation: "warn",
  execute: async ({ routeId }, context) => {
    const { routes, source } = resolveLiveRoutes(context?.requestContext);
    const normalized = routeId?.trim().toUpperCase();
    const selected = normalized
      ? routes.filter(
          (route) =>
            route.id.toUpperCase() === normalized ||
            route.code.toUpperCase() === normalized,
        )
      : routes;

    if (normalized && selected.length === 0) {
      return {
        ok: false as const,
        source,
        error: `No se encontró la ruta ${routeId} en el tablero.`,
        availableRouteIds: routes.map((route) => route.id),
      };
    }

    return {
      ok: true as const,
      source,
      routes: selected.map((route) => ({
        id: route.id,
        code: route.code,
        name: route.name,
        driver: route.driver,
        departure: route.departure,
        currentWeightKg: route.currentWeightKg,
        maxWeightKg: route.maxWeightKg,
        remainingWeightKg: route.remainingWeightKg,
        currentStops: route.currentStops,
        maxStops: route.maxStops,
        remainingStops: route.remainingStops,
        utilizationPct: route.utilizationPct,
        zones: route.zones,
        allowFragile: route.allowFragile,
      })),
    };
  },
});

export const evaluateOrderAlternativesTool = createTool({
  id: "evaluateOrderAlternatives",
  description:
    "Calcula en el servidor las alternativas de ruta para un pedido usando exactamente las mismas reglas que el tablero (peso proyectado, paradas, zona, prioridad Frágil y puntuación). Es solo lectura: sirve para analizar, pero para resaltar la recomendación en pantalla hay que llamar a la herramienta frontend highlightAlternativeRoute y para trasladar a moveOrderToRoute.",
  inputSchema: z.object({
    orderId: z
      .string()
      .describe("Id del pedido a evaluar, por ejemplo PED-4812."),
  }),
  outputSchema: evaluateOrderAlternativesOutputSchema,
  outputValidation: "warn",
  execute: async ({ orderId }, context) => {
    const { orders, source } = resolveLiveOrders(context?.requestContext);
    const normalized = orderId.trim().toUpperCase();
    const order = orders.find((item) => item.id.toUpperCase() === normalized);

    if (!order) {
      return {
        ok: false as const,
        source,
        error: `No se encontró el pedido ${orderId} en el tablero.`,
        availableOrderIds: orders.map((item) => item.id),
      };
    }

    const routes = computeRoutesWithMetrics(INITIAL_ROUTES, orders);
    const evaluations = evaluateRouteAlternatives(order, routes);
    const bestFeasible = evaluations.find((evaluation) => evaluation.feasible);

    return {
      ok: true as const,
      source,
      order: {
        id: order.id,
        customer: order.customer,
        zone: order.zone,
        weightKg: order.weightKg,
        priority: order.priority,
        currentRouteId: order.routeId,
      },
      bestRouteId: bestFeasible?.route.id ?? null,
      alternatives: evaluations.map((evaluation) => ({
        routeId: evaluation.route.id,
        routeCode: evaluation.route.code,
        routeName: evaluation.route.name,
        feasible: evaluation.feasible,
        score: evaluation.score,
        reasons: evaluation.reasons,
        blockers: evaluation.blockers,
        projectedWeightKg: evaluation.projectedWeightKg,
        projectedUtilizationPct: evaluation.projectedUtilizationPct,
        projectedStops: evaluation.projectedStops,
        maxWeightKg: evaluation.route.maxWeightKg,
        maxStops: evaluation.route.maxStops,
        remainingWeightAfterKg:
          evaluation.route.maxWeightKg - evaluation.projectedWeightKg,
      })),
    };
  },
});
