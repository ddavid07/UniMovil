import { fireEvent, render } from '@testing-library/react-native';
import catalog from '../data/campus-places.json';
import { parsePlaces } from '../domain/places';
import { PlaceResults } from './PlaceResults';

const places = parsePlaces(catalog);

describe('place results component', () => {
  it('provides a text alternative for places and selects the requested item', async () => {
    const onSelect = jest.fn();
    const { getByTestId } = await render(
      <PlaceResults
        onClear={jest.fn()}
        onSelect={onSelect}
        places={places.slice(0, 1)}
        query=""
        selectedId={null}
      />,
    );

    await fireEvent.press(getByTestId('place-result-osm-node-1212072743'));

    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Vicente Aleixandre' }),
    );
  });

  it('offers a clear action when a query has no matches', async () => {
    const onClear = jest.fn();
    const { getByRole, getByText } = await render(
      <PlaceResults
        onClear={onClear}
        onSelect={jest.fn()}
        places={[]}
        query="Lugar inexistente"
        selectedId={null}
      />,
    );

    await fireEvent.press(getByRole('button', { name: 'Borrar búsqueda' }));

    expect(onClear).toHaveBeenCalledTimes(1);
    expect(getByText('Cambia la búsqueda para encontrar otro lugar.')).toBeTruthy();
  });

  it('prompts for a second character on one-character searches', async () => {
    const { getByText } = await render(
      <PlaceResults
        onClear={jest.fn()}
        onSelect={jest.fn()}
        places={[]}
        query="f"
        selectedId={null}
      />,
    );

    expect(getByText('Escribe al menos dos caracteres para buscar.')).toBeTruthy();
    expect(getByText('Añade otro carácter para mostrar sugerencias.')).toBeTruthy();
  });

  it('offers both category reset and search clear actions when active filters hide all matches', async () => {
    const onClear = jest.fn();
    const onResetFilters = jest.fn();
    const { getByRole, getByText } = await render(
      <PlaceResults
        hasCategoryFilters
        onClear={onClear}
        onResetFilters={onResetFilters}
        onSelect={jest.fn()}
        places={[]}
        query="farmacia"
        selectedId={null}
      />,
    );

    expect(getByText('No hay coincidencias en las categorías activas.')).toBeTruthy();
    await fireEvent.press(getByRole('button', { name: 'Restablecer categorías' }));
    await fireEvent.press(getByRole('button', { name: 'Borrar búsqueda' }));

    expect(onResetFilters).toHaveBeenCalledTimes(1);
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('uses singular and plural match counters accurately', async () => {
    const view = await render(
      <PlaceResults
        onClear={jest.fn()}
        onSelect={jest.fn()}
        places={places.slice(0, 1)}
        query="vicente"
        selectedId={places[0]!.id}
      />,
    );
    expect(view.getByText('1 coincidencia')).toBeTruthy();

    await view.rerender(
      <PlaceResults
        onClear={jest.fn()}
        onSelect={jest.fn()}
        places={places.slice(0, 2)}
        query="campus"
        selectedId={null}
      />,
    );
    expect(view.getByText('2 coincidencias')).toBeTruthy();
  });
});
