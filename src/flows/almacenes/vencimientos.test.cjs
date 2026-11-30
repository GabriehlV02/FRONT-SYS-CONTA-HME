const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { stripTypeScriptTypes } = require('node:module');
const fuente = stripTypeScriptTypes(readFileSync(join(__dirname, 'vencimientos.ts'), 'utf8')).replace(/^export /gm, '');
const { revisarVencimientos, estadoVencimiento } = new Function(`${fuente}\nreturn { revisarVencimientos, estadoVencimiento };`)();
const hoy = '2026-11-26';
const lote = (id, vence, cambios = {}) => ({ id, codigo: id, nombre: 'Producto de prueba', vence, disponible: 2, almacenId: 1, almacen: 'Farmacia', ...cambios });

test('incluye vencidos, hoy y limite de 30 dias, ordenados por urgencia', () => {
  const filas = [lote('fuera', '2026-12-27'), lote('limite', '2026-12-26'), lote('hoy', hoy), lote('vencido', '2026-11-25')];
  assert.deepEqual(revisarVencimientos(filas, hoy, 30).map(f => [f.id, f.dias]), [['vencido', -1], ['hoy', 0], ['limite', 30]]);
});

test('permite ampliar el plazo a 60 y 90 dias sin incluir el dia siguiente', () => {
  const filas = [lote('60', '2027-01-25'), lote('61', '2027-01-26'), lote('90', '2027-02-24'), lote('91', '2027-02-25')];
  assert.deepEqual(revisarVencimientos(filas, hoy, 60).map(f => f.id), ['60']);
  assert.deepEqual(revisarVencimientos(filas, hoy, 90).map(f => f.id), ['60', '61', '90']);
});

test('excluye lotes sin stock, con fecha ausente o invalida y conserva cantidades fraccionarias', () => {
  const filas = [lote('cero', hoy, { disponible: 0 }), lote('negativo', hoy, { disponible: -1 }), lote('sin-fecha', ''), lote('invalido', '2026-02-30'), lote('cantidad-invalida', hoy, { disponible: 'abc' }), lote('fraccion', hoy, { disponible: '0.125' })];
  assert.deepEqual(revisarVencimientos(filas, hoy, 30).map(f => [f.id, f.disponible]), [['fraccion', 0.125]]);
});

test('distingue almacenes homonimos por id y busca sin tildes ni importar el orden de palabras', () => {
  const filas = [lote('uno', hoy, { almacenId: 1, nombre: 'Solución de prueba', marca: 'Marca A' }), lote('dos', hoy, { almacenId: 2, nombre: 'Solución de prueba', marca: 'Marca B' })];
  assert.deepEqual(revisarVencimientos(filas, hoy, 30, '2', 'prueba solucion').map(f => f.id), ['dos']);
  assert.equal(revisarVencimientos(filas, hoy, 30, 'todos').length, 2);
});

test('distingue vence hoy de vencido y usa etiquetas de dias correctas', () => {
  assert.equal(estadoVencimiento(0), 'Vence hoy');
  assert.equal(estadoVencimiento(-1), 'Vencido hace 1 día');
  assert.equal(estadoVencimiento(1), 'Vence en 1 día');
  assert.equal(estadoVencimiento(5), 'Vence en 5 días');
});
