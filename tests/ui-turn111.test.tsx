// @vitest-environment jsdom
// TURN-111 finishing: rail hit target, home save mark, type, space, status line.
import { readdirSync, readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from '../src/ui/App';
import { SIZE, TYPE } from '../src/ui/tokens';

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

const cssFiles = () => readdirSync('src/ui').filter((name) => name.endsWith('.css')).map((name) => `src/ui/${name}`);

function ruleBody(css: string, start: string): string {
  const at = css.indexOf(start);
  expect(at).toBeGreaterThanOrEqual(0);
  return css.slice(at, css.indexOf('}', at));
}

async function mount(width = 1280) {
  setWidth(width);
  const css = document.createElement('style');
  css.textContent = ['styles.css', 'header-bar.css', 'workspace-home.css', 'layout-tier.css', 'run3d.css', 'notice-stack.css']
    .map((name) => readFileSync(`src/ui/${name}`, 'utf8')).join('\n');
  document.head.appendChild(css);
  const el = document.createElement('div');
  document.body.appendChild(el);
  root = createRoot(el);
  await act(async () => { root!.render(<App />); });
  const btn = (label: string, scope: ParentNode = el) => [...scope.querySelectorAll('button')].find((b) => (b.textContent ?? '').replace(/\s+/g, ' ').trim() === label || b.getAttribute('aria-label') === label) as HTMLButtonElement;
  const click = async (node: Element | null | undefined) => {
    if (!node) throw new Error('missing control');
    await act(async () => { node.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  };
  return { el, btn, click };
}

describe('TURN-111 finishing', () => {
  it('AC1 the collapsed step dot keeps an 8px mark and a 24px press box that does not cover the number', async () => {
    const css = readFileSync('src/ui/styles.css', 'utf8');
    const row = ruleBody(css, '.explorer.collapsed .stepper .st {');
    expect(row).toMatch(/flex-direction:\s*column/);
    expect(row).toMatch(/gap:\s*2px/);
    const hit = ruleBody(css, '.explorer.collapsed .stepper .st .badge {');
    expect(hit).toMatch(/width:\s*24px/);
    expect(hit).toMatch(/height:\s*24px/);
    expect(hit).toMatch(/min-width:\s*24px/);
    expect(hit).toMatch(/min-height:\s*24px/);
    expect(hit).not.toMatch(/position:\s*absolute/);
    const dot = ruleBody(css, '.explorer.collapsed .stepper .st .badge::after {');
    expect(dot).toMatch(/width:\s*8px/);
    expect(dot).toMatch(/height:\s*8px/);
    const number = ruleBody(css, '.explorer.collapsed .stepper .st-go {');
    expect(number).toMatch(/width:\s*24px/);
    expect(number).toMatch(/height:\s*24px/);
    const u = await mount();
    await u.click(u.btn('탐색기 접기'));
    const badge = u.el.querySelector('.explorer.collapsed [data-step-badge="canvas"]') as HTMLButtonElement;
    expect(badge.getAttribute('aria-label')).toContain('남은 항목');
    expect(badge.getAttribute('title')).toBe(badge.getAttribute('aria-label'));
    await u.click(badge);
    expect(u.el.querySelector('.itemspop')!.getAttribute('data-items-step')).toBe('canvas');
  });

  it('AC2 an unsaved home project uses ● and keeps the other two marks', async () => {
    const u = await mount();
    await u.click(u.el.querySelector('[data-home-new]'));
    await u.click(u.btn('홈'));
    const marks = [...u.el.querySelectorAll('.home-main .status-mark')].map((node) => `${node.querySelector('.status-sym')!.textContent} ${node.querySelector('.status-word')!.textContent}`);
    expect(marks).toContain('● 저장 안 됨');
    expect(marks).toContain('▶ 작업 중');
    expect(marks.some((text) => text.startsWith('? '))).toBe(false);
    const unsaved = [...u.el.querySelectorAll('.home-main .status-mark')].find((node) => node.querySelector('.status-word')!.textContent === '저장 안 됨')!;
    expect(unsaved.getAttribute('data-status')).toBe('undetermined');
  });

  it('AC3 view-setting group names are section labels and groups sit 16px apart', async () => {
    expect(TYPE['label/section']).toEqual({ weight: 500, size: 11, line: 16 });
    const bar = readFileSync('src/ui/header-bar.css', 'utf8');
    const legend = ruleBody(bar, '.view-settings legend {');
    expect(legend).toMatch(/font:\s*var\(--label-section\)/);
    expect(legend).toMatch(/color:\s*var\(--text-secondary\)/);
    expect(ruleBody(bar, '.view-settings .ui-tabs-panel {')).toMatch(/gap:\s*var\(--space-16\)/);
    expect(ruleBody(bar, '.view-settings .view-block,\n.view-settings .banner-fields {')).toMatch(/gap:\s*var\(--space-16\)/);
    const u = await mount();
    await u.click(u.btn('보기 설정'));
    const modal = u.el.querySelector('[role="alertdialog"][aria-label="보기 설정"]')!;
    const names = () => [...modal.querySelectorAll('legend')].map((node) => node.textContent);
    expect(names()).toEqual(expect.arrayContaining(['테마', '헤더 배너', '무늬', '겹침 세기']));
    await u.click([...modal.querySelectorAll('[role="tab"]')].find((tab) => tab.textContent === '작업')!);
    expect(modal.querySelector('#view-settings-panel-work')).not.toBeNull();
    await u.click([...modal.querySelectorAll('[role="tab"]')].find((tab) => tab.textContent === '화면')!);
    expect(modal.querySelector('#view-settings-panel-screen')).not.toBeNull();
    expect(ruleBody(bar, '.view-settings .ui-tabs-panel {')).toContain('var(--space-16)');
  });

  it('AC4 a checkbox and its words share one centered line', () => {
    const css = readFileSync('src/ui/styles.css', 'utf8');
    const line = ruleBody(css, 'label.check-line,');
    expect(line).toMatch(/flex-direction:\s*row/);
    expect(line).toMatch(/align-items:\s*center/);
    const run = readFileSync('src/ui/run3d.css', 'utf8');
    const check = ruleBody(run, '.run3d-field, .run3d-check {');
    expect(check).toMatch(/flex-direction:\s*row/);
    expect(check).toMatch(/align-items:\s*center/);
    expect(readFileSync('src/ui/Panels.tsx', 'utf8')).toContain('className="check-line"');
    expect(readFileSync('src/ui/RunConditions.tsx', 'utf8')).toContain('run3d-check');
  });

  it('AC5 the line banner stays at or under opacity 0.5 and uses a thicker stroke', () => {
    const art = readFileSync('src/ui/BannerArt.tsx', 'utf8');
    const line = art.slice(art.indexOf('function LineArt'), art.indexOf('function NetworkArt'));
    const widths = [...line.matchAll(/strokeWidth=\{([0-9.]+)\}/g)].map((m) => Number(m[1]));
    expect(widths.length).toBeGreaterThan(0);
    expect(Math.min(...widths)).toBeGreaterThanOrEqual(2);
    for (const match of art.matchAll(/(?:stroke|fill)Opacity=\{([0-9.]+)\}/g)) expect(Number(match[1])).toBeLessThanOrEqual(0.5);
    expect(line).toContain('strokeOpacity={0.5}');
  });

  it('AC6 screen titles are title/lg and section titles are title/md, with no 24px body title', () => {
    expect(TYPE['title/lg']).toEqual({ weight: 700, size: 18, line: 26 });
    expect(TYPE['title/md']).toEqual({ weight: 700, size: 15, line: 22 });
    const css = readFileSync('src/ui/styles.css', 'utf8');
    expect(ruleBody(css, '.stage-title {')).toMatch(/font:\s*var\(--title-lg\)/);
    for (const sel of ['.sheet h2 {', '.prop-sheet h2 {', '.station-card h3 {', '.canvas-rail h2 {', '.libdetail h2 {', '.card .cname {']) {
      expect(ruleBody(css, sel)).toMatch(/font:\s*var\(--title-md\)/);
    }
    expect(css).not.toMatch(/font-size:\s*var\(--fs-h1\)/);
    expect(readFileSync('src/ui/print-view.css', 'utf8')).toMatch(/font-size:\s*var\(--fs-h1\)/);
  });

  it('AC7 body pages share a 24px inset, a 16px section gap, and 16px card padding', () => {
    const css = readFileSync('src/ui/styles.css', 'utf8');
    const home = readFileSync('src/ui/workspace-home.css', 'utf8');
    expect(ruleBody(css, '.home-main {')).toMatch(/padding:\s*var\(--space-24\)/);
    expect(ruleBody(css, '.home-main {')).toMatch(/gap:\s*var\(--space-16\)/);
    expect(ruleBody(css, '.sparse-page {')).toMatch(/padding:\s*var\(--space-24\)/);
    expect(ruleBody(css, '.sparse-page {')).toMatch(/gap:\s*var\(--space-16\)/);
    expect(ruleBody(css, '.app .ws-canvas > .stage {')).toMatch(/padding:\s*var\(--space-24\)/);
    expect(ruleBody(css, '.app .ws-canvas > .stage {')).toMatch(/gap:\s*var\(--space-16\)/);
    expect(ruleBody(css, '.sheet {')).toMatch(/padding:\s*var\(--space-16\)/);
    expect(ruleBody(css, '.station-card {')).toMatch(/padding:\s*var\(--space-16\)/);
    expect(ruleBody(home, '.home-sec {')).toMatch(/gap:\s*var\(--space-16\)/);
    expect(home).toMatch(/font:\s*var\(--body-md\)/);
  });

  it('AC8 the status line is a 32px row and its buttons are 24px', () => {
    expect(SIZE['row-h']).toBe(32);
    const css = readFileSync('src/ui/styles.css', 'utf8');
    const shell = css.slice(css.indexOf('/* Aurora shell'));
    expect(shell).toMatch(/grid-template-rows:\s*var\(--size-titlebar-h\)\s+minmax\(0,\s*1fr\)\s+var\(--size-row-h\)/);
    const bar = ruleBody(shell, '.app > .statusbar {');
    expect(bar).toMatch(/height:\s*var\(--size-row-h\)/);
    expect(bar).toMatch(/font:\s*var\(--body-sm\)/);
    expect(bar).toMatch(/background:\s*var\(--bg-sidebar\)/);
    expect(bar).toMatch(/border-top:\s*1px solid var\(--border-default\)/);
    const buttons = ruleBody(css, '.statusbar .btn-main,');
    expect(buttons).toMatch(/height:\s*24px/);
    expect(readFileSync('src/ui/App.tsx', 'utf8')).toContain('남은 항목');
    expect(readFileSync('src/ui/App.tsx', 'utf8')).toContain('다음 단계');
  });

  it('AC9 removed rules are not referenced, and styles.css is shorter than 1375 lines', () => {
    const css = readFileSync('src/ui/styles.css', 'utf8');
    expect(css.split('\n').length).toBeLessThan(1375);
    for (const dead of ['.home-summary', '.home-cards', '.home-card', '.exhead', '.exsec', '.exlist', '.exrecent', '.app > .stepper', '.stepper .goal']) {
      expect(css).not.toContain(dead);
    }
    const sources = readdirSync('src', { recursive: true }).map((name) => name.toString()).filter((name) => name.endsWith('.ts') || name.endsWith('.tsx'));
    const blob = sources.map((name) => readFileSync(`src/${name}`, 'utf8')).join('\n');
    for (const dead of ['home-summary', 'home-cards', 'className="home-card"', 'className="exhead"', 'className="exrecent"', 'className="exsec"']) {
      expect(blob).not.toContain(dead);
    }
  });

  it('AC10 the run view pair does not shrink, so 도면 and 3D stay on one line', () => {
    const css = readFileSync('src/ui/overflow-row.css', 'utf8');
    const pair = ruleBody(css, '.overflow-row > [role="radiogroup"] {');
    expect(pair).toMatch(/flex:\s*none/);
    expect(pair).toMatch(/flex-wrap:\s*nowrap/);
    expect(pair).toMatch(/white-space:\s*nowrap/);
    expect(css).toMatch(/\.overflow-row\.tool-pills\s*\{\s*flex-wrap:\s*nowrap;/);
  });

  it('AC11 stylesheet hex lines stay at 37', () => {
    let n = 0;
    for (const file of cssFiles()) {
      for (const line of readFileSync(file, 'utf8').split('\n')) {
        if (/#[0-9A-Fa-f]{3,8}\b/.test(line)) n += 1;
      }
    }
    expect(n).toBe(37);
  });
});
