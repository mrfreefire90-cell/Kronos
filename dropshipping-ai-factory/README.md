# DROPSHIPPING AI FACTORY

Plataforma SaaS de automatización de ecommerce con **10 agentes de IA**, presentada como una
**fábrica virtual 3D** (React Three Fiber). Cada robot es un agente real y su animación refleja
el estado real de sus tareas.

> ⚠️ **Modo demo por defecto.** Sin credenciales, la app funciona con datos **simulados**,
> etiquetados como tales en toda la interfaz. Nunca se presentan ventas simuladas como ingresos reales.

---

## Inicio rápido

```bash
cd dropshipping-ai-factory
./scripts/install.sh            # npm ci, crea .env.local, typecheck + tests
npm run dev                     # http://localhost:3000
```

Opcional, para el proyecto de vídeo: `./scripts/install.sh --with-video`.

Docker (app + n8n):

```bash
cp .env.example .env
docker compose up --build       # app :3000, n8n :5678
```

## Qué hay en la interfaz

| Página | Contenido |
|---|---|
| **Factory** (`/`) | Fábrica 3D: escritorios de madera, monitores, cinta transportadora, luces verdes y 10 robots. Panel de control para lanzar ejecuciones, progreso por etapa, cola de aprobaciones y botón de emergencia. Al hacer clic en un robot se abre su panel: tareas, resultados, configuración, historial y registros. |
| **Dashboard** | Ingresos, beneficio neto, pedidos, gasto en anuncios, ROAS, CPA, tasa de conversión, productos y campañas activas, estado de agentes y coste de IA. Gráficos diarios, semanales y mensuales. |
| **Tasks & Approvals** | Todas las tareas (ID, agente, estado, input, output, fechas, errores, coste, aprobación), aprobaciones pendientes, ejecuciones e informe del CEO. |
| **Settings** | Controles financieros, aprobaciones obligatorias, estado de lanzamiento de campañas y página de conexiones con botón «Test» por proveedor. |

Estados de los robots (derivados de las tareas reales, `src/lib/agents/ceo.ts → deriveAgentState`):

| Estado | Animación |
|---|---|
| Idle | balanceo suave, pantalla tenue |
| Researching | la cabeza escanea, el monitor parpadea en cian |
| Processing | brazos tecleando, pantalla verde intensa |
| Waiting for approval | se gira hacia el usuario, saluda, baliza ámbar |
| Completed | salta de alegría |
| Error | tiembla, luz roja intermitente |

## Arquitectura

```
src/
  app/                      Next.js 15 (App Router) — páginas y API routes
    api/state               snapshot para la UI (agentes + estados + tareas)
    api/pipeline            POST iniciar ejecución · GET listado
    api/pipeline/[id]/advance   avanza una etapa (UI, n8n o cualquier cliente)
    api/pipeline/[id]/report    informe del CEO Agent
    api/tasks/[id]/approval     aprobar / rechazar (solo humanos)
    api/settings · api/emergency · api/metrics
    api/connections (+ /test)   estado de integraciones, nunca valores secretos
    api/grok/research           servicio Grok Bot (protegido con INTERNAL_API_TOKEN)
    api/webhooks/n8n            comandos entrantes de n8n
  components/               UI, escena 3D (factory/), panel de agente, gráficos
  lib/
    agents/                 los 10 agentes, cada uno en su archivo
    pipeline/stages.ts      el flujo y qué agente posee cada etapa
    pipeline/engine.ts      motor por pasos (CEO): aprobaciones, guardrails, errores
    integrations/           grok, claude, shopify, meta, n8n, video, ping
    guardrails.ts           controles financieros (funciones puras, testeadas)
    schemas.ts              esquemas zod / JSON de todas las entradas y salidas
    store/                  MemoryStore (demo/tests) y SupabaseStore (live)
    demo/data.ts            datos SIMULADOS deterministas
supabase/migrations/        SQL
n8n/workflows/              workflows importables
remotion/                   composición de vídeo AdVideo (Remotion 4)
tests/                      vitest
```

### Flujo de automatización

