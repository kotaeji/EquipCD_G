// TURN-105. Template tokens (color, space, radius, size, type) for light and dark.
// CSS names drop the slash: bg/canvas → --bg-canvas. Defined here once; themes read these values.

export const BRAND = '#A20034';
/** Filled primary button. Both modes. Same value as light accent/hover. */
export const ACCENT_FILL = '#007BE5';

const LEVEL = {
  'level/workspace': '#7B61FF',
  'level/project-1': '#0D99FF',
  'level/project-2': '#0FA9A0',
  'level/project-3': '#FF7A1A',
  'level/project-4': '#E84A8A',
} as const;

export const COLOR = {
  light: {
    'bg/canvas': '#FFFFFF',
    'bg/sidebar': '#FAFAFA',
    'bg/titlebar': '#F5F5F5',
    'bg/subtle': '#F5F5F5',
    'bg/hover': '#EFEFEF',
    'bg/selected': '#EBF5FF',
    'border/default': '#E6E6E6',
    'border/strong': '#D9D9D9',
    'text/primary': '#1E1E1E',
    'text/secondary': '#6B6B6B',
    'text/tertiary': '#8A8A8A',
    'text/on-accent': '#FFFFFF',
    'accent/default': '#0D99FF',
    'accent/hover': ACCENT_FILL,
    'accent/subtle': '#D6EBFF',
    'status/success-fg': '#14AE5C',
    'status/success-bg': '#E8F7EE',
    'status/warning-fg': '#C98A00',
    'status/warning-bg': '#FFF4D6',
    'status/danger-fg': '#E5432A',
    'status/danger-bg': '#FDECE8',
    'status/neutral-fg': '#6B6B6B',
    'status/neutral-bg': '#EFEFEF',
    ...LEVEL,
  },
  dark: {
    'bg/canvas': '#1E1E1E',
    'bg/sidebar': '#252525',
    'bg/titlebar': '#2C2C2C',
    'bg/subtle': '#2C2C2C',
    'bg/hover': '#383838',
    'bg/selected': '#1B3550',
    'border/default': '#3A3A3A',
    'border/strong': '#4A4A4A',
    'text/primary': '#F5F5F5',
    'text/secondary': '#B3B3B3',
    'text/tertiary': '#8A8A8A',
    'text/on-accent': '#FFFFFF',
    'accent/default': '#0D99FF',
    'accent/hover': '#3DADFF',
    'accent/subtle': '#173A5C',
    'status/success-fg': '#3ECF8E',
    'status/success-bg': '#16352A',
    'status/warning-fg': '#F5B800',
    'status/warning-bg': '#3A2F12',
    'status/danger-fg': '#FF6B55',
    'status/danger-bg': '#42201B',
    'status/neutral-fg': '#B3B3B3',
    'status/neutral-bg': '#383838',
    ...LEVEL,
  },
} as const;

export type TokenMode = keyof typeof COLOR;
export type ColorToken = keyof typeof COLOR.light;

export function color(mode: TokenMode, token: ColorToken): string {
  return COLOR[mode][token];
}

/** px. Not applied to layout in this turn. */
export const SPACE = { 0: 0, 2: 2, 4: 4, 6: 6, 8: 8, 12: 12, 16: 16, 20: 20, 24: 24, 32: 32, 40: 40 } as const;
export const RADIUS = { sm: 4, md: 6, lg: 8, xl: 12, full: 999 } as const;
export const SIZE = {
  'titlebar-h': 40,
  'header-banner-h': 72,
  'sidebar-w': 240,
  'topbar-h': 48,
  'row-h': 32,
  'control-h': 28,
} as const;

/** Noto Sans KR. weight / size px / line px. Not applied to layout in this turn. */
export const TYPE = {
  'title/lg': { weight: 700, size: 18, line: 26 },
  'title/md': { weight: 700, size: 15, line: 22 },
  'body/md-strong': { weight: 500, size: 13, line: 20 },
  'body/md': { weight: 400, size: 13, line: 20 },
  'body/sm': { weight: 400, size: 12, line: 16 },
  'label/section': { weight: 500, size: 11, line: 16 },
  caption: { weight: 400, size: 11, line: 16 },
} as const;

export function tokenCssVars(mode: TokenMode): Record<string, string> {
  const out: Record<string, string> = { '--brand': BRAND };
  for (const [token, value] of Object.entries(COLOR[mode])) out[`--${token.replace(/\//g, '-')}`] = value;
  for (const [key, value] of Object.entries(SPACE)) out[`--space-${key}`] = `${value}px`;
  for (const [key, value] of Object.entries(RADIUS)) out[`--radius-${key}`] = `${value}px`;
  for (const [key, value] of Object.entries(SIZE)) out[`--size-${key}`] = `${value}px`;
  for (const [token, spec] of Object.entries(TYPE)) {
    out[`--${token.replace(/\//g, '-')}`] = `${spec.weight} ${spec.size}px/${spec.line}px 'Noto Sans KR'`;
  }
  return out;
}

/** Success, warning, and danger inks kept from the previous theme. Not the template status colors. */
const KEPT_INK = {
  light: { success: '#176642', warning: '#8b4800', danger: '#b42336' },
  dark: { success: '#88dfb1', warning: '#ffd18a', danger: '#ff9fab' },
} as const;

/** Legacy --bg / --panel / … values. Hex strings, read by canvas, 3D, and print callers. */
export function shellVars(mode: TokenMode): Record<string, string> {
  const c = (token: ColorToken) => color(mode, token);
  const accent = mode === 'light' ? c('accent/hover') : c('accent/default');
  const on = c('text/on-accent');
  const canvas = c('bg/canvas');
  const text = c('text/primary');
  const kept = KEPT_INK[mode];
  return {
    bg: mode === 'dark' ? c('bg/sidebar') : c('bg/subtle'),
    panel: canvas,
    canvas: c('bg/sidebar'),
    border: c('border/default'),
    text,
    muted: c('text/secondary'),
    accent,
    focus: accent,
    selected: c('bg/selected'),
    success: kept.success,
    warning: kept.warning,
    danger: kept.danger,
    grid: c('border/default'),
    rowh: '32px',
    pad: '12px',
    scheme: mode,
    'on-accent': on,
    'accent-fill': ACCENT_FILL,
    'theme-light-bg': mode === 'light' ? ACCENT_FILL : canvas,
    'theme-light-fg': mode === 'light' ? on : text,
    'theme-dark-bg': mode === 'dark' ? ACCENT_FILL : canvas,
    'theme-dark-fg': mode === 'dark' ? on : text,
    'header-bg': c('bg/titlebar'),
    'header-fg': text,
    'header-muted': c('text/secondary'),
    'header-border': c('border/default'),
  };
}
