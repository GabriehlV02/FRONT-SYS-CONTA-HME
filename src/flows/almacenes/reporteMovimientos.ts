export type Resumen = { entradas: number; salidas: number; vendidas: number; ventas: number; consumos: number; operaciones: number };
export type Almacen = { id: number; nombre: string; sucursal: string | null };
export type Movimiento = { id: string; fecha: string; tipo: 'entrada' | 'salida'; origen: string; cantidad: number; almacen: string; referencia: string; lote: string; codigo: string; item: string; unidad: string };
export type Item = Resumen & { itemId: number; codigo: string; nombre: string; unidad: string; almacenId: number; almacen: string };
export type Reporte = {
  mes: string; almacenes: Almacen[]; resumen: Resumen;
  porAlmacen: (Resumen & { id: number; nombre: string })[];
  porItem: Item[]; movimientos: Movimiento[];
  paginacion: { pagina: number; ultima: number; total: number };
};
export const nombreMes = (mes: string) => new Date(`${mes}-01T12:00:00Z`).toLocaleDateString('es-BO', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export function mesesDelPeriodo(desde: string, hasta: string): string[] {
  const valido = (mes: string) => /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(mes);
  if (!valido(desde) || !valido(hasta)) throw new Error('Selecciona un mes inicial y un mes final válidos.');
  if (desde > hasta) throw new Error('El mes final debe ser igual o posterior al mes inicial.');
  const indice = (mes: string) => Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5)) - 1;
  const meses: string[] = [];
  for (let cursor = indice(desde); cursor <= indice(hasta); cursor++) {
    meses.push(`${String(Math.floor(cursor / 12)).padStart(4, '0')}-${String(cursor % 12 + 1).padStart(2, '0')}`);
  }
  return meses;
}

export async function cargarReportesCompletos(
  meses: string[],
  consultar: (mes: string, pagina: number) => Promise<Reporte>,
  signal: AbortSignal,
  progreso: (texto: string) => void,
): Promise<Reporte[]> {
  const reportes: Reporte[] = [];
  for (const mes of meses) {
    signal.throwIfAborted();
    progreso(`Consultando ${nombreMes(mes)} (${reportes.length + 1} de ${meses.length})…`);
    const primero = await consultar(mes, 1);
    signal.throwIfAborted();
    if (primero.mes !== mes || primero.paginacion.pagina !== 1 || !Number.isInteger(primero.paginacion.ultima) || primero.paginacion.ultima < 1) {
      throw new Error('El servidor devolvió un reporte incompleto. Vuelve a intentarlo.');
    }
    const movimientos = [...primero.movimientos];
    for (let pagina = 2; pagina <= primero.paginacion.ultima; pagina++) {
      signal.throwIfAborted();
      progreso(`${nombreMes(mes)} · página ${pagina} de ${primero.paginacion.ultima}…`);
      const siguiente = await consultar(mes, pagina);
      signal.throwIfAborted();
      if (siguiente.mes !== mes || siguiente.paginacion.pagina !== pagina || siguiente.paginacion.total !== primero.paginacion.total || siguiente.paginacion.ultima !== primero.paginacion.ultima) {
        throw new Error('Los movimientos cambiaron durante la consulta. Vuelve a exportar para obtener el reporte completo.');
      }
      movimientos.push(...siguiente.movimientos);
    }
    if (movimientos.length !== primero.paginacion.total || new Set(movimientos.map(m => m.id)).size !== movimientos.length) {
      throw new Error('No se pudieron reunir todos los movimientos del período. Vuelve a intentarlo.');
    }
    reportes.push({ ...primero, movimientos });
  }
  return reportes;
}

type Celda = string | number;
export type SeccionReporte = { nombre: string; columnas: string[]; filas: Celda[][] };
export function seccionesReporte(reportes: Reporte[], incluirMovimientos: boolean): SeccionReporte[] {
  const secciones: SeccionReporte[] = [
    { nombre: 'Resumen mensual', columnas: ['Mes', 'Cantidad vendida', 'Ventas', 'Entradas', 'Salidas', 'Consumo clínico', 'Movimientos'],
      filas: reportes.map(r => [nombreMes(r.mes), r.resumen.vendidas, r.resumen.ventas, r.resumen.entradas, r.resumen.salidas, r.resumen.consumos, r.paginacion.total]) },
    { nombre: 'Por almacén', columnas: ['Mes', 'Almacén / sucursal', 'Cantidad vendida', 'Ventas', 'Entradas', 'Salidas', 'Consumo clínico', 'Movimientos'],
      filas: reportes.flatMap(r => r.porAlmacen.map(a => [nombreMes(r.mes), a.nombre, a.vendidas, a.ventas, a.entradas, a.salidas, a.consumos, a.operaciones])) },
    { nombre: 'Por ítem', columnas: ['Mes', 'Código', 'Ítem', 'Unidad', 'Almacén', 'Cantidad vendida', 'Entradas', 'Salidas', 'Consumo clínico'],
      filas: reportes.flatMap(r => r.porItem.map(i => [nombreMes(r.mes), i.codigo, i.nombre, i.unidad, i.almacen, i.vendidas, i.entradas, i.salidas, i.consumos])) },
  ];
  if (incluirMovimientos) secciones.push({ nombre: 'Movimientos', columnas: ['Mes', 'Fecha y hora (Bolivia)', 'Código', 'Ítem', 'Tipo', 'Operación', 'Cantidad', 'Unidad', 'Almacén', 'Referencia', 'Lote'],
    filas: reportes.flatMap(r => r.movimientos.map(m => [nombreMes(r.mes), new Date(m.fecha).toLocaleString('es-BO', { timeZone: 'America/La_Paz', dateStyle: 'short', timeStyle: 'short' }), m.codigo, m.item, m.tipo === 'entrada' ? 'Entrada' : 'Salida', m.origen, m.cantidad, m.unidad, m.almacen, m.referencia, m.lote || 'Sin lote'])) });
  return secciones;
}
