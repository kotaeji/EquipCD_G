// @vitest-environment jsdom
// Korean / English switch: the dictionary covers every key the screen uses, and the shell follows the switch.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error — a plain .mjs script without types
import { collectKeys } from '../scripts/i18n-keys.mjs';
import { storeProblemText } from '../src/storage/serverStore';
import { App } from '../src/ui/App';
import { LANG_KEY, LangProvider, currentLang, t } from '../src/ui/i18n';
import { EN } from '../src/ui/i18n-en';
import { AuthGate } from '../src/ui/server/AuthGate';
import { errorText } from '../src/ui/server/session';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(async () => {
  if (root) await act(async () => { root!.unmount(); });
  root = null;
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('dictionary', () => {
  const keys = collectKeys('src') as string[];

  it('has an English entry for every text passed to t(), and no entry that is never used', () => {
    expect(keys.length).toBeGreaterThan(200);
    expect(keys.filter((k) => !(k in EN))).toEqual([]);
    const refused = ['ws_readonly', 'ws_admin_only', 'ws_not_empty', 'too_large', 'auth', 'network', 'other'].map((code) => storeProblemText({ key: 'k', code }));
    expect(refused.filter((k) => !(k in EN))).toEqual([]);
    expect(Object.keys(EN).filter((k) => !keys.includes(k) && !refused.includes(k))).toEqual([]);
  });

  it('keeps the same {placeholders} on both sides', () => {
    const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const [ko, en] of Object.entries(EN)) expect(holes(en), ko).toEqual(holes(ko));
  });

  it('has no empty translation and none that is still Korean', () => {
    for (const [ko, en] of Object.entries(EN)) {
      expect(en.trim().length, ko).toBeGreaterThan(0);
      expect(/[가-힣]/.test(en), ko).toBe(false);
    }
  });
});

async function mount(initial?: 'ko' | 'en', child = <App />) {
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('no server'); }));
  const el = document.createElement('div');
  document.body.appendChild(el);
  root = createRoot(el);
  await act(async () => { root!.render(<LangProvider initial={initial}><AuthGate>{child}</AuthGate></LangProvider>); });
  for (let i = 0; i < 3; i += 1) await act(async () => { await Promise.resolve(); });
  const click = async (node: Element | null | undefined) => {
    if (!node) throw new Error('missing control');
    await act(async () => { node.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  };
  const sb = (key: string) => el.querySelector(`.explorer [data-sb="${key}"]`) as HTMLElement;
  return { el, click, sb };
}

describe('switch', () => {
  it('t() gives Korean by default, English after a switch, and the Korean text when there is no entry', async () => {
    expect(t('홈')).toBe('홈');
    const u = await mount();
    expect(currentLang()).toBe('ko');
    await u.click(u.el.querySelector('.header .lang-button'));
    expect(currentLang()).toBe('en');
    expect(t('홈')).toBe('Home');
    expect(t('알림 {n}건', { n: 3 })).toBe('Notifications: 3');
    expect(t('사전에 없는 글')).toBe('사전에 없는 글');
    expect(errorText('bad_login')).toBe('Wrong user ID or password.');
    expect(errorText('locked', 12)).toBe('Too many tries. Try again in 12 seconds.');
  });

  it('the shell follows the switch and the choice is kept in this browser', async () => {
    const u = await mount();
    const button = () => u.el.querySelector('.header .lang-button') as HTMLButtonElement;
    expect(button().getAttribute('data-lang')).toBe('ko');
    expect(button().querySelector('b.on')!.textContent).toBe('한');
    expect(u.sb('home').textContent).toBe('홈');
    await u.click(button());
    expect(button().getAttribute('data-lang')).toBe('en');
    expect(button().querySelector('b.on')!.textContent).toBe('EN');
    expect(document.documentElement.lang).toBe('en');
    expect(localStorage.getItem(LANG_KEY)).toBe('en');
    expect(['home', 'projects', 'explore', 'bundle', 'status', 'workspaces'].map((k) => u.sb(k).textContent!.replace(/\d+$/, ''))).toEqual(['Home', 'Projects', 'Explore', 'File bundle', 'Status', 'Workspace settings']);
    expect(u.sb('home').getAttribute('aria-label')).toBe('Home');
    expect(u.el.querySelector('.header [data-help-toggle]')!.getAttribute('aria-label')).toBe('Help');
    expect(u.el.querySelector('.header .subtitle')!.textContent).toContain('Logic simulation');
    expect(u.el.querySelector('.workbar .save-chip')!.textContent).toBe('● Not saved');
    await u.click(u.sb('status'));
    const page = u.el.querySelector('[data-shell-page="status"]')!;
    expect(page.querySelector('h1')!.textContent).toBe('Status');
    expect(page.textContent).toContain('Opened without a server.');
    expect(page.textContent).toContain('Projects are saved in this browser.');
    await u.click(button());
    expect(u.sb('home').textContent).toBe('홈');
    expect(localStorage.getItem(LANG_KEY)).toBe('ko');
    expect(document.documentElement.lang).toBe('ko');
  });

  it('opens in the language chosen last time', async () => {
    localStorage.setItem(LANG_KEY, 'en');
    const u = await mount();
    expect(u.sb('home').textContent).toBe('Home');
    expect(u.el.querySelector('.header .lang-button')!.getAttribute('aria-label')).toContain('English');
  });

  it('the sign-in page has the switch too', async () => {
    const json = (data: unknown) => new Response(JSON.stringify(data), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const el = document.createElement('div');
    document.body.appendChild(el);
    root = createRoot(el);
    vi.stubGlobal('fetch', vi.fn(async () => json({ ok: true, server: true, version: '0.1.0', authOn: true, setupNeeded: false, signupMode: 'approval', user: null })));
    await act(async () => { root!.render(<LangProvider><AuthGate><div /></AuthGate></LangProvider>); });
    for (let i = 0; i < 3; i += 1) await act(async () => { await Promise.resolve(); });
    const card = () => el.querySelector('[data-auth-card="login"]')!;
    expect(card().querySelector('.auth-submit')!.textContent).toBe('로그인');
    await act(async () => { el.querySelector<HTMLElement>('.auth-titlebar .lang-button')!.click(); });
    expect(card().querySelector('.auth-submit')!.textContent).toBe('Sign in');
    expect(card().getAttribute('aria-label')).toBe('Sign in');
    expect(card().textContent).toContain('Keep me signed in (14 days)');
    expect(card().textContent).toContain('No account yet?');
  });
});
