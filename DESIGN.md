# TokenArena — Plan & Arquitectura

> Nombre provisional. Extensión de VSCode que gamifica el uso de IA entre compañeros:
> equipos compiten por un "pote" (ads) y gana quien mejor usa la IA cada semana.

---

## 1. Concepto

Inspirado en **Kickbacks.ai** (subasta el spinner de Claude Code y reparte 50% de ingresos por ads
al developer), pero con un giro fundamental:

- En vez de **ingreso pasivo individual 50/50**, el ingreso por ads se junta en un **pote de equipo**.
- En vez de premiar **tokens crudos**, se premia un **Score de calidad** (uso real, no quemar tokens).
- En vez de competir solo, hay que **invitar/unirse a un equipo (mín. 2)** y existe una **liga global**.

**Propuesta de valor (interna):** convertir la adopción de IA en un juego de equipo. La empresa
gana porque la gente aprende a usar bien las herramientas; los equipos ganan un pote semanal.

**El cuello de botella de Kickbacks** (no tenían anunciantes reales) lo evitamos arrancando
**sin ads reales**: el pote en el piloto interno es presupuesto/premio puesto por la empresa.
Los ads reales son la fase pública.

---

## 2. Mecánica del juego

### Equipos
- Un usuario **crea un equipo** y obtiene un **código/link de invitación**.
- Mínimo **2 miembros** para que el equipo sea elegible al premio.
- Modelo elegido: **Equipos + Liga global**.
  - Dentro del equipo compites por **su pote semanal**.
  - Entre equipos hay un **ranking global** (prestigio, no dinero) por Score agregado del equipo.

### Ciclo y premio
- Ciclo **semanal** (lunes 00:00 → domingo 23:59, zona horaria configurable).
- **Winner-takes-all**: al cerrar la semana, el miembro con **mayor Score** se lleva **todo el pote**
  acumulado por el equipo esa semana.
- En empate: desempata (a) Score, (b) días activos, (c) timestamp del primer evento de la semana.

### El "pote"
- **Modo interno (piloto):** el pote = aporte fijo de la empresa por equipo y semana
  (o multiplicador por miembro activo). No hay ads reales; los "ads" son placeholders.
- **Modo público (futuro):** el pote = ingresos reales por ads mostrados en la terminal de los
  miembros del equipo, agregados al pote del equipo.

---

## 3. Score de calidad (el corazón anti-trampa)

Premiar tokens crudos incentiva quemar tokens (caro y falseable). Definimos un **Score compuesto**
que pondera **volumen** por **señales de uso real**.

```
Score_diario = Σ sesiones del día de [ tokens_normalizados × factor_calidad ]
factor_calidad ∈ [0.2 .. 1.5] según señales:
  + acción aceptada / código aplicado
  + cambios reales en el working tree (líneas tocadas, archivos)
  + diversidad de prompts (penaliza prompts idénticos repetidos)
  + sesión con duración/profundidad razonable (penaliza ráfagas automáticas)
  - patrones de bot (intervalos regulares, prompts plantilla, sin cambios en disco)
```

Reglas duras anti-abuso:
- **Tope diario** de tokens que cuentan por persona (anti "dejar la máquina quemando").
- **Rate limiting**: ráfagas por encima de X req/min con factor_calidad → 0.
- **Normalización por herramienta** (ver §6): 1 token de Claude Code ≠ 1 token de Copilot;
  cada herramienta tiene su coeficiente para que la comparación sea justa.

> El Score se calcula **localmente** y se sube ya agregado (ver §5 Privacidad). El servidor
> re-valida con heurísticas anti-trampa antes de adjudicar el pote.

---

## 4. Anuncios en la terminal (placeholder en MVP)

- Renderizado en la **status bar** de VSCode y/o reemplazando el spinner durante esperas de IA.
- MVP: catálogo de **ads simulados** (banners internos, mensajes de la empresa, tips de IA).
- Cada impresión/clic genera **valor ficticio** que alimenta el pote del equipo → así validamos
  toda la mecánica (impresión → pote → reparto) sin depender de demanda real.
- Fase pública: reemplazar el catálogo simulado por un **marketplace de pujas** real (como Kickbacks).

---

## 5. Privacidad — "solo métricas agregadas"

Principio: **nunca sale contenido** de prompts ni de código de la máquina del usuario.

Qué SÍ sale (payload de sincronización):
- Conteos: tokens normalizados, nº de sesiones, nº de eventos, líneas tocadas (agregado).
- Score diario ya calculado + desglose de factores (sin contenido).
- Metadatos mínimos: herramienta (claude-code/cursor/copilot), timestamps, id de equipo, id de usuario.

Qué NO sale nunca:
- Texto de prompts, respuestas del modelo, rutas completas, contenido de archivos, nombres de repos.

Refuerzos:
- Score firmado localmente (clave por dispositivo) para detectar manipulación del payload.
- El usuario puede ver exactamente qué se sube (panel "tu telemetría").

---

## 6. Medición multi-herramienta (realidad técnica)

Honestidad de ingeniería: **no todas las herramientas exponen tokens igual de bien.**

