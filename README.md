# Despacho & Rutas · PoC CopilotKit + Mastra AI

Prueba de concepto construida con **Next.js 16 (App Router)**, **CopilotKit v2** y **Mastra AI** para validar la integración de un copiloto contextual dentro de una aplicación operativa de despacho logístico (pedidos, rutas y capacidades).

El objetivo es demostrar cómo **CopilotKit** conecta la interfaz (contexto de pantalla, herramientas frontend y chat) con un agente de **Mastra AI** (servidor, herramientas de lectura, memoria y almacenamiento LibSQL), manteniendo una única fuente de verdad para todos los cálculos.

---

## Tecnologías principales

### CopilotKit (capa de copiloto en la interfaz)

- **`@copilotkit/react-core/v2` + `@copilotkit/react-ui`**: proveedor (`CopilotKitProvider`), chat embebido (`CopilotChat`), sugerencias y hooks de integración.
- **`@copilotkit/runtime/v2`**: runtime HTTP montado en Next.js en `/api/copilotkit/[[...slug]]` con `CopilotRuntime`, `InMemoryAgentRunner` y `createCopilotRuntimeHandler`.
- **`useAgentContext`**: expone en tiempo real al agente el estado visible del tablero (`selected_order`, `query_order_binding`, `routes_summary`, `orders_list`, `highlighted_recommendation`).
- **`useFrontendTool`**: registra herramientas que el agente puede invocar para actuar sobre la UI:
  - `highlightAlternativeRoute`: recalcula y resalta una ruta factible; si no hay ninguna, devuelve `ok:false` y explica los bloqueos.
  - `moveOrderToRoute`: valida el destino y deja el traslado **pendiente de confirmación** (no aplica el cambio directamente).
  - `clearRouteHighlight`: limpia el resaltado visual.
- **`useConfigureSuggestions`**: propone preguntas iniciales en el chat.
- **`useCopilotKit`**: acceso al cliente para tareas auxiliares (por ejemplo, limpiar estado del hilo).

### Mastra AI (capa de agente en el servidor)

- **`@mastra/core`**: define el agente `logistics` (`src/mastra/agents/logistics-agent.ts`) con instrucciones de sistema, herramientas de servidor, procesadores de entrada y límite de pasos (`maxSteps: 5`).
- **Herramientas de servidor** (`src/mastra/tools/logistics-tools.ts`), solo lectura y calculadas con los datos vigentes del tablero:
  - `getRouteCapacity`: capacidad actual de rutas (carga, margen, paradas libres, admite Frágil).
  - `evaluateOrderAlternatives`: evalúa alternativas de ruta para un pedido con las mismas reglas del tablero.
- **`@mastra/memory`**: memoria de conversación (`lastMessages: 20`).
- **`@mastra/libsql`**: almacenamiento local en SQLite/LibSQL (`./mastra.db` por defecto, configurable con `MASTRA_DB_URL`).
- **`@ag-ui/mastra`**: adaptador `getLocalAgent` que expone el agente Mastra como agente AG-UI consumible por CopilotKit en el mismo proceso de Next.js.
- **Mastra Studio / CLI** (`mastra dev`): instancia de Mastra definida en `src/mastra/index.ts` para inspeccionar el agente y sus herramientas.

---

## Requisitos previos

- **Node.js 20.9 o superior** (recomendado Node 20 LTS o 22) y **npm**.
- No se requiere ninguna API key para probar el flujo completo: el proyecto incluye un **modo demo local** con un modelo determinista que se ejecuta dentro del agente Mastra.
- Opcional: una API key de OpenAI, Google Gemini o Anthropic si quieres usar un LLM real.

---

## Instalación y arranque

### 1. Clonar e instalar dependencias

```bash
git clone <url-del-repositorio>
cd demo-copilot-chat
npm install
```

### 2. Configurar variables de entorno (opcional)

El proyecto funciona sin configuración. Para usar un LLM real o cambiar la base de datos de Mastra:

