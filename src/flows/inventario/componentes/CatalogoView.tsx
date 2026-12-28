import { BuscadorCategoria } from './BuscadorCategoria';
import { apiFetch } from '@ui/auth';
import { AvisoTemporal } from '@ui/components/AvisoTemporal';
import CapturaCodigo from './CapturaCodigo';
import { categoriasRegistro as categoriasIniciales, unidadesRegistro as unidadesIniciales, clasificacionesRegistro as clasificacionesIniciales, type OpcionesInventario } from '../datos/registroOpciones';
﻿import { useEffect, useMemo, useState, type FormEvent } from 'react';
import Icon from '@ui/components/Icon';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import { SelectMenu } from '@ui/components/SelectMenu';
import { PaqueteProcedimientoEditor, type InsumoProcedimiento } from './PaqueteProcedimientoEditor';

type CampoOrden = 'codigo' | 'nombre' | 'tipo' | 'categoria' | 'subcategoria' | 'unidad' | 'stock' | 'precio' | 'estado' | 'serie' | 'marca';
type TipoRegistro = string;
type TipoCatalogo = 'productos' | 'servicios' | 'todo';
type RegistroInventario = {
  precioServicio?: number | string;
  insumos?: InsumoProcedimiento[];
  modalidadCobro?: 'POR_HORA' | 'USO_UNICO' | null;
  tipoOpcion?: string;
  clasificacion?: string;
  id?: number;
  codigo: string;
  nombre: string;
  categoria: string;
  grupo: string;
  tipo: string;
  unidadMedida: string;
  descripcion: string;
  precioVenta: number;
  stock?: number;
  marcas?: string[];
  revisionPrecio?: boolean;
  confirmarPrecio?: boolean;
  estado: 'ACTIVO' | 'INACTIVO' | 'activo' | 'inactivo';
  numeroSerie?: string;
  usarNumeroSerie?: boolean;
};
type ElementoCatalogo = {
  modalidadCobro?: 'POR_HORA' | 'USO_UNICO' | null;
  codigo?: string;
  nombre: string;
  categoria: string;
  marca: string;
  presentacion: string;
  origen: string;
  proveedores: number;
  disponible: number;
  descripcion?: string;
  precioVenta?: number;
  revisionPrecio?: boolean;
  stock?: number;
  estado?: string;
  numeroSerie?: string;
  usarNumeroSerie?: boolean;
};

const columnasCatalogo: Array<{ etiqueta: string; campo?: CampoOrden; minimo: number }> = [
  { etiqueta: 'Código', campo: 'codigo', minimo: 68 },
  { etiqueta: 'Nombre o identificación', campo: 'nombre', minimo: 150 },
  { etiqueta: 'Tipo', campo: 'tipo', minimo: 65 },
  { etiqueta: 'Categoría', campo: 'categoria', minimo: 90 },
  { etiqueta: 'Sub categoría', campo: 'subcategoria', minimo: 85 },
  { etiqueta: 'Unidad', campo: 'unidad', minimo: 85 },
  { etiqueta: 'Stock', campo: 'stock', minimo: 50 },
  { etiqueta: 'Precio venta', campo: 'precio', minimo: 72 },
  { etiqueta: 'Estado', campo: 'estado', minimo: 70 },
  { etiqueta: 'Serie / barras', campo: 'serie', minimo: 82 },
  { etiqueta: 'Acciones', minimo: 95 },
];

// Proporciones iniciales legibles y equilibradas. Los cambios manuales son solo temporales.
const anchosInicialesCatalogo = [85, 220, 80, 140, 110, 125, 55, 90, 85, 110, 120];
const anchoMinimoCatalogo = anchosInicialesCatalogo.reduce((total, ancho) => total + ancho, 0);
const plantillaInicialCatalogo = anchosInicialesCatalogo
  .map((ancho, indice) => indice === 1 ? `minmax(${ancho}px, 1fr)` : `${ancho}px`)
  .join(' ');

const subcategoriasIniciales: Record<string, string[]> = {
  ...Object.fromEntries(Object.entries(categoriasIniciales).map(([categoria, datos]) => [categoria, datos.subcategorias])),
  'Proteccion personal': ['Guantes', 'Mascarillas', 'Respiradores'],
  'Material descartable': ['Jeringas', 'Venoclisis', 'Cateteres'],
  'Curacion y heridas': ['Gasas', 'Vendas', 'Antisepticos'],
  Medicamentos: ['Analgesicos', 'Antibioticos', 'Inyectables'],
  Diagnostico: ['Laboratorio', 'Imagenologia', 'Consulta'],
  Procedimientos: ['Ambulatorios', 'Quirofano', 'Terapias'],
};

const normalizarTexto = (valor: string | undefined | null) =>
  String(valor ?? '').trim().toUpperCase();

const normalizarEstadoFormulario = (
  valor: string | undefined | null,
): 'activo' | 'inactivo' => {
  const estado = normalizarTexto(valor);
  return estado === 'INACTIVO' ? 'inactivo' : 'activo';
};

const normalizarBusqueda = (valor: string) =>
  valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es');

