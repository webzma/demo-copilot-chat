import { Mastra } from "@mastra/core/mastra";
import { LibSQLStore } from "@mastra/libsql";
import { getRuntimeModeInfo } from "../lib/runtime-config";
import { createLogisticsMastraAgent, LOGISTICS_AGENT_ID } from "./agents/logistics-agent";

export const MASTRA_DB_URL = process.env.MASTRA_DB_URL ?? "file:./mastra.db";

export function createMastraInstance(): Mastra {
  const info = getRuntimeModeInfo();
  const model =
    info.mode === "live"
      ? info.model
      : (process.env.COPILOT_MODEL ?? "google/gemini-3.5-flash-lite");

  return new Mastra({
    agents: {
      [LOGISTICS_AGENT_ID]: createLogisticsMastraAgent(model),
    },
    storage: new LibSQLStore({
      id: "mastra-storage",
      url: MASTRA_DB_URL,
    }),
  });
}
