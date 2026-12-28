import test from 'node:test';
import assert from 'node:assert/strict';
import { calcularVariacionPrecios } from '../src/flows/movimientos/datos/variacionPrecios.ts';

const linea = (costo, cantidad = 1, itemId = 1) => ({ itemId, codigo: `I-${itemId}`, producto: 'Insumo', unidad: 'Unidad', cantidad, costoUnitario: costo });
const ingreso = (id, fecha, lineas) => ({ id: `ING-2026-${id}`, fecha, proveedor: 'Proveedor', almacen: 'Almacén', lineas });

test('compara las dos últimas compras por fecha e ingreso, sin alterar la entrada', () => {
  const entradas = [ingreso(1, '2026-12-01', [linea(8)]), ingreso(3, '2026-12-28', [linea(15)]), ingreso(2, '2026-12-28', [linea(10)])];
  const [fila] = calcularVariacionPrecios(entradas);
  assert.equal(fila.costoActual, 15);
  assert.equal(fila.costoAnterior, 10);
  assert.equal(fila.diferencia, 5);
  assert.equal(fila.porcentaje, 50);
  assert.equal(entradas[0].id, 'ING-2026-1');
});
test('pondera varios lotes de un ingreso y los compara con otro ingreso', () => {
  const [fila] = calcularVariacionPrecios([ingreso(2, '2026-12-28', [linea(10, 1), linea(20, 3)]), ingreso(1, '2026-01-01', [linea(20)])]);
  assert.equal(fila.costoActual, 17.5);
  assert.equal(fila.costoAnterior, 20);
  assert.equal(fila.diferencia, -2.5);
  assert.equal(fila.porcentaje, -12.5);
});
test('distingue primera compra, costo cero y compras sin variación', () => {
  const filas = calcularVariacionPrecios([ingreso(2, '2026-12-28', [linea(10), linea(4, 1, 2), linea(5, 1, 3)]), ingreso(1, '2026-11-01', [linea(0), linea(5, 1, 3)])]);
  assert.equal(filas[0].diferencia, 10);
  assert.equal(filas[0].porcentaje, null);
  assert.equal(filas[1].costoAnterior, null);
  assert.equal(filas[1].diferencia, null);
  assert.equal(filas[2].diferencia, 0);
  assert.equal(filas[2].porcentaje, 0);
  assert.deepEqual(calcularVariacionPrecios([]), []);
});
