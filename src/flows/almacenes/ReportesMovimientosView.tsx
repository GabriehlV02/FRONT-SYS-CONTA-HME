import { useEffect, useState } from 'react';
import { apiFetch } from '@ui/auth';
import Icon from '@ui/components/Icon';
import { leerRespuesta } from '../usuarios/accesos';
import './ReportesMovimientosView.css';

type Resumen = { entradas: number; salidas: number; vendidas: number; ventas: number; consumos: number; operaciones: number };
type Almacen = { id: number; nombre: string; sucursal: string | null };
type Movimiento = { id: string; fecha: string; tipo: 'entrada' | 'salida'; origen: string; cantidad: number; almacen: string; referencia: string; lote: string; codigo: string; item: string; unidad: string };
type Item = Resumen & { itemId: number; codigo: string; nombre: string; unidad: string; almacenId: number; almacen: string };
type Reporte = {
  mes: string; almacenes: Almacen[]; resumen: Resumen;
  porAlmacen: (Resumen & { id: number; nombre: string })[];
  porItem: Item[]; movimientos: Movimiento[];
  paginacion: { pagina: number; ultima: number; total: number };
};
const cantidad = (valor: number) => new Intl.NumberFormat('es-BO', { maximumFractionDigits: 3 }).format(valor);
const mesActual = () => {
  const partes = new Intl.DateTimeFormat('en', { timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit' }).formatToParts(new Date());
  return `${partes.find(p => p.type === 'year')?.value}-${partes.find(p => p.type === 'month')?.value}`;
};

export function ReportesMovimientosView() {
  const [mes, setMes] = useState(mesActual);
  const [almacen, setAlmacen] = useState('');
  const [pagina, setPagina] = useState(1);
  const [paginaItems, setPaginaItems] = useState(1);
  const [vista, setVista] = useState<'almacenes' | 'items' | 'movimientos'>('almacenes');
  const [datos, setDatos] = useState<Reporte | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setCargando(true); setError('');
    const parametros = new URLSearchParams({ mes, page: String(pagina) });
    if (almacen) parametros.set('almacen_id', almacen);
    apiFetch(`/api/v1/stock/reporte-mensual?${parametros}`, { signal: controller.signal })
      .then(leerRespuesta<Reporte>)
      .then(respuesta => { if (!controller.signal.aborted) setDatos(respuesta); })
      .catch(causa => { if (!controller.signal.aborted) setError(causa instanceof Error ? causa.message : 'No se pudo consultar el reporte.'); })
      .finally(() => { if (!controller.signal.aborted) setCargando(false); });
    return () => controller.abort();
  }, [mes, almacen, pagina, revision]);
  const cambiarAlmacen = (id: string) => { setAlmacen(id); setPagina(1); setPaginaItems(1); };
  const etiquetaMes = new Date(`${mes}-01T12:00:00Z`).toLocaleDateString('es-BO', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const ultimaItems = Math.max(1, Math.ceil((datos?.porItem.length ?? 0) / 25));

  return <section className="almacen-reportes" aria-label="Reporte mensual de movimientos">
    <header className="arm-encabezado"><div><span className="arm-etiqueta">CONTROL DE ALMACENES</span><h2>Movimientos del mes</h2><p>Consulta las cantidades vendidas y el movimiento de tus almacenes.</p></div><span className="arm-mes"><Icon name="calendar" size={18} />{etiquetaMes}</span></header>
    <div className="arm-filtros">
      <label>Mes del reporte<input type="month" required value={mes} onChange={e => { if (e.target.value) { setMes(e.target.value); setPagina(1); setPaginaItems(1); } }} /></label>
      <label>Almacén<select value={almacen} onChange={e => cambiarAlmacen(e.target.value)}><option value="">Todos mis almacenes</option>{datos?.almacenes.map(a => <option key={a.id} value={a.id}>{a.nombre}{a.sucursal ? ` · ${a.sucursal}` : ''}</option>)}</select></label>
      <button type="button" disabled={cargando} onClick={() => setRevision(r => r + 1)}>Actualizar</button>
    </div>
    {cargando && <p className="arm-mensaje" role="status">Consultando movimientos de {etiquetaMes}…</p>}
    {error && <p className="arm-error" role="alert">{error} <button type="button" onClick={() => setRevision(r => r + 1)}>Reintentar</button></p>}
    {!cargando && !error && datos && <>
      <div className="arm-indicadores">
        <article className="arm-ventas"><span>Cantidad vendida</span><strong>{cantidad(datos.resumen.vendidas)}</strong><small>{datos.resumen.ventas} ventas completadas con salida de stock</small></article>
        <article><span>Entradas</span><strong>{cantidad(datos.resumen.entradas)}</strong><small>Compras, traspasos y devoluciones recibidas</small></article>
        <article><span>Salidas</span><strong>{cantidad(datos.resumen.salidas)}</strong><small>Ventas, consumos y movimientos a otros almacenes</small></article>
        <article><span>Consumo clínico</span><strong>{cantidad(datos.resumen.consumos)}</strong><small>Insumos utilizados en la atención de pacientes</small></article>
      </div>
      <p className="arm-aclaracion">{almacen ? 'Resumen del almacén seleccionado.' : 'Resumen general de los almacenes a los que tienes acceso.'} Las cantidades suman las unidades registradas; consulta el desglose por ítem para distinguir sus unidades de medida. Los traspasos generan una salida en origen y una entrada en destino.</p>
      <section className="arm-detalle">
        <header><div><h3>Detalle de {etiquetaMes}</h3><p>{datos.paginacion.total} movimientos registrados</p></div></header>
        <nav className="arm-tabs" aria-label="Detalle del reporte mensual">
          {(['almacenes', 'items', 'movimientos'] as const).map(id => <button key={id} type="button" aria-pressed={vista === id} onClick={() => setVista(id)}>{id === 'almacenes' ? 'Por almacén' : id === 'items' ? 'Por ítem' : 'Listado de movimientos'}</button>)}
        </nav>
        {vista === 'almacenes' && <div className="arm-tabla"><table data-interactiva="true"><thead><tr><th scope="col">Almacén / sucursal</th><th scope="col">Cantidad vendida</th><th scope="col">Ventas</th><th scope="col">Entradas</th><th scope="col">Salidas</th><th scope="col">Consumo clínico</th><th scope="col">Movimientos</th></tr></thead><tbody>{datos.porAlmacen.map(a => <tr key={a.id}><th scope="row"><button className="arm-enlace" type="button" onClick={() => cambiarAlmacen(String(a.id))}>{a.nombre}</button></th><td className="arm-destacado">{cantidad(a.vendidas)}</td><td>{a.ventas}</td><td>{cantidad(a.entradas)}</td><td>{cantidad(a.salidas)}</td><td>{cantidad(a.consumos)}</td><td>{a.operaciones}</td></tr>)}</tbody></table>{!datos.porAlmacen.length && <p className="arm-mensaje">No hay almacenes disponibles para tu usuario.</p>}</div>}
        {vista === 'items' && <><div className="arm-tabla"><table data-interactiva="true"><thead><tr><th scope="col">Código / ítem</th><th scope="col">Unidad</th><th scope="col">Almacén</th><th scope="col">Cantidad vendida</th><th scope="col">Entradas</th><th scope="col">Salidas</th><th scope="col">Consumo clínico</th></tr></thead><tbody>{datos.porItem.slice((paginaItems - 1) * 25, paginaItems * 25).map(i => <tr key={`${i.almacenId}-${i.itemId}`}><th scope="row">{i.nombre}<small>{i.codigo}</small></th><td>{i.unidad}</td><td>{i.almacen}</td><td className="arm-destacado">{cantidad(i.vendidas)}</td><td>{cantidad(i.entradas)}</td><td>{cantidad(i.salidas)}</td><td>{cantidad(i.consumos)}</td></tr>)}</tbody></table>{!datos.porItem.length && <p className="arm-mensaje">No hay ítems con movimientos en este mes.</p>}</div><nav className="arm-paginacion" aria-label="Páginas de ítems"><button disabled={paginaItems <= 1} onClick={() => setPaginaItems(p => p - 1)}>Anterior</button><span>Página {paginaItems} de {ultimaItems}</span><button disabled={paginaItems >= ultimaItems} onClick={() => setPaginaItems(p => p + 1)}>Siguiente</button></nav></>}
        {vista === 'movimientos' && <><div className="arm-tabla"><table data-interactiva="true"><thead><tr><th scope="col">Fecha</th><th scope="col">Ítem</th><th scope="col">Movimiento</th><th scope="col">Operación</th><th scope="col">Cantidad</th><th scope="col">Almacén</th><th scope="col">Referencia / lote</th></tr></thead><tbody>{datos.movimientos.map(m => <tr key={m.id}><td>{new Date(m.fecha).toLocaleString('es-BO', { timeZone: 'America/La_Paz', dateStyle: 'short', timeStyle: 'short' })}</td><th scope="row">{m.item}<small>{m.codigo}</small></th><td><span className={`arm-tipo ${m.tipo}`}>{m.tipo === 'entrada' ? 'Entrada' : 'Salida'}</span></td><td>{m.origen}</td><td>{cantidad(m.cantidad)}<small>{m.unidad}</small></td><td>{m.almacen}</td><td>{m.referencia}<small>{m.lote || 'Sin lote identificado'}</small></td></tr>)}</tbody></table>{!datos.movimientos.length && <p className="arm-mensaje">No hay movimientos registrados en {etiquetaMes}{almacen ? ' para este almacén' : ''}.</p>}</div><nav className="arm-paginacion" aria-label="Páginas de movimientos"><button disabled={pagina <= 1} onClick={() => setPagina(p => p - 1)}>Anterior</button><span>Página {datos.paginacion.pagina} de {datos.paginacion.ultima} · {datos.paginacion.total} movimientos</span><button disabled={pagina >= datos.paginacion.ultima} onClick={() => setPagina(p => p + 1)}>Siguiente</button></nav></>}
      </section>
    </>}
  </section>;
}
