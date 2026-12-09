"use client";

import React from "react";
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Filter,
  Package,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from "lucide-react";
import type { HighlightRecommendation, RouteWithMetrics } from "@/lib/logistics-data";
import {
  CapacityProgressBar,
  StopsIndicator,
  isRouteSaturated,
} from "@/components/RouteCapacityMeter";

interface RouteOverviewCardProps {
  route: RouteWithMetrics;
  isFiltered: boolean;
  isCurrentOfSelected: boolean;
  isHighlighted: boolean;
  highlighted: HighlightRecommendation | null;
  onToggleFilter: () => void;
  onConfirmMove: () => void;
  onDismissHighlight: () => void;
}

/**
 * Operational route card displaying dual capacity meters (weight and stops),
 * driver metadata, fragile handling support, and Copilot recommendations.
 */
export function RouteOverviewCard({
  route,
  isFiltered,
  isCurrentOfSelected,
  isHighlighted,
  highlighted,
  onToggleFilter,
  onConfirmMove,
  onDismissHighlight,
}: RouteOverviewCardProps) {
  const saturated = isRouteSaturated(route);
  const projectedPct =
    isHighlighted && highlighted
      ? Math.round((highlighted.projectedWeightKg / route.maxWeightKg) * 100)
      : undefined;

  return (
    <article
      className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border bg-white transition-all duration-200 ${
        isHighlighted
          ? "route-highlight-pulse border-emerald-500 ring-2 ring-emerald-500/25 shadow-md"
          : isFiltered
            ? "border-indigo-600 ring-2 ring-indigo-600/15 shadow-sm"
            : isCurrentOfSelected
              ? "border-indigo-300/90 shadow-xs"
              : "border-slate-200/90 shadow-2xs hover:border-slate-300 hover:shadow-xs"
      }`}
    >
      {/* Copilot Recommendation Spotlight */}
      {isHighlighted && highlighted && (
        <div className="border-b border-emerald-200/80 bg-gradient-to-br from-emerald-50 via-emerald-50/80 to-teal-50/70 p-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-950">
              <span className="flex h-5 w-5 items-center justify-center rounded-md bg-emerald-600 text-white">
                <Sparkles className="h-3 w-3" />
              </span>
              <span>Recomendada · {highlighted.orderId}</span>
            </div>
            <div className="flex items-center gap-1">
              <span className="rounded-full bg-emerald-600/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-800 tabular-nums ring-1 ring-inset ring-emerald-600/25">
                {highlighted.score} pts
              </span>
              <button
                type="button"
                onClick={onDismissHighlight}
                aria-label="Descartar recomendación"
                className="rounded-md p-1 text-emerald-700 transition hover:bg-emerald-200/60 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <p className="mt-2 text-xs leading-relaxed text-emerald-900">{highlighted.reason}</p>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-medium text-emerald-800 tabular-nums">
              {route.utilizationPct}% → {projectedPct}% · {highlighted.projectedStops}/
              {route.maxStops} par.
            </span>
            <button
              type="button"
              onClick={onConfirmMove}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 active:scale-[0.98] cursor-pointer"
            >
              Revisar traslado
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Clickable Card Body (filters orders by route) */}
      <button
        type="button"
        onClick={onToggleFilter}
        aria-pressed={isFiltered}
        className="flex flex-1 flex-col justify-between p-4 text-left transition-colors hover:bg-slate-50/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 cursor-pointer"
      >
        <div>
          {/* Top Metadata Row */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-bold tracking-tight ${
                  isHighlighted
                    ? "bg-emerald-100 text-emerald-900"
                    : isFiltered
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 text-slate-800"
                }`}
              >
                {route.code}
              </span>

              {saturated && !isHighlighted && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-200/80">
                  <AlertTriangle className="h-2.5 w-2.5" />
                  Saturada
                </span>
              )}

              {isFiltered && (
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200">
                  <Filter className="h-2.5 w-2.5" />
                  Filtrando
                </span>
              )}

              {isCurrentOfSelected && !isFiltered && (
                <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200/80">
                  Ruta actual
                </span>
              )}
            </div>

            <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] font-medium text-slate-500 tabular-nums">
              <Clock className="h-3 w-3 text-slate-400" />
              {route.departure}
            </span>
          </div>

          {/* Title & Driver */}
          <h3 className="mt-2 truncate text-sm font-semibold text-slate-900">{route.name}</h3>
          <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-slate-500">
            <User className="h-3 w-3 shrink-0 text-slate-400" />
            <span className="truncate">{route.driver}</span>
            <span className="text-slate-300">·</span>
            <span className="truncate text-slate-400">{route.vehicle}</span>
          </p>

          {/* Dual Telemetry: Weight + Stops */}
          <div className="mt-3.5 space-y-2.5 rounded-xl bg-slate-50/80 p-2.5 ring-1 ring-inset ring-slate-200/60">
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px] tabular-nums">
                <span className="font-medium text-slate-500">Carga</span>
                <span className="text-slate-600">
                  <strong className="font-semibold text-slate-900">{route.currentWeightKg}</strong>{" "}
                  / {route.maxWeightKg} kg
                  <span
                    className={`ml-1.5 font-mono font-semibold ${
                      saturated
                        ? "text-rose-600"
                        : isHighlighted
                          ? "text-emerald-700"
                          : "text-slate-500"
                    }`}
                  >
                    {route.utilizationPct}%
                  </span>
                </span>
              </div>
              <CapacityProgressBar
                currentPct={route.utilizationPct}
                projectedPct={projectedPct}
                isHighlighted={isHighlighted}
                isSaturated={saturated}
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-[11px] tabular-nums">
                <span className="font-medium text-slate-500">Paradas</span>
                <span
                  className={`font-medium ${
                    route.remainingStops === 0 ? "text-rose-600" : "text-slate-600"
                  }`}
                >
                  <strong className="font-semibold text-slate-900">{route.currentStops}</strong> /{" "}
                  {route.maxStops}{" "}
                  <span className="text-[10px] text-slate-400">
                    ({route.remainingStops === 0 ? "completa" : `${route.remainingStops} libres`})
                  </span>
                </span>
              </div>
              <StopsIndicator
                currentStops={route.currentStops}
                maxStops={route.maxStops}
                projectedAdded={isHighlighted ? 1 : 0}
                isHighlighted={isHighlighted}
                isSaturated={saturated}
              />
            </div>
          </div>
        </div>

        {/* Zones & Capability Footer */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-1">
            {route.zones.map((zone) => (
              <span
                key={zone}
                className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600 ring-1 ring-inset ring-slate-200/80"
              >
                {zone}
              </span>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {route.allowFragile ? (
              <span
                title="Vehículo acondicionado para carga frágil"
                className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500"
              >
                <ShieldCheck className="h-3 w-3 text-emerald-600" />
                Frágil OK
              </span>
            ) : (
              <span
                title="Vehículo no apto para mercancía frágil"
                className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-700"
              >
                <ShieldAlert className="h-3 w-3 text-amber-500" />
                No frágil
              </span>
            )}
            <span className="inline-flex items-center gap-0.5 font-mono text-[10px] font-semibold text-slate-500 tabular-nums">
              <Package className="h-3 w-3 text-slate-400" />
              {route.orders.length}
            </span>
          </div>
        </div>
      </button>
    </article>
  );
}
