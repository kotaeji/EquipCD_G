// Feedback board, as in Software Genome: questions, requests and bugs, hearts, replies, and a status an admin sets.
// Server only. It is reached from the sidebar's bottom menu.
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { formatClock } from '../storage/drafts';
import { AppIcon, IconLabel } from './Icon';
import { api, errorText, useServerSession } from './server/session';
import { ShellPage } from './ShellPages';
import { t } from './i18n';

type Status = 'open' | 'review' | 'progress' | 'done' | 'hold' | 'rejected';
type Kind = 'question' | 'request' | 'bug';
type Sort = 'hearts' | 'new' | 'comments';

export const FEEDBACK_STATUS: Record<Status, string> = { open: '접수', review: '검토 중', progress: '진행 중', done: '완료', hold: '보류', rejected: '반려' };
const STATUS_ORDER = Object.keys(FEEDBACK_STATUS) as Status[];
const KIND: Record<Kind, string> = { question: '질문', request: '요청', bug: '버그' };
const SORT: Record<Sort, string> = { hearts: '하트순', new: '최신순', comments: '답글순' };
/** Status → badge tone. The word is always shown, so the tone is not the only sign. */
const TONE: Record<Status, string> = { open: 'neutral', review: 'active', progress: 'active', done: 'success', hold: 'warning', rejected: 'danger' };

interface Post {
  id: number; kind: Kind; title: string; body: string; status: Status; hearts: number; comments: number;
  createdAt: string; updatedAt: string; user: string; userName: string; mine: boolean; hearted: boolean;
}
interface Comment { id: number; body: string; kind: 'comment' | 'status'; isAdmin: boolean; createdAt: string; user: string; userName: string }

const when = (iso: string) => (iso ? formatClock(iso) || iso : '');

function StatusBadge({ status }: { status: Status }) {
  return <span className="fb-badge" data-fb-tone={TONE[status]} data-fb-status={status}>{t(FEEDBACK_STATUS[status])}</span>;
}

function HeartButton({ post, onChange }: { post: Post; onChange: (hearts: number, on: boolean) => void }) {
  const press = async () => {
    const r = await api<{ hearts: number; on: boolean }>(`/api/feedback/${post.id}/heart`, {});
    if (r.ok) onChange(r.data.hearts, r.data.on);
  };
  const label = post.hearted ? t('하트 취소 — 지금 {n}', { n: post.hearts }) : t('하트 — 지금 {n}', { n: post.hearts });
  return <button type="button" className={`fb-heart${post.hearted ? ' on' : ''}`} aria-pressed={post.hearted} aria-label={label} title={label}
    onClick={(e) => { e.stopPropagation(); void press(); }}><span aria-hidden="true">{post.hearted ? '♥' : '♡'}</span>{post.hearts}</button>;
}

export function FeedbackPage({ onClose, onChanged }: { onClose: () => void; onChanged: () => void }) {
  const [openId, setOpenId] = useState<number | null>(null);
  return (
    <ShellPage title={t('의견')} page="feedback" sub={t('질문 · 요청 · 버그를 올리고, 공감하는 글에 하트를 누르세요. 하트가 많은 글이 위에 옵니다.')} onClose={onClose}>
      {openId === null
        ? <FeedbackList onOpen={setOpenId} onChanged={onChanged} />
        : <FeedbackItem id={openId} onBack={() => setOpenId(null)} onChanged={onChanged} />}
    </ShellPage>
  );
}

