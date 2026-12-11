# TURN-111 마무리 — 미뤄 둔 것 · 글자 · 여백

Issue: #275

상태: 검토 후보. 사람 검수 전. 정식 릴리스가 아니다. 앱 버전은 `0.3.0-prototype` 그대로다. 파일 형식은 `0.3.0`. 실행 규칙은 `seq-runtime/0.11.0`. `release/` 는 다시 빌드하지 않았다. CI 확인 대기 — 루카가 Actions로 확인.

## 한 일

앞 TURN 에서 미룬 다섯 가지와, 본문 제목 · 여백 · 상태 줄을 템플릿 토큰에 맞췄다.

- 접힌 사이드바의 단계 상태 점은 보이는 크기 8×8 그대로다. 누르는 자리는 24×24 이고, 번호 버튼(24×24)과 세로로 2px 떨어져 겹치지 않는다. `aria-label` · `title` 은 그대로다. 누르면 남은 항목 팝업이 열린다.
- 홈의 「저장 안 됨」 기호는 `●` 다. 색은 확인 필요와 같은 미정 색이다. 「작업 중」은 `▶`, 「저장됨」은 `○` 다.
- 보기 설정 세 탭의 묶음 사이는 16px 다. 모양의 「테마」 · 「헤더 배너」 · 「무늬」 · 「겹침 세기」는 `label/section`(11px Medium, `text/secondary`)이다.
- 「해결 행 펼치기」와 가동 조건 「표시 옵션」의 체크박스와 글자는 한 줄 · 가운데 맞춤이다. 시트 안의 체크박스 줄도 같은 규칙이다.
- 「선」 배너 획은 굵기 2 이상, 불투명도 0.5 다. 겹침 「약하게」(0.15)에서 라이트 · 다크 모두 무늬가 보인다.
- 화면 제목은 `title/lg`(18px Bold, 줄 높이 26px)다. 구역 제목(시트 · 속성 · 카드 · 레일)은 `title/md`(15px Bold, 22px)다. 제목 아래 설명은 `body/md` `text/secondary` 다. 인쇄용 보기와 보고서의 24px 제목은 그대로다.
- 홈과 1~6 단계 본문의 바깥 여백은 24px, 구역 사이는 16px, 카드 · 시트 안쪽은 16px 다. 도면 노드 · 3D · 타이밍 차트 · 인쇄용 보기 안쪽 치수는 그대로다. 도면 캔버스 최소 높이는 320px 이다.
- 상태 줄은 높이 32px, 글자 `body/sm`, 바탕 `bg/sidebar`, 위 테두리 `border/default` 다. `.app` 마지막 행도 32px 이라 본문 행이 16px 커진다. 안의 버튼은 24px 다. 글과 순서는 그대로다.
- 빈 화면 · 안내 상자 · 알림 카드의 모서리는 `radius/md`, 안쪽은 12px, 글자는 `body/md` 다.

## 지운 CSS

`src/ui/styles.css` 1375줄 → 1362줄. 지운 선택자는 `src/` 에서 쓰이지 않는다.

- 옛 `.app` 격자: `44px 44px …`, `44px 64px …`, `48px 64px …`, `.app > .stepper` 자리
- 옛 단계 막대(`.stepper` 가로 막대, `.stepper .goal`, 52px 단계 높이, 배지 1px 숨김)
- 옛 칸 `.left` · `.center` · `.right` · `.bottom` · `.wspanel` · `.crumb`
- 옛 탐색기 `.exhead` · `.exsec` · `.exlist` · `.exrecent`
- 옛 시작 화면 `.home-summary` · `.home-cards` · `.home-card` (`.home-recent` 는 저장 안 된 작업에 아직 쓴다)
- 옛 도면 열 `232px 1fr 320px` · `196px …` 과 `@media (min-width: 1700px)` 의 탐색기 280px

## 화면

Headless Chrome. 기기 픽셀 배율 1. 콘솔 오류 0. 1280×800 에서 `.app` 행은 `40px 728px 32px`, 배너를 켜면 `72px 696px 32px` 다. 상태 줄 높이는 32px, 화면 제목은 18px Bold 다. 1024 · 1280 · 1440 에서 문서 가로 스크롤 0, 세로는 800. 레일의 상태 점은 누르는 자리 24×24, 보이는 점 8×8, 번호 버튼과 겹치지 않고, 누르면 남은 항목 팝업이 열린다. 「해결 행 펼치기」와 「표시 옵션」 체크박스의 세로 중심은 글자 줄과 같다.

