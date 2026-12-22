import assert from "node:assert/strict";
import test from "node:test";
import { evaluarVencimiento } from "./semaforoMedicamentos.ts";

const hoy = "2026-01-01";
const fechaEnDias = (dias) => new Date(Date.parse(`${hoy}T00:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);

test("clasifica los límites de vencimiento en el tramo de mayor urgencia", () => {
  for (const [fecha, color] of [["2028-01-02", "verde"], ["2028-01-01", "amarillo"], ["2026-07-02", "amarillo"], ["2026-07-01", "rojo"], [hoy, "rojo"]]) {
    assert.equal(evaluarVencimiento(fecha, hoy).color, color);
  }
  assert.equal(evaluarVencimiento("2027-02-28", "2026-08-31").color, "rojo");
  assert.equal(evaluarVencimiento("2027-03-01", "2026-08-31").color, "amarillo");
  assert.equal(evaluarVencimiento("2026-02-28", "2024-02-29").color, "amarillo");
});

test("marca como azul los lotes vencidos y conserva el indicador de vencido", () => {
  const estado = evaluarVencimiento(fechaEnDias(-1), hoy);
  assert.equal(estado.color, "azul");
  assert.equal(estado.vencido, true);
  assert.match(estado.texto, /vencido hace 1 día/);
});

test("muestra sin fecha cuando el vencimiento falta o no es válido", () => {
  assert.equal(evaluarVencimiento(null, hoy).color, "sin-fecha");
  assert.equal(evaluarVencimiento("2026-02-31", hoy).color, "sin-fecha");
});
