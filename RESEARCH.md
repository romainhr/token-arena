# TokenArena — Investigación (deep research, 2026-06)

Informe accionable sobre UX, dashboards y hosting gratis. Generado con un harness de
deep research (6 ángulos → 24 fuentes → 111 claims → verificación adversarial).

> **Nota de fiabilidad**: la verificación se completó para UX/gamificación (claims marcados
> ✅ verificados 2-3 votos). Los bloques de **hosting** y **publicación** no pudieron
> re-verificarse por un tope de sesión del harness; se marcan 🟡 (alta confianza, conocimiento
> propio + snippets de las búsquedas) y conviene confirmar límites exactos antes de desplegar.

---

## 1. UX — patrones probados

### Notificaciones y status bar (✅ docs oficiales VSCode)
- **Status bar**: ítems primarios/globales a la **izquierda**, secundarios/contextuales a la
  **derecha**; etiquetas cortas; iconos solo para metáforas claras. **Limitar** el número de
  ítems (el área es compartida). → *Ya lo hacemos; mantener 1–2 ítems máximo.*
- **Notificaciones**: solo cuando es **absolutamente necesario**, **una a la vez**, sin repetir, y
  con **"No volver a mostrar"** en cada una. → Las alertas gamificadas ("te adelantaron", "ganaste
  el pote") deben ser **raras y descartables**. Mantener los **ads en la status bar/spinner**, no
  en notificaciones.
- ⚠️ Matiz: el claim "VSCode prohíbe explícitamente usar notificaciones para promoción" fue
  **refutado (0-3)** — no está prohibido, pero el espíritu es la contención.

### Leaderboards y competición sana (✅ Yu-kai Chou / IRF / estudios)
- **Mostrar percentiles / posición relativa**, no el rank global crudo: "estás en el top 24%"
  motiva; "rank 42.372" genera desesperanza en la mayoría.
- Los leaderboards tradicionales **solo motivan al top 5–10%**. → Necesitamos vistas **relativas**
  ("tú vs. los de al lado") y segmentadas, no un único ranking absoluto.
- **La comunidad importa**: los leaderboards fallan si compites con gente que no conoces. →
  Nuestro modelo de **equipos (compañeros reales)** es exactamente lo correcto.
- **Efectos contraproducentes son frecuentes** (mapeo de 87 papers: badges, leaderboards,
  competiciones y puntos son los elementos que más efectos negativos causan; en el estudio
  Habitica *todos* los participantes los sufrieron). La **percepción de justicia** del sistema de
  recompensa predice la motivación a largo plazo. → Transparencia total del Score, premios de
  **equipo** además del individual, y suavizar el winner-takes-all puro (reconocimiento/consuelo).

### Anti-trampa (✅ + Goodhart)
- **Ley de Goodhart**: "cuando una medida se convierte en objetivo, deja de ser buena medida". →
  Puntuar **tokens/output crudos será gameado** en cuanto se compita por ello. Validado: premiar
  líneas de código incentiva inflarlas degradando calidad.
- No hace falta ser **a prueba de balas**: basta con que **el esfuerzo de hacer trampa supere el
  valor percibido del premio**.
- **Tope diario por comportamiento** limita el abuso (✅). Un competidor real (LevelUp) ya detecta
  **spam / copy-paste / IA / idle**. → Confirma nuestra dirección: Score ponderado por calidad +
  tope diario + anti-bot.
- Hueco de mercado: LevelUp (gamificación de coding) **no tiene leaderboards ni equipos** y ~1.103
  instalaciones → el nicho **competición por equipos** está sin atender.

---

## 2. Dashboards — principios y librerías

- **Principios**: resumen antes que detalle; posición **relativa/percentil**; sparklines; estado
  codificado en forma además de número (chips, franjas). *Aplicado parcialmente en nuestro dashboard.*
- **Referencias**: estética limpia tipo Vercel / Linear / PostHog (jerarquía tipográfica, tablas
  densas legibles, un acento).
- **Librerías de charts 2026** (🟡 comparativas LogRocket/Embeddable):
  - **Recharts** — React, fácil, ideal para empezar (barras/áreas simples).
  - **ECharts** — muy potente, para visualizaciones ricas.
  - **Visx** — bajo nivel (D3) si se quiere control total.
  - **Chart.js / Nivo** — alternativas equilibradas.
  - → Para nuestras barras actuales **no necesitamos librería todavía**; introducir **Recharts**
    cuando el dashboard crezca (tendencias semanales, históricos).

---

## 3. Hosting gratis 🟡 (confirmar límites antes de desplegar)

**Realidad del free tier 2026** (snippet Render confirma los dos primeros):
- **Fly.io**: ya **exige tarjeta**, sin free tier para nuevos usuarios. ❌ para "arrancar gratis".
- **Railway**: crédito de ~$1/mes / trial → en la práctica **no es gratis** sostenido. ❌
- **Render (free web service)**: corre nuestro **Node/Fastify tal cual** y sirve el dashboard;
  **se duerme** tras inactividad (cold starts) — aceptable en piloto interno. ⚠️ **Pega**: el disco
  persistente es de pago y la Postgres free caduca → **SQLite no persiste** en el FS efímero.
- **Cloudflare Workers + D1**: **gratis y persistente**. D1 es SQLite-compatible (free: ~5GB,
  ~5M filas leídas/día, ~100k escritas/día). ⚠️ Workers no corre Fastify nativo → usar **Hono**
  (framework tipo Fastify, nativo de Workers) y migrar la capa de datos a un binding D1.
- **Supabase / Neon**: **Postgres gratis** persistente (Supabase añade auth y edge functions).

### Recomendación de pila para arrancar gratis
**Objetivo (truly free + persistente): Cloudflare Workers + D1 + Hono.**
- Pros: gratis de verdad, persistente, escala, sirve API + dashboard estático, sin cold-starts.
- Contras: reescribir `server.ts` Fastify→Hono (rutas simples, poco trabajo) y `repo.ts`
  node:sqlite→D1. **Nuestra capa de datos ya está aislada** en `repo.ts`, así que la migración
  está acotada.

**Alternativa sin refactor inmediato: Render (free) + Supabase/Neon Postgres.**
- Mantiene Fastify; migrar solo `repo.ts` node:sqlite→Postgres. Cold-starts tolerables en piloto.

> Decisión sugerida: **empezar en Render + Supabase** (cero cambio de framework, salida rápida al
> aire) y dejar **Cloudflare D1** como objetivo cuando haya tráfico/sostenibilidad. Ambas rutas solo
> tocan `repo.ts` gracias al diseño actual.

---

## 4. Publicación de la extensión 🟡

- **VS Code Marketplace**: gratis, vía CLI **`@vscode/vsce`**; requiere un **publisher** gratuito y
  un **PAT de Azure DevOps**.
- **Open VSX** (Eclipse Foundation, vendor-neutral): vía CLI **`ovsx`**; **necesario** para usuarios
  de **Cursor / VSCodium / Windsurf** (no usan el Marketplace de Microsoft).
- **CI**: la GitHub Action **`HaaLeo/publish-vscode-extension`** publica a **ambos** registros.
- → **Publicar en los dos** (nuestra audiencia usa Cursor). Añadir icono, README de marketplace y
  branding antes de publicar.

---

## Fuentes principales
- VSCode UX: code.visualstudio.com/api/ux-guidelines/{notifications,status-bar}
- Gamificación: yukaichou.com (leaderboards/Octalysis), theirf.org (do's & don'ts),
  ScienceDirect S0950584922002518 y S1071581918305135 (efectos contraproducentes)
- Goodhart: axify.io/blog/goodhart-law, jellyfish.co (Goodhart en ingeniería)
- Competidor: marketplace.visualstudio.com/items?itemName=Sinandev.levelup
- Charts: blog.logrocket.com/best-react-chart-libraries-2026, embeddable.com
- Hosting: render.com/articles/platforms-with-a-real-free-tier-...-2026,
  developers.cloudflare.com/d1/platform/limits
- Publicación: code.visualstudio.com/api/working-with-extensions/publishing-extension,
  open-vsx.org, github.com/HaaLeo/publish-vscode-extension
