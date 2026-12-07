# Despacho & Rutas · PoC CopilotKit

Prueba de concepto construida con **Next.js (App Router)** y **CopilotKit v2** (`@copilotkit/react-core/v2` + `@copilotkit/runtime/v2`) para validar la integración de un copiloto contextual dentro de una aplicación operativa de clientes.

## Qué demuestra esta PoC

1. **Conciencia de pantalla (`useAgentContext`)**: el tablero expone en tiempo real el pedido seleccionado (`selected_order`), las rutas y sus capacidades (`routes_summary`), la lista completa de pedidos (`orders_list`) y la recomendación activa (`highlighted_recommendation`).
2. **Acciones sobre la interfaz (`useFrontendTool`)**: el copiloto puede:
   - `highlightAlternativeRoute`: resaltar visualmente una ruta alternativa recomendada en el tablero y mostrar una tarjeta generativa dentro del chat.
   - `moveOrderToRoute`: ejecutar la reasignación del pedido y recalcular pesos y paradas al instante.
   - `clearRouteHighlight`: limpiar el resaltado visual.
3. **Dos modos de ejecución**:
   - **Modo Demo AG-UI Local (por defecto, sin API key)**: utiliza `BuiltInAgent` en modo `type: "custom"` emitiendo eventos AG-UI reales (`TOOL_CALL_START`, `TOOL_CALL_ARGS`, `TOOL_CALL_END`, `TEXT_MESSAGE_CHUNK`) para probar todo el flujo extremo a extremo sin coste ni credenciales.
   - **Modo LLM Real**: si defines `OPENAI_API_KEY`, `GOOGLE_API_KEY` o `ANTHROPIC_API_KEY` en `.env.local`, el runtime cambia automáticamente a `BuiltInAgent` conectado al modelo real.

## Arranque rápido

```bash
npm install
npm run dev
```

Abre `http://localhost:3000`:

1. Verás el pedido `PED-4812` preseleccionado en `RUTA-MAD-02` (o haz clic en cualquier otro pedido del tablero).
2. En el panel derecho (**Copiloto de Despacho**), pregunta:
   - `¿Puedo mover este pedido a otra ruta?`
3. El copiloto identificará automáticamente el pedido seleccionado sin que le des el código y resaltará en verde la ruta alternativa más adecuada en el tablero.
4. Puedes confirmar el traslado desde el botón **Confirmar traslado aquí** o pidiéndolo en el chat (`Muévelo a la ruta recomendada`).

## Configuración opcional con LLM real

Copia `.env.example` a `.env.local` y configura una clave:

```bash
cp .env.example .env.local
```
