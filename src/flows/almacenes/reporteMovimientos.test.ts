import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cargarReportesCompletos, mesesDelPeriodo, seccionesReporte, type Reporte, type Movimiento } from './reporteMovimientos.ts';
import { generarReporteMovimientos } from './exportarMovimientos.ts';

const movimiento = (id: string): Movimiento => ({ id, fecha: '2026-11-10T10:30:00-04:00', tipo: 'salida', origen: 'Venta', cantidad: 0.125,
  almacen: 'Farmacia central', referencia: 'VENTA-001', lote: 'LT-01', codigo: 'MED-001', item: 'Paracetamol', unidad: 'Tableta' });
function reporte(mes: string, pagina = 1, total = 0): Reporte {
  const resumen = { entradas: 10, salidas: total * 0.125, vendidas: total * 0.125, ventas: total, consumos: 0, operaciones: total };
  return { mes, resumen, almacenes: [{ id: 1, nombre: 'Farmacia central', sucursal: null }],
    porAlmacen: [{ id: 1, nombre: 'Farmacia central', ...resumen }],
    porItem: total ? [{ itemId: 1, codigo: 'MED-001', nombre: 'Paracetamol', unidad: 'Tableta', almacenId: 1, almacen: 'Farmacia central', ...resumen }] : [],
    movimientos: Array.from({ length: Math.max(0, Math.min(50, total - (pagina - 1) * 50)) }, (_, i) => movimiento(`${mes}-${(pagina - 1) * 50 + i}`)),
    paginacion: { pagina, ultima: Math.max(1, Math.ceil(total / 50)), total } };
}

test('incluye ambos extremos y cruza el cambio de año sin omitir meses', () => {
  assert.deepEqual(mesesDelPeriodo('2025-11', '2026-02'), ['2025-11', '2025-12', '2026-01', '2026-02']);
  assert.deepEqual(mesesDelPeriodo('2026-12', '2026-12'), ['2026-12']);
  for (const [desde, hasta] of [['2026-12', '2026-11'], ['2026-00', '2026-12'], ['2026-01', '2026-13'], ['', '2026-12']]) assert.throws(() => mesesDelPeriodo(desde, hasta));
});

test('reúne todas las páginas de varios meses antes de exportar', async () => {
  const consultas: string[] = [];
  const reportes = await cargarReportesCompletos(['2026-11', '2026-12'], async (mes, pagina) => {
    consultas.push(`${mes}:${pagina}`);
    return reporte(mes, pagina, mes === '2026-11' ? 52 : 2);
  }, new AbortController().signal, () => {});
  assert.deepEqual(consultas, ['2026-11:1', '2026-11:2', '2026-12:1']);
  assert.deepEqual(reportes.map(r => r.movimientos.length), [52, 2]);
  assert.equal(seccionesReporte(reportes, true)[3].filas.length, 54);
});

test('rechaza registros duplicados y páginas faltantes para evitar archivos parciales', async () => {
  for (const duplicar of [true, false]) {
    await assert.rejects(cargarReportesCompletos(['2026-11'], async (mes, pagina) => {
      const r = reporte(mes, pagina, 52);
      if (pagina === 2) r.movimientos = duplicar ? [movimiento(`${mes}-0`), movimiento(`${mes}-1`)] : [];
      return r;
    }, new AbortController().signal, () => {}), /todos los movimientos/);
  }
});

test('detecta cambios de total entre páginas y permite cancelar la consulta', async () => {
  await assert.rejects(cargarReportesCompletos(['2026-11'], async (mes, pagina) => reporte(mes, pagina, pagina === 1 ? 52 : 53), new AbortController().signal, () => {}), /cambiaron/);
  const controller = new AbortController();
  let llamadas = 0;
  await assert.rejects(cargarReportesCompletos(['2026-11'], async (mes, pagina) => {
    llamadas++; controller.abort(); return reporte(mes, pagina, 52);
  }, controller.signal, () => {}), { name: 'AbortError' });
  assert.equal(llamadas, 1);
});

test('Excel contiene los meses vacíos, números editables y todos los movimientos', async () => {
  const { default: ExcelJS } = await import('exceljs');
  const primero = reporte('2026-11', 1, 52);
  primero.movimientos.push(...reporte('2026-11', 2, 52).movimientos);
  primero.porItem[0].codigo = '=1+1';
  const blob = await generarReporteMovimientos('Excel', { reportes: [primero, reporte('2026-12')], almacen: 'Farmacia central', incluirMovimientos: true, generadoEn: new Date('2026-12-23T16:00:00Z') });
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(await blob.arrayBuffer());
  assert.deepEqual(libro.worksheets.map(h => h.name), ['Resumen mensual', 'Por almacén', 'Por ítem', 'Movimientos']);
  assert.equal(libro.getWorksheet('Resumen mensual')!.getCell('B7').value, 6.5);
  assert.equal(libro.getWorksheet('Resumen mensual')!.getCell('B8').value, 0);
  assert.equal(libro.getWorksheet('Por ítem')!.getCell('B7').value, '=1+1');
  assert.equal(libro.getWorksheet('Por ítem')!.getCell('B7').type, ExcelJS.ValueType.String);
  assert.equal(libro.getWorksheet('Movimientos')!.rowCount, 58);
  assert.equal(libro.getWorksheet('Movimientos')!.getCell('G58').value, 0.125);
});

test('PDF genera un documento válido para varios meses y respeta la opción sin detalle', async () => {
  const reportes = [reporte('2026-11', 1, 2), reporte('2026-12')];
  const blob = await generarReporteMovimientos('PDF', { reportes, almacen: 'Todos mis almacenes', incluirMovimientos: false });
  const contenido = Buffer.from(await blob.arrayBuffer()).toString('latin1');
  assert.equal(contenido.slice(0, 5), '%PDF-');
  assert.equal((contenido.match(/\/Type \/Page\b/g) ?? []).length, 3);
  assert.equal(seccionesReporte(reportes, false).length, 3);
});
