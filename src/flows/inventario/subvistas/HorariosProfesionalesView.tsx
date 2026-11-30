import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { apiFetch } from '@ui/auth';
import Icon from '@ui/components/Icon';
import { leerRespuesta } from '../../usuarios/accesos';
import './HorariosProfesionalesView.css';

type Sucursal = { id: number; nombre: string };
type Consultorio = { id: number; nombre: string; sucursalId: number; ubicacion: string; estado: string };
type Turno = { dia_semana: number; hora_inicio: string; hora_fin: string; sucursal_id: number | null; consultorio_id: number | null; consultorio: string; sucursal?: string | null };
type Borrador = Turno & { clave: string };
type Medico = { id: string; nombres: string; apellidos: string; especialidades: string[]; activo: boolean; sucursales: Sucursal[]; horarios: Turno[] };
const dias = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const limpiar = (turnos: Turno[]) => turnos.map(({ dia_semana, hora_inicio, hora_fin, sucursal_id, consultorio_id }) => ({ dia_semana, hora_inicio, hora_fin, sucursal_id, consultorio_id }));
const nuevoTurno = (dia: number, sucursal: number): Borrador => ({ clave: crypto.randomUUID(), dia_semana: dia, hora_inicio: '', hora_fin: '', sucursal_id: sucursal, consultorio_id: null, consultorio: '' });
const normalizar = (texto: string) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().trim();

export function HorariosProfesionalesView({ puedeGestionar = false }: { puedeGestionar?: boolean }) {
  const [medicos, setMedicos] = useState<Medico[]>([]);
  const [buscar, setBuscar] = useState('');
  const [seleccionado, setSeleccionado] = useState<Medico | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setCargando(true); setError('');
    apiFetch('/api/v1/profesionales/horarios', { signal: controller.signal }).then(leerRespuesta<{ data: Medico[] }>)
      .then(resultado => { if (!controller.signal.aborted) setMedicos(resultado.data); })
      .catch(causa => { if (!controller.signal.aborted) setError(causa instanceof Error ? causa.message : 'No se pudieron cargar los médicos.'); })
      .finally(() => { if (!controller.signal.aborted) setCargando(false); });
    return () => controller.abort();
  }, [revision]);
  const palabras = normalizar(buscar).split(/\s+/).filter(Boolean);
  const visibles = medicos.filter(medico => palabras.every(palabra => normalizar(`${medico.nombres} ${medico.apellidos} ${medico.especialidades.join(' ')}`).includes(palabra)));
  return <section className="horarios-profesionales" aria-label="Horarios de atención por médico">
    <div className="horarios-lista-barra"><label><Icon name="search" size={18} /><input type="search" aria-label="Buscar doctor" placeholder="Escribe el nombre, apellido o especialidad del doctor" value={buscar} onChange={evento => setBuscar(evento.target.value)} /></label><span role="status">{cargando ? 'Cargando…' : `${visibles.length} ${visibles.length === 1 ? 'médico' : 'médicos'}`}</span><button type="button" disabled={cargando} onClick={() => { setMensaje(''); setRevision(actual => actual + 1); }}>Actualizar</button></div>
    {error && <p className="horarios-profesionales-error" role="alert">{error}</p>}{mensaje && <p className="horarios-profesionales-exito" role="status">{mensaje}</p>}
    {!cargando && !error && <div className="horarios-doctores-lista">{visibles.map(medico => <article className="horarios-doctor-fila" key={medico.id}>
      <span className="horarios-doctor-icono" aria-hidden="true"><Icon name="user" size={22} /></span>
      <div className="horarios-doctor-identidad"><h3>{medico.nombres} {medico.apellidos}</h3><p>{medico.especialidades.join(' · ') || 'Sin especialidad registrada'}</p>{!medico.activo && <small>Médico inactivo</small>}</div>
      <div className="horarios-doctor-resumen"><span className={medico.horarios.length ? 'con-horario' : ''}>{medico.horarios.length ? `${new Set(medico.horarios.map(turno => turno.dia_semana)).size} días · ${medico.horarios.length} intervalos` : 'Sin horario registrado'}</span><small>{medico.sucursales.map(sucursal => sucursal.nombre).join(' · ') || 'Sin sucursales asignadas'}</small></div>
      <button className="horarios-profesionales-guardar" type="button" aria-label={`${puedeGestionar && medico.activo ? medico.horarios.length ? 'Editar horario' : 'Registrar horario' : 'Ver horario'} de ${medico.nombres} ${medico.apellidos}`} onClick={() => { setMensaje(''); setSeleccionado(medico); }}><Icon name="calendar" size={16} />{puedeGestionar && medico.activo ? medico.horarios.length ? 'Editar horario' : 'Registrar horario' : 'Ver horario'}</button>
    </article>)}{!visibles.length && <p className="horarios-lista-vacia">{medicos.length ? 'No se encontraron doctores con esa búsqueda.' : 'No hay médicos registrados. Asigna primero un perfil Médico/a en «Médicos y profesionales».'}</p>}</div>}
    {seleccionado && <ModalHorario medico={seleccionado} puedeGestionar={puedeGestionar} onCerrar={() => setSeleccionado(null)} onGuardado={horarios => { setMedicos(actuales => actuales.map(medico => medico.id === seleccionado.id ? { ...medico, horarios } : medico)); setSeleccionado(null); setMensaje(`Horario de ${seleccionado.nombres} ${seleccionado.apellidos} guardado correctamente.`); }} />}
  </section>;
}

