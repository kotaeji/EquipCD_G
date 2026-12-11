// @vitest-environment jsdom
// TURN-106 title bar (40px) and top bar (48px).
import { readdirSync, readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { APP_VERSION, PRODUCT_NAME } from '../src/model/types';
import { App } from '../src/ui/App';
import { PALETTE_LABEL } from '../src/ui/CommandPalette';
import { SIZE } from '../src/ui/tokens';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
const widthDesc = Object.getOwnPropertyDescriptor(window, 'innerWidth');
afterEach(async () => {
  if (root) await act(async () => { root!.unmount(); });
  root = null;
  document.body.innerHTML = '';
  document.head.querySelectorAll('style').forEach((s) => s.remove());
  localStorage.clear();
  if (widthDesc) Object.defineProperty(window, 'innerWidth', widthDesc);
});

function setWidth(width: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
}

async function mount(width = 1280) {
  setWidth(width);
  const css = document.createElement('style');
  css.textContent = `${readFileSync('src/ui/styles.css', 'utf8')}\n${readFileSync('src/ui/header-bar.css', 'utf8')}\n${readFileSync('src/ui/history-list.css', 'utf8')}`;
  document.head.appendChild(css);
  const el = document.createElement('div');
  document.body.appendChild(el);
  root = createRoot(el);
  await act(async () => { root!.render(<App />); });
  const btn = (label: string, scope: ParentNode = el) => [...scope.querySelectorAll('button')].find((b) => (b.textContent ?? '').replace(/\s+/g, ' ').trim() === label || b.getAttribute('aria-label') === label) as HTMLButtonElement;
  return { el, btn };
}

const labels = (scope: ParentNode) => [...scope.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') || (b.textContent ?? '').replace(/\s+/g, ' ').trim());

/** jsdom leaves var(--token) unresolved. A browser returns the used pixel length. */
function used(el: Element, prop: 'width' | 'height'): string {
  const raw = getComputedStyle(el)[prop];
  const name = /^var\((--[\w-]+)\)$/.exec(raw)?.[1];
  if (!name) return raw;
  return (el.closest('.app') as HTMLElement).style.getPropertyValue(name);
}

describe('TURN-106 title bar and top bar', () => {
  it('AC1 AC3 the title bar is 40px and keeps only the app-wide actions', async () => {
    const u = await mount(1440);
    const header = u.el.querySelector('.header') as HTMLElement;
    const app = u.el.querySelector('.app') as HTMLElement;
    expect(app.style.getPropertyValue('--size-titlebar-h')).toBe(`${SIZE['titlebar-h']}px`);
    expect(used(header, 'height')).toBe('40px');
    expect(header.querySelector('.brand .title')!.textContent).toBe(PRODUCT_NAME);
    expect(header.querySelector('.subtitle')!.textContent).toBe(`논리 시뮬레이션 · v${APP_VERSION}`);
    const tile = header.querySelector('.logo-tile') as HTMLElement;
    expect(used(tile, 'width')).toBe('24px');
    expect(used(tile, 'height')).toBe('24px');
    const radius = getComputedStyle(tile).borderRadius;
    expect(radius === '6px' || radius === 'var(--radius-md)').toBe(true);
    expect(labels(header)).toEqual([PALETTE_LABEL, '보기 설정', '도움말']);
    for (const name of ['보기 설정', '도움말']) {
      const button = u.btn(name, header);
      expect(button.getAttribute('aria-label')).toBe(name);
      expect(button.getAttribute('title')).toBe(name);
      expect(button.textContent?.trim()).toBe('');
      expect(used(button, 'width')).toBe('28px');
      expect(used(button, 'height')).toBe('28px');
      expect(used(button.querySelector('svg')!, 'width')).toBe('16px');
    }
    const search = u.btn(PALETTE_LABEL, header);
    expect(search.getAttribute('title')).toBe(PALETTE_LABEL);
    expect(search.textContent).toContain(PALETTE_LABEL);
    expect(search.querySelector('.cmd-key')!.textContent?.trim().length).toBeGreaterThan(0);
  });

  it('AC2 AC3 the top bar is 48px and keeps project actions, with save filled on the right', async () => {
    const u = await mount(1440);
    const bar = u.el.querySelector('.workbar') as HTMLElement;
    const app = u.el.querySelector('.app') as HTMLElement;
    expect(app.style.getPropertyValue('--size-topbar-h')).toBe(`${SIZE['topbar-h']}px`);
    expect(used(bar, 'height')).toBe('48px');
    expect(bar.querySelector('.work-sep')!.textContent).toBe('/');
    expect(bar.querySelector('.work-ws')!.textContent).toContain('Workspace');
    expect(bar.querySelector('[data-project-name]')!.textContent).toContain('Project');
    expect(bar.querySelector('.work-rev')).not.toBeNull();
    expect(bar.querySelector('.save-chip')).not.toBeNull();
    const actions = labels(bar.querySelector('.work-actions')!);
    expect(actions).toEqual(['실행 취소', '다시 실행', '실행 취소 이력', '내보내기', '더 보기', '저장, 저장 안 됨']);
    const save = bar.querySelector('[data-jump="save"]') as HTMLButtonElement;
    expect(save.classList.contains('primary')).toBe(true);
    expect([...bar.querySelectorAll('button.primary')]).toEqual([save]);
    expect(used(save, 'height')).toBe('28px');
    const undo = u.btn('실행 취소', bar);
    expect(undo.getAttribute('title')).toBeTruthy();
    expect(used(undo, 'width')).toBe('28px');
    expect(used(undo.querySelector('svg')!, 'width')).toBe('16px');
    const dot = save.querySelector('.save-dot') as HTMLElement;
    expect(dot.previousSibling?.textContent).toBe('저장');
    expect(getComputedStyle(dot).position).not.toBe('absolute');
    expect(bar.querySelector('input[type="file"]')).not.toBeNull();
    expect(u.el.querySelector('.header input[type="file"]')).toBeNull();
  });

  it('AC4 the shell rows read title, top, and banner heights from size tokens', () => {
    const css = readFileSync('src/ui/styles.css', 'utf8');
    const shell = css.slice(css.indexOf('/* Aurora shell'));
    expect(shell).toMatch(/grid-template-rows:\s*var\(--size-titlebar-h\)\s+var\(--size-topbar-h\)\s+var\(--size-header-banner-h\)\s+minmax\(0,\s*1fr\)\s+48px/);
    expect(shell).toMatch(/\.app > \.header \{[^}]*height:\s*var\(--size-titlebar-h\)/);
    expect(shell).toMatch(/\.app > \.workbar \{[^}]*height:\s*var\(--size-topbar-h\)/);
    expect(shell).toMatch(/\.app > \.workbar \{[^}]*background:\s*var\(--bg-canvas\)/);
    expect(shell).toMatch(/\.app > \.workbar \{[^}]*border-bottom:\s*1px solid var\(--border-default\)/);
    expect(shell).toMatch(/\.app > \.workbar \{[^}]*overflow:\s*visible/);
    expect(shell).not.toMatch(/\.app > \.workbar \{[^}]*overflow:\s*hidden/);
    expect(shell).toMatch(/\.app > \.stepper \{[^}]*height:\s*var\(--size-header-banner-h\)/);
  });

  it('AC5 1024 folds export then history into 더 보기, and 1440 keeps both', async () => {
    const narrow = await mount(1024);
    const header = narrow.el.querySelector('.header') as HTMLElement;
    expect(header.dataset.headerTier).toBe('compact');
    expect(getComputedStyle(narrow.btn(PALETTE_LABEL, header).querySelector('.cmd-label')!).display).toBe('none');
    const hidden = [...narrow.el.querySelectorAll<HTMLButtonElement>('.workbar [data-overflow]')].filter((b) => b.classList.contains('header-overflow')).map((b) => b.dataset.overflow);
    expect(hidden).toEqual(['undo-history', 'export-json']);
    expect(narrow.btn('저장', narrow.el.querySelector('.workbar')!).classList.contains('header-overflow')).toBe(false);
    expect(narrow.btn('실행 취소').classList.contains('header-overflow')).toBe(false);
    expect(narrow.btn('다시 실행').classList.contains('header-overflow')).toBe(false);
    expect(narrow.btn('보기 설정', header).classList.contains('header-overflow')).toBe(false);
    await act(async () => { narrow.btn('더 보기').click(); });
    const items = [...document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
    expect(items.map((b) => (b.textContent ?? '').replace(/\s+/g, ' ').trim())).toEqual(['실행 취소 이력', 'JSON 내보내기', '인쇄용 보기']);
    await act(async () => { root!.unmount(); });
    root = null;
    document.body.innerHTML = '';
    const wide = await mount(1440);
    expect(wide.el.querySelector('.header')!.getAttribute('data-header-tier')).toBe('wide');
    expect(getComputedStyle(wide.btn(PALETTE_LABEL).querySelector('.cmd-label')!).display).not.toBe('none');
    const wideHidden = [...wide.el.querySelectorAll<HTMLButtonElement>('.workbar [data-overflow]')].filter((b) => b.classList.contains('header-overflow'));
    expect(wideHidden).toEqual([]);
    expect(wide.btn('더 보기').classList.contains('header-overflow')).toBe(true);
  });

  it('AC7 new bar metrics use size, space, and radius tokens and add no hex', () => {
    const css = ['styles.css', 'header-bar.css', 'history-list.css', 'print-view.css'].map((name) => readFileSync(`src/ui/${name}`, 'utf8')).join('\n');
    expect(css).toMatch(/height:\s*var\(--size-control-h\)/);
    expect(css).toMatch(/padding:\s*0 var\(--space-12\)/);
    expect(css).toMatch(/border-radius:\s*var\(--radius-md\)/);
    expect(css).toMatch(/font:\s*var\(--title-md\)/);
    expect(css).toMatch(/font:\s*var\(--body-sm\)/);
    expect(css).toMatch(/font:\s*var\(--body-md-strong\)/);
    expect(css).toContain('color: var(--text-secondary)');
    expect(css).toContain('color: var(--text-tertiary)');
    expect(css).toContain('color: var(--text-primary)');
    let n = 0;
    for (const name of readdirSync('src/ui')) {
      if (!name.endsWith('.css')) continue;
      for (const line of readFileSync(`src/ui/${name}`, 'utf8').split('\n')) {
        if (/#[0-9A-Fa-f]{3,8}\b/.test(line)) n += 1;
      }
    }
    expect(n).toBeLessThanOrEqual(37);
  });
});
