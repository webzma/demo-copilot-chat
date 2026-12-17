import type { LogEvent } from "@mastra/core/observability";
import { registerApiRoute } from "@mastra/core/server";
import { buildLogRecord } from "@mastra/core/storage";
import { BaseExporter } from "@mastra/observability";

/**
 * Ruta interna del servidor de Mastra Studio para recibir logs del proceso
 * de Next.js. DuckDB solo permite un escritor por archivo, así que el proceso
 * del agente en Next reenvía sus logs al proceso que tiene abierto DuckDB.
 */
export const STUDIO_LOG_INGEST_PATH = "/internal/observability/logs";
const STUDIO_LOG_INGEST_HEADER = "x-mastra-log-forwarder";

function isLogEvent(value: unknown): value is LogEvent {
  if (!value || typeof value !== "object") {
    return false;
  }
  const candidate = value as { type?: unknown; log?: unknown };
  if (candidate.type !== "log" || !candidate.log || typeof candidate.log !== "object") {
    return false;
  }
  const log = candidate.log as { level?: unknown; message?: unknown };
  return typeof log.level === "string" && typeof log.message === "string";
}

export const studioLogIngestRoute = registerApiRoute(STUDIO_LOG_INGEST_PATH, {
  method: "POST",
  requiresAuth: false,
  handler: async (c) => {
    if (c.req.header(STUDIO_LOG_INGEST_HEADER) !== "1") {
      return c.json({ ok: false, error: "Forbidden" }, 403);
    }

    const body = (await c.req.json().catch(() => null)) as { events?: unknown } | null;
    const rawEvents = Array.isArray(body?.events) ? body.events : [];
    const events: LogEvent[] = rawEvents.filter(isLogEvent).map((event) => ({
      type: "log",
      log: {
        ...event.log,
        timestamp: new Date(event.log.timestamp),
      },
    }));

    if (events.length === 0) {
      return c.json({ ok: true, accepted: 0 });
    }

    const mastra = c.get("mastra");
    const observability = await mastra.getStorage()?.getStore("observability");
    if (!observability) {
      return c.json({ ok: false, error: "Observability storage not available" }, 503);
    }

    await observability.batchCreateLogs({
      logs: events.map((event) => buildLogRecord(event)),
    });

    return c.json({ ok: true, accepted: events.length });
  },
});

/**
 * Exportador usado por el proceso de Next.js: los logs se guardan también en
 * su DuckDB local y se reenvían al servidor de Studio para verlos allí.
 */
export class StudioLogForwarder extends BaseExporter {
  name = "studio-log-forwarder";

  constructor(private readonly endpoint: string) {
    super();
  }

  protected async _exportTracingEvent(): Promise<void> {
    // Los traces se guardan en el almacenamiento local del proceso de Next.
  }

  async onLogEvent(event: LogEvent): Promise<void> {
    try {
      await fetch(this.endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          [STUDIO_LOG_INGEST_HEADER]: "1",
        },
        body: JSON.stringify({ events: [event] }),
        signal: AbortSignal.timeout(1000),
      });
    } catch {
      // Studio es opcional; el almacenamiento local sigue funcionando.
    }
  }
}
