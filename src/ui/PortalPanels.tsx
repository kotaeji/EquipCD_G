// Server-only panels, as in Software Genome: ask for a workspace, decide requests, set owners, mail settings, server status.
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { formatClock } from '../storage/drafts';
import { api, errorText } from './server/session';
import { t } from './i18n';

export interface WorkspaceRequest {
  id: number; name: string; purpose: string; status: 'pending' | 'approved' | 'rejected'; note: string;
  workspaceId: string; createdAt: string; decidedAt: string; user: string; userName: string;
}
const REQUEST_WORD: Record<WorkspaceRequest['status'], string> = { pending: '승인 대기', approved: '승인됨', rejected: '거절됨' };
const when = (iso: string) => (iso ? formatClock(iso) || iso : '');

function useLoad<T>(path: string, pick: (data: Record<string, unknown>) => T, initial: T) {
  const [value, setValue] = useState<T>(initial);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    const r = await api<Record<string, unknown>>(path);
    if (r.ok) { setValue(pick(r.data)); setError(''); } else setError(errorText(r.error));
  }, [path]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, [load]);
  return { value, error, setError, load };
}

/** Workspace settings page, signed in: ask for a workspace and see one's own requests. */
export function WorkspaceRequestForm({ isAdmin }: { isAdmin: boolean }) {
  const { value: requests, error, setError, load } = useLoad('/api/workspaces/requests', (d) => (d.requests as WorkspaceRequest[]) ?? [], [] as WorkspaceRequest[]);
  const [name, setName] = useState('');
  const [purpose, setPurpose] = useState('');
  const [sent, setSent] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSent('');
    const r = await api('/api/workspaces/requests', { name, purpose });
    if (!r.ok) { setError(errorText(r.error)); return; }
    setName(''); setPurpose(''); setSent('요청을 보냈습니다. 관리자가 승인하면 요청한 사람이 소유자인 Workspace 가 생깁니다.');
    await load();
  };
  const mine = isAdmin ? requests.filter((r) => r.status === 'pending') : requests;
  return (
    <section className="shell-section" aria-label={t('Workspace 요청')} data-ws-requests="">
      <h2>{t('Workspace 요청')}</h2>
      <p className="muted">{isAdmin ? t('관리자는 위에서 바로 만들 수 있습니다. 들어온 요청은 관리자 설정 → Workspace 요청에서 승인합니다.') : t('Workspace 는 관리자가 만듭니다. 필요한 이름과 용도를 적어 요청하세요.')}</p>
      {!isAdmin && <form className="portal-form" onSubmit={submit} aria-label={t('Workspace 요청 보내기')}>
        <label className="auth-field"><span>{t('이름')}</span><input name="ws-request-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></label>
        <label className="auth-field"><span>{t('용도 (선택)')}</span><input name="ws-request-purpose" value={purpose} maxLength={500} onChange={(e) => setPurpose(e.target.value)} /></label>
        <button type="submit" className="primary" disabled={!name.trim()}>{t('요청 보내기')}</button>
      </form>}
      {sent && <p className="account-ok" role="status">{sent}</p>}
      {error && <p className="auth-error" role="alert">{error}</p>}
      {mine.length > 0 && <table className="grid portal-table">
        <thead><tr><th>{t('이름')}</th>{isAdmin && <th>{t('요청한 사람')}</th>}<th>{t('용도')}</th><th>{t('상태')}</th><th>{t('관리자 메모')}</th><th>{t('요청 시각')}</th></tr></thead>
        <tbody>{mine.map((r) => <tr key={r.id} data-ws-request={r.id} data-request-status={r.status}>
          <td>{r.name}</td>{isAdmin && <td>{r.userName} ({r.user})</td>}<td>{r.purpose}</td><td>{t(REQUEST_WORD[r.status])}</td><td>{r.note}</td><td>{when(r.createdAt)}</td>
        </tr>)}</tbody>
      </table>}
      {mine.some((r) => r.status === 'approved') && <p className="muted">{t('승인된 Workspace 는 페이지를 새로 고치면 Workspace 메뉴에 나옵니다.')}</p>}
    </section>
  );
}

