export type OrderPriority = "Urgente" | "Estándar" | "Frágil";

export interface LogisticsOrder {
  id: string;
  customer: string;
  address: string;
  zone: string;
  weightKg: number;
  priority: OrderPriority;
  timeWindow: string;
  routeId: string;
  notes?: string;
}

export interface LogisticsRoute {
  id: string;
  code: string;
  name: string;
  driver: string;
  vehicle: string;
  departure: string;
  maxWeightKg: number;
  maxStops: number;
  zones: string[];
  allowFragile: boolean;
}

export interface RouteWithMetrics extends LogisticsRoute {
  currentWeightKg: number;
  remainingWeightKg: number;
  currentStops: number;
  remainingStops: number;
  utilizationPct: number;
  orders: LogisticsOrder[];
}

export interface HighlightRecommendation {
  orderId: string;
  recommendedRouteId: string;
  reason: string;
  score: number;
  projectedWeightKg: number;
  projectedStops: number;
  createdAt: string;
}

export interface RouteCandidateEvaluation {
  route: RouteWithMetrics;
  feasible: boolean;
  reasons: string[];
  blockers: string[];
  score: number;
  projectedWeightKg: number;
  projectedUtilizationPct: number;
  projectedStops: number;
  zoneMatch: boolean;
}

/**
 * Snapshot of the order that was selected when the user submitted a query.
 * It is the authoritative target for "este pedido" even if the board selection
 * changes while the response is still being generated.
 */
export interface QueryOrderBinding {
  orderId: string | null;
  order: LogisticsOrder | null;
  boundAt: string;
  query: string;
}

/**
 * Result of validating a move against the current board data. Both the board
 * UI and the copilot tool call this same function so weight, stops and
 * compatibility are never computed twice with different rules.
 */
export interface MoveValidation {
  order: LogisticsOrder;
  route: RouteWithMetrics;
  feasible: boolean;
  reasons: string[];
  blockers: string[];
  projectedWeightKg: number;
  projectedUtilizationPct: number;
  projectedStops: number;
  remainingWeightAfterKg: number;
  zoneMatch: boolean;
}

export interface MoveExecutionResult {
  ok: boolean;
  action?: "moved";
  error?: string;
  blockers?: string[];
  orderId?: string;
  fromRouteId?: string;
  fromCode?: string;
  toRouteId?: string;
  toCode?: string;
  toRouteName?: string;
  projectedWeightKg?: number;
  projectedUtilizationPct?: number;
  projectedStops?: number;
  remainingWeightAfterKg?: number;
}

export const INITIAL_ROUTES: LogisticsRoute[] = [
  {
    id: "RUTA-MAD-01",
    code: "RUTA-01",
    name: "Norte · Alcobendas / S.S. Reyes",
    driver: "Carlos Mendoza",
    vehicle: "Furgoneta IVECO 3.5T",
    departure: "08:30",
    maxWeightKg: 420,
    maxStops: 6,
    zones: ["Norte", "Centro"],
    allowFragile: true,
  },
  {
    id: "RUTA-MAD-02",
    code: "RUTA-02",
    name: "Centro · Salamanca / Chamberí",
    driver: "Lucía Fernández",
    vehicle: "Eléctrica e-Sprinter",
    departure: "09:00",
    maxWeightKg: 300,
    maxStops: 4,
    zones: ["Centro", "Oeste"],
    allowFragile: true,
  },
  {
    id: "RUTA-MAD-03",
    code: "RUTA-03",
    name: "Sur · Getafe / Leganés",
    driver: "Javier Ortega",
    vehicle: "Furgón Largo",
    departure: "09:15",
    maxWeightKg: 500,
    maxStops: 7,
    zones: ["Sur", "Centro", "Oeste"],
    allowFragile: false,
  },
  {
    id: "RUTA-MAD-04",
    code: "RUTA-04",
    name: "Express · Corredor Henares",
    driver: "Elena Ruiz",
    vehicle: "Van Express Isotermo",
    departure: "08:45",
    maxWeightKg: 340,
    maxStops: 5,
    zones: ["Este", "Norte", "Centro"],
    allowFragile: true,
  },
];

