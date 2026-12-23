import { EstadoVencimiento } from "../../../ui/components/EstadoVencimiento";
import { VencimientoMedicamento } from "../../../ui/components/VencimientoMedicamento";
import { claseVencimiento, fechaVencimientoVisible } from "../../../ui/components/semaforoMedicamentos";
import { apiFetch } from '@ui/auth';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from '@ui/components/Icon';
import PaginacionTabla from '@ui/components/PaginacionTabla';
import { leerRespuesta } from '../../usuarios/accesos';
import '../InventarioView.css';

type Lote = {
  id: string; itemId: number; loteId: number; codigo: string; nombre: string;
  generico: string; codigoGenerico: string; tipo: string; categoria: string; subcategoria: string;
  unidad: string; presentacion: string; marca: string; lote: string; fecha: string;
  almacenId: number | null; almacen: string; sucursalId: number | null; sucursal: string;
  disponible: number; costoUnitario: string | null; vence: string;
  ubicacion: string | null;
  precio1: string; precio2: string; precio3: string;
};
type Campo = 'codigo' | 'nombre' | 'lote' | 'disponible' | 'almacen' | 'vence';
const columnas: { texto: string; campo: Campo }[] = [
  { texto: 'Código', campo: 'codigo' }, { texto: 'Ítem', campo: 'nombre' },
  { texto: 'Almacén / Sucursal', campo: 'almacen' },
  { texto: 'Lote', campo: 'lote' }, { texto: 'Stock', campo: 'disponible' },
  { texto: 'Vencimiento', campo: 'vence' },
];
const clave = (id: number | null) => id === null ? 'sin-asignar' : String(id);
const textoBusqueda = (texto: string) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');
const cantidad = (valor: number) => valor.toLocaleString('es-BO', { maximumFractionDigits: 3 });
const sumar = (lotes: Lote[]) => Number(lotes.reduce((total, lote) => total + lote.disponible, 0).toFixed(3));
const dinero = (valor: string | null, decimales = 2) => valor === null ? 'Sin costo registrado' : 'Bs ' + Number(valor).toLocaleString('es-BO', { minimumFractionDigits: decimales, maximumFractionDigits: decimales });

