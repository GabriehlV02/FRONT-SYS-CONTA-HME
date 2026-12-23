import { useEffect, useId, useRef, useState } from 'react';
import Icon from '@ui/components/Icon';
import { apiFetch } from '@ui/auth';
import { leerRespuesta } from '../usuarios/accesos';
import { cargarReportesCompletos, mesesDelPeriodo, nombreMes, type Reporte } from './reporteMovimientos';
import type { FormatoMovimientos } from './exportarMovimientos';
import './ExportarMovimientosModal.css';

export function ExportarMovimientosModal({ mes, almacenId, almacenNombre, onCerrar }: { mes: string; almacenId: string; almacenNombre: string; onCerrar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const peticion = useRef<AbortController | null>(null);
  const tituloId = useId();
  const [variosMeses, setVariosMeses] = useState(false);
  const [desde, setDesde] = useState(mes);
  const [hasta, setHasta] = useState(mes);
  const [formato, setFormato] = useState<FormatoMovimientos>('PDF');
  const [incluirMovimientos, setIncluirMovimientos] = useState(true);
  const [generando, setGenerando] = useState(false);
  const [progreso, setProgreso] = useState('');
  const [error, setError] = useState('');
  const [archivo, setArchivo] = useState<{ nombre: string; url: string } | null>(null);
  useEffect(() => {
    const anterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogo.current?.showModal();
    return () => { document.body.style.overflow = anterior; peticion.current?.abort(); };
  }, []);
  useEffect(() => () => { if (archivo) URL.revokeObjectURL(archivo.url); }, [archivo]);

  async function descargar(evento: React.FormEvent) {
    evento.preventDefault();
    if (generando) return;
    setError(''); setArchivo(null);
    const controller = new AbortController();
    peticion.current = controller;
    try {
      const meses = mesesDelPeriodo(desde, variosMeses ? hasta : desde);
      setGenerando(true);
      const reportes = await cargarReportesCompletos(meses, async (mesConsulta, pagina) => {
        const parametros = new URLSearchParams({ mes: mesConsulta, page: String(pagina) });
        if (almacenId) parametros.set('almacen_id', almacenId);
        return apiFetch(`/api/v1/stock/reporte-mensual?${parametros}`, { signal: controller.signal }).then(leerRespuesta<Reporte>);
      }, controller.signal, setProgreso);
      controller.signal.throwIfAborted();
      setProgreso(`Generando archivo ${formato}…`);
      const { generarReporteMovimientos } = await import('./exportarMovimientos');
      controller.signal.throwIfAborted();
      const blob = await generarReporteMovimientos(formato, { reportes, almacen: almacenNombre, incluirMovimientos });
      controller.signal.throwIfAborted();
      const periodo = meses.length === 1 ? meses[0] : `${meses[0]}_a_${meses.at(-1)}`;
      const nombre = `movimientos_${periodo}${almacenId ? `_almacen-${almacenId}` : ''}.${formato === 'PDF' ? 'pdf' : 'xlsx'}`;
      const url = URL.createObjectURL(blob);
      setArchivo({ nombre, url });
      const enlace = document.createElement('a');
      enlace.href = url; enlace.download = nombre;
      document.body.appendChild(enlace); enlace.click(); enlace.remove();
      setProgreso('El reporte está listo para descargar.');
    } catch (causa) {
      if (!controller.signal.aborted) setError(causa instanceof Error ? causa.message : 'No se pudo generar el reporte. Vuelve a intentarlo.');
    } finally {
      if (!controller.signal.aborted) setGenerando(false);
    }
  }

  return <dialog ref={dialogo} className="arm-exportar-modal" aria-labelledby={tituloId} onClose={() => { peticion.current?.abort(); onCerrar(); }}>
    <header><span className="arm-exportar-emblema" aria-hidden="true"><Icon name="fileText" size={24} /></span><div><h2 id={tituloId}>Exportar reporte</h2><p>Movimientos de almacenes</p></div><button type="button" className="arm-exportar-cerrar" aria-label="Cerrar exportación" onClick={() => dialogo.current?.close()}><Icon name="close" size={19} /></button></header>
    <form onSubmit={evento => void descargar(evento)} aria-busy={generando}>
      <div className="arm-exportar-almacen"><Icon name="building" size={17} /><span>{almacenNombre}</span></div>
      <fieldset disabled={generando} className="arm-exportar-periodo"><legend>Período del reporte</legend>
        <div className="arm-exportar-alcance"><label><input type="radio" name="periodo-exportar" checked={!variosMeses} onChange={() => { setVariosMeses(false); setArchivo(null); }} />Un mes</label><label><input type="radio" name="periodo-exportar" checked={variosMeses} onChange={() => { setVariosMeses(true); setArchivo(null); }} />Varios meses</label></div>
        <div className="arm-exportar-fechas"><label>{variosMeses ? 'Desde' : 'Mes del reporte'}<input type="month" required value={desde} onChange={e => { setDesde(e.target.value); setArchivo(null); }} /></label>{variosMeses && <label>Hasta<input type="month" required min={desde} value={hasta} onChange={e => { setHasta(e.target.value); setArchivo(null); }} /></label>}</div>
        <small>{variosMeses ? 'Incluye ambos meses y los meses intermedios en un solo archivo.' : `Se exportará el reporte de ${nombreMes(desde || mes)}.`}</small>
      </fieldset>
      <fieldset disabled={generando} className="arm-exportar-formatos"><legend>Formato del archivo</legend><div>{(['PDF', 'Excel'] as const).map(valor => <label key={valor} className={formato === valor ? 'seleccionado' : ''}><input type="radio" name="formato-exportar" checked={formato === valor} onChange={() => { setFormato(valor); setArchivo(null); }} /><span className={`arm-formato-icono ${valor.toLowerCase()}`}><Icon name={valor === 'PDF' ? 'fileText' : 'chart'} size={23} /></span><span><strong>{valor}</strong><small>{valor === 'PDF' ? 'Documento para imprimir' : 'Hojas de cálculo editables'}</small></span><Icon name="check" size={16} className="arm-formato-elegido" /></label>)}</div></fieldset>
      <fieldset disabled={generando} className="arm-exportar-contenido"><legend>Contenido</legend><p>Resumen mensual y desgloses por almacén e ítem.</p><label><input type="checkbox" checked={incluirMovimientos} onChange={e => { setIncluirMovimientos(e.target.checked); setArchivo(null); }} />Incluir listado completo de movimientos</label></fieldset>
      {generando && <p className="arm-exportar-progreso" role="status">{progreso}</p>}
      {error && <p className="arm-exportar-error" role="alert">{error}</p>}
      {archivo && <p className="arm-exportar-listo" role="status"><Icon name="check" size={16} /><span>Reporte generado. <a href={archivo.url} download={archivo.nombre}>Descargar archivo</a></span></p>}
      <footer><button type="button" className="arm-exportar-cancelar" onClick={() => dialogo.current?.close()}>{generando ? 'Cancelar exportación' : 'Cerrar'}</button><button type="submit" className="arm-exportar-descargar" disabled={generando}><Icon name="fileText" size={17} />{generando ? 'Generando…' : `Descargar ${formato}`}</button></footer>
    </form>
  </dialog>;
}
