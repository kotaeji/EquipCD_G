# TURN-104 삭제 안내 문장 세 함수 단위 테스트 (TURN-102 빈틈)

Issue: #261

상태: 검토 후보. 사람 검수 전. 정식 릴리스가 아니다. 앱 버전은 `0.3.0-prototype` 그대로다. `src/` 는 고치지 않았다. `release/` 는 다시 빌드하지 않았다. CI 확인 대기 — 루카가 Actions로 확인.

## 한 일

`tests/delete-impact-usage.test.ts` 에 `signalDeleteDetail` · `positionDeleteDetail` · `stepDeleteDetail` 테스트 4개(70줄)를 더했다. TURN-102 Issue 가 이 세 함수를 「이미 테스트에서 불리는 함수」라고 잘못 적어 빠졌던 것이다.

기대값은 숫자나 문장을 적지 않고 `*Usage` 함수의 결과와 비교한다: 쓰이는 대상은 「쓰임 글로 시작하고 그보다 길다」, 안 쓰이는 대상은 `null`, 세 함수의 뒷문장은 서로 다르다.

## 검증 고리를 처음 써 본 결과 — 「미검증」으로 끝났다

초안은 맥의 로컬 LLM(`local-coder`)이 새 검증 고리(`~/llm-gw/mcp/local_loop.py`)로 썼다. 고리는 3회 시도 끝에 `NOT VERIFIED` 를 돌려주었다. 원인은 모두 Claude 가 쓴 과제 쪽에 있었다.

| 시도 | Local 시간 | 토큰(입력 / 출력) | 결과 | 원인 |
|---|---|---|---|---|
| 1 | 161초 | 3,308 / 10,409 | 파일을 찾지 못함 | 과제가 「파일을 이 머리말로 시작하라」고 했고, 고리는 첫 줄이 `// path: …` 인 코드 블록을 요구한다. 두 지시가 어긋났다 |
| 2 | 72초 | 4,801 / 4,191 | 파일을 찾지 못함 | 같은 원인 |
| 3 | 71초 | 6,294 / 4,172 | 타입 검사 실패 | 과제가 그대로 베끼라고 준 상수 가운데 이 테스트가 쓰지 않는 것(`mt` · `bare`)이 있어 「선언했지만 쓰지 않음」 오류가 났다 |

합계: 3회, 304초, 입력 14,403 / 출력 18,772 토큰.

Claude 가 한 일: 3회차 답의 `describe` 네 개를 기존 파일(같은 상수가 이미 있다)에 옮기고 import 를 더했다. 없는 단계(`ghost`)가 `null` 인 단정 1줄을 더했다. 그 밖의 단정은 Local 이 쓴 그대로다. 타입 검사와 테스트는 Claude 가 저장소에서 직접 돌렸다.

배운 것: 고리에 맡길 때는 ① 파일 형식 지시를 과제에 따로 적지 않는다(고리의 규칙과 부딪힌다) ② 베끼라고 주는 상수에는 그 테스트가 쓰는 것만 넣는다.

## 테스트가 정말 잡는지 (AC5)

두 가지로 확인했다.

- **조건 뒤집기 5건 (Claude 가 직접)**: `signalDeleteDetail` · `positionDeleteDetail` · `stepDeleteDetail` · `materialDeleteDetail` · `actionDeleteDetail` 의 `return u ? …` 를 하나씩 `return !u ? …` 로 바꾸고 `tests/delete-impact-usage.test.ts` 와 `tests/turn080.test.ts` 를 돌렸다. 다섯 번 모두 테스트 1개가 실패했다(33개 중). 바꿀 때마다 `git checkout` 으로 소스를 되돌렸고, 끝난 뒤 작업 폴더에 `src/` 변경이 없는 것을 확인했다.
- **`mutate.py` (Local 이 고른 변형 10개)**: 10개 모두 잡혔다(103초, 출력 6,533 토큰). `count 14` 로 먼저 돌린 것은 출력 한도에서 잘려 변형이 0개 나왔다(`finish=length`, 166초) — 도구가 한 번에 낼 수 있는 수에 상한이 있다.

TURN-102 직후의 같은 확인에서는 12개 중 4개가 살아남았다(위 세 함수와 `materialDeleteDetail` — 뒤의 것은 `tests/turn080.test.ts` 가 잡는데 그때는 그 파일을 같이 돌리지 않았다).

## AC

| ID | 결과 | 근거 |
|---|---|---|
| AC1 | 충족 | 「signalDeleteDetail」 1개 — `sigA` · `sigB` · `sigC` 와 `ghost` |
| AC2 | 충족 | 「positionDeleteDetail」 1개 — `pos1` · `pos2` 와 `ghost` |
| AC3 | 충족 | 「stepDeleteDetail」 1개 — `s1` · `s2` · `q1s1` 과 `s3` · `ghost` |
| AC4 | 충족 | 「delete detail sentences」 1개 |
| AC5 | 충족 | 위 「테스트가 정말 잡는지」 |
| AC6 | 충족 | 바뀐 파일 4개(`tests/delete-impact-usage.test.ts` · 이 기록 · `docs/turns/TURN-102.md` · `README.md`) |
| AC7 | 충족 | 위 표 |
| AC8 | CI 확인 대기 | 루카가 Actions로 확인 |

## 로컬 확인 (참고 — 통과 판정은 CI)

- `npx tsc --noEmit` 통과.
- `npx vitest run tests/delete-impact-usage.test.ts` — 23개 통과(19 → 23).
- `npx vitest run` 1번: 176파일 1402개 모두 통과.

## 하지 않은 것

- `src/`, 다른 테스트 파일, vitest 설정, 의존성, `release/` 재빌드
- 검증 고리를 고쳐서 다시 돌리기(과제를 고쳐 `VERIFIED` 를 받아 보는 것)

## 확인 필요

- 검증 고리(`local_loop.py`)가 「형식이 틀렸다」를 2회 되풀이하는 동안 233초를 썼다. 과제와 고리의 형식 규칙이 부딪힐 때 더 빨리 알아채게 할지는 `~/llm-gw` 쪽 일이다.
- 「신호 기다림」에서만 쓰이는 Signal 의 누락(TURN-102 「확인 필요」)은 그대로 남아 있다.
