"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CopilotChat,
  ToolCallStatus,
  useAgentContext,
  useConfigureSuggestions,
  useFrontendTool,
  type JsonSerializable,
} from "@copilotkit/react-core/v2";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  History,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  Search,
  Sparkles,
  Truck,
  Undo2,
  X,
} from "lucide-react";
import { z } from "zod";
import {
  INITIAL_ORDERS,
  INITIAL_ROUTES,
  computeRoutesWithMetrics,
  type HighlightRecommendation,
  type LogisticsOrder,
  type OrderPriority,
} from "@/lib/logistics-data";
import type { RuntimeModeInfo } from "@/lib/runtime-config";
import { RouteOverviewCard } from "@/components/RouteOverviewCard";
import { isRouteSaturated } from "@/components/RouteCapacityMeter";
import {
  OrderDetailPanel,
  PRIORITY_BADGE_STYLES,
  PRIORITY_DOT_STYLES,
} from "@/components/OrderDetailPanel";

function toJsonSerializable(data: unknown): JsonSerializable {
  return JSON.parse(JSON.stringify(data)) as JsonSerializable;
}

const highlightRouteSchema = z.object({
  orderId: z.string().describe("ID del pedido analizado (ej. PED-4812)"),
  recommendedRouteId: z
    .string()
    .describe("ID de la ruta alternativa recomendada (ej. RUTA-MAD-04)"),
  reason: z.string().describe("Explicación breve de por qué conviene esta ruta"),
  score: z
    .number()
    .optional()
    .describe("Puntuación de idoneidad sobre 100"),
  projectedWeightKg: z
    .number()
    .optional()
    .describe("Carga total estimada en kg si se mueve el pedido"),
  projectedStops: z
    .number()
    .optional()
    .describe("Paradas totales estimadas tras mover el pedido"),
});

const moveOrderSchema = z.object({
  orderId: z.string().describe("ID del pedido a trasladar"),
  targetRouteId: z.string().describe("ID de la ruta destino"),
  reason: z.string().optional().describe("Motivo del traslado"),
});

const clearHighlightSchema = z.object({});

const PRIORITY_FILTERS: Array<"Todos" | OrderPriority> = [
  "Todos",
  "Urgente",
  "Frágil",
  "Estándar",
];

interface ActivityLogItem {
  id: string;
  text: string;
  time: string;
}

interface MoveFeedbackToast {
  id: string;
  orderId: string;
  fromRouteId: string;
  toRouteId: string;
  fromCode: string;
  toCode: string;
}

/**
 * Main interactive dispatch workspace pairing real-time route capacity,
 * filterable order queue, order inspector, and contextual CopilotKit sidebar.
 */
