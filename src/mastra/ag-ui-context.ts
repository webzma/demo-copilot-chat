export interface AgUiContextEntry {
  description?: unknown;
  value?: unknown;
}

interface RequestContextLike {
  get?: (key: string) => unknown;
}

/**
 * Extrae las entradas de contexto que CopilotKit envía en `RunAgentInput.context`
 * y que el puente `@ag-ui/mastra` deja en `requestContext["ag-ui"].context`.
 */
export function getAgUiContextEntries(
  requestContext: RequestContextLike | unknown,
): AgUiContextEntry[] {
  const context = requestContext as RequestContextLike | undefined;
  const agUi = context?.get?.("ag-ui") as
    | { context?: AgUiContextEntry[] }
    | undefined;
  return Array.isArray(agUi?.context) ? agUi.context : [];
}

/**
 * Busca una entrada de contexto por el prefijo de su descripción
 * (por ejemplo "selected_order", "routes_summary" u "orders_list").
 */
export function findAgUiContextValue<T>(
  requestContext: RequestContextLike | unknown,
  key: string,
): T | null {
  const entries = getAgUiContextEntries(requestContext);
  const entry = entries.find((item) => {
    const description =
      typeof item.description === "string" ? item.description.toLowerCase() : "";
    return description.startsWith(key.toLowerCase());
  });
  if (!entry || typeof entry.value !== "string") return null;
  try {
    return JSON.parse(entry.value) as T;
  } catch {
    return null;
  }
}
