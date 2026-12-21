import { AvisoTemporal } from '@ui/components/AvisoTemporal';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { apiFetch } from '@ui/auth';
import Icon from '@ui/components/Icon';
import './ConfiguracionAdminAcordeon.css';

type Catalogo = 'tipos' | 'unidades' | 'categorias' | 'subcategorias' | 'clasificaciones';
type Registro = { ambito?: string; id: string; nombre: string; clave: string; activo: boolean; descripcion?: string | null; tipo_base?: string; prefijo?: string; cantidad?: number; categoria_id?: string; categoria?: { id: string; nombre: string; activo: boolean } };
type Catalogos = Record<Catalogo, Registro[]>;
const iniciales: Catalogos = { tipos: [], unidades: [], categorias: [], subcategorias: [], clasificaciones: [] };
const secciones: { catalogo: Catalogo; titulo: string; soloServicios?: boolean; ambito?: string }[] = [
  { catalogo: 'tipos', titulo: 'Tipos de productos e insumos' }, { catalogo: 'tipos', titulo: 'Tipos de servicio', soloServicios: true }, { catalogo: 'unidades', titulo: 'Unidad de medida' },
  { catalogo: 'categorias', titulo: 'Categorías de productos y servicios', ambito: 'GENERAL' }, { catalogo: 'categorias', titulo: 'Categorías de laboratorio', ambito: 'LABORATORIO' }, { catalogo: 'subcategorias', titulo: 'Subcategorías de productos e insumos' },
  { catalogo: 'clasificaciones', titulo: 'Clasificación / familia' },
];

async function respuesta<T>(response: Response): Promise<T> {
  const datos = await response.json().catch(() => null);
  if (!response.ok) {
    const errores = datos?.errors as Record<string, string[]> | undefined;
    throw new Error(errores ? Object.values(errores).flat().join(' ') : datos?.message || 'No se pudo completar la operación.');
  }
  if (!datos) throw new Error('El servidor devolvió una respuesta inválida.');
  return datos as T;
}

export function ConfiguracionAdminView({ puedeGestionar = true }: { puedeGestionar?: boolean }) {
  const [datos, setDatos] = useState<Catalogos>(iniciales);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [recarga, setRecarga] = useState(0);
  const [seccionActiva, setSeccionActiva] = useState<string | null>(null);
  const seleccionada = secciones.find(seccion => seccion.titulo === seccionActiva);
  const registrosDe = (seccion: typeof secciones[number]) => seccion.catalogo === 'tipos' ? datos.tipos.filter(registro => seccion.soloServicios ? registro.tipo_base === 'SERVICIO' : registro.tipo_base !== 'SERVICIO') : seccion.catalogo === 'categorias' ? datos.categorias.filter(registro => (registro.ambito ?? 'GENERAL') === seccion.ambito) : datos[seccion.catalogo];
  useEffect(() => {
    const controller = new AbortController();
    setCargando(true); setError('');
    apiFetch('/api/v1/inventario/configuracion', { signal: controller.signal })
      .then(respuesta<{ data: Catalogos }>).then(resultado => { if (!controller.signal.aborted) setDatos(resultado.data); })
      .catch(error => { if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'No se pudo cargar la configuración.'); })
      .finally(() => { if (!controller.signal.aborted) setCargando(false); });
    return () => controller.abort();
  }, [recarga]);
  return <section className="inventario-admin" aria-label="Configuración admin">
    {error && <div className="inventario-admin-error" role="alert">{error} <button type="button" onClick={() => setRecarga(valor => valor + 1)}>Reintentar</button></div>}
    <div className="inventario-admin-distribucion">
      <nav className="inventario-admin-menu" aria-label="Catálogos de configuración">
        <h2>Catálogos</h2>
        {secciones.map(seccion => <button key={seccion.titulo} type="button" className={seccionActiva === seccion.titulo ? 'seleccionada' : ''} aria-pressed={seccionActiva === seccion.titulo} aria-controls="inventario-admin-panel" onClick={() => setSeccionActiva(seccion.titulo)}>
          <span className="inventario-admin-menu-icono" aria-hidden="true"><Icon name={seccion.soloServicios ? 'asset' : seccion.catalogo === 'unidades' ? 'settings' : seccion.catalogo === 'tipos' ? 'package' : 'fileText'} size={19} /></span>
          <span><strong>{seccion.titulo}</strong><small>{cargando ? 'Cargando…' : registrosDe(seccion).length + (registrosDe(seccion).length === 1 ? ' registro' : ' registros')}</small></span>
        </button>)}
      </nav>
      <div id="inventario-admin-panel" className="inventario-admin-panel" role="region" aria-label={seleccionada?.titulo || 'Detalle del catálogo'}>
        {seleccionada ? <RecuadroConfiguracion key={seleccionada.titulo} {...seleccionada} registros={registrosDe(seleccionada)} categorias={datos.categorias.filter(categoria => categoria.activo && (categoria.ambito ?? 'GENERAL') === 'GENERAL')} cargando={cargando} puedeGestionar={puedeGestionar && !error} onGuardado={() => setRecarga(valor => valor + 1)} /> :
          <div className="inventario-admin-seleccionar"><Icon name="settings" size={34} /><h2>Selecciona un catálogo</h2><p>Elige una sección del menú para consultar sus registros y gestionar su configuración.</p></div>}
      </div>
    </div>
  </section>;
}

