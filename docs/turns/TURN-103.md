# TURN-103 Interlock 규칙 · 갈래 충돌 검사 단위 테스트 (로컬 LLM 위임)

Issue: #258

상태: 검토 후보. 사람 검수 전. 정식 릴리스가 아니다. 앱 버전은 `0.3.0-prototype` 그대로다. `src/` 는 고치지 않았다. `release/` 는 다시 빌드하지 않았다. CI 확인 대기 — 루카가 Actions로 확인.

## 한 일

Interlock 규칙 함수 6개, 실행 판정 `judgeInterlock`, 갈래 충돌 검사 `checkLanes` 에 단위 테스트 42개(파일 3개, 392줄)를 더했다. 테스트 초안은 맥의 로컬 LLM(`local-coder` = Ollama `qwen3.6:35b-a3b`)이 썼고, Claude Code 가 검토 · 합침 · 저장 · 검증했다.

TURN-102 와 같은 방식이다. Claude 가 함수가 읽는 필드만 채운 작은 `Project` 와 기대값을 소스를 읽어 미리 계산해 과제에 적었고, Local 은 그것을 테스트 코드로 옮겼다. 기대값을 정한 쪽은 Claude 다. Local 에는 대상 소스 파일 하나와 과제만 넘겼다. `judgeInterlock` 은 엔진을 돌리지 않고, 테스트가 만든 조건 평가 함수를 넘긴다.

`~/llm-gw/mcp/server.py` 의 `delegate_to_local` 을 명령줄에서 불러 같은 게이트웨이 · 같은 키(`key-claude-code`)로 보냈다.

| 위임 | 대상 | Local 시간 | 토큰(입력 / 출력) | 결과 | Claude 가 고친 것 |
|---|---|---|---|---|---|
| 1a | `ruleApplies` · `applicableInterlocks` · `interlockSummary` | 101초 | 2,609 / 7,984 | 1회에 완성 | 없음 |
| 1b | `devicesOfRule` · `interlockNotices` | 79초 | 2,544 / 6,176 | 1회에 완성 | 없음 |
| 1c | `releaseBrokenInterlocks` | 121초 | 2,873 / 8,262 | 1회에 완성 | 없음 |
| 2 | `judgeInterlock` (8개) | 138초 | 2,288 / 9,535 | 1회에 완성 | 없음 |
| 3a | `checkLanes` — 깨끗한 입력과 한 가지씩 틀린 경우 | 129초 | 2,382 / 7,281 | 1회에 완성 | 없음 |
| 3b | `checkLanes` — 충돌 · `unitId` · 건너뛰는 단계 | 161초 | 2,464 / 9,667 | 1회에 완성 | 없음 |

합칠 때 한 일: 1a + 1b + 1c 를 `tests/interlock-rules.test.ts` 로, 3a + 3b 를 `tests/lane-check.test.ts` 로 합치고 import 와 공통 상수를 한 번만 두었다. 단정은 Local 이 쓴 그대로다.

Local 합계: 6회 요청, 729초, 입력 15,160 / 출력 48,905 토큰. 재시도 없음.

## AC

| ID | 결과 | 근거 |
|---|---|---|
| AC1 ~ 3 | 충족 | `interlock-rules` 의 `ruleApplies` · `applicableInterlocks` · `interlockSummary` 테스트 |
| AC4 ~ 5 | 충족 | 같은 파일의 `devicesOfRule` · `interlockNotices` 테스트 |
| AC6 | 충족 | 같은 파일의 `releaseBrokenInterlocks` 8개(삭제 종류별 한 가지씩) |
| AC7 | 충족 | `interlock-judge` 「no rules」 · 「allow all ok」 · 「ignored rules」 · 「mutex not active」 |
| AC8 | 충족 | 같은 파일 「allow fails」 — 실패한 조건 2개의 사유가 들어 있고 통과한 조건의 사유는 없음, 조건 평가는 3번 |
| AC9 | 충족 | 같은 파일 「mutex active not concurrent」 · 「mutex active concurrent」 — `unitId` 는 Device 가 속한 `u1` (Action 의 `uX` 가 아님) |
| AC10 | 충족 | 같은 파일 「order」 |
| AC11 ~ 12 | 충족 | `lane-check` 앞쪽 7개 |
| AC13 ~ 14 | 충족 | 같은 파일 뒤쪽 7개 |
| AC15 | 충족 | 바뀐 파일 5개(테스트 3 · 이 기록 · `README.md` 테스트 수 줄) |
| AC16 | 충족 | 위 표 |
| AC17 | CI 확인 대기 | 루카가 Actions로 확인 |

## 로컬 확인 (참고 — 통과 판정은 CI)

- `npx tsc --noEmit` 통과.
- 새 파일 3개만 실행: 42개 통과. Claude 가 소스를 읽어 미리 계산한 기대값이 모두 맞았다.
- `npx vitest run` 1번: 176파일 1398개 중 5개 실패 — 모두 화면 테스트(`ui-turn040` AC12 · `ui-turn053` AC3 · AC6 · `ui-turn066` AC4 · AC5)이고 이 TURN 이 건드리지 않은 파일이다. 그 세 파일만 다시 돌리니 17개 모두 통과했다. 실행 당시 맥의 부하 평균이 매우 높았다(1분 평균 142). 부하에 따른 시간 초과로 본다.

## 하지 않은 것

- `src/`, 기존 테스트 파일, vitest 설정, 의존성, `release/` 재빌드
- 엔진을 돌려 Interlock 이 실제 실행을 막는지 보는 테스트(기존 테스트의 몫)
- 소스를 일부러 틀리게 바꿔 테스트가 실패하는지 보는 확인

## 확인 필요

- 테스트가 드러낸 틀린 동작은 없었다.
- `judgeInterlock` 의 `block` · `wait` 안쪽 단정은 `if (gate.kind === …)` 로 좁힌 블록 안에 있다. 바로 앞에서 `kind` 를 단정하므로 `kind` 가 다르면 그 줄에서 실패한다.
- 화면 테스트의 시간 초과가 로컬 부하에 따라 늘고 있다(TURN-102 에서는 CI 에서도 1건). 별도 TURN 후보.
