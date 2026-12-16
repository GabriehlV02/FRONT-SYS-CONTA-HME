import { useId, useRef, useState } from 'react';
import Icon from './Icon';
import './SelectorMultiple.css';

export type OpcionMultiple = { id: number; nombre: string; detalle?: string; inactiva?: boolean };

type Props = { etiqueta: string; opciones: OpcionMultiple[]; seleccionados: number[]; onChange: (ids: number[]) => void; disabled?: boolean; placeholder?: string; vacio?: string };

export default function SelectorMultiple({ etiqueta, opciones, seleccionados, onChange, disabled = false, placeholder = 'Buscar por nombre o código…', vacio = 'No hay opciones disponibles.' }: Props) {
  const id = useId();
  const contenedor = useRef<HTMLDivElement>(null);
  const [buscar, setBuscar] = useState('');
  const [abierto, setAbierto] = useState(false);
  const normalizar = (valor: string) => valor.toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const visibles = opciones.filter(o => !o.inactiva && normalizar(`${o.nombre} ${o.detalle || ''}`).includes(normalizar(buscar)));
  const cambiar = (valor: number) => onChange(seleccionados.includes(valor) ? seleccionados.filter(i => i !== valor) : [...seleccionados, valor]);
  const elegir = (valor: number) => { cambiar(valor); setBuscar(''); setAbierto(false); };
  return <div className="selector-multiple" ref={contenedor} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setAbierto(false); }} onKeyDown={event => {
    if (event.key === 'Escape' && abierto) { event.stopPropagation(); setAbierto(false); }
  }}>
    <label htmlFor={id}>{etiqueta}</label>
    <div className="selector-multiple-desplegable">
    <div className="selector-multiple-control">
      <Icon name="search" size={16} />
      <input id={id} type="search" disabled={disabled} autoComplete="off" placeholder={placeholder} value={buscar} aria-expanded={abierto && !disabled} aria-controls={`${id}-opciones`} onFocus={() => setAbierto(true)} onChange={event => { setBuscar(event.target.value); setAbierto(true); }} onKeyDown={event => {
        if (event.key === 'Enter') { event.preventDefault(); if (abierto && visibles[0]) elegir(visibles[0].id); }
        if (event.key === 'ArrowDown') { event.preventDefault(); setAbierto(true); requestAnimationFrame(() => contenedor.current?.querySelector<HTMLButtonElement>('[role="option"]')?.focus()); }
      }} />
      <button type="button" disabled={disabled} aria-label={`Mostrar opciones de ${etiqueta.toLowerCase()}`} aria-expanded={abierto && !disabled} onClick={() => setAbierto(valor => !valor)}><span aria-hidden="true">▾</span></button>
    </div>
    {abierto && !disabled && <div id={`${id}-opciones`} className="selector-multiple-opciones" role="listbox" aria-multiselectable="true" aria-label={`Opciones de ${etiqueta.toLowerCase()}`}>
      {visibles.map(opcion => <button key={opcion.id} className="selector-multiple-opcion" type="button" role="option" aria-selected={seleccionados.includes(opcion.id)} onClick={() => elegir(opcion.id)} onKeyDown={event => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          const opciones = Array.from(event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="option"]') ?? []);
          const indice = opciones.indexOf(event.currentTarget);
          opciones[(indice + (event.key === 'ArrowDown' ? 1 : -1) + opciones.length) % opciones.length]?.focus();
        }
      }}><span>{opcion.nombre}{opcion.detalle && <small>{opcion.detalle}</small>}</span></button>)}
      {!visibles.length && <p>{buscar ? 'No hay coincidencias.' : vacio}</p>}
    </div>}
    </div>
    <div className="selector-multiple-elegidos" aria-label={`${etiqueta} seleccionados`}>
      {seleccionados.map(valor => <span key={valor}>{opciones.find(o => o.id === valor)?.nombre || `Registro ${valor}`}{!disabled && <button type="button" aria-label={`Quitar ${opciones.find(o => o.id === valor)?.nombre || valor}`} onClick={() => cambiar(valor)}>×</button>}</span>)}
    </div>
    {!seleccionados.length && <small className="selector-multiple-ayuda">{disabled ? 'Sin asignaciones' : 'Puedes seleccionar uno o varios.'}</small>}
  </div>;
}
