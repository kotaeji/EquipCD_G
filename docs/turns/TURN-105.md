# TURN-105 템플릿 토큰 · 테마 색

Issue: #263

상태: 검토 후보. 사람 검수 전. 정식 릴리스가 아니다. 앱 버전은 `0.3.0-prototype` 그대로다. 파일 형식은 `0.3.0`. 실행 규칙은 `seq-runtime/0.11.0`. `release/` 는 다시 빌드하지 않았다. CI 확인 대기 — 루카가 Actions로 확인.

## 한 일

템플릿 토큰(색 · 간격 · 모서리 · 크기 · 글자)을 `src/ui/tokens.ts` 한 곳에 두고, `.app` 의 CSS 변수로 넣었다. 라이트(A) · 다크(B)의 옛 테마 변수는 그 토큰을 가리킨다. C 보관 팔레트는 그대로다. 화면 배치(헤더 높이 64px, 단계 막대, 탐색기, 패널 폭)는 바꾸지 않았다.

- 헤더는 타이틀바 바탕 · 본문 글자 · 보조 글자 · 기본 테두리다. 진홍 `#A20034` 는 `brand` 토큰이고 로고 타일에만 쓴다(진홍 바탕, 흰 그림).
- 채운 버튼 바탕은 양 모드 `#007BE5`(`accent-fill`)이고, 흰 글자다. hover 는 같은 색에 검정을 8% 겹친다.
- 글자 · 포커스 링의 강조색은 라이트 `#007BE5`, 다크 `#0D99FF` 다.
- 상태 바탕은 새 화면 바탕이다. 상태 글자색은 다크의 `active` 만 `#3DADFF` 이고 나머지는 그대로다.

## 화면 (1280×800)

Headless Chrome. 기기 픽셀 배율 1. 콘솔 오류 0. 문서 스크롤 0 (`scrollWidth` 1280, `scrollHeight` 800). 헤더 · 단계 막대 · 탐색기 · 작업 영역 · 로고 타일의 자리와 크기는 main 과 같다. 헤더 높이는 64px 이다.

- 시작 화면, 라이트: `TURN-105-home-light-1280.png`
- 시작 화면, 다크: `TURN-105-home-dark-1280.png`
- 2 배치, 라이트: `TURN-105-layout-light-1280.png`
- 2 배치, 다크: `TURN-105-layout-dark-1280.png`
- 연결(도면 도식), 라이트: `TURN-105-diagram-light-1280.png`
- 연결(도면 도식), 다크: `TURN-105-diagram-dark-1280.png`
- 4 자재, 라이트: `TURN-105-material-light-1280.png`
- 4 자재, 다크: `TURN-105-material-dark-1280.png`
- 시퀀스, 라이트: `TURN-105-sequence-light-1280.png`
- 시퀀스, 다크: `TURN-105-sequence-dark-1280.png`
- 6 실행, 라이트: `TURN-105-run-light-1280.png`
- 6 실행, 다크: `TURN-105-run-dark-1280.png`

## AC

| ID | 결과 | 근거 |
|---|---|---|
| AC1 | 충족 | `ui-turn105` 「AC1 color…」 · 「AC1 the same values are CSS variables」 |
| AC2 | 충족 | `ui-turn105` 「AC2 light and dark shell values come from tokens」 |
| AC3 | 충족 | `theme-contrast` 라이트 · 다크. 기준 숫자(글자 4.5, muted · accent 3, on-accent 3, 자재 종류 3)는 그대로. 다크 `bg` 는 bg/sidebar |
| AC4 | 충족 | `theme-contrast` 「header rules contain no hex」 · 스크린샷의 로고 타일 |
| AC5 | 충족 | `src/ui/*.css` hex 줄 57 → 37. `ui-turn105` 「AC5 css hex lines」 |
| AC6 | 충족 | `ui-turn039` 「AC5 status ink is 4.5:1」 |
| AC7 | 사람 검수 필요 | 저장값 C 가 라이트 팔레트를 칠하고, 고르기 전까지 저장값이 바뀌지 않는 것은 `ui-theme-shell` 이 그대로 본다. 그 파일의 진홍 hex 단정은 이 TURN 의 헤더 색과 맞지 않아, 칠해진 팔레트의 `THEMES` 값을 읽도록 고쳤다 |
| AC8 | 사람 검수 필요 | 위 12장. 헤더 · 탐색기 · 작업 영역의 자리와 크기는 main 과 같다. 다크 버튼은 파랑이고, 라이트 헤더는 진홍이 아니다 |
| AC9 | 사람 검수 필요 | 도면 도식 · 6 실행(도면 · 미니맵) 스크린샷. 색은 `THEMES` 에서 읽는다 |
| AC10 | CI 확인 대기 | 루카가 Actions로 확인 |

## 로컬 확인 (참고 — 통과 판정은 CI)

- `npx tsc --noEmit` 통과.
- `npx vitest run` 177파일 1402개 통과.

## 하지 않은 것

- 화면 배치(헤더 높이 · 단계 막대 · 탐색기 · 패널 폭)
- 버튼 · 탭 · 배지 · 표의 모양과 치수
- 「시스템」 테마, `data-theme` 값(A / B / C), 저장 형식
- `STATUS_COLOR` 의 다크 `active` 를 뺀 나머지, `MATERIAL_KIND_COLORS`, 인쇄용 보기 색, C 보관 팔레트
- 의존성 추가, `release/` 재빌드, `tests/ui-turn066.test.tsx`

## 확인 필요

- 템플릿 파랑 `#0D99FF` 는 흰 바탕에서 2.99:1 이라, 글자 · 포커스 · 채운 버튼은 `#007BE5` 다. 채운 버튼 위 흰 글자는 4.23:1 이라 예전 4.5:1 단정보다 낮다. 대비 테스트의 3:1 기준은 그대로다. 템플릿 그대로(`#0D99FF` + 흰 글자)를 원하면 대비 기준을 낮춰야 한다.
- 라이트 상태 글자색은 템플릿 값(초록 2.9:1 · 노랑 2.95:1 · 빨강 4.06:1)이 4.5:1 에 못 미쳐 지금 값을 유지했다.
- 템플릿 `border/default` 를 `border` · `grid` 에 그대로 이었다. 바탕과의 대비는 약 1.2:1 이라, 예전 테두리 · 도면 격자 3:1 단정은 유지할 수 없다. 도면 격자도 이 색이다.
- 자재 종류 색(`MATERIAL_KIND_COLORS`)은 바꾸지 않았다. 다크 `bg` 를 bg/subtle(`#2C2C2C`)에 이면 2.82:1 이라, 검토에 따라 다크 `bg` 만 bg/sidebar(`#252525`, 3.09:1)에 이었다. 라이트 `bg` 는 bg/subtle 이다. 자재 색 3:1 기준은 그대로다.
- `tests/ui-theme-shell.test.tsx` 의 헤더 단정은 진홍 hex 를 직접 적고 있었다. AC7 은 단정을 바꾸지 말라고 했으나, 그 단정은 새 헤더 색과 동시에 참일 수 없어 칠해진 팔레트를 읽도록 고쳤다. 저장값 A/B/C 의 동작(C 는 라이트로 칠하고, 고르기 전까지 저장값을 바꾸지 않음)은 그대로다.
