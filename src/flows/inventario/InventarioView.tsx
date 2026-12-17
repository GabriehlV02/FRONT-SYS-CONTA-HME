import { useEffect, useState } from 'react';
import {
  InventarioNavegacion,
  type SubvistaInventario,
} from './componentes/InventarioNavegacion';
import { ProductosInsumosView } from './subvistas/ProductosInsumosView';
import { ServiciosView } from './subvistas/ServiciosView';
import { ReportesInventarioView } from './subvistas/ReportesInventarioView';
import { ItemsGeneralView } from './subvistas/ItemsGeneralView';
import { ConfiguracionAdminView } from './subvistas/ConfiguracionAdminView';
import './InventarioView.css';
import { EncabezadoVista } from '@ui/components/EncabezadoVista';

export function InventarioView({ activeId, onNavigate, permisos = [], administraCatalogo = false }: { activeId?: string; onNavigate?: (id: string) => void; permisos?: string[]; administraCatalogo?: boolean }) {
  const resolveSubvista = (id?: string): SubvistaInventario =>
    id === 'inventario-laboratorio' ? 'laboratorio' : id === 'inventario-admin' ? 'admin' : id === 'inventario-servicios'
      ? 'servicios'
      : id === 'inventario-productos'
        ? 'productos'
        : id === 'inventario-equipos'
          ? 'equipos'
          : id === 'inventario-procedimientos'
            ? 'procedimientos'
      : id === 'inventario-todo'
        ? 'todo'
        : id === 'inventario-reportes'
          ? 'reportes'
          : 'todo';
  const [subvista, setSubvista] = useState<SubvistaInventario>(() =>
    resolveSubvista(activeId),
  );
  useEffect(() => setSubvista(resolveSubvista(activeId)), [activeId]);
  const seleccionarSubvista = (vista: SubvistaInventario) => {
    setSubvista(vista);
    onNavigate?.(`inventario-${vista}`);
  };

  return (
    <section className="inventario-vista">
      <InventarioNavegacion activa={subvista} onSeleccionar={seleccionarSubvista} />
      {subvista === 'admin' && <EncabezadoVista titulo="Configuración de inventario" descripcion="Organiza los tipos, unidades de medida, categorías y familias del catálogo." icono="settings" />}
      {subvista === 'productos' && <ProductosInsumosView puedeGestionar={administraCatalogo && permisos.includes('INVENTARIO_GESTIONAR')} />}
      {subvista === 'servicios' && <ServiciosView puedeGestionar={administraCatalogo && permisos.includes('INVENTARIO_GESTIONAR')} />}
      {subvista === 'laboratorio' && <ServiciosView laboratorio puedeGestionar={administraCatalogo && permisos.includes('INVENTARIO_GESTIONAR')} />}
      {subvista === 'equipos' && <ServiciosView equiposMedicos puedeGestionar={administraCatalogo && permisos.includes('INVENTARIO_GESTIONAR')} />}
      {subvista === 'procedimientos' && <ServiciosView procedimientos puedeGestionar={administraCatalogo && permisos.includes('INVENTARIO_GESTIONAR')} />}
      {subvista === 'todo' && <ItemsGeneralView puedeGestionar={administraCatalogo && permisos.includes('INVENTARIO_GESTIONAR')} />}
      {subvista === 'reportes' && <ReportesInventarioView onVolver={() => seleccionarSubvista('todo')} />}
      {subvista === 'admin' && <ConfiguracionAdminView puedeGestionar={administraCatalogo && permisos.includes('INVENTARIO_GESTIONAR')} />}
    </section>
  );
}


