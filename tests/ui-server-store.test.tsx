// @vitest-environment jsdom
// Signed in to the Aurora CD server, the app keeps workspaces and projects on the server.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { INDEX_KEY, PROJECT_KEY, VIEW_KEY } from '../src/storage/localStore';
import { ServerKV, storeProblemText, type StoreSnapshot, type WorkspaceAccess } from '../src/storage/serverStore';
import { WS_KEY } from '../src/storage/workspaces';
import { App } from '../src/ui/App';
import { AuthGate } from '../src/ui/server/AuthGate';
import type { ServerUser } from '../src/ui/server/session';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const KIM: ServerUser = { id: 2, username: 'kim', displayName: 'Kim', role: 'user', email: '', team: '', lang: '' };
const ADMIN: ServerUser = { ...KIM, id: 1, username: 'admin', displayName: '관리자', role: 'admin' };
const OPEN: WorkspaceAccess = { owner: '', ownerName: '', writable: true };
const ws = (id: string, name: string, projectIds: string[] = []) => ({ id, name, createdAt: '2026-12-11T00:00:00', updatedAt: '2026-12-11T00:00:00', projectIds });

function snapshot(over: Partial<StoreSnapshot> = {}): StoreSnapshot {
  return {
    registry: { formatVersion: 1, activeId: 'ws-default', workspaces: [ws('ws-default', '기본 Workspace')] },
    access: { 'ws-default': OPEN }, index: [], projects: {}, user: {}, ...over,
  };
}

describe('ServerKV', () => {
  const kvWith = (snap: StoreSnapshot, reply: (ops: { key: string; value: string | null }[]) => unknown = () => ({ ok: true })) => {
    const sent: { key: string; value: string | null }[][] = [];
    const kv = new ServerKV(snap, async (ops) => { sent.push(ops); return reply(ops) as never; });
    return { kv, sent };
  };

  it('answers reads from the snapshot under the same keys the browser storage uses', () => {
    const { kv } = kvWith(snapshot({ projects: { p1: '{"id":"p1"}' }, index: [{ id: 'p1', name: 'P', savedAt: '', revision: 1 }], user: { [VIEW_KEY]: '{"theme":"B"}' } }));
    expect(JSON.parse(kv.getItem(WS_KEY)!).activeId).toBe('ws-default');
    expect(kv.getItem(PROJECT_KEY('p1'))).toBe('{"id":"p1"}');
    expect(JSON.parse(kv.getItem(INDEX_KEY)!)).toHaveLength(1);
    expect(kv.getItem(VIEW_KEY)).toBe('{"theme":"B"}');
    expect(kv.getItem('ecd.v1.none')).toBeNull();
    expect(kv.length).toBe(4);
    expect([0, 1, 2, 3].map((i) => kv.key(i)).sort()).toEqual([INDEX_KEY, PROJECT_KEY('p1'), VIEW_KEY, WS_KEY].sort());
  });

  it('reads back a write at once and sends writes in order, the latest value per key', async () => {
    const { kv, sent } = kvWith(snapshot());
    kv.setItem('ecd.v1.a', '1');
    kv.setItem('ecd.v1.b', '1');
    kv.setItem('ecd.v1.a', '2');
    kv.removeItem('ecd.v1.b');
    kv.setItem('ecd.v1.a', '2'); // same value: nothing to send
    expect(kv.getItem('ecd.v1.a')).toBe('2');
    expect(kv.getItem('ecd.v1.b')).toBeNull();
    await kv.whenIdle();
    expect(sent.flat()).toEqual([{ key: 'ecd.v1.a', value: '2' }, { key: 'ecd.v1.b', value: null }]);
    expect(kv.pending).toBe(0);
  });

  it('reports refused writes and a lost connection, and takes fresh access from a reply', async () => {
    const problems: string[] = [];
    let n = 0;
    const { kv } = kvWith(snapshot(), () => {
      n += 1;
      if (n === 1) return { ok: true, refused: [{ key: WS_KEY, code: 'ws_readonly', workspace: 'ws-x' }], access: { 'ws-default': { ...OPEN, writable: false } } };
      throw new TypeError('offline');
    });
    kv.onProblem((list) => problems.push(...list.map((p) => p.code)));
    let accessChanged = 0;
    kv.onAccess(() => { accessChanged += 1; });
    kv.setItem('ecd.v1.a', '1');
    await kv.whenIdle();
    kv.setItem('ecd.v1.a', '2');
    await kv.whenIdle();
    expect(problems).toEqual(['ws_readonly', 'network']);
    expect(accessChanged).toBe(1);
    expect(kv.access()['ws-default'].writable).toBe(false);
    expect(storeProblemText({ key: 'k', code: 'ws_readonly' })).toContain('읽기 전용');
    expect(storeProblemText({ key: 'k', code: 'network' })).toContain('연결하지 못했습니다');
  });
});