- 홈, 라이트: `TURN-111-home-light-1280.png`
- 홈, 다크: `TURN-111-home-dark-1280.png`
- 1 입력, 라이트: `TURN-111-1-library-light-1280.png`
- 1 입력, 다크: `TURN-111-1-library-dark-1280.png`
- 2 배치 · 연결, 라이트: `TURN-111-2-layout-light-1280.png`
- 2 배치 · 연결, 다크: `TURN-111-2-layout-dark-1280.png`
- 3 속성, 라이트: `TURN-111-3-attributes-light-1280.png`
- 3 속성, 다크: `TURN-111-3-attributes-dark-1280.png`
- 4 시퀀스, 라이트: `TURN-111-4-sequence-light-1280.png`
- 4 시퀀스, 다크: `TURN-111-4-sequence-dark-1280.png`
- 5 점검, 라이트: `TURN-111-5-check-light-1280.png`
- 5 점검, 다크: `TURN-111-5-check-dark-1280.png`
- 6 실행, 라이트: `TURN-111-6-run-light-1280.png`
- 6 실행, 다크: `TURN-111-6-run-dark-1280.png`
- 레일(남은 항목 팝업), 라이트: `TURN-111-rail-light-1280.png`
- 보기 설정 모양, 라이트: `TURN-111-settings-look-light-1280.png`
- 보기 설정 작업, 라이트: `TURN-111-settings-work-light-1280.png`
- 보기 설정 화면, 라이트: `TURN-111-settings-screen-light-1280.png`
- 1024×800 홈, 라이트: `TURN-111-home-light-1024.png`
- 1024×800 2 배치 · 연결, 라이트: `TURN-111-layout-light-1024.png`
- 선 무늬 · 겹침 약하게, 라이트: `TURN-111-line-weak-light-1280.png`
- 선 무늬 · 겹침 약하게, 다크: `TURN-111-line-weak-dark-1280.png`

## AC

| ID | 결과 | 근거 |
|---|---|---|
| AC1 | 충족 | `ui-turn111` 「AC1」. 누르는 자리 24×24, 점 8×8, 번호와 겹치지 않음, 팝업이 열림. 위 레일 스크린샷 |
| AC2 | 충족 | `ui-turn111` 「AC2」. `● 저장 안 됨` · `▶ 작업 중`. `?` 는 홈 배지에 없음. 위 홈 스크린샷 |
| AC3 | 충족 | `ui-turn111` 「AC3」. legend 는 `label/section` · `text/secondary`, 묶음 간격 `space/16`. 위 설정 세 탭 |
| AC4 | 충족 | `ui-turn111` 「AC4」. 체크박스와 글자 세로 중심 차이 0, 줄 높이 24px. 위 6 실행 스크린샷. 사람 검수는 스크린샷 |
| AC5 | 충족 | `ui-turn111` 「AC5」. 선 획 2 이상, 불투명도 0.5. 위 선 무늬 라이트 · 다크 |
| AC6 | 충족 | `ui-turn111` 「AC6」. 화면 제목 `title/lg`, 구역 제목 `title/md`. 본문 CSS 에 `fs-h1` 없음. 인쇄용 보기는 24px 유지 |
| AC7 | 충족 | `ui-turn111` 「AC7」. 홈 · sparse · 단계 바깥 24px, 구역 사이 · 시트 안쪽 16px |
| AC8 | 충족 | `ui-turn111` 「AC8」. 마지막 행 · 상태 줄 32px, 버튼 24px. 위 측정 `40 728 32` |
| AC9 | 충족 | `ui-turn111` 「AC9」. 위 지운 선택자. `styles.css` 1375 → 1362 |
| AC10 | 사람 검수 필요 | 1024 · 1280 · 1440 문서 가로 스크롤 0, 세로 800. 배너 켠 1024 · 1440 도 같다. 위 1024 스크린샷 |
| AC11 | 충족 | `src/ui/*.css` hex 줄 37 → 37. `theme-contrast` 통과. `ui-turn111` 「AC11」 |
| AC12 | 사람 검수 필요 | 위 22장 |
| AC13 | CI 확인 대기 | 루카가 Actions로 확인 |

## 로컬 확인 (참고 — 통과 판정은 CI)

- `npx tsc --noEmit` 통과.
- `npx vitest run` 183파일 1456개 통과.

## 하지 않은 것

- 화면 구성 · 요소의 자리 · 동작, 새 기능
- 옛 `--sp-*` · `--fs-*` · `--r-*` 를 전부 새 토큰으로 바꾸는 일
- 테두리 · 격자 색, 사이드바의 라이트 / 다크, 단계 목록 접기, 프로젝트 카드의 도면 축소판
- 도면 노드 · 3D · 타이밍 차트 · SFC · 인쇄용 보기의 치수와 색. 2단계 방 계산(`screenRoom.ts`)의 상태 줄 48px 도 그대로라 팔레트 맞춤 계산은 이전과 같다
- 새 색 값, 의존성, `release/` 재빌드, `tests/ui-turn066.test.tsx`

## 확인 필요

- 화면 제목이 24px 에서 18px 로 작아진다(템플릿 `title/lg`).
- 상태 줄이 48px 에서 32px 로 낮아진다. 템플릿에는 상태 줄이 없어 줄 높이 토큰에 맞췄다.
- 2 배치 · 연결의 단계 바깥 여백도 24px 다. 도면 캔버스 최소 높이는 320px 로 두었다.