/** Admin settings → workspace requests: approve or reject, with a note. Also the owner of each workspace. */
export function AdminWorkspacesPanel({ onChanged }: { onChanged: () => void }) {
  const { value: requests, error, setError, load } = useLoad('/api/workspaces/requests', (d) => (d.requests as WorkspaceRequest[]) ?? [], [] as WorkspaceRequest[]);
  const status = useLoad('/api/status', (d) => (d.byWorkspace as { id: string; name: string; owner: string; projects: number }[]) ?? [], []);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [owners, setOwners] = useState<Record<string, string>>({});
  const [done, setDone] = useState('');
  const decide = async (r: WorkspaceRequest, decision: 'approve' | 'reject') => {
    setDone('');
    const res = await api(`/api/admin/workspaces/requests/${r.id}`, { decision, note: notes[r.id] ?? '' });
    if (!res.ok) setError(errorText(res.error));
    else setDone(decision === 'approve' ? t('「{name}」을(를) 만들었습니다. 소유자는 {user} 입니다. 새로 고치면 Workspace 메뉴에 나옵니다.', { name: r.name, user: r.user }) : t('「{name}」 요청을 거절했습니다.', { name: r.name }));
    await Promise.all([load(), status.load()]);
    onChanged();
  };
  const saveOwner = async (id: string) => {
    setDone('');
    const res = await api(`/api/admin/workspaces/${id}/owner`, { username: (owners[id] ?? '').trim() });
    if (!res.ok) setError(errorText(res.error)); else { setError(''); setDone('소유자를 바꿨습니다.'); }
    await status.load();
  };
  const pending = requests.filter((r) => r.status === 'pending');
  return <>
    <section className="shell-section" aria-label={t('Workspace 요청')}>
      <h2>{t('Workspace 요청')}</h2>
      <p className="muted" role="status">{t('승인 대기 {n}건 · 전체 {total}건', { n: pending.length, total: requests.length })}</p>
      {error && <p className="auth-error" role="alert">{error}</p>}
      {done && <p className="account-ok" role="status">{done}</p>}
      {requests.length === 0 ? <p className="muted">{t('들어온 요청이 없습니다.')}</p> : <table className="grid portal-table">
        <thead><tr><th>{t('이름')}</th><th>{t('요청한 사람')}</th><th>{t('용도')}</th><th>{t('상태')}</th><th>{t('메모')}</th><th>{t('동작')}</th></tr></thead>
        <tbody>{requests.map((r) => <tr key={r.id} data-ws-request={r.id} data-request-status={r.status}>
          <td>{r.name}</td><td>{r.userName} ({r.user})</td><td>{r.purpose}</td><td>{t(REQUEST_WORD[r.status])}</td>
          <td>{r.status === 'pending'
            ? <input aria-label={t('{name} 메모', { name: r.name })} value={notes[r.id] ?? ''} maxLength={500} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} />
            : r.note}</td>
          <td>{r.status === 'pending' && <div className="row">
            <button type="button" className="small primary" aria-label={t('{name} 승인', { name: r.name })} onClick={() => void decide(r, 'approve')}>{t('승인')}</button>
            <button type="button" className="small danger" aria-label={t('{name} 거절', { name: r.name })} onClick={() => void decide(r, 'reject')}>{t('거절')}</button>
          </div>}</td>
        </tr>)}</tbody>
      </table>}
    </section>
    <section className="shell-section" aria-label={t('Workspace 소유자')}>
      <h2>{t('Workspace 소유자')}</h2>
      <p className="muted">{t('소유자와 관리자만 그 Workspace 를 바꿀 수 있습니다. 소유자를 비우면 누구나 바꿀 수 있습니다.')}</p>
      {status.error && <p className="auth-error" role="alert">{status.error}</p>}
      <table className="grid portal-table">
        <thead><tr><th>Workspace</th><th>{t('프로젝트')}</th><th>{t('소유자 아이디')}</th><th>{t('동작')}</th></tr></thead>
        <tbody>{status.value.map((w) => <tr key={w.id} data-ws-owner-row={w.id}>
          <td>{w.name}</td><td>{w.projects}</td>
          <td><input aria-label={t('{name} 소유자 아이디', { name: w.name })} value={owners[w.id] ?? w.owner} placeholder={t('소유자 없음')} onChange={(e) => setOwners({ ...owners, [w.id]: e.target.value })} /></td>
          <td><button type="button" className="small" aria-label={t('{name} 소유자 저장', { name: w.name })} disabled={(owners[w.id] ?? w.owner) === w.owner} onClick={() => void saveOwner(w.id)}>{t('저장')}</button></td>
        </tr>)}</tbody>
      </table>
    </section>
  </>;
}