```bash
cp .env.example .env.local
```

Edita `.env.local` y define **una** de las claves (o deja todas comentadas para el modo demo):

```env
# OpenAI
OPENAI_API_KEY=sk-...
# o Google Gemini
# GOOGLE_API_KEY=...
# o Anthropic
# ANTHROPIC_API_KEY=...

# Opcional: modelo a usar (formato provider/modelo)
# COPILOT_MODEL=openai/gpt-4o-mini

# Opcional: URL de LibSQL para memoria/almacenamiento de Mastra
# MASTRA_DB_URL=file:./mastra.db
```

Modelos por defecto según la clave detectada:

| Variable definida | Proveedor | Modelo por defecto |
| --- | --- | --- |
| `OPENAI_API_KEY` | OpenAI | `openai/gpt-4o-mini` |
| `GOOGLE_API_KEY` | Google Gemini | `google/gemini-3.5-flash-lite` |
| `ANTHROPIC_API_KEY` | Anthropic | `anthropic/claude-sonnet-4-5` |
| Ninguna | Mastra Demo Local | `demo/logistics-rules-v1` |

### 3. Arrancar la aplicación

```bash
npm run dev
```

Abre **http://localhost:3000**.

### Scripts disponibles

| Script | Descripción |
| --- | --- |
| `npm run dev` | Arranca Next.js en desarrollo (puerto 3000). |
| `npm run mastra:studio` | Arranca Mastra Studio (`mastra dev`) para inspeccionar el agente `logistics`. |
| `npm run all` | Lanza `next dev` y `mastra dev` en paralelo. |
| `npm run build` | Build de producción de Next.js. |
| `npm run start` | Sirve el build de producción. |
| `npm run lint` | Ejecuta ESLint. |

> Nota: la app Next.js usa el agente Mastra **en proceso** mediante `getLocalAgent`, por lo que no necesita tener `mastra dev` levantado para funcionar. Mastra Studio es una herramienta adicional de inspección/debug. La instancia de Mastra se inicializa de forma perezosa para no abrir LibSQL durante el build.

---

## Cómo funciona la integración CopilotKit ↔ Mastra

```
┌──────────────────────────── Next.js (App Router) ────────────────────────────┐
│                                                                              │
│  Navegador (React)                                  Servidor (Node)          │
│  ┌──────────────────────────────┐                ┌─────────────────────────┐ │
│  │ CopilotKitProvider           │  POST /api/    │ CopilotRuntime v2       │ │
│  │  ├─ useAgentContext          │  copilotkit    │  └─ createLogisticsAgent│ │
│  │  │   (estado del tablero)    │ ─────────────▶ │       └─ getLocalAgent   │ │
│  │  ├─ useFrontendTool          │   AG-UI        │            (@ag-ui/mastra) │
│  │  │   (acciones en la UI)     │ ◀───────────── │              │           │ │
│  │  ├─ useConfigureSuggestions  │                │              ▼           │ │
│  │  └─ CopilotChat              │                │   Mastra Agent "logistics"│ │
│  └──────────────────────────────┘                │    ├─ getRouteCapacity    │ │
│                                                  │    ├─ evaluateOrderAlts   │ │
│                                                  │    ├─ Memory (20 msgs)    │ │
│                                                  │    ├─ LibSQLStore         │ │
│                                                  │    ├─ agUiContextProcessor│ │
│                                                  │    └─ Modelo demo / LLM   │ │
│                                                  └─────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────┘
```

### Dos modos de ejecución

1. **Modo Demo Local (por defecto, sin API key)**  
   `createLogisticsAgent()` usa el mismo `getLocalAgent` de `@ag-ui/mastra` y el mismo agente Mastra `logistics`, con su memoria, LibSQL, procesador de contexto y herramientas. El modelo es un `LanguageModelV2` determinista registrado en `src/mastra/models/demo-language-model.ts` (`demo/logistics-rules-v1`), que aplica las reglas de logística locales y emite llamadas a las herramientas frontend sin coste, red ni credenciales.
