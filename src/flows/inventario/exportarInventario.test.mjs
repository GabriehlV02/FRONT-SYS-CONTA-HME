import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ExcelJS from 'exceljs';
import { generarInventario } from './exportarInventario.ts';

const informe = {
  titulo: 'Inventario de prueba', fecha: '', filtros: 'Todos',
  columnas: [
    { id: 'numeroSerie', etiqueta: 'Código de barras' },
    { id: 'nombre', etiqueta: 'Ítem' },
    { id: 'stock', etiqueta: 'Stock' },
    { id: 'precioVenta', etiqueta: 'Precio' },
  ],
  registros: [{ numeroSerie: '000123', nombre: '=1+2', stock: 1.125, precioVenta: '19.50' }],
};

function simularLogo(t) {
  t.mock.method(globalThis, 'fetch', async ruta => {
    assert.equal(ruta, '/logo-hospital-reportes.png');
    return new Response(await readFile(new URL('../../../public/logo-hospital-reportes.png', import.meta.url)));
  });
}

test('Excel conserva columnas, códigos y textos sin interpretarlos como fórmulas', async t => {
  simularLogo(t);
  const archivo = await generarInventario('Excel', informe);
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(await archivo.arrayBuffer());
  const hoja = libro.worksheets[0];
  assert.deepEqual(hoja.getRow(5).values.slice(1), informe.columnas.map(c => c.etiqueta));
  assert.deepEqual(hoja.getRow(6).values.slice(1), ['000123', '=1+2', 1.125, 19.5]);
  assert.equal(hoja.getImages().length, 1);
});

test('Word genera un documento Office con el logo aunque el listado esté vacío', async t => {
  simularLogo(t);
  const archivo = await generarInventario('Word', { ...informe, registros: [] });
  const bytes = Buffer.from(await archivo.arrayBuffer());
  assert.equal(bytes.subarray(0, 2).toString(), 'PK');
  assert.ok(bytes.includes('word/document.xml'));
  assert.ok(bytes.includes('word/media/'));
});

test('PDF paginado de inventario con varias hojas', async t => {
  simularLogo(t);
  const archivo = await generarInventario('PDF', { ...informe, registros: Array(110).fill(informe.registros[0]) });
  const pdf = Buffer.from(await archivo.arrayBuffer()).toString('latin1');
  assert.ok(pdf.startsWith('%PDF-'));
  assert.ok(pdf.trimEnd().endsWith('%%EOF'));
  assert.ok(pdf.split('/Type /Page\n').length > 2);
});
