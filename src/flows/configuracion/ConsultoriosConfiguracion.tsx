import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { apiFetch } from '@ui/auth';
import Icon from '@ui/components/Icon';
import { leerRespuesta } from '../usuarios/accesos';
import './ConsultoriosConfiguracion.css';

type Sucursal = { id: number; nombre: string; estado: string };
type Consultorio = { id: number; codigo: string; nombre: string; sucursalId: number; sucursal: string; ubicacion: string; estado: string };
type Formulario = { nombre: string; sucursalId: string; ubicacion: string };
const normalizar = (valor: string) => valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();

export function ConsultoriosConfiguracion({ sucursales, puedeGestionar, cargandoGeneral }: { sucursales: Sucursal[]; puedeGestionar: boolean; cargandoGeneral: boolean }) {
  const [consultorios, setConsultorios] = useState<Consultorio[]>([]);
  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setCargando(true); setError('');
    apiFetch('/api/v1/configuracion/consultorios', { signal: controller.signal }).then(leerRespuesta<{ data: Consultorio[] }>)
      .then(resultado => { if (!controller.signal.aborted) setConsultorios(resultado.data); })
      .catch(causa => { if (!controller.signal.aborted) setError(causa instanceof Error ? causa.message : 'No se pudieron consultar los consultorios.'); })
      .finally(() => { if (!controller.signal.aborted) setCargando(false); });
    return () => controller.abort();
  }, [revision]);
  const visibles = consultorios.filter(consultorio => normalizar(`${consultorio.nombre} ${consultorio.sucursal} ${consultorio.ubicacion}`).includes(normalizar(busqueda).trim()));
  const activas = sucursales.filter(sucursal => sucursal.estado === 'Activa');
  return <section className="configuracion-bloque consultorios-configuracion">
    <header><div><h2>Consultorios</h2><small>Espacios de atención médica vinculados a una sucursal.</small></div><b>{consultorios.length}</b></header>
    <div className="consultorios-configuracion-barra"><label><Icon name="search" size={17} /><input type="search" aria-label="Buscar consultorio" placeholder="Buscar por nombre, sucursal o ubicación" value={busqueda} onChange={evento => setBusqueda(evento.target.value)} /></label>{puedeGestionar && <button type="button" disabled={cargandoGeneral || cargando || !activas.length} onClick={() => { setMensaje(''); setAbierto(true); }}><Icon name="plus" size={16} /> Registrar consultorio</button>}</div>
    {!cargandoGeneral && puedeGestionar && !activas.length && <p>Registra una sucursal activa para crear consultorios.</p>}
    {cargando && <p role="status">Cargando consultorios…</p>}{error && <p className="consultorios-error" role="alert">{error} <button type="button" onClick={() => setRevision(actual => actual + 1)}>Reintentar</button></p>}{mensaje && <p className="consultorios-exito" role="status">{mensaje}</p>}
    <div className="consultorios-tabla-scroll"><table data-interactiva="true"><thead><tr>{['N°', 'Consultorio', 'Sucursal', 'Ubicación', 'Estado'].map(columna => <th key={columna} scope="col">{columna}</th>)}</tr></thead><tbody>{!cargando && !error && visibles.map((consultorio, indice) => <tr key={consultorio.id}><td>{indice + 1}</td><td><strong>{consultorio.nombre}</strong></td><td>{consultorio.sucursal}</td><td>{consultorio.ubicacion || 'Sin ubicación especificada'}</td><td><span className="consultorios-estado">{consultorio.estado}</span></td></tr>)}{!cargando && !error && !visibles.length && <tr><td colSpan={5} className="consultorios-vacio">{consultorios.length ? 'No hay consultorios que coincidan con la búsqueda.' : 'Aún no hay consultorios registrados.'}</td></tr>}</tbody></table></div>
    {abierto && <ModalConsultorio sucursales={activas} onCerrar={() => setAbierto(false)} onGuardar={async formulario => {
      const resultado = await leerRespuesta<{ data: Consultorio }>(await apiFetch('/api/v1/configuracion/consultorios', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...formulario, sucursalId: Number(formulario.sucursalId) }) }));
      setConsultorios(actuales => [...actuales, resultado.data].sort((a, b) => a.nombre.localeCompare(b.nombre))); setAbierto(false); setMensaje(`Consultorio «${resultado.data.nombre}» registrado correctamente.`);
    }} />}
  </section>;
}

function ModalConsultorio({ sucursales, onCerrar, onGuardar }: { sucursales: Sucursal[]; onCerrar: () => void; onGuardar: (formulario: Formulario) => Promise<void> }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [formulario, setFormulario] = useState<Formulario>({ nombre: '', sucursalId: String(sucursales[0]?.id || ''), ubicacion: '' });
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { const anterior = document.activeElement as HTMLElement | null; const overflow = document.body.style.overflow; dialogo.current?.showModal(); document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = overflow; anterior?.focus(); }; }, []);
  const cerrar = () => { if (!guardando) onCerrar(); };
  return createPortal(<dialog ref={dialogo} className="consultorio-registro-modal" aria-labelledby="consultorio-modal-titulo" onCancel={evento => { evento.preventDefault(); cerrar(); }}><form onSubmit={async evento => {
    evento.preventDefault(); if (guardando) return; setGuardando(true); setError('');
    try { await onGuardar({ ...formulario, nombre: formulario.nombre.trim(), ubicacion: formulario.ubicacion.trim() }); }
    catch (causa) { setError(causa instanceof Error ? causa.message : 'No se pudo registrar el consultorio.'); }
    finally { setGuardando(false); }
  }}><header><div><h2 id="consultorio-modal-titulo">Registrar consultorio</h2><p>Vincula el espacio de atención a su sucursal.</p></div><button type="button" aria-label="Cerrar registro de consultorio" disabled={guardando} onClick={cerrar}><Icon name="close" size={18} /></button></header>
    {error && <p className="consultorios-error" role="alert">{error}</p>}
    <fieldset disabled={guardando}><label>Nombre del consultorio<input autoFocus required maxLength={150} placeholder="Ej. Consultorio de cardiología" value={formulario.nombre} onChange={evento => setFormulario(actual => ({ ...actual, nombre: evento.target.value }))} /></label><label>Sucursal<select required value={formulario.sucursalId} onChange={evento => setFormulario(actual => ({ ...actual, sucursalId: evento.target.value }))}><option value="" disabled>Seleccionar sucursal</option>{sucursales.map(sucursal => <option key={sucursal.id} value={sucursal.id}>{sucursal.nombre}</option>)}</select></label><label>Ubicación o referencia (opcional)<input maxLength={250} placeholder="Ej. Planta baja, ala norte" value={formulario.ubicacion} onChange={evento => setFormulario(actual => ({ ...actual, ubicacion: evento.target.value }))} /></label></fieldset>
    <footer><button type="button" disabled={guardando} onClick={cerrar}>Cancelar</button><button type="submit" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar consultorio'}</button></footer>
  </form></dialog>, document.body);
}
