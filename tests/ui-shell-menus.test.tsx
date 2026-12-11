// @vitest-environment jsdom
// Shell that follows Software Genome: workspace switcher, sidebar menus, shell pages, title-bar theme and bell.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as W from '../src/storage/workspaces';
import { App } from '../src/ui/App';
import { AuthGate } from '../src/ui/server/AuthGate';
import type { ServerUser } from '../src/ui/server/session';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(async () => {
  if (root) await act(async () => { root!.unmount(); });
  root = null;
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

const ADMIN: ServerUser = { id: 1, username: 'admin', displayName: '관리자', role: 'admin', email: '', team: '', lang: '' };

/** Stand-in server. `user` signs that user in; `pending` is the number of sign-ups that wait. */
function fakeServer(user: ServerUser | null, pending = 0) {
  const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const path = String(input);
    if (!user) throw new TypeError('no server');
    if (path === '/api/session') return json({ ok: true, server: true, version: '0.1.0', authOn: true, setupNeeded: false, signupMode: 'approval', user });
    if (path === '/api/admin/todo') return user.role === 'admin' ? json({ ok: true, signup: pending }) : json({ ok: false, error: 'admin' }, 403);
    if (path === '/api/admin/users') return json({ ok: true, users: [{ ...ADMIN, status: 'active', disabled: false, createdAt: '', lastLogin: '' }, ...Array.from({ length: pending }, (_, i) => ({ ...ADMIN, id: 10 + i, username: `u${i}`, displayName: `U${i}`, role: 'user', status: 'pending', disabled: false, createdAt: '', lastLogin: '' }))], signup: { mode: 'approval', domains: '' } });
    return json({ ok: false, error: 'not_found' }, 404);
  }));
}

