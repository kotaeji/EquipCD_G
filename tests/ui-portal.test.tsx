// @vitest-environment jsdom
// Workspace requests, admin settings tabs (users, workspace requests, mail), the bell, and server status.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ServerKV, type StoreSnapshot } from '../src/storage/serverStore';
import { App } from '../src/ui/App';
import { AuthGate } from '../src/ui/server/AuthGate';
import type { ServerUser } from '../src/ui/server/session';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const KIM: ServerUser = { id: 2, username: 'kim', displayName: 'Kim', role: 'user', email: 'kim@example.com', team: '', lang: '' };
const ADMIN: ServerUser = { ...KIM, id: 1, username: 'admin', displayName: '관리자', role: 'admin', email: 'boss@example.com' };

interface Req { id: number; name: string; purpose: string; status: string; note: string; workspaceId: string; createdAt: string; decidedAt: string; user: string; userName: string }
interface Fake {
  requests: Req[];
  pendingSignups: number;
  mail: Record<string, unknown>;
  mailFails: boolean;
  owners: Record<string, string>;
  calls: { path: string; body: unknown }[];
}

function fakeApi(user: ServerUser, init: Partial<Fake> = {}): Fake {
  const s: Fake = {
    requests: [], pendingSignups: 0, mailFails: false, owners: { 'ws-default': '' }, calls: [],
    mail: { host: '', port: 25, security: 'none', user: '', password: '', sender: 'aurora-cd@localhost', admins: '', baseUrl: '' }, ...init,
  };
  const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  const isAdmin = user.role === 'admin';
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, opt: RequestInit = {}) => {
    const path = String(input);
    const body = opt.body ? JSON.parse(String(opt.body)) : undefined;
    if (opt.method === 'POST') s.calls.push({ path, body });
    const pending = s.requests.filter((r) => r.status === 'pending').length;
    if (path === '/api/admin/todo') return isAdmin ? json({ ok: true, signup: s.pendingSignups, workspaces: pending }) : json({ ok: false, error: 'admin' }, 403);
    if (path === '/api/workspaces/requests' && !opt.method) return json({ ok: true, requests: isAdmin ? s.requests : s.requests.filter((r) => r.user === user.username) });
    if (path === '/api/workspaces/requests') {
      if (s.requests.some((r) => r.name === body.name && r.status === 'pending')) return json({ ok: false, error: 'already_requested' }, 409);
      const r: Req = { id: s.requests.length + 1, name: body.name, purpose: body.purpose, status: 'pending', note: '', workspaceId: '', createdAt: '2026-12-11T10:00:00', decidedAt: '', user: user.username, userName: user.displayName };
      s.requests.unshift(r);
      return json({ ok: true, request: r });
    }
    const decide = /^\/api\/admin\/workspaces\/requests\/(\d+)$/.exec(path);
    if (decide) {
      const r = s.requests.find((x) => x.id === Number(decide[1]))!;
      r.status = body.decision === 'approve' ? 'approved' : 'rejected';
      r.note = body.note;
      if (body.decision === 'approve') { r.workspaceId = 'ws-new'; s.owners['ws-new'] = r.user; }
      return json({ ok: true, request: r });
    }
    const owner = /^\/api\/admin\/workspaces\/([\w-]+)\/owner$/.exec(path);
    if (owner) {
      if (body.username === 'ghost') return json({ ok: false, error: 'no_user' }, 404);
      s.owners[owner[1]] = body.username;
      return json({ ok: true, owner: body.username });
    }
    if (path === '/api/status') return json({ ok: true, workspaces: Object.keys(s.owners).length, projects: 3, users: 4, ...(isAdmin ? { pendingSignups: s.pendingSignups, pendingRequests: pending } : {}),
      recent: [{ id: 'p1', name: '라인 A', savedAt: '2026-12-11T09:00:00', by: 'kim' }],
      byWorkspace: Object.entries(s.owners).map(([id, o]) => ({ id, name: id === 'ws-default' ? '기본 Workspace' : '장비SW', owner: o, projects: id === 'ws-default' ? 3 : 0 })) });
    if (path === '/api/admin/users') return json({ ok: true, users: [{ ...ADMIN, status: 'active', disabled: false, createdAt: '', lastLogin: '' }], signup: { mode: 'approval', domains: '' } });
    if (path === '/api/admin/mail' && !opt.method) return json({ ok: true, mail: s.mail, recent: [{ id: 1, to: 'boss@example.com', subject: '[Aurora Concept Designer] 가입 신청 — kim', status: 'skipped', tries: 0, error: '', createdAt: '2026-12-11T08:00:00', sentAt: '' }], admins: ['boss@example.com'] });
    if (path === '/api/admin/mail') { s.mail = { ...body, password: body.password ? '********' : '' }; return json({ ok: true, mail: s.mail }); }
    if (path === '/api/admin/mail/test') return s.mailFails ? json({ ok: false, error: 'mail_failed', detail: 'ConnectionError: no route' }, 502) : json({ ok: true, to: body.to || user.email });
    return json({ ok: false, error: 'not_found' }, 404);
  }));
  return s;
}

