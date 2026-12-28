type Compra = {
  id: string;
  fecha: string;
  proveedor: string;
  almacen: string;
  lineas: { itemId: number; codigo: string; producto: string; unidad: string; cantidad: number; costoUnitario: number }[];
};

export type VariacionPrecio = {
  itemId: number; codigo: string; nombre: string; unidad: string;
  ingreso: string; fecha: string; proveedor: string; almacen: string;
  costoActual: number; costoAnterior: number | null;
  ingresoAnterior: string | null; fechaAnterior: string | null;
  diferencia: number | null; porcentaje: number | null;
};

const redondear = (valor: number) => Math.round((valor + Number.EPSILON) * 10000) / 10000;

export function calcularVariacionPrecios(ingresos: Compra[]): VariacionPrecio[] {
  const historial = new Map<number, VariacionPrecio[]>();
  const ordenados = [...ingresos].sort((a, b) => b.fecha.localeCompare(a.fecha) || Number(b.id.split('-').pop()) - Number(a.id.split('-').pop()));
  for (const ingreso of ordenados) {
    const agrupados = new Map<number, { linea: Compra['lineas'][number]; cantidad: number; costo: number }>();
    for (const linea of ingreso.lineas) {
      const cantidad = Number(linea.cantidad), costo = Number(linea.costoUnitario);
      if (!Number.isFinite(cantidad) || cantidad <= 0 || !Number.isFinite(costo) || costo < 0) continue;
      const grupo = agrupados.get(linea.itemId) ?? { linea, cantidad: 0, costo: 0 };
      grupo.cantidad += cantidad;
      grupo.costo += cantidad * costo;
      agrupados.set(linea.itemId, grupo);
    }
    for (const [itemId, grupo] of agrupados) {
      const compras = historial.get(itemId) ?? [];
      if (compras.length >= 2) continue;
      compras.push({
        itemId, codigo: grupo.linea.codigo, nombre: grupo.linea.producto, unidad: grupo.linea.unidad,
        ingreso: ingreso.id, fecha: ingreso.fecha, proveedor: ingreso.proveedor, almacen: ingreso.almacen,
        costoActual: redondear(grupo.costo / grupo.cantidad), costoAnterior: null,
        ingresoAnterior: null, fechaAnterior: null, diferencia: null, porcentaje: null,
      });
      historial.set(itemId, compras);
    }
  }
  return [...historial.values()].map(([actual, anterior]) => {
    if (!anterior) return actual;
    const diferencia = redondear(actual.costoActual - anterior.costoActual);
    return { ...actual, costoAnterior: anterior.costoActual, ingresoAnterior: anterior.ingreso, fechaAnterior: anterior.fecha,
      diferencia, porcentaje: anterior.costoActual === 0 ? null : diferencia / anterior.costoActual * 100 };
  });
}
