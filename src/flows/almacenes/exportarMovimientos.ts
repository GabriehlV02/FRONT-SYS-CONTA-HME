import { nombreMes, seccionesReporte, type Reporte } from './reporteMovimientos.ts';

export type FormatoMovimientos = 'PDF' | 'Excel';
type Opciones = { reportes: Reporte[]; almacen: string; incluirMovimientos: boolean; generadoEn?: Date };
const hospital = 'Hospital María Esperanza';
const azul = '244F79';

export async function generarReporteMovimientos(formato: FormatoMovimientos, opciones: Opciones): Promise<Blob> {
  const { reportes, almacen, incluirMovimientos } = opciones;
  if (!reportes.length) throw new Error('Selecciona al menos un mes para exportar.');
  const periodo = reportes.length === 1 ? nombreMes(reportes[0].mes) : `${nombreMes(reportes[0].mes)} a ${nombreMes(reportes.at(-1)!.mes)}`;
  const generado = (opciones.generadoEn ?? new Date()).toLocaleString('es-BO', { timeZone: 'America/La_Paz', dateStyle: 'short', timeStyle: 'short' });
  const secciones = seccionesReporte(reportes, incluirMovimientos);

  if (formato === 'Excel') {
    const { default: ExcelJS } = await import('exceljs');
    const libro = new ExcelJS.Workbook();
    libro.creator = hospital;
    libro.created = opciones.generadoEn ?? new Date();
    for (const seccion of secciones) {
      const hoja = libro.addWorksheet(seccion.nombre, {
        views: [{ state: 'frozen', ySplit: 6, showGridLines: false }],
        pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:6' },
      });
      seccion.columnas.forEach((columna, i) => { hoja.getColumn(i + 1).width = columna === 'Ítem' || columna.includes('Almacén') ? 32 : columna === 'Fecha y hora (Bolivia)' ? 24 : 20; });
      [hospital, 'Reporte de movimientos de almacenes', `Período: ${periodo}`, `Almacén: ${almacen}`, `Generado: ${generado} (Bolivia)`].forEach((texto, i) => {
        hoja.mergeCells(i + 1, 1, i + 1, seccion.columnas.length);
        const celda = hoja.getCell(i + 1, 1);
        celda.value = texto;
        celda.font = { name: 'Calibri', size: i === 1 ? 16 : 11, bold: i < 2, color: { argb: `FF${azul}` } };
        celda.alignment = { wrapText: true, vertical: 'middle' };
        hoja.getRow(i + 1).height = i < 2 ? 28 : 25;
      });
      const cabecera = hoja.addRow(seccion.columnas);
      cabecera.height = 32;
      cabecera.eachCell(celda => {
        celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${azul}` } };
        celda.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
        celda.alignment = { vertical: 'middle', wrapText: true };
      });
      for (const [indice, valores] of seccion.filas.entries()) {
        const fila = hoja.addRow(valores);
        fila.eachCell(celda => {
          celda.font = { name: 'Calibri', size: 11, color: { argb: 'FF203D59' } };
          celda.alignment = { vertical: 'top', wrapText: true };
          if (typeof celda.value === 'number') celda.numFmt = '#,##0.###';
          if (indice % 2 === 0) celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F7FB' } };
        });
      }
      hoja.autoFilter = { from: { row: 6, column: 1 }, to: { row: Math.max(6, hoja.rowCount), column: seccion.columnas.length } };
      if (!seccion.filas.length) {
        hoja.mergeCells(7, 1, 7, seccion.columnas.length);
        hoja.getCell('A7').value = 'Sin registros para el período y el almacén seleccionados.';
      }
    }
    const buffer = await libro.xlsx.writeBuffer();
    return new Blob([new Uint8Array(buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ orientation: 'landscape', format: 'a4', compress: true });
  doc.setProperties({ title: 'Reporte de movimientos de almacenes', author: hospital });
  const ancho = doc.internal.pageSize.getWidth();
  const alto = doc.internal.pageSize.getHeight();
  for (const [indice, seccion] of secciones.entries()) {
    if (indice > 0) doc.addPage();
    autoTable(doc, {
      head: [seccion.columnas],
      body: seccion.filas.length ? seccion.filas.map(fila => fila.map(valor => typeof valor === 'number' ? valor.toLocaleString('es-BO', { maximumFractionDigits: 3 }) : valor)) :
        [[{ content: 'Sin registros para el período y el almacén seleccionados.', colSpan: seccion.columnas.length, styles: { halign: 'center' } }]],
      startY: 54, margin: { top: 54, left: 12, right: 12, bottom: 16 }, theme: 'grid',
      styles: { font: 'helvetica', fontSize: seccion.columnas.length > 9 ? 6.5 : 8, cellPadding: 2.5, overflow: 'linebreak', textColor: '#203D59', lineColor: '#E0E8F0' },
      headStyles: { fillColor: `#${azul}`, textColor: 255, fontStyle: 'bold' }, alternateRowStyles: { fillColor: '#F3F7FB' }, rowPageBreak: 'avoid',
      didDrawPage: () => {
        doc.setFillColor(`#${azul}`).rect(0, 0, ancho, 2, 'F');
        doc.setTextColor(`#${azul}`).setFont('helvetica', 'bold').setFontSize(11).text(hospital, 12, 12);
        doc.setFontSize(16).text('Reporte de movimientos de almacenes', 12, 21);
        doc.setFont('helvetica', 'normal').setFontSize(8).text(`Período: ${periodo}`, 12, 28);
        const lineas: string[] = doc.splitTextToSize(`Almacén: ${almacen}`, ancho - 24);
        doc.text(lineas.slice(0, 2), 12, 33);
        doc.setFontSize(7).text(`Generado: ${generado} (Bolivia)`, ancho - 12, 12, { align: 'right' });
        doc.setFont('helvetica', 'bold').setFontSize(10).text(seccion.nombre, 12, 47);
      },
    });
  }
  const paginas = doc.getNumberOfPages();
  for (let pagina = 1; pagina <= paginas; pagina++) {
    doc.setPage(pagina).setFont('helvetica', 'normal').setFontSize(8).setTextColor('#6B7E91');
    doc.text(hospital, 12, alto - 7);
    doc.text(`Página ${pagina} de ${paginas}`, ancho - 12, alto - 7, { align: 'right' });
  }
  return doc.output('blob');
}