const SNAPSHOT: StoreSnapshot = {
  registry: { formatVersion: 1, activeId: 'ws-default', workspaces: [{ id: 'ws-default', name: '기본 Workspace', createdAt: '', updatedAt: '', projectIds: [] }] },
  access: { 'ws-default': { owner: '', ownerName: '', writable: true } }, index: [], projects: {}, user: {},
};

let root: Root | null = null;
afterEach(async () => {
  if (root) await act(async () => { root!.unmount(); });
  root = null;
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

async function mount(user: ServerUser, init: Partial<Fake> = {}) {
  const fake = fakeApi(user, init);
  const kv = new ServerKV(SNAPSHOT, async () => ({ ok: true }));
  const el = document.createElement('div');
  document.body.appendChild(el);
  root = createRoot(el);
  const info = { version: '0.1.0', authOn: true, setupNeeded: false, signupMode: 'approval' as const, user };
  await act(async () => { root!.render(<AuthGate probe={async () => info} openStore={async () => kv}><App /></AuthGate>); });
  const settle = async () => { for (let i = 0; i < 4; i += 1) await act(async () => { await Promise.resolve(); }); };
  await settle();
  const click = async (node: Element | null | undefined) => {
    if (!node) throw new Error('missing control');
    await act(async () => { node.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    await settle();
  };
  const type = async (input: Element | null, value: string) => {
    if (!input) throw new Error('missing input');
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => { set.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); });
  };
  const submit = async (form: Element | null) => {
    if (!form) throw new Error('missing form');
    await act(async () => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    await settle();
  };
  const btn = (label: string, scope: ParentNode = el) => [...scope.querySelectorAll('button')].find((b) => (b.textContent ?? '').replace(/\s+/g, ' ').trim() === label || b.getAttribute('aria-label') === label) as HTMLButtonElement;
  const sb = (key: string) => el.querySelector(`.explorer [data-sb="${key}"]`) as HTMLButtonElement | null;
  return { el, fake, click, type, submit, btn, sb };
}

describe('workspace requests', () => {
  it('a user asks for a workspace on the settings page and sees the request wait', async () => {
    const u = await mount(KIM);
    await u.click(u.sb('workspaces'));
    const section = u.el.querySelector('[data-ws-requests]')!;
    expect(section.textContent).toContain('Workspace 는 관리자가 만듭니다');
    expect(u.btn('요청 보내기', section).disabled).toBe(true);
    await u.type(section.querySelector('input[name="ws-request-name"]'), '장비SW');
    await u.type(section.querySelector('input[name="ws-request-purpose"]'), '라인 설계');
    await u.submit(section.querySelector('form'));
    expect(u.fake.calls.pop()).toEqual({ path: '/api/workspaces/requests', body: { name: '장비SW', purpose: '라인 설계' } });
    expect(section.querySelector('[role=status]')!.textContent).toContain('요청을 보냈습니다');
    const row = section.querySelector('[data-ws-request]')!;
    expect(row.getAttribute('data-request-status')).toBe('pending');
    expect(row.textContent).toContain('승인 대기');
    await u.type(section.querySelector('input[name="ws-request-name"]'), '장비SW');
    await u.submit(section.querySelector('form'));
    expect(section.querySelector('[role=alert]')!.textContent).toContain('승인을 기다리고 있습니다');
  });

  it('the bell adds sign-ups and workspace requests, and each item opens the matching admin tab', async () => {
    const u = await mount(ADMIN, { pendingSignups: 2, requests: [{ id: 1, name: '장비SW', purpose: '라인', status: 'pending', note: '', workspaceId: '', createdAt: '', decidedAt: '', user: 'kim', userName: 'Kim' }] });
    expect(u.btn('알림 3건').querySelector('.bell-dot')!.textContent).toBe('3');
    expect(u.sb('admin')!.querySelector('[data-sb-badge]')!.textContent).toBe('3');
    await u.click(u.btn('알림 3건'));
    const menu = u.el.querySelector('[role=menu][aria-label="알림"]')!;
    expect([...menu.querySelectorAll('[role=menuitem]')].map((b) => b.getAttribute('data-bell'))).toEqual(['signup', 'workspaces']);
    await u.click(menu.querySelector('[data-bell="workspaces"]'));
    expect(u.el.querySelector('#admin-tab-workspaces')!.getAttribute('aria-selected')).toBe('true');
    await u.click(u.btn('알림 3건'));
    await u.click(u.el.querySelector('[role=menu][aria-label="알림"] [data-bell="signup"]'));
    expect(u.el.querySelector('#admin-tab-users')!.getAttribute('aria-selected')).toBe('true');
  });

  it('an admin approves a request with a note; the count under the bell drops', async () => {
    const u = await mount(ADMIN, { requests: [{ id: 1, name: '장비SW', purpose: '라인', status: 'pending', note: '', workspaceId: '', createdAt: '', decidedAt: '', user: 'kim', userName: 'Kim' }] });
    await u.click(u.sb('admin'));
    await u.click(u.el.querySelector('#admin-tab-workspaces'));
    const panel = u.el.querySelector('#admin-panel-workspaces')!;
    expect(panel.querySelector('[role=status]')!.textContent).toContain('승인 대기 1건');
    await u.type(panel.querySelector('input[aria-label="장비SW 메모"]'), '쓰세요');
    await u.click(u.btn('장비SW 승인', panel));
    expect(u.fake.calls.find((c) => c.path === '/api/admin/workspaces/requests/1')!.body).toEqual({ decision: 'approve', note: '쓰세요' });
    expect(panel.querySelector('[data-ws-request="1"]')!.getAttribute('data-request-status')).toBe('approved');
    expect(panel.textContent).toContain('소유자는 kim 입니다');
    expect(u.btn('알림')).toBeTruthy();
    expect(u.sb('admin')!.querySelector('[data-sb-badge]')).toBeNull();
    // the new workspace shows in the owner table, and its owner can be changed
    const ownerRow = panel.querySelector('[data-ws-owner-row="ws-new"]')!;
    expect((ownerRow.querySelector('input') as HTMLInputElement).value).toBe('kim');
    expect(u.btn('장비SW 소유자 저장', ownerRow).disabled).toBe(true);
    await u.type(ownerRow.querySelector('input'), 'ghost');
    await u.click(u.btn('장비SW 소유자 저장', ownerRow));
    expect(panel.textContent).toContain('그 아이디의 사용자가 없습니다');
    await u.type(ownerRow.querySelector('input'), '');
    await u.click(u.btn('장비SW 소유자 저장', ownerRow));
    expect(u.fake.owners['ws-new']).toBe('');
  });

  it('a request that arrives while admin settings is open shows when the tab is opened', async () => {
    const u = await mount(ADMIN);
    await u.click(u.sb('admin'));
    expect(u.el.querySelector('#admin-tab-users')!.getAttribute('aria-selected')).toBe('true');
    u.fake.requests.push({ id: 1, name: '장비SW', purpose: '', status: 'pending', note: '', workspaceId: '', createdAt: '', decidedAt: '', user: 'kim', userName: 'Kim' });
    await u.click(u.btn('알림'));
    await u.click(u.el.querySelector('[role=menu][aria-label="알림"] [data-bell="workspaces"]'));
    const panel = u.el.querySelector('#admin-panel-workspaces')!;
    expect(panel.querySelector('[data-ws-request="1"]')).not.toBeNull();
    expect(panel.querySelector('[role=status]')!.textContent).toContain('승인 대기 1건');
  });

  it('an admin sees waiting requests on the settings page but no request form', async () => {
    const u = await mount(ADMIN, { requests: [{ id: 1, name: '장비SW', purpose: '', status: 'pending', note: '', workspaceId: '', createdAt: '', decidedAt: '', user: 'kim', userName: 'Kim' }] });
    await u.click(u.sb('workspaces'));
    const section = u.el.querySelector('[data-ws-requests]')!;
    expect(section.querySelector('form')).toBeNull();
    expect(section.querySelector('[data-ws-request]')!.textContent).toContain('Kim (kim)');
  });
});

describe('admin mail settings', () => {
  it('loads, saves and tests the mail settings and lists recent mail', async () => {
    const u = await mount(ADMIN);
    await u.click(u.sb('admin'));
    await u.click(u.el.querySelector('#admin-tab-mail'));
    const panel = u.el.querySelector('#admin-panel-mail')!;
    expect(panel.querySelector('[data-mail-admins]')!.textContent).toContain('boss@example.com');
    expect(panel.querySelector('[data-mail-status="skipped"]')!.textContent).toContain('보내지 않음 (설정 없음)');
    await u.type(panel.querySelector('input[name="mail-host"]'), 'smtp.example.com');
    await u.type(panel.querySelector('input[name="mail-password"]'), 'secret-pw');
    await u.submit(panel.querySelector('form'));
    const saved = u.fake.calls.find((c) => c.path === '/api/admin/mail')!.body as Record<string, unknown>;
    expect(saved.host).toBe('smtp.example.com');
    expect(saved.password).toBe('secret-pw');
    expect((panel.querySelector('input[name="mail-password"]') as HTMLInputElement).value).toBe('********');
    expect(panel.textContent).toContain('메일 설정을 저장했습니다.');
    await u.click(u.btn('테스트 메일 보내기', panel));
    expect(panel.textContent).toContain('테스트 메일을 보냈습니다 — boss@example.com');
    u.fake.mailFails = true;
    await u.click(u.btn('테스트 메일 보내기', panel));
    expect(panel.querySelector('[role=alert]')!.textContent).toContain('보내지 못했습니다 — ConnectionError: no route');
  });
});

describe('server status', () => {
  it('shows server-wide numbers; waiting counts only for an admin', async () => {
    const kim = await mount(KIM);
    await kim.click(kim.sb('status'));
    const stat = (el: Element, key: string) => el.querySelector(`[data-stat="${key}"] b`)?.textContent ?? null;
    expect(stat(kim.el, 'server-projects')).toBe('3');
    expect(stat(kim.el, 'server-users')).toBe('4');
    expect(stat(kim.el, 'server-signups')).toBeNull();
    expect(kim.el.querySelector('[data-server-status]')!.textContent).toContain('라인 A');
    await act(async () => { root!.unmount(); });
    root = null;
    document.body.innerHTML = '';
    const admin = await mount(ADMIN, { pendingSignups: 2 });
    await admin.click(admin.sb('status'));
    expect(stat(admin.el, 'server-signups')).toBe('2');
    expect(stat(admin.el, 'server-requests')).toBe('0');
  });
});