let root: Root | null = null;
afterEach(async () => {
  if (root) await act(async () => { root!.unmount(); });
  root = null;
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

async function mount(user: ServerUser, snap: StoreSnapshot) {
  const sent: { key: string; value: string | null }[] = [];
  const kv = new ServerKV(snap, async (ops) => { sent.push(...ops); return { ok: true }; });
  const el = document.createElement('div');
  document.body.appendChild(el);
  root = createRoot(el);
  const info = { version: '0.1.0', authOn: true, setupNeeded: false, signupMode: 'approval' as const, user };
  await act(async () => { root!.render(<AuthGate probe={async () => info} openStore={async () => kv}><App /></AuthGate>); });
  for (let i = 0; i < 3; i += 1) await act(async () => { await Promise.resolve(); });
  const click = async (node: Element | null | undefined) => {
    if (!node) throw new Error('missing control');
    await act(async () => { node.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    await act(async () => { await kv.whenIdle(); });
  };
  const btn = (label: string, scope: ParentNode = el) => [...scope.querySelectorAll('button')].find((b) => (b.textContent ?? '').replace(/\s+/g, ' ').trim() === label || b.getAttribute('aria-label') === label) as HTMLButtonElement;
  return { el, kv, sent, click, btn };
}

describe('app on server storage', () => {
  it('saves a project to the server, not to this browser', async () => {
    const u = await mount(KIM, snapshot());
    expect(u.el.querySelector('.app')).not.toBeNull();
    await u.click(u.el.querySelector('[data-jump="save"]'));
    const keys = u.sent.map((op) => op.key);
    const projectKey = keys.find((k) => k.startsWith('ecd.v1.project.'))!;
    expect(projectKey).toBeTruthy();
    expect(keys).toContain(WS_KEY);
    expect(keys).toContain(INDEX_KEY);
    const id = projectKey.slice('ecd.v1.project.'.length);
    const registry = JSON.parse(u.sent.filter((op) => op.key === WS_KEY).pop()!.value!);
    expect(registry.workspaces[0].projectIds).toContain(id);
    expect(u.el.querySelector('.save-chip')!.textContent).toBe('저장됨');
    expect(Object.keys(localStorage).filter((k) => k.startsWith('ecd.v1.project.'))).toEqual([]);
    expect(localStorage.getItem(WS_KEY)).toBeNull();
  });

  it('opens with the projects that are on the server and keeps view settings per account', async () => {
    const first = await mount(KIM, snapshot());
    await first.click(first.el.querySelector('[data-jump="save"]'));
    const body = first.sent.find((op) => op.key.startsWith('ecd.v1.project.'))!;
    const id = body.key.slice('ecd.v1.project.'.length);
    await act(async () => { root!.unmount(); });
    root = null;
    document.body.innerHTML = '';
    const again = await mount(ADMIN, snapshot({
      registry: { formatVersion: 1, activeId: 'ws-default', workspaces: [ws('ws-default', '기본 Workspace', [id])] },
      projects: { [id]: body.value! }, index: [{ id, name: '서버에 있던 것', savedAt: '2026-12-11T10:00:00', revision: 1 }],
      user: { [VIEW_KEY]: JSON.stringify({ theme: 'B' }) },
    }));
    expect(again.el.querySelector('.app')!.getAttribute('data-appearance')).toBe('dark');
    // The example tab has the same id as the project on the server, so the list shows one project, already saved.
    expect(again.el.querySelector('[data-sb="projects"] .sb-count')!.textContent).toBe('1');
    await again.click(again.el.querySelector('[data-sb="status"]'));
    expect(again.el.querySelector('[data-stat="projects"] b')!.textContent).toBe('1');
    expect(again.kv.getItem(body.key)).toBe(body.value);
  });

  it('a read-only workspace shows its owner, a lock and a chip, and refuses to save', async () => {
    const u = await mount(KIM, snapshot({
      registry: { formatVersion: 1, activeId: 'ws-line', workspaces: [ws('ws-default', '기본 Workspace'), ws('ws-line', '장비SW')] },
      access: { 'ws-default': OPEN, 'ws-line': { owner: 'admin', ownerName: '관리자', writable: false } },
    }));
    expect(u.el.querySelector('.workbar [data-ws-readonly]')!.textContent).toBe('읽기 전용');
    expect(u.el.querySelector('#explorer-workspace [data-ws-lock]')).not.toBeNull();
    const before = u.sent.length;
    await u.click(u.el.querySelector('[data-jump="save"]'));
    expect(u.sent.slice(before).some((op) => op.key.startsWith('ecd.v1.project.') || op.key === WS_KEY)).toBe(false);
    expect(u.el.querySelector('.save-chip')!.textContent).toBe('● 저장 안 됨');
    expect(document.body.textContent).toContain('읽기 전용 Workspace 입니다 (소유자 admin)');
    await u.click(u.el.querySelector('#explorer-workspace'));
    const item = u.el.querySelector('[data-ws-pick="ws-line"]')!;
    expect(item.textContent).toContain('admin');
    await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    await u.click(u.el.querySelector('[data-sb="workspaces"]'));
    const card = u.el.querySelector('[data-ws-id="ws-line"]')!;
    expect(card.querySelector('[data-ws-lock]')).not.toBeNull();
    expect(card.querySelector('[data-ws-owner]')!.textContent).toContain('소유자 관리자 (admin)');
    expect(u.btn('장비SW 이름 변경', card).disabled).toBe(true);
    expect(u.el.querySelector('[data-ws-id="ws-default"] [data-ws-owner]')!.textContent).toContain('소유자 없음');
  });

  it('only an admin gets the new-workspace button on the server', async () => {
    const kim = await mount(KIM, snapshot());
    await kim.click(kim.el.querySelector('[data-sb="workspaces"]'));
    expect(kim.btn('+ 새 Workspace').disabled).toBe(true);
    expect(kim.el.querySelector('[data-ws-create-note]')).not.toBeNull();
    await act(async () => { root!.unmount(); });
    root = null;
    document.body.innerHTML = '';
    const admin = await mount(ADMIN, snapshot());
    await admin.click(admin.el.querySelector('[data-sb="workspaces"]'));
    expect(admin.btn('+ 새 Workspace').disabled).toBe(false);
    expect(admin.el.querySelector('[data-ws-create-note]')).toBeNull();
  });

  it('a write the server refuses becomes a notice', async () => {
    const kv = new ServerKV(snapshot(), async (ops) => ({ ok: true, refused: ops.filter((op) => op.key === WS_KEY).map((op) => ({ key: op.key, code: 'ws_readonly' })) }));
    const el = document.createElement('div');
    document.body.appendChild(el);
    root = createRoot(el);
    const info = { version: '0.1.0', authOn: true, setupNeeded: false, signupMode: 'approval' as const, user: KIM };
    await act(async () => { root!.render(<AuthGate probe={async () => info} openStore={async () => kv}><App /></AuthGate>); });
    for (let i = 0; i < 3; i += 1) await act(async () => { await Promise.resolve(); });
    await act(async () => { el.querySelector<HTMLElement>('[data-jump="save"]')!.click(); });
    await act(async () => { await kv.whenIdle(); });
    expect(document.body.textContent).toContain('읽기 전용 Workspace 입니다. 서버에 저장되지 않았습니다.');
  });

  it('the status page says the projects are on the server', async () => {
    const u = await mount(KIM, snapshot());
    await u.click(u.el.querySelector('[data-sb="status"]'));
    expect(u.el.querySelector('[data-stat-where]')!.textContent).toContain('프로젝트는 서버에 저장됩니다.');
  });
});
