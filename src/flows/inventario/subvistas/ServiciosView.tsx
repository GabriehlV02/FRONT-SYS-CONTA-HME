import { CatalogoView } from '../componentes/CatalogoView';

export function ServiciosView({ puedeGestionar = false, equiposMedicos = false, procedimientos = false, laboratorio = false }: { puedeGestionar?: boolean; equiposMedicos?: boolean; procedimientos?: boolean; laboratorio?: boolean }) {
  return <CatalogoView key={laboratorio ? 'laboratorio' : procedimientos ? 'procedimientos' : equiposMedicos ? 'equipos' : 'servicios'} tipo="servicios" laboratorio={laboratorio} procedimientos={procedimientos} equiposMedicos={equiposMedicos} puedeGestionar={puedeGestionar} />;
}
