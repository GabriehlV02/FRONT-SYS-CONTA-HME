import { useEffect, useId, useState } from 'react';
import { apiFetch } from '@ui/auth';
import './PaqueteProcedimientoEditor.css';

export type InsumoProcedimiento = {
  itemId: number; codigo: string; nombre: string; unidad: string;
  cantidad: number | string; precioUnitario: number | string;
};

type Props = {
  precioServicio: number | string;
  insumos: InsumoProcedimiento[];
  onPrecio?: (valor: string) => void;
  onInsumos?: (valor: InsumoProcedimiento[]) => void;
  soloLectura?: boolean;
};
type ItemCatalogo = {
  id: number; codigo: string; nombre_comercial: string; precio_1: string;
  unidad?: { nombre: string }; producto_base?: { estado: string; tipo?: { activo: boolean; tipo_base: string } };
};
const importe = (valor: number) => `Bs ${valor.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const subtotal = (insumo: InsumoProcedimiento) => Math.round(Number(insumo.precioUnitario) * 100 * Number(insumo.cantidad) + 1e-8) / 100;

export function PaqueteProcedimientoEditor({ precioServicio, insumos, onPrecio, onInsumos, soloLectura = false }: Props) {
  const id = useId();
  const [busqueda, setBusqueda] = useState('');
  const [resultados, setResultados] = useState<ItemCatalogo[]>([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (soloLectura || busqueda.trim().length < 2) { setResultados([]); setCargando(false); setError(''); return; }
    const controller = new AbortController();
    setCargando(true); setError(''); setResultados([]);
    const temporizador = window.setTimeout(async () => {
      try {
        const respuesta = await apiFetch(`/api/v1/inventario/items?estado=ACTIVO&por_pagina=5&buscar=${encodeURIComponent(busqueda.trim())}`, { signal: controller.signal });
        if (!respuesta.ok) throw new Error('No se pudieron buscar los insumos. Intenta nuevamente.');
        const datos = await respuesta.json() as { data: ItemCatalogo[] };
        if (!controller.signal.aborted) setResultados(datos.data.filter(item => item.producto_base?.estado === 'ACTIVO' && item.producto_base.tipo?.activo && ['INSUMO', 'PRODUCTO'].includes(item.producto_base.tipo.tipo_base)));
      } catch (causa) {
        if (!controller.signal.aborted) setError(causa instanceof Error ? causa.message : 'No se pudieron buscar los insumos.');
      } finally { if (!controller.signal.aborted) setCargando(false); }
    }, 300);
    return () => { controller.abort(); window.clearTimeout(temporizador); };
  }, [busqueda, soloLectura]);
  const totalInsumos = insumos.reduce((total, item) => total + subtotal(item), 0);
  return <section className="procedimiento-paquete inventario-campo-completo" aria-label="Composición del procedimiento">
    <label><span>Precio del servicio (Bs)</span><input required min="0" max="9999999999.99" step="0.01" type="number" readOnly={soloLectura} value={precioServicio} onChange={e => onPrecio?.(e.target.value)} /></label>
    {!soloLectura && <div className="procedimiento-buscador">
      <label htmlFor={id}>Añadir insumos al paquete</label>
      <input id={id} value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="Buscar por nombre o código del insumo…" autoComplete="off" />
      <small>Escribe al menos 2 caracteres. Se muestran hasta 5 resultados.</small>
      <div aria-live="polite">{cargando ? <p>Buscando insumos…</p> : error ? <p role="alert">{error}</p> : busqueda.trim().length >= 2 && !resultados.length ? <p>No se encontraron insumos activos.</p> : null}</div>
      {!!resultados.length && <ul className="procedimiento-resultados">{resultados.map(item => {
        const agregado = insumos.some(insumo => insumo.itemId === item.id);
        return <li key={item.id}><div><strong>{item.nombre_comercial}</strong><small>{item.codigo} · {item.unidad?.nombre || 'Unidad'} · {importe(Number(item.precio_1))}</small></div><button type="button" disabled={agregado} onClick={() => {
          onInsumos?.([...insumos, { itemId: item.id, codigo: item.codigo, nombre: item.nombre_comercial, unidad: item.unidad?.nombre || 'Unidad', cantidad: 1, precioUnitario: item.precio_1 }]);
          setBusqueda('');
        }}>{agregado ? 'Añadido' : 'Añadir'}</button></li>;
      })}</ul>}
    </div>}
    <h4>Insumos del paquete</h4>
    {!insumos.length ? <p className="procedimiento-vacio">Aún no se añadieron insumos.</p> : <ul className="procedimiento-insumos">{insumos.map(item => <li key={item.itemId}>
      <div><strong>{item.nombre}</strong><small>{item.codigo} · {item.unidad} · {importe(Number(item.precioUnitario))} por unidad</small></div>
      <label><span>Cantidad</span><input aria-label={`Cantidad de ${item.nombre}`} required type="number" min="0.001" max="1000000" step="0.001" readOnly={soloLectura} value={item.cantidad} onChange={e => onInsumos?.(insumos.map(actual => actual.itemId === item.itemId ? { ...actual, cantidad: e.target.value } : actual))} /></label>
      <strong>{importe(subtotal(item))}</strong>
      {!soloLectura && <button type="button" aria-label={`Quitar ${item.nombre}`} onClick={() => onInsumos?.(insumos.filter(actual => actual.itemId !== item.itemId))}>Quitar</button>}
    </li>)}</ul>}
    <dl className="procedimiento-totales"><div><dt>Servicio</dt><dd>{importe(Number(precioServicio || 0))}</dd></div><div><dt>Insumos</dt><dd>{importe(totalInsumos)}</dd></div><div><dt>Total del procedimiento</dt><dd>{importe(Number(precioServicio || 0) + totalInsumos)}</dd></div></dl>
  </section>;
}
