// @vitest-environment jsdom
// jsdom only (not a browser): theme storage, dialog focus trap, and background shortcuts.
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import type { History } from '../src/model/history';
import { App } from '../src/ui/App';
import { appearanceOf, loadView, paletteTheme, THEMES } from '../src/ui/viewSettings';
import { pickTheme } from './helpers/theme';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
afterEach(async () => {
  if (root) await act(async () => { root!.unmount(); });
  root = null;
  document.body.innerHTML = '';
  document.head.querySelectorAll('style').forEach((s) => s.remove());
  localStorage.clear();
});

function used(el: Element, prop: 'width' | 'height'): string {
  const raw = getComputedStyle(el)[prop];
  const name = /^var\((--[\w-]+)\)$/.exec(raw)?.[1];
  if (!name) return raw;
  return (el.closest('.app') as HTMLElement).style.getPropertyValue(name);
}

async function mount() {
  const el = document.createElement('div'); document.body.appendChild(el);
  const seen: { h: History | null } = { h: null };
  root = createRoot(el);
  await act(async () => { root!.render(<App onHistory={(h) => { seen.h = h; }} />); });
  const app = () => el.querySelector('.app') as HTMLElement;
  const btn = (label: string) => [...el.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes(label)) as HTMLButtonElement;
  const click = async (b: Element) => { await act(async () => { (b as HTMLElement).dispatchEvent(new MouseEvent('click', { bubbles: true })); }); };
  return { el, app, btn, click, history: () => structuredClone(seen.h!) };
}

describe('theme shell (jsdom)', () => {
  it('stored C paints light and is not rewritten until the user picks a theme', async () => {
    localStorage.setItem('ecd.v1.userView', JSON.stringify({ theme: 'C', step: 'library', home: false }));
    const u = await mount();
    expect(u.app().dataset.theme).toBe('C');
    expect(u.app().dataset.appearance).toBe('light');
    expect(u.app().style.getPropertyValue('--accent')).toBe(THEMES[paletteTheme('C')].vars.accent);
    expect(u.app().style.getPropertyValue('--accent')).not.toBe(THEMES.C.vars.accent);
    expect(JSON.parse(localStorage.getItem('ecd.v1.userView')!).theme).toBe('C');
    const rev = u.history().present.revision;
    await pickTheme(u.el, 'dark');
    expect(u.app().dataset.theme).toBe('B');
    expect(u.app().dataset.appearance).toBe('dark');
    expect(u.history().present.revision).toBe(rev);
    expect(loadView(localStorage).theme).toBe('B');
    expect(appearanceOf('C')).toBe('light');
  });

  it('AC1 AC4: header tokens follow the painted palette on light, dark, and stored C', async () => {
    const css = document.createElement('style');
    css.textContent = readFileSync('src/ui/styles.css', 'utf8');
    document.head.appendChild(css);
    // jsdom does not resolve var() inside getComputedStyle. Header colors are the custom properties.
    const headerBg = (app: HTMLElement, painted: 'A' | 'B') => {
      const vars = THEMES[painted].vars;
      expect(app.style.getPropertyValue('--header-bg')).toBe(vars['header-bg']);
      expect(app.style.getPropertyValue('--header-fg')).toBe(vars['header-fg']);
      expect(app.style.getPropertyValue('--header-muted')).toBe(vars['header-muted']);
      expect(app.style.getPropertyValue('--header-border')).toBe(vars['header-border']);
      return app.style.getPropertyValue('--header-bg');
    };
    const light = await mount();
    const lightBg = headerBg(light.app(), 'A');
    expect(light.app().dataset.theme).toBe('A');
    const rev = light.history().present.revision;
    await pickTheme(light.el, 'dark');
    expect(light.app().dataset.theme).toBe('B');
    expect(light.app().dataset.appearance).toBe('dark');
    expect(headerBg(light.app(), 'B')).not.toBe(lightBg);
    expect(light.history().present.revision).toBe(rev);
    expect(loadView(localStorage).theme).toBe('B');

    localStorage.setItem('ecd.v1.userView', JSON.stringify({ theme: 'C', step: 'library', home: false }));
    await act(async () => { root!.unmount(); });
    root = null;
    document.body.innerHTML = '';
    document.head.appendChild(css);
    const stored = await mount();
    expect(stored.app().dataset.theme).toBe('C');
    expect(stored.app().dataset.appearance).toBe('light');
    expect(headerBg(stored.app(), paletteTheme('C'))).toBe(lightBg);
    expect(JSON.parse(localStorage.getItem('ecd.v1.userView')!).theme).toBe('C');
    expect(stored.app().style.getPropertyValue('--header-bg')).toBe(THEMES[paletteTheme('C')].vars['header-bg']);
    expect(stored.app().style.getPropertyValue('--header-bg')).not.toBe(THEMES.C.vars['header-bg']);
    const save = stored.el.querySelector('[data-jump="save"]') as HTMLElement;
    expect(save.classList.contains('primary')).toBe(true);
    const icon = stored.el.querySelector('.header button.icon') as HTMLElement;
    const iconStyle = getComputedStyle(icon);
    expect(iconStyle.backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect(iconStyle.borderTopColor).toBe('rgba(0, 0, 0, 0)');
    expect(used(icon, 'width')).toBe('28px');
    expect(used(icon, 'height')).toBe('28px');
    const glyph = icon.querySelector('svg') as SVGElement;
    const box = parseFloat(used(icon, 'width'));
    const glyphW = parseFloat(used(glyph, 'width'));
    const glyphH = parseFloat(used(glyph, 'height'));
    expect(glyphW).toBe(16);
    expect(glyphH).toBe(16);
    expect(glyphW).toBeLessThanOrEqual(box);
    expect(glyphH).toBeLessThanOrEqual(parseFloat(used(icon, 'height')));
    expect(glyph.getAttribute('stroke-width') ?? glyph.querySelector('path')?.getAttribute('stroke-width')).toBe('2');
  });

  it('Tab stays inside the top dialog and Ctrl+Z does not undo behind it', async () => {
    const u = await mount();
    await u.click(u.btn('시작하기'));
    const before = u.history();
    await u.click(u.el.querySelector('.exitem .x')!);
    const detail = u.el.querySelector('[role=dialog]') as HTMLElement;
    await u.click([...detail.querySelectorAll('button')].find((b) => (b.textContent ?? '').trim() === '이름 변경')!);
    const dlg = [...u.el.querySelectorAll<HTMLElement>('[role=dialog]')].find((d) => d.querySelector('input'))!;
    expect(dlg.getAttribute('aria-modal')).toBe('true');
    const focusable = [...dlg.querySelectorAll<HTMLElement>('button, input, select, textarea')].filter((b) => !b.hasAttribute('disabled'));
    focusable[focusable.length - 1].focus();
    await act(async () => { focusable[focusable.length - 1].dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true })); });
    expect(document.activeElement).toBe(focusable[0]);
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true })); });
    expect(u.history()).toEqual(before);
  });
});
