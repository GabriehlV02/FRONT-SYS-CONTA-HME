import { EncabezadoVista } from '@ui/components/EncabezadoVista';
import { MedicosProfesionalesView } from './subvistas/MedicosProfesionalesView';
import { HorariosProfesionalesView } from './subvistas/HorariosProfesionalesView';
import './InventarioView.css';

export function DoctoresView({ horarios = false, puedeGestionar = false }: { horarios?: boolean; puedeGestionar?: boolean }) {
  return <section className="inventario-vista">
    {horarios && <EncabezadoVista titulo="Horarios de atención" descripcion="Registra los días y turnos de atención de cada médico. Horarios de Bolivia." icono="calendar" />}
    {horarios ? <HorariosProfesionalesView puedeGestionar={puedeGestionar} /> : <MedicosProfesionalesView puedeGestionar={puedeGestionar} />}
  </section>;
}
