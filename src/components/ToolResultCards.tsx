"use client";

import React, { useState } from "react";
import { ToolCallStatus } from "@copilotkit/react-core/v2";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  Sparkles,
  XCircle,
} from "lucide-react";
import type { MoveExecutionResult } from "@/lib/logistics-data";
import { useBoardActions } from "@/components/BoardActionsContext";

export interface HighlightToolResult {
  ok: boolean;
  action?: "highlighted";
  error?: string;
  blockers?: string[];
  orderId?: string;
  recommendedRouteId?: string;
  routeCode?: string;
  routeName?: string;
  reason?: string;
  score?: number;
  currentWeightKg?: number;
  projectedWeightKg?: number;
  projectedUtilizationPct?: number;
  currentStops?: number;
  projectedStops?: number;
  maxWeightKg?: number;
  maxStops?: number;
  remainingWeightAfterKg?: number;
  isBest?: boolean;
}

export interface MoveToolResult {
  ok: boolean;
  action?: "move_pending_confirmation" | "move_rejected";
  error?: string;
  blockers?: string[];
  orderId?: string;
  fromRouteId?: string;
  fromRouteCode?: string;
  targetRouteId?: string;
  targetRouteCode?: string;
  targetRouteName?: string;
  currentWeightKg?: number;
  projectedWeightKg?: number;
  projectedUtilizationPct?: number;
  currentStops?: number;
  projectedStops?: number;
  maxWeightKg?: number;
  maxStops?: number;
  remainingWeightAfterKg?: number;
}

/** Tool results arrive serialized in chat history, so parse defensively. */
export function parseToolResult<T>(result: unknown): T | null {
  if (result === null || result === undefined) return null;
  if (typeof result === "string") {
    if (!result.trim()) return null;
    try {
      return JSON.parse(result) as T;
    } catch {
      return null;
    }
  }
  if (typeof result === "object") return result as T;
  return null;
}

function PendingCard({ label }: { label: string }) {
  return (
    <div className="my-2 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/90 p-3 text-xs text-slate-600">
      <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
      {label}
    </div>
  );
}

function BlockersList({ blockers }: { blockers?: string[] }) {
  if (!blockers?.length) return null;
  return (
    <ul className="mt-1.5 space-y-0.5 text-[11px] leading-relaxed">
      {blockers.map((blocker) => (
        <li key={blocker} className="flex gap-1.5">
          <span aria-hidden="true">·</span>
          <span>{blocker}</span>
        </li>
      ))}
    </ul>
  );
}

function pct(value: number, max: number): string {
  if (!max) return "0%";
  return `${Math.round((value / max) * 100)}%`;
}

/**
 * Before/after comparison built exclusively from the canonical values the
 * board returns, so it always matches the route meters.
 */