interface MailConfig { host: string; port: number; security: 'none' | 'starttls' | 'ssl'; user: string; password: string; sender: string; admins: string; baseUrl: string }
interface MailRow { id: number; to: string; subject: string; status: string; tries: number; error: string; createdAt: string; sentAt: string }
const MAIL_STATUS: Record<string, string> = { queued: '보내는 중', sent: '보냄', failed: '실패', skipped: '보내지 않음 (설정 없음)' };
const EMPTY_MAIL: MailConfig = { host: '', port: 25, security: 'none', user: '', password: '', sender: '', admins: '', baseUrl: '' };

/** Admin settings → mail: SMTP relay, a test mail, and the recent queue. */
export function MailPanel() {
  const [form, setForm] = useState<MailConfig>(EMPTY_MAIL);
  const [recent, setRecent] = useState<MailRow[]>([]);
  const [admins, setAdmins] = useState<string[]>([]);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [testTo, setTestTo] = useState('');
  const load = useCallback(async (keepForm = false) => {
    const r = await api<{ mail: MailConfig; recent: MailRow[]; admins: string[] }>('/api/admin/mail');
    if (!r.ok) { setNote({ ok: false, text: errorText(r.error) }); return; }
    if (!keepForm) setForm(r.data.mail);
    setRecent(r.data.recent); setAdmins(r.data.admins);
  }, []);
  useEffect(() => { void load(); }, [load]);
  const set = <K extends keyof MailConfig>(k: K, v: MailConfig[K]) => setForm((f) => ({ ...f, [k]: v }));
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const r = await api<{ mail: MailConfig }>('/api/admin/mail', form);
    if (r.ok) { setForm(r.data.mail); setNote({ ok: true, text: t('메일 설정을 저장했습니다.') }); } else setNote({ ok: false, text: errorText(r.error) });
  };
  const test = async () => {
    const r = await api<{ to?: string; detail?: string }>('/api/admin/mail/test', { to: testTo });
    setNote(r.ok ? { ok: true, text: t('테스트 메일을 보냈습니다 — {to}', { to: r.data.to ?? '' }) } : { ok: false, text: r.error === 'mail_failed' ? t('보내지 못했습니다 — {detail}', { detail: r.data.detail ?? '' }) : errorText(r.error) });
    await load(true);
  };
  return <>
    <section className="shell-section" aria-label={t('메일 설정')}>
      <h2>{t('메일 (SMTP)')}</h2>
      <p className="muted">{t('가입 신청과 Workspace 요청을 관리자에게, 결과를 신청한 사람에게 메일로 알립니다. 호스트를 비워 두면 메일은 보내지 않고 화면 알림만 씁니다.')}</p>
      <form className="portal-form wide" onSubmit={save} aria-label={t('메일 설정 저장')}>
        <label className="auth-field"><span>{t('SMTP 호스트')}</span><input name="mail-host" value={form.host} onChange={(e) => set('host', e.target.value)} /></label>
        <label className="auth-field"><span>{t('포트')}</span><input name="mail-port" type="number" min={1} max={65535} value={form.port} onChange={(e) => set('port', Number(e.target.value) || 25)} /></label>
        <label className="auth-field"><span>{t('보안')}</span>
          <select aria-label={t('보안')} value={form.security} onChange={(e) => set('security', e.target.value as MailConfig['security'])}>
            <option value="none">{t('없음')}</option><option value="starttls">STARTTLS</option><option value="ssl">SSL</option>
          </select></label>
        <label className="auth-field"><span>{t('계정 (선택)')}</span><input name="mail-user" autoComplete="off" value={form.user} onChange={(e) => set('user', e.target.value)} /></label>
        <label className="auth-field"><span>{t('비밀번호 (선택 — `env:변수명` 가능)')}</span><input name="mail-password" type="password" autoComplete="new-password" value={form.password} onChange={(e) => set('password', e.target.value)} /></label>
        <label className="auth-field"><span>{t('보내는 주소')}</span><input name="mail-sender" value={form.sender} onChange={(e) => set('sender', e.target.value)} /></label>
        <label className="auth-field"><span>{t('관리자 메일 (쉼표로 구분)')}</span><input name="mail-admins" value={form.admins} onChange={(e) => set('admins', e.target.value)} /></label>
        <label className="auth-field"><span>{t('이 서버의 주소 (메일 안 링크)')}</span><input name="mail-base" placeholder={t('http://서버:8610')} value={form.baseUrl} onChange={(e) => set('baseUrl', e.target.value)} /></label>
        <div className="row"><button type="submit" className="primary">{t('저장')}</button></div>
      </form>
      <p className="muted" data-mail-admins="">{t('알림을 받는 관리자 주소:')} {admins.length > 0 ? admins.join(', ') : t('없음 — 관리자 계정에 이메일을 넣거나 위에 적으세요')}</p>
      <div className="row portal-test">
        <input aria-label={t('테스트 메일 받을 주소')} placeholder={t('받을 주소 (비우면 내 계정의 이메일)')} value={testTo} onChange={(e) => setTestTo(e.target.value)} />
        <button type="button" onClick={() => void test()}>{t('테스트 메일 보내기')}</button>
      </div>
      {note && <p className={note.ok ? 'account-ok' : 'auth-error'} role={note.ok ? 'status' : 'alert'}>{note.text}</p>}
    </section>
    <section className="shell-section" aria-label={t('최근 메일')}>
      <h2>{t('최근 메일')}</h2>
      {recent.length === 0 ? <p className="muted">{t('보낸 메일이 없습니다.')}</p> : <table className="grid portal-table">
        <thead><tr><th>{t('받는 사람')}</th><th>{t('제목')}</th><th>{t('상태')}</th><th>{t('시도')}</th><th>{t('시각')}</th><th>{t('오류')}</th></tr></thead>
        <tbody>{recent.map((m) => <tr key={m.id} data-mail-status={m.status}>
          <td>{m.to}</td><td>{m.subject}</td><td>{MAIL_STATUS[m.status] ? t(MAIL_STATUS[m.status]) : m.status}</td><td>{m.tries}</td><td>{when(m.sentAt || m.createdAt)}</td><td>{m.error}</td>
        </tr>)}</tbody>
      </table>}
    </section>
  </>;
}

