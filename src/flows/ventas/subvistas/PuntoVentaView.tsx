import { VencimientoMedicamento } from "../../../ui/components/VencimientoMedicamento";
import { claseVencimiento } from "../../../ui/components/semaforoMedicamentos";
import BuscadorClienteVenta from '../componentes/BuscadorClienteVenta';
import '../componentes/CarritoVenta.css';
import { usePagosAutomaticos } from '../../../utils/usePagosAutomaticos';
import ModalRegistroPaciente from '../../usuarios/subvistas/ModalRegistroPaciente';
import { apiFetch } from '@ui/auth';
import { AvisoTemporal } from '@ui/components/AvisoTemporal';
import { useEffect, useMemo, useState } from 'react';
import Icon from '@ui/components/Icon';
import { useRef } from 'react';
import { createPortal } from 'react-dom';
import { SelectMenu } from '@ui/components/SelectMenu';
import {
  type ItemVenta,
  type TipoVenta,
} from '../datos/catalogoVentas';
import { cargarCatalogoAutorizado, type AlmacenVenta, type CajaVenta } from '../datos/cargarCatalogo';

type Linea = ItemVenta & { cantidad: number };
type Pago = { id: number; metodo: string; monto: string };
type TipoCuentaNueva = 'Deuda' | 'Internación';
type ServicioLaboratorio = ItemVenta & { categoria: string };
type Cliente = {
  id?: string;
  paciente_id?: string;
  nombre: string;
  documento: string;
  correo: string;
  celular: string;
  direccion: string;
};
const money = (value: number) => `Bs ${value.toFixed(2)}`;
const nuevoPago = (id: number): Pago => ({ id, metodo: 'Efectivo', monto: '' });

