// @vitest-environment jsdom
// TURN-108: shared control size and shape. jsdom, not a browser.
import { readdirSync, readFileSync } from 'node:fs';
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { Tabs } from '../src/ui/Tabs';
import { STATUS } from '../src/ui/status';
import { COLOR, color } from '../src/ui/tokens';
import { THEMES } from '../src/ui/viewSettings';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const css = readFileSync('src/ui/styles.css', 'utf8');
const SKIP_HEIGHT = new Set(['run3d.css', 'print-view.css', 'timing-chart.css', 'scene3d-quality.css']);

function cssFiles(): string[] {
  return readdirSync('src/ui').filter((name) => name.endsWith('.css')).sort();
}

function ruleBody(source: string, start: string): string {
  const at = source.indexOf(start);
  expect(at, start).toBeGreaterThanOrEqual(0);
  const open = source.indexOf('{', at);
  return source.slice(open + 1, source.indexOf('}', open));
}

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

let root: Root | null = null;
afterEach(async () => {
  if (root) await act(async () => { root!.unmount(); });
  root = null;
  document.body.innerHTML = '';
});

describe('TURN-108 common controls', () => {
  it('AC1 buttons are 28px (small 24px) with a 6px corner, and 44px or 46px control heights are gone', () => {
    const button = ruleBody(css, '\nbutton {');
    expect(button).toMatch(/height:\s*var\(--size-control-h\)/);
    expect(button).toMatch(/border-radius:\s*var\(--radius-md\)/);
    expect(button).toMatch(/padding:\s*0 var\(--space-12\)/);
    expect(button).toMatch(/font:\s*var\(--body-md-strong\)/);
    expect(button).toMatch(/white-space:\s*nowrap/);
    const small = ruleBody(css, 'button.small {');
    expect(small).toMatch(/height:\s*24px/);
    expect(small).toMatch(/font:\s*var\(--body-sm\)/);
    expect(ruleBody(css, 'button.icon {')).toMatch(/width:\s*var\(--size-control-h\)/);
    expect(ruleBody(css, 'button.small.icon, button.icon.small {')).toMatch(/width:\s*24px/);
    expect(ruleBody(css, 'button.btn-main {')).toMatch(/height:\s*var\(--size-control-h\)/);
    expect(css).not.toMatch(/button\.btn-main \{[^}]*44px/);
    expect(css).not.toMatch(/\.tabbar \.ptab \{[^}]*44px/);
    expect(css).not.toMatch(/table\.grid\.plain[^}]*46px/);
    const hits: string[] = [];
    for (const name of cssFiles()) {
      if (SKIP_HEIGHT.has(name)) continue;
      const lines = readFileSync(`src/ui/${name}`, 'utf8').split('\n');
      lines.forEach((line, i) => {
        if (/(?:^|[^-])(?:min-)?height:\s*(?:44|46)px/.test(line)) hits.push(`${name}:${i + 1} ${line.trim()}`);
      });
    }
    expect(hits).toEqual([]);
  });

  it('AC2 a border button sits on the canvas, and the blue fill is only the on state', () => {
    const secondary = ruleBody(css, 'button.btn-main.secondary {');
    expect(secondary).toMatch(/background-color:\s*var\(--bg-canvas\)/);
    expect(secondary).toMatch(/border-color:\s*var\(--border-strong\)/);
    expect(secondary).not.toMatch(/--selected/);
    const on = ruleBody(css, 'button.on, button[aria-pressed="true"] {');
    expect(on).toMatch(/background-color:\s*var\(--bg-selected\)/);
    expect(on).toMatch(/border-color:\s*var\(--accent\)/);
    expect(on).toMatch(/color:\s*var\(--accent\)/);
    const pressed = ruleBody(css, 'button.btn-main.secondary.on, button.btn-main.secondary[aria-pressed="true"]');
    expect(pressed).toMatch(/background-color:\s*var\(--bg-selected\)/);
    expect(ruleBody(css, '.tool-pills > button:not(.on) {')).toMatch(/background-color:\s*var\(--bg-canvas\)/);
    expect(ruleBody(css, '.tool-pills > button.on {')).toMatch(/background-color:\s*var\(--bg-selected\)/);
    expect(ruleBody(css, '.tabbar .ptab.on {')).toMatch(/background:\s*var\(--bg-selected\)/);
  });

  it('AC3 inputs and selects are 28px with a 6px corner and an accent focus border', () => {
    const field = ruleBody(css, 'input, select, textarea {');
    expect(field).toMatch(/height:\s*var\(--size-control-h\)/);
    expect(field).toMatch(/border-radius:\s*var\(--radius-md\)/);
    expect(field).toMatch(/padding:\s*0 var\(--space-8\)/);
    expect(field).toMatch(/background:\s*var\(--bg-canvas\)/);
    expect(field).toMatch(/border:\s*1px solid var\(--border\)/);
    expect(ruleBody(css, '\ntextarea {')).toMatch(/height:\s*auto/);
    expect(ruleBody(css, 'input:focus, select:focus, textarea:focus {')).toMatch(/border-color:\s*var\(--accent\)/);
    expect(css).toMatch(/input\[type=checkbox\], input\[type=radio\] \{ height: auto; width: auto; padding: 0/);
    expect(css).toMatch(/:where\(button, a, select, input, textarea, \[tabindex\]\):focus-visible \{ outline: 2px solid var\(--focus\); outline-offset: 2px/);
  });

  it('AC4 underline tabs are 32px with a 2px accent line, and the arrow keys still move', async () => {
    const tab = ruleBody(css, '.ui-tabs [role="tab"] {');
    expect(tab).toMatch(/height:\s*var\(--size-row-h\)/);
    expect(tab).toMatch(/color:\s*var\(--text-secondary\)/);
    expect(tab).toMatch(/font:\s*var\(--body-md\)/);
    expect(tab).toMatch(/border-bottom:\s*2px solid transparent/);
    const on = ruleBody(css, '.ui-tabs [role="tab"][aria-selected="true"] {');
    expect(on).toMatch(/color:\s*var\(--text-primary\)/);
    expect(on).toMatch(/font-weight:\s*500/);
    expect(on).toMatch(/border-bottom-color:\s*var\(--accent\)/);
    expect(ruleBody(css, '.ui-tabs {')).toMatch(/border-bottom:\s*1px solid var\(--border\)/);
    const seen: string[] = [];
    function Host() {
      const [value, setValue] = useState('a');
      return (
        <Tabs
          label="예시"
          value={value}
          onChange={(id) => { seen.push(id); setValue(id); }}
          tabs={[
            { id: 'a', label: '가', panel: <p>가</p> },
            { id: 'b', label: '나', panel: <p>나</p> },
            { id: 'c', label: '다', panel: <p>다</p> },
          ]}
        />
      );
    }
    const el = document.createElement('div');
    document.body.appendChild(el);
    root = createRoot(el);
    await act(async () => { root!.render(<Host />); });
    const tabs = [...el.querySelectorAll('[role="tab"]')] as HTMLButtonElement[];
    const key = async (node: HTMLElement, k: string) => {
      await act(async () => { node.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); });
    };
    await key(tabs[0], 'ArrowRight');
    expect(seen[seen.length - 1]).toBe('b');
    await key(el.querySelector('#tabs-tab-b') as HTMLElement, 'End');
    expect(seen[seen.length - 1]).toBe('c');
    await key(el.querySelector('#tabs-tab-c') as HTMLElement, 'Home');
    expect(seen[seen.length - 1]).toBe('a');
    await key(el.querySelector('#tabs-tab-a') as HTMLElement, 'ArrowLeft');
    expect(seen[seen.length - 1]).toBe('c');
  });

  it('AC5 badges are 20px pills, marks stay, and only the accent chip keeps an outline', () => {
    const badge = ruleBody(css, '.badge, .status-mark, button.st-badge {');
    expect(badge).toMatch(/height:\s*20px/);
    expect(badge).toMatch(/border-radius:\s*var\(--radius-full\)/);
    expect(badge).toMatch(/padding:\s*0 var\(--space-8\)/);
    expect(badge).toMatch(/font:\s*var\(--caption\)/);
    expect(badge).toMatch(/font-weight:\s*500/);
    expect(badge).toMatch(/border:\s*none/);
    expect(ruleBody(css, '.badge.acc {')).toMatch(/border:\s*1px solid var\(--accent\)/);
    expect(ruleBody(css, '.badge.acc {')).toMatch(/background:\s*transparent/);
    const pairs: [string, string, string][] = [
      ['done', 'status/success-bg', 'done'],
      ['assumption', 'status/warning-bg', 'assumption'],
      ['error', 'status/danger-bg', 'error'],
      ['pending', 'status/neutral-bg', 'pending'],
      ['undetermined', 'status/neutral-bg', 'undetermined'],
      ['active', 'accent/subtle', 'active'],
    ];
    const ink = {
      light: { done: '#176642', assumption: '#8b4800', error: '#b42336', pending: '#5c5c5c', undetermined: '#1a4f8b', active: '#1a1a1a' },
      dark: { done: '#88dfb1', assumption: '#ffd18a', error: '#ff9fab', pending: '#b3c4d9', undetermined: '#b9d4ff', active: '#3DADFF' },
    } as const;
    for (const mode of ['light', 'dark'] as const) {
      for (const [name, bgToken, inkKey] of pairs) {
        const bg = color(mode, bgToken as 'status/success-bg');
        expect(ratio(ink[mode][inkKey as 'done'], bg), `${mode} ${name}`).toBeGreaterThanOrEqual(4.5);
      }
      expect(ratio(mode === 'light' ? '#007BE5' : '#0D99FF', color(mode, 'accent/subtle')), `${mode} accent chip`).toBeLessThan(4.5);
    }
    expect(STATUS.done.mark).toBe('✓');
    expect(STATUS.assumption.mark).toBe('△');
    expect(STATUS.undetermined.mark).toBe('?');
    expect(STATUS.error.mark).toBe('!');
    expect(STATUS.pending.mark).toBe('○');
    expect(STATUS.active.mark).toBe('▶');
    expect(COLOR.light['status/success-bg']).toBe('#E8F7EE');
    expect(THEMES.A.vars.success).toBe('#176642');
    expect(THEMES.B.vars.success).toBe('#88dfb1');
  });

  it('AC6 table head is 32px on the subtle fill and a picked row uses the selected fill', () => {
    const cell = ruleBody(css, 'table.grid th, table.grid td {');
    expect(cell).toMatch(/height:\s*var\(--size-row-h\)/);
    expect(cell).toMatch(/padding:\s*0 var\(--space-12\)/);
    const head = ruleBody(css, 'table.grid th {');
    expect(head).toMatch(/background:\s*var\(--bg-subtle\)/);
    expect(head).toMatch(/font:\s*var\(--body-sm\)/);
    expect(head).toMatch(/color:\s*var\(--text-secondary\)/);
    expect(ruleBody(css, 'table.grid tr.active td, table.grid tr.is-picked td {')).toMatch(/background:\s*var\(--bg-selected\)/);
    expect(ruleBody(css, 'table.grid tr:hover td {')).toMatch(/background:\s*var\(--bg-hover\)/);
    const table = readFileSync('src/ui/data-table.css', 'utf8');
    expect(table).toMatch(/height:\s*var\(--size-row-h\)/);
    expect(table).toMatch(/background:\s*var\(--bg-subtle\)/);
    expect(table).toMatch(/background:\s*var\(--bg-selected\)/);
    expect(table).toMatch(/background:\s*var\(--bg-hover\)/);
    expect(css).not.toMatch(/height:\s*46px/);
  });

  it('AC7 cards and dialogs use an 8px corner and cards pad 16px', () => {
    const card = ruleBody(css, '\n.card {');
    expect(card).toMatch(/border-radius:\s*var\(--radius-lg\)/);
    expect(card).toMatch(/padding:\s*var\(--space-16\)/);
    expect(card).toMatch(/background:\s*var\(--bg-canvas\)/);
    expect(card).toMatch(/border:\s*1px solid var\(--border\)/);
    const modal = ruleBody(css, '\n.modal {');
    expect(modal).toMatch(/border-radius:\s*var\(--radius-lg\)/);
    expect(ruleBody(css, '.modal h3 {')).toMatch(/font:\s*var\(--title-md\)/);
    expect(ruleBody(css, '.modal-actions {')).toMatch(/justify-content:\s*flex-end/);
    expect(ruleBody(css, '.modal-actions {')).toMatch(/gap:\s*var\(--space-8\)/);
  });

  it('AC8 keeps the contrast floors and the border-button label clears 4.5:1', () => {
    const contrast = readFileSync('tests/theme-contrast.test.ts', 'utf8');
    expect(contrast).toMatch(/toBeGreaterThanOrEqual\(4\.5\)/);
    expect(contrast).toMatch(/toBeGreaterThanOrEqual\(3\)/);
    expect(contrast).not.toMatch(/toBeGreaterThanOrEqual\(2\.5\)/);
    for (const t of ['A', 'B'] as const) {
      const v = THEMES[t].vars;
      expect(ratio(v.text, v.panel), t).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('AC1 AC9 step buttons stay 24 or 28 and their words stay on one line', () => {
    expect(ruleBody(css, '.app .ws-run > .toolbar.tool-pills > button,')).toMatch(/height:\s*var\(--size-control-h\)/);
    expect(css).not.toMatch(/\.toolbar\.tool-pills > button,\s*\.app \.ws-run > \.toolbar\.tool-pills select \{ height: 32px/);
    const run = readFileSync('src/ui/run3d.css', 'utf8');
    const revert = ruleBody(run, '.run-conditions > button {');
    expect(revert).toMatch(/height:\s*var\(--size-control-h\)/);
    expect(revert).toMatch(/white-space:\s*nowrap/);
    expect(revert).not.toMatch(/44px/);
    expect(ruleBody(css, '.prop-actions {')).toMatch(/flex-wrap:\s*wrap/);
    expect(ruleBody(css, '.prop-actions > button {')).toMatch(/flex:\s*0 0 auto/);
    const fold = ruleBody(css, '.canvas-rail .rail-tools .small:not(.danger):not(.primary) {');
    expect(fold).toMatch(/padding:\s*0 var\(--space-2\)/);
    expect(fold).toMatch(/white-space:\s*nowrap/);
    expect(fold).toMatch(/flex:\s*0 0 auto/);
  });

  it('AC10 css hex lines do not grow past 37', () => {
    let n = 0;
    for (const name of cssFiles()) {
      for (const line of readFileSync(`src/ui/${name}`, 'utf8').split('\n')) {
        if (/#[0-9A-Fa-f]{3,8}\b/.test(line)) n += 1;
      }
    }
    expect(n).toBeLessThanOrEqual(37);
  });
});
