// @vitest-environment jsdom
// TURN-105: template tokens on .app, and the light / dark shell reads them.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from '../src/ui/App';
import { ACCENT_FILL, BRAND, COLOR, color, RADIUS, shellVars, SIZE, SPACE, tokenCssVars, TYPE, type TokenMode } from '../src/ui/tokens';
import { THEMES } from '../src/ui/viewSettings';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ONLY_IN_TOKENS = ['#0D99FF', '#007BE5', '#3DADFF', '#EBF5FF', '#1B3550', '#D6EBFF', '#173A5C', '#14AE5C', '#3ECF8E', '#7B61FF', '#0FA9A0', '#FF7A1A', '#E84A8A', '#E5432A', '#FF6B55'];

function filesUnder(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = `${dir}/${name}`;
    if (statSync(path).isDirectory()) out.push(...filesUnder(path));
    else if (/\.(tsx?|css|svg|html)$/.test(name)) out.push(path);
  }
  return out;
}

let root: Root | null = null;
afterEach(async () => {
  if (root) await act(async () => { root!.unmount(); });
  root = null;
  document.body.innerHTML = '';
  localStorage.clear();
});

async function mount() {
  const el = document.createElement('div');
  document.body.appendChild(el);
  root = createRoot(el);
  await act(async () => { root!.render(<App />); });
  return el;
}