async function mount(user: ServerUser | null = null, pending = 0) {
  fakeServer(user, pending);
  const el = document.createElement('div');
  document.body.appendChild(el);
  root = createRoot(el);
  await act(async () => { root!.render(<AuthGate><App /></AuthGate>); });
  for (let i = 0; i < 3; i += 1) await act(async () => { await Promise.resolve(); });
  const click = async (node: Element | null | undefined) => {
    if (!node) throw new Error('missing control');
    await act(async () => { node.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    await act(async () => { await Promise.resolve(); });
  };
  const btn = (label: string, scope: ParentNode = el) => [...scope.querySelectorAll('button')].find((b) => (b.textContent ?? '').replace(/\s+/g, ' ').trim() === label || b.getAttribute('aria-label') === label) as HTMLButtonElement;
  const side = () => el.querySelector('.explorer') as HTMLElement;
  const sb = (key: string) => side().querySelector(`[data-sb="${key}"]`) as HTMLButtonElement | null;
  const page = () => el.querySelector('[data-shell-page]')?.getAttribute('data-shell-page') ?? null;
  return { el, click, btn, side, sb, page };
}

describe('shell that follows Software Genome', () => {
  it('sidebar order: switcher, search, workspace menus, projects, then the bottom menu without admin settings when standalone', async () => {
    const u = await mount();
    const keys = [...u.side().querySelectorAll('[data-sb]')].map((n) => n.getAttribute('data-sb'));
    expect(keys).toEqual(['workspace', 'search', 'home', 'projects', 'explore', 'bundle', 'steps', 'tree', 'bottom', 'status', 'workspaces']);
    expect(u.sb('projects')!.textContent).toContain('프로젝트');
    expect(u.sb('projects')!.querySelector('.sb-count')!.textContent).toBe('1');
    for (const key of ['home', 'projects', 'explore', 'bundle', 'status', 'workspaces']) {
      expect(u.sb(key)!.getAttribute('aria-label'), key).toBeTruthy();
      expect(u.sb(key)!.getAttribute('title'), key).toBeTruthy();
    }
    expect(u.side().querySelector('.theme-toggle')).toBeNull();
  });

  it('홈 shows the start view and 프로젝트 shows only the project list; both mark the current page', async () => {
    const u = await mount();
    expect(u.sb('home')!.getAttribute('aria-current')).toBe('page');
    expect(u.el.querySelector('.home-main')!.getAttribute('data-home-tab')).toBe('start');
    expect(u.el.querySelector('[data-sample-gallery]')).not.toBeNull();
    await u.click(u.sb('projects'));
    expect(u.sb('projects')!.getAttribute('aria-current')).toBe('page');
    expect(u.sb('home')!.getAttribute('aria-current')).toBeNull();
    expect(u.el.querySelector('.home-main')!.getAttribute('data-home-tab')).toBe('projects');
    expect(u.el.querySelector('[data-sample-gallery]')).toBeNull();
    expect(u.el.querySelector('[data-tour-start]')).toBeNull();
    expect(u.el.querySelector('[data-home-projects]')).not.toBeNull();
    await u.click(u.sb('home'));
    expect(u.el.querySelector('[data-sample-gallery]')).not.toBeNull();
  });

  it('the workspace menu lists every workspace with a check on the current one and switches on a pick', async () => {
    const u = await mount();
    // Save first: a tab with unsaved edits blocks the switch.
    await u.click(u.el.querySelector('[data-jump="save"]'));
    // Make a second workspace on the settings page.
    await u.click(u.sb('workspaces'));
    await u.click(u.btn('+ 새 Workspace'));
    const nameDialog = [...u.el.querySelectorAll<HTMLElement>('[role=dialog]')].find((d) => d.querySelector('input'))!;
    const input = nameDialog.querySelector('input') as HTMLInputElement;
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '라인 B'); input.dispatchEvent(new Event('input', { bubbles: true })); });
    await u.click([...nameDialog.querySelectorAll('button')].find((b) => !['취소', '닫기'].includes((b.textContent ?? '').trim()) && !b.hasAttribute('aria-label')));
    await u.click(u.sb('workspace'));
    const menu = u.side().querySelector('[role=menu][aria-label="Workspace"]')!;
    const items = [...menu.querySelectorAll<HTMLButtonElement>('[role=menuitemradio]')];
    expect(items.map((b) => [b.querySelector('.grow')!.textContent, b.getAttribute('aria-checked')])).toEqual([['기본 Workspace', 'true'], ['라인 B', 'false']]);
    await u.click(items[1]);
    expect(u.side().querySelector('[role=menu][aria-label="Workspace"]')).toBeNull();
    expect(u.sb('workspace')!.querySelector('.sb-ws-name')!.textContent).toBe('라인 B');
    expect(JSON.parse(localStorage.getItem(W.WS_KEY)!).activeId).not.toBe(W.DEFAULT_WS_ID);
  });

  it('Escape closes the workspace menu and returns focus to the row', async () => {
    const u = await mount();
    const row = u.sb('workspace')!;
    await u.click(row);
    expect(row.getAttribute('aria-expanded')).toBe('true');
    await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(row.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(row);
  });

  it('현황 shows counts for this browser, and a step press leaves the page', async () => {
    const u = await mount();
    await u.click(u.sb('status'));
    expect(u.page()).toBe('status');
    expect(u.sb('status')!.getAttribute('aria-current')).toBe('page');
    const value = (key: string) => u.el.querySelector(`[data-stat="${key}"] b`)!.textContent;
    expect(value('workspaces')).toBe('1');
    expect(value('projects')).toBe('1');
    expect(value('open')).toBe('1');
    expect(value('units')).toBe('5');
    expect(value('devices')).toBe('10');
    expect(u.el.querySelector('[data-stat="users"]')).toBeNull();
    expect(u.el.querySelector('[data-stat-where]')!.textContent).toContain('서버 없이 열림');
    expect(u.el.querySelector('.stepper [aria-current="step"]')).toBeNull();
    await u.click(u.el.querySelector('.stepper [data-stepid="canvas"] .st-go'));
    expect(u.page()).toBeNull();
    expect(u.el.querySelector('.app')!.getAttribute('data-step')).toBe('canvas');
  });

  it('title bar: language, theme, help, then view settings when standalone; the bell and avatar replace the gear when signed in', async () => {
    const standalone = await mount();
    const labels = (el: Element) => [...el.querySelectorAll('.header .header-tools button')].map((b) => (b.getAttribute('aria-label') ?? '').replace(/^언어:.*/, '언어').replace(/^화면 테마:.*/, '화면 테마').replace(/^계정 메뉴.*/, '계정 메뉴'));
    expect(labels(standalone.el)).toEqual(['언어', '화면 테마', '도움말', '보기 설정']);
    expect(standalone.sb('admin')).toBeNull();
    await act(async () => { root!.unmount(); });
    root = null;
    document.body.innerHTML = '';
    const signed = await mount(ADMIN, 2);
    expect(labels(signed.el)).toEqual(['언어', '화면 테마', '도움말', '알림 2건', '계정 메뉴']);
    expect(signed.sb('admin')!.textContent).toContain('관리자 설정');
  });

  it('the bell lists waiting sign-ups for an admin and opens admin settings', async () => {
    const u = await mount(ADMIN, 2);
    const bell = u.btn('알림 2건');
    expect(bell.querySelector('.bell-dot')!.textContent).toBe('2');
    await u.click(bell);
    const menu = u.el.querySelector('[role=menu][aria-label="알림"]')!;
    expect(menu.textContent).toContain('가입 신청');
    await u.click(menu.querySelector('[role=menuitem]'));
    expect(u.page()).toBe('admin');
    expect(u.el.querySelectorAll('[data-user-status="pending"]').length).toBe(2);
    expect(u.sb('admin')!.getAttribute('aria-current')).toBe('page');
  });

  it('a signed-in user who is not an admin sees an empty bell and no admin menu', async () => {
    const u = await mount({ ...ADMIN, id: 2, username: 'kim', displayName: 'Kim', role: 'user' });
    expect(u.sb('admin')).toBeNull();
    await u.click(u.btn('알림'));
    expect(u.el.querySelector('[role=menu][aria-label="알림"]')!.textContent).toContain('새 알림이 없습니다');
    await u.click(u.el.querySelector('.account-avatar'));
    expect([...u.el.querySelectorAll('[role=menu][aria-label="계정 메뉴"] [role=menuitem]')].map((b) => b.textContent)).toEqual(['내 계정', '보기 설정', '로그아웃']);
  });

  it('보기 설정 in the account menu opens the same dialog as the gear', async () => {
    const u = await mount(ADMIN);
    await u.click(u.el.querySelector('.account-avatar'));
    await u.click(u.btn('보기 설정', u.el.querySelector('[role=menu][aria-label="계정 메뉴"]')!));
    expect(document.querySelector('[role="alertdialog"][aria-label="보기 설정"]')).not.toBeNull();
  });
});
