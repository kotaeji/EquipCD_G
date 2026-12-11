# TURN-110 헤더 배너 · 설정 › 모양

Issue: #273

상태: 검토 후보. 사람 검수 전. 정식 릴리스가 아니다. 앱 버전은 `0.3.0-prototype` 그대로다. 파일 형식은 `0.3.0`. 실행 규칙은 `seq-runtime/0.11.0`. `release/` 는 다시 빌드하지 않았다. CI 확인 대기 — 루카가 Actions로 확인.

## 한 일

보기 설정을 탭 셋으로 나눴다. 처음 열리는 탭은 「모양」이다. 「작업」과 「화면」의 항목 · 설명 · `data-term-hints` · `data-confirmer-name` · `data-layout-reset` 는 그대로다.

- 모양 › 테마는 라이트 · 다크 · 시스템이다. 시스템은 `prefers-color-scheme` 를 따르고, 켜 둔 동안 그 값이 바뀌면 화면도 바로 바뀐다. 저장값 `view.theme`(A / B / C)는 그대로다. 키는 `followSystem`(기본 `false`)이다.
- 사이드바의 라이트 / 다크와 명령 검색의 테마 명령은 그대로다. 거기서 고르면 `followSystem` 이 꺼지고 그 테마가 된다. 시스템을 따르는 동안 사이드바는 지금 그려진 쪽이 고른 것으로 보인다.
- 모양 › 헤더 배너: 보이기(기본 꺼짐), 무늬 선 · 도면 격자 · 네트워크 · 단색(기본 선), 겹침 없음 `0` · 약하게 `0.15` · 강하게 `0.35`(기본 `0.15`), 다크에서 자동으로 어둡게(기본 켜짐). 배너가 꺼지면 무늬 · 겹침 · 자동 어둡게는 비활성이다.
- 배너를 켜면 타이틀바와 `.app` 첫 행이 72px(`--size-header-banner-h`)다. 끄면 40px 그대로다. 켰을 때 로고 타일은 32×32, 제품 이름은 18px Bold, 그 아래 줄이 「논리 시뮬레이션 · v버전」이다.
- 무늬는 그림 파일 없이 SVG 와 CSS 로 그린다. 색은 `accent/default` · `level/workspace` · `border/strong` · `accent/subtle` 의 CSS 변수만 쓰고, 선 불투명도는 0.5 이하다. 왼쪽 320px 은 `bg/titlebar` 에서 투명으로 가는 가림이다. 오른쪽 보기 설정 · 도움말은 `bg/canvas` 칸 안에 있다. 무늬는 `aria-hidden` 이고 `pointer-events: none` 이다.
- 다크에서 자동 어둡게가 켜져 있고 겹침이 0.35 보다 낮으면, 그릴 때만 0.35 로 올린다. 저장값은 그대로다.
- 인쇄용 보기에는 배너가 없다. 인쇄 CSS 는 헤더 전체를 숨긴다.

## 화면

Headless Chrome. 기기 픽셀 배율 1. 콘솔 오류 0. 1280×800 에서 배너 꺼짐은 헤더 40px · 본문 행 712px, 배너 켜짐은 헤더 72px · 본문 행 680px(차이 32px). 문서 스크롤은 1024 · 1280 · 1440 모두 가로 0, 세로는 800. 1280 에서 도움말 위쪽은 120(헤더 아래). 1440 에서 도움말은 헤더 바로 아래 72 에서 시작한다. 1024 에서 접힌 사이드바 레일은 헤더 아래에서 시작하고, 보기 설정 대화 상자는 화면 안에 있다. 내보내기 메뉴도 1280 화면 안에 있다.

