// @vitest-environment jsdom
// Sign-in gate against a stand-in for the Aurora CD server API.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/ui/App';
import { AuthGate } from '../src/ui/server/AuthGate';
import { errorText, fetchServerInfo, useServerSession, type ServerUser } from '../src/ui/server/session';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ADMIN: ServerUser = { id: 1, username: 'admin', displayName: '관리자', role: 'admin', email: '', team: '', lang: '' };

interface Fake { users: Record<string, { password: string; user: ServerUser; status: 'active' | 'pending' }>; signedIn: string | null; signupMode: 'approval' | 'open' | 'closed'; calls: { path: string; method: string; headers: Record<string, string>; body: unknown }[]; down?: boolean }

function fakeServer(init: Partial<Fake> = {}): Fake {
  const s: Fake = { users: {}, signedIn: null, signupMode: 'approval', calls: [], ...init };
  const json = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, opt: RequestInit = {}) => {
    const path = String(input);
    const method = opt.method ?? 'GET';
    const body = opt.body ? JSON.parse(String(opt.body)) : undefined;
    s.calls.push({ path, method, headers: (opt.headers ?? {}) as Record<string, string>, body });
    if (s.down) throw new TypeError('network');
    const me = s.signedIn ? s.users[s.signedIn].user : null;
    if (path === '/api/session') return json(200, { ok: true, server: true, version: '0.1.0', authOn: true, setupNeeded: Object.keys(s.users).length === 0, signupMode: s.signupMode, user: me });
    if (path === '/api/setup') {
      if (body.password.length < 8) return json(400, { ok: false, error: 'short_password' });
      s.users[body.username] = { password: body.password, status: 'active', user: { ...ADMIN, username: body.username, displayName: body.displayName || body.username } };
      s.signedIn = body.username;
      return json(200, { ok: true, user: s.users[body.username].user });
    }
    if (path === '/api/login') {
      const u = s.users[body.username];
      if (!u || u.password !== body.password) return json(401, { ok: false, error: 'bad_login' });
      if (u.status === 'pending') return json(401, { ok: false, error: 'pending' });
      s.signedIn = body.username;
      return json(200, { ok: true, user: u.user });
    }
    if (path === '/api/logout') { s.signedIn = null; return json(200, { ok: true }); }
    if (path === '/api/signup') {
      if (s.users[body.username]) return json(409, { ok: false, error: 'username_taken' });
      const status = s.signupMode === 'open' ? 'active' : 'pending';
      s.users[body.username] = { password: body.password, status, user: { id: 9, username: body.username, displayName: body.displayName || body.username, role: 'user', email: body.email, team: body.team, lang: '' } };
      return json(200, { ok: true, status });
    }
    if (path === '/api/admin/users') return json(200, { ok: true, users: Object.values(s.users).map((u) => ({ ...u.user, status: u.status, disabled: false, createdAt: '', lastLogin: '' })), signup: { mode: s.signupMode, domains: '' } });
    if (path.startsWith('/api/admin/users/')) {
      const target = Object.values(s.users).find((u) => String(u.user.id) === path.split('/').pop());
      if (target && body.status === 'active') target.status = 'active';
      return json(200, { ok: true });
    }
    return json(404, { ok: false, error: 'not_found' });
  }));
  return s;
}

