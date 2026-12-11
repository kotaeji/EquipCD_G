// The Aurora CD server, when there is one. Opened as a file or from a static host, the app runs standalone:
// no sign-in, browser storage only. Served by the server, `/api/session` answers and sign-in turns on.
import { createContext, useContext } from 'react';
import { ServerKV, type StoreSnapshot } from '../../storage/serverStore';
import { t } from '../i18n';

export interface ServerUser {
  id: number;
  username: string;
  displayName: string;
  role: 'admin' | 'user';
  email: string;
  team: string;
  lang: string;
}

export type SignupMode = 'approval' | 'open' | 'closed';

export interface ServerInfo {
  version: string;
  authOn: boolean;
  setupNeeded: boolean;
  signupMode: SignupMode;
  user: ServerUser | null;
}

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  /** Error code from the server, such as `bad_login`. `network` when the request did not arrive. */
  error?: string;
  data: T;
}

const SESSION_TIMEOUT_MS = 2500;

/** Every write carries this header. A page on another site cannot add it without a CORS preflight. */
const WRITE_HEADERS = { 'Content-Type': 'application/json', 'X-Aurora-Request': '1' };

export async function api<T = Record<string, unknown>>(path: string, body?: unknown): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, body === undefined
      ? { credentials: 'same-origin' }
      : { method: 'POST', credentials: 'same-origin', headers: WRITE_HEADERS, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({})) as T & { ok?: boolean; error?: string };
    return { ok: res.ok && data.ok !== false, status: res.status, error: data.error, data };
  } catch {
    return { ok: false, status: 0, error: 'network', data: {} as T };
  }
}

/** `null` means standalone: no server answered as the Aurora CD server. */
export async function fetchServerInfo(): Promise<ServerInfo | null> {
  if (typeof window === 'undefined' || typeof fetch !== 'function' || window.location.protocol === 'file:') return null;
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), SESSION_TIMEOUT_MS) : null;
  try {
    const res = await fetch('/api/session', { credentials: 'same-origin', signal: ctl?.signal });
    if (!res.ok) return null;
    const d = await res.json() as Partial<ServerInfo> & { server?: boolean };
    if (d.server !== true) return null;
    return {
      version: String(d.version ?? ''),
      authOn: d.authOn !== false,
      setupNeeded: d.setupNeeded === true,
      signupMode: d.signupMode === 'open' || d.signupMode === 'closed' ? d.signupMode : 'approval',
      user: d.user ?? null,
    };
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export interface ServerSession {
  /** Signed-in user. `null` when standalone or when the server runs with sign-in off. */
  user: ServerUser | null;
  /** True when the Aurora CD server serves this page. */
  server: boolean;
  /** Server storage for this account. `null` when standalone, signed out, or sign-in is off. */
  store: ServerKV | null;
  logout: () => Promise<void>;
  /** Read the account again after it changed. */
  refresh: () => Promise<void>;
}

export const STANDALONE: ServerSession = { user: null, server: false, store: null, logout: async () => {}, refresh: async () => {} };

export const ServerSessionContext = createContext<ServerSession>(STANDALONE);

export function useServerSession(): ServerSession {
  return useContext(ServerSessionContext);
}

/** Wording for server error codes. The server sends codes so the screen owns the words. */
export function errorText(code: string | undefined, wait?: number): string {
  switch (code) {
    case 'bad_login': return t('아이디 또는 비밀번호가 맞지 않습니다.');
    case 'locked': return t('로그인 시도가 너무 많습니다. {n}초 뒤에 다시 시도하세요.', { n: wait ?? 30 });
    case 'pending': return t('가입 승인 대기 중입니다. 관리자가 승인하면 로그인할 수 있습니다.');
    case 'rejected': return t('가입이 승인되지 않았습니다. 관리자에게 문의하세요.');
    case 'bad_username': return t('아이디는 2 ~ 40자의 글자, 숫자, 점(.), 밑줄(_), 붙임표(-), @ 만 쓸 수 있습니다.');
    case 'short_password': return t('비밀번호는 8자 이상이어야 합니다.');
    case 'bad_email': return t('이메일 주소를 확인하세요.');
    case 'email_domain': return t('이 이메일 도메인으로는 가입할 수 없습니다.');
    case 'username_taken': return t('이미 쓰고 있는 아이디입니다.');
    case 'signup_closed': return t('지금은 가입을 받지 않습니다. 관리자에게 문의하세요.');
    case 'setup_done': return t('관리자 계정이 이미 있습니다. 로그인하세요.');
    case 'setup_needed': return t('먼저 관리자 계정을 만들어야 합니다.');
    case 'bad_password': return t('지금 비밀번호가 맞지 않습니다.');
    case 'self': return t('자기 계정에는 할 수 없습니다.');
    case 'admin': return t('관리자만 할 수 있습니다.');
    case 'auth': return t('로그인이 필요합니다.');
    case 'bad_title': return t('제목을 적으세요.');
    case 'bad_body': return t('내용을 적으세요.');
    case 'not_yours': return t('글쓴이와 관리자만 지울 수 있습니다.');
    case 'bad_name': return t('이름을 적으세요.');
    case 'name_taken': return t('같은 이름의 Workspace 가 이미 있습니다.');
    case 'already_requested': return t('같은 이름으로 보낸 요청이 승인을 기다리고 있습니다.');
    case 'already_decided': return t('이미 처리한 요청입니다.');
    case 'no_user': return t('그 아이디의 사용자가 없습니다.');
    case 'bad_port': return t('포트는 1 ~ 65535 사이여야 합니다.');
    case 'not_found': return t('찾지 못했습니다. 새로 고친 뒤 다시 시도하세요.');
    case 'network': return t('서버에 연결하지 못했습니다. 잠시 뒤에 다시 시도하세요.');
    default: return t('처리하지 못했습니다. 다시 시도하세요.');
  }
}

/** Load this account's storage from the server. `null` when the server does not answer. */
export async function openServerStore(): Promise<ServerKV | null> {
  const r = await api<StoreSnapshot>('/api/store');
  if (!r.ok || !r.data.registry) return null;
  return new ServerKV(r.data, async (ops) => {
    const sent = await api<{ refused?: { key: string; code: string; workspace?: string }[]; access?: StoreSnapshot['access'] }>('/api/store/ops', { ops });
    return { ok: sent.ok, refused: sent.data.refused, access: sent.data.access, error: sent.error };
  });
}