function ModalHorario({ medico, puedeGestionar, onCerrar, onGuardado }: { medico: Medico; puedeGestionar: boolean; onCerrar: () => void; onGuardado: (horarios: Turno[]) => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [turnos, setTurnos] = useState<Borrador[]>(() => medico.horarios.map(turno => ({ ...turno, clave: crypto.randomUUID() })));
  const [guardando, setGuardando] = useState(false);
  const [sucursalId, setSucursalId] = useState<number | null>(() => medico.sucursales.length === 1 ? medico.sucursales[0].id : null);
  const [consultorios, setConsultorios] = useState<Consultorio[]>([]);
  const [cargandoConsultorios, setCargandoConsultorios] = useState(true);
  const [errorCatalogo, setErrorCatalogo] = useState('');
  const [error, setError] = useState('');
  const editable = puedeGestionar && medico.activo && !guardando;
  const deSucursal = turnos.filter(turno => turno.sucursal_id === sucursalId && sucursalId !== null);
  const pendientes = turnos.filter(turno => !medico.sucursales.some(sucursal => sucursal.id === turno.sucursal_id));
  const consultoriosSede = consultorios.filter(consultorio => consultorio.sucursalId === sucursalId && consultorio.estado === 'Activo');
  const puedeEditarSede = editable && sucursalId !== null && !cargandoConsultorios && !errorCatalogo;
  const modificado = JSON.stringify(limpiar(turnos)) !== JSON.stringify(limpiar(medico.horarios));
  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null; const overflow = document.body.style.overflow;
    dialogo.current?.showModal(); document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = overflow; anterior?.focus(); };
  }, []);
  useEffect(() => { const controller = new AbortController(); apiFetch('/api/v1/configuracion/consultorios', { signal: controller.signal }).then(leerRespuesta<{ data: Consultorio[] }>).then(resultado => { if (!controller.signal.aborted) setConsultorios(resultado.data); }).catch(causa => { if (!controller.signal.aborted) setErrorCatalogo(causa instanceof Error ? causa.message : 'No se pudieron cargar los consultorios.'); }).finally(() => { if (!controller.signal.aborted) setCargandoConsultorios(false); }); return () => controller.abort(); }, []);
  const cerrar = () => { if (!guardando && (!modificado || window.confirm('¿Descartar los cambios de horario sin guardar?'))) onCerrar(); };
  const cambiar = (clave: string, campo: 'hora_inicio' | 'hora_fin', valor: string) => { setTurnos(actuales => actuales.map(turno => turno.clave === clave ? { ...turno, [campo]: valor } : turno)); setError(''); };
  const guardar = async () => {
    if (!editable) return;
    if (turnos.some(turno => !turno.sucursal_id || !turno.consultorio_id)) { setError('Asigna sucursal y un consultorio registrado a cada intervalo.'); return; }
    for (let dia = 1; dia <= 7; dia++) {
      const franjas = turnos.filter(turno => turno.dia_semana === dia).sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));
      if (franjas.some(turno => !turno.hora_inicio || !turno.hora_fin || turno.hora_inicio >= turno.hora_fin)) { setError(`${dias[dia - 1]}: completa los intervalos con una hora de fin posterior al inicio.`); return; }
      if (franjas.some((turno, indice) => indice > 0 && turno.hora_inicio < franjas[indice - 1].hora_fin)) { setError(`${dias[dia - 1]}: los intervalos no pueden superponerse, aunque sean en distintas sucursales.`); return; }
    }
    setGuardando(true); setError('');
    try {
      const resultado = await leerRespuesta<{ data: Turno[] }>(await apiFetch(`/api/v1/profesionales/${medico.id}/horarios`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ horarios: limpiar(turnos) }) }));
      onGuardado(resultado.data);
    } catch (causa) { setError(causa instanceof Error ? causa.message : 'No se pudo guardar el horario.'); }
    finally { setGuardando(false); }
  };
  const dia = (nombre: string, numero: number) => {
    const intervalos = deSucursal.filter(turno => turno.dia_semana === numero); const activo = intervalos.length > 0;
    const filas = activo ? intervalos : [{ clave: `inactivo-${numero}`, dia_semana: numero, hora_inicio: '', hora_fin: '', sucursal_id: sucursalId, consultorio_id: null, consultorio: '' }];
    return <section key={numero} className={`horarios-modal-dia ${activo ? 'habilitado' : ''}`} aria-label={nombre}>
      <label className="horarios-dia-activar"><input type="checkbox" checked={activo} disabled={!puedeEditarSede || !consultoriosSede.length} aria-label={`Atiende el ${nombre}`} onChange={evento => { setTurnos(actuales => evento.target.checked ? [...actuales, nuevoTurno(numero, sucursalId!)] : actuales.filter(turno => turno.dia_semana !== numero || turno.sucursal_id !== sucursalId)); setError(''); }} /><strong>{nombre}</strong><span>{activo ? 'Atiende' : 'Sin atención'}</span></label>
      <fieldset disabled={!puedeEditarSede || !activo}><legend className="horarios-profesionales-lector">Intervalos del {nombre}</legend>
        {filas.map((turno, indice) => <div className="horarios-modal-intervalo" key={turno.clave}><label>Desde<input type="time" step="60" required aria-label={`${nombre}, intervalo ${indice + 1}, desde`} value={turno.hora_inicio} onChange={evento => cambiar(turno.clave, 'hora_inicio', evento.target.value)} /></label><label>Hasta<input type="time" step="60" required aria-label={`${nombre}, intervalo ${indice + 1}, hasta`} value={turno.hora_fin} onChange={evento => cambiar(turno.clave, 'hora_fin', evento.target.value)} /></label><label>Consultorio<BuscadorHorario etiqueta={`${nombre}, intervalo ${indice + 1}, consultorio`} valor={turno.consultorio_id} opciones={consultoriosSede.map(item => ({ id: item.id, nombre: item.nombre, detalle: item.ubicacion }))} deshabilitado={!puedeEditarSede || !activo} alCambiar={id => { setTurnos(actuales => actuales.map(item => item.clave === turno.clave ? { ...item, consultorio_id: id, consultorio: consultoriosSede.find(opcion => opcion.id === id)?.nombre || '' } : item)); setError(''); }} /></label>{puedeGestionar && <button type="button" aria-label={`Quitar intervalo ${indice + 1} del ${nombre}`} onClick={() => { setTurnos(actuales => actuales.filter(item => item.clave !== turno.clave)); setError(''); }}><Icon name="trash" size={15} /></button>}</div>)}
        {puedeGestionar && <button type="button" className="horarios-anadir-intervalo" disabled={turnos.length >= 70} onClick={() => { setTurnos(actuales => [...actuales, nuevoTurno(numero, sucursalId!)]); setError(''); }}><Icon name="plus" size={14} /> Añadir intervalo</button>}
      </fieldset>
    </section>;
  };
  return createPortal(<dialog className="horarios-registro-modal horarios-profesionales" ref={dialogo} aria-labelledby="horarios-modal-titulo" onCancel={evento => { evento.preventDefault(); cerrar(); }}>
    <form onSubmit={evento => { evento.preventDefault(); void guardar(); }}><header className="horarios-modal-cabecera"><span className="horarios-doctor-icono"><Icon name="calendar" size={23} /></span><div><h2 id="horarios-modal-titulo">{editable ? medico.horarios.length ? 'Editar horario' : 'Registrar horario' : 'Horario de atención'}</h2><p>{medico.nombres} {medico.apellidos} · {medico.especialidades.join(' · ')}</p></div><button type="button" aria-label="Cerrar horarios" disabled={guardando} onClick={cerrar}><Icon name="close" size={18} /></button></header>
    <div className="horarios-modal-contenido"><div className="horarios-sede"><label>Sucursal de atención<BuscadorHorario etiqueta="Buscar sucursal de atención" valor={sucursalId} opciones={medico.sucursales} deshabilitado={guardando} alCambiar={id => { setSucursalId(id); setError(''); }} /></label><small>Selecciona primero la sucursal. Sus horarios se conservan al cambiar de sede.</small></div>{!medico.sucursales.length && <p role="status">El médico no tiene sucursales activas asignadas. Asígnalas en Usuarios → Editar usuario.</p>}{cargandoConsultorios && <p role="status">Cargando consultorios…</p>}{errorCatalogo && <p role="alert">{errorCatalogo}</p>}{sucursalId && !cargandoConsultorios && !consultoriosSede.length && <p>No hay consultorios activos en esta sucursal. Regístralos en Configuración general → Consultorios.</p>}{pendientes.length > 0 && <div className="horarios-profesionales-error"><p>{pendientes.length} intervalos anteriores no tienen una sucursal activa asignada. Se conservan hasta que los asignes.</p><button type="button" disabled={!puedeEditarSede} onClick={() => setTurnos(actuales => actuales.map(turno => !medico.sucursales.some(sucursal => sucursal.id === turno.sucursal_id) ? { ...turno, sucursal_id: sucursalId, consultorio_id: null } : turno))}>Asignar pendientes a esta sucursal</button></div>}<p className="horarios-modal-indicacion">Activa los días de atención y añade uno o varios intervalos. Horario semanal · Hora de Bolivia.</p>{error && <p className="horarios-profesionales-error" role="alert">{error}</p>}
      {dias.slice(0, 5).map((nombre, indice) => dia(nombre, indice + 1))}
      <details className="horarios-fin-semana" open={deSucursal.some(turno => turno.dia_semana > 5) || undefined}><summary>Fin de semana (opcional)</summary>{dia(dias[5], 6)}{dia(dias[6], 7)}</details>
    </div><footer className="horarios-modal-pie"><span>{deSucursal.length} intervalos en esta sede · {turnos.length} en total</span><div><button type="button" disabled={guardando} onClick={cerrar}>Cancelar</button>{puedeGestionar && medico.activo && <button className="horarios-profesionales-guardar" type="submit" disabled={guardando || !modificado}>{guardando ? 'Guardando…' : 'Guardar horario'}</button>}</div></footer></form>
  </dialog>, document.body);
}
type OpcionHorario = { id: number; nombre: string; detalle?: string };
function BuscadorHorario({ etiqueta, valor, opciones, deshabilitado = false, alCambiar }: { etiqueta: string; valor: number | null; opciones: OpcionHorario[]; deshabilitado?: boolean; alCambiar: (id: number | null) => void }) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState('');
  const [indice, setIndice] = useState(0);
  const listaId = useId();
  const elegido = opciones.find(opcion => opcion.id === valor);
  const resultados = opciones.filter(opcion => normalizar(`${opcion.nombre} ${opcion.detalle || ''}`).includes(normalizar(texto)));
  const escoger = (opcion: OpcionHorario) => { alCambiar(opcion.id); setAbierto(false); setTexto(''); setIndice(0); };
  return <div className="horarios-buscador" onBlur={evento => { if (!evento.currentTarget.contains(evento.relatedTarget as Node)) setAbierto(false); }}>
    <div className="horarios-buscador-control"><input type="text" role="combobox" aria-label={etiqueta} aria-expanded={abierto && !deshabilitado} aria-controls={listaId} aria-autocomplete="list" aria-activedescendant={abierto && resultados[indice] ? `${listaId}-${indice}` : undefined} autoComplete="off" disabled={deshabilitado} placeholder="Escribe para buscar…" value={abierto ? texto : elegido?.nombre || ''} onFocus={() => { setTexto(''); setAbierto(true); setIndice(0); }} onChange={evento => { setTexto(evento.target.value); setIndice(0); setAbierto(true); alCambiar(null); }} onKeyDown={evento => {
      if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') { evento.preventDefault(); setAbierto(true); setIndice(actual => Math.max(0, Math.min(resultados.length - 1, actual + (evento.key === 'ArrowDown' ? 1 : -1)))); }
      if (evento.key === 'Enter') { evento.preventDefault(); if (abierto && resultados[indice]) escoger(resultados[indice]); }
      if (evento.key === 'Escape' && abierto) { evento.preventDefault(); evento.stopPropagation(); setAbierto(false); }
    }} /><Icon name="search" size={15} /></div>
    {abierto && !deshabilitado && <div className="horarios-buscador-resultados" role="listbox" id={listaId} aria-label={`Resultados de ${etiqueta}`}>
      {resultados.map((opcion, posicion) => <button key={opcion.id} id={`${listaId}-${posicion}`} type="button" role="option" aria-selected={indice === posicion} onMouseDown={evento => evento.preventDefault()} onClick={() => escoger(opcion)}><strong>{opcion.nombre}</strong>{opcion.detalle && <small>{opcion.detalle}</small>}</button>)}
      {!resultados.length && <p>No hay resultados disponibles.</p>}
    </div>}
  </div>;
}