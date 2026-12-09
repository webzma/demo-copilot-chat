"use client";

import React, { useEffect } from "react";
import { AlertTriangle, ArrowRight, CheckCircle2, ShieldAlert, X } from "lucide-react";
import type {
  LogisticsOrder,
  MoveValidation,
  RouteWithMetrics,
} from "@/lib/logistics-data";

interface MoveConfirmationDialogProps {
  order: LogisticsOrder;
  fromRoute: RouteWithMetrics | null;
  targetRoute: RouteWithMetrics;
  validation: MoveValidation;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Explicit two-step confirmation for board-initiated moves. It always shows
 * the destination and revalidates the move against current data before the
 * confirm button is enabled.
 */
export function MoveConfirmationDialog({
  order,
  fromRoute,
  targetRoute,
  validation,
  onConfirm,
  onCancel,
}: MoveConfirmationDialogProps) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onCancel]);

  return (
    <div
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-[2px]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="move-dialog-title"
        className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h2
              id="move-dialog-title"
              className="text-sm font-semibold text-slate-900"
            >
              Confirmar traslado
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Revisa el destino antes de aplicar el cambio.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancelar traslado"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-5">
          <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-white px-2 py-0.5 font-mono text-xs font-bold text-slate-900 ring-1 ring-inset ring-slate-200">
                {order.id}
              </span>
              <span className="truncate text-xs font-semibold text-slate-800">
                {order.customer}
              </span>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                {order.weightKg} kg
              </span>
            </div>

            <div className="mt-2.5 flex items-center gap-2 font-mono text-[11px] font-medium text-slate-700">
              <span className="rounded bg-white px-1.5 py-0.5 ring-1 ring-inset ring-slate-200">
                {fromRoute?.code ?? order.routeId}
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-white">
                {targetRoute.code}
              </span>
              <span className="truncate font-sans text-[11px] font-normal text-slate-500">
                {targetRoute.name}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded-xl border border-slate-200/80 bg-white p-3">
              <div className="text-slate-500">Carga proyectada</div>
              <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                {validation.projectedWeightKg}/{targetRoute.maxWeightKg} kg
              </div>
              <div className="mt-0.5 text-slate-500 tabular-nums">
                {validation.projectedUtilizationPct}% · quedan{" "}
                {validation.remainingWeightAfterKg} kg
              </div>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-white p-3">
              <div className="text-slate-500">Paradas</div>
              <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                {validation.projectedStops}/{targetRoute.maxStops}
              </div>
              <div className="mt-0.5 text-slate-500">
                {targetRoute.remainingStops} libre
                {targetRoute.remainingStops === 1 ? "" : "s"} antes del cambio
              </div>
            </div>
          </div>

          {validation.feasible ? (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-3 text-[11px] text-emerald-900">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span>
                La ruta es compatible con el peso, las paradas y la prioridad
                del pedido con los datos vigentes.
              </span>
            </div>
          ) : (
            <div className="rounded-xl border border-rose-200/90 bg-rose-50/80 p-3 text-[11px] text-rose-900">
              <div className="flex items-center gap-1.5 font-semibold text-rose-800">
                <ShieldAlert className="h-3.5 w-3.5" />
                La ruta ya no es compatible
              </div>
              <ul className="mt-1 space-y-0.5">
                {validation.blockers.map((blocker) => (
                  <li key={blocker} className="flex gap-1.5">
                    <span aria-hidden="true">·</span>
                    <span>{blocker}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={!validation.feasible}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            Confirmar traslado a {targetRoute.code}
          </button>
        </div>
      </div>
    </div>
  );
}
