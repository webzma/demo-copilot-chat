import { Mastra } from "@mastra/core/mastra";
import { MastraCompositeStore } from "@mastra/core/storage";
import { DuckDBStore } from "@mastra/duckdb";
import { LibSQLStore } from "@mastra/libsql";
import {
  MastraStorageExporter,
  Observability,
  SensitiveDataFilter,
} from "@mastra/observability";
import {
  getFallbackModels,
  getRuntimeModeInfo,
} from "../lib/runtime-config";
import { createLogisticsMastraAgent, LOGISTICS_AGENT_ID } from "./agents/logistics-agent";
import { createDemoLanguageModel } from "./models/demo-language-model";
import {
  STUDIO_LOG_INGEST_PATH,
  StudioLogForwarder,
  studioLogIngestRoute,
} from "./studio-log-forwarder";

export const MASTRA_DB_URL = process.env.MASTRA_DB_URL ?? "file:./mastra.db";
export const MASTRA_OBSERVABILITY_DB_PATH =
  process.env.MASTRA_OBSERVABILITY_DB_PATH ?? "mastra.duckdb";
const MASTRA_STUDIO_URL = process.env.MASTRA_STUDIO_URL ?? "http://127.0.0.1:4111";

function isMastraServerProcess(): boolean {
  return Boolean(
    process.env.MASTRA_DEV ||
      process.env.MASTRA_PROJECT_ROOT ||
      process.env.MASTRA_PACKAGES_FILE,
  );
}

export function createMastraInstance(): Mastra {
  const info = getRuntimeModeInfo();
  const isDemo = info.mode === "demo";
  const model = isDemo
    ? createDemoLanguageModel()
    : (info.model ?? "google/gemini-3.5-flash-lite");
  const fallbackModels = isDemo ? [] : getFallbackModels(info.model);
  const isMastraServer = isMastraServerProcess();

  return new Mastra({
    agents: {
      [LOGISTICS_AGENT_ID]: createLogisticsMastraAgent(model, fallbackModels),
    },
    server: isMastraServer
      ? {
          apiRoutes: [studioLogIngestRoute],
        }
      : undefined,
    storage: new MastraCompositeStore({
      id: "mastra-storage",
      default: new LibSQLStore({
        id: "mastra-storage",
        url: MASTRA_DB_URL,
      }),
      domains: {
        // LibSQL solo guarda spans; DuckDB aporta logs, metricas y traces
        // necesarios para las vistas de observabilidad de Studio.
        observability: new DuckDBStore({
          id: "mastra-observability",
          path: MASTRA_OBSERVABILITY_DB_PATH,
        }).observability,
      },
    }),
    observability: new Observability({
      configs: {
        default: {
          serviceName: "logistics-copilot",
          exporters: isMastraServer
            ? [new MastraStorageExporter()]
            : [
                new MastraStorageExporter(),
                new StudioLogForwarder(`${MASTRA_STUDIO_URL}${STUDIO_LOG_INGEST_PATH}`),
              ],
          spanOutputProcessors: [new SensitiveDataFilter()],
          logging: {
            enabled: true,
            level: "debug",
          },
        },
      },
    }),
  });
}