describe('TURN-105 template tokens', () => {
  it('AC1 color, space, radius, size, and type tokens are the template values', () => {
    expect(COLOR.light['bg/canvas']).toBe('#FFFFFF');
    expect(COLOR.dark['bg/canvas']).toBe('#1E1E1E');
    expect(COLOR.light['bg/sidebar']).toBe('#FAFAFA');
    expect(COLOR.dark['bg/sidebar']).toBe('#252525');
    expect(COLOR.light['bg/titlebar']).toBe('#F5F5F5');
    expect(COLOR.dark['bg/titlebar']).toBe('#2C2C2C');
    expect(COLOR.light['bg/subtle']).toBe('#F5F5F5');
    expect(COLOR.dark['bg/subtle']).toBe('#2C2C2C');
    expect(COLOR.light['bg/hover']).toBe('#EFEFEF');
    expect(COLOR.dark['bg/hover']).toBe('#383838');
    expect(COLOR.light['bg/selected']).toBe('#EBF5FF');
    expect(COLOR.dark['bg/selected']).toBe('#1B3550');
    expect(COLOR.light['border/default']).toBe('#E6E6E6');
    expect(COLOR.dark['border/default']).toBe('#3A3A3A');
    expect(COLOR.light['border/strong']).toBe('#D9D9D9');
    expect(COLOR.dark['border/strong']).toBe('#4A4A4A');
    expect(COLOR.light['text/primary']).toBe('#1E1E1E');
    expect(COLOR.dark['text/primary']).toBe('#F5F5F5');
    expect(COLOR.light['text/secondary']).toBe('#6B6B6B');
    expect(COLOR.dark['text/secondary']).toBe('#B3B3B3');
    expect(COLOR.light['text/tertiary']).toBe('#8A8A8A');
    expect(COLOR.dark['text/tertiary']).toBe('#8A8A8A');
    expect(COLOR.light['text/on-accent']).toBe('#FFFFFF');
    expect(COLOR.dark['text/on-accent']).toBe('#FFFFFF');
    expect(COLOR.light['accent/default']).toBe('#0D99FF');
    expect(COLOR.dark['accent/default']).toBe('#0D99FF');
    expect(COLOR.light['accent/hover']).toBe('#007BE5');
    expect(COLOR.dark['accent/hover']).toBe('#3DADFF');
    expect(COLOR.light['accent/subtle']).toBe('#D6EBFF');
    expect(COLOR.dark['accent/subtle']).toBe('#173A5C');
    expect(COLOR.light['status/success-fg']).toBe('#14AE5C');
    expect(COLOR.light['status/success-bg']).toBe('#E8F7EE');
    expect(COLOR.dark['status/success-fg']).toBe('#3ECF8E');
    expect(COLOR.dark['status/success-bg']).toBe('#16352A');
    expect(COLOR.light['status/warning-fg']).toBe('#C98A00');
    expect(COLOR.light['status/warning-bg']).toBe('#FFF4D6');
    expect(COLOR.dark['status/warning-fg']).toBe('#F5B800');
    expect(COLOR.dark['status/warning-bg']).toBe('#3A2F12');
    expect(COLOR.light['status/danger-fg']).toBe('#E5432A');
    expect(COLOR.light['status/danger-bg']).toBe('#FDECE8');
    expect(COLOR.dark['status/danger-fg']).toBe('#FF6B55');
    expect(COLOR.dark['status/danger-bg']).toBe('#42201B');
    expect(COLOR.light['status/neutral-fg']).toBe('#6B6B6B');
    expect(COLOR.light['status/neutral-bg']).toBe('#EFEFEF');
    expect(COLOR.dark['status/neutral-fg']).toBe('#B3B3B3');
    expect(COLOR.dark['status/neutral-bg']).toBe('#383838');
    expect(COLOR.light['level/workspace']).toBe('#7B61FF');
    expect(COLOR.dark['level/project-1']).toBe('#0D99FF');
    expect(COLOR.light['level/project-2']).toBe('#0FA9A0');
    expect(COLOR.light['level/project-3']).toBe('#FF7A1A');
    expect(COLOR.light['level/project-4']).toBe('#E84A8A');
    expect(BRAND).toBe('#A20034');
    expect(ACCENT_FILL).toBe('#007BE5');
    expect(Object.values(SPACE)).toEqual([0, 2, 4, 6, 8, 12, 16, 20, 24, 32, 40]);
    expect(RADIUS).toEqual({ sm: 4, md: 6, lg: 8, xl: 12, full: 999 });
    expect(SIZE['titlebar-h']).toBe(40);
    expect(SIZE['header-banner-h']).toBe(72);
    expect(SIZE['sidebar-w']).toBe(240);
    expect(SIZE['topbar-h']).toBe(48);
    expect(SIZE['row-h']).toBe(32);
    expect(SIZE['control-h']).toBe(28);
    expect(TYPE['title/lg']).toEqual({ weight: 700, size: 18, line: 26 });
    expect(TYPE['title/md']).toEqual({ weight: 700, size: 15, line: 22 });
    expect(TYPE['body/md-strong']).toEqual({ weight: 500, size: 13, line: 20 });
    expect(TYPE['body/md']).toEqual({ weight: 400, size: 13, line: 20 });
    expect(TYPE['body/sm']).toEqual({ weight: 400, size: 12, line: 16 });
    expect(TYPE['label/section']).toEqual({ weight: 500, size: 11, line: 16 });
    expect(TYPE.caption).toEqual({ weight: 400, size: 11, line: 16 });
  });

  it('AC1 the same values are CSS variables on .app in light and dark', async () => {
    const el = await mount();
    const app = () => el.querySelector('.app') as HTMLElement;
    const expectMode = (mode: TokenMode) => {
      const vars = tokenCssVars(mode);
      for (const [name, value] of Object.entries(vars)) {
        expect(app().style.getPropertyValue(name), name).toBe(value);
      }
    };
    expect(app().dataset.appearance).toBe('light');
    expectMode('light');
    await act(async () => { el.querySelector<HTMLButtonElement>('[data-theme-choice="dark"]')!.click(); });
    expect(app().dataset.appearance).toBe('dark');
    expectMode('dark');
  });

  it('AC2 light and dark shell values come from tokens and are not copied into viewSettings', () => {
    for (const mode of ['light', 'dark'] as const) {
      const theme = mode === 'light' ? THEMES.A.vars : THEMES.B.vars;
      const shell = shellVars(mode);
      for (const [key, value] of Object.entries(shell)) expect(theme[key], `${mode} ${key}`).toBe(value);
      expect(theme.bg).toBe(mode === 'dark' ? color('dark', 'bg/sidebar') : color('light', 'bg/subtle'));
      expect(theme.panel).toBe(color(mode, 'bg/canvas'));
      expect(theme.canvas).toBe(color(mode, 'bg/sidebar'));
      expect(theme.border).toBe(color(mode, 'border/default'));
      expect(theme.grid).toBe(color(mode, 'border/default'));
      expect(theme.text).toBe(color(mode, 'text/primary'));
      expect(theme.muted).toBe(color(mode, 'text/secondary'));
      expect(theme.selected).toBe(color(mode, 'bg/selected'));
      expect(theme.accent).toBe(mode === 'light' ? color('light', 'accent/hover') : color('dark', 'accent/default'));
      expect(theme.focus).toBe(theme.accent);
      expect(theme['on-accent']).toBe(color(mode, 'text/on-accent'));
      expect(theme['accent-fill']).toBe(ACCENT_FILL);
      expect(theme['header-bg']).toBe(color(mode, 'bg/titlebar'));
      expect(theme['header-fg']).toBe(color(mode, 'text/primary'));
      expect(theme['header-muted']).toBe(color(mode, 'text/secondary'));
      expect(theme['header-border']).toBe(color(mode, 'border/default'));
    }
    expect(THEMES.A.vars['theme-light-bg']).toBe(ACCENT_FILL);
    expect(THEMES.A.vars['theme-light-fg']).toBe(color('light', 'text/on-accent'));
    expect(THEMES.A.vars['theme-dark-bg']).toBe(color('light', 'bg/canvas'));
    expect(THEMES.A.vars['theme-dark-fg']).toBe(color('light', 'text/primary'));
    expect(THEMES.B.vars['theme-dark-bg']).toBe(ACCENT_FILL);
    expect(THEMES.B.vars['theme-dark-fg']).toBe(color('dark', 'text/on-accent'));
    expect(THEMES.B.vars['theme-light-bg']).toBe(color('dark', 'bg/canvas'));
    expect(THEMES.B.vars['theme-light-fg']).toBe(color('dark', 'text/primary'));
    expect(THEMES.A.vars.success).toBe('#176642');
    expect(THEMES.B.vars.success).toBe('#88dfb1');
    const settings = readFileSync('src/ui/viewSettings.ts', 'utf8');
    for (const hex of ONLY_IN_TOKENS) expect(settings.toUpperCase().includes(hex.toUpperCase()), hex).toBe(false);
    for (const file of filesUnder('src')) {
      if (file.endsWith('src/ui/tokens.ts')) continue;
      const text = readFileSync(file, 'utf8').toUpperCase();
      for (const hex of ONLY_IN_TOKENS) expect(text.includes(hex.toUpperCase()), `${file} ${hex}`).toBe(false);
    }
  });

  it('AC5 css hex lines do not grow past 57', () => {
    let n = 0;
    for (const name of readdirSync('src/ui')) {
      if (!name.endsWith('.css')) continue;
      for (const line of readFileSync(`src/ui/${name}`, 'utf8').split('\n')) {
        if (/#[0-9A-Fa-f]{3,8}\b/.test(line)) n += 1;
      }
    }
    expect(n).toBeLessThanOrEqual(57);
  });
});
