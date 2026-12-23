export type Formato = 'PDF' | 'Word' | 'Excel';
type Informe = {
  titulo: string;
  fecha: string;
  filtros: string;
  columnas: { id: string; etiqueta: string }[];
  registros: Record<string, string | number>[];
};
const hospital = 'Hospital María Esperanza';
const azul = '163960';
const celeste = 'EEF7FE';
const vacio = 'No hay registros con los filtros seleccionados.';
const anchos: Record<string, number> = {
  codigo: 16, nombre: 35, tipo: 17, categoria: 23, grupo: 23,
  unidadMedida: 15, stock: 12, precioVenta: 15, estado: 14, numeroSerie: 21,
};

function preparar(informe: Informe) {
  const { columnas, registros, fecha, filtros } = informe;
  const titulo = informe.titulo.trim() || 'Reporte general de inventario';
  const resumen = ['Inventario', fecha, registros.length === 1 ? '1 registro' : registros.length + ' registros'].filter(Boolean).join(' · ');
  const encabezados = columnas.map(c => c.etiqueta);
  const filas = registros.map(registro => columnas.map(({ id }) => {
    const valor = registro[id] ?? '—';
    if (id === 'stock' || id === 'precioVenta') {
      const numero = Number(valor);
      if (String(valor).trim() && Number.isFinite(numero)) return numero;
    }
    return String(valor);
  }));
  const texto = (valor: string | number, i: number) => typeof valor === 'number'
    ? valor.toLocaleString('es-BO', columnas[i].id === 'precioVenta'
      ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 3 })
    : valor;
  return { titulo, resumen, filtros, encabezados, filas, texto, columnas };
}
type Datos = ReturnType<typeof preparar>;

