/** Cores que a pessoa pode trocar em Configurações > Aparência. Vazio = padrão da marca. */
export type ColorKey = 'brand' | 'success' | 'danger' | 'warning' | 'info';
export type ColorPrefs = Partial<Record<ColorKey, string>>;
export const COLOR_DEFAULTS: Record<ColorKey, string> = { brand: '#ff422a', success: '#2fb879', danger: '#e5484d', warning: '#f0a63a', info: '#4f7fe8' };
export const HEX = /^#[0-9a-f]{6}$/i;
/** Variáveis que a personalização pode sobrescrever (no elemento raiz). */
export const CUSTOM_VARIABLES = ['--brand', '--brand-hover', '--on-brand', '--accent', '--accent-soft', '--accent-border', '--grainient-color', '--green', '--red', '--amber', '--blue', '--chart-in', '--chart-out'];

/** Texto legível sobre a cor (preto ou branco), pela luminância relativa. */
export function onColor(hex: string) {
  const [r, g, b] = [1, 3, 5].map(index => { const c = parseInt(hex.slice(index, index + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.25 ? '#0c0c0e' : '#ffffff';
}

/**
 * Variáveis CSS para as cores personalizadas. No tema escuro o texto clareia a cor escolhida;
 * no claro, escurece, para manter o contraste dos rótulos dos status nos dois temas.
 */
export function colorVariables(colors: ColorPrefs, theme: 'light' | 'dark'): Record<string, string> {
  const vars: Record<string, string> = {};
  const text = (hex: string) => theme === 'dark' ? `color-mix(in srgb, ${hex} 68%, white)` : `color-mix(in srgb, ${hex} 72%, black)`;
  const brand = colors.brand && HEX.test(colors.brand) ? colors.brand : '';
  if (brand) {
    vars['--brand'] = brand;
    vars['--brand-hover'] = `color-mix(in srgb, ${brand} 85%, white)`;
    vars['--on-brand'] = onColor(brand);
    vars['--accent'] = text(brand);
    vars['--accent-soft'] = `color-mix(in srgb, ${brand} ${theme === 'dark' ? 18 : 12}%, var(--surface-1))`;
    vars['--accent-border'] = `color-mix(in srgb, ${brand} 45%, var(--surface-1))`;
    vars['--grainient-color'] = brand;
  }
  const semantic: Array<[ColorKey, string, string?]> = [['success', '--green', '--chart-in'], ['danger', '--red', '--chart-out'], ['warning', '--amber'], ['info', '--blue']];
  for (const [key, variable, chart] of semantic) {
    const value = colors[key];
    if (!value || !HEX.test(value)) continue;
    vars[variable] = text(value);
    if (chart) vars[chart] = value;
  }
  return vars;
}
