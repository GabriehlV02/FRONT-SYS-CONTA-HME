import { useEffect, useState } from 'react';
import { apiFetch } from '@ui/auth';
import Icon from '@ui/components/Icon';
import { HorizontalSubvistaNav } from '@ui/components/HorizontalSubvistaNav';
import { leerRespuesta } from '../usuarios/accesos';
import { ExportarMovimientosModal } from './ExportarMovimientosModal';
import type { Reporte } from './reporteMovimientos';
import './ReportesMovimientosView.css';

const cantidad = (valor: number) => new Intl.NumberFormat('es-BO', { maximumFractionDigits: 3 }).format(valor);
const mesActual = () => {
  const partes = new Intl.DateTimeFormat('en', { timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit' }).formatToParts(new Date());
  return `${partes.find(p => p.type === 'year')?.value}-${partes.find(p => p.type === 'month')?.value}`;
};

function ReporteVacio({ titulo, descripcion }: { titulo: string; descripcion: string }) {
  return <div className="arm-vacio" role="status"><span className="arm-vacio-icono"><Icon name="warehouse" size={28} /></span><strong>{titulo}</strong><p>{descripcion}</p></div>;
}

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
  const [exportarAbierto, setExportarAbierto] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setCargando(true); setError('');
    const parametros = new URLSearchParams({ mes, page: String(pagina) });
    if (almacen) parametros.set('almacen_id', almacen);
    apiFetch(`/api/v1/stock/reporte-mensual?${parametros}`, { signal: controller.signal })
      .then(respuesta => {
        if (respuesta.status >= 500) throw new Error('No se pudo calcular el reporte mensual. Intenta actualizarlo en unos momentos.');
        return leerRespuesta<Reporte>(respuesta);
      })
      .then(respuesta => { if (!controller.signal.aborted) setDatos(respuesta); })
      .catch(causa => { if (!controller.signal.aborted) setError(causa instanceof Error ? causa.message : 'No se pudo consultar el reporte.'); })
      .finally(() => { if (!controller.signal.aborted) setCargando(false); });
    return () => controller.abort();
  }, [mes, almacen, pagina, revision]);
  const cambiarAlmacen = (id: string) => { setAlmacen(id); setPagina(1); setPaginaItems(1); };
  const etiquetaMes = new Date(`${mes}-01T12:00:00Z`).toLocaleDateString('es-BO', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const ultimaItems = Math.max(1, Math.ceil((datos?.porItem.length ?? 0) / 25));

  return <section className="almacen-reportes" aria-label="Reporte mensual de movimientos">
    <div className="arm-filtros">
      <label><span>Mes del reporte</span><span className="arm-campo"><Icon name="calendar" size={18} /><input type="month" required value={mes} onChange={e => { if (e.target.value) { setMes(e.target.value); setPagina(1); setPaginaItems(1); } }} /></span></label>
      <label><span>Almacén</span><span className="arm-campo"><Icon name="building" size={18} /><select value={almacen} onChange={e => cambiarAlmacen(e.target.value)}><option value="">Todos mis almacenes</option>{datos?.almacenes.map(a => <option key={a.id} value={a.id}>{a.nombre}{a.sucursal ? ` · ${a.sucursal}` : ''}</option>)}</select></span></label>
      <button className="arm-actualizar" type="button" disabled={cargando} onClick={() => setRevision(r => r + 1)}><Icon name="audit" size={17} />{cargando ? 'Consultando…' : 'Actualizar'}</button>
      <button className="arm-exportar-boton" type="button" aria-haspopup="dialog" disabled={cargando || !!error || !datos} onClick={() => setExportarAbierto(true)}><Icon name="fileText" size={17} />Exportar<Icon name="chevronDown" size={14} /></button>
    </div>
    {exportarAbierto && <ExportarMovimientosModal mes={mes} almacenId={almacen} almacenNombre={almacen ? datos?.almacenes.find(a => String(a.id) === almacen)?.nombre ?? 'Almacén seleccionado' : 'Todos mis almacenes'} onCerrar={() => setExportarAbierto(false)} />}
    {cargando && <p className="arm-mensaje" role="status">Consultando movimientos de {etiquetaMes}…</p>}
    {error && <p className="arm-error" role="alert">{error} <button type="button" onClick={() => setRevision(r => r + 1)}>Reintentar</button></p>}
    {!cargando && !error && datos && <>
      <div className="arm-indicadores">
        <article className="arm-ventas"><div className="arm-indicador-titulo"><span>Cantidad vendida</span><span className="arm-indicador-icono"><Icon name="cart" size={20} /></span></div><strong>{cantidad(datos.resumen.vendidas)}</strong><small>{datos.resumen.ventas} {datos.resumen.ventas === 1 ? 'venta completada' : 'ventas completadas'}</small></article>
        <article className="arm-entradas"><div className="arm-indicador-titulo"><span>Entradas</span><span className="arm-indicador-icono"><Icon name="arrowRight" size={20} /></span></div><strong>{cantidad(datos.resumen.entradas)}</strong><small>Compras, traspasos y devoluciones</small></article>
        <article className="arm-salidas"><div className="arm-indicador-titulo"><span>Salidas</span><span className="arm-indicador-icono"><Icon name="arrowRight" size={20} /></span></div><strong>{cantidad(datos.resumen.salidas)}</strong><small>Ventas, consumos y traspasos</small></article>
        <article className="arm-consumos"><div className="arm-indicador-titulo"><span>Consumo clínico</span><span className="arm-indicador-icono"><Icon name="patient" size={20} /></span></div><strong>{cantidad(datos.resumen.consumos)}</strong><small>Insumos para atención de pacientes</small></article>
      </div>
      <section className="arm-detalle">
        <header className="arm-detalle-cabecera">
          <div className="arm-detalle-identidad">
            <span className="arm-detalle-emblema" aria-hidden="true"><Icon name="audit" size={25} /></span>
            <div className="arm-detalle-titulos"><h3>Detalle de movimientos</h3><div className="arm-detalle-contexto"><span><Icon name="calendar" size={14} />{etiquetaMes}</span><span><Icon name="building" size={14} />{almacen ? datos.almacenes.find(a => String(a.id) === almacen)?.nombre ?? 'Almacén seleccionado' : 'Todos mis almacenes'}</span></div></div>
          </div>
          <div className="arm-conteo" aria-label={`${datos.paginacion.total} movimientos en el período`}><strong>{cantidad(datos.paginacion.total)}</strong><span>{datos.paginacion.total === 1 ? 'Movimiento registrado' : 'Movimientos registrados'}</span></div>
        </header>
        <HorizontalSubvistaNav className="arm-tabs" ariaLabel="Detalle del reporte mensual">
          {(['almacenes', 'items', 'movimientos'] as const).map(id => <button key={id} type="button" className={vista === id ? 'activo' : ''} aria-current={vista === id ? 'page' : undefined} aria-pressed={vista === id} onClick={() => setVista(id)}><i aria-hidden="true"><Icon name={id === 'almacenes' ? 'building' : id === 'items' ? 'package' : 'fileText'} size={16} /></i><span>{id === 'almacenes' ? 'Por almacén' : id === 'items' ? 'Por ítem' : 'Movimientos'}</span><span className="arm-tab-conteo">{id === 'almacenes' ? datos.porAlmacen.length : id === 'items' ? datos.porItem.length : datos.paginacion.total}</span></button>)}
        </HorizontalSubvistaNav>
        {vista === 'almacenes' && <div className="arm-tabla"><table data-interactiva="true"><thead><tr><th scope="col">Almacén / sucursal</th><th scope="col">Cantidad vendida</th><th scope="col">Ventas</th><th scope="col">Entradas</th><th scope="col">Salidas</th><th scope="col">Consumo clínico</th><th scope="col">Movimientos</th></tr></thead><tbody>{datos.porAlmacen.map(a => <tr key={a.id}><th scope="row"><button className="arm-enlace" type="button" onClick={() => cambiarAlmacen(String(a.id))}>{a.nombre}</button></th><td className="arm-destacado">{cantidad(a.vendidas)}</td><td>{a.ventas}</td><td>{cantidad(a.entradas)}</td><td>{cantidad(a.salidas)}</td><td>{cantidad(a.consumos)}</td><td>{a.operaciones}</td></tr>)}</tbody></table>{!datos.porAlmacen.length && <ReporteVacio titulo="Sin almacenes disponibles" descripcion="Cuando tengas un almacén asignado, podrás consultar aquí su actividad mensual." />}</div>}
        {vista === 'items' && <><div className="arm-tabla"><table data-interactiva="true"><thead><tr><th scope="col">Código / ítem</th><th scope="col">Unidad</th><th scope="col">Almacén</th><th scope="col">Cantidad vendida</th><th scope="col">Entradas</th><th scope="col">Salidas</th><th scope="col">Consumo clínico</th></tr></thead><tbody>{datos.porItem.slice((paginaItems - 1) * 25, paginaItems * 25).map(i => <tr key={`${i.almacenId}-${i.itemId}`}><th scope="row">{i.nombre}<small>{i.codigo}</small></th><td>{i.unidad}</td><td>{i.almacen}</td><td className="arm-destacado">{cantidad(i.vendidas)}</td><td>{cantidad(i.entradas)}</td><td>{cantidad(i.salidas)}</td><td>{cantidad(i.consumos)}</td></tr>)}</tbody></table>{!datos.porItem.length && <ReporteVacio titulo="Sin ítems con movimientos" descripcion="Selecciona otro mes o almacén para consultar la actividad de tus productos." />}</div><nav className="arm-paginacion" aria-label="Páginas de ítems"><button disabled={paginaItems <= 1} onClick={() => setPaginaItems(p => p - 1)}>Anterior</button><span>Página {paginaItems} de {ultimaItems}</span><button disabled={paginaItems >= ultimaItems} onClick={() => setPaginaItems(p => p + 1)}>Siguiente</button></nav></>}
        {vista === 'movimientos' && <><div className="arm-tabla"><table data-interactiva="true"><thead><tr><th scope="col">Fecha</th><th scope="col">Ítem</th><th scope="col">Movimiento</th><th scope="col">Operación</th><th scope="col">Cantidad</th><th scope="col">Almacén</th><th scope="col">Referencia / lote</th></tr></thead><tbody>{datos.movimientos.map(m => <tr key={m.id}><td>{new Date(m.fecha).toLocaleString('es-BO', { timeZone: 'America/La_Paz', dateStyle: 'short', timeStyle: 'short' })}</td><th scope="row">{m.item}<small>{m.codigo}</small></th><td><span className={`arm-tipo ${m.tipo}`}>{m.tipo === 'entrada' ? 'Entrada' : 'Salida'}</span></td><td>{m.origen}</td><td>{cantidad(m.cantidad)}<small>{m.unidad}</small></td><td>{m.almacen}</td><td>{m.referencia}<small>{m.lote || 'Sin lote identificado'}</small></td></tr>)}</tbody></table>{!datos.movimientos.length && <ReporteVacio titulo="Sin movimientos en este período" descripcion={`No hay registros en ${etiquetaMes}${almacen ? ' para este almacén' : ''}. Puedes consultar otro mes o almacén.`} />}</div><nav className="arm-paginacion" aria-label="Páginas de movimientos"><button disabled={pagina <= 1} onClick={() => setPagina(p => p - 1)}>Anterior</button><span>Página {datos.paginacion.pagina} de {datos.paginacion.ultima} · {datos.paginacion.total} movimientos</span><button disabled={pagina >= datos.paginacion.ultima} onClick={() => setPagina(p => p + 1)}>Siguiente</button></nav></>}
      </section>
    </>}
  </section>;
}
