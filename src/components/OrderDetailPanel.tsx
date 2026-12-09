"use client";

import React from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  MapPin,
  Package,
  Route,
  ShieldAlert,
  Sparkles,
  Truck,
  User,
  Weight,
  X,
} from "lucide-react";
import {
  evaluateRouteAlternatives,
  type HighlightRecommendation,
  type LogisticsOrder,
  type OrderPriority,
  type RouteWithMetrics,
} from "@/lib/logistics-data";
import {
  CapacityProgressBar,
  StopsIndicator,
  isRouteSaturated,
} from "@/components/RouteCapacityMeter";

export const PRIORITY_BADGE_STYLES: Record<OrderPriority, string> = {
  Urgente: "bg-rose-50 text-rose-700 ring-rose-200/80",
  Frágil: "bg-amber-50 text-amber-700 ring-amber-200/80",
  Estándar: "bg-slate-100 text-slate-700 ring-slate-200/80",
};

export const PRIORITY_DOT_STYLES: Record<OrderPriority, string> = {
  Urgente: "bg-rose-500",
  Frágil: "bg-amber-500",
  Estándar: "bg-slate-400",
};

interface OrderDetailPanelProps {
  order: LogisticsOrder | null;
  currentRoute: RouteWithMetrics | null;
  routes: RouteWithMetrics[];
  highlighted: HighlightRecommendation | null;
  onMoveOrder: (orderId: string, targetRouteId: string) => void;
  onClose?: () => void;
}

/**
 * Inspector panel presenting delivery constraints, current route health,
 * and a visual before/after comparison of alternative route assignments.
 */