const crearPrefijoCodigo = (valor: string) =>
  normalizarBusqueda(valor)
    .replace(/[^a-z0-9\s]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .map((parte) => parte.slice(0, 2).toUpperCase())
    .join('')
    .slice(0, 6);

const registrosIniciales: RegistroInventario[] = [];

export function CatalogoView({ tipo, onReportes, puedeGestionar = true, equiposMedicos = false, procedimientos = false, laboratorio = false }: { tipo: TipoCatalogo; onReportes?: () => void; puedeGestionar?: boolean; equiposMedicos?: boolean; procedimientos?: boolean; laboratorio?: boolean }) {
  const esTipoEquipo = (valor?: string) => normalizarBusqueda(valor || '').trim().replace(/\s+/g, ' ') === 'equipos medicos';
  const tipoRestringido = equiposMedicos || procedimientos || laboratorio;
  const esTipoLaboratorio = (valor?: string) => ['laboratorio', 'laboratorios'].includes(normalizarBusqueda(valor || '').trim());
  const esTipoProcedimiento = (valor?: string) => normalizarBusqueda(valor || '').trim() === 'procedimientos';
  const perteneceAlApartado = (valor?: string) => (!laboratorio || esTipoLaboratorio(valor)) && (!equiposMedicos || esTipoEquipo(valor)) && (!procedimientos || normalizarBusqueda(valor || '').trim() === 'procedimientos');
  const endpoint = tipo === 'servicios' ? '/api/v1/inventario/servicios' : '/api/inventario';
  const [guardando, setGuardando] = useState(false);
  const [cargando, setCargando] = useState(tipo === 'servicios');
  const [errorCarga, setErrorCarga] = useState('');
  const [opcionesRegistro, setOpcionesRegistro] = useState<OpcionesInventario>({ unidades: unidadesIniciales, categorias: categoriasIniciales, clasificaciones: clasificacionesIniciales, tipos: { PRODUCTO: 'PRODUCTO', INSUMO: 'INSUMO', SERVICIO: 'SERVICIO' } });
  const [errorOpciones, setErrorOpciones] = useState('');
  const [opcionesCargadas, setOpcionesCargadas] = useState(false);
  useEffect(() => {
    let vigente = true;
    apiFetch('/api/v1/inventario/opciones' + (laboratorio ? '?ambito=LABORATORIO' : '')).then(r => { if (!r.ok) throw new Error(); return r.json(); })
      .then(({ data }: { data: OpcionesInventario }) => {
        if (!vigente) return;
        if (tipo === 'servicios') data = { ...data, tipos: Object.fromEntries(Object.entries(data.tipos).filter(([clave, base]) => base === 'SERVICIO' && perteneceAlApartado(clave))) };
        setOpcionesRegistro(data); setOpcionesCargadas(true);
        setFormularioRegistro(actual => ({ ...actual,
          tipo: tipoRestringido ? Object.keys(data.tipos)[0] || '' : actual.tipo,
          unidadMedida: data.unidades.includes(actual.unidadMedida) ? actual.unidadMedida : data.unidades[0] || '',
          clasificacion: data.clasificaciones.includes(actual.clasificacion) ? actual.clasificacion : data.clasificaciones[0] || '',
        }));
        setTipoRegistro(actual => data.tipos[normalizarTexto(actual)] ? actual : (Object.keys(data.tipos)[0] || '') as TipoRegistro);
      })
      .catch(() => { if (vigente) setErrorOpciones('No se pudieron cargar las opciones. Vuelve a abrir esta subvista.'); });
    return () => { vigente = false; };
  }, []);
  const categoriasRegistro = opcionesRegistro.categorias;
  const unidadesRegistro = opcionesRegistro.unidades;
  const clasificacionesRegistro = opcionesRegistro.clasificaciones;
  const subcategoriasPorCategoria = useMemo(() => ({ ...(opcionesCargadas ? {} : subcategoriasIniciales), ...Object.fromEntries(Object.entries(categoriasRegistro).map(([nombre, datos]) => [nombre, datos.subcategorias])) }), [categoriasRegistro, opcionesCargadas]);
  const subvista = tipo;
  const [porPagina, setPorPagina] = useState<number | 'Todos'>(5);
  const [pagina, setPagina] = useState(1);
  const [busqueda, setBusqueda] = useState('');
  const [categoria, setCategoria] = useState('todas');
  const [direccion, setDireccion] = useState<'asc' | 'desc'>('asc');
  const [campoOrden, setCampoOrden] = useState<CampoOrden | ''>('');
  const [anchosColumnas, setAnchosColumnas] = useState<number[]>(() => [...anchosInicialesCatalogo]);
  const [columnasRedimensionadas, setColumnasRedimensionadas] = useState(false);
  const [tablaCompacta, setTablaCompacta] = useState(() => window.matchMedia('(max-width: 860px)').matches);

  // Elimina una preferencia de versiones previas: el ancho no debe persistir entre recargas.
  useEffect(() => {
    try { localStorage.removeItem('inventario-anchos-columnas'); } catch { /* Almacenamiento no disponible. */ }
  }, []);
  const [modalRegistroAbierto, setModalRegistroAbierto] = useState(false);
  const [detalleRegistro, setDetalleRegistro] = useState<RegistroInventario | null>(null);
  const [edicionRegistro, setEdicionRegistro] = useState<RegistroInventario | null>(null);
  const [tipoRegistro, setTipoRegistro] = useState<TipoRegistro>(
    tipo === 'servicios' ? 'Servicio' : 'Producto',
  );
  const [categoriaRegistro, setCategoriaRegistro] = useState('');
  const [subcategoriaRegistro, setSubcategoriaRegistro] = useState('');
  const [serieHabilitada, setSerieHabilitada] = useState(false);
  const [registrosGuardados, setRegistrosGuardados] = useState<RegistroInventario[]>(tipo === 'servicios' ? [] : registrosIniciales);
  const [mensajeGuardado, setMensajeGuardado] = useState('');
  const [insumosRegistro, setInsumosRegistro] = useState<InsumoProcedimiento[]>([]);
  const [formularioRegistro, setFormularioRegistro] = useState({
    modalidadCobro: 'USO_UNICO' as 'POR_HORA' | 'USO_UNICO',
    clasificacion: 'SIN CLASIFICAR',
    codigo: '',
    nombre: '',
    descripcion: '',
    unidadMedida: '',
    tipo: tipo === 'servicios' ? '' : 'Producto' as TipoRegistro,
    categoria: '',
    grupo: '',
    precioVenta: '',
    estado: 'activo' as 'activo' | 'inactivo',
    numeroSerie: '',
    usarNumeroSerie: false,
  });

  async function cargarRegistros() {
    setCargando(true);
    try {
      setErrorCarga('');
      const respuesta = await apiFetch(endpoint);
      if (!respuesta.ok) throw new Error('No se pudo cargar el inventario.');
      const datos = (await respuesta.json().catch(() => ({ data: [] }))) as {
        data?: RegistroInventario[];
      };
      const siguientes = Array.isArray(datos.data) ? datos.data : [];
      if (Array.isArray(datos.data)) {
        setRegistrosGuardados(siguientes);
        return siguientes;
      }
      setRegistrosGuardados(registrosIniciales);
      return registrosIniciales;
    } catch {
      setErrorCarga('No se pudo cargar el inventario. Intenta nuevamente.');
      setRegistrosGuardados([]);
      return [];
    } finally { setCargando(false); }
  }

  useEffect(() => {
    let cancelado = false;

    void (async () => {
      const registros = await cargarRegistros();
      if (cancelado) return;
      void registros;
    })();

    return () => {
      cancelado = true;
    };
  }, []);

  useEffect(() => {
    const consulta = window.matchMedia('(max-width: 860px)');
    const actualizar = () => setTablaCompacta(consulta.matches);
    consulta.addEventListener('change', actualizar);
    return () => consulta.removeEventListener('change', actualizar);
  }, []);

  const titulo =
    subvista === 'servicios'
      ? laboratorio ? 'Laboratorio' : procedimientos ? 'Procedimientos' : equiposMedicos ? 'Equipos médicos' : 'Servicios'
      : subvista === 'todo'
        ? 'Vista general'
        : 'Productos e insumos';
  const esServicio = subvista === 'servicios';
  const esVistaGeneral = subvista === 'todo';
  const elementosCatalogo = useMemo<ElementoCatalogo[]>(() => {
    if (registrosGuardados.length > 0) {
      const registrosDeVista = registrosGuardados.filter((registro) => {
        const tipoRegistroGuardado = normalizarTexto(registro.tipo);
        return esVistaGeneral
          || (esServicio
            ? tipoRegistroGuardado === 'SERVICIO' && perteneceAlApartado(registro.tipoOpcion)
            : tipoRegistroGuardado === 'PRODUCTO' || tipoRegistroGuardado === 'INSUMO');
      });

      return registrosDeVista.map((registro) => ({
        codigo: registro.codigo,
        modalidadCobro: registro.modalidadCobro,
        nombre: normalizarTexto(registro.nombre),
        categoria: normalizarTexto(registro.categoria),
        marca: registro.marcas?.join(', ') || 'Sin ingresos',
        revisionPrecio: registro.revisionPrecio,
        presentacion: normalizarTexto(registro.unidadMedida),
        origen: normalizarTexto(registro.tipo),
        proveedores: 1,
        disponible: normalizarTexto(registro.estado) === 'ACTIVO' ? 1 : 0,
        precioVenta: Number(registro.precioVenta || 0),
        stock: registro.stock ?? 0,
        estado: normalizarTexto(registro.estado) === 'ACTIVO' ? 'ACTIVO' : 'INACTIVO',
        numeroSerie: registro.numeroSerie || '',
        usarNumeroSerie: Boolean(registro.usarNumeroSerie),
      }));
    }

    return [];
  }, [esServicio, esVistaGeneral, registrosGuardados, equiposMedicos, procedimientos, laboratorio]);
  const nombreElemento = laboratorio ? 'análisis de laboratorio' : procedimientos ? 'procedimiento' : equiposMedicos ? 'equipo médico' : esServicio
    ? 'servicio'
    : esVistaGeneral
      ? 'registro'
      : 'producto';
  const nombreElementos = laboratorio ? 'análisis de laboratorio' : procedimientos ? 'procedimientos' : equiposMedicos ? 'equipos médicos' : esServicio
    ? 'servicios'
    : esVistaGeneral
      ? 'registros'
      : 'productos';
  const categorias = useMemo(
    () =>
      [...new Set(elementosCatalogo.map((producto) => producto.categoria))].sort(),
    [elementosCatalogo],
  );
  const subcategoriasDisponibles = useMemo(() => {
    const existentes = categoriaRegistro
      ? subcategoriasPorCategoria[categoriaRegistro] ?? []
      : [];
    return existentes;
  }, [categoriaRegistro, subcategoriasPorCategoria]);
  const [siguienteNumero, setSiguienteNumero] = useState<number | null>(null);
  useEffect(() => {
    if (!modalRegistroAbierto || tipo === 'servicios') return;
    setSiguienteNumero(null);
    apiFetch('/api/inventario/siguiente-codigo').then(r => { if (!r.ok) throw new Error(); return r.json(); })
      .then(r => setSiguienteNumero(r.numero)).catch(() => setMensajeGuardado('No se pudo consultar el siguiente codigo. Se asignara al guardar.'));
  }, [modalRegistroAbierto]);
  const codigoRegistro = categoriaRegistro && siguienteNumero !== null
    ? categoriasRegistro[categoriaRegistro]?.prefijo + String(siguienteNumero).padStart(5, '0') : 'Se asigna al guardar';

  useEffect(() => {
    setFormularioRegistro((actual) => ({
      ...actual,
      codigo: codigoRegistro,
      categoria: categoriaRegistro,
      grupo: subcategoriaRegistro,
      tipo: tipoRegistro,
      usarNumeroSerie: serieHabilitada,
    }));
  }, [categoriaRegistro, codigoRegistro, serieHabilitada, subcategoriaRegistro, tipoRegistro]);
  const obtenerDatosTabla = (producto: (typeof elementosCatalogo)[number]) => {
    const categoriaProducto = producto.categoria;
    const subcategorias = subcategoriasPorCategoria[categoriaProducto] ?? [
      'General',
    ];
    const subcategoria = registrosGuardados.find(item => item.codigo === producto.codigo)?.grupo ||
      (subcategorias.find((item) =>
        normalizarBusqueda(producto.nombre).includes(
          normalizarBusqueda(item.slice(0, 5)),
        ),
      ) ?? subcategorias[0]);
    const codigo =
      typeof producto.codigo === 'string' && producto.codigo.trim()
        ? producto.codigo
        : `${crearPrefijoCodigo(categoriaProducto) || 'CAT'}-${
            crearPrefijoCodigo(subcategoria) || 'GEN'
          }-${String(elementosCatalogo.indexOf(producto) + 1).padStart(4, '0')}`;
    const esServicioTabla = normalizarTexto(producto.origen) === 'SERVICIO';
    const tipoProducto: TipoRegistro =
      typeof producto.origen === 'string' && producto.origen
        ? (normalizarTexto(producto.origen) === 'SERVICIO'
            ? 'Servicio'
            : normalizarTexto(producto.origen) === 'INSUMO'
              ? 'Insumo'
              : 'Producto')
        : esServicioTabla
          ? 'Servicio'
          : producto.categoria === 'Medicamentos'
            ? 'Insumo'
            : 'Producto';
    const unidad =
      typeof producto.presentacion === 'string' && producto.presentacion
        ? producto.presentacion
        : esServicioTabla
          ? 'Servicio'
          : 'Unidad';
    const precio =
      typeof producto.precioVenta === 'number' && Number.isFinite(producto.precioVenta)
        ? producto.precioVenta
        : esServicioTabla
          ? 80 + (elementosCatalogo.indexOf(producto) % 8) * 25
          : 12 + producto.disponible * 7 + (elementosCatalogo.indexOf(producto) % 5) * 4;
    const serie =
      typeof producto.numeroSerie === 'string' && producto.numeroSerie.trim()
        ? producto.numeroSerie
        : !esServicioTabla && producto.disponible > 1
          ? codigo.replaceAll('-', '')
          : 'Sin serie';
    const stock =
      typeof producto.stock === 'number' && Number.isFinite(producto.stock)
        ? producto.stock
        : esServicioTabla
          ? producto.disponible
          : producto.disponible * 12;
    const estado =
      typeof producto.estado === 'string' && producto.estado
        ? normalizarTexto(producto.estado) === 'ACTIVO'
          ? 'Activo'
          : 'Inactivo'
        : 'Activo';

    return {
      codigo,
      estado,
      precio: `Bs ${precio.toFixed(2)}`,
      serie,
      stock,
      subcategoria,
      tipoProducto,
      unidad,
    };
  };
  const productosFiltrados = useMemo(() => {
    const termino = normalizarBusqueda(busqueda.trim());
    const factor = direccion === 'asc' ? 1 : -1;
    return elementosCatalogo
      .filter(
        (producto) => categoria === 'todas' || producto.categoria === categoria,
      )
      .filter(
        (producto) =>
          !termino ||
          [
            producto.codigo || '',
            producto.nombre,
            producto.categoria,
            producto.marca,
            producto.presentacion,
            producto.origen,
          ].some((valor) => normalizarBusqueda(valor).includes(termino)),
      )
      .sort((a, b) => {
        if (!campoOrden) return 0;
        const datosA = obtenerDatosTabla(a);
        const datosB = obtenerDatosTabla(b);
        const obtenerValor = (producto: ElementoCatalogo, datos: ReturnType<typeof obtenerDatosTabla>) => {
          switch (campoOrden) {
            case 'codigo': return datos.codigo;
            case 'nombre': return producto.nombre;
            case 'tipo': return datos.tipoProducto;
            case 'categoria': return producto.categoria;
            case 'subcategoria': return datos.subcategoria;
            case 'unidad': return datos.unidad;
            case 'stock': return datos.stock;
            case 'precio': return producto.precioVenta ?? 0;
            case 'estado': return datos.estado;
            case 'serie': return datos.serie;
            case 'marca': return producto.marca;
            default: return '';
          }
        };
        const valorA = obtenerValor(a, datosA);
        const valorB = obtenerValor(b, datosB);
        if (typeof valorA === 'number' && typeof valorB === 'number') {
          return (valorA - valorB) * factor;
        }
        return (
          String(valorA).localeCompare(String(valorB), 'es', {
            numeric: true,
            sensitivity: 'base',
          }) * factor
        );
      });
  }, [busqueda, campoOrden, categoria, direccion, elementosCatalogo]);
  const cantidadPorPagina = porPagina === 'Todos'
    ? Math.max(productosFiltrados.length, 1)
    : porPagina;
  const totalPaginas = Math.max(
    1,
    Math.ceil(productosFiltrados.length / cantidadPorPagina),
  );
  const paginaActual = Math.min(pagina, totalPaginas);
  const desde = (paginaActual - 1) * cantidadPorPagina;
  const productosPagina = useMemo(
    () => productosFiltrados.slice(desde, desde + cantidadPorPagina),
    [cantidadPorPagina, desde, productosFiltrados],
  );

  function actualizarFiltro(actualizar: () => void) {
    actualizar();
    setPagina(1);
  }

  function cambiarPorPagina(valor: string) {
    setPorPagina(valor === 'Todos' ? 'Todos' : Number(valor));
    setPagina(1);
  }


  function ordenarPor(campo: CampoOrden) {
    setPagina(1);
    if (campoOrden === campo) {
      setDireccion((actual) => actual === 'asc' ? 'desc' : 'asc');
    } else {
      setCampoOrden(campo);
      setDireccion('asc');
    }
  }

  function iniciarRedimension(indice: number, event: ReactPointerEvent<HTMLSpanElement>) {
    event.preventDefault();
    event.stopPropagation();
    const inicioX = event.clientX;
    const cabecera = event.currentTarget.closest<HTMLElement>('.inventario-tabla-head');
    const medidasActuales = cabecera
      ? getComputedStyle(cabecera).gridTemplateColumns.split(' ').map(Number.parseFloat)
      : anchosColumnas;
    const columnasBase = medidasActuales.length === columnasCatalogo.length
      ? medidasActuales
      : anchosColumnas;
    const anchoInicial = columnasBase[indice];
    const minimo = columnasCatalogo[indice].minimo;

    setAnchosColumnas(columnasBase);
    setColumnasRedimensionadas(true);

    const mover = (movimiento: PointerEvent) => {
      const siguiente = Math.max(minimo, anchoInicial + movimiento.clientX - inicioX);
      setAnchosColumnas(columnasBase.map((ancho, posicion) => posicion === indice ? siguiente : ancho));
    };
    const terminar = () => {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', terminar);
      document.body.classList.remove('inventario-redimensionando');
    };

    document.body.classList.add('inventario-redimensionando');
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', terminar, { once: true });
  }

  const estiloColumnas = {
    '--inventario-columnas': columnasRedimensionadas
      ? anchosColumnas.map((ancho) => `${ancho}px`).join(' ')
      : plantillaInicialCatalogo,
    '--inventario-ancho-tabla': `${columnasRedimensionadas
      ? anchosColumnas.reduce((total, ancho) => total + ancho, 0)
      : anchoMinimoCatalogo}px`,
  } as CSSProperties;
  const estiloGrilla = tablaCompacta ? undefined : {
    gridTemplateColumns: columnasRedimensionadas
      ? anchosColumnas.map((ancho) => `${ancho}px`).join(' ')
      : plantillaInicialCatalogo,
    width: `max(100%, ${columnasRedimensionadas
      ? anchosColumnas.reduce((total, ancho) => total + ancho, 0)
      : anchoMinimoCatalogo}px)`,
    minWidth: `${columnasRedimensionadas
      ? anchosColumnas.reduce((total, ancho) => total + ancho, 0)
      : anchoMinimoCatalogo}px`,
  } as CSSProperties;

  function actualizarCampoRegistro<K extends keyof typeof formularioRegistro>(
    campo: K,
    valor: (typeof formularioRegistro)[K],
  ) {
    setFormularioRegistro((actual) => ({
      ...actual,
      [campo]: valor,
    }));
  }

  async function guardarRegistroInventario(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMensajeGuardado('');

    if (guardando || !puedeGestionar) return;
    const payload: RegistroInventario = {
      ...(esTipoProcedimiento(formularioRegistro.tipo) ? { precioServicio: Number(formularioRegistro.precioVenta || 0), insumos: insumosRegistro } : {}),
      clasificacion: formularioRegistro.clasificacion,
      codigo: normalizarTexto(formularioRegistro.codigo || codigoRegistro),
      nombre: normalizarTexto(formularioRegistro.nombre),
      descripcion: formularioRegistro.descripcion.trim(),
      unidadMedida: normalizarTexto(formularioRegistro.unidadMedida),
      tipoOpcion: normalizarTexto(formularioRegistro.tipo),
      tipo: opcionesRegistro.tipos[normalizarTexto(formularioRegistro.tipo)],
      categoria: normalizarTexto(formularioRegistro.categoria || categoriaRegistro),
      grupo: normalizarTexto(formularioRegistro.grupo || subcategoriaRegistro),
      precioVenta: Number(formularioRegistro.precioVenta || 0),
      estado:
        normalizarTexto(formularioRegistro.estado) === 'INACTIVO'
          ? 'INACTIVO'
          : 'ACTIVO',
      numeroSerie: formularioRegistro.usarNumeroSerie
        ? formularioRegistro.numeroSerie.trim()
        : '',
      usarNumeroSerie: formularioRegistro.usarNumeroSerie,
      modalidadCobro: esTipoEquipo(formularioRegistro.tipo) ? formularioRegistro.modalidadCobro : undefined,
    };

    if (
      !payload.nombre ||
      !payload.descripcion ||
      (esServicio && (!opcionesCargadas || !payload.tipoOpcion || opcionesRegistro.tipos[payload.tipoOpcion] !== 'SERVICIO')) ||
      (!esServicio && (!payload.categoria || !payload.grupo || !payload.unidadMedida)) ||
      Number.isNaN(payload.precioVenta)
    ) {
      return;
    }

    setGuardando(true);
    try {
      const respuesta = await apiFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(esServicio ? { nombre: payload.nombre, descripcion: payload.descripcion, categoria: payload.categoria, precioVenta: payload.precioVenta, tipoOpcion: payload.tipoOpcion, modalidadCobro: payload.modalidadCobro, precioServicio: payload.precioServicio, insumos: payload.insumos?.map(item => ({ itemId: item.itemId, cantidad: item.cantidad })) } : payload),
      });

      if (!respuesta.ok) {
        const errorData = await respuesta.json().catch(() => ({}));
        throw new Error(errorData.errors ? Object.values(errorData.errors).flat().join(' ') : errorData.message || 'No se pudo guardar el registro.');
      }

      const respuestaJson = (await respuesta.json().catch(() => ({}))) as {
        data?: RegistroInventario;
      };
      if (respuestaJson.data) {
        setRegistrosGuardados((actual) => [...actual, respuestaJson.data!]);
      }
    } catch (error) {
      setMensajeGuardado(error instanceof Error ? error.message : 'No se pudo guardar el registro.');
      return;
    } finally { setGuardando(false); }

    setMensajeGuardado(laboratorio ? 'Análisis registrado correctamente.' : procedimientos ? 'Procedimiento registrado correctamente.' : equiposMedicos ? 'Equipo médico registrado correctamente.' : tipo === 'servicios' ? 'Servicio registrado correctamente.' : 'Registro guardado correctamente.');
    setInsumosRegistro([]);
    setFormularioRegistro({
      modalidadCobro: 'USO_UNICO',
      clasificacion: '',
    codigo: '',
      nombre: '',
      descripcion: '',
      unidadMedida: '',
      tipo: tipoRestringido ? Object.keys(opcionesRegistro.tipos)[0] || '' : tipo === 'servicios' ? '' : 'Producto',
      categoria: '',
      grupo: '',
      precioVenta: '',
      estado: 'activo',
      numeroSerie: '',
      usarNumeroSerie: false,
    });
    setCategoriaRegistro('');
    setSubcategoriaRegistro('');
    setSerieHabilitada(false);
    setModalRegistroAbierto(false);
  }

  async function guardarEdicionRegistro(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMensajeGuardado('');
    if (!edicionRegistro || guardando || !puedeGestionar) return;

    const payload: RegistroInventario = {
      ...edicionRegistro,
      codigo: normalizarTexto(edicionRegistro.codigo),
      nombre: normalizarTexto(edicionRegistro.nombre),
      descripcion: edicionRegistro.descripcion.trim(),
      tipo: normalizarTexto(edicionRegistro.tipo),
      categoria: normalizarTexto(edicionRegistro.categoria),
      grupo: normalizarTexto(edicionRegistro.grupo),
      unidadMedida: normalizarTexto(edicionRegistro.unidadMedida),
      precioVenta: Number(edicionRegistro.precioVenta || 0),
      estado:
        normalizarTexto(edicionRegistro.estado) === 'INACTIVO'
          ? 'INACTIVO'
          : 'ACTIVO',
      numeroSerie: edicionRegistro.usarNumeroSerie
        ? (edicionRegistro.numeroSerie || '').trim()
        : '',
    };

    if (tipo === 'servicios') delete payload.stock;
    setGuardando(true);
    try {
      const id = edicionRegistro.id ?? edicionRegistro.codigo;
      const respuesta = await apiFetch(`${endpoint}/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, precioServicio: esTipoProcedimiento(payload.tipoOpcion) ? payload.precioServicio : undefined, insumos: esTipoProcedimiento(payload.tipoOpcion) ? payload.insumos?.map(item => ({ itemId: item.itemId, cantidad: item.cantidad })) : undefined }),
      });

      if (!respuesta.ok) {
        const errorData = await respuesta.json().catch(() => ({}));
        throw new Error(errorData.errors ? Object.values(errorData.errors).flat().join(' ') : errorData.message || 'No se pudo actualizar el registro.');
      }

      const respuestaJson = (await respuesta.json().catch(() => ({ data: payload }))) as {
        data?: RegistroInventario;
      };
      const actualizado = respuestaJson.data || payload;
      setRegistrosGuardados((actual) =>
        actual.map((item) =>
          (item.id ?? item.codigo) === (actualizado.id ?? actualizado.codigo)
            ? actualizado
            : item,
        ),
      );
      await cargarRegistros();
      setMensajeGuardado('Cambios guardados correctamente');
      window.setTimeout(() => setMensajeGuardado(''), 2200);
    } catch (error) {
      setMensajeGuardado(error instanceof Error ? error.message : 'No se pudo actualizar el registro.');
      return;
    } finally { setGuardando(false); }
    setEdicionRegistro(null);
  }

  const controlesSuperiores = productosFiltrados.length > 0 && (
    <div className="inventario-paginacion inventario-paginacion-superior">
      <span className="inventario-contador">
        {productosFiltrados.length} {nombreElementos}
      </span>
      <span>
        {productosFiltrados.length === 0 ? 0 : desde + 1}-
        {Math.min(desde + cantidadPorPagina, productosFiltrados.length)} de{' '}
        {productosFiltrados.length}
      </span>
      <div className="inventario-paginas">
        <label className="inventario-cantidad-vista">
          <span>Filas</span>
          <SelectMenu
            className="inventario-cantidad-select"
            value={String(porPagina)}
            onChange={cambiarPorPagina}
            ariaLabel={`${nombreElementos} visibles por página`}
            options={['5', '10', '15']}
          />
        </label>

        <button
          disabled={paginaActual === 1}
          onClick={() => setPagina(1)}
          aria-label="Primera pagina"
        >
          {'<<'}
        </button>
        <button
          disabled={paginaActual === 1}
          onClick={() => setPagina(paginaActual - 1)}
          aria-label="Pagina anterior"
        >
          {'<'}
        </button>
        <strong>
          Pagina {paginaActual} de {totalPaginas}
        </strong>
        <button
          disabled={paginaActual === totalPaginas}
          onClick={() => setPagina(paginaActual + 1)}
          aria-label="Pagina siguiente"
        >
          {'>'}
        </button>
        <button
          disabled={paginaActual === totalPaginas}
          onClick={() => setPagina(totalPaginas)}
          aria-label="Ultima pagina"
        >
          {'>>'}
        </button>
      </div>
    </div>
  );

  const controles = (
    <div className="inventario-paginacion">
      <span>
        {productosFiltrados.length === 0 ? 0 : desde + 1}-
        {Math.min(desde + cantidadPorPagina, productosFiltrados.length)} de{' '}
        {productosFiltrados.length}
      </span>
      <label>
        Filas
        <SelectMenu
          className="inventario-cantidad-select"
          value={String(porPagina)}
          onChange={cambiarPorPagina}
          ariaLabel="Productos por página"
          options={['5', '10', '15']}
        />

      </label>
      <div className="inventario-paginas">
        <button
          disabled={paginaActual === 1}
          onClick={() => setPagina(1)}
          aria-label="Primera pagina"
        >
          {'<<'}
        </button>
        <button
          disabled={paginaActual === 1}
          onClick={() => setPagina(paginaActual - 1)}
          aria-label="Pagina anterior"
        >
          {'<'}
        </button>
        <strong>
          Pagina {paginaActual} de {totalPaginas}
        </strong>
        <button
          disabled={paginaActual === totalPaginas}
          onClick={() => setPagina(paginaActual + 1)}
          aria-label="Pagina siguiente"
        >
          {'>'}
        </button>
        <button
          disabled={paginaActual === totalPaginas}
          onClick={() => setPagina(totalPaginas)}
          aria-label="Ultima pagina"
        >
          {'>>'}
        </button>
      </div>
    </div>
  );

  return (
    <section className="inventario-catalogo">
      <div className="inventario-contenido">
        <div className="inventario-controles-principales catalogo-barra">
          <div className="inventario-filtros inventario-filtros-productos">
            <label>
              <Icon name="search" size={17} />
              <input
                value={busqueda}
                onChange={(event) =>
                  actualizarFiltro(() => setBusqueda(event.target.value))
                }
                placeholder={`Buscar ${
                  esServicio
                    ? 'servicio'
                    : esVistaGeneral
                      ? 'producto, insumo o servicio'
                      : 'producto o insumo'
                }`}
                aria-label={`Buscar ${nombreElemento}`}
              />
            </label>
            <select
              value={direccion}
              onChange={(event) =>
                actualizarFiltro(() =>
                  setDireccion(event.target.value as 'asc' | 'desc'),
                )
              }
              aria-label="Dirección de orden"
            >
              <option value="asc">Ascendente</option>
              <option value="desc">Descendente</option>
            </select>
            <select
              value={categoria}
              onChange={(event) =>
                actualizarFiltro(() => setCategoria(event.target.value))
              }
              aria-label="Filtrar por categoría"
            >
              <option value="todas">Todas las categorías</option>
              {categorias.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            <SelectMenu
              className="inventario-orden inventario-orden-menu"
              value={campoOrden ? ({ codigo: 'Código', nombre: `Nombre del ${nombreElemento}`, categoria: 'Categoría', marca: 'Marca' } as Record<CampoOrden, string>)[campoOrden] : 'Ordenar por:'}
              options={['Ordenar por:', 'Código', `Nombre del ${nombreElemento}`, 'Categoría', 'Marca']}
              ariaLabel="Campo para ordenar"
              onChange={(opcion) => actualizarFiltro(() => setCampoOrden(({ Código: 'codigo', [`Nombre del ${nombreElemento}`]: 'nombre', Categoría: 'categoria', Marca: 'marca' } as Record<string, CampoOrden>)[opcion] || ''))}
            />
          </div>
          <div className="inventario-toolbar">
            {onReportes && (
              <button className="inventario-reportes-accion" type="button" onClick={onReportes}>
                <Icon name="audit" size={17} /> Reportes
              </button>
            )}
            {puedeGestionar && <button
              className="inventario-nuevo"
              type="button"
              disabled={tipo === 'servicios' && cargando}
              onClick={() => setModalRegistroAbierto(true)}
            >
                <Icon name="plus" size={17} /> {laboratorio ? 'Registrar análisis' : procedimientos ? 'Registrar procedimiento' : equiposMedicos ? 'Registrar equipo' : 'Registro'}
            </button>}
          </div>
        </div>
        {errorCarga && <p role="alert">{errorCarga} <button type="button" onClick={() => void cargarRegistros()}>Reintentar</button></p>}
        {tipo === 'servicios' && !cargando && !errorCarga && elementosCatalogo.length === 0 && <p role="status">{laboratorio ? 'No hay análisis registrados. Usa Registrar análisis para crear el primero.' : procedimientos ? 'No hay procedimientos registrados. Usa Registrar procedimiento para crear el primero.' : equiposMedicos ? 'No hay equipos médicos registrados. Usa Registrar equipo para crear el primero.' : 'No hay servicios registrados. Usa Registro para crear el primero.'}</p>}
        {tipo === 'servicios' && cargando && <p role="status">Cargando servicios…</p>}
        {controlesSuperiores}
          <div className="catalogo-tabla-contenedor" role="region" aria-label={`Tabla de ${titulo.toLocaleLowerCase('es')}`} tabIndex={0}>
          <table className="catalogo-tabla">
            <thead><tr><th scope="col">Código</th><th scope="col">Nombre</th><th scope="col">Tipo</th><th scope="col">Categoría</th><th scope="col">{equiposMedicos ? 'Modalidad de cobro' : 'Unidad'}</th>{!esServicio && <th scope="col">Stock</th>}<th scope="col">Precio de venta</th><th scope="col">Estado</th><th scope="col">Acciones</th></tr></thead>
            <tbody>
            {productosPagina.map((producto) => {
              const datos = obtenerDatosTabla(producto);
              return <tr key={producto.codigo || producto.nombre}>
                <td>{datos.codigo}</td>
                <td><strong>{producto.nombre}</strong>{producto.revisionPrecio && <small className="catalogo-tabla-aviso">Precio pendiente de revisión</small>}</td>
                <td>{datos.tipoProducto}</td><td>{producto.categoria || '—'}</td><td>{equiposMedicos ? producto.modalidadCobro === 'POR_HORA' ? 'Por hora' : producto.modalidadCobro === 'USO_UNICO' ? 'Uso único' : 'Sin configurar' : datos.unidad}</td>
                {!esServicio && <td>{datos.stock}</td>}
                <td className="catalogo-tabla-precio">{datos.precio}</td>
                <td><span className={`catalogo-tabla-estado ${datos.estado === 'Activo' ? 'activo' : 'inactivo'}`}>{datos.estado}</span></td>
                <td><div className="catalogo-tabla-acciones">
                    <button type="button" onClick={() => {
                        const registroBase =
                          registrosGuardados.find(
                            (item) =>
                              item.codigo === producto.codigo,
                          ) || {
                            id: Date.now() + Math.random(),
                            codigo: datos.codigo,
                            nombre: producto.nombre,
                            categoria: producto.categoria,
                            grupo: datos.subcategoria,
                            tipo: datos.tipoProducto,
                            unidadMedida: datos.unidad,
                            descripcion: 'Registro sin descripcion adicional.',
                            precioVenta: Number(
                              datos.precio.replace(/[^0-9.]/g, ''),
                            ),
                            estado:
                              normalizarTexto(datos.estado) === 'ACTIVO'
                                ? 'activo'
                                : 'inactivo',
                            numeroSerie: datos.serie === 'Sin serie' ? '' : datos.serie,
                            usarNumeroSerie: datos.serie !== 'Sin serie',
                          };
                        setDetalleRegistro({
                          ...registroBase,
                          estado: String(registroBase.estado ?? 'activo').toLowerCase() as 'activo' | 'inactivo',
                        });
                      }}><Icon name="eye" size={15} /> Ver</button>
                    {puedeGestionar && <button type="button" onClick={() => {
                        const registroBase =
                          registrosGuardados.find(
                            (item) =>
                              item.codigo === producto.codigo,
                          ) || {
                            id: Date.now() + Math.random(),
                            codigo: datos.codigo,
                            nombre: producto.nombre,
                            categoria: producto.categoria,
                            grupo: datos.subcategoria,
                            tipo: datos.tipoProducto,
                            unidadMedida: datos.unidad,
                            descripcion: 'Registro sin descripcion adicional.',
                            precioVenta: Number(
                              datos.precio.replace(/[^0-9.]/g, ''),
                            ),
                            estado: normalizarTexto(datos.estado) === 'ACTIVO' ? 'activo' : 'inactivo',
                            numeroSerie: datos.serie === 'Sin serie' ? '' : datos.serie,
                            usarNumeroSerie: datos.serie !== 'Sin serie',
                          };
                        setEdicionRegistro({
                          ...registroBase,
                          confirmarPrecio: false,
                          estado: normalizarEstadoFormulario(registroBase.estado),
                        });
                      }}>Editar</button>}
                  </div></td>
              </tr>;
            })}
            {!productosPagina.length && !cargando && <tr><td colSpan={esServicio ? 8 : 9} className="catalogo-tabla-vacia">No se encontraron {nombreElementos} con estos filtros.</td></tr>}
            </tbody>
          </table>
          </div>
        {controles}
      </div>
      {detalleRegistro && (
        <div
          className="inventario-modal-fondo"
          role="presentation"
          onMouseDown={() => setDetalleRegistro(null)}
        >
          <section
            className="inventario-modal inventario-modal-registro"
            role="dialog"
            aria-modal="true"
            aria-labelledby="inventario-modal-detalle-titulo"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <header>
              <div>
                <span>Detalle del registro</span>
                <h3 id="inventario-modal-detalle-titulo">{detalleRegistro.nombre}</h3>
              </div>
              <button
                type="button"
                onClick={() => setDetalleRegistro(null)}
                aria-label="Cerrar detalle"
              >
                <Icon name="close" size={18} />
              </button>
            </header>
            <div className="inventario-modal-cuerpo inventario-modal-registro-grid">
              <label>
                <span>Codigo</span>
                <input value={detalleRegistro.codigo} readOnly />
              </label>
              <label>
                <span>Nombre</span>
                <input value={detalleRegistro.nombre} readOnly />
              </label>
              <label className="inventario-campo-completo">
                <span>Descripcion</span>
                <textarea value={detalleRegistro.descripcion} readOnly rows={4} />
              </label>
              <label>
                <span>Tipo</span>
                <input value={detalleRegistro.tipo} readOnly />
              </label>
              <label>
                <span>Categoria</span>
                <input value={detalleRegistro.categoria} readOnly />
              </label>
              <label>
                <span>Sub categoria</span>
                <input value={detalleRegistro.grupo} readOnly />
              </label>
              <label>
                <span>Unidad</span>
                <input value={detalleRegistro.unidadMedida} readOnly />
              </label>
              <label>
                <span>Precio</span>
                <input value={`Bs ${Number(detalleRegistro.precioVenta || 0).toFixed(2)}`} readOnly />
              </label>
              {esTipoProcedimiento(detalleRegistro.tipoOpcion) && <PaqueteProcedimientoEditor soloLectura precioServicio={detalleRegistro.precioServicio ?? detalleRegistro.precioVenta} insumos={detalleRegistro.insumos || []} />}
{detalleRegistro.modalidadCobro && <label><span>Modalidad de cobro</span><input readOnly value={detalleRegistro.modalidadCobro === 'POR_HORA' ? 'Por hora' : 'Uso único'} /></label>}
              <label>
                <span>Estado</span>
                <input
                  value={
                    normalizarTexto(detalleRegistro.estado) === 'ACTIVO'
                      ? 'Activo'
                      : 'Inactivo'
                  }
                  readOnly
                />
              </label>
              <label>
                <span>Serie</span>
                <input value={detalleRegistro.usarNumeroSerie ? detalleRegistro.numeroSerie || 'Sin serie' : 'Sin serie'} readOnly />
              </label>
            </div>
            <footer>
              <button
                className="inventario-secundario"
                type="button"
                onClick={() => setDetalleRegistro(null)}
              >
                Cerrar
              </button>
            </footer>
          </section>
        </div>
      )}

      {edicionRegistro && (
        <div
          className="inventario-modal-fondo"
          role="presentation"
          onMouseDown={() => setEdicionRegistro(null)}
        >
          <section
            className="inventario-modal inventario-modal-registro"
            role="dialog"
            aria-modal="true"
            aria-labelledby="inventario-modal-editar-titulo"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <header>
              <div>
                <span>Editar registro</span>
                <h3 id="inventario-modal-editar-titulo">{edicionRegistro.nombre}</h3>
              </div>
              <button
                type="button"
                onClick={() => setEdicionRegistro(null)}
                aria-label="Cerrar edición"
              >
                <Icon name="close" size={18} />
              </button>
            </header>
            <form onSubmit={guardarEdicionRegistro}>
              {mensajeGuardado && <p role="alert">{mensajeGuardado}</p>}
              {esServicio ? <div className="inventario-modal-cuerpo inventario-modal-registro-grid">
                <label className="inventario-campo-completo"><span>{laboratorio ? 'Nombre del análisis' : procedimientos ? 'Nombre del procedimiento' : equiposMedicos ? 'Nombre del equipo médico' : 'Nombre del servicio'}</span><input required maxLength={150} value={edicionRegistro.nombre} onChange={e => setEdicionRegistro(actual => actual ? {...actual, nombre:e.target.value} : actual)} /></label>
                <label className="inventario-campo-completo"><span>Tipo de servicio</span><select required disabled={tipoRestringido} value={edicionRegistro.tipoOpcion || ''} onChange={e => setEdicionRegistro(actual => actual ? {...actual, tipoOpcion:e.target.value} : actual)}><option value="">Selecciona un tipo de servicio</option>{edicionRegistro.tipoOpcion && !opcionesRegistro.tipos[edicionRegistro.tipoOpcion] && <option value={edicionRegistro.tipoOpcion} disabled>{edicionRegistro.tipoOpcion} (inactivo)</option>}{Object.keys(opcionesRegistro.tipos).map(opcion => <option key={opcion} value={opcion}>{opcion}</option>)}</select></label>
                <BuscadorCategoria valor={edicionRegistro.categoria || ""} categorias={Object.keys(categoriasRegistro)} required={laboratorio} onSeleccionar={categoria => setEdicionRegistro(actual => actual ? { ...actual, categoria, grupo: "" } : actual)} />
                {esTipoEquipo(edicionRegistro.tipoOpcion) && <label className="inventario-campo-completo"><span>Modalidad de cobro</span><select required value={edicionRegistro.modalidadCobro || ''} onChange={e => setEdicionRegistro(actual => actual ? {...actual, modalidadCobro: e.target.value as 'POR_HORA' | 'USO_UNICO'} : actual)}><option value="">Selecciona una modalidad</option><option value="POR_HORA">Por hora</option><option value="USO_UNICO">Uso único</option></select><small>El precio corresponde a una hora o a un uso, según la modalidad elegida.</small></label>}
                <label className="inventario-campo-completo"><span>Descripción</span><textarea required rows={3} maxLength={1000} value={edicionRegistro.descripcion} onChange={e => setEdicionRegistro(actual => actual ? {...actual, descripcion:e.target.value} : actual)} /></label>
                {esTipoProcedimiento(edicionRegistro.tipoOpcion) ? <PaqueteProcedimientoEditor precioServicio={edicionRegistro.precioServicio ?? edicionRegistro.precioVenta} insumos={edicionRegistro.insumos || []} onPrecio={valor => setEdicionRegistro(actual => actual ? { ...actual, precioServicio: valor } : actual)} onInsumos={insumos => setEdicionRegistro(actual => actual ? { ...actual, insumos } : actual)} /> : <label><span>Precio de venta (Bs)</span><input required type="number" min="0" step="0.01" value={String(edicionRegistro.precioVenta)} onChange={e => setEdicionRegistro(actual => actual ? {...actual, precioVenta:Number(e.target.value)} : actual)} /></label>}
              </div> : (
              <div className="inventario-modal-cuerpo inventario-modal-registro-grid">
                <label>
                  <span>Codigo</span>
                  <input
                    value={edicionRegistro.codigo}
                    readOnly
                    disabled
                  />
                </label>
                <label>
                  <span>Nombre o identificacion</span>
                  <input
                    required
                    value={edicionRegistro.nombre}
                    onChange={(event) =>
                      setEdicionRegistro((actual) =>
                        actual ? { ...actual, nombre: event.target.value } : actual,
                      )
                    }
                  />
                </label>
                <label className="inventario-campo-completo">
                  <span>Descripcion</span>
                  <textarea
                    required
                    rows={3}
                    maxLength={1000}
                    value={edicionRegistro.descripcion}
                    onChange={(event) =>
                      setEdicionRegistro((actual) =>
                        actual ? { ...actual, descripcion: event.target.value } : actual,
                      )
                    }
                  />
                </label>
                <label>
                  <span>Unidad de medida</span>
                  <select
                    required
                    value={edicionRegistro.unidadMedida}
                    onChange={(event) =>
                      setEdicionRegistro((actual) =>
                        actual ? { ...actual, unidadMedida: event.target.value } : actual,
                      )
                    }
                  >
                    <option value="">Seleccionar</option>
                    {[...new Set([edicionRegistro.unidadMedida, ...unidadesRegistro])].map(unidad => <option key={unidad} value={unidad}>{unidad}</option>)}
                  </select>
                </label>
                <label>
                  <span>Tipo</span>
                  <select
                    value={(edicionRegistro.tipoOpcion || edicionRegistro.tipo).toUpperCase()}
                    onChange={(event) =>
                      setEdicionRegistro((actual) =>
                        actual ? { ...actual, tipoOpcion: event.target.value, tipo: opcionesRegistro.tipos[event.target.value] } : actual,
                      )
                    }
                  >
                    {Object.keys(opcionesRegistro.tipos).map(valor => <option key={valor}>{valor}</option>)}
                  </select>
                </label>
                <label>
                  <span>Categoria</span>
                  <select
                    required
                    value={edicionRegistro.categoria}
                    onChange={(event) =>
                      setEdicionRegistro((actual) =>
                        actual
                          ? {
                              ...actual,
                              categoria: event.target.value,
                              grupo:
                                subcategoriasPorCategoria[event.target.value]?.[0] ??
                                'General',
                            }
                          : actual,
                      )
                    }
                  >
                    <option value="">Seleccionar</option>
                    {[...new Set([edicionRegistro.categoria, ...Object.keys(categoriasRegistro)])].map((item) => (
                      <option key={item} value={item}> {item} </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Sub categoria</span>
                  <select
                    required
                    value={edicionRegistro.grupo || 'General'}
                    onChange={(event) =>
                      setEdicionRegistro((actual) =>
                        actual ? { ...actual, grupo: event.target.value } : actual,
                      )
                    }
                  >
                    {(subcategoriasPorCategoria[edicionRegistro.categoria]?.length
                      ? subcategoriasPorCategoria[edicionRegistro.categoria]
                      : ['General']
                    ).map((item) => (
                      <option key={item} value={item}> {item} </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Precio de venta</span>
                  <input
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    value={String(edicionRegistro.precioVenta)}
                    onChange={(event) =>
                      setEdicionRegistro((actual) =>
                        actual ? { ...actual, precioVenta: Number(event.target.value) } : actual,
                      )
                    }
                  />
                </label>
                <label>
                  <span>Estado</span>
                  <select
                    required
                    value={normalizarEstadoFormulario(edicionRegistro.estado)}
                    onChange={(event) =>
                      setEdicionRegistro((actual) =>
                        actual
                          ? {
                              ...actual,
                              estado: normalizarEstadoFormulario(event.target.value),
                            }
                          : actual,
                      )
                    }
                  >
                    <option value="activo">Activo</option>
                    <option value="inactivo">Inactivo</option>
                  </select>
                </label>
                <label className="inventario-campo-completo"><span>Clasificacion / familia</span><select value={edicionRegistro.clasificacion || ''} onChange={e => setEdicionRegistro(actual => actual ? { ...actual, clasificacion: e.target.value } : actual)}><option value="">Sin clasificación</option>{clasificacionesRegistro.map(valor => <option key={valor}>{valor}</option>)}</select></label>
                <CapturaCodigo codigo={edicionRegistro.numeroSerie || ''} onCodigo={valor => setEdicionRegistro(actual => actual ? { ...actual, numeroSerie: valor, usarNumeroSerie: Boolean(valor) } : actual)} />
              </div>
              )}
              <footer>
                <button
                  className="inventario-secundario"
                  type="button"
                  onClick={() => setEdicionRegistro(null)}
                >
                  Cancelar
                </button>
                <button className="inventario-primario" type="submit" disabled={guardando}>
                  {guardando ? 'Guardando…' : 'Guardar cambios'}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {mensajeGuardado && !modalRegistroAbierto && !edicionRegistro && <AvisoTemporal mensaje={mensajeGuardado} />}

      {modalRegistroAbierto && (
        <div
          className="inventario-modal-fondo"
          role="presentation"
          onMouseDown={() => setModalRegistroAbierto(false)}
        >
          <section
            className="inventario-modal inventario-modal-registro"
            role="dialog"
            aria-modal="true"
            aria-labelledby="inventario-modal-registro-titulo"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <header>
              <div>
                <span>Nuevo registro</span>
                <h3 id="inventario-modal-registro-titulo">
                  {laboratorio ? 'Registrar análisis' : procedimientos ? 'Registrar procedimiento' : equiposMedicos ? 'Registrar equipo médico' : esServicio ? 'Registrar servicio' : 'Registrar inventario'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalRegistroAbierto(false)}
                aria-label="Cerrar"
              >
                <Icon name="close" size={18} />
              </button>
            </header>
            <form onSubmit={guardarRegistroInventario}>
              {errorOpciones && <p role="alert">{errorOpciones}</p>}
              {mensajeGuardado && <p role="alert">{mensajeGuardado}</p>}
              {esServicio ? <div className="inventario-modal-cuerpo inventario-modal-registro-grid">
                <label className="inventario-campo-completo"><span>{laboratorio ? 'Nombre del análisis' : procedimientos ? 'Nombre del procedimiento' : equiposMedicos ? 'Nombre del equipo médico' : 'Nombre del servicio'}</span><input required maxLength={150} value={formularioRegistro.nombre} onChange={e => actualizarCampoRegistro('nombre', e.target.value)} placeholder={laboratorio ? 'Ej. Hemograma completo' : procedimientos ? 'Ej. Curación de herida' : equiposMedicos ? 'Ej. Monitor cardíaco' : 'Ej. Consulta médica general'} /></label>
                <label className="inventario-campo-completo"><span>Tipo de servicio</span><select required disabled={tipoRestringido || !opcionesCargadas || !!errorOpciones} value={formularioRegistro.tipo} onChange={e => actualizarCampoRegistro('tipo', e.target.value)}><option value="">Selecciona un tipo de servicio</option>{Object.keys(opcionesRegistro.tipos).map(opcion => <option key={opcion} value={opcion}>{opcion}</option>)}</select>{opcionesCargadas && !Object.keys(opcionesRegistro.tipos).length && <small>Registra primero un tipo de servicio activo {laboratorio ? 'LABORATORIOS ' : procedimientos ? 'PROCEDIMIENTOS ' : equiposMedicos ? 'EQUIPOS MEDICOS ' : ''}en Configuración admin.</small>}</label>
                <BuscadorCategoria valor={formularioRegistro.categoria} categorias={Object.keys(categoriasRegistro)} required={laboratorio} onSeleccionar={categoria => actualizarCampoRegistro("categoria", categoria)} />
                {esTipoEquipo(formularioRegistro.tipo) && <label className="inventario-campo-completo"><span>Modalidad de cobro</span><select required value={formularioRegistro.modalidadCobro} onChange={e => actualizarCampoRegistro('modalidadCobro', e.target.value as 'POR_HORA' | 'USO_UNICO')}><option value="POR_HORA">Por hora</option><option value="USO_UNICO">Uso único</option></select><small>El precio corresponde a una hora o a un uso, según la modalidad elegida.</small></label>}
                <label className="inventario-campo-completo"><span>Descripción</span><textarea required rows={3} maxLength={1000} value={formularioRegistro.descripcion} onChange={e => actualizarCampoRegistro('descripcion', e.target.value)} placeholder="Describe el servicio" /></label>
                {esTipoProcedimiento(formularioRegistro.tipo) ? <PaqueteProcedimientoEditor precioServicio={formularioRegistro.precioVenta} insumos={insumosRegistro} onPrecio={valor => actualizarCampoRegistro('precioVenta', valor)} onInsumos={setInsumosRegistro} /> : <label><span>Precio de venta (Bs)</span><input required min="0" step="0.01" type="number" value={formularioRegistro.precioVenta} onChange={e => actualizarCampoRegistro('precioVenta', e.target.value)} placeholder="0.00" /></label>}
              </div> : (
              <div className="inventario-modal-cuerpo inventario-modal-registro-grid">
                <label>
                  <span>Codigo</span>
                  <input value={formularioRegistro.codigo || codigoRegistro} disabled readOnly />
                </label>
                <label>
                  <span>Nombre o identificacion</span>
                  <input
                    required
                    value={formularioRegistro.nombre}
                    onChange={(event) =>
                      actualizarCampoRegistro('nombre', event.target.value)
                    }
                    placeholder={esServicio ? 'Ej. Consulta médica general' : 'Ej. Jeringa descartable 10 ml'}
                  />
                </label>
                <label className="inventario-campo-completo">
                  <span>Descripcion (maximo 1.000 caracteres)</span>
                  <textarea
                    required
                    rows={3}
                    maxLength={1000}
                    value={formularioRegistro.descripcion}
                    onChange={(event) =>
                      actualizarCampoRegistro('descripcion', event.target.value)
                    }
                    placeholder="Detalle breve del producto, insumo o servicio"
                  />
                </label>
                <label>
                  <span>Unidad de medida</span>
                  <select
                    required
                    value={formularioRegistro.unidadMedida}
                    onChange={(event) =>
                      actualizarCampoRegistro('unidadMedida', event.target.value)
                    }
                  >
                    <option value="" disabled>
                      Seleccionar
                    </option>
                    {unidadesRegistro.map(unidad => <option key={unidad} value={unidad}>{unidad}</option>)}
                  </select>
                </label>
                <label>
                  <span>Tipo</span>
                  <select
                    value={formularioRegistro.tipo.toUpperCase()}
                    onChange={(event) => {
                      const siguienteTipo = event.target.value as TipoRegistro;
                      setTipoRegistro(siguienteTipo);
                      actualizarCampoRegistro('tipo', siguienteTipo);
                    }}
                    required
                  >
                    {Object.keys(opcionesRegistro.tipos).map(valor => <option key={valor}>{valor}</option>)}
                  </select>
                </label>
                <label>
                  <span>Categoria</span>
                  <select
                    value={formularioRegistro.categoria || categoriaRegistro}
                    onChange={(event) => {
                      const siguienteCategoria = event.target.value;
                      setCategoriaRegistro(siguienteCategoria);
                      setSubcategoriaRegistro('');
                      actualizarCampoRegistro('categoria', siguienteCategoria);
                      actualizarCampoRegistro('grupo', '');
                    }}
                    required
                  >
                    <option value="" disabled>
                      Seleccionar
                    </option>
                    {Object.keys(categoriasRegistro).map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Sub categoria</span>
                  <select
                    value={formularioRegistro.grupo || subcategoriaRegistro}
                    onChange={(event) => {
                      const siguienteGrupo = event.target.value;
                      setSubcategoriaRegistro(siguienteGrupo);
                      actualizarCampoRegistro('grupo', siguienteGrupo);
                    }}
                    required
                    disabled={!categoriaRegistro}
                  >
                    <option value="" disabled>
                      Seleccionar
                    </option>
                    {subcategoriasDisponibles.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Precio de venta</span>
                  <input
                    required
                    min="0"
                    step="0.01"
                    type="number"
                    value={formularioRegistro.precioVenta}
                    onChange={(event) =>
                      actualizarCampoRegistro('precioVenta', event.target.value)
                    }
                    placeholder="0.00"
                  />
                </label>
                <label>
                  <span>Estado</span>
                  <select
                    required
                    value={formularioRegistro.estado}
                    onChange={(event) =>
                      actualizarCampoRegistro(
                        'estado',
                        event.target.value as 'activo' | 'inactivo',
                      )
                    }
                  >
                    <option value="activo">Activo</option>
                    <option value="inactivo">Inactivo</option>
                  </select>
                </label>
                <label className="inventario-campo-completo"><span>Clasificacion / familia</span><select value={formularioRegistro.clasificacion} onChange={e => actualizarCampoRegistro('clasificacion', e.target.value)}><option value="">Sin clasificación</option>{clasificacionesRegistro.map(valor => <option key={valor}>{valor}</option>)}</select></label>
                <CapturaCodigo codigo={formularioRegistro.numeroSerie} onCodigo={valor => { actualizarCampoRegistro('numeroSerie', valor); setSerieHabilitada(Boolean(valor)); }} />
              </div>
              )}
              <footer>
                <button
                  className="inventario-secundario"
                  type="button"
                  onClick={() => setModalRegistroAbierto(false)}
                >
                  Cancelar
                </button>
                <button className="inventario-primario" type="submit" disabled={guardando}>
                  {guardando ? 'Guardando…' : 'Guardar registro'}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}