function FeedbackList({ onOpen, onChanged }: { onOpen: (id: number) => void; onChanged: () => void }) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [counts, setCounts] = useState<Record<Status, number> | null>(null);
  const [sort, setSort] = useState<Sort>('hearts');
  const [status, setStatus] = useState<Status | ''>('');
  const [kind, setKind] = useState<Kind | ''>('');
  const [mine, setMine] = useState(false);
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState<{ kind: Kind; title: string; body: string }>({ kind: 'request', title: '', body: '' });

  const load = useCallback(async () => {
    const params = new URLSearchParams({ sort });
    if (status) params.set('status', status);
    if (kind) params.set('kind', kind);
    if (mine) params.set('mine', '1');
    if (q.trim()) params.set('q', q.trim());
    const r = await api<{ posts: Post[]; counts: Record<Status, number> }>(`/api/feedback?${params.toString()}`);
    if (r.ok) { setPosts(r.data.posts); setCounts(r.data.counts); setError(''); } else setError(errorText(r.error));
  }, [sort, status, kind, mine, q]);
  useEffect(() => { void load(); }, [load]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const r = await api<{ post: Post }>('/api/feedback', draft);
    if (!r.ok) { setError(errorText(r.error)); return; }
    setDraft({ kind: 'request', title: '', body: '' });
    setWriting(false);
    onChanged();
    await load();
  };
  const total = counts ? STATUS_ORDER.reduce((n, s) => n + counts[s], 0) : 0;

  return <>
    <div className="fb-bar">
      <div className="fb-filters" role="group" aria-label={t('상태')}>
        <button type="button" className={status === '' ? 'on' : ''} aria-pressed={status === ''} onClick={() => setStatus('')}>{t('전체')} {total}</button>
        {STATUS_ORDER.map((s) => <button key={s} type="button" className={status === s ? 'on' : ''} aria-pressed={status === s} data-fb-filter={s} onClick={() => setStatus(s)}>{t(FEEDBACK_STATUS[s])} {counts?.[s] ?? 0}</button>)}
      </div>
      <span className="grow" />
      <button type="button" className="primary" data-fb-write="" aria-expanded={writing} onClick={() => setWriting((v) => !v)}><IconLabel id="fb-write">{t('글쓰기')}</IconLabel></button>
    </div>
    <div className="fb-bar">
      <select aria-label={t('종류')} value={kind} onChange={(e) => setKind(e.target.value as Kind | '')}>
        <option value="">{t('모든 종류')}</option>{(Object.keys(KIND) as Kind[]).map((k) => <option key={k} value={k}>{t(KIND[k])}</option>)}
      </select>
      <select aria-label={t('정렬')} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
        {(Object.keys(SORT) as Sort[]).map((s) => <option key={s} value={s}>{t(SORT[s])}</option>)}
      </select>
      <label className="fb-mine"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />{t('내 글만')}</label>
      <input className="fb-search" aria-label={t('의견 검색')} placeholder={t('제목 · 내용 검색')} value={q} onChange={(e) => setQ(e.target.value)} />
    </div>
    {writing && <form className="shell-section fb-form" onSubmit={submit} aria-label={t('의견 쓰기')}>
      <h2>{t('의견 쓰기')}</h2>
      <div className="fb-form-row">
        <select aria-label={t('글 종류')} value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as Kind })}>
          {(Object.keys(KIND) as Kind[]).map((k) => <option key={k} value={k}>{t(KIND[k])}</option>)}
        </select>
        <input name="fb-title" aria-label={t('제목')} placeholder={t('제목')} maxLength={200} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
      </div>
      <textarea name="fb-body" aria-label={t('내용')} placeholder={t('내용 (선택)')} rows={5} maxLength={8000} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
      <div className="row"><button type="submit" className="primary" disabled={!draft.title.trim()}>{t('올리기')}</button><button type="button" onClick={() => setWriting(false)}>{t('취소')}</button></div>
    </form>}
    {error && <p className="auth-error" role="alert">{error}</p>}
    {posts.length === 0
      ? <p className="muted" data-fb-empty="">{total === 0 ? t('아직 글이 없습니다. 「글쓰기」로 첫 의견을 올려 보세요.') : t('조건에 맞는 글이 없습니다.')}</p>
      : <ul className="fb-list" aria-label={t('의견 목록')}>
        {posts.map((p) => <li key={p.id} className="fb-row" data-fb-post={p.id}>
          <HeartButton post={p} onChange={(hearts, on) => setPosts((list) => list.map((x) => (x.id === p.id ? { ...x, hearts, hearted: on } : x)))} />
          <button type="button" className="fb-open" aria-label={t('{name} 열기', { name: p.title })} onClick={() => onOpen(p.id)}>
            <span className="fb-line"><span className="fb-kind" data-fb-kind={p.kind}>{t(KIND[p.kind])}</span><span className="fb-title">{p.title}</span><StatusBadge status={p.status} /></span>
            <span className="fb-meta">{p.userName} · {when(p.createdAt)} · {t('답글')} {p.comments}</span>
          </button>
        </li>)}
      </ul>}
  </>;
}

