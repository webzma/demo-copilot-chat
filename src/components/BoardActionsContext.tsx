"use client";

import React, { createContext, useContext } from "react";
import type { MoveExecutionResult } from "@/lib/logistics-data";

interface BoardActions {
  selectedOrderId: string | null;
  /**
   * Live route of every order on the board. Chat cards use it to stop offering
   * a confirmation once the move has already been applied from another card.
   */
  orderRouteIds: Record<string, string>;
  /**
   * Applies a recommendation only while its order is still the one selected on
   * the board. Revalidates capacity, stops and compatibility before moving.
   */
  confirmRecommendedMove: (
    orderId: string,
    targetRouteId: string,
  ) => MoveExecutionResult;
}

const BoardActionsContext = createContext<BoardActions | null>(null);

export function BoardActionsProvider({
  value,
  children,
}: {
  value: BoardActions;
  children: React.ReactNode;
}) {
  return (
    <BoardActionsContext.Provider value={value}>
      {children}
    </BoardActionsContext.Provider>
  );
}

export function useBoardActions(): BoardActions {
  const value = useContext(BoardActionsContext);
  if (!value) {
    throw new Error("useBoardActions must be used inside BoardActionsProvider");
  }
  return value;
}
