// @vitest-environment jsdom
// Feedback board: list, write, heart, open, reply, admin status, delete, and where it sits in the shell.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ServerKV, type StoreSnapshot } from '../src/storage/serverStore';
import { App } from '../src/ui/App';
import { AuthGate } from '../src/ui/server/AuthGate';
import type { ServerUser } from '../src/ui/server/session';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const KIM: ServerUser = { id: 2, username: 'kim', displayName: 'Kim', role: 'user', email: '', team: '', lang: '' };
const ADMIN: ServerUser = { ...KIM, id: 1, username: 'admin', displayName: '관리자', role: 'admin' };

interface P { id: number; kind: string; title: string; body: string; status: string; hearts: string[]; user: string; userName: string; comments: { id: number; body: string; kind: string; isAdmin: boolean; createdAt: string; user: string; userName: string }[] }
interface Fake { posts: P[]; calls: { path: string; body: unknown }[]; lastQuery: string }

function fakeApi(user: ServerUser, posts: P[] = []): Fake {
  const s: Fake = { posts, calls: [], lastQuery: '' };
  const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  const view = (p: P) => ({ id: p.id, kind: p.kind, title: p.title, body: p.body, status: p.status, hearts: p.hearts.length, comments: p.comments.filter((c) => c.kind === 'comment').length,
    createdAt: '2026-12-11T10:00:00', updatedAt: '', user: p.user, userName: p.userName, mine: p.user === user.username, hearted: p.hearts.includes(user.username) });
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, opt: RequestInit = {}) => {
    const url = String(input);
    const [path, query = ''] = url.split('?');
    const body = opt.body ? JSON.parse(String(opt.body)) : undefined;
    if (opt.method === 'POST') s.calls.push({ path, body });
    if (path === '/api/admin/todo') return user.role === 'admin' ? json({ ok: true, signup: 0, workspaces: 0, feedback: s.posts.filter((p) => p.status === 'open').length }) : json({ ok: false, error: 'admin' }, 403);
    if (path === '/api/feedback' && !opt.method) {
      s.lastQuery = query;
      const params = new URLSearchParams(query);
      let list = [...s.posts];
      if (params.get('status')) list = list.filter((p) => p.status === params.get('status'));
      if (params.get('mine')) list = list.filter((p) => p.user === user.username);
      list.sort((a, b) => (params.get('sort') === 'new' ? b.id - a.id : b.hearts.length - a.hearts.length || b.id - a.id));
      const counts = Object.fromEntries(['open', 'review', 'progress', 'done', 'hold', 'rejected'].map((k) => [k, s.posts.filter((p) => p.status === k).length]));
      return json({ ok: true, posts: list.map(view), counts });
    }
    if (path === '/api/feedback') {
      if (!String(body.title).trim()) return json({ ok: false, error: 'bad_title' }, 400);
      const p: P = { id: s.posts.length + 1, kind: body.kind, title: body.title, body: body.body, status: 'open', hearts: [], user: user.username, userName: user.displayName, comments: [] };
      s.posts.push(p);
      return json({ ok: true, post: view(p) });
    }
    const m = /^\/api\/feedback\/(\d+)(?:\/(\w+))?$/.exec(path);
    if (m) {
      const p = s.posts.find((x) => x.id === Number(m[1]));
      if (!p) return json({ ok: false, error: 'not_found' }, 404);
      if (!m[2]) return json({ ok: true, post: view(p), comments: p.comments, hearters: p.hearts });
      if (m[2] === 'heart') {
        const on = !p.hearts.includes(user.username);
        p.hearts = on ? [...p.hearts, user.username] : p.hearts.filter((h) => h !== user.username);
        return json({ ok: true, on, hearts: p.hearts.length });
      }
      if (m[2] === 'comment') { p.comments.push({ id: p.comments.length + 1, body: body.body, kind: 'comment', isAdmin: user.role === 'admin', createdAt: '2026-12-11T11:00:00', user: user.username, userName: user.displayName }); return json({ ok: true }); }
      if (m[2] === 'status') {
        if (user.role !== 'admin') return json({ ok: false, error: 'admin' }, 403);
        p.comments.push({ id: p.comments.length + 1, body: `상태: 접수 → 검토 중${body.note ? `\n\n${body.note}` : ''}`, kind: 'status', isAdmin: true, createdAt: '', user: user.username, userName: user.displayName });
        p.status = body.status;
        return json({ ok: true, status: body.status });
      }
      if (m[2] === 'delete') { s.posts = s.posts.filter((x) => x !== p); return json({ ok: true }); }
    }
    return json({ ok: false, error: 'not_found' }, 404);
  }));
  return s;
}

