import { useId } from 'react';

type Props = {
  valor: string;
  categorias: string[];
  onSeleccionar: (valor: string) => void;
  required?: boolean;
};

export function BuscadorCategoria({ valor, categorias, onSeleccionar, required = false }: Props) {
  const lista = useId();
  return <label className="inventario-campo-completo">
    <span>Categoría</span>
    <input
      list={lista}
      value={valor}
      required={required}
      autoComplete="off"
      placeholder="Buscar y seleccionar una categoría"
      onChange={event => {
        const texto = event.target.value;
        const coincidencia = categorias.find(categoria => categoria.toLocaleLowerCase() === texto.trim().toLocaleLowerCase());
        event.target.setCustomValidity(texto && !coincidencia ? 'Selecciona una categoría del catálogo.' : '');
        onSeleccionar(coincidencia ?? texto);
      }}
    />
    <datalist id={lista}>{categorias.map(categoria => <option key={categoria} value={categoria} />)}</datalist>
    {!categorias.length && <small>Crea una categoría activa en Configuración admin → Categorías.</small>}
  </label>;
}
