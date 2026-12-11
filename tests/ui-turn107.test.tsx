// @vitest-environment jsdom
// TURN-107 sidebar and the step list that used to be a full-width bar.
import { readdirSync, readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from '../src/ui/App';
import { PALETTE_LABEL } from '../src/ui/CommandPalette';
import { commandById, shortcutText, usesMacShortcut } from '../src/ui/commandModel';
import { PANEL_LIMITS } from '../src/ui/viewSettings';
import { STEPS } from '../src/ui/wizard';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
const widthDesc = Object.getOwnPropertyDescriptor(window, 'innerWidth');
const clientDesc = Object.getOwnPropertyDescriptor(document.documentElement, 'clientWidth');
afterEach(async () => {
  if (root) await act(async () => { root!.unmount(); });
  root = null;
  document.body.innerHTML = '';
  document.head.querySelectorAll('style').forEach((s) => s.remove());
  localStorage.clear();
  if (widthDesc) Object.defineProperty(window, 'innerWidth', widthDesc);
  if (clientDesc) Object.defineProperty(document.documentElement, 'clientWidth', clientDesc);
});

function setViewport(width: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
}

async function mount(width = 1280) {
  setViewport(width);
  const css = document.createElement('style');
  css.textContent = [
    'styles.css', 'header-bar.css', 'layout-tier.css', 'help-panel.css',
  ].map((name) => readFileSync(`src/ui/${name}`, 'utf8')).join('\n');
  document.head.appendChild(css);
  const el = document.createElement('div');
  document.body.appendChild(el);
  root = createRoot(el);
  await act(async () => { root!.render(<App />); });
  const btn = (label: string, scope: ParentNode = el) => [...scope.querySelectorAll('button')].find((b) => (b.textContent ?? '').replace(/\s+/g, ' ').trim() === label || b.getAttribute('aria-label') === label) as HTMLButtonElement;
  const click = async (node: Element | null) => {
    if (!node) throw new Error('missing control');
    await act(async () => { node.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  };
  return { el, btn, click };
}

function used(el: Element, prop: 'width' | 'height'): string {
  const raw = getComputedStyle(el)[prop];
  const name = /^var\((--[\w-]+)\)$/.exec(raw)?.[1];
  if (!name) return raw;
  return (el.closest('.app') as HTMLElement).style.getPropertyValue(name);
}

const sidebarOrder = (el: ParentNode) => [...el.querySelectorAll<HTMLElement>('.explorer [data-sb]')].map((n) => n.dataset.sb);

describe('TURN-107 sidebar and step list', () => {
  it('AC1 AC2 the shell is title, body, status, and a new sidebar is 240px', async () => {
    const css = readFileSync('src/ui/styles.css', 'utf8');
    const shell = css.slice(css.indexOf('/* Aurora shell'));
    expect(shell).toMatch(/grid-template-rows:\s*var\(--size-titlebar-h\)\s+minmax\(0,\s*1fr\)\s+var\(--size-row-h\)/);
    expect(shell).toMatch(/\.app\[data-banner="on"\]\s*\{[^}]*grid-template-rows:\s*var\(--size-header-banner-h\)\s+minmax\(0,\s*1fr\)\s+var\(--size-row-h\)/);
    expect(shell).toMatch(/\.app\[data-banner="on"\] > \.header\s*\{[^}]*height:\s*var\(--size-header-banner-h\)/);
    expect(shell).toMatch(/\.app > \.explorer \{[^}]*grid-row:\s*2/);
    expect(shell).toMatch(/\.app > \.workbar \{[^}]*grid-column:\s*2/);
    expect(PANEL_LIMITS.explorer.def).toBe(240);
    const u = await mount(1280);
    const app = u.el.querySelector('.app') as HTMLElement;
    expect(app.querySelector(':scope > .stepper')).toBeNull();
    expect(app.style.getPropertyValue('--exw')).toBe('240px');
    expect(app.style.getPropertyValue('--size-sidebar-w')).toBe('240px');
    expect(shell).toMatch(/\.app > \.explorer \{[^}]*background:\s*var\(--bg-sidebar\)/);
    expect(u.el.querySelector('.workbar')!.parentElement).toBe(app);
  });

  it('AC3 AC5 AC6 the open sidebar is workspace, search, home, projects, steps, tree, then the bottom menu', async () => {
    const u = await mount(1280);
    expect(sidebarOrder(u.el)).toEqual(['workspace', 'search', 'home', 'projects', 'explore', 'bundle', 'steps', 'tree', 'bottom', 'status', 'workspaces']);
    const side = u.el.querySelector('.explorer') as HTMLElement;
    expect(used(side.querySelector('.sb-ws-main')!, 'height')).toBe('32px');
    expect(used(side.querySelector('.sb-search')!, 'height')).toBe('28px');
    expect(side.querySelector('.sb-mark')!.textContent).toBe('기');
    expect(side.querySelector('.sb-search')!.textContent).toContain('검색');
    expect(side.querySelector('.cmd-key')!.textContent).toBe(shortcutText(commandById('palette')!, usesMacShortcut()));
    expect(u.el.querySelector('.header')!.querySelector(`[aria-label="${PALETTE_LABEL}"]`)).toBeNull();
    const home = u.btn('홈', side);
    expect(home.classList.contains('on')).toBe(true);
    expect(home.getAttribute('aria-current')).toBe('page');
    await u.click(u.btn('시작하기'));
    expect(u.btn('홈', side).classList.contains('on')).toBe(false);
    await u.click(u.btn('홈', side));
    expect(u.el.querySelector('.home-main')).not.toBeNull();
    expect(u.btn('홈', side).classList.contains('on')).toBe(true);

    const steps = [...side.querySelectorAll<HTMLElement>('.stepper [data-stepid]')];
    expect(steps.map((s) => s.dataset.stepid)).toEqual(STEPS.map((s) => s.id));
    const current = side.querySelector('.proj-list [data-current="true"]')!;
    expect(current.compareDocumentPosition(side.querySelector('.stepper')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(side.querySelector('.stepper')!.compareDocumentPosition(side.querySelector('[data-sb="tree"]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const dot = side.querySelector('.proj-dot') as HTMLElement;
    expect(dot.dataset.level).toBe('1');

    await u.click(u.btn(PALETTE_LABEL, side));
    expect(u.el.querySelector(`[role="dialog"][aria-label="${PALETTE_LABEL}"]`)).not.toBeNull();
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(u.el.querySelector(`[role="dialog"][aria-label="${PALETTE_LABEL}"]`)).toBeNull();

    const row = u.el.querySelector('#explorer-workspace') as HTMLButtonElement;
    expect(row.getAttribute('aria-haspopup')).toBe('menu');
    await u.click(row);
    const wsMenu = side.querySelector('[role="menu"][aria-label="Workspace"]')!;
    expect(wsMenu.querySelector('[role="menuitemradio"][aria-checked="true"]')!.textContent).toContain('기본 Workspace');
    await u.click(wsMenu.querySelector('[data-ws-manage]')!);
    expect(side.querySelector('[role="menu"][aria-label="Workspace"]')).toBeNull();
    expect(u.el.querySelector('[data-shell-page="workspaces"]')).not.toBeNull();
    expect(side.querySelector('[data-sb="workspaces"]')!.getAttribute('aria-current')).toBe('page');
    await u.click(u.btn('닫기', u.el.querySelector('[data-shell-page="workspaces"]')!));
    await u.click(u.btn('새 프로젝트', side));
    expect(side.querySelector('[role="menu"]')!.textContent).toContain('JSON 가져오기');
  });

  it('AC4 AC8 a step moves, the badge opens beside the sidebar, and the theme button cycles', async () => {
    const u = await mount(1280);
    await u.click(u.btn('시작하기'));
    const go = u.el.querySelector('.stepper [data-stepid="canvas"] .st-go') as HTMLButtonElement;
    expect(go.getAttribute('aria-current')).toBeNull();
    await u.click(go);
    expect(u.el.querySelector('.app')!.getAttribute('data-step')).toBe('canvas');
    expect(go.getAttribute('aria-current')).toBe('step');
    const badge = u.el.querySelector('[data-step-badge="attributes"]') as HTMLButtonElement;
    expect(badge.getAttribute('aria-label')).toContain('남은 항목');
    await u.click(badge);
    const pop = u.el.querySelector('.itemspop') as HTMLElement;
    expect(pop.getAttribute('data-items-step')).toBe('attributes');
    expect(pop.style.left).not.toBe('');
    const jump = pop.querySelector('.item-jump') as HTMLButtonElement | null;
    if (jump) {
      await u.click(jump);
      expect(u.el.querySelector('.itemspop')).toBeNull();
    }
    const theme = () => u.el.querySelector('.header [data-theme-cycle]') as HTMLButtonElement;
    expect(theme().getAttribute('data-theme-cycle')).toBe('light');
    await u.click(theme());
    expect(theme().getAttribute('data-theme-cycle')).toBe('dark');
    expect(u.el.querySelector('.app')!.getAttribute('data-appearance')).toBe('dark');
    await u.click(theme());
    expect(theme().getAttribute('data-theme-cycle')).toBe('system');
    await u.click(theme());
    expect(theme().getAttribute('data-theme-cycle')).toBe('light');
    expect(u.el.querySelector('.app')!.getAttribute('data-appearance')).toBe('light');
  });

  it('AC7 AC9 the collapsed rail keeps search, home, and steps, in tab order', async () => {
    const u = await mount(1280);
    await u.click(u.btn('탐색기 접기'));
    const side = u.el.querySelector('.explorer') as HTMLElement;
    expect(u.el.querySelector('.app')!.className).toContain('ex-collapsed');
    expect((u.el.querySelector('.app') as HTMLElement).style.getPropertyValue('--exw')).toBe('40px');
    expect(side.querySelector('.proj-sec')).toBeNull();
    expect(side.querySelector('.sb-foot')).toBeNull();
    expect(side.querySelector('[data-sb="search"]')!.getAttribute('title')).toBe(PALETTE_LABEL);
    expect(side.querySelector('[data-sb="home"]')!.getAttribute('title')).toBe('홈');
    const labels = [...side.querySelectorAll('button')].map((b) => b.getAttribute('aria-label'));
    expect(labels[0]).toBe('탐색기 펼치기');
    expect(labels[1]).toBe(PALETTE_LABEL);
    expect(labels[2]).toBe('홈');
    for (const step of STEPS) expect(labels).toContain(`${step.no} ${step.label}`);
    for (const button of side.querySelectorAll('button')) {
      expect(button.getAttribute('aria-label'), button.className).toBeTruthy();
      expect(button.getAttribute('title')).toBeTruthy();
    }
    const focus = [...side.querySelectorAll('button')];
    const top = focus.findIndex((b) => b.getAttribute('aria-label') === '탐색기 펼치기');
    const search = focus.findIndex((b) => b.getAttribute('aria-label') === PALETTE_LABEL);
    const home = focus.findIndex((b) => b.getAttribute('aria-label') === '홈');
    const step = focus.findIndex((b) => b.classList.contains('st-go'));
    expect(top).toBeLessThan(search);
    expect(search).toBeLessThan(home);
    expect(home).toBeLessThan(step);
    await u.click(side.querySelector('.stepper [data-stepid="sequence"] .st-go'));
    expect(u.el.querySelector('.app')!.getAttribute('data-step')).toBe('sequence');
    await u.click(side.querySelector('[data-step-badge="library"]'));
    expect(u.el.querySelector('.itemspop')!.getAttribute('data-items-step')).toBe('library');
    expect(u.el.querySelector('[data-tour="stepbar"]')).toBe(side.querySelector('.stepper'));
    expect(u.el.querySelector('[data-tour="explorer"]')).toBe(side);
  });

  it('AC7 a 1024 window starts as the rail and still reaches search, home, and a step', async () => {
    const u = await mount(1024);
    const app = u.el.querySelector('.app') as HTMLElement;
    expect(app.dataset.widthTier).toBe('narrow');
    expect(app.className).toContain('ex-collapsed');
    expect(app.style.getPropertyValue('--exw')).toBe('40px');
    await u.click(u.btn(PALETTE_LABEL));
    expect(u.el.querySelector(`[role="dialog"][aria-label="${PALETTE_LABEL}"]`)).not.toBeNull();
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    await u.click(u.btn('홈'));
    expect(u.el.querySelector('.home-main')).not.toBeNull();
    await u.click(u.el.querySelector('.stepper [data-stepid="check"] .st-go'));
    expect(app.dataset.step).toBe('check');
  });

  it('AC10 sidebar rules use size tokens and add no hex line', () => {
    const css = readFileSync('src/ui/styles.css', 'utf8');
    const block = css.slice(css.indexOf('/* TURN-107'));
    expect(block).toMatch(/height:\s*var\(--size-row-h\)/);
    expect(block).toMatch(/height:\s*var\(--size-control-h\)/);
    expect(block).toMatch(/padding:\s*0 var\(--space-8\)/);
    expect(block).toMatch(/background:\s*var\(--bg-sidebar\)|background:\s*var\(--bg-subtle\)|background:\s*var\(--bg-selected\)/);
    expect(block).toMatch(/font:\s*var\(--body-md\)/);
    expect(block).toMatch(/font:\s*var\(--label-section\)/);
    expect(block).not.toMatch(/#[0-9A-Fa-f]{3,8}\b/);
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