let root: Root | null = null;
afterEach(async () => {
  if (root) await act(async () => { root!.unmount(); });
  root = null;
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

function Who() {
  const s = useServerSession();
  return <div data-who={s.user?.username ?? ''} data-server={String(s.server)}><button type="button" onClick={() => void s.logout()}>나가기</button></div>;
}

async function mount(child = <Who />) {
  const el = document.createElement('div');
  document.body.appendChild(el);
  root = createRoot(el);
  await act(async () => { root!.render(<AuthGate>{child}</AuthGate>); });
  await act(async () => { await Promise.resolve(); });
  const type = async (name: string, value: string) => {
    const input = el.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => { set.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); });
  };
  const submit = async () => {
    await act(async () => { el.querySelector('form.auth-card')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    await act(async () => { await Promise.resolve(); });
  };
  const click = async (node: Element | null | undefined) => {
    if (!node) throw new Error('missing control');
    await act(async () => { node.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    await act(async () => { await Promise.resolve(); });
  };
  const btn = (label: string, scope: ParentNode = document) => [...scope.querySelectorAll('button')].find((b) => (b.textContent ?? '').trim() === label || b.getAttribute('aria-label') === label);
  const card = () => el.querySelector('[data-auth-card]')?.getAttribute('data-auth-card') ?? null;
  return { el, type, submit, click, btn, card };
}

describe('sign-in gate', () => {
  it('runs standalone when no server answers: children render and there is no sign-in', async () => {
    fakeServer({ down: true });
    const u = await mount();
    expect(u.card()).toBeNull();
    expect(u.el.querySelector('[data-server]')!.getAttribute('data-server')).toBe('false');
  });

  it('treats a reply that is not the Aurora CD server as standalone', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html></html>', { status: 200, headers: { 'Content-Type': 'text/html' } })));
    expect(await fetchServerInfo()).toBeNull();
    const u = await mount();
    expect(u.card()).toBeNull();
  });

  it('first run asks for the admin account, then lets the admin in', async () => {
    const s = fakeServer();
    const u = await mount();
    expect(u.card()).toBe('setup');
    await u.type('username', 'admin');
    await u.type('displayName', '관리자');
    await u.type('password', 'short');
    await u.type('again', 'short');
    await u.submit();
    expect(u.el.querySelector('[role=alert]')!.textContent).toBe(errorText('short_password'));
    await u.type('password', 'adminpass1');
    await u.type('again', 'adminpass1');
    await u.submit();
    expect(u.card()).toBeNull();
    expect(u.el.querySelector('[data-who]')!.getAttribute('data-who')).toBe('admin');
    expect(s.calls.find((c) => c.path === '/api/setup' && c.method === 'POST')!.headers['X-Aurora-Request']).toBe('1');
  });

  it('keeps the submit button off while the two passwords differ', async () => {
    fakeServer();
    const u = await mount();
    await u.type('username', 'admin');
    await u.type('password', 'adminpass1');
    await u.type('again', 'adminpass2');
    expect((u.el.querySelector('.auth-submit') as HTMLButtonElement).disabled).toBe(true);
    expect(u.el.querySelector('[role=alert]')!.textContent).toContain('비밀번호 확인이 다릅니다');
  });

  it('signs in, shows who is signed in, and signs out back to the sign-in card', async () => {
    fakeServer({ users: { admin: { password: 'adminpass1', status: 'active', user: ADMIN } } });
    const u = await mount();
    expect(u.card()).toBe('login');
    expect(u.el.querySelector('[data-who]')).toBeNull();
    await u.type('username', 'admin');
    await u.type('password', 'nope');
    await u.submit();
    expect(u.el.querySelector('[role=alert]')!.textContent).toBe(errorText('bad_login'));
    await u.type('password', 'adminpass1');
    await u.submit();
    expect(u.el.querySelector('[data-who]')!.getAttribute('data-who')).toBe('admin');
    await u.click(u.btn('나가기'));
    expect(u.card()).toBe('login');
  });

  it('sign-up in approval mode returns to sign-in with a waiting note, and sign-in says pending', async () => {
    fakeServer({ users: { admin: { password: 'adminpass1', status: 'active', user: ADMIN } } });
    const u = await mount();
    await u.click(u.btn('가입'));
    expect(u.card()).toBe('signup');
    await u.type('username', 'kim');
    await u.type('email', 'kim@example.com');
    await u.type('password', 'password1');
    await u.type('again', 'password1');
    await u.submit();
    expect(u.card()).toBe('login');
    expect(u.el.querySelector('.auth-note')!.textContent).toContain('관리자가 승인하면');
    await u.type('username', 'kim');
    await u.type('password', 'password1');
    await u.submit();
    expect(u.el.querySelector('[role=alert]')!.textContent).toBe(errorText('pending'));
  });

  it('hides sign-up when the server takes no sign-ups', async () => {
    fakeServer({ signupMode: 'closed', users: { admin: { password: 'adminpass1', status: 'active', user: ADMIN } } });
    const u = await mount();
    expect(u.card()).toBe('login');
    expect(u.btn('가입')).toBeUndefined();
  });

  it('the app shows the account menu when signed in: my account, view settings, admin settings for an admin, sign out', async () => {
    const s = fakeServer({ signedIn: 'admin', users: { admin: { password: 'adminpass1', status: 'active', user: ADMIN }, kim: { password: 'password1', status: 'pending', user: { ...ADMIN, id: 9, username: 'kim', displayName: 'Kim', role: 'user' } } } });
    const u = await mount(<App />);
    const avatar = u.el.querySelector('.header .account-avatar') as HTMLButtonElement;
    expect(avatar.textContent).toBe('관');
    expect(avatar.getAttribute('aria-label')).toContain('관리자');
    await u.click(avatar);
    const menu = u.el.querySelector('[role=menu][aria-label="계정 메뉴"]')!;
    expect([...menu.querySelectorAll('[role=menuitem]')].map((b) => b.textContent)).toEqual(['내 계정', '보기 설정', '관리자 설정', '로그아웃']);
    await u.click(u.btn('관리자 설정', menu));
    const dialog = u.el.querySelector('[data-shell-page="admin"]')!;
    expect(dialog.querySelector('[data-user="kim"]')!.getAttribute('data-user-status')).toBe('pending');
    await u.click(u.btn('kim 승인', dialog));
    expect(s.users.kim.status).toBe('active');
    expect(document.querySelector('[data-user="kim"]')!.getAttribute('data-user-status')).toBe('active');
    expect(u.el.querySelector('[data-sb="admin"]')!.getAttribute('aria-current')).toBe('page');
    await u.click(u.btn('닫기', u.el.querySelector('[data-shell-page="admin"]')!));
    await u.click(u.el.querySelector('.header .account-avatar'));
    await u.click(u.btn('로그아웃', u.el.querySelector('[role=menu][aria-label="계정 메뉴"]')!));
    expect(u.card()).toBe('login');
    expect(u.el.querySelector('.app')).toBeNull();
  });

  it('standalone app has no account menu', async () => {
    fakeServer({ down: true });
    const u = await mount(<App />);
    expect(u.el.querySelector('.app')).not.toBeNull();
    expect(u.el.querySelector('.account-avatar')).toBeNull();
  });
});
