# TURN-108 공통 컴포넌트 치수 · 모양

Issue: #269

상태: 검토 후보. 사람 검수 전. 정식 릴리스가 아니다. 앱 버전은 `0.3.0-prototype` 그대로다. 파일 형식은 `0.3.0`. 실행 규칙은 `seq-runtime/0.11.0`. `release/` 는 다시 빌드하지 않았다. CI 확인 대기 — 루카가 Actions로 확인.

## 한 일

본문 · 패널 · 대화 상자의 버튼 · 입력 칸 · 탭 · 배지 · 표 · 카드를 템플릿 치수로 맞췄다. 동작 · 글 · 자리는 그대로다.

- 버튼 높이 `--size-control-h`(28px), 모서리 `--radius-md`(6px), 글자 `--body-md-strong`. 작은 버튼은 24px · `--body-sm`. 아이콘 버튼은 28×28, 작은 아이콘 버튼은 24×24.
- 채운 버튼은 `--accent-fill` 과 흰 글자. hover 는 검정 8% 겹침.
- 테두리 버튼 바탕은 `--bg-canvas`, 테두리는 `--border-strong`. `--selected` 는 켜진 버튼 · 고른 탭 · 고른 줄에만 쓴다.
- 입력 칸 · `select` 는 28px, 모서리 6px. 포커스 때 테두리가 `--accent` 이고 포커스 링은 2px 그대로다.
- 밑줄 탭은 32px. 고르지 않은 탭은 `--text-secondary`, 고른 탭은 `--text-primary` · Medium · 아래 2px `--accent`. ← → Home End 는 그대로다.
- 배지는 알약 · 높이 20px · `--caption` Medium. 완료 · 가정 · 오류 · 대기 · 미정 · 진행 중은 상태 바탕 토큰 위 지금 글자색이다. `.badge.acc` 만 대비가 4.5:1 에 못 미쳐 테두리 모양으로 남겼다.
- 표 머리줄은 32px · `--bg-subtle` · `--body-sm`. 본문 줄은 최소 32px. hover 는 `--bg-hover`, 고른 줄은 `--bg-selected`.
- 카드와 대화 상자 모서리는 `--radius-lg`(8px). 카드 안쪽 여백은 `--space-16`.

## 화면 (1280×800)

Headless Chrome. 기기 픽셀 배율 1. 콘솔 오류 0. 1280×800 문서 스크롤 0. 1024×800 · 1440×800 도 가로 스크롤 0. 보이는 테두리 버튼은 28px · 모서리 6px 이고, 라이트 바탕은 `rgb(255, 255, 255)`, 다크 바탕은 `rgb(30, 30, 30)` 이다. 에셋 카드 모서리는 8px. 보기 설정 대화 상자는 560×640, 모서리 8px, 창 안에 들어온다.

- 시작 화면, 라이트: `TURN-108-home-light-1280.png`
- 시작 화면, 다크: `TURN-108-home-dark-1280.png`
- 1 입력, 라이트: `TURN-108-input-light-1280.png`
- 1 입력, 다크: `TURN-108-input-dark-1280.png`
- 에셋(카드), 라이트: `TURN-108-cards-light-1280.png`
- 에셋(카드), 다크: `TURN-108-cards-dark-1280.png`
- 2 배치, 라이트: `TURN-108-layout-light-1280.png`
- 2 배치, 다크: `TURN-108-layout-dark-1280.png`
- 연결, 라이트: `TURN-108-diagram-light-1280.png`
- 연결, 다크: `TURN-108-diagram-dark-1280.png`
- 3 속성, 라이트: `TURN-108-attributes-light-1280.png`
- 3 속성, 다크: `TURN-108-attributes-dark-1280.png`
- 4 시퀀스, 라이트: `TURN-108-sequence-light-1280.png`
- 4 시퀀스, 다크: `TURN-108-sequence-dark-1280.png`
- 5 점검, 라이트: `TURN-108-check-light-1280.png`
- 5 점검, 다크: `TURN-108-check-dark-1280.png`
- 6 실행, 라이트: `TURN-108-run-light-1280.png`
- 6 실행, 다크: `TURN-108-run-dark-1280.png`
- 보기 설정, 라이트: `TURN-108-settings-light-1280.png`

## AC

