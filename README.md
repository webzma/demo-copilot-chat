# Despacho & Rutas · PoC CopilotKit

Prueba de concepto construida con **Next.js (App Router)** y **CopilotKit v2** (`@copilotkit/react-core/v2` + `@copilotkit/runtime/v2`) para validar la integración de un copiloto contextual dentro de una aplicación operativa de clientes.

## Qué demuestra esta PoC

1. **Conciencia de pantalla (`useAgentContext`)**: el tablero expone en tiempo real el pedido seleccionado (`selected_order`), el pedido ligado a la consulta en curso (`query_order_binding`), las rutas y sus capacidades (`routes_summary`), la lista completa de pedidos (`orders_list`) y la recomendación activa ya revalidada (`highlighted_recommendation`).
2. **Cálculo único y compartido**: tablero, panel de detalle, tarjetas del chat y herramientas usan la misma función (`evaluateOrderMove` / `evaluateRouteAlternatives`) para peso proyectado, paradas, utilización y puntuación. El modelo no puede imponer cifras ni recomendar una ruta incompatible.
3. **Acciones sobre la interfaz (`useFrontendTool`)**: el copiloto puede:
   - `highlightAlternativeRoute`: recalcular y resaltar una ruta factible; si no hay ninguna, devuelve `ok:false` y no se resalta nada.
   - `moveOrderToRoute`: validar el destino y dejar el traslado **pendiente de confirmación**; no aplica el cambio directamente.
   - `clearRouteHighlight`: limpiar el resaltado visual.
4. **Consulta ligada al pedido del envío**: al pulsar Enviar se guarda un snapshot del pedido seleccionado. Aunque la selección cambie mientras llega la respuesta, la consulta sigue refiriéndose al pedido original.
5. **Confirmación y revalidación**: cualquier traslado (desde el chat o desde el tablero) muestra el destino y se revalida contra los datos vigentes al confirmar. Si la ruta dejó de ser compatible, se muestra el motivo y no se mueve nada.
6. **Dos modos de ejecución**:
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
3. El copiloto identificará el pedido ligado a tu consulta sin que le des el código y resaltará en verde la ruta alternativa más adecuada en el tablero, con los mismos números que ves en el tablero.
4. La tarjeta de recomendación muestra el antes/después (carga y paradas) y el botón **Confirmar traslado**: el cambio se aplica desde ahí, sin escribir otro mensaje. Desde el tablero también puedes pulsar **Revisar traslado** o pedir en el chat `Muévelo a la ruta recomendada`; en ese caso aparece una tarjeta de propuesta que solo se aplica al confirmar.
5. Si el pedido deja de estar seleccionado, la tarjeta retira el botón y te indica qué pedido hay que seleccionar. Si la ruta se ha llenado o ha perdido compatibilidad, la confirmación se bloquea y el tablero explica por qué no se ha movido el pedido.

## Configuración opcional con LLM real

Copia `.env.example` a `.env.local` y configura una clave:

```bash
cp .env.example .env.local
```