export interface ServerStatus {
  workspaces: number; projects: number; users: number; pendingSignups?: number; pendingRequests?: number;
  recent: { id: string; name: string; savedAt: string; by: string }[];
  byWorkspace: { id: string; name: string; owner: string; projects: number }[];
}

/** Status page, signed in: numbers for the whole server. */
export function ServerStatusSection() {
  const { value: s, error } = useLoad<ServerStatus | null>('/api/status', (d) => d as unknown as ServerStatus, null);
  if (error) return <p className="auth-error" role="alert">{error}</p>;
  if (!s) return null;
  const card = (key: string, value: number, label: string) => <div className="status-card" data-stat={key}><b>{value}</b><span>{label}</span></div>;
  return (
    <section className="shell-section" aria-label={t('서버 전체')} data-server-status="">
      <h2>{t('서버 전체')}</h2>
      <div className="status-cards">
        {card('server-workspaces', s.workspaces, 'Workspace')}
        {card('server-projects', s.projects, t('저장된 프로젝트'))}
        {card('server-users', s.users, t('사용자'))}
        {s.pendingSignups !== undefined && card('server-signups', s.pendingSignups, t('가입 승인 대기'))}
        {s.pendingRequests !== undefined && card('server-requests', s.pendingRequests, t('Workspace 요청 대기'))}
      </div>
      <table className="grid portal-table">
        <thead><tr><th>Workspace</th><th>{t('소유자')}</th><th>{t('프로젝트')}</th></tr></thead>
        <tbody>{s.byWorkspace.map((w) => <tr key={w.id}><td>{w.name}</td><td>{w.owner || t('없음')}</td><td>{w.projects}</td></tr>)}</tbody>
      </table>
      {s.recent.length > 0 && <>
        <h2>{t('최근 저장')}</h2>
        <table className="grid portal-table">
          <thead><tr><th>{t('프로젝트')}</th><th>{t('저장한 사람')}</th><th>{t('시각')}</th></tr></thead>
          <tbody>{s.recent.map((r) => <tr key={r.id}><td>{r.name}</td><td>{r.by}</td><td>{when(r.savedAt)}</td></tr>)}</tbody>
        </table>
      </>}
    </section>
  );
}