```
1 Investigación de producto   Product Hunter    (Grok Bot)
2 Análisis de competencia     Store Analyzer    (Grok Bot)
3 Cálculo de rentabilidad     Profit Calculator (determinista) ── bloquea si margen < mínimo
4 Creación de producto        Shopify Builder   (Claude; borrador local)
5 Generación de anuncios      Creative Director (Claude)
6 Generación de vídeos        Video Generator   (spec Remotion / proveedor)
7 Aprobación del usuario      CEO Agent         🔒 reviewLaunch
8 Publicación de producto     Shopify Builder   🔒 publishProduct   (Shopify Admin GraphQL)
9 Lanzamiento de campaña      Campaign Manager  🔒 launchCampaign   (Meta Marketing API, PAUSED por defecto)
10 Seguimiento de ventas      Order Manager     (Shopify orders)
11 Optimización               Ads Optimizer     🔒 applyOptimization (reglas sobre CTR/CPM/CPA/ROAS/CVR)
```

Cada etapa tiene `execute` (investigar, redactar, previsualizar) y opcionalmente `commit` (la acción
externa). **Ningún `commit` se ejecuta sin la aprobación configurada**, y los guardrails se vuelven a
comprobar en el momento del commit. Cada tarea guarda: `id, agentId, status, input, output, createdAt,
startedAt, completedAt, errorLogs, cost, approvalStatus, approvalKey, simulated`.

El motor avanza **una etapa por llamada** (`POST /api/pipeline/{id}/advance`), así funciona igual
desde la UI (auto-advance), desde n8n (workflow «Pipeline ticker») o desde cualquier cliente HTTP.

### Grok Bot

`src/lib/integrations/grok.ts` — usa la API oficial de xAI (`/v1/chat/completions`, compatible con
OpenAI) con `response_format: { type: "json_schema", strict: true }`. Además:

* El prompt de sistema prohíbe inventar estadísticas, ventas, precios, tendencias o fuentes y exige `null` / `"unknown"`.
* La respuesta se valida con zod; JSON inválido o fuera de esquema → error.
* **Sanitizador anti-invención**: cualquier número sin una fuente con URL se borra (`null`), la demanda pasa a `unknown` y la confianza se degrada. Esto se aplica aunque el modelo diga que está verificado.
* Puede ejecutarse como servicio independiente: despliega otra instancia y define `GROK_BOT_URL`; el CEO Agent lo llamará por HTTP (`/api/grok/research`) y revalidará la respuesta.

### Claude

`src/lib/integrations/claude.ts` — SDK oficial `@anthropic-ai/sdk`, salidas estructuradas
(`betaZodOutputFormat`) validadas contra el mismo esquema zod, modelo por defecto `claude-opus-5-5`
(`CLAUDE_MODEL`). Incluye el *fallback* de rechazos del lado del servidor
(`fallbacks: "default"`, beta `server-side-fallback-2026-07-01`); si prefieres no usarlo, elimina
esas dos líneas. Los precios del producto nunca los decide el LLM: los fija el Profit Calculator.

### Control financiero

Configurable en **Settings** (y en `financial_settings` en Supabase):

* Presupuesto diario máximo (suma de todas las campañas activas) y presupuesto por campaña.
* CPA máximo, margen mínimo, ROAS objetivo, límite diario de gasto en IA.
* Qué acciones exigen aprobación humana (por defecto: todas).
* Estado de las campañas nuevas: `PAUSED` (por defecto) o `ACTIVE`.
* **Botón de emergencia**: congela todos los agentes, detiene todas las ejecuciones, impide iniciar
  nuevas y, en modo live, **pausa en Meta todas las campañas lanzadas por la fábrica**.

Los límites de presupuesto, margen y gasto en IA se aplican siempre, aunque se desactive una aprobación.
Las aprobaciones no se pueden conceder vía n8n ni vía webhook: solo desde la app.

## Seguridad, cola de tareas y tiempo real

