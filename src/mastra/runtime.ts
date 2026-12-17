import type { Mastra } from "@mastra/core/mastra";
import { createMastraInstance, MASTRA_DB_URL } from "./create";

let mastraInstance: Mastra | undefined;

export { MASTRA_DB_URL };

/**
 * Instancia perezosa para el runtime de Next.js: evita abrir la base de datos
 * LibSQL durante el build o al importar el módulo.
 */
export function getMastra(): Mastra {
  if (!mastraInstance) {
    mastraInstance = createMastraInstance();
  }
  return mastraInstance;
}
