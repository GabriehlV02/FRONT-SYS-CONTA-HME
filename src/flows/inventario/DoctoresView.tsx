import { EncabezadoVista } from '@ui/components/EncabezadoVista';
import { MedicosProfesionalesView } from './subvistas/MedicosProfesionalesView';
import { HorariosProfesionalesView } from './subvistas/HorariosProfesionalesView';
import './InventarioView.css';

export function DoctoresView({ horarios = false, puedeGestionar = false }: { horarios?: boolean; puedeGestionar?: boolean }) {
  return <section className="inventario-vista">
    <EncabezadoVista titulo={horarios ? 'Horarios de atención' : 'Médicos y profesionales'} descripcion={horarios ? 'Registra los días y turnos de atención de cada médico. Horarios de Bolivia.' : 'Administra los profesionales, sus especialidades y datos de contacto.'} icono={horarios ? 'calendar' : 'users'} />
    {horarios ? <HorariosProfesionalesView puedeGestionar={puedeGestionar} /> : <MedicosProfesionalesView puedeGestionar={puedeGestionar} />}
  </section>;
}