| Requisito | Implementación |
|---|---|
| **Autenticación** | `src/middleware.ts` + `src/lib/auth/`. Sesión firmada (HMAC-SHA256, cookie `httpOnly`, 12 h). Proveedor: **Supabase Auth** si Supabase está configurado (opcional `AUTH_ALLOWED_EMAILS`), si no un administrador local (`AUTH_ADMIN_EMAIL` / `AUTH_ADMIN_PASSWORD`, comparación en tiempo constante). Límite de 5 intentos fallidos por IP cada 15 min. Con `AUTH_SECRET` el login es obligatorio; **en modo live sin `AUTH_SECRET` la app se niega a servir (503)**; en demo sin `AUTH_SECRET` el login está desactivado y se indica con la etiqueta «auth off». |
| **Credenciales cifradas** | `src/lib/vault.ts`. Las claves introducidas en Settings se cifran con **AES-256-GCM** (IV aleatorio, tag de autenticación) usando `CREDENTIALS_ENCRYPTION_KEY`, que solo vive en el servidor. Son de solo escritura: ninguna API las devuelve. Solo se aceptan nombres de una lista blanca. Las variables de entorno tienen prioridad. |
| **Registro de auditoría** | `audit_logs` (tabla de solo inserción, con un trigger que impide UPDATE/DELETE). Registra login/logout/fallos, inicio de ejecuciones, aprobaciones y rechazos, **cada acción externa ejecutada** (publicar, lanzar, optimizar), cambios de ajustes (con valores anterior/nuevo), credenciales (nunca el valor), configuración de agentes, comandos de n8n y botón de emergencia. Página **Audit**. |
| **Cola de tareas** | `src/lib/worker.ts`, arrancado desde `src/instrumentation.ts`. Avanza las ejecuciones en curso una etapa por ciclo. Cada ejecución se **arrienda** (`claimRun`: UPDATE condicional atómico en Postgres) para que varias instancias no procesen la misma. El worker nunca aprueba: se detiene en cada puerta. En hosts serverless, `WORKER_ENABLED=false` y el workflow de n8n «Pipeline ticker» hace de cola. |
| **Tiempo real** | `GET /api/stream` (Server-Sent Events). Cada escritura en el store emite un evento y la UI recibe una instantánea nueva al momento; además hay un refresco cada 5 s para cambios hechos por otras instancias. Si SSE falla, la UI pasa a sondeo. |
| **Meta Ads Library** | `metaAdLibrarySearch` (`ads_archive`) en el Store Analyzer: anunciantes y anuncios activos de la competencia. **Limitación de Meta**: la API solo devuelve anuncios comerciales entregados en la UE/Reino Unido; fuera de ahí solo anuncios políticos o sociales. Usa `META_AD_LIBRARY_COUNTRIES` (p. ej. `DE,FR,ES`); un resultado vacío no significa que no haya competencia, y así se indica en el output. |

### Correspondencia con la especificación JSON

| Spec `workflow` | Etapa |
|---|---|
| discover_product | product_research |
| analyze_competition | competitor_analysis (+ Ads Library) |
| calculate_profit | profitability |
| prepare_product_listing | product_draft |
| generate_ad_creatives | ad_creatives |
| generate_video | video_generation |
| request_approval | user_approval (y una puerta por cada acción externa) |
| launch_campaign | publish_product + launch_campaign |
| monitor_orders | sales_tracking |
| optimize_campaign | optimization |

Dashboard: agentes en vivo, robots animados, cinta transportadora, **tarjetas de producto**, **pedidos recientes**, ingresos, beneficio neto, gasto en anuncios y ROAS. Interfaz adaptada a móvil (controles plegables en la fábrica).

## Modo demo vs. live

| | demo (por defecto) | live (`APP_MODE=live`) |
|---|---|---|
| Datos | simulados, deterministas, etiquetados | reales de cada proveedor |
| Llamadas externas | ninguna | solo a integraciones configuradas |
| Persistencia | memoria del proceso | Supabase si está configurado; si no, memoria |
| Credencial que falta | — | la tarea falla con «X is not configured» (nunca se inventan datos) |
| Dashboard | serie simulada | solo filas reales (`simulated = false`); nunca se mezclan |

## Configuración

Copia `.env.example` a `.env.local`. Todas las variables se leen **solo en el servidor**; la página de
conexiones recibe únicamente `configured: true/false`. Para producción define `INTERNAL_API_TOKEN`.

