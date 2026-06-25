# TokenArena (extensión VSCode) — Esqueleto Fase 0

Compite con tu equipo por quién mejor usa la IA. Los anuncios en la status bar
alimentan un **pote semanal**; gana el de mayor **Score de calidad**.

> Diseño completo y decisiones en [`DESIGN.md`](./DESIGN.md).

## Qué hace este esqueleto (Fase 0)

- Lee **tokens reales de Claude Code** desde `~/.claude/projects/**/*.jsonl`
  (solo conteos y timestamps, nunca contenido — ver privacidad en DESIGN.md §5).
- Calcula un **Score de calidad** diario (volumen × profundidad × diversidad, con tope diario).
- Muestra un **anuncio placeholder** rotatorio y el **Score del día** en la status bar.
- Acumula un **pote local simulado** con el valor de impresiones/clicks.
- Deja preparados los adaptadores de **Cursor** y **Copilot** (desactivados hasta Fase 2)
  y el **SyncClient** al backend (modo offline si no hay `serverUrl`).

## Estructura

```
src/
  extension.ts            Punto de entrada: orquesta ciclo y comandos
  MetricsCollector.ts     Junta providers + normaliza por herramienta
  SyncClient.ts           Envío de agregados al backend (stub / offline)
  providers/
    types.ts              Interfaz UsageProvider + SessionMetric
    ClaudeCodeProvider.ts  Lee transcripts reales de Claude Code
    StubProviders.ts      Cursor / Copilot (Fase 2)
  score/
    ScoreEngine.ts        Score de calidad anti-trampa
  ads/
    AdCatalog.ts          Catálogo de ads simulado + rotador
  ui/
    StatusBar.ts          Render de ad + score en la status bar
```

## Desarrollo

```bash
npm install
npm run compile        # o npm run watch
```

Luego pulsa **F5** en VSCode ("Ejecutar extensión TokenArena") para abrir una
ventana Extension Development Host con la extensión cargada.

## Comandos

- `TokenArena: Ver mi Score y estado del equipo`
- `TokenArena: Recalcular métricas ahora`
- `TokenArena: Unirse a un equipo con código`

## Configuración (`settings.json`)

| Ajuste | Por defecto | Descripción |
|--------|-------------|-------------|
| `tokenArena.pollIntervalSeconds` | 60 | Frecuencia de relectura de métricas |
| `tokenArena.dailyTokenCap` | 2000000 | Tope diario de tokens que cuentan |
| `tokenArena.teamCode` | "" | Código de tu equipo |
| `tokenArena.serverUrl` | "" | Backend (vacío = offline) |
| `tokenArena.adRotationSeconds` | 20 | Rotación del anuncio |

## Siguiente (Fase 1)

Pote real (aporte empresa), cierre semanal winner-takes-all, liga global,
panel webview, firma de payload y señales de calidad por cambios en disco.
