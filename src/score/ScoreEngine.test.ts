import assert from "node:assert";
import { test } from "node:test";
import { NormalizedSession } from "../MetricsCollector";
import { ScoreEngine } from "./ScoreEngine";

function session(over: Partial<NormalizedSession>): NormalizedSession {
  return {
    sessionId: "s",
    tool: "claude-code",
    date: "2026-06-25",
    inputTokens: 0,
    outputTokens: 0,
    messageCount: 5,
    firstEventAt: 0,
    lastEventAt: 0,
    tokensRaw: 0,
    tokensNorm: 0,
    ...over,
  };
}

test("aplica el tope diario de tokens", () => {
  const engine = new ScoreEngine({ dailyTokenCap: 1000 });
  // 3 sesiones (diversidad 1.0) con 8+ mensajes (profundidad 1.2), 5000 tokens totales
  const sessions = [
    session({ sessionId: "a", tokensNorm: 3000, messageCount: 8 }),
    session({ sessionId: "b", tokensNorm: 1000, messageCount: 8 }),
    session({ sessionId: "c", tokensNorm: 1000, messageCount: 8 }),
  ];
  const [day] = engine.computeDaily(sessions);
  assert.strictEqual(day.breakdown.cappedTokens, 1000, "tokens topados al cap");
  assert.strictEqual(day.score, Math.round(1000 * 1.2 * 1.0));
  assert.ok(day.breakdown.notes.some((n) => n.includes("Tope diario")));
});

test("tope por-herramienta limita cada herramienta antes de sumar", () => {
  const engine = new ScoreEngine({ dailyTokenCap: 1_000_000, perToolDailyCap: { "claude-code": 1000 } });
  // 3 sesiones claude-code (diversidad 1.0, profundidad 1.2) sumando 5000, topadas a 1000.
  const day = engine.computeDaily([
    session({ sessionId: "a", tool: "claude-code", tokensNorm: 3000, messageCount: 8 }),
    session({ sessionId: "b", tool: "claude-code", tokensNorm: 1000, messageCount: 8 }),
    session({ sessionId: "c", tool: "claude-code", tokensNorm: 1000, messageCount: 8 }),
  ])[0];
  assert.strictEqual(day.breakdown.cappedTokens, 1000, "claude-code topado a 1000");
  assert.ok(day.breakdown.notes.some((n) => n.includes("por-herramienta")));
});

test("tope por-herramienta es independiente entre herramientas", () => {
  const engine = new ScoreEngine({ dailyTokenCap: 1_000_000, perToolDailyCap: { "claude-code": 1000 } });
  // claude-code topado a 1000; cursor sin tope -> 500 cuenta entero. Total 1500.
  const day = engine.computeDaily([
    session({ sessionId: "a", tool: "claude-code", tokensNorm: 5000, messageCount: 8 }),
    session({ sessionId: "b", tool: "cursor", tokensNorm: 500, messageCount: 8 }),
    session({ sessionId: "c", tool: "cursor", tokensNorm: 0, messageCount: 8 }),
  ])[0];
  assert.strictEqual(day.breakdown.cappedTokens, 1500);
});

test("factor de profundidad penaliza sesiones de un solo turno", () => {
  const engine = new ScoreEngine({ dailyTokenCap: 1_000_000 });
  const shallow = engine.computeDaily([
    session({ sessionId: "a", tokensNorm: 100, messageCount: 1 }),
    session({ sessionId: "b", tokensNorm: 100, messageCount: 1 }),
    session({ sessionId: "c", tokensNorm: 100, messageCount: 1 }),
  ])[0];
  assert.strictEqual(shallow.breakdown.depthFactor, 0.5);
});

test("factor de diversidad penaliza una sola sesión", () => {
  const engine = new ScoreEngine({ dailyTokenCap: 1_000_000 });
  const single = engine.computeDaily([session({ tokensNorm: 100, messageCount: 8 })])[0];
  assert.strictEqual(single.breakdown.diversityFactor, 0.6);
});

test("agrupa por fecha y ordena descendente", () => {
  const engine = new ScoreEngine({ dailyTokenCap: 1_000_000 });
  const days = engine.computeDaily([
    session({ date: "2026-06-24", tokensNorm: 100 }),
    session({ date: "2026-06-25", tokensNorm: 100 }),
  ]);
  assert.strictEqual(days.length, 2);
  assert.strictEqual(days[0].date, "2026-06-25", "más reciente primero");
});

test("día sin sesiones no aparece", () => {
  const engine = new ScoreEngine({ dailyTokenCap: 1_000_000 });
  assert.strictEqual(engine.computeDaily([]).length, 0);
});