function FeedbackItem({ id, onBack, onChanged }: { id: number; onBack: () => void; onChanged: () => void }) {
  const { user } = useServerSession();
  const admin = user?.role === 'admin';
  const [post, setPost] = useState<Post | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [hearters, setHearters] = useState<string[]>([]);
  const [reply, setReply] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const r = await api<{ post: Post; comments: Comment[]; hearters: string[] }>(`/api/feedback/${id}`);
    if (r.ok) { setPost(r.data.post); setComments(r.data.comments); setHearters(r.data.hearters); setError(''); } else setError(errorText(r.error));
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  const sendReply = async (e: FormEvent) => {
    e.preventDefault();
    const r = await api(`/api/feedback/${id}/comment`, { body: reply });
    if (!r.ok) { setError(errorText(r.error)); return; }
    setReply('');
    await load();
  };
  const setStatus = async (status: Status) => {
    const r = await api(`/api/feedback/${id}/status`, { status, note });
    if (!r.ok) { setError(errorText(r.error)); return; }
    setNote('');
    onChanged();
    await load();
  };
  const remove = async () => {
    const r = await api(`/api/feedback/${id}/delete`, {});
    if (!r.ok) { setError(errorText(r.error)); return; }
    onChanged();
    onBack();
  };

  if (!post) return <><button type="button" onClick={onBack}><IconLabel id="fb-back">{t('목록으로')}</IconLabel></button>{error && <p className="auth-error" role="alert">{error}</p>}</>;
  return <>
    <div className="fb-bar"><button type="button" data-fb-back="" onClick={onBack}><IconLabel id="fb-back">{t('목록으로')}</IconLabel></button></div>
    <article className="shell-section fb-item" data-fb-item={post.id}>
      <div className="fb-line"><span className="fb-kind" data-fb-kind={post.kind}>{t(KIND[post.kind])}</span><h2>{post.title}</h2><StatusBadge status={post.status} /></div>
      <p className="fb-meta">{post.userName} ({post.user}) · {when(post.createdAt)}</p>
      {post.body && <p className="fb-body">{post.body}</p>}
      <div className="fb-bar">
        <HeartButton post={post} onChange={() => void load()} />
        <span className="fb-meta" data-fb-hearters="">{hearters.length > 0 ? t('하트: {names}', { names: hearters.join(', ') }) : t('아직 하트가 없습니다')}</span>
        <span className="grow" />
        {(post.mine || admin) && <button type="button" className="danger" aria-label={t('이 글 삭제')} onClick={() => void remove()}><IconLabel id="delete">{t('삭제')}</IconLabel></button>}
      </div>
    </article>
    {admin && <section className="shell-section" aria-label={t('상태 바꾸기')}>
      <h2>{t('상태 바꾸기')}</h2>
      <input aria-label={t('상태 메모')} placeholder={t('메모 (선택 — 글쓴이에게 함께 전해집니다)')} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="fb-filters" role="group" aria-label={t('상태 고르기')}>
        {STATUS_ORDER.map((s) => <button key={s} type="button" className={post.status === s ? 'on' : ''} aria-pressed={post.status === s} data-fb-set={s} disabled={post.status === s} onClick={() => void setStatus(s)}>{t(FEEDBACK_STATUS[s])}</button>)}
      </div>
    </section>}
    <section className="shell-section" aria-label={t('답글')}>
      <h2>{t('답글')} {post.comments}</h2>
      {comments.length === 0 && <p className="muted">{t('아직 답글이 없습니다.')}</p>}
      <ul className="fb-comments">
        {comments.map((c) => <li key={c.id} className={`fb-comment${c.kind === 'status' ? ' is-status' : ''}`} data-fb-comment={c.kind}>
          <span className="fb-meta"><b>{c.userName}</b>{c.isAdmin && <span className="fb-admin" data-fb-admin="">{t('관리자')}</span>} · {when(c.createdAt)}</span>
          <span className="fb-body">{c.kind === 'status' && <AppIcon id="undo-history" />}{c.body}</span>
        </li>)}
      </ul>
      <form className="fb-form" onSubmit={sendReply} aria-label={t('답글 쓰기')}>
        <textarea name="fb-reply" aria-label={t('답글')} placeholder={t('답글')} rows={3} maxLength={8000} value={reply} onChange={(e) => setReply(e.target.value)} />
        <div className="row"><button type="submit" className="primary" disabled={!reply.trim()}>{t('답글 달기')}</button></div>
      </form>
      {error && <p className="auth-error" role="alert">{error}</p>}
    </section>
  </>;
}
