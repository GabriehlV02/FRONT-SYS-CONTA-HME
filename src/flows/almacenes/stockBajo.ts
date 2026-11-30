export type ItemStockBajo = { id: number; codigo: string; nombre: string; marca: string; presentacion: string; unidad: string; stock: number };
export type ListaStockBajo = { data: ItemStockBajo[]; total: number; current_page: number; last_page: number; umbral: number; almacenes: { id: number; nombre: string; sucursal: string | null }[] };
export type ResumenMovimiento = { inicio: string; desde: string; hasta: string; entradas: number; salidas: number; neto: number };
export type DetalleMovimientos = {
  item: ItemStockBajo; desde: string; hasta: string; agrupacion: 'semana' | 'mes';
  totales: { entradas: number; salidas: number; neto: number };
  periodos: ResumenMovimiento[];
  movimientos: { id: string; fecha: string; tipo: 'entrada' | 'salida'; origen: string; cantidad: number; almacenId: number; almacen: string; referencia: string; lote: string }[];
  paginacion: { pagina: number; ultima: number; total: number };
};
export const cantidadStock = (cantidad: number) => cantidad.toLocaleString('es-BO', { maximumFractionDigits: 3 });
export const fechaStock = (fecha: string) => new Date(`${fecha}T12:00:00Z`).toLocaleDateString('es-BO', { timeZone: 'UTC' });