2. **Modo LLM Real**  
   Si defines `OPENAI_API_KEY`, `GOOGLE_API_KEY` o `ANTHROPIC_API_KEY`, `src/lib/runtime-config.ts` cambia automáticamente a modo `live` y el agente Mastra usa el modelo configurado (con cadena de respaldo opcional). En ambos modos el agente, la memoria, LibSQL y el adaptador AG-UI son los mismos.

### Endpoints de la API

| Ruta | Método | Uso |
| --- | --- | --- |
| `/api/copilotkit/[[...slug]]` | GET, POST, PATCH, DELETE | Runtime de CopilotKit (`CopilotRuntime` v2) que atiende al chat y al protocolo AG-UI. |
| `/api/copilot-mode` | GET | Devuelve el modo activo (`live`/`demo`), proveedor y modelo. |
| `/api/mastra/status` | GET | Comprueba el estado del runtime, agente, herramientas, memoria y almacenamiento de Mastra (también en modo demo). |

### Estructura relevante del proyecto

```
src/
├─ app/
│  ├─ layout.tsx                     # Envuelve la app con CopilotProvider
│  ├─ page.tsx                       # Renderiza el tablero
│  └─ api/
│     ├─ copilotkit/[[...slug]]/route.ts  # Runtime CopilotKit v2
│     ├─ copilot-mode/route.ts             # Modo demo/live
│     └─ mastra/status/route.ts            # Estado de Mastra
├─ components/
│  ├─ CopilotProvider.tsx            # CopilotKitProvider (runtimeUrl="/api/copilotkit")
│  ├─ LogisticsBoard.tsx             # Tablero + contexto + herramientas frontend + CopilotChat
│  ├─ ChatQueryBinding.tsx           # Liga cada consulta al pedido seleccionado al enviar
│  ├─ ToolResultCards.tsx            # Tarjetas de recomendación y propuesta de traslado
│  ├─ MoveConfirmationDialog.tsx     # Confirmación y revalidación de traslados
│  └─ ...                            # Rutas, detalle de pedido, medidores de capacidad
├─ lib/
│  ├─ logistics-data.ts              # Datos y cálculos compartidos (única fuente de verdad)
│  ├─ runtime-agent.ts               # Agente AG-UI respaldado por Mastra (demo o live)
│  └─ runtime-config.ts              # Detección de proveedor/modelo
└─ mastra/
   ├─ index.ts                       # Punto de entrada para Mastra CLI/Studio
   ├─ create.ts                      # Instancia Mastra, agente y LibSQLStore
   ├─ runtime.ts                     # Instancia perezosa para Next.js (getMastra)
   ├─ agents/logistics-agent.ts      # Agente "logistics": instrucciones, tools, memoria
   ├─ models/demo-language-model.ts  # Modelo determinista local para modo demo
   ├─ tools/logistics-tools.ts       # Herramientas servidor de solo lectura
   ├─ processors/ag-ui-context.ts    # Inyecta el contexto AG-UI en el agente
   └─ ag-ui-context.ts               # Utilidades para leer el contexto AG-UI
```

---

## Qué demuestra esta PoC

1. **Conciencia de pantalla (`useAgentContext`)**: el tablero expone en tiempo real el pedido seleccionado (`selected_order`), el pedido ligado a la consulta en curso (`query_order_binding`), las rutas y sus capacidades (`routes_summary`), la lista completa de pedidos (`orders_list`) y la recomendación activa ya revalidada (`highlighted_recommendation`).
2. **Cálculo único y compartido**: tablero, panel de detalle, tarjetas del chat y herramientas usan la misma función (`evaluateOrderMove` / `evaluateRouteAlternatives`) para peso proyectado, paradas, utilización y puntuación. El modelo no puede imponer cifras ni recomendar una ruta incompatible.
3. **Acciones sobre la interfaz (`useFrontendTool`)**: el copiloto puede:
   - `highlightAlternativeRoute`: recalcular y resaltar una ruta factible; si no hay ninguna, devuelve `ok:false` y no se resalta nada.
   - `moveOrderToRoute`: validar el destino y dejar el traslado **pendiente de confirmación**; no aplica el cambio directamente.
   - `clearRouteHighlight`: limpiar el resaltado visual.
