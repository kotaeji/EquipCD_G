// Static checks for the theme-B readability bug and A/B/C color contrast (WCAG ratio, computed — not a visual browser check).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { THEME_ORDER, THEMES } from '../src/ui/viewSettings';

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
describe('theme colors', () => {
  it('base text color is applied on .app (where theme vars live), not only on body', () => {
    const css = readFileSync('src/ui/styles.css', 'utf8');
    expect(css).toMatch(/\.app, \.modal-bg, \.toast \{ color: var\(--text\)/);
    expect(css).not.toMatch(/body \{[^}]*color: var\(--text\)/);
    expect(css).toMatch(/\.tree div \{ color: var\(--text\)/);
    expect(css).toMatch(/\.palette \.pi \{ color: var\(--text\)/);
  });
  for (const t of THEME_ORDER) {
    it(`theme ${t}: text ≥ 4.5:1 and muted/accent ≥ 3:1 on bg/panel/canvas/selected; primary button label ≥ 3:1`, () => {
      const v = THEMES[t].vars;
      for (const bg of [v.bg, v.panel, v.canvas, v.selected]) {
        expect(ratio(v.text, bg)).toBeGreaterThanOrEqual(4.5);
        expect(ratio(v.muted, bg)).toBeGreaterThanOrEqual(3);
        expect(ratio(v.accent, bg)).toBeGreaterThanOrEqual(3);
      }
      const fill = v['accent-fill'] ?? v.accent;
      expect(ratio(v['on-accent'], fill)).toBeGreaterThanOrEqual(3);
      expect(v.scheme).toBe(t === 'B' ? 'dark' : 'light');
    });
    it(`theme ${t}: header text clears the header background at 4.5:1`, () => {
      const v = THEMES[t].vars;
      expect(ratio(v['header-fg'], v['header-bg'])).toBeGreaterThanOrEqual(4.5);
      expect(ratio(v['header-muted'], v['header-bg'])).toBeGreaterThanOrEqual(4.5);
    });
  }

  it('header focus ring matches the global focus ring, and header rules contain no hex', () => {
    const css = readFileSync('src/ui/styles.css', 'utf8');
    const block = css.match(/\.header :focus-visible \{[\s\S]*?\}/)?.[0] ?? '';
    expect(block).toMatch(/outline:\s*2px solid var\(--focus\)/);
    expect(block).toMatch(/outline-offset:\s*2px/);
    expect(block).not.toMatch(/--accent/);
    expect(css).toMatch(/:where\(button, a, select, input, textarea, \[tabindex\]\):focus-visible \{ outline: 2px solid var\(--focus\); outline-offset: 2px/);
    const headerRule = css.slice(css.lastIndexOf('.app > .header {'));
    expect(headerRule).toMatch(/background:\s*var\(--header-bg\)/);
    expect(headerRule).toMatch(/color:\s*var\(--header-fg\)/);
    expect(headerRule).toMatch(/border-bottom:\s*1px solid var\(--header-border\)/);
    expect(headerRule).not.toMatch(/--focus:\s*#/);
    const headerBlock = css.slice(css.indexOf('/* TURN-105: header'), css.indexOf('/* TURN-008'));
    expect(headerBlock).not.toMatch(/#[0-9A-Fa-f]{3,8}/);
    expect(css).not.toMatch(/#42d6cc/i);
    expect(css).toMatch(/button\.btn-main\.primary \{ background-color: var\(--accent-fill\); color: var\(--on-accent\); border-color: var\(--accent-fill\); \}/);
    expect(css).toMatch(/button\.btn-main\.secondary \{ background-color: var\(--bg-canvas\); color: var\(--text\); border-color: var\(--border-strong\); \}/);
    for (const t of ['A', 'B'] as const) {
      const v = THEMES[t].vars;
      expect(ratio(v.text, v.panel), `${t} secondary label on canvas`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('AC8 canvas: node text ≥ 4.5:1 and port/edge colors ≥ 3:1 on panel and canvas', () => {
    for (const t of ['A', 'B'] as const) {
      const v = THEMES[t].vars;
      for (const bg of [v.panel, v.canvas, v.selected]) {
        expect(ratio(v.text, bg), `${t} text on ${bg}`).toBeGreaterThanOrEqual(4.5);
        expect(ratio(v.muted, bg), `${t} muted on ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
      for (const bg of [v.panel, v.canvas]) {
        expect(ratio(v.accent, bg), `${t} accent`).toBeGreaterThanOrEqual(3);
        expect(ratio(v.success, bg), `${t} success`).toBeGreaterThanOrEqual(3);
        expect(ratio(v.warning, bg), `${t} warning`).toBeGreaterThanOrEqual(3);
        expect(ratio(v.text, bg), `${t} edge`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('AC8 control icon --text is at least 3:1 on --panel, and the button border stays --border', () => {
    const css = readFileSync('src/ui/styles.css', 'utf8');
    const section = css.slice(css.indexOf('/* TURN-005'));
    expect(section).toMatch(/\.react-flow__controls-button \{[\s\S]*border: 1px solid var\(--border\)/);
    expect(section).toMatch(/\.react-flow__controls-button \{[\s\S]*color: var\(--text\)/);
    expect(section).toMatch(/\.react-flow__controls-button \{[\s\S]*background: var\(--panel\)/);
    for (const t of ['A', 'B'] as const) {
      const v = THEMES[t].vars;
      expect(ratio(v.text, v.panel), `${t} control icon`).toBeGreaterThanOrEqual(3);
    }
  });

  it('TURN-008 unsaved chip: warning text is at least 4.5:1 on bg and panel in light and dark', () => {
    const css = readFileSync('src/ui/styles.css', 'utf8');
    const chip = css.match(/\.save-chip\.dirty \{[^}]*\}/)?.[0] ?? '';
    expect(chip).toMatch(/color:\s*var\(--warning\)/);
    // The save dot sits on the filled button, so it uses the on-accent ink.
    expect(css).toMatch(/\.save-dot \{[^}]*background:\s*var\(--on-accent\)/);
    for (const t of ['A', 'B'] as const) {
      const v = THEMES[t].vars;
      expect(ratio(v['on-accent'], v['accent-fill']), `${t} save dot`).toBeGreaterThanOrEqual(3);
    }
    for (const t of ['A', 'B'] as const) {
      const v = THEMES[t].vars;
      expect(ratio(v.warning, v.bg), `${t} warning on bg`).toBeGreaterThanOrEqual(4.5);
      expect(ratio(v.warning, v.panel), `${t} warning on panel`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('header icon buttons are transparent with text color, and the header block has no hex', () => {
    const css = readFileSync('src/ui/styles.css', 'utf8');
    const header = css.slice(css.lastIndexOf('/* TURN-105: header'), css.indexOf('/* TURN-008'));
    const icon = header.match(/\.app > \.header button\.icon \{[\s\S]*?\}/)?.[0] ?? '';
    expect(icon).toMatch(/color:\s*var\(--text\)/);
    expect(icon).toMatch(/background-color:\s*transparent/);
    expect(icon).toMatch(/border-color:\s*transparent/);
    expect(header).not.toMatch(/#[0-9A-Fa-f]{3,8}/);
    expect(header).toMatch(/\.header :focus-visible \{[\s\S]*?outline:\s*2px solid var\(--focus\)/);
    expect(header).toMatch(/\.header :focus-visible \{[\s\S]*?outline-offset:\s*2px/);
    expect(header).not.toMatch(/--focus:\s*#/);
  });

  it('TURN-091 material kind colors clear the background at 3:1 and the text at 4.5:1', () => {
    for (const t of ['A', 'B'] as const) {
      const v = THEMES[t].vars;
      const colors = ['mat-1', 'mat-2', 'mat-3', 'mat-4'].map((key) => v[key]);
      expect(new Set(colors.map((c) => c.toUpperCase())).size, t).toBe(4);
      for (const color of colors) {
        for (const bg of [v.bg, v.panel, v.canvas]) {
          expect(ratio(color, bg), `${t} ${color} on ${bg}`).toBeGreaterThanOrEqual(3);
        }
        expect(ratio(color, v.text), `${t} ${color} vs text`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