- 배너 꺼짐 홈, 라이트: `TURN-110-home-off-light-1280.png`
- 배너 꺼짐 홈, 다크: `TURN-110-home-off-dark-1280.png`
- 선, 라이트: `TURN-110-home-line-light-1280.png`
- 선, 다크: `TURN-110-home-line-dark-1280.png`
- 도면 격자, 라이트: `TURN-110-home-blueprint-light-1280.png`
- 도면 격자, 다크: `TURN-110-home-blueprint-dark-1280.png`
- 네트워크, 라이트: `TURN-110-home-network-light-1280.png`
- 네트워크, 다크: `TURN-110-home-network-dark-1280.png`
- 단색, 라이트: `TURN-110-home-solid-light-1280.png`
- 단색, 다크: `TURN-110-home-solid-dark-1280.png`
- 2 배치 · 연결(선), 라이트: `TURN-110-layout-line-light-1280.png`
- 2 배치 · 연결(선), 다크: `TURN-110-layout-line-dark-1280.png`
- 보기 설정 모양, 라이트: `TURN-110-settings-look-light-1280.png`
- 보기 설정 모양, 다크: `TURN-110-settings-look-dark-1280.png`
- 보기 설정 작업, 라이트: `TURN-110-settings-work-light-1280.png`
- 보기 설정 화면, 라이트: `TURN-110-settings-screen-light-1280.png`
- 1024×800 배너 켠 홈, 라이트: `TURN-110-home-line-light-1024.png`

## AC

| ID | 결과 | 근거 |
|---|---|---|
| AC1 | 충족 | `ui-turn110` 「AC1」. 모양 · 작업 · 화면, 모양이 먼저, ← → Home End, 작업 · 화면의 기존 항목 |
| AC2 | 충족 | `ui-turn110` 「AC2」. `matchMedia` 모의. 시스템일 때 저장 `theme` C 가 유지되고 화면만 바뀜. 명령 「다크」도 시스템 따르기를 끔 |
| AC3 | 충족 | `ui-turn110` 「AC3」. 사이드바 라이트가 시스템 따르기를 끄고 theme A 로 씀. 새 키 없는 저장은 시스템 꺼짐 · 배너 꺼짐 · 헤더 40px |
| AC4 | 충족 | `ui-turn110` 「AC4」. 켜면 72px · 두 줄 · 로고 32px, 끄면 40px. 위 홈 스크린샷. 측정 40/712/48 → 72/680/48 |
| AC5 | 충족 | `ui-turn110` 「AC5」. 무늬 넷과 미리보기 `data-preset` 일치. `aria-hidden`, `pointer-events: none`. 새 그림 파일 없음. 위 무늬 스크린샷 |
| AC6 | 충족 | `ui-turn110` 「AC6」. 0 · 0.15 · 0.35. 다크 · 자동 어둡게면 그려진 겹침만 0.35, 저장값은 0 |
| AC7 | 충족 | `ui-turn110` 「AC7」. 가림 320px, 오른쪽 칸은 `bg/canvas` · `radius/lg` · `space/4`. 배너 켠 채 보기 설정 · 도움말이 열림. 사람 검수는 위 스크린샷 |
| AC8 | 충족 | `ui-turn110` 「AC8」. 다시 열면 네트워크 · 0.35 · 자동 어둡게 꺼짐이 남음. 틀린 저장값은 기본 |
| AC9 | 충족 | `ui-turn110` 「AC9」. 인쇄용 보기에 배너 없음. 1024 · 1280 · 1440 가로 스크롤 0, 본문 행만 32px 감소. 위 1024 · 배치 스크린샷 |
| AC10 | 충족 | `src/ui/*.css` hex 줄 37 → 37. `ui-turn110` 「AC10」 |
| AC11 | 사람 검수 필요 | 위 17장 |
| AC12 | CI 확인 대기 | 루카가 Actions로 확인 |

## 로컬 확인 (참고 — 통과 판정은 CI)

- `npx tsc --noEmit` 통과.
- `npx vitest run` 182파일 1446개 통과.

## 하지 않은 것

- 사용자 그림 올리기, 그림 파일 프리셋, 템플릿의 `ai` · `sequence` 무늬
- 보기 설정을 별도 화면으로 만들기, 워크스페이스 · 계정 · 알림 설정
- `view.theme` 의 값 · 뜻, C 보관 팔레트, `data-theme` · `data-appearance` 이름
- 상단바 · 사이드바 · 본문의 내용(배너 높이만큼 아래로 밀리는 것 말고)
- 새 색 값, 의존성, `release/` 재빌드, `tests/ui-turn066.test.tsx`

## 확인 필요

- 템플릿의 배너 그림(PNG)은 쓰지 않고 무늬 넷을 코드로 그렸다. 템플릿 그림과 모양이 다르다.
- 사이드바 맨 아래의 라이트 / 다크 전환은 남겼다. 설정에만 두려면 TURN-111 에서 뺄 수 있다.
- 배너 기본값은 꺼짐이다. 켜면 본문 행이 세로로 32px 줄어든다.
