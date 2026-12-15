import { EstadoVencimiento } from "../../ui/components/EstadoVencimiento";
import { claseVencimiento } from "../../ui/components/semaforoMedicamentos";
﻿import { apiFetch } from '@ui/auth';
import { useEffect, useMemo, useState } from 'react';
import Icon from '@ui/components/Icon';
import { leerRespuesta } from '../usuarios/accesos';
import { fechaConsultaVencimientos, revisarVencimientos, type LoteVencimiento } from './vencimientos';
import './ControlesVencimientoView.css';

type Filtro = 'todos' | 'vencidos' | 'proximos';
const fechaVisible = (fecha: string) => new Date(`${fecha}T12:00:00Z`).toLocaleDateString('es-BO', { timeZone: 'UTC' });

export function ControlesVencimientoView() {
  const [lotes, setLotes] = useState<LoteVencimiento[]>([]);
  const [filtro, setFiltro] = useState<Filtro>('proximos');
  const [plazo, setPlazo] = useState(30);
  const [almacen, setAlmacen] = useState('todos');
  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [recarga, setRecarga] = useState(0);
  const [consulta, setConsulta] = useState('');
  useEffect(() => {
    const demora = window.setTimeout(() => setConsulta(busqueda.trim()), 300);
    return () => window.clearTimeout(demora);
  }, [busqueda]);

  useEffect(() => {
    const controller = new AbortController();
    setCargando(true); setError('');
    apiFetch('/api/v1/stock/lotes', { signal: controller.signal })
      .then(leerRespuesta<{ data: LoteVencimiento[] }>)
      .then(({ data }) => {
        if (!Array.isArray(data)) throw new Error('El servidor devolvió existencias incompletas.');
        if (!controller.signal.aborted) setLotes(data);
      })
      .catch((causa) => { if (!controller.signal.aborted) setError(causa instanceof Error ? causa.message : 'No se pudieron cargar los vencimientos.'); })
      .finally(() => { if (!controller.signal.aborted) setCargando(false); });
    return () => controller.abort();
  }, [recarga, consulta]);

  const hoy = fechaConsultaVencimientos();
  const alertas = useMemo(() => revisarVencimientos(lotes, hoy, plazo, almacen, busqueda), [lotes, hoy, plazo, almacen, busqueda]);
  const almacenes = useMemo(() => [...new Map(lotes.filter(lote => lote.almacenId != null).map(lote => [lote.almacenId!, {
    id: lote.almacenId!, nombre: `${lote.almacen || 'Almacén'}${lote.sucursal ? ` · ${lote.sucursal}` : ''}`,
  }])).values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')), [lotes]);
  const vencidos = alertas.filter(lote => lote.dias < 0);
  const proximos = alertas.filter(lote => lote.dias >= 0);
  const visibles = filtro === 'vencidos' ? vencidos : filtro === 'proximos' ? proximos : alertas;
  const sinDatos = cargando || Boolean(error);
  const contador = (cantidad: number) => sinDatos ? '—' : cantidad;
  const fechaHoyVisible = new Date(`${hoy}T12:00:00Z`).toLocaleDateString('es-BO', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  return <section className="controles-vencimiento" aria-label="Productos por vencer">
    <header className="control-cabecera">
      <div>
        <span>Control de almacenes</span>
        <h2>Productos por vencer</h2>
        <p>Identifica lotes próximos a vencer y protege la disponibilidad de medicamentos e insumos.</p>
      </div>
      <div className="control-cabecera-acciones">
        <div className="control-fecha"><Icon name="calendar" size={17} /><span>Consulta: <b>{fechaHoyVisible}</b></span></div>
        <button type="button" className="control-actualizar" disabled={cargando} onClick={() => setRecarga(actual => actual + 1)}>
          {cargando ? 'Actualizando…' : 'Actualizar'}
        </button>
      </div>
    </header>
    <div className="control-resumen" aria-label="Filtrar por estado de vencimiento">
      <button type="button" aria-pressed={filtro === 'proximos'} className={`proximo ${filtro === 'proximos' ? 'activo' : ''}`} onClick={() => setFiltro('proximos')}>
        <span className="control-resumen-icono"><Icon name="calendar" size={19} /></span>
        <span className="control-resumen-copy"><small>Por vencer en {plazo} días</small><strong>{contador(proximos.length)}</strong><span>Incluye los lotes que vencen hoy</span></span>
      </button>
      <button type="button" aria-pressed={filtro === 'vencidos'} className={`vencido ${filtro === 'vencidos' ? 'activo' : ''}`} onClick={() => setFiltro('vencidos')}>
        <span className="control-resumen-icono"><Icon name="package" size={19} /></span>
        <span className="control-resumen-copy"><small>Ya vencidos</small><strong>{contador(vencidos.length)}</strong><span>Lotes con existencia para retirar</span></span>
      </button>
      <button type="button" aria-pressed={filtro === 'todos'} className={filtro === 'todos' ? 'activo' : ''} onClick={() => setFiltro('todos')}>
        <span className="control-resumen-icono"><Icon name="search" size={19} /></span>
        <span className="control-resumen-copy"><small>Todos los lotes por revisar</small><strong>{contador(alertas.length)}</strong><span>Vencidos y próximos según filtros</span></span>
      </button>
    </div>
    <div className="control-filtros">
      <label>Anticipación<select value={plazo} onChange={evento => setPlazo(Number(evento.target.value))}><option value={30}>Próximos 30 días</option><option value={60}>Próximos 60 días</option><option value={90}>Próximos 90 días</option></select></label>
      <label>Almacén<select value={almacen} onChange={evento => setAlmacen(evento.target.value)}><option value="todos">Todos mis almacenes</option>{almacenes.map(item => <option key={item.id} value={String(item.id)}>{item.nombre}</option>)}</select></label>
      <label className="control-busqueda">Buscar producto o lote<input type="search" value={busqueda} onChange={evento => setBusqueda(evento.target.value)} placeholder="Nombre, código, marca o lote" /></label>
    </div>
    {error && <p className="control-error" role="alert">{error}<button type="button" onClick={() => setRecarga(actual => actual + 1)}>Reintentar</button></p>}
    <div className="control-listado-cabecera">
      <div>
        <strong>Detalle de lotes</strong>
        <p role="status">{cargando ? 'Consultando lotes y existencias…' : error ? 'No se pudieron consultar los lotes.' : `${visibles.length} ${visibles.length === 1 ? 'lote' : 'lotes'} encontrados`}</p>
      </div>
      <span>{filtro === 'vencidos' ? 'Vencidos' : filtro === 'proximos' ? `Próximos ${plazo} días` : `Vencidos y próximos ${plazo} días`}</span>
    </div>
    <div className="control-tabla-scroll" aria-busy={cargando}>
      <table className="control-tabla" data-interactiva="true">
        <caption className="control-solo-lectores">Productos por lote y almacén, ordenados por fecha de vencimiento</caption>
        <thead><tr><th scope="col">Producto</th><th scope="col">Marca</th><th scope="col">Lote</th><th scope="col">Almacén</th><th scope="col">Disponibles</th><th scope="col" aria-sort="ascending">Vencimiento</th><th scope="col">Estado</th></tr></thead>
        <tbody>{!sinDatos && visibles.map(lote => <tr key={lote.id} className={claseVencimiento(lote.vence)}>
          <td><strong>{lote.nombre || lote.codigo}</strong><small>{lote.codigo}</small></td><td>{lote.marca || 'Sin marca'}</td><td>{lote.lote || 'Sin lote'}</td>
          <td>{lote.almacen || 'Sin almacén'}{lote.sucursal && <small>{lote.sucursal}</small>}</td>
          <td className="control-cantidad">{lote.disponible.toLocaleString('es-BO', { maximumFractionDigits: 3 })}{lote.unidad && <small>{lote.unidad}</small>}</td>
          <td>{fechaVisible(lote.vence!)}</td><td><EstadoVencimiento fecha={lote.vence} /></td>
        </tr>)}</tbody>
      </table>
      {cargando && <p className="control-vacio" role="status">Cargando productos…</p>}
      {!sinDatos && !visibles.length && <div className="control-vacio" role="status"><Icon name="calendar" size={26} /><strong>No hay lotes para estos filtros</strong><span>Prueba otro plazo o almacén. Solo se muestran lotes con stock positivo y fecha de vencimiento registrada.</span></div>}
    </div>
  </section>;
}