const SNAPSHOT: StoreSnapshot = {
  registry: { formatVersion: 1, activeId: 'ws-default', workspaces: [{ id: 'ws-default', name: '기본 Workspace', createdAt: '', updatedAt: '', projectIds: [] }] },
  access: { 'ws-default': { owner: '', ownerName: '', writable: true } }, index: [], projects: {}, user: {},
};
const post = (id: number, title: string, over: Partial<P> = {}): P => ({ id, kind: 'request', title, body: '', status: 'open', hearts: [], user: 'lee', userName: 'Lee', comments: [], ...over });

let root: Root | null = null;
afterEach(async () => {
  if (root) await act(async () => { root!.unmount(); });
  root = null;
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

async function mount(user: ServerUser | null, posts: P[] = []) {
  const fake = user ? fakeApi(user, posts) : null;
  if (!user) vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('no server'); }));
  const kv = new ServerKV(SNAPSHOT, async () => ({ ok: true }));
  const el = document.createElement('div');
  document.body.appendChild(el);
  root = createRoot(el);
  const info = user ? { version: '0.1.0', authOn: true, setupNeeded: false, signupMode: 'approval' as const, user } : null;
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
    const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    await act(async () => { Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); });
    await settle();
  };
  const submit = async (form: Element | null) => {
    if (!form) throw new Error('missing form');
    await act(async () => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    await settle();
  };
  const btn = (label: string, scope: ParentNode = el) => [...scope.querySelectorAll('button')].find((b) => (b.textContent ?? '').replace(/\s+/g, ' ').trim() === label || b.getAttribute('aria-label') === label) as HTMLButtonElement;
  const sb = (key: string) => el.querySelector(`.explorer [data-sb="${key}"]`) as HTMLButtonElement | null;
  const page = () => el.querySelector('[data-shell-page="feedback"]') as HTMLElement;
  const titles = () => [...el.querySelectorAll('.fb-row .fb-title')].map((n) => n.textContent);
  return { el, fake: fake!, click, type, submit, btn, sb, page, titles };
}

