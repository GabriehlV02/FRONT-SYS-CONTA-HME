import { useEffect, useState } from 'react';
import {
  AlmacenesNavegacion,
  type SubvistaAlmacenes,
} from './AlmacenesNavegacion';
import { AlmacenesView as AlmacenesListadoView } from '../inventario/subvistas/AlmacenesView';
import { ReportesInventarioView } from '../inventario/subvistas/ReportesInventarioView';
import { StockView } from '../inventario/subvistas/StockView';
import { ControlesVencimientoView } from './ControlesVencimientoView';

export function AlmacenesView({ activeId, onNavigate, puedeGestionarUbicaciones = false }: { activeId?: string; onNavigate?: (id: string) => void; puedeGestionarUbicaciones?: boolean }) {
  const resolveSubvista = (id?: string): SubvistaAlmacenes =>
    id === 'almacenes-almacenes'
      ? 'almacenes'
      : id === 'almacenes-reportes'
        ? 'reportes'
        : id === 'almacenes-controles'
          ? 'controles'
        : 'stock';
  const [subvista, setSubvista] = useState<SubvistaAlmacenes>(() =>
    resolveSubvista(activeId),
  );
  useEffect(() => setSubvista(resolveSubvista(activeId)), [activeId]);
  const seleccionarSubvista = (vista: SubvistaAlmacenes) => {
    setSubvista(vista);
    onNavigate?.(vista === 'stock' ? 'almacenes' : `almacenes-${vista}`);
  };

  return (
    <section className="inventario-vista">
      <AlmacenesNavegacion activa={subvista} onSeleccionar={seleccionarSubvista} />
      {subvista === 'stock' && <StockView puedeEditarUbicacion={puedeGestionarUbicaciones} onReportes={() => seleccionarSubvista('reportes')} />}
      {subvista === 'almacenes' && <AlmacenesListadoView />}
      {subvista === 'controles' && <ControlesVencimientoView />}
      {subvista === 'reportes' && <ReportesInventarioView onVolver={() => seleccionarSubvista('stock')} />}
    </section>
  );
}
