import assert from "node:assert";
import { test } from "node:test";
import { currentWeekId, isoWeekId, weekRange } from "./week";

test("isoWeekId tiene formato YYYY-Www", () => {
  assert.match(isoWeekId(new Date("2026-06-25T12:00:00Z")), /^\d{4}-W\d{2}$/);
});

test("weekRange devuelve lunes a domingo (7 días, 6 de diferencia)", () => {
  const { startDate, endDate, weekId } = weekRange("2026-W26");
  assert.strictEqual(weekId, "2026-W26");
  const start = new Date(startDate + "T00:00:00Z");
  const end = new Date(endDate + "T00:00:00Z");
  // lunes = getUTCDay 1, domingo = 0
  assert.strictEqual(start.getUTCDay(), 1, "startDate debe ser lunes");
  assert.strictEqual(end.getUTCDay(), 0, "endDate debe ser domingo");
  const days = (end.getTime() - start.getTime()) / 86400000;
  assert.strictEqual(days, 6);
});

test("una fecha cae dentro del rango de su propia semana", () => {
  for (const iso of ["2026-01-01", "2026-06-25", "2026-12-31", "2024-02-29"]) {
    const d = new Date(iso + "T12:00:00Z");
    const { startDate, endDate } = weekRange(isoWeekId(d));
    assert.ok(startDate <= iso && iso <= endDate, `${iso} fuera de ${startDate}..${endDate}`);
  }
});

test("weekRange rechaza weekId inválido", () => {
  assert.throws(() => weekRange("2026-26"));
  assert.throws(() => weekRange("basura"));
});

test("currentWeekId usa la fecha dada", () => {
  assert.strictEqual(currentWeekId(new Date("2026-06-25T00:00:00Z")), isoWeekId(new Date("2026-06-25T00:00:00Z")));
});
