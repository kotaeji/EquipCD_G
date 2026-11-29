# TURN-101 일괄 편집 · 실행 시나리오 · 화면 라벨 단위 테스트 (로컬 LLM 위임)

Issue: #255

상태: 검토 후보. 사람 검수 전. 정식 릴리스가 아니다. 앱 버전은 `0.3.0-prototype` 그대로다. `src/` 는 고치지 않았다. `release/` 는 다시 빌드하지 않았다. CI 확인 대기 — 루카가 Actions로 확인.

## 한 일

순수 함수 11개에 단위 테스트 24개(파일 3개, 203줄)를 더했다. 테스트 초안은 맥의 로컬 LLM(`local-coder` = Ollama `qwen3.6:35b-a3b`)이 썼고, Claude Code 가 검토 · 수정 · 저장 · 검증했다. Local 에는 함수 소스 발췌와 검사할 경우 목록만 넘겼다.

앞선 두 TURN 과 같이 `~/llm-gw/mcp/server.py` 의 `delegate_to_local` 을 명령줄에서 불러 같은 게이트웨이 · 같은 키(`key-claude-code`)로 보냈다.

| 위임 | 파일 | Local 시간 | 토큰(입력 / 출력) | 결과 | Claude 가 고친 것 |
|---|---|---|---|---|---|
| 1 | `tests/bulk-edit-status.test.ts` (7개) | 99초 | 1,013 / 7,691 | 1회에 완성 | 없음 — 그대로 저장 |
| 2 | `tests/scenario-shape.test.ts` (5개) | 162초 | 1,515 / 9,966 | 1회에 완성 | 두 테스트에 똑같이 적힌 `valid` 상수를 `describe` 위로 한 번만 두고, 필요 없는 `as never[]` 캐스트를 뺌. 단정은 그대로 |
| 3a | `tests/ui-labels-words.test.ts` 의 `flowBlockWord` · `runStatusLabel` · `runStatusBar` (7개) | 86초 | 1,033 / 5,935 | 1회에 완성 | 없음 |
| 3b | 같은 파일의 `devName` · `effectLabel` (5개) | 122초 | 977 / 8,285 | 1회에 답이 왔으나 틀린 단정 1개 | `effectLabel` 의 `setState` · `holder` 사례를 `{ moveTo: 'u1' }` 에 덧붙여 써서, `holder: null` 이 `놓음` 이라는 단정이 실제로는 `위치→Loader, 놓음` 과 비교되어 실패할 것이었다. 지시대로 한 가지씩만 넣은 입력으로 다시 썼고, `setState` 만 준 결과에 Unit 이름이 없다는 단정을 하나 더했다. 3a 와 한 파일로 합침 |

Local 합계: 4회 요청, 469초, 입력 4,538 / 출력 31,877 토큰. 재시도 없음(3b 는 다시 맡기지 않고 Claude 가 고쳤다 — 고칠 곳이 세 줄이었다).

## AC

| ID | 결과 | 근거 |
|---|---|---|
| AC1 | 충족 | `bulk-edit-status` 「quantityStatus」 2개 |
| AC2 | 충족 | 같은 파일 「formatSeconds」 1개 |
| AC3 | 충족 | 같은 파일 「statusLine」 4개 |
| AC4 | 충족 | `scenario-shape` 「normalizeSpeed」 2개 |
| AC5 | 충족 | 같은 파일 「isRunScenario」 2개(통과 3가지 · 불가 14가지, 모두 올바른 상수에서 한 가지만 바꿈) |
| AC6 | 충족 | 같은 파일 「scenarioTimeText」 1개 |
| AC7 | 충족 | `ui-labels-words` 「flowBlockWord」 1개 |
| AC8 | 충족 | 같은 파일 「runStatusLabel」 3개 |
| AC9 | 충족 | 같은 파일 「runStatusBar」 3개 |
| AC10 | 충족 | 같은 파일 「devName」 2개 |
| AC11 | 충족 | 같은 파일 「effectLabel」 3개 |
| AC12 | 충족 | 바뀐 파일 5개(테스트 3 · 이 기록 · `README.md` 테스트 수 줄) |
| AC13 | 충족 | 위 표 |
| AC14 | CI 확인 대기 | 루카가 Actions로 확인 |

## 로컬 확인 (참고 — 통과 판정은 CI)

- `npx tsc --noEmit` 통과.
- 새 파일 3개만 실행: 24개 통과.
- `npx vitest run` 1번: 171파일 1318개 모두 통과. 앞선 TURN 에서 흔들리던 `ui-turn066` · `ui-turn081` 도 이번에는 통과했다.

## 하지 않은 것

- `src/`, 기존 테스트 파일, vitest 설정, 의존성
- `release/` 재빌드
- `connectStartLabel` · `condLabel` 테스트(Issue 에서 뺌)
- 소스를 일부러 틀리게 바꿔 테스트가 실패하는지 보는 확인

## 확인 필요

- 테스트가 드러낸 틀린 동작은 없었다.
- `runStatusLabel` 은 모르는 상태를 받은 글 그대로 돌려준다(`weird` → `weird`). 지금 동작대로 단정했다.
