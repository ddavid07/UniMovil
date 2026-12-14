import { fireEvent, render } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { colors, typography } from '../theme';
import {
  ActionButton,
  CollapsibleSection,
  FilterChip,
  ScreenShell,
  SurfaceCard,
} from './index';

function luminance(hex: string) {
  function channel(offset: number) {
    const v = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}
const c = colors;
it.each([
  [c.brand, c.surface, 4.5],
  [c.brandStrong, c.surface, 4.5],
  [c.brandStrong, c.brandSoft, 4.5],
  [c.brandStrong, c.canvas, 4.5],
  [c.primary, c.surface, 4.5],
  [c.primary, c.primarySoft, 4.5],
  [c.ink, c.surface, 4.5],
  [c.ink, c.surfaceAlt, 4.5],
  [c.muted, c.surfaceAlt, 4.5],
  [c.successText, c.successSoft, 4.5],
  [c.warningText, c.warningSoft, 4.5],
  [c.dangerText, c.dangerSoft, 4.5],
  [c.surface, c.dangerText, 4.5],
  [c.controlBorder, c.surface, 3],
  [c.controlBorder, c.primarySoft, 3],
  [c.controlBorder, c.canvas, 3],
  [c.focusRing, c.surface, 3],
] as const)('checks %s against %s at %s:1', (fg, bg, min) => {
  const a = luminance(fg),
    b = luminance(bg);
  expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toBeGreaterThanOrEqual(min);
});
it('keeps the minimum type size', () => {
  for (const entry of Object.values(typography))
    expect(entry.fontSize).toBeGreaterThanOrEqual(12);
});
it.each(['primary', 'tonal', 'outline', 'ghost', 'danger'] as const)(
  'renders %s with accessible disabled state',
  async (variant) => {
    const press = jest.fn();
    const view = await render(
      <ActionButton
        compact
        variant={variant}
        label="Guardar"
        accessibilityLabel="Guardar ruta"
        accessibilityHint="En favoritos"
        testID="save"
        style={{ flex: 1 }}
        accessibilityState={{ busy: true }}
        disabled
        onPress={press}
      />,
    );
    const button = view.getByRole('button', { name: 'Guardar ruta' });
    expect(button).toBe(view.getByTestId('save'));
    expect(StyleSheet.flatten(button.props.style).flex).toBe(1);
    expect(button.props.accessibilityHint).toBe('En favoritos');
    expect(button.props.accessibilityState).toMatchObject({
      disabled: true,
      busy: true,
    });
    expect(StyleSheet.flatten(button.props.style).minHeight).toBeGreaterThanOrEqual(
      variant === 'primary' ? 44 : 36,
    );
    await fireEvent.press(button);
    expect(press).not.toHaveBeenCalled();
  },
);
it.each(['checkbox', 'radio'] as const)('reports selection on a %s', async (role) => {
  const press = jest.fn();
  const chip = (selected: boolean) => (
    <FilterChip
      accessibilityRole={role}
      label="Bibliotecas"
      selected={selected}
      testID="filter"
      style={{ maxWidth: '100%' }}
      onPress={press}
    />
  );
  const view = await render(chip(false));
  await fireEvent.press(view.getByRole(role, { name: 'Bibliotecas', checked: false }));
  expect(press).toHaveBeenCalledTimes(1);
  await view.rerender(chip(true));
  const filter = view.getByRole(role, { name: 'Bibliotecas', checked: true });
  expect(filter).toBe(view.getByTestId('filter'));
  expect(filter.props.accessibilityState.selected).toBeUndefined();
  expect(StyleSheet.flatten(filter.props.style).maxWidth).toBe('100%');
  expect(view.getByText('✓', { includeHiddenElements: true })).toBeTruthy();
});
it('exposes expanded state and shows content only when expanded', async () => {
  const toggle = jest.fn();
  const section = (expanded: boolean) => (
    <CollapsibleSection
      title="Rutas"
      expanded={expanded}
      testID="routes"
      onPress={toggle}
    >
      <Text>Destino</Text>
    </CollapsibleSection>
  );
  const view = await render(section(false));
  expect(view.queryByText('Destino')).toBeNull();
  await fireEvent.press(view.getByRole('button', { name: 'Rutas', expanded: false }));
  expect(toggle).toHaveBeenCalledTimes(1);
  await view.rerender(section(true));
  expect(view.getByTestId('routes').props.accessibilityState.expanded).toBe(true);
  expect(view.getByText('Destino')).toBeTruthy();
});
it('renders a secondary surface and delegates return navigation', async () => {
  const back = jest.fn();
  const view = await render(
    <ScreenShell onBackToCampus={back} testID="page">
      <SurfaceCard tone="surfaceAlt" level="raised" testID="card">
        <Text>Avisos</Text>
      </SurfaceCard>
    </ScreenShell>,
  );
  expect(view.getByTestId('page')).toBeTruthy();
  expect(StyleSheet.flatten(view.getByTestId('card').props.style).backgroundColor).toBe(
    colors.surfaceAlt,
  );
  await fireEvent.press(view.getByRole('link', { name: /Volver al campus/ }));
  expect(back).toHaveBeenCalledTimes(1);
});
