import { useEffect, useRef, useState } from 'react';
import Icon from '@ui/components/Icon';
import { apiFetch } from '@ui/auth';
import { leerRespuesta } from '../usuarios/accesos';
import { cantidadStock, fechaStock, type DetalleMovimientos, type ItemStockBajo } from './stockBajo';
import { fechaConsultaVencimientos } from './vencimientos';

function rangoInicial() {
  const hasta = fechaConsultaVencimientos();
  const fecha = new Date(`${hasta}T12:00:00Z`);
  fecha.setUTCDate(1); fecha.setUTCMonth(fecha.getUTCMonth() - 5);
  return { desde: fecha.toISOString().slice(0, 10), hasta, agrupacion: 'mes' as 'semana' | 'mes' };
}

export function DetalleMovimientoItem({ item, almacenId, onCerrar, grafica = false }: { grafica?: boolean; item: ItemStockBajo; almacenId: string; onCerrar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [formulario, setFormulario] = useState(rangoInicial);
  const [filtros, setFiltros] = useState(formulario);
  const [pagina, setPagina] = useState(1);
  const [revision, setRevision] = useState(0);
  const [datos, setDatos] = useState<DetalleMovimientos | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const foco = document.activeElement as HTMLElement | null;
    const desbordamiento = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogo.current?.showModal();
    return () => { document.body.style.overflow = desbordamiento; foco?.focus(); };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setCargando(true); setError('');
    const parametros = new URLSearchParams({ ...filtros, page: String(pagina) });
    if (almacenId) parametros.set('almacen_id', almacenId);
    apiFetch(`/api/v1/stock/items/${item.id}/movimientos?${parametros}`, { signal: controller.signal })
      .then(leerRespuesta<DetalleMovimientos>)
      .then(resultado => { if (!controller.signal.aborted) setDatos(resultado); })
      .catch(causa => { if (!controller.signal.aborted) setError(causa instanceof Error ? causa.message : 'No se pudo consultar el historial.'); })
      .finally(() => { if (!controller.signal.aborted) setCargando(false); });
    return () => controller.abort();
  }, [item.id, almacenId, filtros, pagina, revision]);

  const maximo = Math.max(0.001, ...(datos?.periodos.flatMap(periodo => [periodo.entradas, periodo.salidas]) ?? []));
  const etiqueta = (inicio: string, desde: string, hasta: string) => datos?.agrupacion === 'mes'
    ? new Date(`${inicio}T12:00:00Z`).toLocaleDateString('es-BO', { month: 'short', year: 'numeric', timeZone: 'UTC' })
    : `${fechaStock(desde)} – ${fechaStock(hasta)}`;

  return <dialog ref={dialogo} className="stock-bajo-dialogo" data-grafica={grafica} aria-labelledby="stock-bajo-detalle-titulo" onClose={onCerrar} onCancel={onCerrar}>
    <header className="stock-bajo-cabecera"><div><h2 id="stock-bajo-detalle-titulo">{grafica && 'Gráfica de movimientos · '}{item.nombre}</h2><p>{item.codigo} · {item.marca} · {item.unidad}</p></div><button type="button" className="stock-bajo-cerrar" onClick={() => dialogo.current?.close()}>Cerrar</button></header>
    {grafica && <div role="group" className="stock-intervalo" aria-label="Agrupación">
      {(['mes', 'semana'] as const).map(agrupacion =>
        <button key={agrupacion} type="button" aria-pressed={filtros.agrupacion === agrupacion}
          onClick={() => {
            setFormulario(actual => ({ ...actual, agrupacion }));
            setFiltros(actual => ({ ...actual, agrupacion }));
          }}>{agrupacion === 'mes' ? 'Mensual' : 'Semanal'}</button>
      )}
    </div>}
    <form className="stock-bajo-filtros" onSubmit={evento => { evento.preventDefault(); setPagina(1); setFiltros({ ...formulario }); }}>
      <label>Desde<input type="date" required value={formulario.desde} max={formulario.hasta} onChange={evento => setFormulario(actual => ({ ...actual, desde: evento.target.value }))} /></label>
      <label>Hasta<input type="date" required value={formulario.hasta} min={formulario.desde} onChange={evento => setFormulario(actual => ({ ...actual, hasta: evento.target.value }))} /></label>
      {!grafica && <label>Agrupar movimientos<select value={formulario.agrupacion} onChange={evento => setFormulario(actual => ({ ...actual, agrupacion: evento.target.value as 'semana' | 'mes' }))}><option value="mes">Por mes</option><option value="semana">Por semana (lunes a domingo)</option></select></label>}
      <button type="submit" className="stock-bajo-primario" disabled={cargando}>{grafica ? 'Aplicar fechas' : 'Consultar'}</button>
    </form>
    <p className="stock-bajo-ayuda">Puedes consultar hasta 366 días por vez. Las semanas se cuentan de lunes a domingo.</p>
    {error && <p className="stock-bajo-error" role="alert">{error} <button type="button" onClick={() => setRevision(valor => valor + 1)}>Reintentar</button></p>}
    {cargando && <p role="status">Consultando movimientos registrados…</p>}
    {!cargando && !error && datos && <>
      <dl className="stock-bajo-resumen">
        <div><dt><Icon name="package" size={16}/>Stock actual</dt><dd>{cantidadStock(datos.item.stock)}</dd><small>{almacenId ? 'En el almacén seleccionado' : 'En todos mis almacenes'}</small></div>
        <div><dt><Icon name="chevronDown" size={16}/>Entradas del período</dt><dd>{cantidadStock(datos.totales.entradas)}</dd><small>{item.unidad}</small></div>
        <div><dt><Icon name="arrowRight" size={16}/>Salidas del período</dt><dd>{cantidadStock(datos.totales.salidas)}</dd><small>{item.unidad}</small></div>
        <div><dt><Icon name="chart" size={16}/>Balance del período</dt><dd>{cantidadStock(datos.totales.neto)}</dd><small>Entradas menos salidas</small></div>
      </dl>
      <section className="stock-bajo-periodos" aria-label="Resumen por período"><h3>Movimientos {datos.agrupacion === 'mes' ? 'por mes' : 'por semana'}</h3><p className="stock-bajo-ayuda">{fechaStock(datos.desde)} al {fechaStock(datos.hasta)}. Cantidades en {item.unidad.toLocaleLowerCase('es')}.</p>
        {grafica && datos.paginacion.total === 0 && <p role="status" className="stock-bajo-vacio">Sin movimientos en este período.</p>}
        {datos.paginacion.total > 0 && <><div className="stock-bajo-leyenda"><span><i className="entrada" />Entradas</span><span><i className="salida" />Salidas</span></div><div className="stock-bajo-grafico" aria-hidden="true">{datos.periodos.map(periodo => <div className="stock-bajo-columna" key={periodo.inicio} title={`${etiqueta(periodo.inicio, periodo.desde, periodo.hasta)}: ${cantidadStock(periodo.entradas)} entradas y ${cantidadStock(periodo.salidas)} salidas`}><div className="stock-bajo-barras"><i className="entrada" style={{ height: `${periodo.entradas / maximo * 100}%` }} /><i className="salida" style={{ height: `${periodo.salidas / maximo * 100}%` }} /></div><small>{etiqueta(periodo.inicio, periodo.desde, periodo.hasta)}</small>{grafica && <div className="stock-valores"><span>+{cantidadStock(periodo.entradas)}</span><span>−{cantidadStock(periodo.salidas)}</span></div>}</div>)}</div></>}
        <details open={!grafica}><summary>Ver cantidades por período</summary><div className="stock-bajo-tabla"><table data-interactiva="true"><thead><tr><th scope="col">Período</th><th scope="col">Entradas</th><th scope="col">Salidas</th><th scope="col">Balance</th></tr></thead><tbody>{datos.periodos.map(periodo => <tr key={periodo.inicio}><th scope="row">{etiqueta(periodo.inicio, periodo.desde, periodo.hasta)}</th><td>{cantidadStock(periodo.entradas)}</td><td>{cantidadStock(periodo.salidas)}</td><td>{cantidadStock(periodo.neto)}</td></tr>)}</tbody></table></div></details>
      </section>
      {!grafica && <section aria-label="Detalle de operaciones"><h3>Operaciones registradas</h3><p className="stock-bajo-ayuda">Compras, ventas con salida de inventario, consumos clínicos y traspasos de insumos. El balance del período indica el cambio registrado; el stock actual se consulta por separado.</p>
        <div className="stock-bajo-tabla"><table data-interactiva="true"><thead><tr><th scope="col">Fecha</th><th scope="col">Movimiento</th><th scope="col">Operación</th><th scope="col">Cantidad</th><th scope="col">Almacén</th><th scope="col">Lote / referencia</th></tr></thead><tbody>{datos.movimientos.map(movimiento => <tr key={movimiento.id}><td>{new Date(movimiento.fecha).toLocaleString('es-BO', { timeZone: 'America/La_Paz', dateStyle: 'short', timeStyle: 'short' })}</td><td><span className={`stock-bajo-tipo ${movimiento.tipo}`}>{movimiento.tipo === 'entrada' ? 'Entrada' : 'Salida'}</span></td><td>{movimiento.origen}</td><td>{cantidadStock(movimiento.cantidad)}</td><td>{movimiento.almacen}</td><td>{movimiento.lote || '—'}<small>{movimiento.referencia}</small></td></tr>)}</tbody></table></div>
        {!datos.movimientos.length && <p className="stock-bajo-vacio" role="status">No hay movimientos registrados para este producto en el rango seleccionado.</p>}
        <nav className="stock-bajo-paginacion" aria-label="Páginas de movimientos"><button type="button" disabled={pagina <= 1} onClick={() => setPagina(valor => valor - 1)}>Anterior</button><span>Página {datos.paginacion.pagina} de {datos.paginacion.ultima} · {datos.paginacion.total} operaciones</span><button type="button" disabled={pagina >= datos.paginacion.ultima} onClick={() => setPagina(valor => valor + 1)}>Siguiente</button></nav>
      </section>}
    </>}
  </dialog>;
}
