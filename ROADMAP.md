# TokenArena — Plan de desarrollo

Plan derivado de `DESIGN.md` + hallazgos de `RESEARCH.md`. Las tareas viven en **beads**
(`bd ready` para ver lo desbloqueado). Esto es el mapa legible; beads es la fuente de verdad.

Estado de partida: **MVP funcionando** (extensión + backend + dashboard, todo verificado).
Prioridades beads: P0 crítico … P4 backlog.

---

## E1 · Hardening del Score (anti-trampa) — P1
*Por qué (RESEARCH §1): Goodhart — puntuar tokens crudos se gameará. El esfuerzo de trampa debe
superar el valor del premio; tope diario + señales de calidad + anti-bot.*
- **T1.1** Tope diario configurable y por-herramienta en `ScoreEngine`.
- **T1.2** Señales de calidad reales: líneas tocadas / archivos / código aplicado (workspace edits o git diff).
- **T1.3** Detección anti-bot: ráfagas regulares, prompts idénticos, idle → factor 0.
- **T1.4** Re-validación server-side del Score (`ScoreValidator`) + firma del payload por dispositivo.
- **T1.5** Transparencia: vista "cómo se calcula tu Score" (percepción de justicia → retención).

## E2 · UX de competición sana — P1
*Por qué (RESEARCH §1): percentiles > rank crudo; notificaciones contenidas; suavizar winner-takes-all.*
- **T2.1** Leaderboard relativo/percentil ("top X%", "tú vs. vecinos") en panel y dashboard.
- **T2.2** Notificaciones con "No volver a mostrar", una a la vez, solo eventos clave.
- **T2.3** Suavizar winner-takes-all: reconocimiento + premio de equipo / consuelo configurable.
- **T2.4** Onboarding de invitación: crear equipo desde la extensión y copiar enlace/código.

## E3 · Backend de producción + hosting gratis — P0
*Por qué (RESEARCH §3): SQLite no persiste en free tiers efímeros. Capa de datos ya aislada en `repo.ts`.*
- **T3.1** Convertir `repo.ts` a interfaz de datos **async** (preparar Postgres/D1). *(bloquea T3.2, T3.4)*
- **T3.2** Adaptador **Postgres** (Supabase/Neon) + migración de esquema. *(dep: T3.1)*
- **T3.3** Deploy en **Render free** + variables de entorno + healthcheck. *(dep: T3.2)*
- **T3.4** Objetivo: port a **Cloudflare Workers + D1 + Hono**. *(dep: T3.1)*
- **T3.5** Auth corporativa (OAuth Google/Microsoft) sustituyendo `deviceId`.
- **T3.6** Cron de cierre semanal automático sustituyendo el endpoint manual. *(dep: T3.3)*
- **T3.7** Cola/retry de sync offline en la extensión.

## E4 · Mejora del dashboard — P2
*Por qué (RESEARCH §2): resumen→detalle, percentiles, sparklines; Recharts cuando crezca.*
- **T4.1** Aplicar principios: resumen antes que detalle, percentiles, estado en chips.
- **T4.2** Tendencia semanal por equipo/persona (sparkline / Recharts). *(dep: T3.2 para histórico)*
- **T4.3** Histórico de ganadores (`weekly_results`) + API.
- **T4.4** Responsive + accesibilidad (focus states; `prefers-reduced-motion` ya hecho).

## E5 · Distribución de la extensión — P2
*Por qué (RESEARCH §4): Marketplace + Open VSX (audiencia usa Cursor); CI con HaaLeo Action.*
- **T5.1** Branding: icono, README de marketplace, capturas, categorías. *(bloquea T5.2, T5.3)*
- **T5.2** Publicar en **VS Code Marketplace** (publisher + `vsce`). *(dep: T5.1)*
- **T5.3** Publicar en **Open VSX** (`ovsx`). *(dep: T5.1)*
- **T5.4** GitHub Action `HaaLeo/publish-vscode-extension` → publica a ambos en release. *(dep: T5.2, T5.3, F1)*
- **T5.5** Flujo de primer uso / `serverUrl` por defecto.

## E6 · Multi-herramienta (Fase 2) — P3
*Por qué (DESIGN §6): homogeneizar herramientas vía coeficiente; Claude Code ya real.*
- **T6.1** Adaptador **Cursor** (aprox. por chats/aceptaciones) + coeficiente.
- **T6.2** Adaptador **Copilot** (completions aceptadas) + coeficiente.
- **T6.3** Calibrar coeficientes con datos del piloto. *(dep: T6.1, T6.2)*

## Fundacional / infra
- **F1** Configurar remoto git (GitHub) — *requiere confirmación tuya*. *(bloquea T5.4)*
- **F2** Tests (`ScoreEngine`, `repo`, `week`) + CI (build + test). — P1
- **F3** Documentar build & test en `CLAUDE.md`/README. — P3

---

### Orden sugerido (camino crítico al "lanzamiento gratis")
1. **F2** (tests, red de seguridad) → **E3 T3.1→T3.2→T3.3** (persistencia + deploy gratis).
2. **E1** (endurecer Score) en paralelo — es el corazón de la justicia del juego.
3. **E5 T5.1→T5.2/T5.3** (publicar) una vez el backend esté al aire.
4. **E2** (UX sana) y **E4** (dashboard) iterando con usuarios del piloto.
5. **T3.4** (Cloudflare) y **E6** (multi-herramienta) cuando haya tracción.