export function OrderDetailPanel({
  order,
  currentRoute,
  routes,
  highlighted,
  onMoveOrder,
  onClose,
}: OrderDetailPanelProps) {
  if (!order) {
    return (
      <div className="flex h-full min-h-[360px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300/90 bg-white/75 p-8 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 ring-1 ring-inset ring-slate-200/70">
          <Package className="h-5 w-5" />
        </div>
        <h3 className="mt-3.5 text-sm font-semibold text-slate-800">
          Ningún pedido seleccionado
        </h3>
        <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
          Selecciona un pedido en la cola para inspeccionar su franja horaria, ruta asignada y
          proyectar alternativas compatibles.
        </p>
      </div>
    );
  }

  const alternatives = evaluateRouteAlternatives(order, routes);
  const feasibleAlternatives = alternatives.filter((alt) => alt.feasible);
  const blockedAlternatives = alternatives.filter((alt) => !alt.feasible);
  const currentSaturated = currentRoute ? isRouteSaturated(currentRoute) : false;

  const handlingLabel =
    order.priority === "Frágil"
      ? "Vehículo apto frágil"
      : order.priority === "Urgente"
        ? "Salida temprana"
        : "Manejo estándar";

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-mono text-xs font-bold text-indigo-700 ring-1 ring-inset ring-indigo-200/70">
              {order.id}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${PRIORITY_BADGE_STYLES[order.priority]}`}
            >
              {order.priority}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              En contexto del copiloto
            </span>
          </div>
          <h2 className="mt-2 truncate text-base font-semibold tracking-tight text-slate-900">
            {order.customer}
          </h2>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar detalle del pedido"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Architectural Metadata Grid */}
      <div className="grid grid-cols-1 divide-y divide-slate-100 border-b border-slate-100 bg-slate-50/40 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
        <div className="p-4 sm:border-b sm:border-slate-100 sm:col-span-2">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
            <MapPin className="h-3.5 w-3.5 text-slate-400" />
            Dirección y zona de entrega
          </div>
          <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-xs font-semibold text-slate-900">{order.address}</span>
            <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-inset ring-slate-200/80">
              Zona {order.zone}
            </span>
          </div>
        </div>

        <div className="p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            Ventana de entrega
          </div>
          <div className="mt-1 font-mono text-xs font-semibold text-slate-900 tabular-nums">
            {order.timeWindow}
          </div>
        </div>

        <div className="p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
            <Weight className="h-3.5 w-3.5 text-slate-400" />
            Carga y manejo
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
            <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
              {order.weightKg} kg
            </span>
            <span className="text-[11px] text-slate-500">· {handlingLabel}</span>
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="space-y-5 p-5">
        {/* Operational Dispatch Memo */}
        {order.notes ? (
          <div
            className={`rounded-xl border p-3.5 ${
              order.priority === "Estándar"
                ? "border-slate-200/80 bg-slate-50/80"
                : "border-amber-200/80 bg-amber-50/60"
            }`}
          >
            <div
              className={`flex items-center gap-1.5 text-[11px] font-semibold ${
                order.priority === "Estándar" ? "text-slate-700" : "text-amber-900"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Nota operativa
            </div>
            <p
              className={`mt-1 text-xs leading-relaxed ${
                order.priority === "Estándar" ? "text-slate-700" : "text-amber-950"
              }`}
            >
              {order.notes}
            </p>
          </div>
        ) : null}

        {/* Current Route Health */}
        {currentRoute && (
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Ruta asignada
              </h3>
              {currentSaturated && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600">
                  <AlertTriangle className="h-3 w-3" />
                  Ruta saturada
                </span>
              )}
            </div>

            <div
              className={`mt-2 rounded-xl border p-3.5 ${
                currentSaturated
                  ? "border-rose-200/80 bg-rose-50/25"
                  : "border-slate-200/90 bg-white"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-900">
                      {currentRoute.code}
                    </span>
                    <span className="truncate text-xs font-semibold text-slate-800">
                      {currentRoute.name}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <User className="h-3 w-3 text-slate-400" />
                      {currentRoute.driver}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Truck className="h-3 w-3 text-slate-400" />
                      {currentRoute.vehicle}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Clock className="h-3 w-3 text-slate-400" />
                      {currentRoute.departure}
                    </span>
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                    currentSaturated
                      ? "bg-rose-100 text-rose-700"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {currentRoute.utilizationPct}%
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <div className="mb-1 flex justify-between text-[10px] text-slate-500 tabular-nums">
                    <span>Carga</span>
                    <span className="font-medium text-slate-700">
                      {currentRoute.currentWeightKg}/{currentRoute.maxWeightKg} kg
                    </span>
                  </div>
                  <CapacityProgressBar
                    currentPct={currentRoute.utilizationPct}
                    isSaturated={currentSaturated}
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-[10px] text-slate-500 tabular-nums">
                    <span>Paradas</span>
                    <span className="font-medium text-slate-700">
                      {currentRoute.currentStops}/{currentRoute.maxStops}
                    </span>
                  </div>
                  <StopsIndicator
                    currentStops={currentRoute.currentStops}
                    maxStops={currentRoute.maxStops}
                    isSaturated={currentSaturated}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Alternative Routes Decision Matrix */}
        <div>
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Alternativas de reasignación
            </h3>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 tabular-nums">
              {feasibleAlternatives.length} viable{feasibleAlternatives.length === 1 ? "" : "s"}
            </span>
          </div>

          <div className="mt-2.5 space-y-2.5">
            {feasibleAlternatives.length === 0 ? (
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs text-slate-600">
                No hay rutas alternativas compatibles para este pedido en este momento.
              </div>
            ) : (
              feasibleAlternatives.map((alt) => {
                const isCopilotPick =
                  highlighted?.orderId === order.id &&
                  highlighted?.recommendedRouteId === alt.route.id;

                return (
                  <div
                    key={alt.route.id}
                    className={`rounded-xl border p-3.5 transition ${
                      isCopilotPick
                        ? "border-emerald-300 bg-emerald-50/60 ring-1 ring-emerald-400/30"
                        : "border-slate-200/90 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <CheckCircle2
                            className={`h-3.5 w-3.5 shrink-0 ${
                              isCopilotPick ? "text-emerald-600" : "text-slate-400"
                            }`}
                          />
                          <span className="font-mono text-xs font-bold text-slate-900">
                            {alt.route.code}
                          </span>
                          <span className="truncate text-xs font-medium text-slate-700">
                            {alt.route.name}
                          </span>
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {isCopilotPick && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                              <Sparkles className="h-2.5 w-2.5" />
                              Sugerida · {alt.score} pts
                            </span>
                          )}
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                              alt.zoneMatch
                                ? "bg-teal-50 text-teal-700 ring-1 ring-inset ring-teal-200/70"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            <Route className="h-2.5 w-2.5" />
                            {alt.zoneMatch ? `Cubre ${order.zone}` : "Con desvío"}
                          </span>
                          <span className="text-[10px] text-slate-500 tabular-nums">
                            Salida {alt.route.departure}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onMoveOrder(order.id, alt.route.id)}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                          isCopilotPick
                            ? "bg-emerald-600 text-white shadow-xs hover:bg-emerald-700"
                            : "bg-slate-900 text-white hover:bg-indigo-600"
                        }`}
                      >
                        Revisar traslado
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>

                    {/* Projected Load Preview Bar */}
                    <div className="mt-3 space-y-1">
                      <CapacityProgressBar
                        currentPct={alt.route.utilizationPct}
                        projectedPct={alt.projectedUtilizationPct}
                        isHighlighted={isCopilotPick}
                      />
                      <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                        <span>
                          {alt.route.currentWeightKg} →{" "}
                          <strong className="font-semibold text-slate-800">
                            {alt.projectedWeightKg}
                          </strong>
                          /{alt.route.maxWeightKg} kg ({alt.projectedUtilizationPct}%)
                        </span>
                        <span>
                          {alt.route.remainingStops} parada
                          {alt.route.remainingStops === 1 ? "" : "s"} libre
                          {alt.route.remainingStops === 1 ? "" : "s"}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}

            {/* Blocked Alternatives */}
            {blockedAlternatives.length > 0 && (
              <div className="space-y-1.5 pt-1">
                {blockedAlternatives.map((alt) => (
                  <div
                    key={alt.route.id}
                    className="flex items-start gap-2 rounded-xl border border-slate-200/60 bg-slate-50/60 px-3 py-2 text-[11px] text-slate-500"
                  >
                    {alt.route.allowFragile ? (
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    ) : (
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                    )}
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-slate-700">
                        {alt.route.code}
                      </span>{" "}
                      <span>no compatible: {alt.blockers[0]}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
