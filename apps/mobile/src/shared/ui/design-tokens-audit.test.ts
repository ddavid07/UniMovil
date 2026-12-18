import { colors, elevation, radius, spacing, typography } from '../theme';

function relativeLuminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [0, 2, 4].map((offset) => {
    const channel = Number.parseInt(hex.slice(1 + offset, 3 + offset), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(foreground: string, background: string): number {
  const lumA = relativeLuminance(foreground);
  const lumB = relativeLuminance(background);
  return (Math.max(lumA, lumB) + 0.05) / (Math.min(lumA, lumB) + 0.05);
}

describe('Sprint 14 design tokens, >= 12px typographic floor and AA contrast (HU-095, HU-100)', () => {
  it('enforces >= 12px font size, >= 1.33 line-height ratio and non-excessive weights across typography tokens', () => {
    for (const [scaleName, style] of Object.entries(typography)) {
      expect({
        scaleName,
        meetsFloor: style.fontSize >= 12,
        readableLineHeight: style.lineHeight >= style.fontSize * 1.3,
        avoidsHeavyWeight: Number(style.fontWeight) <= 700,
      }).toEqual({
        scaleName,
        meetsFloor: true,
        readableLineHeight: true,
        avoidsHeavyWeight: true,
      });
    }
  });

  it('maintains monotonic spacing, radius and 3-tier elevation tokens', () => {
    expect(spacing.xs).toBeLessThan(spacing.sm);
    expect(spacing.sm).toBeLessThan(spacing.md);
    expect(spacing.md).toBeLessThan(spacing.lg);
    expect(spacing.lg).toBeLessThan(spacing.xl);
    expect(spacing.xl).toBeLessThan(spacing.xxl);
    expect(spacing.xxl).toBeLessThan(spacing.section);

    expect(radius.sm).toBeLessThan(radius.md);
    expect(radius.md).toBeLessThan(radius.lg);
    expect(radius.lg).toBeLessThan(radius.xl);
    expect(radius.xl).toBeLessThan(radius.pill);

    expect(Object.keys(elevation)).toEqual(['flat', 'raised', 'floating']);
  });

  it('guarantees WCAG 2.2 AA contrast for semantic soft banners (>= 4.5:1) and control borders (>= 3:1)', () => {
    const textPairs: Array<[string, string, string]> = [
      ['brandStrong on surface', colors.brandStrong, colors.surface],
      ['brandStrong on brandSoft', colors.brandStrong, colors.brandSoft],
      ['primary on surface', colors.primary, colors.surface],
      ['primary on primarySoft', colors.primary, colors.primarySoft],
      ['ink on canvas', colors.ink, colors.canvas],
      ['muted on surfaceAlt', colors.muted, colors.surfaceAlt],
      ['successText on successSoft', colors.successText, colors.successSoft],
      ['dangerText on dangerSoft', colors.dangerText, colors.dangerSoft],
      ['warningText on warningSoft', colors.warningText, colors.warningSoft],
    ];
    for (const [pair, fg, bg] of textPairs) {
      expect({ pair, passesAA: contrastRatio(fg, bg) >= 4.5 }).toEqual({
        pair,
        passesAA: true,
      });
    }

    expect(contrastRatio(colors.controlBorder, colors.surface)).toBeGreaterThanOrEqual(
      3.0,
    );
    expect(
      contrastRatio(colors.controlBorder, colors.surfaceAlt),
    ).toBeGreaterThanOrEqual(3.0);
    expect(contrastRatio(colors.controlBorder, colors.canvas)).toBeGreaterThanOrEqual(
      3.0,
    );
  });
});