function MetricsTransition({
  currentWeightKg,
  projectedWeightKg,
  maxWeightKg,
  currentStops,
  projectedStops,
  maxStops,
  remainingWeightAfterKg,
  tone,
}: {
  currentWeightKg?: number;
  projectedWeightKg?: number;
  maxWeightKg?: number;
  currentStops?: number;
  projectedStops?: number;
  maxStops?: number;
  remainingWeightAfterKg?: number;
  tone: "emerald" | "indigo";
}) {
  const hasWeight =
    currentWeightKg !== undefined &&
    projectedWeightKg !== undefined &&
    maxWeightKg !== undefined;
  const hasStops =
    currentStops !== undefined &&
    projectedStops !== undefined &&
    maxStops !== undefined;

  if (!hasWeight && !hasStops) return null;

  const labelClass =
    tone === "emerald" ? "text-emerald-700/80" : "text-indigo-600/80";
  const valueClass =
    tone === "emerald" ? "text-emerald-950" : "text-indigo-950";
  const borderClass =
    tone === "emerald" ? "border-emerald-200/70" : "border-indigo-200/70";

  return (
    <div
      className={`mt-2 space-y-1 border-t ${borderClass} pt-2 text-[10px] tabular-nums`}
    >
      {hasWeight && (
        <div className="flex items-center justify-between gap-2">
          <span className={labelClass}>Carga</span>
          <span className={`font-mono ${valueClass}`}>
            {currentWeightKg}/{maxWeightKg} kg{" "}
            <span className={labelClass}>({pct(currentWeightKg, maxWeightKg)})</span>
            <ArrowRight className="mx-1 inline h-2.5 w-2.5 opacity-60" />
            <strong className="font-bold">
              {projectedWeightKg}/{maxWeightKg} kg
            </strong>{" "}
            <span className={labelClass}>
              ({pct(projectedWeightKg, maxWeightKg)})
            </span>
          </span>
        </div>
      )}
      {hasStops && (
        <div className="flex items-center justify-between gap-2">
          <span className={labelClass}>Paradas</span>
          <span className={`font-mono ${valueClass}`}>
            {currentStops}/{maxStops}
            <ArrowRight className="mx-1 inline h-2.5 w-2.5 opacity-60" />
            <strong className="font-bold">
              {projectedStops}/{maxStops}
            </strong>
          </span>
        </div>
      )}
      {remainingWeightAfterKg !== undefined && (
        <div className="flex items-center justify-between gap-2">
          <span className={labelClass}>Margen tras el traslado</span>
          <span className={`font-mono font-semibold ${valueClass}`}>
            {remainingWeightAfterKg} kg
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * Shown in cards whose move was already applied from another card. It keeps
 * the history truthful without offering a second confirmation button.
 */
function MoveAlreadyAppliedNotice({
  orderId,
  toCode,
}: {
  orderId?: string;
  toCode: string;
}) {
  return (
    <div className="my-2 rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-3 text-xs text-emerald-950 shadow-2xs">
      <div className="flex items-center gap-1.5 font-semibold text-emerald-800">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Traslado ya aplicado
      </div>
      <div className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-emerald-900">
        {orderId && <span>{orderId}</span>}
        {orderId && <ArrowRight className="h-3 w-3 text-emerald-500" />}
        <span className="rounded bg-white px-1.5 py-0.5 ring-1 ring-emerald-200">
          {toCode}
        </span>
      </div>
      <p className="mt-1.5 leading-relaxed text-emerald-900/80">
        El pedido ya está en la ruta destino; no hace falta confirmar de nuevo.
      </p>
    </div>
  );
}

interface HighlightToolResultCardProps {
  status: ToolCallStatus;
  args: { orderId?: string; recommendedRouteId?: string };
  result?: string;
}

/**
 * Chat card for `highlightAlternativeRoute`. It renders the canonical values
 * returned by the board and allows confirming the move from the card itself.
 * The action is hidden unless the recommendation's order is still selected.
 */
export function HighlightToolResultCard({
  status,
  args,
  result,
}: HighlightToolResultCardProps) {
  const { selectedOrderId, confirmRecommendedMove, orderRouteIds } =
    useBoardActions();
  const [outcome, setOutcome] = useState<MoveExecutionResult | null>(null);

  if (status !== ToolCallStatus.Complete) {
    return <PendingCard label="Evaluando rutas con los datos actuales..." />;
  }

  const parsed = parseToolResult<HighlightToolResult>(result);

  if (!parsed) {
    return (
      <div className="my-2 rounded-xl border border-amber-200 bg-amber-50/90 p-3 text-xs text-amber-900">
        No se pudo leer el resultado de la evaluación de rutas.
      </div>
    );
  }

  const orderId = parsed.orderId ?? args.orderId;
  const targetRouteId = parsed.recommendedRouteId ?? args.recommendedRouteId;

  if (!parsed.ok) {
    return (
      <div className="my-2 rounded-xl border border-rose-200/90 bg-rose-50/80 p-3 text-xs text-rose-950 shadow-2xs">
        <div className="flex items-center gap-1.5 font-semibold text-rose-800">
          <AlertTriangle className="h-3.5 w-3.5" />
          Sin ruta recomendada
        </div>
        <p className="mt-1.5 leading-relaxed text-rose-900/90">
          {parsed.error ??
            "Ninguna alternativa cumple las restricciones actuales."}
        </p>
        <BlockersList blockers={parsed.blockers} />
        <p className="mt-2 border-t border-rose-200/70 pt-1.5 text-[10px] font-medium text-rose-700">
          No se ha resaltado ninguna ruta ni se ofrece traslado.
        </p>
      </div>
    );
  }

  const routeCode = parsed.routeCode ?? targetRouteId ?? "Ruta";
  const selectionMatches =
    Boolean(orderId) && selectedOrderId === orderId;
  const failed = outcome !== null && !outcome.ok;
  const alreadyApplied =
    Boolean(orderId && targetRouteId) &&
    orderId !== undefined &&
    orderRouteIds[orderId] === targetRouteId;

  if (outcome?.ok) {
    return (
      <div className="my-2 rounded-xl border border-emerald-300/90 bg-emerald-50/85 p-3 text-xs text-emerald-950 shadow-2xs">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Traslado aplicado
          </span>
          <span className="rounded-md bg-emerald-600 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
            {outcome.toCode ?? routeCode}
          </span>
        </div>
        <div className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-emerald-900">
          <span>{outcome.orderId ?? orderId}</span>
          <ArrowRight className="h-3 w-3 text-emerald-500" />
          <span className="rounded bg-white px-1.5 py-0.5 ring-1 ring-emerald-200">
            {outcome.toCode ?? routeCode}
          </span>
        </div>
        <p className="mt-1.5 leading-relaxed text-emerald-900/90">
          El tablero ha recalculado la carga y las paradas de{" "}
          <span className="font-mono font-semibold">
            {outcome.fromCode ?? "la ruta origen"}
          </span>{" "}
          y{" "}
          <span className="font-mono font-semibold">
            {outcome.toCode ?? routeCode}
          </span>
          .
        </p>
        {outcome.projectedWeightKg !== undefined &&
          parsed.maxWeightKg !== undefined && (
            <div className="mt-2 border-t border-emerald-200/70 pt-1.5 font-mono text-[10px] text-emerald-800 tabular-nums">
              {outcome.toCode ?? routeCode}: {outcome.projectedWeightKg}/
              {parsed.maxWeightKg} kg
              {outcome.projectedUtilizationPct !== undefined
                ? ` (${outcome.projectedUtilizationPct}%)`
                : ""}
              {outcome.projectedStops !== undefined &&
              parsed.maxStops !== undefined
                ? ` · ${outcome.projectedStops}/${parsed.maxStops} paradas`
                : ""}
            </div>
          )}
      </div>
    );
  }

  if (alreadyApplied) {
    return <MoveAlreadyAppliedNotice orderId={orderId} toCode={routeCode} />;
  }

  return (
    <div className="my-2 rounded-xl border border-emerald-200/90 bg-gradient-to-br from-emerald-50/95 to-teal-50/60 p-3 text-xs text-emerald-950 shadow-2xs">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-900">
          <span className="flex h-4 w-4 items-center justify-center rounded bg-emerald-600 text-white">
            <Sparkles className="h-2.5 w-2.5" />
          </span>
          {parsed.isBest ? "Mejor alternativa verificada" : "Alternativa verificada"}
        </span>
        <div className="flex items-center gap-1.5">
          {parsed.score !== undefined && (
            <span className="font-mono text-[10px] font-semibold text-emerald-700 tabular-nums">
              {parsed.score} pts
            </span>
          )}
          <span className="rounded-md bg-emerald-600 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
            {routeCode}
          </span>
        </div>
      </div>

      <div className="mt-1.5 flex items-center gap-1.5 font-mono text-[11px] font-medium text-emerald-900">
        <span className="rounded bg-white px-1.5 py-0.5 ring-1 ring-emerald-200">
          {orderId ?? "pedido"}
        </span>
        <ArrowRight className="h-3 w-3 text-emerald-500" />
        <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-white">
          {routeCode}
        </span>
        {parsed.routeName && (
          <span className="truncate font-sans text-[10px] font-normal text-emerald-800/80">
            {parsed.routeName}
          </span>
        )}
      </div>

      {parsed.reason && (
        <p className="mt-1.5 leading-relaxed text-emerald-900/90">
          {parsed.reason}
        </p>
      )}

      <MetricsTransition
        currentWeightKg={parsed.currentWeightKg}
        projectedWeightKg={parsed.projectedWeightKg}
        maxWeightKg={parsed.maxWeightKg}
        currentStops={parsed.currentStops}
        projectedStops={parsed.projectedStops}
        maxStops={parsed.maxStops}
        remainingWeightAfterKg={parsed.remainingWeightAfterKg}
        tone="emerald"
      />

      {failed && (
        <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50/85 p-2 text-[11px] text-rose-800">
          <p className="font-semibold">No se aplicó el traslado.</p>
          <p className="mt-0.5 leading-relaxed">
            {outcome?.error ??
              "La ruta dejó de ser compatible con los datos vigentes."}
          </p>
          <BlockersList blockers={outcome?.blockers} />
        </div>
      )}

      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-emerald-200/70 pt-2">
        {selectionMatches ? (
          <>
            <span className="text-[10px] leading-relaxed text-emerald-800/70">
              Se revalida con los datos actuales al confirmar.
            </span>
            <button
              type="button"
              onClick={() => {
                if (!orderId || !targetRouteId) return;
                setOutcome(confirmRecommendedMove(orderId, targetRouteId));
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-xs transition hover:bg-emerald-700 active:scale-[0.98] cursor-pointer"
            >
              Confirmar traslado a {routeCode}
              <ArrowRight className="h-3 w-3" />
            </button>
          </>
        ) : (
          <div className="flex items-start gap-1.5 text-[10px] leading-relaxed text-amber-800">
            <ShieldAlert className="mt-0.5 h-3 w-3 shrink-0" />
            <span>
              Este pedido ya no está seleccionado en el tablero. Selecciona{" "}
              <span className="font-mono font-semibold">{orderId}</span> para
              poder confirmar el traslado.
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

interface MoveProposalCardProps {
  status: ToolCallStatus;
  args: { orderId?: string; targetRouteId?: string };
  result?: string;
  onConfirm: (orderId: string, targetRouteId: string) => MoveExecutionResult;
}

/**
 * Chat card for `moveOrderToRoute`. The tool only validates and prepares a
 * move; the actual reassignment happens when the user presses the explicit
 * confirmation button, which revalidates against live data.
 */
export function MoveProposalCard({
  status,
  args,
  result,
  onConfirm,
}: MoveProposalCardProps) {
  const { orderRouteIds } = useBoardActions();
  const [outcome, setOutcome] = useState<MoveExecutionResult | null>(null);

  if (status !== ToolCallStatus.Complete) {
    return <PendingCard label="Validando destino y compatibilidad..." />;
  }

  const parsed = parseToolResult<MoveToolResult>(result);

  if (!parsed) {
    return (
      <div className="my-2 rounded-xl border border-amber-200 bg-amber-50/90 p-3 text-xs text-amber-900">
        No se pudo leer el resultado de la validación del traslado.
      </div>
    );
  }

  const orderId = parsed.orderId ?? args.orderId;
  const targetRouteId = parsed.targetRouteId ?? args.targetRouteId;
  const targetCode = parsed.targetRouteCode ?? targetRouteId ?? "ruta destino";
  const alreadyApplied =
    Boolean(orderId && targetRouteId) &&
    orderId !== undefined &&
    orderRouteIds[orderId] === targetRouteId;

  if (!parsed.ok) {
    return (
      <div className="my-2 rounded-xl border border-rose-200/90 bg-rose-50/80 p-3 text-xs text-rose-950 shadow-2xs">
        <div className="flex items-center gap-1.5 font-semibold text-rose-800">
          <XCircle className="h-3.5 w-3.5" />
          Traslado bloqueado
        </div>
        <p className="mt-1.5 leading-relaxed text-rose-900/90">
          {parsed.error ??
            "La ruta destino no es compatible con el pedido con los datos actuales."}
        </p>
        <BlockersList blockers={parsed.blockers} />
        <p className="mt-2 border-t border-rose-200/70 pt-1.5 text-[10px] font-medium text-rose-700">
          No se ha movido ningún pedido.
        </p>
      </div>
    );
  }

  if (outcome?.ok) {
    return (
      <div className="my-2 rounded-xl border border-emerald-200/90 bg-emerald-50/85 p-3 text-xs text-emerald-950 shadow-2xs">
        <div className="flex items-center gap-1.5 font-semibold text-emerald-800">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Traslado aplicado
        </div>
        <div className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-emerald-900">
          <span>{outcome.orderId ?? orderId}</span>
          <ArrowRight className="h-3 w-3 text-emerald-500" />
          <span className="rounded bg-white px-1.5 py-0.5 ring-1 ring-emerald-200">
            {outcome.toCode ?? targetCode}
          </span>
        </div>
        <p className="mt-1.5 leading-relaxed text-emerald-900/90">
          El tablero ha recalculado la carga y las paradas de{" "}
          <span className="font-mono font-semibold">
            {outcome.fromCode ?? "la ruta origen"}
          </span>{" "}
          y{" "}
          <span className="font-mono font-semibold">
            {outcome.toCode ?? targetCode}
          </span>
          .
        </p>
      </div>
    );
  }

  if (alreadyApplied) {
    return <MoveAlreadyAppliedNotice orderId={orderId} toCode={targetCode} />;
  }

  const failed = outcome && !outcome.ok;

  return (
    <div className="my-2 rounded-xl border border-indigo-200/90 bg-indigo-50/90 p-3 text-xs text-indigo-950 shadow-2xs">
      <div className="flex items-center justify-between gap-2 font-semibold">
        <span className="inline-flex items-center gap-1.5">
          <AlertTriangle className="h-3.5 w-3.5 text-indigo-600" />
          Traslado preparado · pendiente de confirmación
        </span>
        {orderId && (
          <span className="font-mono text-[10px] text-indigo-700">{orderId}</span>
        )}
      </div>

      <div className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-indigo-900">
        <span>{parsed.fromRouteCode ?? parsed.fromRouteId ?? "Ruta actual"}</span>
        <ArrowRight className="h-3 w-3 text-indigo-500" />
        <span className="rounded bg-white px-1.5 py-0.5 ring-1 ring-indigo-200">
          {targetCode}
        </span>
      </div>

      <MetricsTransition
        currentWeightKg={parsed.currentWeightKg}
        projectedWeightKg={parsed.projectedWeightKg}
        maxWeightKg={parsed.maxWeightKg}
        currentStops={parsed.currentStops}
        projectedStops={parsed.projectedStops}
        maxStops={parsed.maxStops}
        remainingWeightAfterKg={parsed.remainingWeightAfterKg}
        tone="indigo"
      />

      {failed && (
        <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50/80 p-2 text-[11px] text-rose-800">
          <p className="font-semibold">No se aplicó el traslado.</p>
          <p className="mt-0.5 leading-relaxed">
            {outcome?.error ??
              "La ruta dejó de ser compatible con los datos vigentes."}
          </p>
          <BlockersList blockers={outcome?.blockers} />
        </div>
      )}

      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-indigo-200/70 pt-2">
        <span className="text-[10px] leading-relaxed text-indigo-700/80">
          Se volverá a validar al confirmar.
        </span>
        <button
          type="button"
          onClick={() => {
            if (!orderId || !targetRouteId) return;
            setOutcome(onConfirm(orderId, targetRouteId));
          }}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-xs transition hover:bg-indigo-700 active:scale-[0.98] cursor-pointer"
        >
          Confirmar traslado a {targetCode}
          <ArrowRight className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}
