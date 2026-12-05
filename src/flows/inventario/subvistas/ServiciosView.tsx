import { CatalogoView } from '../componentes/CatalogoView';

export function ServiciosView({ puedeGestionar = false, equiposMedicos = false, procedimientos = false }: { puedeGestionar?: boolean; equiposMedicos?: boolean; procedimientos?: boolean }) {
  return <CatalogoView key={procedimientos ? 'procedimientos' : equiposMedicos ? 'equipos' : 'servicios'} tipo="servicios" procedimientos={procedimientos} equiposMedicos={equiposMedicos} puedeGestionar={puedeGestionar} />;
}