| ID | 결과 | 근거 |
|---|---|---|
| AC1 | 충족 | `ui-turn108` 「AC1」. 버튼 28px · 작은 버튼 24px · 모서리 6px. 도면 · 3D · 인쇄 · 차트 밖에는 버튼 · 탭 · 표의 `44px` · `46px` 높이가 없다 |
| AC2 | 충족 | `ui-turn108` 「AC2」. 테두리 버튼 바탕 `--bg-canvas`. 위 스크린샷에서 저장 · 다음 단계만 채운 파랑이다 |
| AC3 | 충족 | `ui-turn108` 「AC3」. 입력 · `select` 28px · 모서리 6px · 포커스 테두리 `--accent` |
| AC4 | 충족 | `ui-turn108` 「AC4」 · `ui-turn008` · `ui-turn009`. 탭 32px · 고른 탭 2px `--accent`. ← → Home End |
| AC5 | 충족 | `ui-turn108` 「AC5」. 알약 20px. 완료 · 가정 · 오류 · 대기 · 미정 · 진행 중은 4.5:1 이상. `.badge.acc` 는 테두리. 기호 ✓ △ ? ! ○ ▶ 그대로 |
| AC6 | 충족 | `ui-turn108` 「AC6」 · `ui-turn068`. 머리줄 `--bg-subtle` · 본문 `--size-row-h` · 고른 줄 `--bg-selected`. 시퀀스 스크린샷 |
| AC7 | 충족 | `ui-turn108` 「AC7」. 카드 · 대화 상자 `--radius-lg`. 카드 여백 `--space-16`. 에셋 카드 · 보기 설정 스크린샷 |
| AC8 | 충족 | `theme-contrast` 기준 숫자(글자 4.5, muted · accent 3, on-accent 3) 그대로. 테두리 버튼 글자는 캔버스 위 4.5:1 이상 (`ui-turn108` 「AC8」) |
| AC9 | 사람 검수 필요 | 로컬 Chrome 1024 · 1280 · 1440 에서 문서 가로 스크롤 0. 위 18장에서 버튼 글이 잘리거나 겹치지 않는다. 보기 설정은 창 안에 있다 |
| AC10 | 충족 | `src/ui/*.css` hex 줄 37 → 37. `ui-turn108` 「AC10」 |
| AC11 | 사람 검수 필요 | 위 18장과 보기 설정 1장 |
| AC12 | CI 확인 대기 | 루카가 Actions로 확인 |

## 로컬 확인 (참고 — 통과 판정은 CI)

- `npx tsc --noEmit` 통과.
- `npx vitest run` 180파일 1426개 통과.

## 하지 않은 것

- 화면 구성 · 글 · 동작, 컴포넌트 새로 만들기
- 타이틀바 · 상단바의 높이(40px · 48px)와 그 안의 28px 아이콘 버튼
- 사이드바 줄 높이 32px, 접힌 레일의 8px 단계 점, 라이트/다크 전환의 채운 모양
- 시작 화면의 칸 배치(TURN-109), 헤더 배너 · 설정(TURN-110)
- 도면 노드 · 3D · 인쇄용 보기 · 타이밍 차트 · SFC 도식의 치수와 색. 배치 보드의 장비 칩(56px)도 그대로다
- `STATUS_COLOR`, 자재 종류 색, 새 색 값, 의존성, `release/` 재빌드, `tests/ui-turn066.test.tsx`

## 확인 필요

- 본문의 큰 버튼(44px · 안내 52px)이 28px 가 되어 화면이 촘촘하다. 터치 화면에서는 누르기 작다.
- 라이트 상태 글자색은 템플릿 값이 4.5:1 에 못 미쳐 지금 값이다. 배지 바탕만 템플릿 값이다.
- `.badge.acc`(강조색 글자)는 라이트 `#007BE5` / `#D6EBFF` 이 3.46:1, 다크 `#0D99FF` / `#173A5C` 이 3.91:1 이라 알약 바탕을 칠하지 않고 테두리를 남겼다. 새 색은 만들지 않았다.
- 사이드바 맨 아래 라이트/다크는 줄 높이 32px 이고, 고른 쪽은 채운 파랑이다(TURN-105 · 107). 이번 28px · 선택 바탕 규칙과 다르므로 그대로 두었다.
- 접힌 사이드바의 단계 표시는 8px 점이다. 트리의 좁은 상태 표식은 너비 22px 를 유지한다.
- 3D 가동 조건 버튼의 `min-height: 44px` 은 줄바꿈용이라 그대로 두었다.
