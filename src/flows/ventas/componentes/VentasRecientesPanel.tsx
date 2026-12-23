import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { apiFetch } from '@ui/auth';
import Icon from '@ui/components/Icon';
import { leerRespuesta } from '../../usuarios/accesos';
import './VentasRecientesPanel.css';

type Venta = {
  id: string; codigo: string; total: string | number; cobrada_en: string | null; created_at: string;
  cliente: { nombre_razon_social: string } | null;
  caja: { nombre: string } | null;
  sucursal: { nombre: string } | null;
  detalles: { id: string; nombre_item: string; cantidad: string | number; total: string | number }[];
};
type Respuesta = { data: Venta[]; current_page: number; last_page: number; total: number };
const dinero = (valor: string | number) => `Bs ${Number(valor).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fecha = (venta: Venta) => new Date(venta.cobrada_en || venta.created_at);
const dia = (venta: Venta) => fecha(venta).toLocaleDateString('es-BO', { timeZone: 'America/La_Paz', day: 'numeric', month: 'long', year: 'numeric' });

export function VentasRecientesPanel({ onCerrar, onVerHistorial }: { onCerrar: () => void; onVerHistorial: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [pagina, setPagina] = useState(1);
  const [revision, setRevision] = useState(0);
  const [datos, setDatos] = useState<Respuesta | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    const modal = dialogo.current;
    const anterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    modal?.showModal();
    return () => { modal?.close(); document.body.style.overflow = anterior; };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setCargando(true); setError('');
    apiFetch(`/api/v1/ventas?per_page=15&page=${pagina}`, { signal: controller.signal })
      .then(leerRespuesta<Respuesta>)
      .then(respuesta => { if (!controller.signal.aborted) setDatos(respuesta); })
      .catch(causa => { if (!controller.signal.aborted) setError(causa instanceof Error ? causa.message : 'No se pudieron cargar las ventas.'); })
      .finally(() => { if (!controller.signal.aborted) setCargando(false); });
    return () => controller.abort();
  }, [pagina, revision]);

  return createPortal(<dialog ref={dialogo} className="ventas-recientes-panel" aria-labelledby="ventas-recientes-titulo" onClose={onCerrar} onClick={e => { if (e.target === e.currentTarget && e.clientX < e.currentTarget.getBoundingClientRect().left) e.currentTarget.close(); }}>
    <header><div><span className="vr-etiqueta">ACTIVIDAD COMERCIAL</span><h2 id="ventas-recientes-titulo">Ventas recientes</h2><p>Las últimas ventas realizadas, en un solo lugar.</p></div><button className="vr-cerrar" type="button" aria-label="Cerrar ventas recientes" onClick={() => dialogo.current?.close()}><Icon name="close" size={22}/></button></header>
    <div className="vr-barra"><span>{cargando ? 'Consultando ventas…' : error ? 'No se pudo cargar el listado' : `${datos?.total ?? 0} ventas registradas`}</span><button type="button" disabled={cargando} onClick={() => { setPagina(1); setRevision(r => r + 1); }}>Actualizar</button></div>
    <div className="vr-contenido" aria-busy={cargando}>
      {cargando && <p className="vr-vacio" role="status">Cargando las ventas recientes…</p>}
      {error && <div className="vr-error" role="alert"><p>{error}</p><button type="button" onClick={() => setRevision(r => r + 1)}>Reintentar</button></div>}
      {!cargando && !error && datos && <>
        {!datos.data.length && <div className="vr-vacio"><Icon name="cart" size={38}/><h3>Aún no hay ventas realizadas</h3><p>Las ventas completadas aparecerán aquí, comenzando por la más reciente.</p></div>}
        <ol className="vr-listado">{datos.data.map((venta, indice) => <li key={venta.id}>
          {(indice === 0 || dia(datos.data[indice - 1]) !== dia(venta)) && <h3 className="vr-dia">{dia(venta)}</h3>}
          <article className="vr-tarjeta"><div className="vr-tarjeta-superior"><span className="vr-estado"><Icon name="check" size={13}/>Completada</span><time dateTime={venta.cobrada_en || venta.created_at}>{fecha(venta).toLocaleTimeString('es-BO', { timeZone: 'America/La_Paz', hour: '2-digit', minute: '2-digit', hour12: false })}</time></div>
            <div className="vr-cliente"><span className="vr-avatar" aria-hidden="true"><Icon name="user" size={20}/></span><div><h4>{venta.cliente?.nombre_razon_social || 'Cliente no registrado'}</h4><span>{venta.codigo}</span></div></div>
            <div className="vr-ubicacion">{venta.caja && <span><Icon name="cash" size={14}/>{venta.caja.nombre}</span>}{venta.sucursal && <span><Icon name="building" size={14}/>{venta.sucursal.nombre}</span>}</div>
            <div className="vr-total"><span>Total de la venta</span><strong>{dinero(venta.total)}</strong></div>
            <details className="vr-detalle"><summary>Ver detalle de la venta <Icon name="chevronDown" size={16}/></summary><ul>{venta.detalles.map(detalle => <li key={detalle.id}><span><strong>{detalle.nombre_item}</strong><small>Cantidad: {Number(detalle.cantidad).toLocaleString('es-BO', { maximumFractionDigits: 3 })}</small></span><b>{dinero(detalle.total)}</b></li>)}</ul>{!venta.detalles.length && <p>No hay ítems detallados para esta venta.</p>}</details>
          </article>
        </li>)}</ol>
        {datos.last_page > 1 && <nav className="vr-paginacion" aria-label="Páginas de ventas recientes"><button type="button" disabled={pagina <= 1} onClick={() => setPagina(p => p - 1)}>Anterior</button><span>{datos.current_page} de {datos.last_page}</span><button type="button" disabled={pagina >= datos.last_page} onClick={() => setPagina(p => p + 1)}>Siguiente</button></nav>}
      </>}
    </div>
    <footer><button className="vr-historial" type="button" onClick={onVerHistorial}><Icon name="cart" size={18}/>Ver historial de ventas<Icon name="arrowRight" size={18}/></button></footer>
  </dialog>, document.body);
}
