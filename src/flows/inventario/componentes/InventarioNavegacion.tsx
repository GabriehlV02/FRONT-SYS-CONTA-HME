import { HorizontalSubvistaNav } from '@ui/components/HorizontalSubvistaNav';
import { BotonSubvista } from '@ui/components/BotonSubvista';

export type SubvistaInventario =
  'productos' | 'servicios' | 'laboratorio' | 'equipos' | 'procedimientos' | 'todo' | 'reportes' | 'admin';

type Props = {
  activa: SubvistaInventario;
  onSeleccionar: (vista: SubvistaInventario) => void;
};

export function InventarioNavegacion({ activa, onSeleccionar }: Props) {
  return (
    <HorizontalSubvistaNav
      className="inventario-subvistas"
      ariaLabel="Subvistas de Inventario"
    >
      <BotonSubvista
        nombre="Ítems general"
        icono="eye"
        activa={activa === 'todo'}
        onSeleccionar={() => onSeleccionar('todo')}
        claseIcono="inventario-subvista-icono"
      />
      <BotonSubvista
        nombre="Productos e insumos"
        icono="package"
        activa={activa === 'productos'}
        onSeleccionar={() => onSeleccionar('productos')}
        claseIcono="inventario-subvista-icono"
      />
      <BotonSubvista
        nombre="Servicios"
        icono="asset"
        activa={activa === 'servicios'}
        onSeleccionar={() => onSeleccionar('servicios')}
        claseIcono="inventario-subvista-icono"
      />
      <BotonSubvista
        nombre="Equipos médicos"
        icono="asset"
        activa={activa === 'equipos'}
        onSeleccionar={() => onSeleccionar('equipos')}
        claseIcono="inventario-subvista-icono"
      />
      <BotonSubvista
        nombre="Procedimientos"
        icono="asset"
        activa={activa === 'procedimientos'}
        onSeleccionar={() => onSeleccionar('procedimientos')}
        claseIcono="inventario-subvista-icono"
      />
      <BotonSubvista
        nombre="Laboratorio"
        icono="asset"
        activa={activa === 'laboratorio'}
        onSeleccionar={() => onSeleccionar('laboratorio')}
        claseIcono="inventario-subvista-icono"
      />
      <BotonSubvista
        nombre="Reportes"
        icono="audit"
        activa={activa === 'reportes'}
        onSeleccionar={() => onSeleccionar('reportes')}
        claseIcono="inventario-subvista-icono"
      />
      <BotonSubvista
        nombre="Configuración admin"
        icono="audit"
        activa={activa === 'admin'}
        onSeleccionar={() => onSeleccionar('admin')}
        claseIcono="inventario-subvista-icono"
      />
    </HorizontalSubvistaNav>
  );
}
