import { apiFetch } from '@ui/auth';
import { useEffect, useMemo, useState } from 'react';
import Icon from '@ui/components/Icon';
import '../InventarioView.css';
import { leerRespuesta } from '../../usuarios/accesos';


type Registro = Record<string, string | number>;
type Columna = { id: string; etiqueta: string };
type ItemAPI = { codigo: string; nombre_comercial: string; producto_base?: { tipo?: { nombre?: string }; categoria?: { nombre?: string } | null; subcategoria?: { nombre?: string } | null }; unidad?: { nombre?: string }; precio_1?: string | number; codigo_barras?: string | null; estado: string };
type PaginaItems = { data: ItemAPI[]; last_page: number };
type LoteAPI = { codigo: string; almacen: string; sucursal?: string; disponible: number; vence?: string };

const columnas: Columna[] = [
  { id: 'codigo', etiqueta: 'Código' }, { id: 'nombre', etiqueta: 'Nombre o identificación' },
  { id: 'tipo', etiqueta: 'Tipo' }, { id: 'categoria', etiqueta: 'Categoría' },
  { id: 'grupo', etiqueta: 'Subcategoría' }, { id: 'unidadMedida', etiqueta: 'Unidad' },
  { id: 'stock', etiqueta: 'Stock' }, { id: 'precioVenta', etiqueta: 'Precio venta' },
  { id: 'estado', etiqueta: 'Estado' }, { id: 'numeroSerie', etiqueta: 'Serie / barras' },
];
const columnasIniciales = columnas.map((columna) => columna.id);

const descargar = (contenido: BlobPart, tipo: string, nombre: string) => {
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  enlace.download = nombre;
  enlace.click();
  window.setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
};

