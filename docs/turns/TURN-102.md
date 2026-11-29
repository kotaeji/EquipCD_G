# TURN-102 자재 혼합 투입 · 삭제 영향 단위 테스트 (로컬 LLM 위임)

Issue: #257

상태: 검토 후보. 사람 검수 전. 정식 릴리스가 아니다. 앱 버전은 `0.3.0-prototype` 그대로다. `src/` 는 고치지 않았다. `release/` 는 다시 빌드하지 않았다. CI 확인 대기 — 루카가 Actions로 확인.

## 한 일

순수 함수 18개에 단위 테스트 38개(파일 2개, 368줄)를 더했다. 테스트 초안은 맥의 로컬 LLM(`local-coder` = Ollama `qwen3.6:35b-a3b`)이 썼고, Claude Code 가 검토 · 합침 · 저장 · 검증했다.

이번 함수들은 `Project` 를 받는다. Claude 가 그 함수가 읽는 필드만 채운 작은 객체와 기대값을 미리 계산해 과제에 적어 주었고, Local 은 그것을 테스트 코드로 옮겼다. 기대값을 정한 쪽은 Claude 다. Local 에는 대상 소스 파일 하나(`materialMix.ts` 또는 `deleteImpact.ts`)와 과제만 넘겼다.

앞선 TURN 들과 같이 `~/llm-gw/mcp/server.py` 의 `delegate_to_local` 을 명령줄에서 불러 같은 게이트웨이 · 같은 키(`key-claude-code`)로 보냈다.

| 위임 | 대상 | Local 시간 | 토큰(입력 / 출력) | 결과 | Claude 가 고친 것 |
|---|---|---|---|---|---|
| 1a | `mixActive` · `feedCycle` · `feedMaterialAt` · `feedMaterialIds` (11개) | 92초 | 2,366 / 7,173 | 1회에 완성 | 필요 없는 `as string[]` 캐스트 제거 |
| 1b | `patternText` · `parsePatternText` · `patternFromCounts` · `countsOfCycle` · `nextMark` · `pieceHead` (8개) | 121초 | 2,586 / 9,198 | 1회에 완성 | 공백만 있는 줄 정리 |
| 2a | `usageText` · `actionUsage` · `actionDeleteDetail` · `positionUsage` · `subSequenceDeleteDetail` (5개) | 98초 | 2,919 / 6,874 | 1회에 완성 | `subSequenceDeleteDetail` 단정을 `'1'` 포함에서 `'단계 1'` 포함으로 강화 |
| 2b | `signalUsage` · `stepUsage` (8개) | 88초 | 3,143 / 6,307 | 1회에 완성 | 없음 |
| 2c | `materialUsage` (5개) | 86초 | 3,029 / 6,237 | 1회에 완성 | 없음 |

합칠 때 한 일: 1a + 1b 를 `tests/material-mix-pattern.test.ts` 로, 2a + 2b + 2c 를 `tests/delete-impact-usage.test.ts` 로 합쳤다. 2a 와 2b 가 둘 다 `p` 라는 이름을 써서 `usageP` · `signalP` 로 바꿨고, 공통 도우미(`sig` · `mt` · `step`)는 한 번만 두었다.

Local 합계: 5회 요청, 485초, 입력 14,043 / 출력 35,789 토큰. 재시도 없음.

## AC

| ID | 결과 | 근거 |
|---|---|---|
| AC1 | 충족 | `material-mix-pattern` 「mixActive」 2개 |
| AC2 | 충족 | 같은 파일 「feedCycle」 3개 |
| AC3 | 충족 | 같은 파일 「feedMaterialAt」 3개 · 「feedMaterialIds」 4개 |
| AC4 | 충족 | 같은 파일 「patternText」 1개 |
| AC5 | 충족 | 같은 파일 「parsePatternText success」 · 「parsePatternText failure」 |
| AC6 | 충족 | 같은 파일 「patternFromCounts」 · 「countsOfCycle」 |
| AC7 | 충족 | 같은 파일 「nextMark」 1개(5가지 값) |
| AC8 | 충족 | 같은 파일 「pieceHead」 1개 |
| AC9 | 충족 | `delete-impact-usage` 「usageText」 2개 |
| AC10 | 충족 | 같은 파일 「actionUsage」 · 「actionDeleteDetail」 |
| AC11 | 충족 | 같은 파일 「signalUsage」 4개. `equals` 가 `true` 인 것과 `false` 인 조건을 섞어 넣고 같이 세는 것을 본다 |
| AC12 | 충족 | 같은 파일 「positionUsage」 1개 |
| AC13 | 충족 | 같은 파일 「stepUsage」 4개 · 「subSequenceDeleteDetail」 1개 |
| AC14 | 충족 | 같은 파일 「materialUsage」 5개 |
| AC15 | 충족 | 바뀐 파일 4개(테스트 2 · 이 기록 · `README.md` 테스트 수 줄) |
| AC16 | 충족 | 위 표 |
| AC17 | CI 확인 대기 | 루카가 Actions로 확인 |

## 로컬 확인 (참고 — 통과 판정은 CI)

- `npx tsc --noEmit` 통과.
- 새 파일 2개만 실행: 38개 통과. Claude 가 소스를 읽어 미리 계산한 기대값이 모두 맞았다.
- `npx vitest run` 1번: 173파일 1356개 중 1개 실패 — `tests/ui-turn066.test.tsx` AC4. 앞선 TURN 기록과 같은 화면 테스트 흔들림이고 이 TURN 이 건드리지 않은 파일이다.

## 하지 않은 것

- `src/`, 기존 테스트 파일, vitest 설정, 의존성, `release/` 재빌드
- 소스를 일부러 틀리게 바꿔 테스트가 실패하는지 보는 확인

## 확인 필요

- **`signalUsage` 는 「신호 기다림」(`wait`) 블록의 조건을 세지 않는다 — 함수 수준에서 확인했다.** 「신호 기다림」 하나에만 Signal 조건이 있는 작은 프로젝트로 불러 보니 `signalUsage` 는 `null`, 같은 꼴의 자재 종류 조건에 `materialUsage` 는 `조건 1에서 쓰임` 을 돌려주었다(확인용 임시 테스트는 지웠다). 그래서 「신호 기다림」에서만 쓰이는 Signal 을 지울 때 삭제 안내에 「쓰임」이 나오지 않을 것으로 본다. 화면에서 확인하지는 않았다. 고치려면 `src/model/deleteImpact.ts` 수정이 필요하므로 별도 TURN 감이다. 이 TURN 의 테스트는 이 동작을 단정하지 않는다.
- `signalUsage` 는 조건 반복(`loop` 의 `until` · `while` 조건)도 세지 않는다 — `materialUsage` 도 같다. 소스를 읽어 본 것이고 호출해 확인하지는 않았다.
- 테스트가 드러낸 그 밖의 틀린 동작은 없었다.
- (2026-11-29 덧붙임) 이 TURN 의 Issue 는 `signalDeleteDetail` · `positionDeleteDetail` · `stepDeleteDetail` 을 「이미 테스트에서 불리는 함수」라며 범위에서 뺐는데 틀렸다. 세 함수는 어느 테스트에서도 불리지 않았다. TURN-104 가 테스트를 더했다.
