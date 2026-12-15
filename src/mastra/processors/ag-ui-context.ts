import type { InputProcessor } from "@mastra/core/processors";
import { getAgUiContextEntries } from "../ag-ui-context";

/**
 * CopilotKit envía el estado de pantalla (`useAgentContext`) en
 * `RunAgentInput.context`. El puente `@ag-ui/mastra` lo deja en
 * `requestContext["ag-ui"].context`, pero el modelo no lo ve por sí solo.
 * Este processor lo inyecta como mensaje de sistema en cada llamada al LLM,
 * sin persistirlo en el historial.
 */
export const agUiContextProcessor: InputProcessor = {
  id: "ag-ui-screen-context",
  description:
    "Inyecta en el prompt el contexto actual de la pantalla enviado por CopilotKit.",
  processLLMRequest({ prompt, requestContext }) {
    const entries = getAgUiContextEntries(requestContext);

    const sections = entries.flatMap((entry) => {
      const description =
        typeof entry.description === "string" ? entry.description.trim() : "";
      const value =
        typeof entry.value === "string"
          ? entry.value
          : entry.value !== undefined && entry.value !== null
            ? JSON.stringify(entry.value)
            : "";
      if (!value) return [];
      return [`## ${description || "contexto"}\n${value}`];
    });

    if (sections.length === 0) return;

    const text = [
      "Contexto actual del tablero enviado por la interfaz. Úsalo como fuente de verdad:",
      "",
      ...sections,
    ].join("\n");

    const firstNonSystem = prompt.findIndex((message) => message.role !== "system");
    const insertAt = firstNonSystem === -1 ? prompt.length : firstNonSystem;

    return {
      prompt: [
        ...prompt.slice(0, insertAt),
        { role: "system", content: text },
        ...prompt.slice(insertAt),
      ],
    };
  },
};
