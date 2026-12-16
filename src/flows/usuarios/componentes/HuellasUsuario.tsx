import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '@ui/auth';
import { leerRespuesta } from '../accesos';

export type CapturaHuella = { datos: string; firma: string };
type Estado = { disponible: boolean; message?: string; capturas?: number; estado?: string; intento?: number; indicacion?: string };
const puente = 'http://127.0.0.1:17864/hme';
const dedos = ['Pulgar derecho', 'Índice derecho', 'Medio derecho', 'Anular derecho', 'Meñique derecho', 'Pulgar izquierdo', 'Índice izquierdo', 'Medio izquierdo', 'Anular izquierdo', 'Meñique izquierdo'];

export function IconoHuella({ size = 30 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M7 4a9 9 0 0 1 14 7M3 9a9 9 0 0 1 1.5-3M4 14v-3a8 8 0 0 1 .5-2M8 20c2-3 2-6 2-9a2 2 0 0 1 4 0c0 5-1 8-2 11M5 18c2-3 2-5 2-7a5 5 0 0 1 10 0c0 4-.5 7-2 10M18 19c1-3 2-6 2-8M12 11c0 3-.5 6-1 8" /></svg>;
}

export async function estadoLector(): Promise<Estado> {
  const respuesta = await fetch(puente + '/estado', { signal: AbortSignal.timeout(5000) });
  if (!respuesta.ok) throw new Error('No se pudo consultar el lector.');
  return respuesta.json();
}

export async function capturarHuella(ticket: CapturaHuella, dedo?: number, onEstado?: (estado: Estado) => void, signal?: AbortSignal): Promise<CapturaHuella> {
  let respuesta: Response;
  const progreso = onEstado ? window.setInterval(() => { void estadoLector().then(onEstado).catch(() => undefined); }, 800) : undefined;
  const lectura = new AbortController();
  const limite = setTimeout(() => lectura.abort(), dedo === undefined ? 95000 : 245000);
  const cancelar = () => {
    lectura.abort();
    void fetch(puente + '/cancelar', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticket }), keepalive: true }).catch(() => undefined);
  };
  signal?.addEventListener('abort', cancelar, { once: true });
  try {
    signal?.throwIfAborted();
    respuesta = await fetch(puente + '/capturar', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticket, dedo }), signal: lectura.signal });
  } catch {
    throw new Error('No se pudo completar la lectura. Comprueba que el servicio del lector esté abierto y vuelve a intentarlo.');
  }
  finally {
    clearTimeout(limite);
    signal?.removeEventListener('abort', cancelar);
    if (progreso !== undefined) window.clearInterval(progreso);
  }
  signal?.throwIfAborted();
  return leerRespuesta<CapturaHuella>(respuesta);
}