export const INITIAL_ORDERS: LogisticsOrder[] = [
  {
    id: "PED-4812",
    customer: "Farmacia Velázquez 42",
    address: "C/ Velázquez 42, Madrid",
    zone: "Centro",
    weightKg: 48,
    priority: "Urgente",
    timeWindow: "09:30 - 11:00",
    routeId: "RUTA-MAD-02",
    notes: "Entrega prioritaria antes de las 11:00. Ruta actual muy ajustada.",
  },
  {
    id: "PED-4815",
    customer: "Clínica Dental Chamberí",
    address: "C/ Santa Engracia 88, Madrid",
    zone: "Centro",
    weightKg: 72,
    priority: "Frágil",
    timeWindow: "10:00 - 12:30",
    routeId: "RUTA-MAD-02",
    notes: "Material óptico sensible a golpes.",
  },
  {
    id: "PED-4819",
    customer: "Bodegas Retiro",
    address: "Av. Menéndez Pelayo 19, Madrid",
    zone: "Centro",
    weightKg: 95,
    priority: "Estándar",
    timeWindow: "10:30 - 13:30",
    routeId: "RUTA-MAD-02",
  },
  {
    id: "PED-4824",
    customer: "Supermercado Pozuelo",
    address: "Av. Europa 14, Pozuelo",
    zone: "Oeste",
    weightKg: 65,
    priority: "Estándar",
    timeWindow: "11:00 - 14:00",
    routeId: "RUTA-MAD-02",
  },
  {
    id: "PED-4827",
    customer: "TechHub Alcobendas",
    address: "Av. de la Industria 21, Alcobendas",
    zone: "Norte",
    weightKg: 115,
    priority: "Urgente",
    timeWindow: "09:00 - 11:30",
    routeId: "RUTA-MAD-01",
  },
  {
    id: "PED-4831",
    customer: "Restaurante La Moraleja",
    address: "Pza. de la Moraleja 3, Alcobendas",
    zone: "Norte",
    weightKg: 84,
    priority: "Estándar",
    timeWindow: "10:00 - 13:00",
    routeId: "RUTA-MAD-01",
  },
  {
    id: "PED-4835",
    customer: "Logística Sur Polígono",
    address: "C/ Calidad 9, Getafe",
    zone: "Sur",
    weightKg: 160,
    priority: "Estándar",
    timeWindow: "10:00 - 14:00",
    routeId: "RUTA-MAD-03",
  },
  {
    id: "PED-4840",
    customer: "Hospital Universitario Henares",
    address: "Av. Marie Curie s/n, Coslada",
    zone: "Este",
    weightKg: 58,
    priority: "Frágil",
    timeWindow: "09:15 - 11:30",
    routeId: "RUTA-MAD-04",
  },
];

export function computeRoutesWithMetrics(
  routes: LogisticsRoute[],
  orders: LogisticsOrder[],
): RouteWithMetrics[] {
  return routes.map((route) => {
    const routeOrders = orders.filter((o) => o.routeId === route.id);
    const currentWeightKg = routeOrders.reduce((acc, o) => acc + o.weightKg, 0);
    const currentStops = routeOrders.length;
    const remainingWeightKg = Math.max(0, route.maxWeightKg - currentWeightKg);
    const remainingStops = Math.max(0, route.maxStops - currentStops);
    const utilizationPct = Math.round((currentWeightKg / route.maxWeightKg) * 100);

    return {
      ...route,
      currentWeightKg,
      remainingWeightKg,
      currentStops,
      remainingStops,
      utilizationPct,
      orders: routeOrders,
    };
  });
}

/**
 * Single source of truth for moving one order to one route. The board, the
 * order inspector, the highlight tool and the move tool all call this function.
 */
