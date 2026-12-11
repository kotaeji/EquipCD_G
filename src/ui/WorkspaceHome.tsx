import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { formatClock } from '../storage/drafts';
import type { UserTemplate } from '../model/userTemplates';
import type { SampleKind, StarterSpec } from '../model/starter';
import { AppIcon, IconLabel } from './Icon';
import { StarterHome } from './StarterHome';
import { StatusMark } from './StatusMark';
import { EmptyState } from './EmptyState';
import { ECD_TABLE } from './dataTable';
import { EMPTY } from './problemCopy';
import { TOUR_AGAIN, TOUR_BUTTON } from './tour';
import type { StatusKey } from './status';
import type { ProjectListRow } from './WorkspacePanels';
import './workspace-home.css';

/** Home chip. The open project is 작업 중. Another open tab with unsaved edits is 저장 안 됨. The rest are 저장됨. */
export function projectHomeStatus(row: ProjectListRow): { status: StatusKey; word: string; mark?: string } {
  if (row.current) return { status: 'active', word: '작업 중' };
  // ● matches the top-bar save chip. ? stays on 확인 필요.
  if (row.open && row.dirty) return { status: 'undetermined', word: '저장 안 됨', mark: '●' };
  return { status: 'pending', word: '저장됨' };
}

function savedLine(row: ProjectListRow): string {
  if (row.savedRevision === null || !row.savedAt) return '저장 안 됨';
  const when = formatClock(row.savedAt);
  return when ? `rev ${row.savedRevision} · ${when}` : `rev ${row.savedRevision}`;
}

function onActivateKey(e: KeyboardEvent, run: () => void) {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  if (e.target !== e.currentTarget) return;
  e.preventDefault();
  run();
}