async function pdf(d: Datos, logo: Uint8Array<ArrayBuffer>) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ orientation: 'landscape', format: 'a4', compress: true });
  const ancho = doc.internal.pageSize.getWidth();
  const alto = doc.internal.pageSize.getHeight();
  doc.setProperties({ title: d.titulo, author: hospital });
  doc.setFont('helvetica', 'bold').setFontSize(15);
  const lineas: string[] = doc.splitTextToSize(d.titulo, ancho - 80);
  doc.setFont('helvetica', 'normal').setFontSize(9);
  const filtros: string[] = doc.splitTextToSize(d.filtros, ancho - 28);
  const separador = 31 + (lineas.length - 1) * 6;
  const inicio = separador + 8 + filtros.length * 4;
  autoTable(doc, {
    theme: 'grid', startY: inicio, margin: { top: inicio, bottom: 17, left: 14, right: 14 },
    head: [d.encabezados],
    body: d.filas.length ? d.filas.map(fila => fila.map(d.texto)) :
      [[{ content: vacio, colSpan: d.columnas.length, styles: { halign: 'center' } }]],
    styles: { fontSize: 8, cellPadding: 2.4, overflow: 'linebreak', textColor: '#' + azul, lineColor: '#D8E7F2' },
    headStyles: { fillColor: '#' + azul, textColor: 255 },
    alternateRowStyles: { fillColor: '#' + celeste },
    rowPageBreak: 'avoid',
    didDrawPage: () => {
      doc.setFillColor('#' + azul).rect(0, 0, ancho, 2.5, 'F');
      doc.addImage(logo, 'PNG', 14, 8, 45, 15, 'hospital', 'FAST');
      doc.setTextColor('#' + azul).setFont('helvetica', 'bold').setFontSize(15).text(lineas, 66, 14);
      doc.setFont('helvetica', 'normal').setFontSize(9).text(d.resumen, 66, separador - 8);
      doc.setDrawColor(190, 214, 231).line(14, separador, ancho - 14, separador);
      doc.text(filtros, 14, separador + 6);
    },
  });
  const paginas = doc.getNumberOfPages();
  for (let p = 1; p <= paginas; p++) {
    doc.setPage(p);
    doc.setDrawColor(190, 214, 231).line(14, alto - 13, ancho - 14, alto - 13);
    doc.setTextColor(22, 57, 96).setFontSize(8).text(hospital, 14, alto - 8);
    doc.text('Página ' + p + ' de ' + paginas, ancho - 14, alto - 8, { align: 'right' });
  }
  return doc.output('blob');
}
async function excel(d: Datos, logo: Uint8Array<ArrayBuffer>) {
  const { default: ExcelJS } = await import('exceljs');
  const libro = new ExcelJS.Workbook();
  libro.creator = hospital;
  const hoja = libro.addWorksheet('Inventario', {
    pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:5' },
    views: [{ state: 'frozen', ySplit: 5, showGridLines: false }],
  });
  const n = d.columnas.length;
  d.columnas.forEach((c, i) => { hoja.getColumn(i + 1).width = Math.max(anchos[c.id], 92 / n); });
  const imagen = libro.addImage({ buffer: logo.buffer, extension: 'png' });
  hoja.getRow(1).height = 46;
  hoja.addImage(imagen, { tl: { col: 0, row: 0 }, ext: { width: 174, height: 58 } });
  [d.titulo, d.resumen, d.filtros].forEach((texto, i) => {
    const fila = hoja.getRow(i + 2);
    if (n > 1) hoja.mergeCells(i + 2, 1, i + 2, n);
    fila.height = i === 0 ? 42 : 30;
    const celda = fila.getCell(1);
    celda.value = texto;
    celda.font = { name: 'Calibri', bold: i === 0, size: i === 0 ? 15 : 10, color: { argb: 'FF' + azul } };
    celda.alignment = { wrapText: true, vertical: 'middle' };
  });
  const agregar = (valores: (string | number)[], cabecera = false) => {
    const fila = hoja.addRow(valores);
    if (cabecera) fila.height = 27;
    fila.eachCell((celda, i) => {
      celda.font = { name: 'Calibri', bold: cabecera, size: 11, color: { argb: cabecera ? 'FFFFFFFF' : 'FF' + azul } };
      celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + (cabecera ? azul : fila.number % 2 ? 'FFFFFF' : celeste) } };
      celda.alignment = { vertical: 'middle', wrapText: true };
      if (typeof celda.value === 'number' && d.columnas[i - 1].id === 'precioVenta') celda.numFmt = '#,##0.00';
    });
  };
  agregar(d.encabezados, true);
  d.filas.forEach(fila => agregar(fila));
  if (!d.filas.length) {
    agregar([vacio]);
    if (n > 1) hoja.mergeCells(6, 1, 6, n);
  } else hoja.autoFilter = { from: { row: 5, column: 1 }, to: { row: 5, column: n } };
  return new Blob([await libro.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

async function word(d: Datos, logo: Uint8Array<ArrayBuffer>) {
  const { Document, Packer, ImageRun, Paragraph, TextRun, Table, TableRow, TableCell,
    WidthType, PageOrientation, Footer, PageNumber, TableLayoutType } = await import('docx');
  const pesos = d.columnas.map(c => anchos[c.id]);
  const suma = pesos.reduce((a, b) => a + b, 0);
  const widths = pesos.map(p => Math.floor(15200 * p / suma));
  const parrafo = (text: string, size = 19, bold = false) => new Paragraph({
    spacing: { after: 100 }, children: [new TextRun({ text, size, bold, color: azul })],
  });
  const fila = (valores: string[], indice: number) => new TableRow({
    tableHeader: indice === 0,
    children: valores.map((text, i) => new TableCell({
      width: { type: WidthType.DXA, size: widths[i] },
      shading: { fill: indice === 0 ? azul : indice % 2 ? celeste : 'FFFFFF' },
      children: [new Paragraph({ children: [new TextRun({
        text, font: 'Arial', size: 16, bold: indice === 0, color: indice === 0 ? 'FFFFFF' : azul,
      })] })],
    })),
  });
  const documento = new Document({
    creator: hospital, title: d.titulo,
    sections: [{
      properties: { page: {
        size: { orientation: PageOrientation.LANDSCAPE, width: 11906, height: 16838 },
        margin: { top: 680, bottom: 850, left: 790, right: 790, footer: 400 },
      } },
      footers: { default: new Footer({ children: [new Paragraph({
        children: [new TextRun({ children: [hospital + '   ·   Página ', PageNumber.CURRENT, ' de ', PageNumber.TOTAL_PAGES], size: 16, color: azul })],
      })] }) },
      children: [
        new Paragraph({ children: [new ImageRun({ type: 'png', data: logo, transformation: { width: 168, height: 56 } })] }),
        parrafo(d.titulo, 30, true), parrafo(d.resumen), parrafo(d.filtros),
        new Table({
          layout: TableLayoutType.FIXED, columnWidths: widths,
          width: { size: 15200, type: WidthType.DXA },
          margins: { top: 85, bottom: 85, left: 65, right: 65 },
          rows: [fila(d.encabezados, 0), ...d.filas.map((r, i) => fila(r.map(d.texto), i + 1))],
        }),
        ...(!d.filas.length ? [parrafo(vacio)] : []),
      ],
    }],
  });
  return Packer.toBlob(documento);
}

export async function generarInventario(formato: Formato, informe: Informe) {
  const respuesta = await fetch('/logo-hospital-reportes.png');
  if (!respuesta.ok) throw new Error('No se pudo cargar el logo institucional.');
  const logo = new Uint8Array(await respuesta.arrayBuffer());
  const datos = preparar(informe);
  return { PDF: pdf, Excel: excel, Word: word }[formato](datos, logo);
}