export function HuellasUsuario({ usuarioId, registradas = [], disabled, soloLectura, onChange }: {
  usuarioId?: string; registradas?: { indice: number; dedo: number }[]; disabled: boolean; soloLectura: boolean;
  onChange: (capturas: CapturaHuella[] | undefined, ocupado: boolean, incompleto?: boolean) => void;
}) {
  const [registro] = useState(() => crypto.randomUUID());
  const [seleccion, setSeleccion] = useState([2, 7]);
  const [capturas, setCapturas] = useState<(CapturaHuella | null)[]>([null, null]);
  const [estado, setEstado] = useState<Estado | null>(null);
  const [capturando, setCapturando] = useState<number | null>(null);
  const [error, setError] = useState('');
  const montado = useRef(true);
  useEffect(() => { montado.current = true; return () => { montado.current = false; }; }, []);
  async function comprobar() {
    setError('');
    try { const nuevo = await estadoLector(); if (montado.current) setEstado(nuevo); }
    catch { if (montado.current) setEstado({ disponible: false, message: 'Abre el servicio del lector en este equipo para capturar las huellas.' }); }
  }
  useEffect(() => { if (!soloLectura) void comprobar(); }, [soloLectura]);
  useEffect(() => {
    if (capturando === null) return;
    const timer = window.setInterval(() => { void estadoLector().then(valor => { if (montado.current) setEstado(valor); }).catch(() => undefined); }, 1200);
    return () => clearInterval(timer);
  }, [capturando]);
  async function capturar(indice: number) {
    if (capturando !== null || disabled) return;
    setCapturando(indice); setError(''); onChange(undefined, true);
    try {
      const ticket = await leerRespuesta<CapturaHuella>(await apiFetch('/api/v1/usuarios/huellas/reto', { method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-HME-Origin': location.origin },
        body: JSON.stringify({ indice: indice + 1, registro, destino: usuarioId ?? null }) }));
      const captura = await capturarHuella(ticket, seleccion[indice]);
      if (!montado.current) return;
      const nuevas = capturas.map((actual, n) => n === indice ? captura : actual);
      setCapturas(nuevas); onChange(nuevas.every(Boolean) ? nuevas as CapturaHuella[] : undefined, false, nuevas.some(Boolean) && !nuevas.every(Boolean));
    } catch (e) { if (montado.current) { setError(e instanceof Error ? e.message : 'No se pudo capturar la huella.'); onChange(capturas.every(Boolean) ? capturas as CapturaHuella[] : undefined, false, capturas.some(Boolean) && !capturas.every(Boolean)); } }
    finally { if (montado.current) setCapturando(null); }
  }
  const hayCapturas = capturas.some(Boolean);
  return <section className="usuario-huellas" aria-labelledby="usuario-huellas-titulo">
    <div className="usuario-seccion-titulo"><span className="usuario-seccion-icono"><IconoHuella size={20} /></span><div><h4 id="usuario-huellas-titulo">Acceso con huella dactilar</h4><p>Dos dedos distintos para ingresar sin escribir tus credenciales.</p></div><span className="usuario-huellas-contador">{hayCapturas ? capturas.filter(Boolean).length : registradas.length}/2</span></div>
    {!soloLectura && <div className={'usuario-lector-estado ' + (estado?.disponible ? 'conectado' : '')}><span className="usuario-lector-punto" /><span>{estado === null ? 'Comprobando lector…' : estado.disponible ? 'Lector disponible en este equipo' : estado.message}</span><button type="button" disabled={capturando !== null || disabled} onClick={() => void comprobar()}>Comprobar lector</button></div>}
    <div className="usuario-huellas-grid">{[0, 1].map(indice => {
      const existente = registradas.find(h => h.indice === indice + 1);
      const lista = !!capturas[indice] || (!!existente && !hayCapturas);
      const leyendo = capturando === indice;
      return <article key={indice} className={'usuario-huella-tarjeta ' + (lista ? 'lista' : '') + (leyendo ? ' leyendo' : '')}>
        <div className="usuario-huella-superior"><span>HUELLA {indice + 1}</span><strong>{leyendo ? 'Leyendo…' : lista ? capturas[indice] ? 'Capturada · pendiente de guardar' : 'Registrada' : 'Sin registrar'}</strong></div>
        <div className="usuario-huella-centro"><span className="usuario-huella-dibujo"><IconoHuella size={42} /></span><div><h5>{indice === 0 ? 'Huella principal' : 'Huella alternativa'}</h5><p role={leyendo ? 'status' : undefined}>{leyendo ? `${estado?.indicacion || 'Coloca y levanta el mismo dedo varias veces.'} ${estado?.capturas ?? 0} muestras recibidas; la huella aún no está guardada.` : 'Apoya el dedo sobre el sensor hasta completar la captura.'}</p></div></div>
        {soloLectura ? <p>{existente ? dedos[existente.dedo - 1] : 'Sin huella registrada'}</p> : <><label>Dedo a registrar<select value={seleccion[indice]} disabled={disabled || capturando !== null || !!capturas[indice]} onChange={e => setSeleccion(actual => actual.map((valor, n) => n === indice ? Number(e.target.value) : valor))}>{dedos.map((nombre, n) => <option key={nombre} value={n + 1} disabled={seleccion[1 - indice] === n + 1}>{nombre}</option>)}</select></label><button className="usuario-huella-capturar" type="button" disabled={disabled || capturando !== null || !estado?.disponible} onClick={() => void capturar(indice)}><IconoHuella size={18} />{leyendo ? 'Capturando huella…' : capturas[indice] ? 'Volver a capturar' : 'Capturar huella'}</button></>}
      </article>;
    })}</div>
    {hayCapturas && !capturas.every(Boolean) && <p className="usuario-huellas-aviso" role="status">Completa ambas huellas antes de guardar, o descarta las capturas para continuar sin cambiarlas.</p>}
    {hayCapturas && !soloLectura && <button className="usuario-huellas-descartar" type="button" disabled={capturando !== null || disabled} onClick={() => { setCapturas([null, null]); onChange(undefined, false); setError(''); }}>Descartar capturas</button>}
    {error && <p className="usuario-huellas-error" role="alert">{error}</p>}
    <p className="usuario-huellas-pie">Las huellas quedan protegidas en este equipo. El sistema guarda su vínculo con el usuario, sin fotografías de los dedos.</p>
  </section>;
}
