import { useId, useRef, useState } from 'react';
import Icon from '@ui/components/Icon';
import './BuscadorClienteVenta.css';

type Registro = { id?: string; paciente_id?: string; nombre: string; documento: string };
const normalizar = (texto: string) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function BuscadorClienteVenta<T extends Registro>({ consulta, registros, cargando, error, onChange, onSelect }: {
  consulta: string; registros: T[]; cargando: boolean; error: string;
  onChange: (valor: string) => void; onSelect: (registro: T) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(-1);
  const terminos = normalizar(consulta.trim()).split(/\s+/).filter(Boolean);
  const coincidencias = terminos.length ? registros.filter(registro => {
    const texto = normalizar(`${registro.nombre} ${registro.documento}`);
    return terminos.every(termino => texto.includes(termino));
  }).slice(0, 8) : [];
  const mostrar = abierto && terminos.length > 0;
  const elegir = (registro: T) => { setAbierto(false); onSelect(registro); };
  return <div className="venta-cliente-buscador" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setAbierto(false);
  }}>
    <div className={`venta-cliente-campo${mostrar ? ' desplegado' : ''}`}>
      <Icon name="search" size={18} aria-hidden="true" />
      <input ref={input} autoFocus role="combobox" aria-label="Buscar cliente o paciente por nombre, CI o NIT"
        aria-autocomplete="list" aria-expanded={mostrar} aria-controls={`${id}-lista`}
        aria-activedescendant={mostrar && !cargando && activo >= 0 && coincidencias[activo] ? `${id}-${activo}` : undefined}
        autoComplete="off" placeholder="Nombre, CI o NIT…" value={consulta}
        onFocus={() => setAbierto(true)}
        onChange={event => { onChange(event.target.value); setActivo(-1); setAbierto(true); }}
        onKeyDown={event => {
          if (event.key === 'Escape') { event.stopPropagation(); setAbierto(false); setActivo(-1); }
          if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && coincidencias.length && !cargando) {
            event.preventDefault(); setAbierto(true);
            setActivo(actual => event.key === 'ArrowDown' ? (actual + 1) % coincidencias.length : (actual <= 0 ? coincidencias.length : actual) - 1);
          }
          if (event.key === 'Enter' && mostrar && !cargando && coincidencias[activo]) { event.preventDefault(); elegir(coincidencias[activo]); }
        }} />
      {consulta && <button type="button" className="venta-cliente-limpiar" aria-label="Limpiar búsqueda"
        onClick={() => { onChange(''); setActivo(-1); input.current?.focus(); }}><Icon name="close" size={16} /></button>}
    </div>
    {mostrar && <div className="venta-cliente-desplegable">
      <div className="venta-cliente-opciones" id={`${id}-lista`} role="listbox" aria-label="Clientes y pacientes coincidentes" aria-busy={cargando}>
        {!cargando && !error && coincidencias.map((registro, indice) => <button type="button" role="option"
          aria-selected={activo === indice} id={`${id}-${indice}`} key={registro.id || registro.paciente_id || indice}
          className={`venta-cliente-opcion${activo === indice ? ' activa' : ''}`}
          onMouseDown={event => event.preventDefault()} onMouseEnter={() => setActivo(indice)} onClick={() => elegir(registro)}>
          <span className="venta-cliente-avatar"><Icon name={registro.paciente_id ? 'patient' : 'user'} size={18} /></span>
          <span className="venta-cliente-identidad"><strong>{registro.nombre}</strong><small>CI / NIT · {registro.documento || 'Sin documento'}</small></span>
          <Icon name="arrowRight" size={16} aria-hidden="true" />
        </button>)}
      </div>
      {(cargando || error || !coincidencias.length) && <div className="venta-cliente-estado" role="status">
        <Icon name="search" size={20} />
        <span>{cargando ? 'Buscando coincidencias…' : error || 'No encontramos coincidencias.'}
          {!cargando && !error && <small>Prueba con otro nombre, CI o NIT.</small>}</span>
      </div>}
      {!cargando && !error && coincidencias.length > 0 && <div className="venta-cliente-ayuda">↑ ↓ para navegar · Enter para seleccionar</div>}
    </div>}
    {!consulta.trim() && <p className="venta-cliente-pista">Escribe para buscar un cliente o paciente.</p>}
  </div>;
}
