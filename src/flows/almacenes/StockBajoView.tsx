import { useEffect, useState } from 'react';
import { apiFetch } from '@ui/auth';
import Icon from '@ui/components/Icon';
import { leerRespuesta } from '../usuarios/accesos';
import { cantidadStock, type ItemStockBajo, type ListaStockBajo } from './stockBajo';
import { DetalleMovimientoItem } from './DetalleMovimientoItem';
import './StockBajoView.css';

export function StockBajoView() {
  const [formulario, setFormulario] = useState({ umbral: '10', almacen_id: '', buscar: '' });
  const [filtros, setFiltros] = useState(formulario);
  const [pagina, setPagina] = useState(1);
  const [revision, setRevision] = useState(0);
  const [datos, setDatos] = useState<ListaStockBajo | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [seleccionado, setSeleccionado] = useState<ItemStockBajo | null>(null);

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
    <header className="stock-bajo-cabecera"><div><h2>Ítems con stock bajo</h2><p>Revisa las existencias y consulta las entradas y salidas de cada producto.</p></div><button className="stock-bajo-primario" type="button" disabled={cargando} onClick={() => setRevision(valor => valor + 1)}>Actualizar</button></header>
    <form className="stock-bajo-filtros" onSubmit={evento => { evento.preventDefault(); setPagina(1); setFiltros({ ...formulario }); }}>
      <label>Stock máximo para considerar bajo<input type="number" min="0" max="1000000" step="0.001" required value={formulario.umbral} onChange={evento => setFormulario(actual => ({ ...actual, umbral: evento.target.value }))} /></label>
      <label>Almacén<select value={formulario.almacen_id} onChange={evento => setFormulario(actual => ({ ...actual, almacen_id: evento.target.value }))}><option value="">Todos mis almacenes</option>{datos?.almacenes.map(almacen => <option key={almacen.id} value={almacen.id}>{almacen.nombre}{almacen.sucursal ? ` · ${almacen.sucursal}` : ''}</option>)}</select></label>
      <label>Buscar ítem<input type="search" placeholder="Nombre, marca o código" maxLength={120} value={formulario.buscar} onChange={evento => setFormulario(actual => ({ ...actual, buscar: evento.target.value }))} /></label>
      <button className="stock-bajo-primario" type="submit" disabled={cargando}>Aplicar filtros</button>
    </form>
    <p className="stock-bajo-ayuda">Se suman todos los lotes del ítem en los almacenes seleccionados. El umbral es un filtro de consulta; cada cantidad se muestra en la unidad del producto.</p>
    {error && <p className="stock-bajo-error" role="alert">{error} <button type="button" onClick={() => setRevision(valor => valor + 1)}>Reintentar</button></p>}
    <p role="status">{cargando ? 'Consultando existencias…' : error ? 'Consulta no disponible.' : `${datos?.total ?? 0} ítems con stock menor o igual a ${cantidadStock(datos?.umbral ?? 10)}`}</p>
    <div className="stock-bajo-tabla" aria-busy={cargando}><table data-interactiva="true"><thead><tr><th scope="col">Código</th><th scope="col">Ítem</th><th scope="col">Marca / presentación</th><th scope="col" aria-sort="ascending">Stock actual</th><th scope="col">Unidad</th><th scope="col">Estado</th><th scope="col">Acciones</th></tr></thead><tbody>{!cargando && !error && datos?.data.map(item => <tr key={item.id}><td>{item.codigo}</td><td><strong>{item.nombre}</strong></td><td>{item.marca}<small>{item.presentacion}</small></td><td className="stock-bajo-cantidad">{cantidadStock(item.stock)}</td><td>{item.unidad}</td><td><span className={`stock-bajo-insignia ${item.stock <= 0 ? 'agotado' : ''}`}>{item.stock <= 0 ? 'Sin existencias' : 'Stock bajo'}</span></td><td><button className="stock-bajo-detalle" type="button" aria-label={`Ver detalle de ${item.nombre}`} onClick={() => setSeleccionado(item)}><Icon name="eye" size={16} /> Ver detalle</button></td></tr>)}</tbody></table></div>
    {!cargando && !error && !datos?.data.length && <div className="stock-bajo-vacio" role="status">No hay ítems para estos filtros. Puedes ampliar el umbral o seleccionar otro almacén.</div>}
    {datos && !error && <nav className="stock-bajo-paginacion" aria-label="Páginas de stock bajo"><button type="button" disabled={cargando || pagina <= 1} onClick={() => setPagina(valor => valor - 1)}>Anterior</button><span>Página {datos.current_page} de {datos.last_page}</span><button type="button" disabled={cargando || pagina >= datos.last_page} onClick={() => setPagina(valor => valor + 1)}>Siguiente</button></nav>}
    {seleccionado && <DetalleMovimientoItem item={seleccionado} almacenId={filtros.almacen_id} onCerrar={() => setSeleccionado(null)} />}
  </section>;
}
