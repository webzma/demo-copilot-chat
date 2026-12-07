"use client";

import React from "react";
import type { RouteWithMetrics } from "@/lib/logistics-data";

/** Returns true when a route has reached critical weight or has no remaining stops. */
export function isRouteSaturated(route: RouteWithMetrics): boolean {
  return route.utilizationPct >= 88 || route.remainingStops === 0;
}

interface CapacityProgressBarProps {
  currentPct: number;
  projectedPct?: number;
  isHighlighted?: boolean;
  isSaturated?: boolean;
  heightClass?: string;
}

/**
 * Displays current route weight utilization with an optional projected delta bar
 * so dispatchers can preview capacity impact before confirming a move.
 */
export function CapacityProgressBar({
  currentPct,
  projectedPct,
  isHighlighted = false,
  isSaturated = false,
  heightClass = "h-1.5",
}: CapacityProgressBarProps) {
  const clampedCurrent = Math.min(100, Math.max(0, currentPct));
  const clampedProjected =
    projectedPct !== undefined ? Math.min(100, Math.max(clampedCurrent, projectedPct)) : undefined;
  const deltaPct =
    clampedProjected !== undefined ? Math.max(0, clampedProjected - clampedCurrent) : 0;

  const baseColor = isHighlighted
    ? "bg-emerald-600"
    : isSaturated
      ? "bg-rose-500"
      : clampedCurrent >= 65
        ? "bg-amber-500"
        : "bg-indigo-500";

  const projectedColor = isHighlighted
    ? "bg-emerald-400"
    : (clampedProjected ?? 0) >= 88
      ? "bg-amber-400"
      : "bg-indigo-400";

  return (
    <div
      className={`flex w-full overflow-hidden rounded-full bg-slate-100 ring-1 ring-inset ring-slate-200/60 ${heightClass}`}
      aria-hidden="true"
    >
      <div
        className={`h-full transition-all duration-300 ${baseColor}`}
        style={{ width: `${clampedCurrent}%` }}
      />
      {deltaPct > 0 && (
        <div
          className={`h-full bg-projected-stripes transition-all duration-300 ${projectedColor}`}
          style={{ width: `${deltaPct}%` }}
        />
      )}
    </div>
  );
}

interface StopsIndicatorProps {
  currentStops: number;
  maxStops: number;
  projectedAdded?: number;
  isHighlighted?: boolean;
  isSaturated?: boolean;
}

/**
 * Renders discrete stop slots for a route, making remaining stop capacity
 * immediately legible alongside weight utilization.
 */
export function StopsIndicator({
  currentStops,
  maxStops,
  projectedAdded = 0,
  isHighlighted = false,
  isSaturated = false,
}: StopsIndicatorProps) {
  const filledColor = isHighlighted
    ? "bg-emerald-600"
    : isSaturated
      ? "bg-rose-500"
      : "bg-slate-700";

  return (
    <div className="flex items-center gap-1" aria-label={`${currentStops} de ${maxStops} paradas`}>
      {Array.from({ length: maxStops }).map((_, index) => {
        const isOccupied = index < currentStops;
        const isProjected =
          !isOccupied && projectedAdded > 0 && index < currentStops + projectedAdded;

        return (
          <span
            key={index}
            className={`h-1.5 flex-1 rounded-full transition-all duration-200 ${
              isOccupied
                ? filledColor
                : isProjected
                  ? "bg-emerald-400 ring-1 ring-emerald-500/60"
                  : "bg-slate-200/90"
            }`}
          />
        );
      })}
    </div>
  );
}
