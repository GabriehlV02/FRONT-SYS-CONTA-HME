import { CatalogoView } from '../componentes/CatalogoView';

export function ServiciosView({ puedeGestionar = false, equiposMedicos = false }: { puedeGestionar?: boolean; equiposMedicos?: boolean }) {
  return <CatalogoView key={equiposMedicos ? 'equipos' : 'servicios'} tipo="servicios" equiposMedicos={equiposMedicos} puedeGestionar={puedeGestionar} />;
}