| Integración | Variables | Notas |
|---|---|---|
| Shopify | `SHOPIFY_STORE_DOMAIN`, `SHOPIFY_ADMIN_ACCESS_TOKEN`, `SHOPIFY_API_VERSION` | App personalizada con `write_products, read_orders, read_fulfillments, read_inventory` |
| Meta Ads | `META_ACCESS_TOKEN`, `META_AD_ACCOUNT_ID`, `META_PIXEL_ID`, `META_API_VERSION` | Token de usuario del sistema con `ads_management`. Sin píxel solo se crea la campaña |
| Grok | `XAI_API_KEY`, `GROK_MODEL`, `GROK_BOT_URL` | |
| Claude | `ANTHROPIC_API_KEY`, `CLAUDE_MODEL` | |
| Supabase | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY` | Ejecuta `supabase/migrations/0001_init.sql` y `0002_auth_audit_vault_queue.sql` (RLS activado, sin políticas públicas). Crea los usuarios en Supabase Auth |
| Auth | `AUTH_SECRET`, `AUTH_ADMIN_EMAIL`, `AUTH_ADMIN_PASSWORD`, `AUTH_ALLOWED_EMAILS` | `AUTH_SECRET` obligatorio en live (`openssl rand -base64 48`) |
| Bóveda | `CREDENTIALS_ENCRYPTION_KEY` | `openssl rand -hex 32`. Si la pierdes, las credenciales guardadas no se pueden descifrar |
| Worker | `WORKER_ENABLED`, `WORKER_INTERVAL_MS` | `false` en Vercel/serverless |
| n8n | `N8N_BASE_URL`, `N8N_WEBHOOK_SECRET` | Importa `n8n/workflows/*.json` |
| Vídeo | `VIDEO_PROVIDER`, `VIDEO_PROVIDER_API_URL`, `VIDEO_PROVIDER_API_KEY` | Contrato genérico `POST {url}/render` |

Las versiones de API (`SHOPIFY_API_VERSION`, `META_API_VERSION`) y los precios por token
(`*_PRICE_*_PER_MTOK`) son configurables porque cambian; compruébalos en la documentación oficial
antes de pasar a live.

### n8n

* `01-pipeline-ticker.json` — cada 2 min llama `advance_all` (avanza las ejecuciones en curso).
* `02-factory-events.json` — recibe eventos `approval.requested`, `run.error`, `emergency_stop`, `run.completed` (verifica `X-Factory-Secret`) y los formatea para que conectes Slack/Email/Telegram.
* `03-daily-research.json` — inicia una ejecución de investigación los días laborables.

Variables de entorno en n8n: `FACTORY_URL`, `FACTORY_INTERNAL_TOKEN`, `N8N_WEBHOOK_SECRET`.

### Vídeo (Remotion)

```bash
cd remotion && npm install
npx remotion studio src/index.ts                          # editor
npx remotion render src/index.ts AdVideo out/ad.mp4 --props='{"productName":"…","hooks":["…"],"price":"$39.99","cta":"Shop now","accent":"#39ff88"}'
```

El Video Generator devuelve la spec y el comando exacto de render en el output de su tarea.

## Pruebas

```bash
npm run typecheck
npm test                 # vitest: rentabilidad, guardrails, Grok (fetch simulado), optimizador, motor completo
npm run build
npm start & npm run test:e2e   # smoke test HTTP del flujo completo en modo demo
```

## Despliegue

* **Docker**: `Dockerfile` (salida `standalone` de Next.js, usuario sin privilegios, healthcheck) y `docker-compose.yml` (app + n8n).
* **Vercel**: `vercel.json` incluido. Las funciones serverless no comparten memoria, así que en Vercel usa **modo live con Supabase**; para la demo usa Docker o `npm start`.
* CI: `.github/workflows/dropshipping-ai-factory.yml` (typecheck, tests, build, smoke test).

## Estado de verificación

Verificado en este entorno: typecheck, 44 tests unitarios/integración, build de producción, flujo
completo de 11 etapas por HTTP y en navegador (Playwright) en modo demo, servidor `standalone`, render
de fotogramas de Remotion. Con login activado: redirección y 401 sin sesión, login correcto e
incorrecto, el worker llevando una ejecución hasta la aprobación sin intervención del navegador,
eventos SSE, credencial cifrada que no aparece en ninguna respuesta ni en el log, registro de
auditoría y vistas de móvil sin desbordamiento horizontal.

**No verificado contra servicios reales** (no había credenciales): Grok/xAI, Claude, Shopify Admin API,
Meta Marketing API, Meta Ad Library, Supabase (incluidos Supabase Auth, los arrendamientos de la cola
y las migraciones), n8n y proveedores de vídeo. Esas integraciones están implementadas según
la documentación oficial y cubiertas con tests con `fetch` simulado (Grok), pero deben probarse con el
botón **Test** de Settings y con una tienda/cuenta publicitaria de pruebas antes de usar dinero real.
La imagen Docker no se pudo construir aquí (sin demonio Docker).
