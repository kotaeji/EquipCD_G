// Server-backed key-value store. Signed in to the Aurora CD server, the app's `ecd.v1.*` keys live on the server:
// workspaces and projects are shared by every account, everything else belongs to the signed-in user.
//
// The app reads and writes synchronously (the same `KV` shape as localStorage), so this store keeps a copy in
// memory, answers reads from it, and sends each write to the server in order. A write the server refuses
// (someone else's workspace, for example) is reported through `onProblem`; the copy in memory is then ahead of
// the server until the page loads again.
import type { KV } from './localStore';
import { INDEX_KEY, PROJECT_KEY } from './localStore';
import { WS_KEY } from './workspaces';

export interface WorkspaceAccess { owner: string; ownerName: string; writable: boolean }
export interface StoreSnapshot {
  registry: unknown;
  access: Record<string, WorkspaceAccess>;
  index: unknown[];
  projects: Record<string, string>;
  user: Record<string, string>;
}
export interface StoreProblem { key: string; code: string; workspace?: string }
/** `known` goes with a registry write: the workspace ids this page had. The server deletes only among those. */
interface Op { key: string; value: string | null; known?: string[] }
type Send = (ops: Op[]) => Promise<{ ok: boolean; refused?: StoreProblem[]; access?: Record<string, WorkspaceAccess>; error?: string }>;

const MAX_BATCH = 32;

export class ServerKV implements KV {
  private data = new Map<string, string>();
  private queue: Op[] = [];
  private sending: Promise<void> | null = null;
  private problemListeners = new Set<(p: StoreProblem[]) => void>();
  private accessListeners = new Set<() => void>();
  private accessMap: Record<string, WorkspaceAccess>;
  private knownWs = new Set<string>();

  constructor(snapshot: StoreSnapshot, private send: Send) {
    this.accessMap = snapshot.access ?? {};
    for (const [k, v] of Object.entries(snapshot.user ?? {})) this.data.set(k, v);
    this.data.set(WS_KEY, JSON.stringify(snapshot.registry));
    for (const id of workspaceIds(JSON.stringify(snapshot.registry))) this.knownWs.add(id);
    this.data.set(INDEX_KEY, JSON.stringify(snapshot.index ?? []));
    for (const [id, body] of Object.entries(snapshot.projects ?? {})) this.data.set(PROJECT_KEY(id), body);
  }

  get length(): number { return this.data.size; }
  key(i: number): string | null { return [...this.data.keys()][i] ?? null; }
  getItem(k: string): string | null { return this.data.has(k) ? this.data.get(k)! : null; }
  setItem(k: string, v: string): void {
    const value = String(v);
    if (this.data.get(k) === value) return;
    this.data.set(k, value);
    if (k === WS_KEY) {
      const known = [...this.knownWs];
      this.knownWs = new Set(workspaceIds(value));
      this.push({ key: k, value, known });
      return;
    }
    this.push({ key: k, value });
  }
  removeItem(k: string): void {
    if (!this.data.has(k)) return;
    this.data.delete(k);
    this.push({ key: k, value: null });
  }

  /** Who owns each workspace and whether this account may change it. */
  access(): Record<string, WorkspaceAccess> { return this.accessMap; }
  onAccess(cb: () => void): () => void { this.accessListeners.add(cb); return () => { this.accessListeners.delete(cb); }; }
  onProblem(cb: (p: StoreProblem[]) => void): () => void { this.problemListeners.add(cb); return () => { this.problemListeners.delete(cb); }; }
  /** Resolves when every queued write has been answered. */
  async whenIdle(): Promise<void> { while (this.sending) await this.sending; }
  get pending(): number { return this.queue.length; }

  private push(op: Op): void {
    // A later write to the same key replaces one that has not left yet.
    const waiting = this.queue.findIndex((q) => q.key === op.key);
    if (waiting >= 0) {
      // Keep what the earlier, unsent write knew, so a delete between the two is still sent as a delete.
      const earlier = this.queue[waiting];
      if (earlier.known && op.known) op.known = [...new Set([...earlier.known, ...op.known])];
      this.queue.splice(waiting, 1);
    }
    this.queue.push(op);
    if (!this.sending) this.sending = this.drain().finally(() => { this.sending = null; });
  }

  private async drain(): Promise<void> {
    await Promise.resolve();
    while (this.queue.length > 0) {
      const batch = this.queue.splice(0, MAX_BATCH);
      let reply: Awaited<ReturnType<Send>>;
      try { reply = await this.send(batch); } catch { reply = { ok: false, error: 'network' }; }
      if (!reply.ok) {
        this.report(batch.map((op) => ({ key: op.key, code: reply.error ?? 'network' })));
        continue;
      }
      if (reply.access) { this.accessMap = reply.access; this.accessListeners.forEach((cb) => cb()); }
      if (reply.refused && reply.refused.length > 0) this.report(reply.refused);
    }
  }

  private report(problems: StoreProblem[]): void {
    this.problemListeners.forEach((cb) => cb(problems));
  }
}

function workspaceIds(registryJson: string): string[] {
  try {
    const reg = JSON.parse(registryJson) as { workspaces?: { id?: unknown }[] };
    return (reg.workspaces ?? []).map((w) => w.id).filter((id): id is string => typeof id === 'string');
  } catch { return []; }
}

/** Wording for a refused write. */
export function storeProblemText(p: StoreProblem): string {
  switch (p.code) {
    case 'ws_readonly': return '읽기 전용 Workspace 입니다. 서버에 저장되지 않았습니다.';
    case 'ws_admin_only': return 'Workspace 는 관리자만 만들 수 있습니다. 서버에 만들어지지 않았습니다.';
    case 'ws_not_empty': return '프로젝트가 있는 Workspace 는 지울 수 없습니다.';
    case 'too_large': return '너무 커서 서버에 저장하지 못했습니다.';
    case 'auth': return '로그인이 풀렸습니다. 다시 로그인하세요. 서버에 저장되지 않았습니다.';
    case 'network': return '서버에 연결하지 못했습니다. 서버에 저장되지 않았습니다.';
    default: return '서버에 저장하지 못했습니다.';
  }
}
