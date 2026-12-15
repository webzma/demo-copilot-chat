import { createMastraInstance, MASTRA_DB_URL } from "./create";

/**
 * Punto de entrada para Mastra CLI / Studio (`npm run mastra:studio`).
 * La app Next.js usa `getMastra()` de `./runtime` para no inicializar la
 * instancia durante el build.
 */
export const mastra = createMastraInstance();

export { MASTRA_DB_URL };