describe('feedback board', () => {
  it('sits in the bottom menu between status and workspace settings, only when signed in', async () => {
    const standalone = await mount(null);
    expect(standalone.sb('feedback')).toBeNull();
    await act(async () => { root!.unmount(); });
    root = null;
    document.body.innerHTML = '';
    const u = await mount(KIM);
    const bottom = [...u.el.querySelectorAll('.explorer [data-sb="bottom"] [data-sb]')].map((n) => n.getAttribute('data-sb'));
    expect(bottom).toEqual(['status', 'feedback', 'workspaces']);
    await u.click(u.sb('feedback'));
    expect(u.sb('feedback')!.getAttribute('aria-current')).toBe('page');
    expect(u.page().querySelector('[data-fb-empty]')!.textContent).toContain('아직 글이 없습니다');
  });

  it('writes a post, lists by hearts, and a heart press flips it', async () => {
    const u = await mount(KIM, [post(1, '단축키 표', { hearts: ['lee', 'admin'] }), post(2, '배너 그림')]);
    await u.click(u.sb('feedback'));
    expect(u.titles()).toEqual(['단축키 표', '배너 그림']);
    expect(u.btn('전체 2', u.page())).toBeTruthy();
    await u.click(u.page().querySelector('[data-fb-write]'));
    const form = u.page().querySelector('form[aria-label="의견 쓰기"]')!;
    expect(u.btn('올리기', form).disabled).toBe(true);
    await u.type(form.querySelector('input[name="fb-title"]'), '저장이 안 됨');
    await u.type(form.querySelector('textarea[name="fb-body"]'), '서버 저장 오류');
    await u.submit(form);
    expect(u.fake.calls.find((c) => c.path === '/api/feedback')!.body).toEqual({ kind: 'request', title: '저장이 안 됨', body: '서버 저장 오류' });
    expect(u.page().querySelector('form[aria-label="의견 쓰기"]')).toBeNull();
    expect(u.titles()).toEqual(['단축키 표', '저장이 안 됨', '배너 그림']);
    const heart = u.page().querySelector('[data-fb-post="2"] .fb-heart') as HTMLButtonElement;
    expect(heart.getAttribute('aria-pressed')).toBe('false');
    await u.click(heart);
    const after = u.page().querySelector('[data-fb-post="2"] .fb-heart') as HTMLButtonElement;
    expect(after.getAttribute('aria-pressed')).toBe('true');
    expect(after.textContent).toBe('♥1');
    expect(u.page().querySelector('[data-fb-item]')).toBeNull(); // a heart press does not open the post
  });

  it('filters by status and by my posts, and sorts', async () => {
    const u = await mount(KIM, [post(1, 'A', { status: 'done' }), post(2, 'B', { user: 'kim', userName: 'Kim' })]);
    await u.click(u.sb('feedback'));
    await u.click(u.page().querySelector('[data-fb-filter="done"]'));
    expect(u.titles()).toEqual(['A']);
    expect(u.page().querySelector('[data-fb-filter="done"]')!.getAttribute('aria-pressed')).toBe('true');
    await u.click(u.btn('전체 2', u.page()));
    const mine = u.page().querySelector('.fb-mine input') as HTMLInputElement;
    await act(async () => { mine.click(); });
    for (let i = 0; i < 4; i += 1) await act(async () => { await Promise.resolve(); });
    expect(u.titles()).toEqual(['B']);
    expect(u.fake.lastQuery).toContain('mine=1');
  });

  it('opens a post, replies, and the author may delete it', async () => {
    const u = await mount(KIM, [post(1, '내 글', { user: 'kim', userName: 'Kim', body: '본문입니다', hearts: ['lee'] })]);
    await u.click(u.sb('feedback'));
    await u.click(u.btn('내 글 열기', u.page()));
    const item = () => u.page().querySelector('[data-fb-item="1"]')!;
    expect(item().textContent).toContain('본문입니다');
    expect(item().querySelector('[data-fb-hearters]')!.textContent).toBe('하트: lee');
    expect(u.page().querySelector('[aria-label="상태 바꾸기"]')).toBeNull(); // not an admin
    const form = u.page().querySelector('form[aria-label="답글 쓰기"]')!;
    expect(u.btn('답글 달기', form).disabled).toBe(true);
    await u.type(form.querySelector('textarea'), '추가 설명');
    await u.submit(form);
    expect(u.page().querySelector('[data-fb-comment="comment"]')!.textContent).toContain('추가 설명');
    expect(u.page().querySelector('[data-fb-admin]')).toBeNull();
    await u.click(u.btn('이 글 삭제', u.page()));
    expect(u.page().querySelector('[data-fb-item]')).toBeNull();
    expect(u.page().querySelector('[data-fb-empty]')).not.toBeNull();
  });

  it('someone else cannot delete; an admin sets the status with a note and it shows as a status line', async () => {
    const kim = await mount(KIM, [post(1, '남의 글')]);
    await kim.click(kim.sb('feedback'));
    await kim.click(kim.btn('남의 글 열기', kim.page()));
    expect(kim.btn('이 글 삭제', kim.page())).toBeUndefined();
    await act(async () => { root!.unmount(); });
    root = null;
    document.body.innerHTML = '';
    const u = await mount(ADMIN, [post(1, '남의 글')]);
    expect(u.sb('feedback')!.querySelector('[data-sb-badge]')!.textContent).toBe('1');
    expect(u.btn('알림 1건')).toBeTruthy();
    await u.click(u.btn('알림 1건'));
    await u.click(u.el.querySelector('[role=menu][aria-label="알림"] [data-bell="feedback"]'));
    await u.click(u.btn('남의 글 열기', u.page()));
    const panel = u.page().querySelector('[aria-label="상태 바꾸기"]')!;
    expect((panel.querySelector('[data-fb-set="open"]') as HTMLButtonElement).disabled).toBe(true);
    await u.type(panel.querySelector('input[aria-label="상태 메모"]'), '살펴보는 중');
    await u.click(panel.querySelector('[data-fb-set="review"]'));
    expect(u.fake.calls.find((c) => c.path === '/api/feedback/1/status')!.body).toEqual({ status: 'review', note: '살펴보는 중' });
    expect(u.page().querySelector('[data-fb-item] [data-fb-status]')!.getAttribute('data-fb-status')).toBe('review');
    const line = u.page().querySelector('[data-fb-comment="status"]')!;
    expect(line.textContent).toContain('살펴보는 중');
    expect(line.querySelector('[data-fb-admin]')).not.toBeNull();
    expect(u.sb('feedback')!.querySelector('[data-sb-badge]')).toBeNull(); // no longer waiting
    await u.click(u.page().querySelector('[data-fb-back]'));
    expect(u.titles()).toEqual(['남의 글']);
  });
});
