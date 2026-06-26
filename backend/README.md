# TokenArena — Backend (Fase 1)

API de equipos, invitaciones, sync de Score, **cierre semanal winner-takes-all** y **liga global**.

- **Runtime:** Node 24 + Fastify
- **Datos:** SQLite integrado (`node:sqlite`) para el piloto. Capa de datos aislada
  en `repo.ts` para migrar a PostgreSQL en la fase pública (DESIGN.md §7).
- **Privacidad:** solo recibe agregados (Score, tokens, sesiones). Nunca contenido.

## Arranque

```bash
npm install
npm run build
npm start            # escucha en :8787 (PORT para cambiarlo)
```

### Almacén de datos (SQLite ↔ Postgres)

La capa de datos elige el motor por entorno (ver `db.ts` → `openStore`):

- **Sin `DATABASE_URL`** → SQLite local (`node:sqlite`). Piloto y tests.
- **Con `DATABASE_URL`** → Postgres (Supabase/Neon) vía `pg`. Producción / hosting gratis.

```bash
DATABASE_URL="postgres://user:pass@host/db" npm start
```

El esquema y las queries son comunes a ambos motores (alias citados para preservar
el camelCase; placeholders `?` traducidos a `$n` para Postgres). La verificación
contra un Postgres real se hará en T3.3 (deploy) con una connection string.

Prueba end-to-end del flujo completo (sin abrir puerto):

```bash
npm run build && npm run seed
```

## Endpoints

| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET`  | `/health` | Estado + semana actual |
| `POST` | `/v1/teams` | Crear equipo `{name, deviceId, mode?}` → `inviteCode` |
| `POST` | `/v1/teams/join` | Unirse `{inviteCode, deviceId, displayName?}` |
| `POST` | `/v1/sync` | Sync de scores `{teamCode, deviceId, scores[]}` |
| `GET`  | `/v1/teams/:code/leaderboard?week=` | Ranking del equipo + pote |
| `POST` | `/v1/teams/:code/pot` | Aportar al pote `{amount, source?}` |
| `GET`  | `/v1/league?week=` | Liga global entre equipos |
| `POST` | `/v1/cycle/close` | Cerrar semana y adjudicar `{week?}` |

## Reglas de negocio implementadas

- **Mínimo 2 miembros** para que un equipo opte al pote (`eligible`).
- **Winner-takes-all**: al cerrar la semana, el de mayor Score se lleva todo el pote.
- **Idempotente**: cerrar dos veces la misma semana no readjudica.
- **weekId ISO** (lunes-domingo, UTC) para agregar Score y pote.

## Conexión con la extensión

El `SyncClient` de la extensión ya hace `POST {serverUrl}/v1/sync` con
`{teamCode, deviceId, scores}`. Basta con poner `tokenArena.serverUrl` apuntando
aquí (p.ej. `http://localhost:8787`) y un `tokenArena.teamCode` válido.

## Pendiente (Fase 1.x → 2)

- Auth real (OAuth corporativo) y firma del payload de sync.
- Cron de cierre semanal automático (ahora es endpoint manual).
- Repesca / histórico de `weekly_results` por API.
- Migración a PostgreSQL + Redis para leaderboards en tiempo real.