export function PuntoVentaView() {
  const [catalogoVentas, setCatalogo] = useState<ItemVenta[]>([]);
  const [almacenes, setAlmacenes] = useState<AlmacenVenta[]>([]);
  const [cajas, setCajas] = useState<CajaVenta[]>([]);
  const [cajaId, setCajaId] = useState('');
  const [almacen, setAlmacen] = useState('');
  const [cargandoCatalogo, setCargandoCatalogo] = useState(true);
  const [cobrando, setCobrando] = useState(false);
  const [ventaId, setVentaId] = useState(() => crypto.randomUUID());
  async function cargarCatalogo() {
    const resultado = await cargarCatalogoAutorizado();
    setCatalogo(resultado.data);
    setCajas(resultado.cajas || []);
    const siguienteCaja = resultado.cajas?.find(c => String(c.id) === cajaId) || resultado.cajas?.[0];
    setCajaId(String(siguienteCaja?.id ?? ''));
    const almacenesDeCaja = resultado.almacenes.filter(a => siguienteCaja?.almacenIds.includes(a.id));
    setAlmacenes(resultado.almacenes);
    setAlmacen(actual => almacenesDeCaja.some(a => String(a.id) === actual) ? actual : String(almacenesDeCaja[0]?.id ?? ''));
  }
  useEffect(() => { cargarCatalogo().catch(e => { setCatalogo([]); setAlmacenes([]); setCajas([]); setMensaje(e.message); }).finally(() => setCargandoCatalogo(false)); }, []);
  const cajaActual = cajas.find(item => String(item.id) === cajaId);
  const cambiarCaja = (id: string) => {
    if (lineas.length && !window.confirm('Cambiar la caja vaciará los productos actuales del carrito. ¿Deseas continuar?')) return;
    const seleccionada = cajas.find(item => String(item.id) === id);
    setCajaId(id);
    const almacenesFiltrados = almacenes.filter(a => seleccionada?.almacenIds.includes(a.id));
    setAlmacen(String(almacenesFiltrados[0]?.id ?? ''));
    setLineas([]);
  };  const [busqueda, setBusqueda] = useState('');
  const [tipo, setTipo] = useState<'Todos' | TipoVenta>('Todos');
  const [contextoDestino, setContextoDestino] = useState<HTMLElement | null>(null);
  const [cantidadVisible, setCantidadVisible] = useState(5);
  const [paginaCatalogo, setPaginaCatalogo] = useState(1);
  const [columnasGaleria, setColumnasGaleria] = useState(1);
  const galeriaRef = useRef<HTMLDivElement>(null);
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [cliente, setCliente] = useState<Cliente>({
    nombre: '',
    documento: '',
    correo: '',
    celular: '',
    direccion: '',
  });
  const [buscarPaciente, setBuscarPaciente] = useState('');
  const [registroPacienteAbierto, setRegistroPacienteAbierto] = useState(false);
  const [errorPacientes, setErrorPacientes] = useState('');
  const [cargandoPacientes, setCargandoPacientes] = useState(false);
  const [consultaResultados, setConsultaResultados] = useState('');
  const [clienteModo, setClienteModo] = useState<
    'inicio' | 'buscar' | 'registrar'
  >('inicio');
  const [clienteSeleccionado, setClienteSeleccionado] = useState(false);
  const [clienteExpandido, setClienteExpandido] = useState(false);
  const [clientesRegistrados, setClientesRegistrados] = useState<Cliente[]>([]);
  const [avisoClienteDuplicado, setAvisoClienteDuplicado] = useState('');
  const [descuento, setDescuento] = useState('');
  const [pagos, setPagos] = useState<Pago[]>([nuevoPago(1)]);
  const [mensaje, setMensaje] = useState('');
  const [nitFactura, setNitFactura] = useState('');
  const [ventaCobrada, setVentaCobrada] = useState(false);
  const [cuentaModalAbierta, setCuentaModalAbierta] = useState(false);
  const [tipoCuentaNueva, setTipoCuentaNueva] = useState<TipoCuentaNueva>('Deuda');
  const [cuentaPaciente, setCuentaPaciente] = useState({ paciente_id:'', nombre: '', documento: '', celular: '' });
  const [pacientesCuenta, setPacientesCuenta] = useState<{id:string;nombres:string;apellido_paterno:string;apellido_materno:string;ci:string;telefono?:string}[]>([]);
  const [buscarCuentaPaciente, setBuscarCuentaPaciente] = useState('');
  useEffect(()=>{if(!cuentaModalAbierta)return;const controller=new AbortController();const timer=window.setTimeout(()=>{void apiFetch('/api/v1/pacientes?por_pagina=100&buscar='+encodeURIComponent(buscarCuentaPaciente),{signal:controller.signal}).then(async r=>{const datos=await r.json();if(!r.ok)throw new Error(datos.message || 'No se pudieron consultar los pacientes.');setPacientesCuenta(datos.data);}).catch(causa=>{if(!controller.signal.aborted)setMensaje((causa as Error).message);});},200);return()=>{controller.abort();window.clearTimeout(timer);};},[cuentaModalAbierta,buscarCuentaPaciente]);
  const [laboratoriosAbiertos, setLaboratoriosAbiertos] = useState(false);
  const [laboratoriosSeleccionados, setLaboratoriosSeleccionados] = useState<string[]>([]);
  useEffect(() => {
    setContextoDestino(document.getElementById('ventas-contexto-slot'));
  }, []);
  useEffect(() => {
    setClientesRegistrados([]);
    setErrorPacientes('');
    setConsultaResultados('');
    if(clienteModo !== 'buscar' || !buscarPaciente.trim()) {setCargandoPacientes(false);return;}
    setCargandoPacientes(true);
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const buscar = encodeURIComponent(buscarPaciente.trim());
        const respuestas = await Promise.all([apiFetch('/api/v1/clientes?buscar='+buscar,{signal:controller.signal}),apiFetch('/api/v1/pacientes?por_pagina=20&buscar='+buscar,{signal:controller.signal})]);
        if(respuestas.some(r=>!r.ok)) throw new Error('No se pudieron consultar clientes y pacientes.');
        const [clientes,pacientes] = await Promise.all(respuestas.map(r=>r.json()));
        const registros: Cliente[] = clientes.data.map((c: any)=>({id:c.id,paciente_id:c.paciente_id,nombre:c.nombre_razon_social,documento:c.nit_ci || '',correo:c.correo || '',celular:c.telefono || '',direccion:''}));
        for(const p of pacientes.data) { if(!registros.some(c=>c.documento===p.ci)) registros.push({paciente_id:p.id,nombre:[p.nombres,p.apellido_paterno,p.apellido_materno].join(' '),documento:p.ci,correo:'',celular:p.telefono || '',direccion:p.direccion_domicilio || ''}); }
        if(!controller.signal.aborted){setClientesRegistrados(registros);setConsultaResultados(buscarPaciente);setErrorPacientes('');}
      } catch(causa) {if(!controller.signal.aborted){setClientesRegistrados([]);setErrorPacientes((causa as Error).message);}}
      finally {if(!controller.signal.aborted)setCargandoPacientes(false);}
    },250);
    return ()=>{controller.abort();window.clearTimeout(timer);};
  },[buscarPaciente,clienteModo]);
  const codigoCuentaNueva = tipoCuentaNueva === 'Internación' ? 'INT-1050' : 'DEU-1050';
  const serviciosLaboratorio: ServicioLaboratorio[] = catalogoVentas.filter((item) => item.tipo === 'Servicio').map((item) => ({ ...item, categoria: 'Servicios disponibles' }));
  const totalLaboratorios = serviciosLaboratorio.filter((servicio) => laboratoriosSeleccionados.includes(servicio.id)).reduce((total, servicio) => total + servicio.precio, 0);
  const resultados = useMemo(
    () =>
      catalogoVentas.filter(
        (item) =>
          (item.almacenId === undefined || String(item.almacenId) === almacen) &&
          (tipo === 'Todos' || item.tipo === tipo) &&
          `${item.nombre} ${item.codigo} ${item.tipo}`
            .toLowerCase()
            .includes(busqueda.toLowerCase()),
      ),
    [busqueda, tipo, catalogoVentas, almacen],
  );
  useEffect(() => {
    if (!galeriaRef.current) return;
    const galeria = galeriaRef.current;
    const medir = () => {
      const columnas = getComputedStyle(galeria).gridTemplateColumns
        .split(' ')
        .filter(Boolean).length;
      setColumnasGaleria(Math.max(1, columnas));
    };
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(galeria);
    return () => observador.disconnect();
  }, []);

  const elementosPorPagina = cantidadVisible * columnasGaleria;
  const totalPaginasCatalogo = Math.max(1, Math.ceil(resultados.length / elementosPorPagina));
  const paginaCatalogoActual = Math.min(paginaCatalogo, totalPaginasCatalogo);
  const resultadosPagina = resultados.slice(
    (paginaCatalogoActual - 1) * elementosPorPagina,
    paginaCatalogoActual * elementosPorPagina,
  );
  const subtotal = lineas.reduce(
    (total, linea) => total + linea.precio * linea.cantidad,
    0,
  );
  const descuentoAplicado = Math.min(
    Math.max(Number(descuento) || 0, 0),
    subtotal,
  );
  const total = subtotal - descuentoAplicado;
  const pagado = pagos.reduce(
    (totalPago, pago) => totalPago + Math.max(Number(pago.monto) || 0, 0),
    0,
  );
  const pendiente = Math.max(Math.round((total - pagado) * 100), 0) / 100;
  const cambio = Math.max(Math.round((pagado - total) * 100), 0) / 100;
  usePagosAutomaticos(total, pagos, setPagos);
  const agregar = (item: ItemVenta) => {
    if (!cajaId) { setMensaje('Selecciona una caja habilitada antes de agregar productos.'); return; }
    if (item.tipo !== 'Servicio' && !almacen) { setMensaje('Selecciona un almacén de salida antes de agregar productos.'); return; }
    setLineas((actual) =>
      actual.some((linea) => linea.id === item.id)
        ? actual.map((linea) =>
            linea.id === item.id
              ? { ...linea, cantidad: linea.cantidad + 1 }
              : linea,
          )
        : [...actual, { ...item, cantidad: 1 }],
    );
  };
  const cantidad = (id: string, delta: number) =>
    setLineas((actual) =>
      actual
        .map((linea) =>
          linea.id === id
            ? { ...linea, cantidad: Math.max(0, linea.cantidad + delta) }
            : linea,
        )
        .filter((linea) => linea.cantidad),
    );
  const escribirCantidad = (id: string, valor: string) => {
    // Solo se permiten cantidades enteras positivas, incluso al pegar texto.
    if (!/^\d+$/.test(valor)) return;
    const nuevaCantidad = Number(valor);
    if (!Number.isSafeInteger(nuevaCantidad) || nuevaCantidad < 1 || nuevaCantidad > 100000) return;
    setLineas((actual) => actual.map((linea) => linea.id === id ? { ...linea, cantidad: nuevaCantidad } : linea));
  };
  const quitar = (id: string) =>
    setLineas((actual) => actual.filter((linea) => linea.id !== id));
  const cambiarPago = (id: number, campo: 'metodo' | 'monto', valor: string) =>
    setPagos((actual) =>
      actual.map((pago) =>
        pago.id === id ? { ...pago, [campo]: valor } : pago,
      ),
    );
  const actualizarCliente = (campo: keyof Cliente, valor: string) =>
    setCliente((actual) => ({ ...actual, [campo]: valor }));
  const usarCliente = (registro: Cliente) => {
    setCliente({ ...registro });
    setClienteSeleccionado(true);
    setClienteModo('inicio');
    setClienteExpandido(false);
  };
  const guardarCliente = async () => {
    if (!cliente.nombre.trim() || !cliente.documento.trim()) return;
    const existente = clientesRegistrados.find((registro) => registro.documento.trim().toLowerCase() === cliente.documento.trim().toLowerCase());
    if (existente) {
      usarCliente(existente);
      setAvisoClienteDuplicado('Este Carnet de Identidad ya está registrado con un paciente.');
      return;
    }
    try {
      const respuesta = await apiFetch('/api/v1/clientes', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({nombre_razon_social:cliente.nombre,nit_ci:cliente.documento,telefono:cliente.celular,correo:cliente.correo || null}),
      });
      const resultado = await respuesta.json();
      if (respuesta.status === 409 && resultado.data) {
        usarCliente(resultado.data as Cliente);
        setAvisoClienteDuplicado('Este Carnet de Identidad ya está registrado con un paciente.');
        return;
      }
      if (!respuesta.ok) throw new Error(resultado.message || 'No se pudo registrar el paciente.');
      const dato = resultado.data;
      const registrado: Cliente = {id:dato.id,nombre:dato.nombre_razon_social,documento:dato.nit_ci || '',celular:dato.telefono || '',correo:dato.correo || '',direccion:''};
      setClientesRegistrados((actuales) => [registrado, ...actuales]);
      usarCliente(registrado);
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : 'No se pudo registrar el paciente.');
    }
  };
  const cobrar = async () => {
    if (!lineas.length || pendiente > 0 || cobrando) return;
    if(!clienteSeleccionado) {setMensaje('Selecciona un cliente o paciente para registrar el cobro.');return;}
    setCobrando(true);
    try {
      let clienteId = cliente.id;
      if(!clienteId) {
        const respuesta = await apiFetch('/api/v1/clientes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(cliente.paciente_id ? {paciente_id:cliente.paciente_id} : {nombre_razon_social:cliente.nombre,nit_ci:cliente.documento,telefono:cliente.celular})});
        const datos = await respuesta.json();
        if(!respuesta.ok) throw new Error(datos.message || 'No se pudo vincular el paciente.');
        clienteId=datos.data.id;setCliente(actual=>({...actual,id:clienteId}));
      }
      if (!cajaId) throw new Error('No tienes una caja habilitada para registrar ventas.');
      if (lineas.some(linea => linea.tipo !== 'Servicio') && !almacen) throw new Error('Selecciona el almacén de salida para los productos.');
      const r = await apiFetch('/api/v1/ventas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cliente_id:clienteId, caja_id:Number(cajaId), almacen_id:almacen ? Number(almacen) : null, detalles:lineas.map(l=>({codigo_item:l.codigo,nombre_item:l.nombre,tipo_item:l.tipo,cantidad:l.cantidad,precio_unitario:l.precio})),descuento:descuentoAplicado }) });
      const resultado = await r.json();
      if (!r.ok) throw new Error(resultado.message || 'No se pudo registrar la venta');
      setMensaje('Venta registrada y vinculada al cliente o paciente.');
      setVentaCobrada(true);
      setLineas([]); setPagos([nuevoPago(Date.now())]); setDescuento(''); setVentaId(crypto.randomUUID());
      await cargarCatalogo();
    } catch(e) { setMensaje(e instanceof Error ? e.message : 'Error al cobrar'); await cargarCatalogo().catch(() => {}); }
    finally { setCobrando(false); }
  };
  const emitirFactura = () => {
    if (!ventaCobrada) { setMensaje('Primero registra el cobro para poder emitir la factura.'); return; }
    if (!nitFactura.trim()) { setMensaje('Ingresa el NIT para emitir la factura.'); return; }
    setMensaje('La emisión de facturas todavía no está conectada al servicio SIAT. No se generó ninguna factura.');

  };

  return (
    <section className="punto-venta punto-pos">{registroPacienteAbierto && <ModalRegistroPaciente onCerrar={()=>setRegistroPacienteAbierto(false)} onRegistrado={p=>usarCliente({paciente_id:p.id,nombre:[p.nombres,p.apellido_paterno,p.apellido_materno].join(' '),documento:p.ci,correo:'',celular:p.telefono || '',direccion:p.direccion_domicilio || ''})} />}
      {avisoClienteDuplicado && createPortal(
        <div className="cliente-duplicado-capa" role="alertdialog" aria-modal="true" aria-labelledby="cliente-duplicado-titulo">
          <div className="cliente-duplicado-dialogo">
            <span className="cliente-duplicado-icono"><Icon name="user" size={24} /></span>
            <h2 id="cliente-duplicado-titulo">Paciente ya registrado</h2>
            <p>{avisoClienteDuplicado}</p>
            <button type="button" onClick={() => setAvisoClienteDuplicado('')}>Entendido</button>
          </div>
        </div>, document.body,
      )}
      {contextoDestino && createPortal(<header className="punto-pos-cabecera punto-pos-contexto">
        <div className="punto-contexto"><label><select aria-label="Almacén de salida" value={almacen} onChange={e => { setAlmacen(e.target.value); setLineas([]); }}><option value="">Seleccionar almacén</option>{almacenes.filter(a => cajaActual?.almacenIds.includes(a.id)).map(a => <option key={a.id} value={a.id}>{a.nombre}</option>)}</select></label>
          <label><input aria-label="Sucursal de la caja" value={cajaActual?.sucursal || ''} readOnly placeholder="Selecciona una caja" /></label>
          <label><select aria-label="Seleccionar caja" value={cajaId} onChange={event => cambiarCaja(event.target.value)}><option value="">Seleccionar caja</option>{cajas.map(item => <option key={item.id} value={item.id}>{item.nombre} · {item.codigo}</option>)}</select></label>
        </div>
      </header>, contextoDestino)}
      <div className="punto-pos-layout">
        <section className="punto-catalogo">
          {!cargandoCatalogo && !cajas.length && <AvisoTemporal tipo="advertencia" mensaje="No hay cajas habilitadas. Solicita que asignen una caja a tu usuario para iniciar ventas." />}
          <div className="punto-busquedas">
            <label>
              <Icon name="search" size={17} />
              <input
                value={busqueda}
                onChange={(event) => { setBusqueda(event.target.value); setPaginaCatalogo(1); }}
                placeholder="Buscar producto por nombre, código de barras o categoría…"
              />
            </label>
            <button type="button" className="punto-acceso-laboratorios" onClick={() => setLaboratoriosAbiertos(true)}>
              Laboratorios
            </button>
            <button type="button" className="punto-acceso-internacion" onClick={() => setCuentaModalAbierta(true)}>
              + Cuenta
            </button>
          </div>
          <div className="punto-catalogo-filtros">
            <div className="punto-categorias">
              {(['Todos', 'Producto', 'Insumo', 'Servicio'] as const).map(
                (opcion) => (
                  <button
                    type="button"
                    className={tipo === opcion ? 'activo' : ''}
                    aria-pressed={tipo === opcion}
                    key={opcion}
                    onClick={() => { setTipo(opcion); setPaginaCatalogo(1); }}
                  >
                    {opcion}
                  </button>
                ),
              )}
            </div>
            <div className="punto-vista-controles">
              <label className="punto-cantidad-visible">
                <span>Filas</span>
                <SelectMenu
                  ariaLabel="Cantidad de productos y servicios visibles"
                  value={String(cantidadVisible)}
                  options={['5', '10', '15']}
                  onChange={(valor) => { setCantidadVisible(Number(valor)); setPaginaCatalogo(1); }}
                />
              </label>

              <div className="punto-paginacion-catalogo" aria-label="Paginación del catálogo">
                <button type="button" disabled={paginaCatalogoActual === 1} onClick={() => setPaginaCatalogo(paginaCatalogoActual - 1)} aria-label="Página anterior">‹</button>
                <span>{paginaCatalogoActual}/{totalPaginasCatalogo}</span>
                <button type="button" disabled={paginaCatalogoActual === totalPaginasCatalogo} onClick={() => setPaginaCatalogo(paginaCatalogoActual + 1)} aria-label="Página siguiente">›</button>
              </div>
            </div>
          </div>
          {mensaje && (/registrada|emitida| creada /i.test(mensaje) ? <AvisoTemporal mensaje={mensaje} /> : (
            <p
              className={`punto-aviso ${mensaje.includes('agregado') ? 'exito' : ''}`}
            >
              {mensaje}
            </p>
          ))}

            <div className="punto-tarjetas" ref={galeriaRef}>
              {resultadosPagina.map((item) => (
              <article key={item.id} className={item.tipo !== 'Servicio' ? claseVencimiento(item.fechaVencimiento) : undefined}>
                <div className="punto-tarjeta-info">
                  <small>{item.codigo}</small>
                  <strong>{item.nombre}</strong>
                  {item.tipo !== 'Servicio' && <VencimientoMedicamento fecha={item.fechaVencimiento} />}
                  <span>
                    {item.tipo}
                    {item.stock !== undefined ? ` · Stock ${item.stock}` : ''}
                  </span>
                </div>
                <footer>
                  <div>
                    <b>{money(item.precio)}</b>
                    <small>{item.tipo}</small>
                  </div>
                  <button type="button" disabled={!cajaId || (item.tipo !== 'Servicio' && !almacen)} onClick={() => agregar(item)}>
                    <Icon name="plus" size={16} /> Agregar
                  </button>
                </footer>
              </article>
              ))}
              {!resultadosPagina.length && <div className="punto-catalogo-vacio" role="status"><Icon name="search" size={22} /><strong>{busqueda ? 'No encontramos coincidencias' : 'No hay artículos para mostrar'}</strong><span>{busqueda ? 'Prueba con otro nombre o código.' : 'Cambia el tipo de artículo o revisa el almacén seleccionado.'}</span></div>}
            </div>

          <footer className="punto-paginacion-inferior" aria-label="Paginación del catálogo">
            <span className="punto-paginacion-resumen">
              Mostrando <strong>{resultados.length ? (paginaCatalogoActual - 1) * elementosPorPagina + 1 : 0}–{Math.min(paginaCatalogoActual * elementosPorPagina, resultados.length)}</strong> de <strong>{resultados.length}</strong>
              <small> · {cantidadVisible} filas × {columnasGaleria} por fila</small>
            </span>
            <div className="punto-paginacion-navegacion">
              <button type="button" disabled={paginaCatalogoActual === 1} onClick={() => setPaginaCatalogo(paginaCatalogoActual - 1)}>
                <Icon name="chevronLeft" size={16} /> Anterior
              </button>
              <span>Página <strong>{paginaCatalogoActual}</strong> de {totalPaginasCatalogo}</span>
              <button type="button" disabled={paginaCatalogoActual === totalPaginasCatalogo} onClick={() => setPaginaCatalogo(paginaCatalogoActual + 1)}>
                Siguiente <Icon name="chevronRight" size={16} />
              </button>
            </div>
          </footer>
        </section>
        <aside className="punto-carrito carrito-renovado">
          <header>
            <div>
              <p>Resumen de venta</p>
              <strong>
                {lineas.reduce(
                  (totalLineas, linea) => totalLineas + linea.cantidad,
                  0,
                )}{' '}
                productos
              </strong>
            </div>
            <Icon name="cart" size={24} />
          </header>
          <section
            className={`punto-cliente ${clienteSeleccionado ? 'cliente-seleccionado' : ''}`}
          >
            <header>
              <strong><Icon name="user" size={17} /> Cliente o paciente</strong>
              {clienteSeleccionado && (
                <button
                  className="cliente-cambiar"
                  type="button"
                  onClick={() => {
                    setClienteSeleccionado(false);
                    setClienteModo('inicio');
                  }}
                >
                  Cambiar
                </button>
              )}
            </header>
            {!clienteSeleccionado && clienteModo === 'inicio' && (
              <div className="cliente-acciones">
                <button type="button" onClick={() => {setBuscarPaciente('');setClienteModo('buscar');}}>
                  <Icon name="search" size={15} /> Buscar cliente o paciente
                </button>
                <button
                  type="button"
                  onClick={() => setClienteModo('registrar')}
                >
                  <Icon name="plus" size={15} /> Registrar cliente
                </button><button type="button" onClick={()=>setRegistroPacienteAbierto(true)}><Icon name="patient" size={16} /> Registrar paciente</button>
              </div>
            )}
            {!clienteSeleccionado && clienteModo === 'buscar' && (
              <div className="cliente-busqueda">
                <BuscadorClienteVenta consulta={buscarPaciente}
                  registros={consultaResultados === buscarPaciente ? clientesRegistrados : []}
                  cargando={cargandoPacientes || (!!buscarPaciente.trim() && consultaResultados !== buscarPaciente && !errorPacientes)}
                  error={errorPacientes}
                  onChange={valor => {setBuscarPaciente(valor);setErrorPacientes('');}}
                  onSelect={usarCliente} />
                <button
                  className="cliente-secundario"
                  type="button"
                  onClick={() => setClienteModo('inicio')}
                >
                  Cancelar
                </button>
              </div>
            )}
            {!clienteSeleccionado && clienteModo === 'registrar' && (
              <div className="cliente-formulario">
                <input
                  value={cliente.nombre}
                  onChange={(event) =>
                    actualizarCliente('nombre', event.target.value)
                  }
                  placeholder="Nombre o razón social *"
                />
                <input
                  value={cliente.documento}
                  onChange={(event) =>
                    actualizarCliente('documento', event.target.value)
                  }
                  placeholder="NIT / CI *"
                />
                <input
                  value={cliente.correo}
                  onChange={(event) =>
                    actualizarCliente('correo', event.target.value)
                  }
                  placeholder="Correo electrónico"
                />
                <input
                  value={cliente.celular}
                  onChange={(event) =>
                    actualizarCliente('celular', event.target.value)
                  }
                  placeholder="Número de celular"
                />
                <input
                  value={cliente.direccion}
                  onChange={(event) =>
                    actualizarCliente('direccion', event.target.value)
                  }
                  placeholder="Dirección fiscal"
                />
                <div>
                  <button type="button" onClick={guardarCliente}>
                    Guardar cliente
                  </button>
                  <button
                    className="cliente-secundario"
                    type="button"
                    onClick={() => setClienteModo('inicio')}
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}
            {clienteSeleccionado && (
              <>
                <button
                  className="cliente-resumen"
                  type="button"
                  onClick={() => setClienteExpandido((actual) => !actual)}
                  aria-expanded={clienteExpandido}
                >
                  <span>
                    <small>Nombre o razón social</small>
                    <b>{cliente.nombre}</b>
                  </span>
                  <span>
                    <small>NIT / CI</small>
                    <b>{cliente.documento}</b>
                  </span>
                  <Icon name="chevronDown" size={18} />
                </button>
                {clienteExpandido && (
                  <div className="cliente-formulario cliente-detalle">
                    <input
                      value={cliente.correo}
                      onChange={(event) =>
                        actualizarCliente('correo', event.target.value)
                      }
                      placeholder="Correo electrónico"
                    />
                    <input
                      value={cliente.celular}
                      onChange={(event) =>
                        actualizarCliente('celular', event.target.value)
                      }
                      placeholder="Número de celular"
                    />
                    <input
                      value={cliente.direccion}
                      onChange={(event) =>
                        actualizarCliente('direccion', event.target.value)
                      }
                      placeholder="Dirección fiscal"
                    />
                    <small>Datos complementarios para la factura.</small>
                  </div>
                )}
              </>
            )}
          </section>
          <div className="punto-carrito-lineas">
            {lineas.length ? (
              lineas.map((linea) => (
                <article key={linea.id}>
                  <strong>{linea.nombre}</strong>
                  {linea.tipo !== 'Servicio' && <VencimientoMedicamento fecha={linea.fechaVencimiento} />}
                  <small>{money(linea.precio)} c/u</small>
                  <div>
                    <button
                      type="button"
                      onClick={() => cantidad(linea.id, -1)}
                    >
                      −
                    </button>
                    <input
                      className="punto-cantidad-input"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      aria-label={`Cantidad de ${linea.nombre}`}
                      value={String(linea.cantidad)}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => escribirCantidad(linea.id, e.target.value)}
                    />
                    <button type="button" onClick={() => cantidad(linea.id, 1)}>
                      +
                    </button>
                    <span>{money(linea.precio * linea.cantidad)}</span>
                    <button
                      className="punto-quitar"
                      type="button"
                      aria-label={`Eliminar ${linea.nombre} de la cuenta`}
                      title="Eliminar producto"
                      onClick={() => quitar(linea.id)}
                    >
                      ×
                    </button>
                  </div>
                </article>
              ))
            ) : (
              <div className="carrito-vacio"><span><Icon name="cart" size={24} /></span><strong>Tu carrito está vacío</strong><p>Agrega productos o servicios para comenzar.</p></div>
            )}
          </div>
          <section className="punto-resumen">
            <div>
              <span>Subtotal</span>
              <b>{money(subtotal)}</b>
            </div>
            <label>
              Descuento (Bs)
              <input
                type="number"
                min="0"
                value={descuento}
                onChange={(event) => setDescuento(event.target.value)}
                placeholder="0.00"
              />
            </label>
            <div className="punto-total">
              <span>Total a cobrar</span>
              <b>{money(total)}</b>
            </div>
          </section>
          <section className="punto-facturacion">
            <label>NIT para factura <small>Opcional: déjalo vacío si no requiere factura.</small><input value={nitFactura} onChange={event => setNitFactura(event.target.value)} inputMode="numeric" maxLength={20} placeholder="NIT" /></label>
          </section>
          <section className="punto-pago-mixto">
            <header>
              <div>
                <strong>Medios de pago</strong>
                <small>Puedes combinar distintos métodos</small>
              </div>
              <Icon name="cash" size={20} />
            </header>
            {pagos.map((pago) => (
              <div className="punto-pago-fila" key={pago.id}>
                <select
                  aria-label="Método de pago"
                  value={pago.metodo}
                  onChange={(event) =>
                    cambiarPago(pago.id, 'metodo', event.target.value)
                  }
                >
                  <option>Efectivo</option>
                  <option>QR</option>
                  <option>Tarjeta</option>
                  <option>Transferencia</option>
                </select>
                <input
                  type="number"
                  min="0"
                  value={pago.monto}
                  aria-label="Monto del pago en bolivianos"
                  onChange={(event) =>
                    cambiarPago(pago.id, 'monto', event.target.value)
                  }
                  placeholder="Monto"
                />
                {pagos.length > 1 && (
                  <button
                    type="button"
                    aria-label="Eliminar método de pago"
                    onClick={() =>
                      setPagos((actual) =>
                        actual.filter((item) => item.id !== pago.id),
                      )
                    }
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
            <button
              className="punto-agregar-pago"
              type="button"
              onClick={() =>
                setPagos((actual) => [...actual, nuevoPago(Date.now())])
              }
            >
              <Icon name="plus" size={15} /> Agregar método de pago
            </button>
            {pagos.some((pago) => pago.metodo === 'QR' && Number(pago.monto) > 0) && (
              <button
                className="punto-generar-qr"
                type="button"
                disabled
                title="Disponible cuando se integre la API bancaria"
              >
                Generar QR
              </button>
            )}
            <div className="punto-pago-totales">
              <span>
                Total pagado <b>{money(pagado)}</b>
              </span>
              <span>
                Saldo pendiente <b>{money(pendiente)}</b>
              </span>
              {cambio > 0 && (
                <span>
                  Cambio <b>{money(cambio)}</b>
                </span>
              )}
            </div>
          </section>
          <div className="punto-acciones-venta"><button className="punto-cobrar" type="button" disabled={!lineas.length || pendiente > 0 || cobrando} onClick={cobrar}><Icon name="cash" size={17} /> {cobrando ? 'Cobrando…' : 'Cobrar'}</button><button className="punto-facturar" type="button" disabled={!ventaCobrada || !nitFactura.trim()} onClick={emitirFactura}><Icon name="fileText" size={17} /> Emitir factura</button></div>
        </aside>
      </div>
      {laboratoriosAbiertos && <div className="laboratorios-modal-fondo" role="presentation" onMouseDown={() => setLaboratoriosAbiertos(false)}>
        <section className="laboratorios-modal" role="dialog" aria-modal="true" aria-labelledby="laboratorios-titulo" onMouseDown={(event) => event.stopPropagation()}>
          <header><div><p>CATÁLOGO DE SERVICIOS</p><h2 id="laboratorios-titulo">Laboratorios</h2><small>Selecciona los estudios para agregarlos al carrito.</small></div><button type="button" aria-label="Cerrar" onClick={() => setLaboratoriosAbiertos(false)}><Icon name="close" size={18} /></button></header>
          <div className="laboratorios-modal-cuerpo">{[...new Set(serviciosLaboratorio.map((servicio) => servicio.categoria))].map((categoria) => <section key={categoria}><h3>{categoria}</h3>{serviciosLaboratorio.filter((servicio) => servicio.categoria === categoria).map((servicio) => <label key={servicio.id}><input type="checkbox" checked={laboratoriosSeleccionados.includes(servicio.id)} onChange={() => setLaboratoriosSeleccionados((actual) => actual.includes(servicio.id) ? actual.filter((id) => id !== servicio.id) : [...actual, servicio.id])} /><span>{servicio.nombre}</span><b>{money(servicio.precio)}</b></label>)}</section>)}</div>
          <footer><div><small>{laboratoriosSeleccionados.length} estudios seleccionados</small><strong>{money(totalLaboratorios)}</strong></div><span><button type="button" className="laboratorios-limpiar" onClick={() => setLaboratoriosSeleccionados([])}>Deseleccionar</button><button type="button" className="laboratorios-agregar" disabled={!laboratoriosSeleccionados.length} onClick={() => { serviciosLaboratorio.filter((servicio) => laboratoriosSeleccionados.includes(servicio.id)).forEach(agregar); setLaboratoriosSeleccionados([]); setLaboratoriosAbiertos(false); }}>Agregar al carrito</button></span></footer>
        </section>
      </div>}
      {cuentaModalAbierta && <div className="cuenta-modal-fondo" role="presentation" onMouseDown={() => setCuentaModalAbierta(false)}>
        <section className="cuenta-modal" role="dialog" aria-modal="true" aria-labelledby="cuenta-modal-titulo" onMouseDown={(event) => event.stopPropagation()}>
          <header><div><p>NUEVA CUENTA</p><h2 id="cuenta-modal-titulo">Registrar cuenta</h2><small>Selecciona el tipo de cuenta y registra los datos del paciente.</small></div><button type="button" aria-label="Cerrar" onClick={() => setCuentaModalAbierta(false)}><Icon name="close" size={18} /></button></header>
          <div className="cuenta-modal-cuerpo">
            <fieldset><legend>Tipo de cuenta</legend><div className="cuenta-tipo-opciones">{(['Deuda', 'Internación'] as const).map((opcion) => <button key={opcion} type="button" className={tipoCuentaNueva === opcion ? 'activo' : ''} onClick={() => setTipoCuentaNueva(opcion)}>{opcion}</button>)}</div></fieldset>
            <div className="cuenta-codigo"><span>Código asignado automáticamente</span><strong>{codigoCuentaNueva}</strong></div>
            <fieldset><legend>Datos del cliente / paciente</legend><div className="cuenta-modal-campos"><label>Nombre completo<input aria-label="Buscar paciente para cuenta" value={buscarCuentaPaciente} onChange={e=>setBuscarCuentaPaciente(e.target.value)} placeholder="Buscar por nombre o CI"/><select aria-label="Paciente de la cuenta" value={cuentaPaciente.paciente_id} onChange={e=>{const p=pacientesCuenta.find(p=>p.id===e.target.value);setCuentaPaciente(p?{paciente_id:p.id,nombre:[p.nombres,p.apellido_paterno,p.apellido_materno].join(' '),documento:p.ci,celular:p.telefono || ''}:{paciente_id:'',nombre:'',documento:'',celular:''});}}><option value="">Seleccionar paciente registrado</option>{pacientesCuenta.map(p=><option key={p.id} value={p.id}>{[p.nombres,p.apellido_paterno,p.apellido_materno].join(' ')} · {p.ci}</option>)}</select></label><label>CI / NIT<input value={cuentaPaciente.documento} onChange={(event) => setCuentaPaciente((actual) => ({ ...actual, documento: event.target.value }))} placeholder="Documento de identidad" /></label><label>Celular<input value={cuentaPaciente.celular} onChange={(event) => setCuentaPaciente((actual) => ({ ...actual, celular: event.target.value }))} placeholder="Número de contacto" /></label></div></fieldset>
          </div>
          <footer><button type="button" className="cuenta-cancelar" onClick={() => setCuentaModalAbierta(false)}>Cancelar</button><button type="button" className="cuenta-crear" onClick={() => { if (!cuentaPaciente.nombre.trim() || !cuentaPaciente.documento.trim()) { setMensaje('Completa el nombre y CI/NIT para crear la cuenta.'); return; } setMensaje('La creación de cuentas aún no está conectada al servidor. No se guardó ningún dato.'); setCuentaModalAbierta(false); setCuentaPaciente({ paciente_id:'', nombre: '', documento: '', celular: '' }); }}><Icon name="plus" size={16} /> Crear cuenta</button></footer>
        </section>
      </div>}
    </section>
  );
}







