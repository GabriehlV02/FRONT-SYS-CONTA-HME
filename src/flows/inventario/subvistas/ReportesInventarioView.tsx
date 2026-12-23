import type { Formato } from '../exportarInventario';
import { apiFetch } from '@ui/auth';
import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '@ui/components/Icon';
import '../InventarioView.css';
import './ReportesInventarioView.css';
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

export function ReportesInventarioView({ onVolver, soloModal = false, onCerrar }: { onVolver?: () => void; soloModal?: boolean; onCerrar?: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!soloModal) return;
    const modal = dialogo.current;
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    modal?.showModal();
    return () => {
      modal?.close();
      document.body.style.overflow = overflowAnterior;
    };
  }, [soloModal]);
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
    ubicados.forEach(lote => { if (lote.disponible > 0) stock.set(lote.codigo, (stock.get(lote.codigo) || 0) + Number(lote.disponible)); });
    return registros.filter(registro => (!(sucursal || almacen) || codigos.has(String(registro.codigo))) && (tipo === 'Todos' || String(registro.tipo).toUpperCase() === tipo.toUpperCase()) && (estado === 'Todos' || String(registro.estado).toUpperCase() === estado.toUpperCase()))
      .map(registro => sucursal || almacen ? { ...registro, stock: stock.get(String(registro.codigo)) || 0 } : registro);
  }, [sucursal, almacen, lotes, estado, registros, tipo]);
  const columnasVisibles = columnas.filter((columna) => seleccionadas.includes(columna.id));
  const [generando, setGenerando] = useState<Formato | null>(null);
  const [fallo, setFallo] = useState('');
  const [archivo, setArchivo] = useState<{ url: string; nombre: string } | null>(null);
  useEffect(() => () => { if (archivo) URL.revokeObjectURL(archivo.url); }, [archivo]);
  async function descargar(formato: Formato) {
    setFallo('');
    setArchivo(null);
    setGenerando(formato);
    try {
      const { generarInventario } = await import('../exportarInventario');
      const blob = await generarInventario(formato, {
        titulo, fecha: incluirFecha ? new Intl.DateTimeFormat('es-BO', { dateStyle: 'long', timeZone: 'America/La_Paz' }).format(new Date()) : '',
        filtros: ['Sucursal: ' + (sucursal || 'Todas'), 'Almacén: ' + (almacen || 'Todos'), 'Tipo: ' + tipo, 'Estado: ' + estado].join('   ·   '),
        columnas: columnasVisibles, registros: visibles,
      });
      const nombre = 'inventario.' + { PDF: 'pdf', Word: 'docx', Excel: 'xlsx' }[formato];
      const url = URL.createObjectURL(blob);
      setArchivo({ nombre, url });
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = nombre;
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
    } catch (causa) {
      setFallo('No se pudo generar el reporte ' + formato + '. ' + (causa instanceof Error ? causa.message : 'Vuelve a intentarlo.'));
    } finally {
      setGenerando(null);
    }
  }

  const alternar = (id: string) => setSeleccionadas((actual) => actual.includes(id) ? (actual.length > 1 ? actual.filter((item) => item !== id) : actual) : [...actual, id]);
  return <section className="reporte-inventario">
    {!soloModal && error && <p role="alert">{error} <button type="button" onClick={() => setRecarga((actual) => actual + 1)}>Reintentar</button></p>}
    <div className="informe-ancho">
      {!soloModal && <div className="informe-barra">
        <span role="status">{cargando ? 'Cargando inventario…' : error ? '' : visibles.length === 1 ? '1 registro' : visibles.length + ' registros'}</span>
        <button type="button" aria-haspopup="dialog" onClick={() => dialogo.current?.showModal()}>
          <Icon name="fileText" size={17}/> Reportes
        </button>
      </div>}
      <dialog ref={dialogo} className="informe-modal" aria-labelledby="informe-titulo" onClose={soloModal ? onCerrar : undefined}>
        <header>
          <div><h2 id="informe-titulo">Reportes de inventario</h2><p>Personaliza el contenido y descarga tu reporte.</p></div>
          <button type="button" aria-label="Cerrar reportes" onClick={() => dialogo.current?.close()}><Icon name="close" size={18}/></button>
        </header>
        <div className="informe-resumen"><span role="status">{cargando ? "Cargando inventario…" : `${visibles.length} registros disponibles`}</span><span>{columnasVisibles.length} columnas seleccionadas</span></div>
        <div className="informe-campos">

        {soloModal && error && <p role="alert">{error} <button type="button" onClick={() => setRecarga(actual => actual + 1)}>Reintentar</button></p>}
        <section className="informe-contenido"><h3><span>1</span> Contenido del reporte</h3><label>Título<input value={titulo} onChange={(event) => setTitulo(event.target.value)} /></label><div className="reporte-filtros"><label>Tipo<select value={tipo} onChange={(event) => setTipo(event.target.value)}><option>Todos</option><option>Producto</option><option>Insumo</option><option>Servicio</option></select></label><label>Estado<select value={estado} onChange={(event) => setEstado(event.target.value)}><option>Todos</option><option>ACTIVO</option><option>INACTIVO</option></select></label></div><label>Sucursal<select value={sucursal} onChange={event => { setSucursal(event.target.value); setAlmacen(''); }}><option value="">Todas</option>{sucursales.map(valor => <option key={valor} value={valor}>{valor}</option>)}</select></label><label>Almacenes<select value={almacen} onChange={event => setAlmacen(event.target.value)}><option value="">Todos</option>{almacenes.map(valor => <option key={valor} value={valor}>{valor}</option>)}</select></label></section>
        <section className="informe-columnas"><div className="reporte-seccion-titulo"><h3><span>2</span> Columnas visibles</h3><button type="button" onClick={() => setSeleccionadas(columnasIniciales)}>Seleccionar todas</button></div><div className="reporte-columnas">{columnas.map((columna) => <label key={columna.id}><input type="checkbox" checked={seleccionadas.includes(columna.id)} onChange={() => alternar(columna.id)} /><span>{columna.etiqueta}</span></label>)}</div></section>
        <section className="informe-opciones"><h3>Opciones del documento</h3><label className="reporte-check"><input type="checkbox" checked={incluirFecha} onChange={(event) => setIncluirFecha(event.target.checked)} /> Incluir fecha de generación</label><small className="reporte-formato-ayuda">PDF optimizado para página A4 horizontal.</small></section>
        <section className="reporte-descargas">
          <h3><span>3</span> Descargar reporte</h3><p className="informe-descarga-ayuda">Elige el formato que necesitas. Se aplicarán los filtros y las columnas seleccionadas.</p>
          <div className="reporte-exportaciones">
            {(['PDF', 'Word', 'Excel'] as const).map(formato =>
              <button key={formato} className={'exportar-' + formato.toLowerCase()} type="button"
                aria-label={'Descargar ' + formato} disabled={cargando || !!error || !!generando}
                aria-busy={generando === formato}
                onClick={() => void descargar(formato)}>
                <span className="reporte-exportar-icono" aria-hidden="true"><Icon name="fileText" size={25}/></span>
                <span className="reporte-exportar-texto"><strong>{generando === formato ? 'Generando…' : 'Descargar ' + formato}</strong><small>{formato === 'PDF' ? 'Listo para imprimir' : formato === 'Word' ? 'Documento editable' : 'Hoja de cálculo'}</small></span>
                <svg className="reporte-exportar-flecha" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M5 16v5h14v-5"/></svg>
              </button>
            )}
          </div>
          {fallo && <p role="alert">{fallo}</p>}
          {archivo && <p role="status">Último archivo generado · <a href={archivo.url} download={archivo.nombre}>{archivo.nombre}</a></p>}
        </section>
        </div>
        <footer>
          <span>{columnasVisibles.length} de {columnas.length} columnas</span>
          <button type="button" onClick={() => dialogo.current?.close()}>{soloModal ? 'Cerrar' : 'Ver tabla'}</button>
        </footer>
      </dialog>
      {!soloModal && <div className="informe-tabla" tabIndex={0} role="region" aria-label="Tabla de inventario" aria-busy={cargando}><table><thead><tr>{columnasVisibles.map((columna) => <th key={columna.id}>{columna.etiqueta}</th>)}</tr></thead><tbody>{visibles.map((registro, indice) => <tr key={`${registro.codigo}-${indice}`}>{columnasVisibles.map((columna) => <td key={columna.id}>{String(registro[columna.id] ?? '—')}</td>)}</tr>)}</tbody></table>{!cargando && !error && !visibles.length && <p className="reporte-vacio">No hay registros con los filtros seleccionados.</p>}</div>}
    </div>
  </section>;
}