export function LogisticsBoard() {
  const [orders, setOrders] = useState<LogisticsOrder[]>(INITIAL_ORDERS);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>("PED-4812");
  const [highlighted, setHighlighted] = useState<HighlightRecommendation | null>(null);
  const [activityLog, setActivityLog] = useState<ActivityLogItem[]>([]);
  const [moveToast, setMoveToast] = useState<MoveFeedbackToast | null>(null);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [runtimeMode, setRuntimeMode] = useState<RuntimeModeInfo | null>(null);

  const [routeFilterId, setRouteFilterId] = useState<string | null>(null);
  const [priorityFilter, setPriorityFilter] = useState<"Todos" | OrderPriority>("Todos");
  const [searchQuery, setSearchQuery] = useState("");
  const [isCopilotOpen, setIsCopilotOpen] = useState(true);
  const [isMobileCopilotOpen, setIsMobileCopilotOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const nextEventIdRef = useRef(0);

  useEffect(() => {
    let active = true;
    fetch("/api/copilot-mode")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: RuntimeModeInfo | null) => {
        if (active && data) setRuntimeMode(data);
      })
      .catch(() => {
        // Ignore status badge fetch failure
      });
    return () => {
      active = false;
    };
  }, []);

  // Auto-dismiss move toast after 7 seconds
  useEffect(() => {
    if (!moveToast) return;
    const timer = setTimeout(() => setMoveToast(null), 7000);
    return () => clearTimeout(timer);
  }, [moveToast]);

  const routesWithMetrics = useMemo(
    () => computeRoutesWithMetrics(INITIAL_ROUTES, orders),
    [orders],
  );

  const routeById = useMemo(
    () => new Map(routesWithMetrics.map((route) => [route.id, route])),
    [routesWithMetrics],
  );

  const fleetTelemetry = useMemo(() => {
    const totalWeightKg = routesWithMetrics.reduce((acc, r) => acc + r.currentWeightKg, 0);
    const totalCapacityKg = routesWithMetrics.reduce((acc, r) => acc + r.maxWeightKg, 0);
    const totalStops = routesWithMetrics.reduce((acc, r) => acc + r.currentStops, 0);
    const maxStops = routesWithMetrics.reduce((acc, r) => acc + r.maxStops, 0);
    const saturatedRoutes = routesWithMetrics.filter(isRouteSaturated);
    const utilizationPct =
      totalCapacityKg > 0 ? Math.round((totalWeightKg / totalCapacityKg) * 100) : 0;

    return {
      totalWeightKg,
      totalCapacityKg,
      totalStops,
      maxStops,
      saturatedRoutes,
      utilizationPct,
    };
  }, [routesWithMetrics]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) ?? null,
    [orders, selectedOrderId],
  );

  const selectedRoute = useMemo(
    () => (selectedOrder ? routeById.get(selectedOrder.routeId) ?? null : null),
    [routeById, selectedOrder],
  );

  const routeScopedOrders = useMemo(
    () => (routeFilterId ? orders.filter((o) => o.routeId === routeFilterId) : orders),
    [orders, routeFilterId],
  );

  const priorityCounts = useMemo(() => {
    const counts: Record<"Todos" | OrderPriority, number> = {
      Todos: routeScopedOrders.length,
      Urgente: 0,
      Frágil: 0,
      Estándar: 0,
    };
    for (const order of routeScopedOrders) {
      counts[order.priority] += 1;
    }
    return counts;
  }, [routeScopedOrders]);

  const filteredOrders = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return routeScopedOrders.filter((order) => {
      if (priorityFilter !== "Todos" && order.priority !== priorityFilter) return false;
      if (!query) return true;
      return (
        order.id.toLowerCase().includes(query) ||
        order.customer.toLowerCase().includes(query) ||
        order.address.toLowerCase().includes(query) ||
        order.zone.toLowerCase().includes(query)
      );
    });
  }, [routeScopedOrders, priorityFilter, searchQuery]);

  // Keyboard shortcuts: '/' focuses search, ArrowUp/ArrowDown navigates orders
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable ||
          Boolean(target.closest("[data-copilotkit]")));

      if (e.key === "/" && !isEditable) {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (isEditable || filteredOrders.length === 0) return;

      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const currentIndex = filteredOrders.findIndex((o) => o.id === selectedOrderId);
        const nextIndex =
          e.key === "ArrowDown"
            ? currentIndex < filteredOrders.length - 1
              ? currentIndex + 1
              : 0
            : currentIndex > 0
              ? currentIndex - 1
              : filteredOrders.length - 1;
        const nextOrder = filteredOrders[nextIndex];
        if (nextOrder) {
          setSelectedOrderId(nextOrder.id);
          if (highlighted && highlighted.orderId !== nextOrder.id) {
            setHighlighted(null);
          }
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [filteredOrders, selectedOrderId, highlighted]);

  const activeRouteFilter = routeFilterId ? routeById.get(routeFilterId) ?? null : null;
  const hasActiveFilters =
    Boolean(routeFilterId) || priorityFilter !== "Todos" || searchQuery.trim().length > 0;

  // 1. Exponer el estado actual en pantalla al Copiloto mediante useAgentContext
  useAgentContext({
    description: "selected_order: El pedido actualmente seleccionado en pantalla por el usuario",
    value: toJsonSerializable(selectedOrder),
  });

  useAgentContext({
    description:
      "routes_summary: Lista de rutas disponibles con carga actual, capacidad máxima, paradas libres y zonas",
    value: toJsonSerializable(
      routesWithMetrics.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        driver: r.driver,
        departure: r.departure,
        currentWeightKg: r.currentWeightKg,
        maxWeightKg: r.maxWeightKg,
        remainingWeightKg: r.remainingWeightKg,
        currentStops: r.currentStops,
        maxStops: r.maxStops,
        remainingStops: r.remainingStops,
        utilizationPct: r.utilizationPct,
        zones: r.zones,
        allowFragile: r.allowFragile,
      })),
    ),
  });

  useAgentContext({
    description: "orders_list: Todos los pedidos visibles en el tablero y su ruta asignada",
    value: toJsonSerializable(orders),
  });

  useAgentContext({
    description:
      "highlighted_recommendation: La alternativa de ruta resaltada actualmente en el tablero",
    value: toJsonSerializable(highlighted),
  });

  // 2. Sugerencias rápidas contextuales en el chat
  useConfigureSuggestions(
    {
      available: "always",
      suggestions: [
        {
          title: selectedOrder
            ? `¿Puedo mover ${selectedOrder.id} a otra ruta?`
            : "¿Puedo mover este pedido a otra ruta?",
          message: selectedOrder
            ? `¿Puedo mover ${selectedOrder.id} a otra ruta?`
            : "¿Puedo mover este pedido a otra ruta?",
        },
        ...(highlighted
          ? [
              {
                title: `Mover ${highlighted.orderId} a la recomendada`,
                message: "Muévelo a la ruta recomendada",
              },
            ]
          : []),
        {
          title: "Resumen de ocupación de rutas",
          message: "¿Cuál es la capacidad actual de las rutas?",
        },
      ],
    },
    [selectedOrderId, highlighted],
  );

  const appendLog = (text: string) => {
    const time = new Date().toLocaleTimeString("es-ES", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    nextEventIdRef.current += 1;
    const id = `log-${nextEventIdRef.current}`;
    setActivityLog((prev) => [{ id, text, time }, ...prev].slice(0, 8));
  };

  const executeOrderMove = (
    orderId: string,
    targetRouteId: string,
    options?: { isUndo?: boolean },
  ) => {
    const order = orders.find((o) => o.id === orderId);
    const targetRoute = routesWithMetrics.find((r) => r.id === targetRouteId);
    if (!order || !targetRoute) {
      return { ok: false, error: "Pedido o ruta no encontrados." };
    }

    const fromRouteId = order.routeId;
    if (fromRouteId === targetRouteId) {
      return { ok: false, error: "El pedido ya pertenece a esa ruta." };
    }

    const fromRoute = routeById.get(fromRouteId);
    const fromCode = fromRoute?.code ?? fromRouteId;

    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, routeId: targetRouteId } : o)),
    );
    setHighlighted(null);
    appendLog(
      options?.isUndo
        ? `Deshecho: ${orderId} devuelto a ${targetRoute.code}`
        : `${orderId} reasignado: ${fromCode} → ${targetRoute.code}`,
    );

    if (options?.isUndo) {
      setMoveToast(null);
    } else {
      nextEventIdRef.current += 1;
      setMoveToast({
        id: `toast-${nextEventIdRef.current}`,
        orderId,
        fromRouteId,
        toRouteId: targetRouteId,
        fromCode,
        toCode: targetRoute.code,
      });
    }

    return {
      ok: true,
      action: "moved",
      orderId,
      fromRouteId,
      toRouteId: targetRouteId,
      toRouteName: targetRoute.name,
    };
  };

  // 3. Herramienta Frontend: resaltar una ruta alternativa en el tablero
  useFrontendTool(
    {
      name: "highlightAlternativeRoute",
      description:
        "Resalta visualmente en el tablero la ruta alternativa recomendada para un pedido y muestra el motivo.",
      parameters: highlightRouteSchema,
      handler: async ({
        orderId,
        recommendedRouteId,
        reason,
        score,
        projectedWeightKg,
        projectedStops,
      }) => {
        const order = orders.find((o) => o.id === orderId);
        const route = routesWithMetrics.find((r) => r.id === recommendedRouteId);

        if (!order || !route) {
          return {
            ok: false,
            error: `No se encontró el pedido ${orderId} o la ruta ${recommendedRouteId}.`,
          };
        }

        const computedWeight = projectedWeightKg ?? route.currentWeightKg + order.weightKg;
        const computedStops = projectedStops ?? route.currentStops + 1;

        setSelectedOrderId(order.id);
        setHighlighted({
          orderId: order.id,
          recommendedRouteId: route.id,
          reason,
          score: score ?? 92,
          projectedWeightKg: computedWeight,
          projectedStops: computedStops,
          createdAt: new Date().toISOString(),
        });

        appendLog(`Copiloto recomendó ${route.code} para ${order.id}`);

        return {
          ok: true,
          action: "highlighted",
          orderId: order.id,
          recommendedRouteId: route.id,
          routeName: route.name,
          reason,
          remainingWeightAfterKg: Math.max(0, route.maxWeightKg - computedWeight),
        };
      },
      render: ({ args, status }) => {
        const isDone = status === ToolCallStatus.Complete;
        const routeMeta = args.recommendedRouteId
          ? routeById.get(args.recommendedRouteId)
          : undefined;
        return (
          <div className="my-2 rounded-xl border border-emerald-200/90 bg-gradient-to-br from-emerald-50/95 to-teal-50/60 p-3 text-xs text-emerald-950 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-900">
                <span className="flex h-4 w-4 items-center justify-center rounded bg-emerald-600 text-white">
                  <Sparkles className="h-2.5 w-2.5" />
                </span>
                {isDone ? "Alternativa resaltada" : "Evaluando rutas..."}
              </span>
              {args.recommendedRouteId && (
                <span className="rounded-md bg-emerald-600 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                  {routeMeta?.code ?? args.recommendedRouteId}
                </span>
              )}
            </div>
            {args.reason && (
              <p className="mt-1.5 leading-relaxed text-emerald-900/90">{args.reason}</p>
            )}
            {args.projectedWeightKg !== undefined && routeMeta && (
              <div className="mt-2 flex items-center justify-between border-t border-emerald-200/70 pt-1.5 font-mono text-[10px] text-emerald-800 tabular-nums">
                <span>
                  Carga: {args.projectedWeightKg}/{routeMeta.maxWeightKg} kg
                </span>
                {args.score !== undefined && <span>{args.score} pts</span>}
              </div>
            )}
          </div>
        );
      },
    },
    [orders, routesWithMetrics, routeById],
  );

  // 4. Herramienta Frontend: mover un pedido a otra ruta
  useFrontendTool(
    {
      name: "moveOrderToRoute",
      description:
        "Mueve el pedido especificado a una ruta alternativa en el tablero y actualiza las capacidades.",
      parameters: moveOrderSchema,
      handler: async ({ orderId, targetRouteId }) => {
        return executeOrderMove(orderId, targetRouteId);
      },
      render: ({ args, status }) => {
        const isDone = status === ToolCallStatus.Complete;
        const targetMeta = args.targetRouteId ? routeById.get(args.targetRouteId) : undefined;
        return (
          <div className="my-2 rounded-xl border border-indigo-200/90 bg-indigo-50/90 p-3 text-xs text-indigo-950 shadow-2xs">
            <div className="flex items-center justify-between gap-2 font-semibold">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-indigo-600" />
                {isDone ? "Reasignación aplicada" : "Aplicando reasignación..."}
              </span>
              {args.orderId && (
                <span className="font-mono text-[10px] text-indigo-700">{args.orderId}</span>
              )}
            </div>
            {args.orderId && args.targetRouteId && (
              <div className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-indigo-900">
                <span>{args.orderId}</span>
                <ArrowRight className="h-3 w-3 text-indigo-500" />
                <span className="rounded bg-white px-1.5 py-0.5 ring-1 ring-indigo-200">
                  {targetMeta?.code ?? args.targetRouteId}
                </span>
              </div>
            )}
          </div>
        );
      },
    },
    [orders, routesWithMetrics, routeById],
  );

  // 5. Herramienta Frontend: limpiar resaltado
  useFrontendTool(
    {
      name: "clearRouteHighlight",
      description: "Quita el resaltado de ruta recomendada en el tablero.",
      parameters: clearHighlightSchema,
      handler: async () => {
        setHighlighted(null);
        return { ok: true, action: "cleared" };
      },
    },
    [],
  );

  const handleSelectOrder = (orderId: string) => {
    setSelectedOrderId(orderId);
    if (highlighted && highlighted.orderId !== orderId) {
      setHighlighted(null);
    }
  };

  const handleClearFilters = () => {
    setRouteFilterId(null);
    setPriorityFilter("Todos");
    setSearchQuery("");
  };

  const handleResetDemo = () => {
    setOrders(INITIAL_ORDERS);
    setSelectedOrderId("PED-4812");
    setHighlighted(null);
    setActivityLog([]);
    setMoveToast(null);
    setIsHistoryOpen(false);
    handleClearFilters();
  };

  // Single CopilotChat container responsive visibility
  const copilotWrapperVisibility = `${
    isMobileCopilotOpen
      ? "fixed inset-0 z-50 flex justify-end bg-slate-950/35 backdrop-blur-[2px]"
      : "hidden"
  } ${
    isCopilotOpen
      ? "lg:static lg:inset-auto lg:z-auto lg:flex lg:h-full lg:bg-transparent lg:backdrop-blur-none"
      : "lg:hidden"
  }`;

  return (
    <div className="relative flex min-h-screen flex-col bg-[#f4f5f7] lg:h-screen lg:overflow-hidden">
      {/* Top Command Header */}
      <header className="shrink-0 border-b border-slate-200/90 bg-white/95 px-4 py-2.5 backdrop-blur-xs sm:px-6">
        <div className="mx-auto flex max-w-[1680px] items-center justify-between gap-3">
          {/* Brand + Subtitle */}
          <div className="flex items-center gap-3">
            <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs">
              <Truck className="h-4 w-4" />
              <span
                className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500"
                aria-hidden="true"
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-semibold tracking-tight text-slate-900 sm:text-base">
                  Despacho y Rutas
                </h1>
                <span className="hidden rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 sm:inline">
                  MAD-OPS
                </span>
              </div>
              <p className="hidden text-[11px] text-slate-500 sm:block">
                Centro operativo · {routesWithMetrics.length} rutas · {orders.length} pedidos
              </p>
            </div>
          </div>

          {/* Live Fleet Telemetry Strip */}
          <div className="hidden items-center gap-2 xl:flex">
            <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-1.5 text-[11px] tabular-nums">
              <span className="text-slate-500">
                Carga flota{" "}
                <strong className="font-semibold text-slate-900">
                  {fleetTelemetry.totalWeightKg}
                </strong>
                /{fleetTelemetry.totalCapacityKg} kg ({fleetTelemetry.utilizationPct}%)
              </span>
              <span className="h-3 w-px bg-slate-200" />
              <span className="text-slate-500">
                Paradas{" "}
                <strong className="font-semibold text-slate-900">
                  {fleetTelemetry.totalStops}
                </strong>
                /{fleetTelemetry.maxStops}
              </span>
            </div>

            {fleetTelemetry.saturatedRoutes.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  const target = fleetTelemetry.saturatedRoutes[0];
                  setRouteFilterId((prev) => (prev === target.id ? null : target.id));
                }}
                title="Haz clic para filtrar los pedidos de la ruta saturada"
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100/80 cursor-pointer"
              >
                <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />
                {fleetTelemetry.saturatedRoutes.length === 1
                  ? `1 ruta saturada (${fleetTelemetry.saturatedRoutes[0].code})`
                  : `${fleetTelemetry.saturatedRoutes.length} rutas saturadas`}
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200/80 bg-emerald-50/80 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                Flota equilibrada
              </span>
            )}
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            {runtimeMode && (
              <div
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-600"
                title={`Proveedor activo: ${runtimeMode.provider} (${runtimeMode.model})`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    runtimeMode.mode === "live" ? "bg-emerald-500" : "bg-amber-500"
                  }`}
                />
                {runtimeMode.mode === "live" ? runtimeMode.provider : "Modo Demo"}
              </div>
            )}

            {/* Activity History Popover Button */}
            {activityLog.length > 0 && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIsHistoryOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
                  aria-expanded={isHistoryOpen}
                >
                  <History className="h-3.5 w-3.5 text-slate-500" />
                  <span className="hidden sm:inline">Actividad</span>
                  <span className="rounded-full bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 tabular-nums">
                    {activityLog.length}
                  </span>
                </button>

                {isHistoryOpen && (
                  <div className="absolute right-0 top-full z-30 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <span className="text-xs font-semibold text-slate-900">
                        Cambios recientes
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsHistoryOpen(false)}
                        className="rounded p-0.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <ul className="mt-2 space-y-2">
                      {activityLog.map((item) => (
                        <li
                          key={item.id}
                          className="flex items-start justify-between gap-2 text-[11px]"
                        >
                          <span className="text-slate-700">{item.text}</span>
                          <span className="shrink-0 font-mono text-[10px] text-slate-400 tabular-nums">
                            {item.time}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={handleResetDemo}
              title="Restablecer rutas y pedidos iniciales"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reiniciar</span>
            </button>

            {/* Desktop Copilot Toggle */}
            <button
              type="button"
              onClick={() => setIsCopilotOpen((prev) => !prev)}
              className={`hidden lg:inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                isCopilotOpen
                  ? "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100/70"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {isCopilotOpen ? (
                <PanelRightClose className="h-3.5 w-3.5" />
              ) : (
                <PanelRightOpen className="h-3.5 w-3.5" />
              )}
              <span>Copiloto</span>
            </button>

            {/* Mobile/Tablet Copilot Toggle */}
            <button
              type="button"
              onClick={() => setIsMobileCopilotOpen(true)}
              className="inline-flex lg:hidden items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-600 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
              <span>Copiloto</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="mx-auto flex w-full max-w-[1680px] flex-1 flex-col lg:flex-row lg:overflow-hidden">
        {/* Left Operational Workspace */}
        <main className="custom-scrollbar flex-1 space-y-6 overflow-y-auto px-4 py-5 sm:px-6">
          {/* Section 1: Routes Capacity Grid */}
          <section aria-labelledby="routes-heading">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-2.5">
                <h2
                  id="routes-heading"
                  className="text-xs font-semibold uppercase tracking-wider text-slate-500"
                >
                  Flota y capacidad
                </h2>
                <span className="text-xs text-slate-400">
                  Haz clic en una ruta para filtrar sus pedidos
                </span>
              </div>

              {routeFilterId && (
                <button
                  type="button"
                  onClick={() => setRouteFilterId(null)}
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 cursor-pointer"
                >
                  Ver todas las rutas
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 2xl:grid-cols-4">
              {routesWithMetrics.map((route) => {
                const isHighlighted = highlighted?.recommendedRouteId === route.id;
                const isCurrentOfSelected = selectedOrder?.routeId === route.id;
                const isFiltered = routeFilterId === route.id;

                return (
                  <RouteOverviewCard
                    key={route.id}
                    route={route}
                    isFiltered={isFiltered}
                    isCurrentOfSelected={isCurrentOfSelected}
                    isHighlighted={isHighlighted}
                    highlighted={isHighlighted ? highlighted : null}
                    onToggleFilter={() =>
                      setRouteFilterId((prev) => (prev === route.id ? null : route.id))
                    }
                    onConfirmMove={() => {
                      if (highlighted) {
                        executeOrderMove(highlighted.orderId, highlighted.recommendedRouteId);
                      }
                    }}
                    onDismissHighlight={() => setHighlighted(null)}
                  />
                );
              })}
            </div>
          </section>

          {/* Section 2: Orders Queue & Detail Inspector */}
          <section
            aria-labelledby="orders-heading"
            className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12"
          >
            {/* Orders Queue */}
            <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs xl:col-span-7">
              <div className="space-y-3 border-b border-slate-100 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      id="orders-heading"
                      className="text-sm font-semibold text-slate-900"
                    >
                      Cola de pedidos
                    </h2>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                      {filteredOrders.length}
                      {hasActiveFilters ? `/${orders.length}` : ""}
                    </span>
                    {activeRouteFilter && (
                      <button
                        type="button"
                        onClick={() => setRouteFilterId(null)}
                        className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200/80 transition hover:bg-indigo-100 cursor-pointer"
                      >
                        {activeRouteFilter.code}
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>

                  <span className="hidden text-[11px] text-slate-400 sm:inline">
                    <kbd className="rounded border border-slate-200 bg-slate-50 px-1 py-0.5 font-mono text-[10px] text-slate-500">
                      ↑
                    </kbd>{" "}
                    <kbd className="rounded border border-slate-200 bg-slate-50 px-1 py-0.5 font-mono text-[10px] text-slate-500">
                      ↓
                    </kbd>{" "}
                    navegar ·{" "}
                    <kbd className="rounded border border-slate-200 bg-slate-50 px-1 py-0.5 font-mono text-[10px] text-slate-500">
                      /
                    </kbd>{" "}
                    buscar
                  </span>
                </div>

                {/* Search + Segmented Priority Filters */}
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") {
                          setSearchQuery("");
                          searchInputRef.current?.blur();
                        }
                      }}
                      placeholder="Buscar por código, cliente, dirección o zona..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pl-9 pr-8 text-xs text-slate-800 placeholder:text-slate-400 transition focus:border-indigo-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        aria-label="Limpiar búsqueda"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div
                    role="tablist"
                    aria-label="Filtrar por prioridad"
                    className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100/80 p-1"
                  >
                    {PRIORITY_FILTERS.map((priority) => {
                      const active = priorityFilter === priority;
                      return (
                        <button
                          key={priority}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setPriorityFilter(priority)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                            active
                              ? "bg-white text-slate-900 shadow-2xs"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          <span>{priority}</span>
                          <span
                            className={`font-mono text-[10px] tabular-nums ${
                              active ? "text-indigo-600 font-semibold" : "text-slate-400"
                            }`}
                          >
                            {priorityCounts[priority]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Orders Rows */}
              {filteredOrders.length === 0 ? (
                <div className="px-5 py-12 text-center">
                  <p className="text-xs font-medium text-slate-600">
                    No hay pedidos que coincidan con los filtros actuales.
                  </p>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={handleClearFilters}
                      className="mt-2.5 inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                    >
                      Limpiar filtros
                    </button>
                  )}
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {filteredOrders.map((order) => {
                    const isSelected = selectedOrder?.id === order.id;
                    const assignedRoute = routeById.get(order.routeId);
                    const inSaturatedRoute = assignedRoute
                      ? isRouteSaturated(assignedRoute)
                      : false;

                    return (
                      <button
                        key={order.id}
                        type="button"
                        onClick={() => handleSelectOrder(order.id)}
                        className={`group relative flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition cursor-pointer ${
                          isSelected
                            ? "bg-indigo-50/55"
                            : "hover:bg-slate-50/80"
                        }`}
                      >
                        {/* Active left indicator bar */}
                        {isSelected && (
                          <span
                            className="absolute bottom-2 left-0 top-2 w-1 rounded-r-full bg-indigo-600"
                            aria-hidden="true"
                          />
                        )}

                        <div className="min-w-0 flex-1 pl-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${PRIORITY_DOT_STYLES[order.priority]}`}
                            />
                            <span
                              className={`font-mono text-xs font-bold ${
                                isSelected ? "text-indigo-700" : "text-slate-900"
                              }`}
                            >
                              {order.id}
                            </span>
                            <span className="truncate text-sm font-semibold text-slate-900">
                              {order.customer}
                            </span>

                            {inSaturatedRoute && (
                              <span
                                title={`Asignado a ${assignedRoute?.code}, actualmente saturada`}
                                className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-200/80"
                              >
                                <AlertTriangle className="h-2.5 w-2.5" />
                                {assignedRoute?.code} llena
                              </span>
                            )}

                            {order.notes && (
                              <span
                                title={order.notes}
                                className="inline-flex items-center text-slate-400"
                              >
                                <FileText className="h-3 w-3" />
                              </span>
                            )}
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 pl-4 text-xs text-slate-500">
                            <span className="truncate">{order.address}</span>
                            <span className="text-slate-300">·</span>
                            <span className="font-medium text-slate-600">Zona {order.zone}</span>
                            <span className="text-slate-300">·</span>
                            <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums">
                              <Clock className="h-3 w-3 text-slate-400" />
                              {order.timeWindow}
                            </span>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2.5">
                          <div className="text-right">
                            <div className="font-mono text-xs font-semibold text-slate-800 tabular-nums">
                              {order.weightKg} kg
                            </div>
                            {assignedRoute && (
                              <div className="mt-0.5 font-mono text-[10px] font-medium text-slate-500">
                                {assignedRoute.code}
                              </div>
                            )}
                          </div>

                          <span
                            className={`hidden sm:inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${PRIORITY_BADGE_STYLES[order.priority]}`}
                          >
                            {order.priority}
                          </span>

                          <ChevronRight
                            className={`h-4 w-4 transition ${
                              isSelected
                                ? "translate-x-0.5 text-indigo-600"
                                : "text-slate-300 group-hover:text-slate-400"
                            }`}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Order Detail Inspector */}
            <div className="xl:col-span-5 xl:sticky xl:top-0">
              <OrderDetailPanel
                order={selectedOrder}
                currentRoute={selectedRoute}
                routes={routesWithMetrics}
                highlighted={highlighted}
                onMoveOrder={(orderId, targetRouteId) => {
                  executeOrderMove(orderId, targetRouteId);
                }}
                onClose={selectedOrder ? () => setSelectedOrderId(null) : undefined}
              />
            </div>
          </section>
        </main>

        {/* Right: Single Responsive CopilotKit Chat Panel */}
        <div
          className={copilotWrapperVisibility}
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsMobileCopilotOpen(false);
          }}
        >
          <aside className="copilot-panel-scope flex h-full w-full max-w-[420px] shrink-0 flex-col bg-white shadow-2xl lg:w-[400px] lg:max-w-none lg:border-l lg:border-slate-200/90 lg:shadow-none">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200/70">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-slate-900">Copiloto operativo</h2>
                  </div>
                  <p className="truncate text-[11px] text-slate-500">
                    {selectedOrder ? (
                      <>
                        Contexto:{" "}
                        <span className="font-mono font-semibold text-indigo-700">
                          {selectedOrder.id}
                        </span>{" "}
                        · {selectedOrder.weightKg} kg
                      </>
                    ) : (
                      "Vista general de rutas"
                    )}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsMobileCopilotOpen(false)}
                aria-label="Cerrar panel del copiloto"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:hidden cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-hidden">
              <CopilotChat
                className="h-full"
                labels={{
                  chatInputPlaceholder: selectedOrder
                    ? `Ej: ¿Puedo mover ${selectedOrder.id} a otra ruta?`
                    : "Ej: ¿Cuál es la ocupación actual de las rutas?",
                  welcomeMessageText:
                    "Hola, superviso tus rutas y capacidades en tiempo real. Selecciona cualquier pedido y pregúntame si conviene reasignarlo.",
                  chatInputToolbarSendButtonLabel: "Enviar",
                  chatInputToolbarStopButtonLabel: "Detener",
                  chatConnectingLabel: "Conectando con el copiloto...",
                  chatScrollToBottomLabel: "Bajar al final",
                }}
              />
            </div>
          </aside>
        </div>
      </div>

      {/* Floating Move Feedback Toast with 1-Click Undo */}
      {moveToast && (
        <div
          role="status"
          aria-live="polite"
          className="animate-toast-enter fixed bottom-5 left-4 right-4 z-40 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900 px-4 py-3 text-xs text-white shadow-xl sm:left-6 sm:right-auto"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <div>
              <span className="font-mono font-semibold">{moveToast.orderId}</span> movido:{" "}
              <span className="font-mono text-slate-300">{moveToast.fromCode}</span> →{" "}
              <span className="font-mono font-semibold text-emerald-300">{moveToast.toCode}</span>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                executeOrderMove(moveToast.orderId, moveToast.fromRouteId, { isUndo: true })
              }
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-white/20 cursor-pointer"
            >
              <Undo2 className="h-3 w-3" />
              Deshacer
            </button>
            <button
              type="button"
              onClick={() => setMoveToast(null)}
              aria-label="Cerrar notificación"
              className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