const crearPdf = (titulo: string, fecha: string, incluirFecha: boolean, columnasPdf: Columna[], registros: Registro[]) => {
  const ancho = 595, alto = 842, margen = 42, anchoUtil = ancho - margen * 2;
  const paginas: string[][] = [];
  let comandos: string[] = [], y = alto;
  const color = (r: number, g: number, b: number) => `${r} ${g} ${b}`;
  const rect = (x: number, base: number, w: number, h: number, rgb: [number, number, number]) => { comandos.push(`${color(...rgb)} rg ${x} ${base} ${w} ${h} re f`); };
  const winAnsi = (valor: unknown) => {
    const mapa: Record<string, number> = { '€': 128, '‚': 130, 'ƒ': 131, '„': 132, '…': 133, '†': 134, '‡': 135, 'ˆ': 136, '‰': 137, 'Š': 138, '‹': 139, 'Œ': 140, 'Ž': 142, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '˜': 152, '™': 153, 'š': 154, '›': 155, 'œ': 156, 'ž': 158, 'Ÿ': 159 };
    return Array.from(String(valor ?? '—')).map((letra) => {
      if (letra === '\\') return '\\\\';
      if (letra === '(' || letra === ')') return `\\${letra}`;
      const codigo = letra.charCodeAt(0);
      if (codigo >= 32 && codigo <= 126) return letra;
      const extendido = mapa[letra] ?? (codigo >= 160 && codigo <= 255 ? codigo : undefined);
      return extendido === undefined ? '?' : `\\${extendido.toString(8).padStart(3, '0')}`;
    }).join('');
  };
  const texto = (valor: unknown, x: number, base: number, tamano: number, rgb: [number, number, number], negrita = false) => {
    comandos.push(`BT /${negrita ? 'F2' : 'F1'} ${tamano} Tf ${color(...rgb)} rg 1 0 0 1 ${x.toFixed(2)} ${base.toFixed(2)} Tm (${winAnsi(valor)}) Tj ET`);
  };
  const nuevaPagina = (indice: number) => {
    if (comandos.length) paginas.push(comandos);
    comandos = [];
    const compacto = indice > 0;
    const top = 716;
    rect(0, alto - 104, ancho, 104, [18, 58, 91]);
    rect(margen, alto - 45, 34, 3, [39, 190, 190]);
    texto('HOSPITAL MARÍA ESPERANZA  /  INVENTARIO', margen, alto - 32, 8, [176, 218, 235], true);
    texto(titulo || 'Reporte de inventario', margen, alto - (compacto ? 61 : 66), compacto ? 15 : 20, [255, 255, 255], true);
    if (incluirFecha) texto(`Generado el ${fecha}`, margen, alto - (compacto ? 81 : 88), 9, [209, 229, 239]);
    y = top - (compacto ? 20 : 32);
    if (indice === 0) {
      const activos = registros.filter((r) => /activo/i.test(String(r.estado))).length;
      const stockTotal = registros.reduce((suma, r) => suma + (Number(r.stock) || 0), 0);
      const gap = 10, tarjetaW = (anchoUtil - gap * 2) / 3, tarjetaY = y - 47;
      [["ARTÍCULOS", String(registros.length)], ["ACTIVOS", String(activos)], ["UNIDADES EN STOCK", stockTotal.toLocaleString('es-BO')]].forEach(([etiqueta, valor], i) => {
        const x = margen + i * (tarjetaW + gap);
        rect(x, tarjetaY, tarjetaW, 42, [239, 247, 251]);
        texto(etiqueta, x + 10, tarjetaY + 27, 7, [81, 113, 132], true);
        texto(valor, x + 10, tarjetaY + 10, 13, [18, 82, 119], true);
      });
      y = tarjetaY - 24;
      texto('DETALLE DE ARTÍCULOS', margen, y, 9, [24, 74, 103], true);
      y -= 18;
    }
  };
  nuevaPagina(0);
  const idNombre = columnasPdf.find((c) => c.id === 'nombre')?.id;
  const idCodigo = columnasPdf.find((c) => c.id === 'codigo')?.id;
  const detalles = columnasPdf.filter((c) => c.id !== idNombre && c.id !== idCodigo);
  const celdas = [...detalles];
  if (celdas.length % 2) celdas.push({ id: '', etiqueta: '' });
  const filasCelda = Math.ceil(celdas.length / 2);
  const altoTarjeta = Math.max(68, 37 + filasCelda * 19);
  registros.forEach((registro, indice) => {
    if (y - altoTarjeta < 48) { nuevaPagina(paginas.length + 1); }
    const base = y - altoTarjeta;
    rect(margen, base, anchoUtil, altoTarjeta, [255, 255, 255]);
    rect(margen, base, 3, altoTarjeta, [34, 151, 177]);
    const tituloRegistro = String(registro[idNombre || 'codigo'] ?? `Artículo ${indice + 1}`);
    const nombreCorto = tituloRegistro.length > 66 ? `${tituloRegistro.slice(0, 63)}…` : tituloRegistro;
    texto(nombreCorto, margen + 14, y - 19, 11, [25, 62, 84], true);
    const codigo = idCodigo ? String(registro[idCodigo] ?? '') : '';
    if (codigo) texto(codigo.length > 28 ? `${codigo.slice(0, 25)}…` : codigo, margen + anchoUtil - 145, y - 19, 8, [83, 117, 137]);
    rect(margen + 14, y - 27, anchoUtil - 28, .6, [222, 233, 239]);
    celdas.forEach((columna, j) => {
      if (!columna.id) return;
      const col = j < filasCelda ? 0 : 1, fila = j % filasCelda;
      const x = margen + 14 + col * ((anchoUtil - 35) / 2), baseY = y - 42 - fila * 19;
      const valor = String(registro[columna.id] ?? '—');
      texto(columna.etiqueta.toUpperCase(), x, baseY + 6, 6.5, [105, 130, 145], true);
      texto(valor.length > 37 ? `${valor.slice(0, 34)}…` : valor, x, baseY - 3, 8.5, [43, 69, 84]);
    });
    y = base - 9;
  });
  if (!registros.length) texto('No hay artículos para los filtros seleccionados.', margen, y - 10, 10, [90, 115, 130]);
  if (comandos.length) paginas.push(comandos);
  const objetos: string[] = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${paginas.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] /Count ${paginas.length} >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
  paginas.forEach((items, i) => {
    const page = 5 + i * 2, contentId = page + 1;
    items.push(`0.65 0.72 0.77 RG 0.6 w ${margen} 34 m ${ancho - margen} 34 l S`);
    items.push(`BT /F1 8 Tf 0.38 0.47 0.53 rg 1 0 0 1 ${margen} 20 Tm (Documento de inventario  |  ${i + 1} / ${paginas.length}) Tj ET`);
    const content = items.join('\n');
    objetos[page - 1] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ancho} ${alto}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`;
    objetos[contentId - 1] = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
  });
  let pdf = '%PDF-1.4\n'; const offsets = [0];
  objetos.forEach((objeto, i) => { offsets.push(pdf.length); pdf += `${i + 1} 0 obj\n${objeto}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n `).join('\n')}\ntrailer << /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(pdf);
};

export function ReportesInventarioView({ onVolver }: { onVolver?: () => void }) {
  const [registros, setRegistros] = useState<Registro[]>([]);
  const [cargando, setCargando] = useState(true);
  const [recarga, setRecarga] = useState(0);
  const [seleccionadas, setSeleccionadas] = useState(columnasIniciales);
  const [sucursal, setSucursal] = useState('');
  const [almacen, setAlmacen] = useState('');
  const [lotes, setLotes] = useState<LoteAPI[]>([]);
  const [error, setError] = useState('');
  const sucursalLote = (lote: { almacen: string; sucursal?: string }) => lote.sucursal || (lote.almacen.includes(' - ') ? lote.almacen.split(' - ')[0].trim() : 'Sin sucursal asignada');
  const sucursales = [...new Set(lotes.map(sucursalLote))].sort();
  const almacenes = [...new Set(lotes.filter(lote => !sucursal || sucursalLote(lote) === sucursal).map(lote => lote.almacen))].sort();
  const [tipo, setTipo] = useState('Todos');
  const [estado, setEstado] = useState('Todos');
  const [titulo, setTitulo] = useState('Reporte general de inventario');
  const [incluirFecha, setIncluirFecha] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    setCargando(true); setError('');
    Promise.all([
      apiFetch('/api/v1/inventario/items?por_pagina=100&page=1', { signal: controller.signal }).then(leerRespuesta<PaginaItems>),
      apiFetch('/api/v1/stock/lotes', { signal: controller.signal }).then(leerRespuesta<{ data: LoteAPI[] }>),
    ]).then(async ([primeraPagina, respuestaStock]) => {
      const items = [...primeraPagina.data];
      for (let page = 2; page <= primeraPagina.last_page; page += 1) {
        const siguiente = await apiFetch(`/api/v1/inventario/items?por_pagina=100&page=${page}`, { signal: controller.signal }).then(leerRespuesta<PaginaItems>);
        items.push(...siguiente.data);
      }
      if (controller.signal.aborted) return;
      const stock = respuestaStock.data;
      const cantidades = new Map<string, number>();
      stock.forEach((lote) => cantidades.set(lote.codigo, (cantidades.get(lote.codigo) || 0) + Number(lote.disponible || 0)));
      setLotes(stock);
      setRegistros(items.map((item) => ({
        codigo: item.codigo,
        nombre: item.nombre_comercial,
        tipo: item.producto_base?.tipo?.nombre || 'Sin tipo',
        categoria: item.producto_base?.categoria?.nombre || 'Sin categoría',
        grupo: item.producto_base?.subcategoria?.nombre || 'Sin subcategoría',
        unidadMedida: item.unidad?.nombre || '—',
        stock: cantidades.get(item.codigo) || 0,
        precioVenta: item.precio_1 ?? '—',
        estado: item.estado,
        numeroSerie: item.codigo_barras || '—',
      })));
    }).catch((causa) => { if (!controller.signal.aborted) setError(causa instanceof Error ? causa.message : 'No se pudieron cargar el inventario y sus almacenes.'); })
      .finally(() => { if (!controller.signal.aborted) setCargando(false); });
    return () => controller.abort();
  }, [recarga]);
  const visibles = useMemo(() => {
    const ubicados = lotes.filter(lote => (!sucursal || sucursalLote(lote) === sucursal) && (!almacen || lote.almacen === almacen));
    const codigos = new Set(ubicados.map(lote => lote.codigo));
    const stock = new Map<string, number>();
    ubicados.forEach(lote => { if (lote.disponible > 0) stock.set(lote.codigo, (stock.get(lote.codigo) || 0) + lote.disponible); });
    return registros.filter(registro => (!(sucursal || almacen) || codigos.has(String(registro.codigo))) && (tipo === 'Todos' || String(registro.tipo).toUpperCase() === tipo.toUpperCase()) && (estado === 'Todos' || String(registro.estado).toUpperCase() === estado.toUpperCase()))
      .map(registro => sucursal || almacen ? { ...registro, stock: stock.get(String(registro.codigo)) || 0 } : registro);
  }, [sucursal, almacen, lotes, estado, registros, tipo]);
  const columnasVisibles = columnas.filter((columna) => seleccionadas.includes(columna.id));
  const fecha = new Intl.DateTimeFormat('es-BO', { dateStyle: 'long' }).format(new Date());
  const escaparHtml = (valor: unknown) => String(valor).replace(/[&<>"']/g, (caracter) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[caracter]!);
  const tablaHtml = `<html><head><meta charset="utf-8"><style>body{font-family:Arial}h1{color:#1d396e}table{border-collapse:collapse;width:100%}th,td{border:1px solid #c9dce8;padding:7px;text-align:left}th{color:#fff;background:#0d4f81}</style></head><body><h1>${escaparHtml(titulo)}</h1>${incluirFecha ? `<p>${escaparHtml(fecha)}</p>` : ''}<table><thead><tr>${columnasVisibles.map((c) => `<th>${escaparHtml(c.etiqueta)}</th>`).join('')}</tr></thead><tbody>${visibles.map((r) => `<tr>${columnasVisibles.map((c) => `<td>${escaparHtml(r[c.id] ?? '—')}</td>`).join('')}</tr>`).join('')}</tbody></table></body></html>`;

  const alternar = (id: string) => setSeleccionadas((actual) => actual.includes(id) ? (actual.length > 1 ? actual.filter((item) => item !== id) : actual) : [...actual, id]);
  return <section className="reporte-inventario">
    {error && <p role="alert">{error} <button type="button" onClick={() => setRecarga((actual) => actual + 1)}>Reintentar</button></p>}
    <div className="reporte-inventario-layout">
      <aside className="reporte-configuracion">
        <section><h3>Contenido del reporte</h3><label>Título<input value={titulo} onChange={(event) => setTitulo(event.target.value)} /></label><div className="reporte-filtros"><label>Tipo<select value={tipo} onChange={(event) => setTipo(event.target.value)}><option>Todos</option><option>Producto</option><option>Insumo</option><option>Servicio</option></select></label><label>Estado<select value={estado} onChange={(event) => setEstado(event.target.value)}><option>Todos</option><option>ACTIVO</option><option>INACTIVO</option></select></label></div><label>Sucursal<select value={sucursal} onChange={event => { setSucursal(event.target.value); setAlmacen(''); }}><option value="">Todas</option>{sucursales.map(valor => <option key={valor} value={valor}>{valor}</option>)}</select></label><label>Almacenes<select value={almacen} onChange={event => setAlmacen(event.target.value)}><option value="">Todos</option>{almacenes.map(valor => <option key={valor} value={valor}>{valor}</option>)}</select></label></section>
        <section><div className="reporte-seccion-titulo"><h3>Columnas visibles</h3><button type="button" onClick={() => setSeleccionadas(columnasIniciales)}>Seleccionar todas</button></div><div className="reporte-columnas">{columnas.map((columna) => <label key={columna.id}><input type="checkbox" checked={seleccionadas.includes(columna.id)} onChange={() => alternar(columna.id)} /><span>{columna.etiqueta}</span></label>)}</div></section>
        <section><h3>Opciones</h3><label className="reporte-check"><input type="checkbox" checked={incluirFecha} onChange={(event) => setIncluirFecha(event.target.checked)} /> Incluir fecha de generación</label><small className="reporte-formato-ayuda">PDF optimizado para página A4 vertical.</small></section>
        <section className="reporte-descargas"><h3>Descargar reporte</h3><div className="reporte-exportaciones"><button className="exportar-pdf" aria-label="Descargar PDF" type="button" disabled={cargando || !!error} onClick={() => descargar(crearPdf(titulo, fecha, incluirFecha, columnasVisibles, visibles), 'application/pdf', 'inventario.pdf')}><b>PDF</b><span>Descargar PDF</span></button><button className="exportar-word" aria-label="Descargar Word" type="button" disabled={cargando || !!error} onClick={() => descargar(`\ufeff${tablaHtml}`, 'application/msword', 'inventario.doc')}><b>Word</b><span>Descargar Word</span></button><button className="exportar-excel" aria-label="Descargar Excel" type="button" disabled={cargando || !!error} onClick={() => descargar(`\ufeff${tablaHtml}`, 'application/vnd.ms-excel', 'inventario.xls')}><b>Excel</b><span>Descargar Excel</span></button></div></section>
      </aside>
      <main className="reporte-vista-previa"><header><div><span>VISTA PREVIA</span><h3>{titulo || 'Reporte sin título'}</h3><small>{[incluirFecha ? fecha : '', cargando ? 'Cargando inventario…' : error ? 'No se pudo actualizar' : `${visibles.length} registros incluidos`].filter(Boolean).join(' · ')}</small></div></header><div className="reporte-hoja vertical" aria-busy={cargando}><table><thead><tr>{columnasVisibles.map((columna) => <th key={columna.id}>{columna.etiqueta}</th>)}</tr></thead><tbody>{visibles.map((registro, indice) => <tr key={`${registro.codigo}-${indice}`}>{columnasVisibles.map((columna) => <td key={columna.id}>{String(registro[columna.id] ?? '—')}</td>)}</tr>)}</tbody></table>{!cargando && !error && !visibles.length && <p className="reporte-vacio">No hay registros con los filtros seleccionados.</p>}</div></main>
    </div>
  </section>;
}