export function WorkspaceHome({
  wsName, rows, homeView, onHomeView, emphasizeTour, tourSeen, onTour, onBlank, onSample, onManage, onOpen,
  templates, onOpenSample, onCreateStarter, unsaved, projectsOnly = false,
}: {
  wsName: string;
  rows: ProjectListRow[];
  homeView: 'card' | 'table';
  onHomeView: (view: 'card' | 'table') => void;
  emphasizeTour: boolean;
  tourSeen: boolean;
  onTour: (opener: HTMLElement) => void;
  onBlank: () => void;
  onSample: () => void;
  onManage: () => void;
  onOpen: (row: ProjectListRow) => void;
  templates: UserTemplate[];
  onOpenSample: (kind: SampleKind) => void;
  onCreateStarter: (spec: StarterSpec) => boolean;
  unsaved: ReactNode;
  /** Sidebar 「프로젝트」: only the project list, without the tour, gallery and notes. */
  projectsOnly?: boolean;
}) {
  const [wizard, setWizard] = useState(false);
  const tour = <div className={`home-tour${emphasizeTour ? ' is-primary' : ''}`}>
    {emphasizeTour && <p>일곱 걸음 안에 1~6단계가 하는 일을 보고, 예제를 실행해 볼 수 있습니다.</p>}
    <button type="button" className={`btn-main tour-cta ${emphasizeTour ? 'primary' : 'secondary'}`}
      data-tour-start data-tour-offer={emphasizeTour ? 'primary' : tourSeen ? 'again' : 'quiet'}
      onClick={(e) => onTour(e.currentTarget)}>{tourSeen ? TOUR_AGAIN : TOUR_BUTTON}</button>
  </div>;
  return <div className="workspace home-main" data-home-view={homeView} data-home-tab={projectsOnly ? 'projects' : 'start'}>
    <header className="home-head">
      <div className="home-head-copy">
        <h1 className="home-title">{wsName}</h1>
        <p>프로젝트를 골라 이어서 하거나 새로 만듭니다</p>
      </div>
      <div className="home-head-actions">
        <div className="home-view" role="group" aria-label="보기">
          <button type="button" className="icon" aria-pressed={homeView === 'card'} aria-label="카드" title="카드" onClick={() => onHomeView('card')}><AppIcon id="home-card" /></button>
          <button type="button" className="icon" aria-pressed={homeView === 'table'} aria-label="목록" title="목록" onClick={() => onHomeView('table')}><AppIcon id="home-list" /></button>
        </div>
        <button type="button" className="btn-main secondary" onClick={() => setWizard(true)}><IconLabel id="starter">뼈대부터</IconLabel></button>
        <button type="button" className="btn-main primary" data-home-new="" onClick={onBlank}><IconLabel id="new-project">새 프로젝트</IconLabel></button>
      </div>
    </header>
    {emphasizeTour && !projectsOnly && tour}
    {unsaved}
    {wizard
      ? <StarterHome wizard templates={templates} onCancelWizard={() => setWizard(false)} onOpenSample={onOpenSample} onCreate={onCreateStarter} />
      : <>
        <section className="home-sec" aria-label="모든 프로젝트">
          <div className="home-sec-head">
            <h2 className="home-sec-title">모든 프로젝트</h2>
            <span className="home-count" data-home-count={rows.length}>{rows.length}</span>
            <button type="button" className="btn-main secondary" onClick={onManage}>프로젝트 관리</button>
          </div>
          {rows.length === 0
            ? <EmptyState symbol="○" line={EMPTY.projects} actions={[{ label: '새 프로젝트', onClick: onBlank }, { label: '예제', onClick: onSample }]} />
            : homeView === 'card'
              ? <div className="home-project-grid" data-home-projects="">
                {rows.map((row, i) => {
                  const mark = projectHomeStatus(row);
                  return <button key={row.id} type="button" className="home-project" data-home-project={row.id} aria-label={`${row.name} 열기`}
                    onClick={() => onOpen(row)} onKeyDown={(e) => onActivateKey(e, () => onOpen(row))}>
                    <span className="home-project-art" aria-hidden="true"><AppIcon id="project" size="md" /></span>
                    <span className="home-project-body">
                      <span className="home-project-line">
                        <span className="proj-dot" data-level={String((i % 4) + 1)} aria-hidden="true" />
                        <span className="home-project-name" title={row.name}>{row.name}</span>
                        <StatusMark status={mark.status} word={mark.word} mark={mark.mark} />
                      </span>
                      <span className="home-project-meta">{savedLine(row)}</span>
                    </span>
                  </button>;
                })}
              </div>
              : <table className={`${ECD_TABLE} grid home-project-table`} data-home-projects="">
                <thead><tr><th>이름</th><th>상태</th><th>rev</th><th>저장 시각</th><th></th></tr></thead>
                <tbody>
                  {rows.map((row, i) => {
                    const mark = projectHomeStatus(row);
                    const when = row.savedRevision === null || !row.savedAt ? '저장 안 됨' : (formatClock(row.savedAt) || '저장 안 됨');
                    return <tr key={row.id} role="button" tabIndex={0} data-home-project={row.id} aria-label={`${row.name} 열기`}
                      onClick={() => onOpen(row)} onKeyDown={(e) => onActivateKey(e, () => onOpen(row))}>
                      <td className="home-name-cell">
                        <span className="home-project-line">
                          <span className="proj-dot" data-level={String((i % 4) + 1)} aria-hidden="true" />
                          <span className="home-project-name" title={row.name}>{row.name}</span>
                        </span>
                      </td>
                      <td><StatusMark status={mark.status} word={mark.word} mark={mark.mark} /></td>
                      <td>{row.savedRevision === null ? '—' : row.savedRevision}</td>
                      <td>{when}</td>
                      <td><button type="button" onClick={(e) => { e.stopPropagation(); onOpen(row); }}>열기</button></td>
                    </tr>;
                  })}
                </tbody>
              </table>}
        </section>
        {!projectsOnly && <StarterHome wizard={false} templates={templates} onCancelWizard={() => setWizard(false)} onOpenSample={onOpenSample} onCreate={onCreateStarter} />}
      </>}
    {!emphasizeTour && !projectsOnly && tour}
    {!projectsOnly && <p className="muted home-note">JSON 가져오기: 원본은 덮어쓰지 않고 새 탭으로 엽니다. Workspace 묶음은 「파일 묶음」에서 가져옵니다.</p>}
  </div>;
}
