import { useState, type ReactNode } from 'react';
import { IconLabel } from './Icon';
import { Tabs } from './Tabs';
import { TOUR_AGAIN, TOUR_BUTTON } from './tour';
import {
  appearanceOf,
  BANNER_OVERLAYS,
  BANNER_PRESETS,
  type BannerOverlay,
  type BannerPreset,
  type UserView,
} from './viewSettings';
import { BannerArt } from './BannerArt';

const PRESET_LABEL: Record<BannerPreset, string> = {
  line: '선',
  blueprint: '도면 격자',
  network: '네트워크',
  solid: '단색',
};
const OVERLAY_LABEL: Record<BannerOverlay, string> = {
  0: '없음',
  0.15: '약하게',
  0.35: '강하게',
};

type ViewTab = 'look' | 'work' | 'screen';

export function ViewSettingsForm({
  view, setView, onTheme, onFollowSystem, visualToggle, screenNote, onTour, onResetLayout, onClose,
}: {
  view: UserView;
  setView: (update: (v: UserView) => UserView) => void;
  onTheme: (mode: 'light' | 'dark') => void;
  onFollowSystem: () => void;
  visualToggle: ReactNode;
  screenNote: ReactNode;
  onTour: () => void;
  onResetLayout: () => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<ViewTab>('look');
  const themeChoice = view.followSystem ? 'system' : appearanceOf(view.theme) === 'dark' ? 'dark' : 'light';
  const setPreset = (preset: BannerPreset) => setView((v) => ({ ...v, banner: { ...v.banner, preset } }));
  const setOverlay = (overlay: BannerOverlay) => setView((v) => ({ ...v, banner: { ...v.banner, overlay } }));
  return (
    <div className="view-settings">
      <p className="muted">보기만 바꿉니다. 모델, rev, 실행, 선택, 입력은 그대로입니다. 보관된 이전 팔레트는 고를 수 없습니다.</p>
      <Tabs
        label="보기 설정"
        idBase="view-settings"
        value={tab}
        onChange={setTab}
        tabs={[
          {
            id: 'look',
            label: '모양',
            panel: (
              <>
                <fieldset className="view-block">
                  <legend>테마</legend>
                  <div className="choice-row" role="radiogroup" aria-label="테마">
                    <label><input type="radio" name="appearance-theme" value="light" checked={themeChoice === 'light'} onChange={() => onTheme('light')} />라이트</label>
                    <label><input type="radio" name="appearance-theme" value="dark" checked={themeChoice === 'dark'} onChange={() => onTheme('dark')} />다크</label>
                    <label><input type="radio" name="appearance-theme" value="system" checked={themeChoice === 'system'} onChange={() => onFollowSystem()} />시스템</label>
                  </div>
                </fieldset>
                <fieldset className="view-block">
                  <legend>헤더 배너</legend>
                  <label className="draft-toggle">
                    <input type="checkbox" checked={view.banner.on} onChange={(e) => setView((v) => ({ ...v, banner: { ...v.banner, on: e.target.checked } }))} />
                    헤더 배너 보이기
                  </label>
                  <fieldset className="banner-fields" disabled={!view.banner.on}>
                    <fieldset className="view-block">
                      <legend>무늬</legend>
                      <div className="banner-picks" role="radiogroup" aria-label="배너 무늬">
                        {BANNER_PRESETS.map((id) => (
                          <label key={id} className="banner-pick">
                            <input type="radio" name="banner-preset" value={id} disabled={!view.banner.on} checked={view.banner.preset === id} onChange={() => setPreset(id)} />
                            <span className="banner-preview" data-banner-preview={id}><BannerArt preset={id} /></span>
                            {PRESET_LABEL[id]}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    <fieldset className="view-block">
                      <legend>겹침 세기</legend>
                      <div className="choice-row" role="radiogroup" aria-label="겹침 세기">
                      {BANNER_OVERLAYS.map((n) => (
                        <label key={n}>
                          <input type="radio" name="banner-overlay" value={String(n)} disabled={!view.banner.on} checked={view.banner.overlay === n} onChange={() => setOverlay(n)} />
                          {OVERLAY_LABEL[n]}
                        </label>
                      ))}
                      </div>
                    </fieldset>
                    <label className="draft-toggle">
                      <input type="checkbox" disabled={!view.banner.on} checked={view.banner.autoDark} onChange={(e) => setView((v) => ({ ...v, banner: { ...v.banner, autoDark: e.target.checked } }))} />
                      다크에서 자동으로 어둡게
                    </label>
                  </fieldset>
                </fieldset>
              </>
            ),
          },
          {
            id: 'work',
            label: '작업',
            panel: (
              <>
                <label className="draft-toggle"><input type="checkbox" checked={view.autoDraft} onChange={(e) => setView((v) => ({ ...v, autoDraft: e.target.checked }))} />자동 임시 저장</label>
                <p className="muted">켜 두면 마지막 편집 후 5초 뒤에 이 브라우저에만 임시 저장합니다. 「저장」한 내용과 저장 목록은 바꾸지 않습니다.</p>
                <label className="draft-toggle"><input type="checkbox" data-term-hints checked={view.termHints} onChange={(e) => setView((v) => ({ ...v, termHints: e.target.checked }))} />용어 밑줄</label>
                <p className="muted">켜 두면 제목, 탭, 왼쪽 단계 목록, 표 머리에 용어 풀이가 붙습니다. 끄면 밑줄과 풀이가 사라집니다. 모델은 바뀌지 않습니다.</p>
                <label className="confirm-field">확인자 이름
                  <input data-confirmer-name maxLength={60} value={view.confirmerName} aria-label="확인자 이름" onChange={(e) => setView((v) => ({ ...v, confirmerName: e.target.value.slice(0, 60) }))} />
                </label>
                <p className="muted">이 브라우저에만 기억합니다. 로그인이나 인증은 없습니다. 적은 글자를 그대로 남기며, 확인을 누르면 그 이름이 프로젝트 파일의 확인 이력에 들어갑니다. 60자까지입니다.</p>
                <div className="row" style={{ gap: 8 }}>{visualToggle}</div>
              </>
            ),
          },
          {
            id: 'screen',
            label: '화면',
            panel: (
              <>
                <div className="row" style={{ gap: 8 }}>
                  <button type="button" className="btn-main secondary" onClick={onTour}>{view.tourSeen ? TOUR_AGAIN : TOUR_BUTTON}</button>
                </div>
                {screenNote}
                <div className="row">
                  <button type="button" className="btn-main secondary" data-layout-reset="" onClick={onResetLayout}>화면 배치 처음으로</button>
                </div>
                <p className="muted">패널 너비, 접힘, 미니맵, 팔레트, 도움말 칸 위치만 처음으로 되돌립니다. 테마와 이름 표시 같은 다른 설정은 그대로입니다. 확인 없이 바로 적용되고, 알림의 「되돌리기」로 한 번 취소할 수 있습니다.</p>
              </>
            ),
          },
        ]}
      />
      <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn-main secondary" onClick={onClose}><IconLabel id="close">닫기</IconLabel></button></div>
    </div>
  );
}
