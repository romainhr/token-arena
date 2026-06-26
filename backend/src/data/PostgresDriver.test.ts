import assert from "node:assert";
import { test } from "node:test";
import { toPgPlaceholders } from "./PostgresDriver";

test("traduce ? a $1, $2, … en orden", () => {
  assert.strictEqual(
    toPgPlaceholders("INSERT INTO t (a, b, c) VALUES (?, ?, ?)"),
    "INSERT INTO t (a, b, c) VALUES ($1, $2, $3)"
  );
});

test("respeta SQL sin placeholders", () => {
  assert.strictEqual(toPgPlaceholders("SELECT 1"), "SELECT 1");
});

test("numera correctamente en UPDATE con WHERE", () => {
  assert.strictEqual(
    toPgPlaceholders("UPDATE users SET display_name = ? WHERE id = ?"),
    "UPDATE users SET display_name = $1 WHERE id = $2"
  );
});