export function evaluateOrderMove(
  order: LogisticsOrder,
  route: RouteWithMetrics,
): MoveValidation {
  const blockers: string[] = [];
  const reasons: string[] = [];

  const projectedWeightKg = route.currentWeightKg + order.weightKg;
  const projectedUtilizationPct = Math.round(
    (projectedWeightKg / route.maxWeightKg) * 100,
  );
  const projectedStops = route.currentStops + 1;
  const remainingWeightAfterKg = Math.max(0, route.maxWeightKg - projectedWeightKg);
  const hasWeightCapacity = route.remainingWeightKg >= order.weightKg;
  const hasStopCapacity = route.remainingStops >= 1;
  const zoneMatch = route.zones.includes(order.zone);
  const fragileCompatible = order.priority !== "Frágil" || route.allowFragile;

  if (order.routeId === route.id) {
    blockers.push("El pedido ya pertenece a esa ruta.");
  }

  if (!hasWeightCapacity) {
    blockers.push(
      `Excede la carga disponible (${route.remainingWeightKg} kg libres vs ${order.weightKg} kg del pedido).`,
    );
  } else {
    reasons.push(
      `Capacidad suficiente: quedarían ${remainingWeightAfterKg} kg libres (${projectedUtilizationPct}% de ocupación).`,
    );
  }

  if (!hasStopCapacity) {
    blockers.push(`Sin paradas disponibles (${route.currentStops}/${route.maxStops}).`);
  } else {
    reasons.push(
      `Dispone de ${route.remainingStops} parada${route.remainingStops > 1 ? "s" : ""} libre${route.remainingStops > 1 ? "s" : ""}.`,
    );
  }

  if (!fragileCompatible) {
    blockers.push("Vehículo sin acondicionamiento para mercancía frágil.");
  } else if (order.priority === "Frágil") {
    reasons.push("Vehículo apto para carga frágil.");
  }

  if (zoneMatch) {
    reasons.push(`Cubre directamente la zona ${order.zone}.`);
  } else {
    reasons.push(`Zona ${order.zone} fuera de cobertura principal (requeriría desvío).`);
  }

  return {
    order,
    route,
    feasible: blockers.length === 0,
    reasons,
    blockers,
    projectedWeightKg,
    projectedUtilizationPct,
    projectedStops,
    remainingWeightAfterKg,
    zoneMatch,
  };
}

export function evaluateRouteAlternatives(
  order: LogisticsOrder,
  routes: RouteWithMetrics[],
): RouteCandidateEvaluation[] {
  return routes
    .filter((route) => route.id !== order.routeId)
    .map((route) => {
      const validation = evaluateOrderMove(order, route);
      const { feasible, reasons, blockers, zoneMatch } = validation;

      let score = 0;
      if (feasible) {
        score = 50;
        if (zoneMatch) score += 25;
        if (order.priority === "Urgente" && route.departure <= "08:50") score += 15;
        // Prefer balanced utilization around 60-85% without saturating
        const slackBonus = Math.max(
          0,
          15 - Math.abs(70 - validation.projectedUtilizationPct) / 3,
        );
        score += Math.round(slackBonus);
      } else {
        score = Math.max(5, 30 - blockers.length * 12);
      }

      return {
        route,
        feasible,
        reasons,
        blockers,
        score: Math.min(99, score),
        projectedWeightKg: validation.projectedWeightKg,
        projectedUtilizationPct: validation.projectedUtilizationPct,
        projectedStops: validation.projectedStops,
        zoneMatch,
      };
    })
    .sort((a, b) => {
      if (a.feasible !== b.feasible) return a.feasible ? -1 : 1;
      return b.score - a.score;
    });
}

/**
 * Builds the board recommendation from the canonical evaluation. Returns null
 * when the candidate is not feasible, so an incompatible route can never be
 * stored as "recommended".
 */
export function createHighlightRecommendation(
  order: LogisticsOrder,
  evaluation: RouteCandidateEvaluation,
): HighlightRecommendation | null {
  if (!evaluation.feasible) return null;

  return {
    orderId: order.id,
    recommendedRouteId: evaluation.route.id,
    reason: evaluation.reasons.slice(0, 2).join(" "),
    score: evaluation.score,
    projectedWeightKg: evaluation.projectedWeightKg,
    projectedStops: evaluation.projectedStops,
    createdAt: new Date().toISOString(),
  };
}
