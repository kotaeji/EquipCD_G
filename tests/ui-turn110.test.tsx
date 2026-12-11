// @vitest-environment jsdom
// TURN-110 view-settings tabs, system theme, and the header banner.
import { readdirSync, readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { APP_VERSION, PRODUCT_NAME } from '../src/model/types';
import { App } from '../src/ui/App';
import { PALETTE_LABEL } from '../src/ui/CommandPalette';
import { SIZE } from '../src/ui/tokens';
import { VIEW_KEY } from '../src/storage/localStore';
import {
  cleanBanner, loadView, paintedAppearance, paintedBannerOverlay, THEMES,
  type BannerSettings,
} from '../src/ui/viewSettings';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let restoreMedia: (() => void) | null = null;
const widthDesc = Object.getOwnPropertyDescriptor(window, 'innerWidth');

afterEach(async () => {
  if (root) await act(async () => { root!.unmount(); });
  root = null;
  document.body.innerHTML = '';
  document.head.querySelectorAll('style').forEach((s) => s.remove());
  localStorage.clear();
  restoreMedia?.();
  restoreMedia = null;
  if (widthDesc) Object.defineProperty(window, 'innerWidth', widthDesc);
});

function setWidth(width: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
}

function installScheme(initial: boolean) {
  const listeners = new Set<(ev: MediaQueryListEvent) => void>();
  const mq = {
    matches: initial,
    media: '(prefers-color-scheme: dark)',
    addEventListener(_t: string, fn: (ev: MediaQueryListEvent) => void) { listeners.add(fn); },
    removeEventListener(_t: string, fn: (ev: MediaQueryListEvent) => void) { listeners.delete(fn); },
    addListener(fn: (ev: MediaQueryListEvent) => void) { listeners.add(fn); },
    removeListener(fn: (ev: MediaQueryListEvent) => void) { listeners.delete(fn); },
    dispatchEvent() { return true; },
    onchange: null,
  };
  const prev = window.matchMedia?.bind(window);
  window.matchMedia = ((query: string) => {
    if (query.includes('prefers-color-scheme')) return mq as unknown as MediaQueryList;
    if (prev) return prev(query);
    return { matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent() { return false; }, onchange: null } as MediaQueryList;
  }) as typeof window.matchMedia;
  restoreMedia = () => { window.matchMedia = prev as typeof window.matchMedia; };
  return {
    async set(next: boolean) {
      mq.matches = next;
      await act(async () => {
        for (const fn of listeners) fn({ matches: next, media: mq.media } as MediaQueryListEvent);
      });
    },
  };
}

function used(el: Element, prop: 'width' | 'height'): string {
  const raw = getComputedStyle(el)[prop];
  const name = /^var\((--[\w-]+)\)$/.exec(raw)?.[1];
  if (!name) return raw;
  return (el.closest('.app') as HTMLElement).style.getPropertyValue(name);
}

async function mount(width = 1280) {
  setWidth(width);
  const css = document.createElement('style');
  css.textContent = `${readFileSync('src/ui/styles.css', 'utf8')}\n${readFileSync('src/ui/header-bar.css', 'utf8')}\n${readFileSync('src/ui/help-panel.css', 'utf8')}\n${readFileSync('src/ui/layout-tier.css', 'utf8')}`;
  document.head.appendChild(css);
  const el = document.createElement('div');
  document.body.appendChild(el);
  root = createRoot(el);
  await act(async () => { root!.render(<App />); });
  const btn = (label: string, scope: ParentNode = el) => [...scope.querySelectorAll('button')].find((b) => (b.textContent ?? '').replace(/\s+/g, ' ').trim() === label || b.getAttribute('aria-label') === label) as HTMLButtonElement;
  const click = async (node: Element | null | undefined) => {
    if (!node) throw new Error('missing control');
    await act(async () => { (node as HTMLElement).click(); });
  };
  const app = () => el.querySelector('.app') as HTMLElement;
  const header = () => el.querySelector('.header') as HTMLElement;
  const modal = () => el.querySelector('[role="alertdialog"][aria-label="보기 설정"]') as HTMLElement;
  const key = async (node: Element, keyName: string) => {
    await act(async () => { node.dispatchEvent(new KeyboardEvent('keydown', { key: keyName, bubbles: true })); });
  };
  const radio = async (name: string, value: string) => {
    const input = modal().querySelector<HTMLInputElement>(`input[type="radio"][name="${name}"][value="${value}"]`);
    if (!input) throw new Error(`${name}=${value}`);
    await click(input);
  };
  return { el, btn, click, app, header, modal, key, radio };
}

const stored = () => JSON.parse(localStorage.getItem(VIEW_KEY)!) as { theme: string; followSystem?: boolean; banner?: BannerSettings; termHints?: boolean };

describe('TURN-110 banner settings read', () => {
  it('AC3 AC8 a missing or broken save stays off, and a valid banner is kept', () => {
    expect(loadView(null).followSystem).toBe(false);
    expect(loadView(null).banner).toEqual({ on: false, preset: 'line', overlay: 0.15, autoDark: true });
    localStorage.setItem(VIEW_KEY, JSON.stringify({ theme: 'C', step: 'library' }));
    const old = loadView(localStorage);
    expect(old.theme).toBe('C');
    expect(old.followSystem).toBe(false);
    expect(old.banner.on).toBe(false);
    expect(cleanBanner({ on: 1, preset: 'ai', overlay: 1, autoDark: 'no' })).toEqual({ on: false, preset: 'line', overlay: 0.15, autoDark: true });
    expect(cleanBanner({ on: true, preset: 'network', overlay: 0, autoDark: false })).toEqual({ on: true, preset: 'network', overlay: 0, autoDark: false });
    expect(paintedAppearance('C', true, true)).toBe('dark');
    expect(paintedAppearance('C', false, true)).toBe('light');
    expect(paintedBannerOverlay({ on: true, preset: 'line', overlay: 0, autoDark: true }, 'dark')).toBe(0.35);
    expect(paintedBannerOverlay({ on: true, preset: 'line', overlay: 0, autoDark: true }, 'light')).toBe(0);
    expect(paintedBannerOverlay({ on: true, preset: 'line', overlay: 0.15, autoDark: false }, 'dark')).toBe(0.15);
  });
});

describe('TURN-110 view settings', () => {
  it('AC1 모양 opens first, and 작업 · 화면 keep their controls and the tab keys move', async () => {
    const u = await mount();
    await u.click(u.btn('보기 설정'));
    const dlg = u.modal();
    const tabs = [...dlg.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    expect(tabs.map((t) => t.textContent?.replace(/\s+/g, ' ').trim())).toEqual(['모양', '작업', '화면']);
    expect(tabs.map((t) => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);
    expect(dlg.querySelector('#view-settings-panel-look')!.hasAttribute('hidden')).toBe(false);
    expect(dlg.querySelector('#view-settings-panel-work')!.hasAttribute('hidden')).toBe(true);
    expect(dlg.querySelector('[role="radiogroup"][aria-label="테마"]')).not.toBeNull();
    expect(dlg.textContent).toContain('헤더 배너 보이기');

    const selected = () => dlg.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]')!;
    await u.key(selected(), 'ArrowRight');
    expect(selected().dataset.tabId).toBe('work');
    const work = dlg.querySelector('#view-settings-panel-work')!;
    expect(work.hasAttribute('hidden')).toBe(false);
    expect(work.textContent).toContain('자동 임시 저장');
    expect(work.textContent).toContain('용어 밑줄');
    expect(work.textContent).toContain('확인자 이름');
    expect(work.textContent).toContain('도식');
    expect(work.textContent).toContain('실사풍(AI)');
    expect(work.querySelector('[data-term-hints]')).not.toBeNull();
    expect(work.querySelector('[data-confirmer-name]')).not.toBeNull();
    const hints = work.querySelector('[data-term-hints]') as HTMLInputElement;
    expect(hints.checked).toBe(true);
    await u.click(hints);
    expect(stored().termHints).toBe(false);

    await u.key(selected(), 'ArrowRight');
    expect(selected().dataset.tabId).toBe('screen');
    const screen = dlg.querySelector('#view-settings-panel-screen')!;
    expect(screen.textContent).toContain('화면 배치 처음으로');
    expect(screen.querySelector('[data-layout-reset]')).not.toBeNull();
    expect(screen.textContent).toMatch(/화면 /);
    const themeBefore = stored().theme;
    await u.click(screen.querySelector('[data-layout-reset]'));
    expect(stored().theme).toBe(themeBefore);
    expect(u.el.textContent).toContain('화면 배치를 처음으로 되돌렸습니다.');

    await u.key(selected(), 'ArrowRight');
    expect(selected().dataset.tabId).toBe('look');
    await u.key(selected(), 'End');
    expect(selected().dataset.tabId).toBe('screen');
    await u.key(selected(), 'Home');
    expect(selected().dataset.tabId).toBe('look');
    await u.key(selected(), 'ArrowLeft');
    expect(selected().dataset.tabId).toBe('screen');
  });

  it('AC2 system follows prefers-color-scheme and does not rewrite view.theme', async () => {
    const scheme = installScheme(false);
    localStorage.setItem(VIEW_KEY, JSON.stringify({ theme: 'C', step: 'library', home: false }));
    const u = await mount();
    expect(u.app().dataset.theme).toBe('C');
    expect(u.app().dataset.appearance).toBe('light');
    await u.click(u.btn('보기 설정'));
    await u.radio('appearance-theme', 'system');
    expect(stored().theme).toBe('C');
    expect(stored().followSystem).toBe(true);
    expect(u.app().dataset.theme).toBe('C');
    expect(u.app().dataset.appearance).toBe('light');
    expect(u.app().style.getPropertyValue('--header-bg')).toBe(THEMES.A.vars['header-bg']);

    await scheme.set(true);
    expect(u.app().dataset.theme).toBe('C');
    expect(u.app().dataset.appearance).toBe('dark');
    expect(stored().theme).toBe('C');
    expect(u.app().style.getPropertyValue('--header-bg')).toBe(THEMES.B.vars['header-bg']);
    expect((u.modal().querySelector('input[name="appearance-theme"][value="system"]') as HTMLInputElement).checked).toBe(true);

    await scheme.set(false);
    expect(u.app().dataset.appearance).toBe('light');
    expect(stored().theme).toBe('C');

    await u.radio('appearance-theme', 'dark');
    expect(stored().followSystem).toBe(false);
    expect(stored().theme).toBe('B');
    expect(u.app().dataset.appearance).toBe('dark');
    await scheme.set(false);
    expect(u.app().dataset.appearance).toBe('dark');
    expect(stored().theme).toBe('B');
  });

  it('AC3 the sidebar theme clears follow-system, and an old save opens with both new keys off', async () => {
    const scheme = installScheme(true);
    const u = await mount();
    await u.click(u.btn('보기 설정'));
    await u.radio('appearance-theme', 'system');
    expect(u.app().dataset.appearance).toBe('dark');
    expect((u.el.querySelector('[data-theme-choice="dark"]') as HTMLButtonElement).getAttribute('aria-checked')).toBe('true');
    expect((u.el.querySelector('[data-theme-choice="light"]') as HTMLButtonElement).getAttribute('aria-checked')).toBe('false');
    await u.click(u.btn('닫기', u.modal()));
    await u.click(u.el.querySelector('[data-theme-choice="light"]'));
    expect(stored().followSystem).toBe(false);
    expect(stored().theme).toBe('A');
    expect(u.app().dataset.appearance).toBe('light');
    await scheme.set(true);
    expect(u.app().dataset.appearance).toBe('light');

    await act(async () => { root!.unmount(); });
    root = null;
    document.body.innerHTML = '';
    localStorage.setItem(VIEW_KEY, JSON.stringify({ theme: 'A', home: true }));
    const again = await mount();
    expect(again.app().dataset.banner).toBe('off');
    expect(again.app().dataset.appearance).toBe('light');
    expect(again.header().querySelector('.header-banner')).toBeNull();
    expect(stored().followSystem).toBe(false);
    expect(stored().banner).toEqual({ on: false, preset: 'line', overlay: 0.15, autoDark: true });
    expect(used(again.header(), 'height')).toBe('40px');
  });

  it('AC2 the command 다크 clears follow-system the same way', async () => {
    installScheme(false);
    const u = await mount();
    await u.click(u.btn('보기 설정'));
    await u.radio('appearance-theme', 'system');
    await u.click(u.btn('닫기', u.modal()));
    expect(stored().theme).toBe('A');
    await u.click(u.btn(PALETTE_LABEL));
    await u.click(u.el.querySelector('[data-command="theme-dark"]'));
    expect(stored().followSystem).toBe(false);
    expect(stored().theme).toBe('B');
    expect(u.app().dataset.appearance).toBe('dark');
  });
});

describe('TURN-110 header banner', () => {
  it('AC4 AC5 AC6 AC7 the banner is 72px with the chosen pattern, overlay, and clickable tools', async () => {
    const u = await mount();
    expect(u.app().dataset.banner).toBe('off');
    expect(used(u.header(), 'height')).toBe('40px');
    expect(getComputedStyle(u.app()).gridTemplateRows).toContain('--size-titlebar-h');
    expect(used(u.header().querySelector('.logo-tile')!, 'width')).toBe('24px');
    expect(u.header().querySelector('.brand-copy')).toBeNull();

    await u.click(u.btn('보기 설정'));
    const show = [...u.modal().querySelectorAll('label')].find((l) => (l.textContent ?? '').includes('헤더 배너 보이기'))!.querySelector('input') as HTMLInputElement;
    expect(show.checked).toBe(false);
    const fields = u.modal().querySelector('.banner-fields') as HTMLFieldSetElement;
    expect(fields.disabled).toBe(true);
    expect((fields.querySelector('input[name="banner-preset"]') as HTMLInputElement).disabled).toBe(true);
    await u.click(show);
    expect(fields.disabled).toBe(false);
    expect(u.app().dataset.banner).toBe('on');
    expect(used(u.header(), 'height')).toBe('72px');
    expect(getComputedStyle(u.app()).gridTemplateRows).toContain('--size-header-banner-h');
    expect(getComputedStyle(u.header()).height).toContain('--size-header-banner-h');
    const copy = u.header().querySelector('.brand-copy')!;
    expect(copy.querySelector('.title')!.textContent).toBe(PRODUCT_NAME);
    expect(copy.querySelector('.subtitle')!.textContent).toBe(`논리 시뮬레이션 · v${APP_VERSION}`);
    const titleFont = getComputedStyle(copy.querySelector('.title')!).font;
    expect(titleFont === 'var(--title-lg)' || titleFont.includes('18px')).toBe(true);
    const tile = u.header().querySelector('.logo-tile') as HTMLElement;
    expect(used(tile, 'width')).toBe('32px');
    expect(used(tile, 'height')).toBe('32px');

    const art = () => u.header().querySelector('.banner-art') as HTMLElement;
    const preview = (id: string) => u.modal().querySelector(`[data-banner-preview="${id}"] .banner-art`) as HTMLElement;
    for (const id of ['line', 'blueprint', 'network', 'solid']) {
      await u.radio('banner-preset', id);
      expect(art().dataset.preset).toBe(id);
      expect(preview(id).dataset.preset).toBe(id);
      expect(used(preview(id).parentElement!, 'width')).toBe('96px');
      expect(used(preview(id).parentElement!, 'height')).toBe('32px');
    }
    expect(art().querySelector('svg')).toBeNull();
    await u.radio('banner-preset', 'line');
    expect(art().querySelectorAll('path').length).toBeGreaterThan(0);
    expect(art().querySelectorAll('circle').length).toBeGreaterThan(0);
    await u.radio('banner-preset', 'network');
    expect(art().querySelectorAll('line').length).toBeGreaterThan(0);
    expect(art().querySelectorAll('circle').length).toBeGreaterThan(0);
    await u.radio('banner-preset', 'blueprint');
    expect(art().querySelector('svg')).toBeNull();

    const banner = () => u.header().querySelector('.header-banner') as HTMLElement;
    expect(banner().getAttribute('aria-hidden')).toBe('true');
    expect(art().getAttribute('aria-hidden')).toBe('true');
    expect(getComputedStyle(banner()).pointerEvents).toBe('none');
    expect(getComputedStyle(art()).pointerEvents).toBe('none');

    await u.radio('banner-overlay', '0');
    expect(banner().dataset.bannerOverlay).toBe('0');
    expect(banner().querySelector('.header-banner-overlay')!.getAttribute('style')).toContain('opacity: 0');
    expect(stored().banner!.overlay).toBe(0);
    await u.radio('banner-overlay', '0.15');
    expect(banner().dataset.bannerOverlay).toBe('0.15');
    expect(stored().banner!.overlay).toBe(0.15);
    await u.radio('banner-overlay', '0.35');
    expect(banner().dataset.bannerOverlay).toBe('0.35');
    expect(stored().banner!.overlay).toBe(0.35);

    await u.radio('banner-overlay', '0');
    await u.radio('appearance-theme', 'dark');
    expect(stored().banner!.overlay).toBe(0);
    expect(banner().dataset.bannerOverlay).toBe('0.35');
    expect((u.modal().querySelector('input[name="banner-overlay"][value="0"]') as HTMLInputElement).checked).toBe(true);
    const auto = [...u.modal().querySelectorAll('label')].find((l) => (l.textContent ?? '').includes('다크에서 자동으로 어둡게'))!.querySelector('input') as HTMLInputElement;
    expect(auto.checked).toBe(true);
    await u.click(auto);
    expect(stored().banner!.autoDark).toBe(false);
    expect(stored().banner!.overlay).toBe(0);
    expect(banner().dataset.bannerOverlay).toBe('0');

    const fade = banner().querySelector('.header-banner-fade') as HTMLElement;
    expect(getComputedStyle(fade).width).toBe('320px');
    const tools = u.header().querySelector('.header-tools') as HTMLElement;
    const toolStyle = getComputedStyle(tools);
    expect(`${toolStyle.backgroundColor} ${toolStyle.background}`).toContain('--bg-canvas');
    expect(toolStyle.borderRadius).toContain('--radius-lg');
    expect(`${toolStyle.padding} ${toolStyle.paddingTop}`).toContain('--space-4');
    expect(banner().compareDocumentPosition(u.btn('보기 설정', u.header())) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await u.click(u.btn('도움말', u.header()));
    expect(u.el.querySelector('.help-panel')).not.toBeNull();
    await u.click(u.btn('닫기', u.modal()));
    expect(u.modal()).toBeNull();
    await u.click(u.btn('보기 설정', u.header()));
    expect(u.modal()).not.toBeNull();
  });

  it('AC8 the banner is still there after a reload, and a bad save falls back', async () => {
    const u = await mount();
    await u.click(u.btn('보기 설정'));
    const show = [...u.modal().querySelectorAll('label')].find((l) => (l.textContent ?? '').includes('헤더 배너 보이기'))!.querySelector('input')!;
    await u.click(show);
    await u.radio('banner-preset', 'network');
    await u.radio('banner-overlay', '0.35');
    const auto = [...u.modal().querySelectorAll('label')].find((l) => (l.textContent ?? '').includes('다크에서 자동으로 어둡게'))!.querySelector('input')!;
    await u.click(auto);
    expect(stored().banner).toEqual({ on: true, preset: 'network', overlay: 0.35, autoDark: false });

    await act(async () => { root!.unmount(); });
    root = null;
    document.body.innerHTML = '';
    const again = await mount();
    expect(again.app().dataset.banner).toBe('on');
    expect(again.header().querySelector('.banner-art')!.getAttribute('data-preset')).toBe('network');
    expect(again.header().querySelector('.header-banner')!.getAttribute('data-banner-overlay')).toBe('0.35');
    await again.click(again.btn('보기 설정'));
    expect((again.modal().querySelector('input[name="banner-preset"][value="network"]') as HTMLInputElement).checked).toBe(true);
    expect((again.modal().querySelector('input[name="banner-overlay"][value="0.35"]') as HTMLInputElement).checked).toBe(true);
    const autoAgain = [...again.modal().querySelectorAll('label')].find((l) => (l.textContent ?? '').includes('다크에서 자동으로 어둡게'))!.querySelector('input') as HTMLInputElement;
    expect(autoAgain.checked).toBe(false);

    localStorage.setItem(VIEW_KEY, JSON.stringify({ theme: 'A', followSystem: 'yes', banner: { on: 'yes', preset: 'sequence', overlay: 0.2, autoDark: null } }));
    await act(async () => { root!.unmount(); });
    root = null;
    document.body.innerHTML = '';
    const broken = await mount();
    expect(broken.app().dataset.banner).toBe('off');
    expect(broken.app().dataset.appearance).toBe('light');
    expect(loadView(localStorage).followSystem).toBe(false);
    expect(loadView(localStorage).banner).toEqual({ on: false, preset: 'line', overlay: 0.15, autoDark: true });
  });

  it('AC5 AC9 AC10 patterns use tokens, print hides the banner, and the body loses 32px', () => {
    const art = readFileSync('src/ui/BannerArt.tsx', 'utf8');
    const bar = readFileSync('src/ui/header-bar.css', 'utf8');
    expect(art).not.toMatch(/\.(png|jpe?g|gif|webp)|url\(|#[0-9A-Fa-f]{3,8}/i);
    expect(bar).not.toMatch(/#[0-9A-Fa-f]{3,8}/);
    for (const match of art.matchAll(/(?:stroke|fill)Opacity=\{([0-9.]+)\}/g)) expect(Number(match[1])).toBeLessThanOrEqual(0.5);
    expect(bar).toMatch(/16px 16px/);
    expect(bar).toMatch(/80px 80px/);
    expect(bar).toContain('var(--accent-default)');
    expect(bar).toContain('var(--border-strong)');
    expect(bar).toContain('var(--accent-subtle)');
    expect(art).toContain('var(--level-workspace)');
    expect(art).toContain('var(--accent-default)');
    expect(art).toContain('var(--border-strong)');
    expect(bar).toMatch(/width:\s*320px/);
    expect(bar).toMatch(/linear-gradient\(90deg,\s*var\(--bg-titlebar\),\s*transparent\)/);
    expect(SIZE['header-banner-h'] - SIZE['titlebar-h']).toBe(32);
    const shell = readFileSync('src/ui/styles.css', 'utf8');
    expect(shell).toMatch(/\.app\[data-banner="on"\]\s*\{[^}]*grid-template-rows:\s*var\(--size-header-banner-h\)/);
    expect(bar).toMatch(/\.app > \.header \{[^}]*flex-wrap:\s*nowrap/);
    const print = readFileSync('src/ui/print-view.css', 'utf8');
    const media = print.slice(print.indexOf('@media print'));
    expect(media).toContain('.header');
    expect(media).toContain('display: none !important');
    let n = 0;
    for (const name of readdirSync('src/ui').filter((file) => file.endsWith('.css'))) {
      for (const line of readFileSync(`src/ui/${name}`, 'utf8').split('\n')) {
        if (/#[0-9A-Fa-f]{3,8}\b/.test(line)) n += 1;
      }
    }
    expect(n).toBe(37);
  });

  it('AC9 the print view has no banner', async () => {
    const u = await mount(1440);
    await u.click(u.btn('보기 설정'));
    await u.click([...u.modal().querySelectorAll('label')].find((l) => (l.textContent ?? '').includes('헤더 배너 보이기'))!.querySelector('input')!);
    await u.click(u.btn('닫기', u.modal()));
    expect(u.header().querySelector('.header-banner')).not.toBeNull();
    await u.click(u.btn('내보내기'));
    await u.click(u.btn('인쇄용 보기'));
    const view = u.el.querySelector('[aria-label="인쇄용 보기"]')!;
    expect(view.querySelector('.header-banner')).toBeNull();
    expect(view.querySelector('.banner-art')).toBeNull();
    expect(view.querySelector('.header')).toBeNull();
  });
});