function RecuadroConfiguracion({ titulo, catalogo, soloServicios = false, ambito = "GENERAL", registros, categorias, cargando, puedeGestionar, onGuardado }: {
  titulo: string; catalogo: Catalogo; registros: Registro[]; categorias: Registro[];
  soloServicios?: boolean; ambito?: string; cargando: boolean; puedeGestionar: boolean; onGuardado: () => void;
}) {
  const [busqueda, setBusqueda] = useState('');
  const [modal, setModal] = useState<'registro' | 'estado' | null>(null);
  const [pendiente, setPendiente] = useState<Registro | null>(null);
  const [formulario, setFormulario] = useState({ nombre: '', descripcion: '', tipo_base: 'PRODUCTO', prefijo: '', categoria_id: '' });
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const primerCampo = useRef<HTMLInputElement>(null);
  const botonConfirmar = useRef<HTMLButtonElement>(null);
  const ultimoBoton = useRef<HTMLElement | null>(null);
  const esTipo = catalogo === 'tipos';
  const esSubcategoria = catalogo === 'subcategorias';
  const filtrados = registros.filter(registro => [registro.nombre, registro.descripcion || '', registro.categoria?.nombre || '', registro.activo ? 'Activo' : 'Inactivo'].join(' ').toLocaleLowerCase().includes(busqueda.toLocaleLowerCase()));
  const sinCategoria = esSubcategoria && categorias.length === 0;

  useEffect(() => {
    if (modal === 'registro') primerCampo.current?.focus();
    if (modal === 'estado') botonConfirmar.current?.focus();
  }, [modal]);

  function abrir(modo: 'registro' | 'estado', boton: HTMLElement, registro: Registro | null = null) {
    ultimoBoton.current = boton; setPendiente(registro); setError(''); setMensaje('');
    setFormulario({ nombre: '', descripcion: '', tipo_base: soloServicios ? 'SERVICIO' : 'PRODUCTO', prefijo: '', categoria_id: '' });
    setModal(modo);
  }
  function cerrar() {
    if (guardando) return;
    setModal(null); setPendiente(null); setError('');
    requestAnimationFrame(() => ultimoBoton.current?.focus());
  }
  async function guardar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (guardando) return;
    setGuardando(true); setError('');
    try {
      const cambiandoEstado = modal === 'estado' && pendiente;
      const url = '/api/v1/inventario/configuracion/' + catalogo + (cambiandoEstado ? '/' + pendiente.id : '');
      const payload = cambiandoEstado ? { activo: !pendiente.activo } : {
        nombre: formulario.nombre.trim(),
        ...(esTipo ? { descripcion: formulario.descripcion, tipo_base: formulario.tipo_base } : {}),
        ...(catalogo === 'categorias' ? { prefijo: formulario.prefijo, ambito } : {}),
        ...(esSubcategoria ? { categoria_id: formulario.categoria_id } : {}),
      };
      await respuesta(await apiFetch(url, {
        method: cambiandoEstado ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      }));
      setMensaje(cambiandoEstado ? 'El estado se actualizó correctamente.' : titulo + ' registrado correctamente.');
      if (!cambiandoEstado) setBusqueda('');
      setModal(null); setPendiente(null); onGuardado();
      requestAnimationFrame(() => ultimoBoton.current?.focus());
    } catch (error) { setError(error instanceof Error ? error.message : 'No se pudo guardar el registro.'); }
    finally { setGuardando(false); }
  }
  return <section className="inventario-admin-recuadro esta-abierto">
    <header className="inventario-admin-panel-cabecera"><div><h2>{titulo}</h2><p>{cargando ? 'Cargando registros…' : registros.length + (registros.length === 1 ? ' registro' : ' registros')}</p></div></header>
    <div className="inventario-admin-acordeon-contenido">
    <div className="inventario-admin-controles">
      <div className="inventario-admin-busqueda"><Icon name="search" size={17} /><input type="search" aria-label={'Buscar ' + titulo.toLocaleLowerCase()} value={busqueda} onChange={event => setBusqueda(event.target.value)} placeholder={'Buscar ' + titulo.toLocaleLowerCase()} /></div>
      {puedeGestionar && <button type="button" className="inventario-admin-registrar" disabled={cargando || sinCategoria} title={sinCategoria ? 'Registra primero una categoría de productos e insumos activa.' : undefined} onClick={event => abrir('registro', event.currentTarget)}>+ Registrar nuevo</button>}
    </div>
    {sinCategoria && !cargando && <p className="inventario-admin-ayuda">Registra una categoría de productos e insumos activa para añadir sus subcategorías.</p>}
    {mensaje && <AvisoTemporal mensaje={mensaje} />}
    <div className="inventario-admin-tabla-contenedor" role="region" aria-label={'Registros de ' + titulo.toLocaleLowerCase()} tabIndex={0}>
      <table className="inventario-admin-tabla-configuracion" aria-label={titulo} aria-busy={cargando}>
        <thead><tr><th>{esTipo ? 'Nombre del tipo' : 'Nombre'}</th>{esTipo && <th>Descripción</th>}{esSubcategoria && <th>Categoría</th>}<th>Estado</th>{esTipo && <th>Cantidad</th>}<th>Acciones</th></tr></thead>
        <tbody>
          {cargando ? <tr><td colSpan={esTipo ? 5 : esSubcategoria ? 4 : 3} role="status">Cargando registros…</td></tr> : filtrados.map(registro => <tr key={registro.id}>
            <td>{registro.nombre}{catalogo === 'categorias' && <small className="inventario-admin-prefijo">Prefijo: {registro.prefijo}</small>}</td>
            {esTipo && <td>{registro.descripcion || '—'}</td>}{esSubcategoria && <td>{registro.categoria?.nombre || '—'}</td>}<td>{registro.activo ? 'Activo' : 'Inactivo'}</td>{esTipo && <td>{registro.cantidad ?? 0}</td>}
            <td><button type="button" className={'inventario-admin-estado-accion ' + (registro.activo ? 'desactivar' : 'activar')} aria-label={(registro.activo ? 'Desactivar ' : 'Activar ') + registro.nombre} disabled={!puedeGestionar || guardando} onClick={event => abrir('estado', event.currentTarget, registro)}><Icon name={registro.activo ? 'close' : 'check'} size={15} />{registro.activo ? 'Desactivar' : 'Activar'}</button></td>
          </tr>)}
          {!cargando && !filtrados.length && <tr><td colSpan={esTipo ? 5 : esSubcategoria ? 4 : 3}>{busqueda ? 'No hay resultados para esta búsqueda.' : 'No hay registros.'}</td></tr>}
        </tbody>
      </table>
    </div>
    {modal && <div className="inventario-admin-modal-fondo" role="presentation" onClick={cerrar}>
      <form className="inventario-admin-modal" role="dialog" aria-modal="true" aria-labelledby={'modal-' + (soloServicios ? 'tipos-servicio' : catalogo)} onSubmit={guardar} onClick={event => event.stopPropagation()} onKeyDown={event => {
        if (event.key === 'Escape') cerrar();
        if (event.key === 'Tab') {
          const campos = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled)'));
          const primero = campos[0], ultimo = campos[campos.length - 1];
          if (event.shiftKey && document.activeElement === primero) { event.preventDefault(); ultimo?.focus(); }
          else if (!event.shiftKey && document.activeElement === ultimo) { event.preventDefault(); primero?.focus(); }
        }
      }}>
        <h3 id={'modal-' + (soloServicios ? 'tipos-servicio' : catalogo)}>{modal === 'estado' ? 'Confirmar cambio' : 'Registrar ' + titulo.toLocaleLowerCase()}</h3>
        {modal === 'estado' ? <p>¿Quieres cambiar <strong>{pendiente?.nombre}</strong> a {pendiente?.activo ? 'inactivo' : 'activo'}?</p> : <div className="inventario-admin-form-campos">
          <label>Nombre<input ref={primerCampo} required maxLength={100} disabled={guardando} value={formulario.nombre} onChange={event => setFormulario(actual => ({ ...actual, nombre: event.target.value }))} /></label>
          {esTipo && <><label>Descripción<textarea maxLength={1000} rows={3} disabled={guardando} value={formulario.descripcion} onChange={event => setFormulario(actual => ({ ...actual, descripcion: event.target.value }))} /></label>{!soloServicios && <label>Tipo de ítem<select disabled={guardando} value={formulario.tipo_base} onChange={event => setFormulario(actual => ({ ...actual, tipo_base: event.target.value }))}><option value="PRODUCTO">Producto</option><option value="INSUMO">Insumo</option></select></label>}</>}
          {catalogo === 'categorias' && <label>Prefijo de código<input required maxLength={10} pattern="[A-Za-z0-9]+" placeholder="Ej. FAR" disabled={guardando} value={formulario.prefijo} onChange={event => setFormulario(actual => ({ ...actual, prefijo: event.target.value }))} /></label>}
          {esSubcategoria && <label>Categoría de productos e insumos<select required disabled={guardando} value={formulario.categoria_id} onChange={event => setFormulario(actual => ({ ...actual, categoria_id: event.target.value }))}><option value="">Selecciona una categoría</option>{categorias.map(categoria => <option key={categoria.id} value={categoria.id}>{categoria.nombre}</option>)}</select></label>}
        </div>}
        {error && <p className="inventario-admin-error" role="alert">{error}</p>}
        <div className="inventario-admin-modal-acciones"><button ref={botonConfirmar} type="submit" disabled={guardando}>{guardando ? 'Guardando…' : modal === 'estado' ? 'Sí, confirmar' : 'Registrar'}</button><button type="button" disabled={guardando} onClick={cerrar}>Cancelar</button></div>
      </form>
    </div>}
    </div>
  </section>;
}
