import { useEffect, useRef, useState } from 'react';
import Icon from './components/Icon';
import { useMemo } from 'react';
import { Login } from './components/Login';
import { Sidebar } from './components/Sidebar';
import type { AuthSession, SystemConfig } from './types';
import { cerrarSesion, recuperarSesion } from './auth';

const sessionDurationMs = 6 * 60 * 60_000;
const memoryExpirations = new Map<SystemConfig['id'], number>();
const notifications = [
  { id: 'stock', tone: 'alerta', title: 'Stock por revisar', detail: '3 insumos estan cerca del minimo definido.', time: 'Hace 12 min' },
  { id: 'caja', tone: 'exito', title: 'Caja actualizada', detail: 'El cierre parcial fue guardado correctamente.', time: 'Hace 28 min' },
  { id: 'facturacion', tone: 'info', title: 'Facturacion pendiente', detail: 'Hay comprobantes listos para validacion.', time: 'Hoy' },
];

function normalizarBusqueda(value: string) {
  return value.toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

type StoredSession = {
  user: string;
  role?: string;
  permissions?: string[];
  expiresAt: number;
};

function sessionKey(id: SystemConfig['id']) {
  return `clinica_${id}_session`;
}

function navigationKey(id: SystemConfig['id']) {
  return `hme_${id}_active_module`;
}

function isValidModule(value: string, modules: ReadonlyArray<{ id: string }>) {
  return modules.some(module => value === module.id || value.startsWith(`${module.id}-`));
}

function readStoredModule(id: SystemConfig['id'], modules: ReadonlyArray<{ id: string }>) {
  try {
    const stored = sessionStorage.getItem(navigationKey(id));
    return stored && isValidModule(stored, modules) ? stored : modules[0]?.id ?? 'resumen';
  } catch {
    return modules[0]?.id ?? 'resumen';
  }
}

function clearStoredNavigation(id: SystemConfig['id']) {
  try { sessionStorage.removeItem(navigationKey(id)); } catch { /* Almacenamiento opcional. */ }
  const state = window.history.state ?? {};
  if (state.hmeSystemNavigation?.app === id) {
    const nextState = { ...state };
    delete nextState.hmeSystemNavigation;
    window.history.replaceState(nextState, '');
  }
}

function readStoredSession(id: SystemConfig['id']): AuthSession | null {
  try {
    localStorage.removeItem(sessionKey(id));
    const raw = sessionStorage.getItem(sessionKey(id));
    if (!raw) return null;
    const session = JSON.parse(raw) as Partial<StoredSession>;
    if (typeof session.user !== 'string' || !session.user || typeof session.expiresAt !== 'number' || session.expiresAt <= Date.now()) {
      sessionStorage.removeItem(sessionKey(id));
      return null;
    }
    return { user: session.user, role: typeof session.role === 'string' ? session.role : undefined, permissions: Array.isArray(session.permissions) ? session.permissions.filter((value): value is string => typeof value === 'string') : [] };
  } catch {
    try {
      sessionStorage.removeItem(sessionKey(id));
      localStorage.removeItem(sessionKey(id));
    } catch { /* Almacenamiento opcional. */ }
    return null;
  }
}

function storeSession(id: SystemConfig['id'], session: AuthSession) {
  const expiresAt = Date.now() + sessionDurationMs;
  memoryExpirations.set(id, expiresAt);
  try {
    localStorage.removeItem(sessionKey(id));
    sessionStorage.setItem(sessionKey(id), JSON.stringify({ ...session, expiresAt }));
  } catch { /* La sesion funciona sin almacenamiento. */ }
}

function clearStoredSession(id: SystemConfig['id']) {
  memoryExpirations.delete(id);
  try {
    sessionStorage.removeItem(sessionKey(id));
    localStorage.removeItem(sessionKey(id));
    if (id === 'contable') {
      sessionStorage.removeItem('contable_token');
      sessionStorage.removeItem('contable_asignacion');
    }
  } catch { /* Almacenamiento opcional. */ }
}

function readStoredExpiration(id: SystemConfig['id']): number {
  const memoryExpiration = memoryExpirations.get(id);
  if (memoryExpiration !== undefined) return memoryExpiration;
  try {
    const raw = sessionStorage.getItem(sessionKey(id));
    if (!raw) return 0;
    const session = JSON.parse(raw) as Partial<StoredSession>;
    return typeof session.expiresAt === 'number' ? session.expiresAt : 0;
  } catch {
    clearStoredSession(id);
    return 0;
  }
}

export function SystemApp({ config }: { config: SystemConfig }) {
  const [session, setSession] = useState<AuthSession | null>(() => config.id === 'contable' ? null : readStoredSession(config.id));
  const modules = useMemo(() => {
    if (config.id !== 'contable') return config.modules;
    const permisosPorModulo: Record<string, string[]> = {
      medicos: ['INVENTARIO_VER', 'INVENTARIO_GESTIONAR'], 'horarios-medicos': ['INVENTARIO_VER', 'INVENTARIO_GESTIONAR'],
      resumen: [], notificaciones: [], vencimientos: ['INVENTARIO_VER', 'INVENTARIO_GESTIONAR'], 'stock-bajo': ['INVENTARIO_VER', 'INVENTARIO_GESTIONAR'], ventas: ['VENTAS_VER'], inventario: ['INVENTARIO_VER', 'INVENTARIO_GESTIONAR'],
      almacenes: ['INVENTARIO_VER', 'INVENTARIO_GESTIONAR'], adquisiciones: ['MOVIMIENTOS_GESTIONAR'], traspasos: ['MOVIMIENTOS_GESTIONAR'],
      usuarios: ['USUARIOS_VER', 'USUARIOS_CREAR', 'ROLES_GESTIONAR'],
      'sucursales-cajas': ['INVENTARIO_GESTIONAR'], configuracion: ['ROLES_GESTIONAR'],
    };
    return config.modules.filter(item => {
      const requeridos = permisosPorModulo[item.id];
      return requeridos !== undefined && (requeridos.length === 0 || requeridos.some(permiso => session?.permissions.includes(permiso)));
    });
  }, [config.id, config.modules, session]);
  const visibleConfig = useMemo(() => ({ ...config, modules }), [config, modules]);
  const [checkingSession, setCheckingSession] = useState(config.id === 'contable');
  const [sessionError, setSessionError] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);
  const [active, setActive] = useState(() => readStoredModule(config.id, config.modules));
  const restoredNavigationUser = useRef<string | null>(null);
  const [open, setOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(config.id === 'contable');
  const [query, setQuery] = useState('');
  const menuButton = useRef<HTMLButtonElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);
  const selected = useMemo(() => modules.find(item => item.id === active || active.startsWith(`${item.id}-`)) ?? modules[0], [active, modules]);
  const results = useMemo(() => {
    const normalizedQuery = normalizarBusqueda(query);
    return normalizedQuery ? modules.filter(item => normalizarBusqueda(item.name).includes(normalizedQuery)) : [];
  }, [modules, query]);
  const quickModules = useMemo(() => modules.filter(item => config.quickIds.includes(item.id)), [config.quickIds, modules]);

  useEffect(() => {
    if (checkingSession) return;
    if (!modules.some(item => active === item.id || active.startsWith(item.id + '-'))) {
      setActive(modules[0]?.id ?? 'resumen');
    }
  }, [active, checkingSession, modules]);

  useEffect(() => {
    if (!session) {
      restoredNavigationUser.current = null;
      return;
    }

    const historyKey = 'hmeSystemNavigation';
    const historyState = window.history.state ?? {};
    const savedRoute = historyState[historyKey] as { app?: string; user?: string; active?: string } | undefined;
    const validSavedRoute = savedRoute?.app === config.id
      && savedRoute.user === session.user
      && typeof savedRoute.active === 'string'
      && isValidModule(savedRoute.active, modules);

    if (restoredNavigationUser.current !== `${config.id}:${session.user}`) {
      restoredNavigationUser.current = `${config.id}:${session.user}`;
      if (validSavedRoute && savedRoute.active !== active) {
        setActive(savedRoute.active!);
        return;
      }
    }

    if (!isValidModule(active, config.modules)) return;
    try { sessionStorage.setItem(navigationKey(config.id), active); } catch { /* Almacenamiento opcional. */ }

    const nextRoute = { app: config.id, user: session.user, active };
    if (savedRoute?.app === nextRoute.app && savedRoute.user === nextRoute.user && savedRoute.active === nextRoute.active) return;
    const nextState = { ...historyState, [historyKey]: nextRoute };
    if (validSavedRoute && savedRoute.app === config.id && savedRoute.user === session.user) {
      window.history.pushState(nextState, '');
    } else {
      window.history.replaceState(nextState, '');
    }
  }, [active, config.id, config.modules, modules, session]);

  useEffect(() => {
    const currentUser = session?.user;
    if (!currentUser) return;
    function restoreModule(event: PopStateEvent) {
      const route = event.state?.hmeSystemNavigation;
      if (route?.app === config.id && route.user === currentUser && isValidModule(route.active, modules)) {
        setActive(route.active);
      }
    }
    window.addEventListener('popstate', restoreModule);
    return () => window.removeEventListener('popstate', restoreModule);
  }, [config.id, modules, session]);

  useEffect(() => {
    if (config.id !== 'contable') return;
    clearStoredSession(config.id);
    const controller = new AbortController();
    let vigente = true;
    const minimumFocusCheckInterval = 45_000;
    let lastCheckAt = 0;
    let checkInFlight: Promise<void> | null = null;
    function checkSession(force = false): Promise<void> {
      if (!force && Date.now() - lastCheckAt < minimumFocusCheckInterval) return Promise.resolve();
      if (checkInFlight) return checkInFlight;
      lastCheckAt = Date.now();
      checkInFlight = (async () => {
        try {
          const current = await recuperarSesion(controller.signal);
          if (vigente) { setSession(current); setSessionError(''); }
        } catch {
          if (vigente && !controller.signal.aborted) {
            lastCheckAt = 0;
            setSession(null);
            setSessionError('No se pudo verificar la sesión. Comprueba la conexión e inicia sesión.');
          }
        } finally {
          if (vigente) setCheckingSession(false);
          checkInFlight = null;
        }
      })();
      return checkInFlight;
    }
    function expired() {
      clearStoredSession(config.id);
      clearStoredNavigation(config.id);
      setSession(null);
      setSessionError('Tu sesión expiró o el acceso fue deshabilitado. Inicia sesión nuevamente.');
    }
    void checkSession(true);
    const handleFocus = () => { void checkSession(); };
    const handleSessionUpdate = () => { void checkSession(true); };
    window.addEventListener('focus', handleFocus);
    window.addEventListener('contable:sesion-expirada', expired);
    window.addEventListener('contable:actualizar-sesion', handleSessionUpdate);
    return () => {
      vigente = false;
      controller.abort();
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('contable:sesion-expirada', expired);
      window.removeEventListener('contable:actualizar-sesion', handleSessionUpdate);
    };
  }, [config.id]);

  function closeMenu() { setOpen(false); requestAnimationFrame(() => menuButton.current?.focus()); }
  useEffect(() => {
    if (!open) return;
    const sidebar = document.getElementById('system-sidebar');
    const focusable = () => Array.from(sidebar?.querySelectorAll<HTMLButtonElement>('button') ?? []).filter(button => button.getClientRects().length > 0);
    focusable()[0]?.focus();
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') { setOpen(false); requestAnimationFrame(() => menuButton.current?.focus()); }
      if (event.key === 'Tab') {
        const buttons = focusable();
        const first = buttons[0], last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    }
    const media = window.matchMedia('(min-width: 901px)');
    const resize = () => { if (media.matches) setOpen(false); };
    media.addEventListener('change', resize);
    window.addEventListener('keydown', handleKey);
    return () => { document.body.style.overflow = originalOverflow; window.removeEventListener('keydown', handleKey); media.removeEventListener('change', resize); };
  }, [open]);

  useEffect(() => {
    if (!session || config.id === 'contable') return;
    const remaining = readStoredExpiration(config.id) - Date.now();
    if (remaining <= 0) {
      clearStoredSession(config.id);
      clearStoredNavigation(config.id);
      setSession(null);
      return;
    }
    const timer = window.setTimeout(() => {
      clearStoredSession(config.id);
      setSession(null);
    }, remaining);
    return () => window.clearTimeout(timer);
  }, [config.id, session]);

  useEffect(() => {
    if (!notificationsOpen) return;
    function handlePointer(event: PointerEvent) {
      if (!notificationsRef.current?.contains(event.target as Node)) setNotificationsOpen(false);
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setNotificationsOpen(false);
    }
    window.addEventListener('pointerdown', handlePointer);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('pointerdown', handlePointer);
      window.removeEventListener('keydown', handleKey);
    };
  }, [notificationsOpen]);

  function select(id: string) {
    if (!modules.some(item => id === item.id || id.startsWith(item.id + '-'))) return;
    setActive(id); setQuery(''); if (open) closeMenu();
  }
  function login(nextSession: AuthSession) {
    if (config.id !== 'contable') storeSession(config.id, nextSession);
    setSessionError('');
    setSession(nextSession);
  }
  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    setSessionError('');
    try {
      if (config.id === 'contable') await cerrarSesion();
      clearStoredSession(config.id);
      clearStoredNavigation(config.id);
      setSession(null); setActive(modules[0]?.id ?? 'resumen'); setOpen(false); setQuery('');
    } catch {
      setSessionError('No se pudo cerrar la sesión. Comprueba la conexión y vuelve a intentarlo.');
    } finally {
      setLoggingOut(false);
    }
  }
  if (checkingSession) return <main className="contable-cargando">
    <div className="contable-cargando-tarjeta" role="status" aria-live="polite">
      <img className="contable-cargando-logo" src="/logo-hospital-contable-final.svg?v=login-corporativo-20261113" alt="Hospital María Esperanza" />
      <span className="contable-cargando-rueda" aria-hidden="true" />
      <strong>Preparando tu espacio</strong>
      <p>Verificando sesión de forma segura…</p>
    </div>
  </main>;
  if (!session) return <Login config={config} onLogin={login} notice={sessionError}/>;

  const moduleId = selected?.id ?? active;
  const moduleContent = config.renderModule?.(moduleId, select, active, session);
  return <div className={`sistema-app sistema-${config.id} ${collapsed ? 'sidebar-replegado' : ''}`}>
    <a className="saltar-contenido" href="#contenido-principal">Ir al contenido principal</a>
    <Sidebar config={visibleConfig} active={active} open={open} collapsed={collapsed} onSelect={select} onClose={closeMenu} onLogout={logout} session={session}/>
    <div className="sistema-cuerpo" inert={open}>
      <header className="sistema-topbar">
        <button ref={menuButton} className="abrir-menu" onClick={() => setOpen(true)} aria-label="Abrir menú" aria-expanded={open} aria-controls="system-sidebar"><Icon name="menu"/></button>
        <button className="topbar-plegar" type="button" onClick={() => setCollapsed(value => !value)} aria-label={collapsed ? 'Desplegar menú lateral' : 'Replegar menú lateral'} title={collapsed ? 'Desplegar menú lateral' : 'Replegar menú lateral'} aria-expanded={!collapsed} aria-controls="system-sidebar"><Icon name={collapsed ? 'chevronRight' : 'chevronLeft'} size={19}/></button>
        <span className="topbar-icono" aria-hidden="true">
          <Icon name={selected.icon} />
        </span>
        <div className="topbar-titulo"><h1>{selected.name}</h1><small>{config.name}</small></div>
        <div className="search-container"><label className="busqueda-global"><Icon name="search" size={17}/><input type="search" aria-label="Buscar módulo" placeholder="Buscar un módulo…" value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') setQuery(''); }}/></label>
          {query.trim() && <div className="search-results" aria-label="Resultados de módulos">{results.length ? results.map(item => <button key={item.id} onClick={() => select(item.id)}><Icon name={item.icon} size={17}/>{item.name}<Icon name="chevronRight" size={14}/></button>) : <p role="status">No se encontraron módulos.</p>}</div>}
        </div>
        <div className="notificaciones" ref={notificationsRef}>
          <button className="notificaciones-boton" type="button" onClick={() => setNotificationsOpen(value => !value)} aria-label="Ver notificaciones" aria-expanded={notificationsOpen}>
            <Icon name="bell" size={19}/>
            <span>{notifications.length}</span>
          </button>
          {notificationsOpen && <section className="notificaciones-panel" aria-label="Notificaciones">
            <header><div><strong>Notificaciones</strong><small>{notifications.length} novedades del sistema</small></div><button type="button" onClick={() => setNotificationsOpen(false)} aria-label="Cerrar notificaciones"><Icon name="close" size={16}/></button></header>
            <div className="notificaciones-lista">
              {notifications.map(item => <article className={`notificacion notificacion-${item.tone}`} key={item.id}>
                <span className="notificacion-punto"/>
                <div><strong>{item.title}</strong><p>{item.detail}</p><small>{item.time}</small></div>
              </article>)}
            </div>
          </section>}
        </div>
        <div className="perfil"><span className="perfil-avatar"><Icon name="user" size={21}/></span><div><strong title={session.user}>{session.user}</strong><small>{session.role || config.role}</small></div></div>
        <button className="salir-rapido" onClick={logout} disabled={loggingOut} aria-label="Cerrar sesión" title="Cerrar sesión"><Icon name="logout" size={19}/></button>
      </header>
      <main className="area-trabajo" id="contenido-principal" tabIndex={-1}><div className="content-limit">
        {sessionError && <p className="login-error" role="alert">{sessionError}</p>}
        {!moduleContent && <div className="pagina-cabecera"><div><p>{config.category}</p><h2>{active === 'resumen' ? config.dashboardTitle : selected.name}</h2><small>{selected.description}</small></div></div>}
        {moduleContent ? <div key={moduleId}>{moduleContent}</div> : (active === 'resumen' ? <>
          <section className="metricas" aria-label="Resumen del sistema">{config.metrics.map(item => <article key={item.title}><div className="metrica-heading"><span>{item.title}</span><span className="metric-icon"><Icon name={item.icon}/></span></div><strong>{item.value}</strong><small>{item.note} · Demo</small></article>)}</section>
          <section className="welcome-panel"><div><span className="section-kicker">TU ESPACIO DE TRABAJO</span><h2>{config.welcomeTitle}</h2><p>{config.welcomeDescription}</p><button className="boton-principal" onClick={() => select(config.actionId)}>{config.actionLabel} <Icon name="arrowRight" size={17}/></button></div><div className="welcome-visual" aria-hidden="true"><Icon name="fileText" size={76}/><span><Icon name="check" size={23}/></span></div></section>
          <section className="quick-section"><div className="section-title"><h2>Accesos rápidos</h2><span>{config.name}</span></div><div className="quick-grid">{quickModules.map(item => <button key={item.id} onClick={() => select(item.id)}><span className="quick-icon"><Icon name={item.icon} size={22}/></span><strong>{item.name}</strong><span>{item.description}</span><Icon className="quick-arrow" name="arrowRight" size={17}/></button>)}</div></section>
        </> : <section className="modulo-vacio"><span className="empty-icon"><Icon name={selected.icon} size={35}/></span><p>{config.name.toUpperCase()}</p><h2>{selected.name}</h2><div>{selected.description}</div><small>El contenido de este módulo se diseñará en la siguiente etapa.</small><button className="boton-secundario" onClick={() => select('resumen')}><Icon name="chevronLeft" size={16}/> Volver al panel principal</button></section>)}
      </div></main>
    </div>
  </div>;
}
