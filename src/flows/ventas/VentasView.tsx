import { useEffect, useState } from 'react';
import {
  VentasNavegacion,
  type SubvistaVentas,
} from './componentes/VentasNavegacion';
import { PuntoVentaView } from './subvistas/PuntoVentaView';
import { CuentasAbiertasView } from './subvistas/CuentasAbiertasView';
import { CajaDiaView } from './subvistas/CajaDiaView';
import { FacturasView } from './subvistas/FacturasView';
import { ClientesView } from '../inventario/subvistas/ClientesView';
import './VentasView.css';

export function VentasView({
  activeId,
  onNavigate,
}: {
  activeId?: string;
  onNavigate?: (id: string) => void;
}) {
  const resolverSubvista = (id?: string): SubvistaVentas =>
    id === 'ventas-cuentas'
      ? 'cuentas-abiertas'
      : id === 'ventas-caja'
        ? 'caja-dia'
        : id === 'ventas-facturas'
          ? 'facturas'
          : id === 'ventas-clientes'
            ? 'clientes'
            : 'ventas';
  const [subvista, setSubvista] = useState<SubvistaVentas>(() =>
    resolverSubvista(activeId),
  );
  useEffect(() => setSubvista(resolverSubvista(activeId)), [activeId]);
  const seleccionarSubvista = (vista: SubvistaVentas) => {
    setSubvista(vista);
    const rutas: Record<SubvistaVentas, string> = {
      ventas: 'ventas',
      'cuentas-abiertas': 'ventas-cuentas',
      'caja-dia': 'ventas-caja',
      facturas: 'ventas-facturas',
      clientes: 'ventas-clientes',
    };
    onNavigate?.(rutas[vista]);
  };

  return (
    <section className="ventas-vista ventas-vista-vacia">
      <div className="ventas-cabecera-subvistas">
        <VentasNavegacion activa={subvista} onSeleccionar={seleccionarSubvista} />
        {subvista === 'ventas' && <div id="ventas-contexto-slot" className="ventas-contexto-slot" />}
      </div>
      {subvista === 'ventas' && <PuntoVentaView />}
      {subvista === 'cuentas-abiertas' && <CuentasAbiertasView />}
      {subvista === 'caja-dia' && <CajaDiaView />}
      {subvista === 'facturas' && <FacturasView />}
      {subvista === 'clientes' && <ClientesView />}
    </section>
  );
}
