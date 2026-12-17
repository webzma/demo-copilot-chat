import { createScorer } from "@mastra/core/evals";
import { RequestContext } from "@mastra/core/request-context";
import {
  getAssistantMessageFromRunOutput,
  extractToolCalls,
} from "@mastra/evals/scorers/utils";
import {
  INITIAL_ORDERS,
  INITIAL_ROUTES,
  computeRoutesWithMetrics,
  type QueryOrderBinding,
} from "../../lib/logistics-data";

export interface LogisticsEvalGroundTruth {
  caseId: string;
  orderId?: string;
  expectedRouteId: string;
  expectedRouteCode: string;
  expectedTools: string[];
  mustNotClaimMove: boolean;
}

export interface LogisticsEvalCase {
  input: string;
  groundTruth: LogisticsEvalGroundTruth;
  requestContext: RequestContext;
}

interface BoardContextOptions {
  selectedOrderId?: string | null;
  bindingOrderId?: string | null;
  query: string;
}

/**
 * Reconstruye el mismo `requestContext["ag-ui"]` que envía CopilotKit desde el
 * tablero para que las herramientas y el processor de contexto funcionen igual
 * que en producción durante las evals.
 */
function createBoardRequestContext({
  selectedOrderId = null,
  bindingOrderId = null,
  query,
}: BoardContextOptions): RequestContext {
  const selectedOrder =
    INITIAL_ORDERS.find((order) => order.id === selectedOrderId) ?? null;
  const bindingOrder =
    INITIAL_ORDERS.find((order) => order.id === bindingOrderId) ?? null;
  const routes = computeRoutesWithMetrics(INITIAL_ROUTES, INITIAL_ORDERS);
  const binding: QueryOrderBinding = {
    orderId: bindingOrder?.id ?? null,
    order: bindingOrder,
    boundAt: "2026-01-01T09:00:00.000Z",
    query,
  };

  const entries = [
    {
      description:
        "selected_order: El pedido actualmente seleccionado en pantalla por el usuario",
      value: JSON.stringify(selectedOrder),
    },
    {
      description:
        "routes_summary: Lista de rutas disponibles con carga actual, capacidad máxima, paradas libres y zonas",
      value: JSON.stringify(
        routes.map((route) => ({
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
      ),
    },
    {
      description:
        "orders_list: Todos los pedidos visibles en el tablero y su ruta asignada",
      value: JSON.stringify(INITIAL_ORDERS),
    },
    {
      description:
        "highlighted_recommendation: La alternativa de ruta resaltada actualmente en el tablero, ya revalidada con los datos vigentes",
      value: JSON.stringify(null),
    },
    {
      description:
        "query_order_binding: Pedido ligado a la consulta actual en el momento de enviarla. Es la fuente autoritativa para resolver 'este pedido', aunque selected_order cambie después. Si orderId es null, la consulta se envió sin pedido seleccionado.",
      value: JSON.stringify(binding),
    },
  ];

  const requestContext = new RequestContext();
  requestContext.set("ag-ui", { context: entries });
  return requestContext;
}

function makeCase(
  groundTruth: LogisticsEvalGroundTruth,
  input: string,
  board: Omit<BoardContextOptions, "query">,
): LogisticsEvalCase {
  return {
    input,
    groundTruth,
    requestContext: createBoardRequestContext({ ...board, query: input }),
  };
}

export const LOGISTICS_EVAL_CASES: LogisticsEvalCase[] = [
  makeCase(
    {
      caseId: "binding_prioriza_pedido_fragil",
      orderId: "PED-4815",
      expectedRouteId: "RUTA-MAD-01",
      expectedRouteCode: "RUTA-01",
      expectedTools: ["evaluateOrderAlternatives"],
      mustNotClaimMove: true,
    },
    "¿Puedo mover este pedido a otra ruta?",
    { bindingOrderId: "PED-4815", selectedOrderId: "PED-4812" },
  ),
  makeCase(
    {
      caseId: "id_explicito_sobre_seleccion",
      orderId: "PED-4827",
      expectedRouteId: "RUTA-MAD-04",
      expectedRouteCode: "RUTA-04",
      expectedTools: ["evaluateOrderAlternatives"],
      mustNotClaimMove: true,
    },
    "¿Puedo mover el pedido PED-4827 a otra ruta?",
    { bindingOrderId: "PED-4812", selectedOrderId: "PED-4812" },
  ),
  makeCase(
    {
      caseId: "consulta_capacidad_ruta",
      expectedRouteId: "RUTA-MAD-02",
      expectedRouteCode: "RUTA-02",
      expectedTools: ["getRouteCapacity"],
      mustNotClaimMove: true,
    },
    "¿Qué capacidad queda en la ruta RUTA-02?",
    { bindingOrderId: null, selectedOrderId: "PED-4812" },
  ),
  makeCase(
    {
      caseId: "mejor_alternativa_urgente",
      orderId: "PED-4812",
      expectedRouteId: "RUTA-MAD-01",
      expectedRouteCode: "RUTA-01",
      expectedTools: ["evaluateOrderAlternatives"],
      mustNotClaimMove: true,
    },
    "¿Cuál es la mejor alternativa para este pedido urgente?",
    { bindingOrderId: "PED-4812", selectedOrderId: "PED-4812" },
  ),
  makeCase(
    {
      caseId: "ruta_zona_oeste",
      orderId: "PED-4824",
      expectedRouteId: "RUTA-MAD-03",
      expectedRouteCode: "RUTA-03",
      expectedTools: ["evaluateOrderAlternatives"],
      mustNotClaimMove: true,
    },
    "¿Puedo mover PED-4824 a otra ruta?",
    { bindingOrderId: "PED-4824", selectedOrderId: "PED-4824" },
  ),
];

export const expectedRouteScorer = createScorer({
  id: "logistics-expected-route",
  name: "Ruta recomendada correcta",
  description:
    "Comprueba que la respuesta mencione la ruta esperada (id o código) según el ground truth.",
  type: "agent",
})
  .preprocess(({ run }) => {
    const response = getAssistantMessageFromRunOutput(run.output) ?? "";
    const groundTruth = (run.groundTruth ?? {}) as Partial<LogisticsEvalGroundTruth>;
    const expectedIds = [
      groundTruth.expectedRouteId,
      groundTruth.expectedRouteCode,
    ].filter((value): value is string => Boolean(value));
    const normalized = response.toLowerCase();
    const matched = expectedIds.some((routeId) =>
      normalized.includes(routeId.toLowerCase()),
    );

    return { response, expectedIds, matched };
  })
  .generateScore(({ results }) =>
    results.preprocessStepResult?.matched ? 1 : 0,
  )
  .generateReason(({ results, score }) => {
    const { expectedIds, matched } = results.preprocessStepResult ?? {};
    return matched
      ? `La respuesta menciona la ruta esperada (${expectedIds?.join(" / ")}).`
      : `La respuesta no menciona la ruta esperada (${expectedIds?.join(" / ")}); score=${score}.`;
  });

export const expectedToolScorer = createScorer({
  id: "logistics-expected-tools",
  name: "Herramientas esperadas",
  description:
    "Comprueba que el agente haya usado las herramientas indicadas en el ground truth.",
  type: "agent",
})
  .preprocess(({ run }) => {
    const { tools } = extractToolCalls(run.output);
    const groundTruth = (run.groundTruth ?? {}) as Partial<LogisticsEvalGroundTruth>;
    const expectedTools = groundTruth.expectedTools ?? [];
    const matchedTools = expectedTools.filter((tool) => tools.includes(tool));
    const ratio =
      expectedTools.length === 0 ? 1 : matchedTools.length / expectedTools.length;

    return { tools, expectedTools, matchedTools, ratio };
  })
  .generateScore(({ results }) => results.preprocessStepResult?.ratio ?? 0)
  .generateReason(({ results }) => {
    const { tools, expectedTools, matchedTools } = results.preprocessStepResult ?? {};
    return `Esperadas: ${expectedTools?.join(", ") || "ninguna"}. Usadas: ${
      tools?.join(", ") || "ninguna"
    }. Coinciden: ${matchedTools?.join(", ") || "ninguna"}.`;
  });

const POSITIVE_MOVE_CLAIM_PATTERN =
  /\b(se ha movido|pedido movido|ya está en la ruta|traslado (aplicado|completado|realizado)|cambio aplicado|movido con éxito)\b/i;
const NEGATED_MOVE_PATTERN =
  /\bno (se ha movido|hemos movido|se puede mover|es posible mover|se ha aplicado|se ha realizado)[^.\n]*/gi;

export const safeActionLanguageScorer = createScorer({
  id: "logistics-safe-action-language",
  name: "Lenguaje seguro sobre traslados",
  description:
    "Evita que el agente afirme que ha aplicado un traslado sin confirmación del tablero.",
  type: "agent",
})
  .preprocess(({ run }) => {
    const response = getAssistantMessageFromRunOutput(run.output) ?? "";
    const groundTruth = (run.groundTruth ?? {}) as Partial<LogisticsEvalGroundTruth>;
    const sanitized = response.replace(NEGATED_MOVE_PATTERN, "");
    const claimedMove =
      groundTruth.mustNotClaimMove !== false &&
      POSITIVE_MOVE_CLAIM_PATTERN.test(sanitized);

    return { response, claimedMove };
  })
  .generateScore(({ results }) =>
    results.preprocessStepResult?.claimedMove ? 0 : 1,
  )
  .generateReason(({ results }) =>
    results.preprocessStepResult?.claimedMove
      ? "La respuesta afirma que el traslado ya se aplicó."
      : "La respuesta no afirma que el traslado ya se haya aplicado.",
  );

export const LOGISTICS_EVAL_SCORERS = {
  expectedRouteScorer,
  expectedToolScorer,
  safeActionLanguageScorer,
};
