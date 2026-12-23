import { useState } from 'react';
import type { ReactNode } from 'react';
import type { AuthSession, SystemConfig } from '../types';
import Icon from './Icon';
import { VentasRecientesPanel } from '../../flows/ventas/componentes/VentasRecientesPanel';

type Props = {
  modules: SystemConfig['modules'];
  selected: SystemConfig['modules'][number] | undefined;
  session: AuthSession;
  onSelect: (id: string) => void;
  onLogout: () => void;
  loggingOut: boolean;
  children: ReactNode;
};

const normalizar = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

export function BarraContable({ modules, selected, session, onSelect, onLogout, loggingOut, children }: Props) {
  const [texto, setTexto] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [indice, setIndice] = useState(0);
  const [ventasAbiertas, setVentasAbiertas] = useState(false);
  const ventas = modules.some(item => item.id === 'ventas');
  const opciones = ventas ? [...modules, { id: 'ventas-caja', name: 'Caja del día', icon: 'cash' as const }] : modules;
  const resultados = opciones.filter(item => normalizar(item.name).includes(normalizar(texto)));
  const cerrar = () => { setAbierto(false); setTexto(''); setIndice(0); };
  const ir = (id: string) => { cerrar(); onSelect(id); };

  return <><header className="balance-superior">
    {children}
    <div className="balance-modulo">
      <span><Icon name={selected?.icon ?? 'home'} size={21}/></span>
      <h1 title={selected?.name}>{selected?.name ?? 'Contabilidad'}</h1>
    </div>
    <div className="balance-busqueda" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) cerrar(); }}>
      <Icon name="search" size={18}/>
      <input type="search" role="combobox" aria-label="Buscar un módulo" placeholder="Buscar un módulo"
        aria-autocomplete="list" aria-expanded={abierto} aria-controls="balance-opciones"
        aria-activedescendant={abierto && resultados[indice] ? 'opcion-' + resultados[indice].id : undefined}
        value={texto} onFocus={() => setAbierto(true)} onClick={() => setAbierto(true)}
        onChange={e => { setTexto(e.target.value); setIndice(0); setAbierto(true); }}
        onKeyDown={e => {
          if (e.key === 'Escape') { e.preventDefault(); cerrar(); }
          if (e.key === 'Enter' && abierto && resultados[indice]) {
            e.preventDefault();
            ir(resultados[indice].id);
            e.currentTarget.blur();
          }
          if (['ArrowDown', 'ArrowUp'].includes(e.key) && resultados.length) {
            e.preventDefault();
            const siguiente = abierto ? (indice + (e.key === 'ArrowDown' ? 1 : -1) + resultados.length) % resultados.length : 0;
            setAbierto(true);
            setIndice(siguiente);
            requestAnimationFrame(() => document.getElementById('opcion-' + resultados[siguiente].id)?.scrollIntoView({ block: 'nearest' }));
          }
        }}/>
      <div id="balance-opciones" role="listbox" aria-label="Módulos" hidden={!abierto}>
        {resultados.map((item, i) => <button key={item.id} type="button" role="option" tabIndex={-1}
          id={'opcion-' + item.id} aria-selected={indice === i} onClick={() => ir(item.id)}>
          <Icon name={item.icon} size={17}/>{item.name}
        </button>)}
        {!resultados.length && <p role="status">No se encontraron módulos.</p>}
      </div>
    </div>
    {modules.some(item => item.id === 'notificaciones') &&
      <button type="button" title="Notificaciones" aria-label="Notificaciones" onClick={() => ir('notificaciones')}><Icon name="bell" size={21}/></button>}
    {ventas && <button type="button" className="balance-caja-rapida" title="Ventas recientes" aria-label="Ventas recientes" aria-haspopup="dialog" aria-expanded={ventasAbiertas} onClick={() => { cerrar(); setVentasAbiertas(true); }}>
      <Icon name="cart" size={20}/><span>Ventas</span>
    </button>}
    <div className="balance-identidad" title={[session.user, session.role].filter(Boolean).join(' · ')}>
      <span><Icon name="users" size={20}/></span>
      <div><strong>{session.user}</strong>{session.role && <small>{session.role}</small>}</div>
    </div>
    <button type="button" title="Cerrar sesión" aria-label="Cerrar sesión" disabled={loggingOut} onClick={onLogout}><Icon name="logout" size={21}/></button>
  </header>
    {ventas && ventasAbiertas && <VentasRecientesPanel onCerrar={() => setVentasAbiertas(false)} onVerHistorial={() => { setVentasAbiertas(false); ir('ventas-caja'); }} />}
  </>;
}