export function LotesStock({ puedeEditarUbicacion = false, onReportes }: { puedeEditarUbicacion?: boolean; onReportes?: () => void }) {
  const [lotes, setLotes] = useState<Lote[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [recarga, setRecarga] = useState(0);
  const [busqueda, setBusqueda] = useState('');
  const [sucursal, setSucursal] = useState('todas');
  const [almacen, setAlmacen] = useState('todos');
  const [filas, setFilas] = useState(20);
  const [pagina, setPagina] = useState(1);
  const [orden, setOrden] = useState<Campo>('nombre');
  const [direccion, setDireccion] = useState<'asc' | 'desc'>('asc');
  const [detalle, setDetalle] = useState<Lote | null>(null);
  const [expandido, setExpandido] = useState<string | null>(null);
  const [almacenDetalle, setAlmacenDetalle] = useState('todos');
  const [ubicaciones, setUbicaciones] = useState<Record<string, string>>({});
  const [guardandoUbicacion, setGuardandoUbicacion] = useState(false);
  const [errorUbicacion, setErrorUbicacion] = useState('');
  const dialogo = useRef<HTMLElement>(null);
  const origen = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setCargando(true); setError('');
    apiFetch('/api/v1/stock/lotes', { signal: controller.signal }).then(leerRespuesta<{ data: Lote[] }>).then(respuesta => setLotes(respuesta.data))
      .catch(error => { if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'No se pudo consultar el stock.'); })
      .finally(() => { if (!controller.signal.aborted) setCargando(false); });
    const actualizar = () => setRecarga(valor => valor + 1);
    window.addEventListener('contable-stock-actualizado', actualizar);
    return () => { controller.abort(); window.removeEventListener('contable-stock-actualizado', actualizar); };
  }, [recarga]);
  useEffect(() => {
    if (!detalle) return;
    dialogo.current?.querySelector<HTMLElement>('button')?.focus();
    const cerrarConEscape = (evento: KeyboardEvent) => {
      if (evento.key !== 'Escape') return;
      evento.preventDefault();
      setDetalle(null);
      requestAnimationFrame(() => origen.current?.focus());
    };
    window.addEventListener('keydown', cerrarConEscape);
    const contenedor = document.querySelector('.sistema-contable') || document.body;
    const hermanos = Array.from(contenedor.children).filter((elemento): elemento is HTMLElement => elemento instanceof HTMLElement && !elemento.contains(dialogo.current));
    const estados = hermanos.map(elemento => elemento.inert);
    hermanos.forEach(elemento => { elemento.inert = true; });
    const scroll = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', cerrarConEscape); hermanos.forEach((elemento, indice) => { elemento.inert = estados[indice]; }); document.body.style.overflow = scroll; };
  }, [!!detalle]);

  const sucursales = useMemo(() => Array.from(new Map(lotes.map(lote => [clave(lote.sucursalId), lote.sucursal])).entries()).sort((a, b) => a[1].localeCompare(b[1], 'es')), [lotes]);
  const almacenes = useMemo(() => Array.from(new Map(lotes.filter(lote => sucursal === 'todas' || clave(lote.sucursalId) === sucursal).map(lote => [clave(lote.almacenId), { nombre: lote.almacen, sucursal: lote.sucursal }])).entries()).sort((a, b) => a[1].nombre.localeCompare(b[1].nombre, 'es')), [lotes, sucursal]);
  const visibles = useMemo(() => {
    const texto = textoBusqueda(busqueda.trim());
    return lotes.filter(lote => (sucursal === 'todas' || clave(lote.sucursalId) === sucursal) && (almacen === 'todos' || clave(lote.almacenId) === almacen) &&
      (!texto || textoBusqueda([lote.codigo, lote.nombre, lote.generico, lote.codigoGenerico, lote.marca, lote.lote, lote.almacen, lote.sucursal, lote.presentacion].join(' ')).includes(texto)))
      .sort((a, b) => {
        const comparacion = orden === 'disponible' ? a.disponible - b.disponible : String(a[orden]).localeCompare(String(b[orden]), 'es', { numeric: true });
        return (comparacion || a.id.localeCompare(b.id)) * (direccion === 'asc' ? 1 : -1);
      });
  }, [lotes, sucursal, almacen, busqueda, orden, direccion]);
  const totalPaginas = Math.max(1, Math.ceil(visibles.length / filas));
  const paginaActual = Math.min(pagina, totalPaginas);
  const lotesPagina = visibles.slice((paginaActual - 1) * filas, paginaActual * filas);
  const filasDetalle = detalle ? lotes.filter(lote => lote.itemId === detalle.itemId) : [];
  const almacenesDetalle = Array.from(new Map(filasDetalle.map(lote => [clave(lote.almacenId), lote])).entries());
  const detalleFiltrado = filasDetalle.filter(lote => almacenDetalle === 'todos' || clave(lote.almacenId) === almacenDetalle);
  const gruposDetalle = Array.from(new Map(detalleFiltrado.map(lote => [clave(lote.sucursalId), lote.sucursal])).entries()).map(([id, nombre]) => ({ id, nombre, lotes: detalleFiltrado.filter(lote => clave(lote.sucursalId) === id) }));
  const sinIngresos = lotes.filter(lote => lote.almacenId === null).length;
  const cerrar = () => { setDetalle(null); requestAnimationFrame(() => origen.current?.focus()); };
  const guardarUbicacion = async (almacenId: number, valor: string) => {
    const ubicacion = valor.trim();
    if (!detalle || !ubicacion) return;
    setGuardandoUbicacion(true); setErrorUbicacion('');
    try {
      const respuesta = await apiFetch(`/api/v1/inventario/items/${detalle.itemId}/ubicacion`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ almacen_id: almacenId, ubicacion }) });
      await leerRespuesta(respuesta);
      setLotes(actuales => actuales.map(lote => lote.itemId === detalle.itemId && lote.almacenId === almacenId ? { ...lote, ubicacion } : lote));
      setUbicaciones(actuales => ({ ...actuales, [String(almacenId)]: ubicacion }));
    } catch (error) { setErrorUbicacion(error instanceof Error ? error.message : 'No se pudo guardar la ubicación.'); }
    finally { setGuardandoUbicacion(false); }
  };

  return <section className="stock-lotes stock-general-real">
    <div className="stock-lotes-filtros"><label className="stock-lotes-busqueda"><span>Buscar ítem</span><span className="stock-campo-busqueda"><Icon name="search" size={18} aria-hidden="true" /><input type="search" aria-label="Buscar ítem, marca, lote o almacén" placeholder="Nombre, código, marca, lote o almacén…" value={busqueda} onChange={evento => { setBusqueda(evento.target.value); setPagina(1); }} /></span></label>
      <label><span>Sucursal</span><select aria-label="Filtrar por sucursal" value={sucursal} onChange={evento => { setSucursal(evento.target.value); setAlmacen('todos'); setPagina(1); }}><option value="todas">Todas las sucursales</option>{sucursales.map(([id, nombre]) => <option key={id} value={id}>{nombre}</option>)}</select></label>
      <label><span>Almacén</span><select aria-label="Filtrar por almacén" value={almacen} onChange={evento => { setAlmacen(evento.target.value); setPagina(1); }}><option value="todos">Todos los almacenes</option>{almacenes.map(([id, datos]) => <option key={id} value={id}>{datos.nombre}{id !== 'sin-asignar' && sucursal === 'todas' ? ' · ' + datos.sucursal : ''}</option>)}</select></label>
      <div className="stock-lotes-acciones">
        <button className="stock-actualizar" type="button" disabled={cargando} onClick={() => setRecarga(valor => valor + 1)}>{cargando ? 'Actualizando…' : 'Actualizar'}</button>
        {onReportes && <button className="stock-reporte-items" type="button" aria-haspopup="dialog" onClick={onReportes}><Icon name="fileText" size={16} /> Reporte de ítems</button>}
      </div>
    </div>
    {error && <p className="stock-lotes-error" role="alert">{error} <button type="button" onClick={() => setRecarga(valor => valor + 1)}>Reintentar</button></p>}
    {!cargando && !error && sinIngresos > 0 && <p className="stock-general-aviso" role="status">{sinIngresos} {sinIngresos === 1 ? 'lote todavía no tiene un ingreso registrado' : 'lotes todavía no tienen ingresos registrados'}. Su stock es cero hasta registrar la compra y asignar el almacén.</p>}
    <div className="stock-lotes-tabla" role="region" aria-label="Tabla de existencias" tabIndex={0} aria-busy={cargando}>
      <table data-interactiva="true">
        <thead><tr>{columnas.map(columna => (
          <th key={columna.campo} scope="col" aria-sort={orden === columna.campo ? direccion === 'asc' ? 'ascending' : 'descending' : 'none'}>
            <button type="button" className="stock-orden" onClick={() => {
              setOrden(columna.campo);
              setDireccion(orden === columna.campo && direccion === 'asc' ? 'desc' : 'asc');
              setPagina(1);
            }}>{columna.texto}<span aria-hidden="true">{orden === columna.campo ? direccion === 'asc' ? '↑' : '↓' : '↕'}</span></button>
          </th>
        ))}<th scope="col">Detalle</th></tr></thead>
        <tbody>{lotesPagina.map(lote => (
          <Fragment key={lote.id}>
            <tr className={claseVencimiento(lote.vence)}>
              <td className="stock-lote-codigo">{lote.codigo}</td>
              <td className="stock-lote-nombre">{lote.nombre}</td>
              <td>{lote.almacen}<small>{lote.sucursalId !== null ? lote.sucursal : ''}</small></td>
              <td>{lote.lote}</td>
              <td className="stock-cantidad-celda"><strong>{cantidad(lote.disponible)}</strong><small>{lote.unidad}</small></td>
              <td><EstadoVencimiento fecha={lote.vence} />{lote.vence && <small>{fechaVencimientoVisible(lote.vence)}</small>}</td>
              <td><button className="stock-lote-detalle stock-detalle-toggle" type="button" aria-label={'Detalle de ' + lote.nombre + ', lote ' + lote.lote} aria-expanded={expandido === lote.id} onClick={() => setExpandido(actual => actual === lote.id ? null : lote.id)}>{expandido === lote.id ? '−' : '+'}</button></td>
            </tr>
            {expandido === lote.id && <tr className="stock-detalle-fila"><td colSpan={columnas.length + 1}>
              <dl className="stock-general-datos">
                <div><dt>Producto base</dt><dd>{lote.generico} · {lote.codigoGenerico}</dd></div>
                <div><dt>Tipo</dt><dd>{lote.tipo}</dd></div>
                <div><dt>Categoría</dt><dd>{lote.categoria}</dd></div>
                <div><dt>Subcategoría</dt><dd>{lote.subcategoria}</dd></div>
                <div><dt>Presentación</dt><dd>{lote.presentacion}</dd></div>
                <div><dt>Marca</dt><dd>{lote.marca}</dd></div>
              </dl>
              <button className="stock-lote-detalle" type="button" onClick={evento => {
                origen.current = evento.currentTarget;
                setDetalle(lote);
                setAlmacenDetalle(clave(lote.almacenId));
              }}><Icon name="eye" size={15} /> Ver existencias y ubicación</button>
            </td></tr>}
          </Fragment>
        ))}</tbody>
      </table>
      {cargando && <p className="stock-lotes-vacio" role="status">Consultando existencias…</p>}
      {!cargando && !error && !visibles.length && <div className="stock-lotes-vacio" role="status"><Icon name="package" size={24}/><div><strong>{lotes.length ? 'No hay coincidencias' : 'No hay lotes registrados'}</strong><p>{lotes.length ? 'Cambia la búsqueda o los filtros para consultar otras existencias.' : 'Registra los lotes en Ítems general. Las cantidades aparecerán al registrar los ingresos de compra.'}</p></div></div>}
    </div>
    <PaginacionTabla total={visibles.length} filas={filas} pagina={paginaActual} totalPaginas={totalPaginas} onFilas={valor => { setFilas(valor); setPagina(1); }} onPagina={setPagina}/>
    {detalle && createPortal(<div className="stock-lote-detalle-fondo stock-general-detalle-fondo"><section ref={dialogo} className="stock-lote-detalle-modal stock-general-detalle" role="dialog" aria-modal="true" aria-labelledby="stock-lote-detalle-titulo" onKeyDown={evento => {
      if (evento.key === 'Escape') { evento.preventDefault(); evento.stopPropagation(); cerrar(); }
      if (evento.key === 'Tab') {
        const elementos = dialogo.current?.querySelectorAll<HTMLElement>('button:enabled, select:enabled, summary');
        if (!elementos?.length) return;
        const primero = elementos[0], ultimo = elementos[elementos.length - 1];
        if (evento.shiftKey && document.activeElement === primero) { evento.preventDefault(); ultimo.focus(); }
        if (!evento.shiftKey && document.activeElement === ultimo) { evento.preventDefault(); primero.focus(); }
      }
    }}><header><div><small>{detalle.codigo} · {detalle.codigoGenerico}</small><h3 id="stock-lote-detalle-titulo">{detalle.nombre}</h3><p>{detalle.generico} · {detalle.marca}</p></div><button type="button" onClick={cerrar} aria-label="Cerrar detalle"><Icon name="close" size={18}/></button></header>
      <div className="stock-general-detalle-cuerpo"><dl className="stock-general-datos"><div><dt>Lote seleccionado</dt><dd>{detalle.lote}</dd></div><div><dt>Vencimiento</dt><dd><VencimientoMedicamento fecha={detalle.vence} /></dd></div><div><dt>Presentación</dt><dd>{detalle.presentacion}</dd></div><div><dt>Unidad de medida</dt><dd>{detalle.unidad}</dd></div><div><dt>Almacén del lote</dt><dd>{detalle.almacen}</dd></div><div><dt>Sucursal del lote</dt><dd>{detalle.sucursal}</dd></div><div><dt>Stock de este lote en el almacén</dt><dd>{cantidad(detalle.disponible)}</dd></div><div><dt>Costo unitario registrado</dt><dd>{dinero(detalle.costoUnitario, 4)}</dd></div><div><dt>Fecha de ingreso</dt><dd>{detalle.fecha || 'Sin ingreso registrado'}</dd></div><div><dt>Categoría</dt><dd>{detalle.categoria} / {detalle.subcategoria}</dd></div></dl>
      <div className="stock-general-precios">{[detalle.precio1, detalle.precio2, detalle.precio3].map((precio, indice) => <div key={indice}><small>Precio {indice + 1} del lote</small><strong>{dinero(precio)}</strong></div>)}</div>
      <section className="stock-general-distribucion"><h4>Existencias del ítem en todos sus lotes</h4><label>Consultar almacén<select aria-label="Consultar almacén en el detalle" value={almacenDetalle} onChange={evento => setAlmacenDetalle(evento.target.value)}><option value="todos">Todos los almacenes</option>{almacenesDetalle.map(([id, lote]) => <option key={id} value={id}>{lote.almacen}{lote.sucursalId !== null ? ' · ' + lote.sucursal : ''}</option>)}</select></label><p className="stock-general-total">Stock total del ítem: <strong>{cantidad(sumar(detalleFiltrado))}</strong></p>
        {Array.from(new Map(detalleFiltrado.filter(lote => lote.almacenId !== null).map(lote => [lote.almacenId, lote])).values()).map(lote => {
          const idAlmacen = lote.almacenId!;
          const textoUbicacion = ubicaciones[String(idAlmacen)] ?? lote.ubicacion ?? '';
          return <div className="stock-general-total" key={'ubicacion-' + idAlmacen}>
            {puedeEditarUbicacion ? <>
              <label>Ubicación en {lote.almacen}{lote.sucursal ? ' · ' + lote.sucursal : ''}<input aria-label={'Ubicación en ' + lote.almacen} value={textoUbicacion} placeholder="Ej.: Estante 2" onChange={evento => setUbicaciones(actuales => ({ ...actuales, [String(idAlmacen)]: evento.target.value }))} /></label>
              <button type="button" disabled={guardandoUbicacion || !textoUbicacion.trim()} onClick={() => guardarUbicacion(idAlmacen, textoUbicacion)}>{guardandoUbicacion ? 'Guardando…' : 'Guardar ubicación'}</button>
            </> : <p>Ubicación en {lote.almacen}{lote.sucursal ? ' · ' + lote.sucursal : ''}: <strong>{textoUbicacion || 'Sin ubicación registrada'}</strong></p>}
            {errorUbicacion && <p role="alert">{errorUbicacion}</p>}
          </div>;
        })}
        {gruposDetalle.map(grupo => <details key={grupo.id} open><summary>{grupo.nombre} <strong>{cantidad(sumar(grupo.lotes))}</strong></summary><div className="stock-general-desglose"><table data-interactiva="true"><thead><tr><th>Almacén</th><th>Lote</th><th>Stock</th><th>Vence</th><th>Estado vencimiento</th></tr></thead><tbody>{grupo.lotes.map(lote => <tr key={lote.id} className={claseVencimiento(lote.vence)}><td>{lote.almacen}</td><td>{lote.lote}</td><td>{cantidad(lote.disponible)}</td><td>{fechaVencimientoVisible(lote.vence)}</td><td><EstadoVencimiento fecha={lote.vence} /></td></tr>)}</tbody></table></div></details>)}
      </section></div><footer><button type="button" onClick={cerrar}>Cerrar</button></footer></section></div>, document.querySelector('.sistema-contable') || document.body)}
  </section>;
}
