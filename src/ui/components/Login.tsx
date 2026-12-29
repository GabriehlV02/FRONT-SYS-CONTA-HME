import '../styles/LoginFields.css';
import { useState, type FormEvent } from 'react';
import Icon from './Icon';
import { Brand } from './Brand';
import { LoginBalancePanel } from './LoginBalancePanel';
import { LoginFondoFiguras } from './LoginFondoFiguras';
import type { AuthSession, SystemConfig } from '../types';
import { iniciarSesion, readSession, apiFetch } from '../auth';
import { estadoLector, capturarHuella } from '../../flows/usuarios/componentes/HuellasUsuario';
import { useAccesoDactilarAutomatico } from '../useAccesoDactilarAutomatico';
import { leerRespuesta } from '../../flows/usuarios/accesos';

export function Login({
  onLogin,
  config,
  notice,
}: {
  onLogin: (session: AuthSession) => void;
  config: SystemConfig;
  notice?: string;
}) {
  const esContable = config.id === 'contable';
  const [username, setUsername] = useState(() => {
    try {
      return localStorage.getItem(`clinica_${config.id}_usuario`) || '';
    } catch {
      return '';
    }
  });
  const [remember, setRemember] = useState(Boolean(username));
  const minimumPasswordLength =
    config.id === 'clinico' || config.id === 'contable' ? 4 : 6;
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [ayuda, setAyuda] = useState(false);
  const accesoDactilar = useAccesoDactilarAutomatico(esContable && !loading,
    async (signal): Promise<AuthSession> => {
      const estado = await estadoLector().catch(() => { throw new Error('Abre el servicio del lector de huellas en este equipo.'); });
      signal.throwIfAborted();
      if (!estado.disponible) throw new Error(estado.message || 'El lector no está disponible.');
      if (['busy', 'capturing', 'saving', 'identifying'].includes(estado.estado || '')) throw new Error('El lector está ocupado. El acceso automático se reanudará al quedar libre.');
      const ticket = await leerRespuesta<{ datos: string; firma: string }>(await apiFetch('/api/biometria/reto', { method: 'POST', headers: { 'X-HME-Origin': location.origin }, signal }));
      const captura = await capturarHuella(ticket, undefined, undefined, signal);
      signal.throwIfAborted();
      return readSession(await apiFetch('/api/biometria/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(captura), signal }));
    }, onLogin);

  async function enter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError('');
    setLoading(true);
    let nextSession: AuthSession = {
      user: username.trim(),
      role: config.role,
      permissions: [],
    };

    if (config.id === 'contable') {
      try {
        nextSession = await iniciarSesion(username.trim(), password);
      } catch (error) {
        setError(error instanceof Error ? error.message : 'No se pudo conectar con el servidor contable.');
        return;
      } finally {
        setLoading(false);
      }
    }

    try {
      if (remember)
        localStorage.setItem(`clinica_${config.id}_usuario`, username.trim());
      else localStorage.removeItem(`clinica_${config.id}_usuario`);
    } catch {
      /* El acceso tambien funciona sin almacenamiento. */
    }
    onLogin(nextSession);
    setLoading(false);
  }

  const loginForm = (
    <form className={esContable ? 'acceso-contable-form' : 'login-card'} onSubmit={enter}>
      {!esContable && <Brand name={config.name} subtitle={config.subtitle} />}
      <p className="login-kicker">{esContable && <span className="acceso-contable-insignia"><Icon name="asset" size={19} /></span>}{esContable ? 'Acceso exclusivo al sistema contable' : config.loginTitle}</p>
      <h1>Iniciar sesión</h1>
      <p className="login-subtitulo">
        {esContable ? 'Ingresa con tus credenciales institucionales o tu huella dactilar.' : 'Ingresa tus credenciales para acceder al sistema.'}
      </p>
      <label className="login-label" htmlFor="username">
        Usuario
      </label>
      <div className="login-input">
        <Icon name="users" size={19} />
        <input
          id="username"
          required
          pattern=".*\S.*"
          autoComplete="username"
          maxLength={60}
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          placeholder="Ingresa tu usuario"
        />
      </div>
      <label className="login-label" htmlFor="password">
        Contraseña
      </label>
      <div className="login-input">
        <Icon name="asset" size={18} />
        <input
          id="password"
          required
          minLength={minimumPasswordLength}
          type={visible ? 'text' : 'password'}
          autoComplete="current-password"
          maxLength={255}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Ingresa tu contraseña"
        />
        <button
          type="button"
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) => {
            const input = event.currentTarget
              .previousElementSibling as HTMLInputElement;
            const start = input.selectionStart,
              end = input.selectionEnd;
            setVisible(!visible);
            requestAnimationFrame(() => {
              input.focus({ preventScroll: true });
              input.setSelectionRange(start, end);
            });
          }}
          aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          aria-pressed={visible}
        >
          <Icon name={visible ? 'eyeOff' : 'eye'} size={18} />
        </button>
      </div>
      <div className="login-opciones">
        <label>
          <input
            type="checkbox"
            checked={remember}
            onChange={(event) => {
              setRemember(event.target.checked);
              if (!event.target.checked) {
                try {
                  localStorage.removeItem(`clinica_${config.id}_usuario`);
                } catch {
                  /* Almacenamiento opcional. */
                }
              }
            }}
          />{' '}
          Recordar mi usuario
        </label>
        {!esContable && <span>{config.role}</span>}
        {esContable && <button type="button" className="acceso-contable-enlace" aria-expanded={ayuda} aria-controls="acceso-ayuda" onClick={() => setAyuda(v => !v)}>¿Olvidaste tu contraseña?</button>}
      </div>
      {esContable && ayuda && <p className="acceso-contable-ayuda" id="acceso-ayuda" role="status">Para recuperar tu acceso, solicita el restablecimiento de tu contraseña al administrador del sistema del hospital.</p>}
      {(error || notice) && (
        <p className="login-error" role="alert">
          {error || notice}
        </p>
      )}
      <button className="login-submit" type="submit" disabled={loading}>
        {loading ? 'Conectando...' : esContable ? 'Ingresar al sistema' : 'Iniciar sesión'}{' '}
        {!loading && <Icon name="arrowRight" size={18} />}
      </button>
    </form>
  );

  if (esContable) return (
    <main className="acceso-contable">
      <div className="acceso-contable-layout">
        <section className="acceso-contable-institucional" aria-label="Sistema contable Hospital María Esperanza">
          <div className="acceso-contable-marca">
            <img src="/logo-hospital-yo-te-cuido-transparente.png?v=transparente-20261115" alt="Hospital María Esperanza. Yo te cuido." />
          </div>
          <div className="acceso-contable-presentacion">
            <span className="acceso-contable-etiqueta">SISTEMA DE CONTABILIDAD Y FINANZAS</span>
            <h2>Control financiero preciso.<br /><span>Una gestión contable clara para avanzar con confianza.</span></h2>
            <p>Portal de contabilidad, auditoría y presupuestos del Hospital María Esperanza.</p>
            <div className="acceso-contable-areas" aria-label="Áreas del sistema">
              <span><Icon name="cart" size={19} /> Ventas y caja</span>
              <span><Icon name="package" size={19} /> Inventario</span>
              <span><Icon name="chart" size={19} /> Reportes financieros</span>
            </div>
          </div>
          <p className="acceso-contable-pie"><span className="acceso-contable-pie-punto" aria-hidden="true" />Hospital María Esperanza <span aria-hidden="true">/</span> Finanzas y Administración</p>
        </section>
        <section className="acceso-contable-entrada" aria-label="Acceso al sistema">
          <div className="acceso-contable-tarjeta">
            {loginForm}
            <div className="acceso-contable-separador"><span>O ingresa con tu huella dactilar</span></div>
            <button type="button" className="acceso-contable-biometria" onClick={accesoDactilar.reintentar} disabled={loading || accesoDactilar.leyendo} aria-describedby="acceso-huella-descripcion">
              <svg aria-hidden="true" width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M5 10a7 7 0 0 1 14 0v3m-17-3a10 10 0 0 1 20 0M8 11a4 4 0 0 1 8 0v3c0 3-1 5-2 7M11 21c2-3 2-6 2-10a1 1 0 0 0-2 0v3c0 3-1 5-2 6M5 13c0 3-1 5-2 6m5-5c0 2-.4 3.5-1 5m12-3c-.2 2-1 4-2 6" /></svg>
              <span><strong>{accesoDactilar.leyendo ? 'Esperando tu huella…' : 'Ingresar con huella dactilar'}</strong><span id="acceso-huella-descripcion">Coloca tu dedo en el lector biométrico conectado.</span></span><Icon name="arrowRight" size={16} />
            </button>
            <p className="acceso-contable-huella-estado" role="status">{accesoDactilar.mensaje}</p>
          </div>
          <footer className="acceso-contable-footer"><span>Módulo Contable <i aria-hidden="true">·</i> Hospital María Esperanza</span><button type="button" onClick={() => { setAyuda(true); document.getElementById('username')?.focus(); }}>Ayuda de acceso <Icon name="arrowRight" size={12} /></button></footer>
        </section>
      </div>
    </main>
  );

  return (
    <main className={`login-page login-page-${config.id}`}>
      {esContable && <LoginFondoFiguras />}
      {['superior', 'inferior'].map((position) => (
        <svg
          key={position}
          className={`triangulo-fondo triangulo-${position}`}
          viewBox="0 0 500 430"
          aria-hidden="true"
        >
          <path d="M245 20Q265-13 285 20L485 365Q505 400 465 400H65Q25 400 45 365Z" />
        </svg>
      ))}
      <svg
        className="triangulo-fondo triangulo-orbita"
        viewBox="0 0 220 195"
        aria-hidden="true"
      >
        <path d="M101 15Q110 0 119 15L207 166Q216 182 198 182H22Q4 182 13 166Z" />
        <circle cx="193" cy="142" r="6" />
      </svg>
      {['uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis'].map((name) => (
        <svg
          key={name}
          className={`mini-triangulo mini-${name}`}
          viewBox="0 0 100 90"
          aria-hidden="true"
        >
          <path d="M45 8Q50 0 55 8L94 76Q99 85 89 85H11Q1 85 6 76Z" />
        </svg>
      ))}
      {['uno', 'dos', 'tres'].map((name) => (
        <span key={name} aria-hidden="true">
          <i className={`punto punto-${name}`} />
          <i className={`trazo trazo-${name}`} />
        </span>
      ))}
      {esContable ? (
        <div className="login-balance-layout">
          <section className="login-balance-right login-acceso-panel">
            <div className="login-circulos" aria-hidden="true">
              {['uno', 'dos', 'tres', 'cuatro'].map((name) => (
                <span
                  key={`fijo-${name}`}
                  className={`login-circulo login-circulo-${name}`}
                />
              ))}
              {['uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis'].map((name) => (
                <span
                  key={`movil-${name}`}
                  className={`login-circulo-movil login-circulo-movil-${name}`}
                />
              ))}
            </div>
            {loginForm}
          </section>
          <section className="login-balance-left login-ilustracion-panel">
            <LoginBalancePanel subtitle={config.subtitle} />
          </section>
        </div>
      ) : (
        loginForm
      )}
    </main>
  );
}
