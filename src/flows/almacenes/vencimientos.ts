export type LoteVencimiento = {
  id: string;
  codigo: string;
  nombre?: string;
  marca?: string;
  lote?: string;
  vence?: string;
  disponible: number | string;
  almacenId?: number | null;
  almacen?: string;
  sucursal?: string;
  unidad?: string;
};

export const fechaConsultaVencimientos = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz' }).format(new Date());
const normalizar = (texto: string) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');

export function revisarVencimientos(lotes: LoteVencimiento[], hoy: string, plazo: number, almacen = 'todos', busqueda = '') {
  const inicio = Date.parse(`${hoy}T00:00:00Z`);
  const palabras = normalizar(busqueda.trim()).split(/\s+/).filter(Boolean);
  return lotes.flatMap(lote => {
    const disponible = Number(lote.disponible);
    if (!Number.isFinite(disponible) || disponible <= 0 || !lote.vence || !/^\d{4}-\d{2}-\d{2}$/.test(lote.vence)) return [];
    const fecha = Date.parse(`${lote.vence}T00:00:00Z`);
    if (!Number.isFinite(fecha) || new Date(fecha).toISOString().slice(0, 10) !== lote.vence) return [];
    const dias = Math.round((fecha - inicio) / 86_400_000);
    if (!Number.isFinite(dias) || dias > plazo || (almacen !== 'todos' && String(lote.almacenId) !== almacen)) return [];
    const texto = normalizar(`${lote.codigo} ${lote.nombre || ''} ${lote.marca || ''} ${lote.lote || ''} ${lote.almacen || ''} ${lote.sucursal || ''}`);
    if (!palabras.every(palabra => texto.includes(palabra))) return [];
    return [{ ...lote, disponible, dias }];
  }).sort((a, b) => a.dias - b.dias || (a.nombre || a.codigo).localeCompare(b.nombre || b.codigo, 'es') || a.id.localeCompare(b.id));
}

export function estadoVencimiento(dias: number): string {
  if (dias < 0) return `Vencido hace ${Math.abs(dias)} día${dias === -1 ? '' : 's'}`;
  if (dias === 0) return 'Vence hoy';
  return `Vence en ${dias} día${dias === 1 ? '' : 's'}`;
}