| Herramienta  | Fuente de datos                                   | Viabilidad      | Estrategia |
|--------------|---------------------------------------------------|-----------------|-----------|
| Claude Code  | Transcripts JSONL en `~/.claude/projects/**` con `usage` (input/output tokens) por mensaje | **Alta** (datos reales) | Leer y agregar tokens reales por sesión |
| Cursor       | SQLite local (`state.vscdb`), telemetría no documentada de tokens | **Media/baja** | Aproximar por nº de chats/aceptaciones; coeficiente normalizador |
| Copilot      | No expone conteo de tokens local | **Baja** | Proxy por completions aceptadas (API de extensión) → métrica de actividad |

Conclusión de diseño:
- El **Score** existe precisamente para **homogeneizar** herramientas dispares en una unidad común.
- **MVP arranca con Claude Code** (datos reales y fiables) y deja Cursor/Copilot como **adaptadores**
  detrás de una interfaz `UsageProvider` común, activables progresivamente.

```
interface UsageProvider {
  id: 'claude-code' | 'cursor' | 'copilot'
  poll(): Promise<SessionMetric[]>   // solo agregados, sin contenido
  coefficient: number                // normalización entre herramientas
}
```

---

## 7. Arquitectura técnica

```
┌─────────────────────────── Cliente: Extensión VSCode ───────────────────────────┐
│  UsageProviders (claude-code | cursor | copilot)  → MetricsCollector             │
│  ScoreEngine (cálculo local + factores de calidad + firma)                       │
│  AdRenderer (status bar / spinner)  ←  AdCatalog (simulado en MVP)               │
│  TeamPanel (webview: equipo, leaderboard, pote, invitaciones)                    │
│  SyncClient (envía solo agregados firmados)                                      │
└───────────────────────────────────────┬──────────────────────────────────────────┘
                                         │ HTTPS (REST/JSON)
┌────────────────────────────────────────▼─────────────────────────── Backend ──────┐
│  API (auth, teams, invites, sync de métricas)                                      │
│  ScoreValidator (re-valida anti-trampa)                                            │
│  PotEngine (acumula pote por equipo; semanal)                                      │
│  Scheduler (cierre semanal → adjudica winner-takes-all)                            │
│  Leaderboards (equipo + liga global)                                               │
│  AdService (catálogo simulado MVP → marketplace de pujas público)                  │
└───────────────────────────────────────┬───────────────────────────────────────────┘
                                         │
                                   ┌─────▼─────┐
                                   │ Postgres  │  (+ Redis para leaderboards/rate-limit)
                                   └───────────┘
```

**Stack propuesto:**
- Extensión: TypeScript + VSCode Extension API; webview en React (panel de equipo/leaderboard).
- Backend: Node/TypeScript (NestJS o Fastify) — comparte tipos con la extensión.
- DB: PostgreSQL; Redis para leaderboards en tiempo real y rate-limiting.
- Auth: OAuth corporativo (Google Workspace / Microsoft) en piloto interno.
- Pagos (solo fase pública): Stripe Connect para payout del pote real.

---

## 8. Modelo de datos (borrador)

```
User(id, email, displayName, deviceKeyPub)
Team(id, name, inviteCode, createdBy, mode='internal'|'public')
TeamMember(teamId, userId, joinedAt, active)
Session(id, userId, tool, startedAt, tokensRaw, tokensNorm, linesTouched, qualityFactor, signature)
DailyScore(userId, teamId, date, score, breakdown_json)
PotLedger(teamId, weekId, source='ad-sim'|'ad-real'|'company', amount, createdAt)
WeeklyResult(teamId, weekId, winnerUserId, potAwarded, closedAt)
AdImpression(userId, adId, weekId, kind='impression'|'click', value)  // alimenta PotLedger
```

---

## 9. Roadmap por fases

**Fase 0 — Esqueleto (MVP interno)**
- Extensión con status bar + ad placeholder.
- `UsageProvider` de Claude Code leyendo transcripts → tokens reales.
- ScoreEngine básico (volumen + tope diario + 1-2 factores de calidad).
- Backend mínimo: equipos, invitación por código, sync de Score, leaderboard de equipo.

**Fase 1 — Juego completo interno**
- Pote (aporte empresa) + cierre semanal + winner-takes-all.
- Liga global entre equipos.
- Panel webview (equipo, ranking, pote, "tu telemetría").
- Endurecer anti-trampa + firma de payload.

**Fase 2 — Multi-herramienta**
- Adaptadores Cursor y Copilot detrás de `UsageProvider`.
- Coeficientes de normalización calibrados con datos del piloto.

**Fase 3 — Público / SaaS**
- Marketplace de ads con pujas reales (reemplaza catálogo simulado).
- Stripe Connect (payout real del pote), multi-tenant, términos legales, GDPR.

---

## 10. Riesgos abiertos / a decidir

1. **Coste de tokens**: aunque el Score frena el abuso, fomentar uso intensivo de IA tiene coste real.
   ¿Hay presupuesto/tope por equipo desde la empresa?
2. **Cursor/Copilot sin tokens fiables**: si la "justicia" multi-herramienta es crítica, hay que
   calibrar coeficientes con cuidado o limitar el premio a herramientas con datos reales.
3. **Demanda de ads (fase pública)**: es lo que mató el atractivo de Kickbacks. Validar antes de invertir.
4. **Anti-trampa**: usuarios técnicos = adversarios sofisticados. El piloto interno sirve para
   descubrir vectores de abuso reales antes de abrir al público.
5. **Cultura**: cuidado con que la competición genere presión tóxica; quizá premios por equipo
   (no solo individuales) o reconocimiento, no solo dinero.
```