4. **Consulta ligada al pedido del envío**: al pulsar Enviar se guarda un snapshot del pedido seleccionado. Aunque la selección cambie mientras llega la respuesta, la consulta sigue refiriéndose al pedido original.
5. **Confirmación y revalidación**: cualquier traslado (desde el chat o desde el tablero) muestra el destino y se revalida contra los datos vigentes al confirmar. Si la ruta dejó de ser compatible, se muestra el motivo y no se mueve nada.
6. **Herramientas de servidor vs. frontend**: las de Mastra (`getRouteCapacity`, `evaluateOrderAlternatives`) son de solo lectura; las de CopilotKit (`highlightAlternativeRoute`, `moveOrderToRoute`, `clearRouteHighlight`) son las que actúan sobre la interfaz.

---

## Guía de uso

Con la app arrancada en `http://localhost:3000`:

1. Verás el pedido `PED-4812` preseleccionado en `RUTA-MAD-02` (o haz clic en cualquier otro pedido del tablero).
2. En el panel derecho (**Copiloto de Despacho**), pregunta:
   - `¿Puedo mover este pedido a otra ruta?`
3. El copiloto identificará el pedido ligado a tu consulta sin que le des el código y resaltará en verde la ruta alternativa más adecuada en el tablero, con los mismos números que ves en el tablero.
4. La tarjeta de recomendación muestra el antes/después (carga y paradas) y el botón **Confirmar traslado**: el cambio se aplica desde ahí, sin escribir otro mensaje. Desde el tablero también puedes pulsar **Revisar traslado** o pedir en el chat `Muévelo a la ruta recomendada`; en ese caso aparece una tarjeta de propuesta que solo se aplica al confirmar.
5. Si el pedido deja de estar seleccionado, la tarjeta retira el botón y te indica qué pedido hay que seleccionar. Si la ruta se ha llenado o ha perdido compatibilidad, la confirmación se bloquea y el tablero explica por qué no se ha movido el pedido.

### Verificar la integración con Mastra

```bash
# Modo activo y proveedor/modelo
curl http://localhost:3000/api/copilot-mode

# Estado de Mastra: agente, herramientas, memoria y almacenamiento
curl http://localhost:3000/api/mastra/status
```

Tanto en modo demo como en modo live, `/api/mastra/status` responde `runtime: "mastra-in-process"` y `mastra.active: true` con el agente `logistics`, memoria y LibSQL. En modo demo el modelo es `demo/logistics-rules-v1`; al configurar una API key en `.env.local` y reiniciar `npm run dev`, el agente pasará a usar el LLM real.

Para inspeccionar/probar el agente desde Mastra Studio:

```bash
npm run mastra:studio
```

---

## Solución de problemas

- **Sigue arrancando en modo demo aunque he creado el archivo de entorno**: confirma que el archivo se llama `.env.local` (no `.env.example`) y reinicia `npm run dev` tras cambiar variables.
- **Error de modelo con API key**: revisa que `COPILOT_MODEL` tenga el formato `proveedor/modelo` soportado por Mastra y que la clave corresponda al proveedor.
- **Problemas con la base de datos de Mastra**: por defecto se usa `./mastra.db` (ignorado por git). Puedes borrar ese archivo o cambiar `MASTRA_DB_URL` en `.env.local`. El modo demo también usa LibSQL para la memoria del agente.
- **El chat no responde**: comprueba en la consola del navegador la llamada a `/api/copilotkit` y que el servidor de Next.js esté en el puerto 3000.
