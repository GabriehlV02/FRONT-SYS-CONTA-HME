import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '@ui/auth';
import Icon from '@ui/components/Icon';
import { leerRespuesta } from '../usuarios/accesos';
import { cantidadStock, type ItemStockBajo, type ListaStockBajo } from './stockBajo';
import { DetalleMovimientoItem } from './DetalleMovimientoItem';
import './StockBajoView.css';

export function StockBajoView() {
  const reporteModal = useRef<HTMLDialogElement>(null);
  const [formulario, setFormulario] = useState({ umbral: '10', almacen_id: '', buscar: '' });
  const [filtros, setFiltros] = useState(formulario);
  const [pagina, setPagina] = useState(1);
  const [revision, setRevision] = useState(0);
  const [datos, setDatos] = useState<ListaStockBajo | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [seleccionado, setSeleccionado] = useState<{ item: ItemStockBajo; grafica: boolean } | null>(null);

  useEffect(() => {
    const demora = window.setTimeout(() => {
      setPagina(1);
      setFiltros({ ...formulario });
    }, 300);
    return () => window.clearTimeout(demora);
  }, [formulario]);

  useEffect(() => {
    const controller = new AbortController();
    setCargando(true); setError('');
    const parametros = new URLSearchParams({ umbral: filtros.umbral, buscar: filtros.buscar, page: String(pagina) });
    if (filtros.almacen_id) parametros.set('almacen_id', filtros.almacen_id);
    apiFetch(`/api/v1/stock/bajo?${parametros}`, { signal: controller.signal })
      .then(leerRespuesta<ListaStockBajo>)
      .then(resultado => { if (!controller.signal.aborted) setDatos(resultado); })
      .catch(causa => { if (!controller.signal.aborted) setError(causa instanceof Error ? causa.message : 'No se pudo consultar el stock.'); })
      .finally(() => { if (!controller.signal.aborted) setCargando(false); });
    return () => controller.abort();
  }, [filtros, pagina, revision]);

  return <section className="stock-bajo-vista" aria-label="Ítems con stock bajo">
    <form className="stock-bajo-filtros" onSubmit={evento => evento.preventDefault()}>
      <label className="stock-bajo-buscar" aria-label="Buscar ítem"><Icon name="search" size={16}/><input type="search" aria-label="Buscar ítem" placeholder="Nombre, marca o código" maxLength={120} value={formulario.buscar} onChange={evento => setFormulario(actual => ({ ...actual, buscar: evento.target.value }))} /></label>
      <label>Almacén<select value={formulario.almacen_id} onChange={evento => setFormulario(actual => ({ ...actual, almacen_id: evento.target.value }))}><option value="">Todos mis almacenes</option>{datos?.almacenes.map(almacen => <option key={almacen.id} value={almacen.id}>{almacen.nombre}{almacen.sucursal ? ` · ${almacen.sucursal}` : ''}</option>)}</select></label>
      <button className="stock-bajo-primario" type="button" onClick={() => reporteModal.current?.showModal()}><Icon name="fileText" size={16} /> Exportar reporte</button>
    </form>
    {error && <p className="stock-bajo-error" role="alert">{error} <button type="button" onClick={() => setRevision(valor => valor + 1)}>Reintentar</button></p>}
    {cargando && <p role="status">Consultando existencias…</p>}
    <div className="stock-bajo-tabla" aria-busy={cargando}><table data-interactiva="true"><thead><tr><th scope="col">Código</th><th scope="col">Ítem</th><th scope="col">Marca / presentación</th><th scope="col" aria-sort="ascending">Stock actual</th><th scope="col">Unidad</th><th scope="col">Estado</th><th scope="col">Acciones</th></tr></thead><tbody>{!cargando && !error && datos?.data.map(item => <tr key={item.id}><td>{item.codigo}</td><td><strong>{item.nombre}</strong></td><td>{item.marca}<small>{item.presentacion}</small></td><td className="stock-bajo-cantidad">{cantidadStock(item.stock)}</td><td>{item.unidad}</td><td><span className={`stock-bajo-insignia ${item.stock <= 0 ? 'agotado' : ''}`}>{item.stock <= 0 ? 'Sin existencias' : 'Stock bajo'}</span></td><td><div className="stock-acciones">
      <button className="stock-grafica" type="button" aria-haspopup="dialog" aria-label={`Gráfica de ${item.nombre}`} onClick={() => setSeleccionado({ item, grafica: true })}>
        <Icon name="chart" size={16}/> Gráfica
      </button>
      <button className="stock-bajo-detalle" type="button" aria-label={`Ver detalle de ${item.nombre}`} onClick={() => setSeleccionado({ item, grafica: false })}><Icon name="eye" size={16} /> Ver detalle</button></div></td></tr>)}</tbody></table></div>
    {!cargando && !error && !datos?.data.length && <div className="stock-bajo-vacio" role="status">No hay ítems para estos filtros. Prueba con otra búsqueda o selecciona otro almacén.</div>}
    {datos && !error && <nav className="stock-bajo-paginacion" aria-label="Páginas de stock bajo"><button type="button" disabled={cargando || pagina <= 1} onClick={() => setPagina(valor => valor - 1)}>Anterior</button><span>Página {datos.current_page} de {datos.last_page}</span><button type="button" disabled={cargando || pagina >= datos.last_page} onClick={() => setPagina(valor => valor + 1)}>Siguiente</button></nav>}
    {seleccionado && <DetalleMovimientoItem item={seleccionado.item} grafica={seleccionado.grafica} almacenId={filtros.almacen_id} onCerrar={() => setSeleccionado(null)} />}
    <dialog ref={reporteModal} className="stock-bajo-reporte-modal" aria-label="Exportar reporte">
      <button type="button" className="stock-bajo-reporte-cerrar" aria-label="Cerrar ventana" onClick={() => reporteModal.current?.close()}><Icon name="close" size={20} /></button>
    </dialog>
  </section>;
}
