# TURN-099 이름 · 저장 형식 검사 단위 테스트 (로컬 LLM 위임)

Issue: #251

상태: 검토 후보. 사람 검수 전. 정식 릴리스가 아니다. 앱 버전은 `0.3.0-prototype` 그대로다. `src/` 는 고치지 않았다. `release/` 는 다시 빌드하지 않았다. CI 확인 대기 — 루카가 Actions로 확인.

## 한 일

순수 함수 16개에 단위 테스트 35개(파일 3개)를 더했다. 테스트 초안은 맥의 로컬 LLM(`local-coder` = Ollama `qwen3.6:35b-a3b`)이 썼고, Claude Code 가 검토 · 수정 · 저장 · 검증했다. Local 에는 함수 소스 발췌와 검사할 경우 목록만 넘겼다.

이 세션에는 `local-llm` MCP 도구가 연결되어 있지 않았다. 같은 서버 파일(`~/llm-gw/mcp/server.py`)의 `delegate_to_local` 함수를 명령줄에서 불러 같은 게이트웨이 · 같은 키(`key-claude-code`)로 보냈다.

| 위임 | 파일 | Local 시간 | 토큰(입력 / 출력) | 결과 | Claude 가 고친 것 |
|---|---|---|---|---|---|
| 1 | `tests/user-template-names.test.ts` (12개) | 134초 | 1,165 / 10,257 | 1회에 완성 | 접두어 없는 토큰 · 빈 id 의 `isUserTemplateDrag` 가 `false` 인 단정 추가, 「Unit 이 아닌 것만 선택」 경우 추가, `toContain('2')` 를 `toBe('base 2')` 로, 불가 사유 셋이 서로 다른지 한 줄 추가, 필요 없는 `as string[]` 제거 |
| 2 | `tests/save-point-meta.test.ts` (12개) | 134초 | 1,291 / 9,778 | 1회에 완성 | 없음 — 그대로 저장 |
| 3 | `tests/storage-names-journal.test.ts` (11개) | 1차 172초 | 3,145 / 12,000 | 1차는 출력 한도에서 잘림(`finish=length`, 테스트 0개) | — |
| 3 재시도 A | 위 파일의 `validateName` · `parseRegistry` | 84초 | 1,427 / 6,690 | 완성 | `parseRegistry` 불가 사례가 다른 필드까지 빠진 입력이라 의도와 다른 이유로 `null` 이 되었다. 올바른 목록에서 한 필드만 틀리게 만드는 `registryText()` 로 다시 썼다. `NAME_MAX` 글자는 통과하는 단정 추가 |
| 3 재시도 B | 위 파일의 `hashText` · `parseJournal` | 90초 | 2,158 / 6,990 | 완성 | 없음 — A 와 한 파일로 합치기만 함 |

Local 합계: 5회 요청, 614초, 입력 9,186 / 출력 45,715 토큰. 출력 토큰의 대부분은 모델의 숨은 추론이다(저장된 테스트는 세 파일 합쳐 약 230줄).

## AC

| ID | 결과 | 근거 |
|---|---|---|
| AC1 | 충족 | `user-template-names` 「templateIdFromDrag and isUserTemplateDrag」 2개 |
| AC2 | 충족 | 같은 파일 「normalizeTemplateName and templateNameKey」 2개 · 「suggestTemplateName」 3개 |
| AC3 | 충족 | 같은 파일 「templateSaveGate」 5개 |
| AC4 | 충족 | `save-point-meta` 「normalize functions」 · 「validateSavePointName」 · 「validateSavePointNote」 |
| AC5 | 충족 | 같은 파일 「savePointMetaError」 9개. 불가 사례는 사유가 `null` 이 아닌 것만 본다(어느 사유인지는 보지 않음) |
| AC6 | 충족 | `storage-names-journal` 「validateName」 4개 |
| AC7 | 충족 | 같은 파일 「parseRegistry」 3개 |
| AC8 | 충족 | 같은 파일 「hashText」 2개 |
| AC9 | 충족 | 같은 파일 「parseJournal」 2개. 합계는 테스트의 `sumOf` 가 `txn.ts` 와 같은 식으로 만든다 |
| AC10 | 충족 | 바뀐 파일 5개(테스트 3 · 이 기록 · `README.md` 테스트 수 줄) |
| AC11 | 충족 | 위 표 |
| AC12 | CI 확인 대기 | 루카가 Actions로 확인 |

## 로컬 확인 (참고 — 통과 판정은 CI)

- `npx tsc --noEmit` 통과.
- `npx vitest run tests/user-template-names.test.ts tests/save-point-meta.test.ts tests/storage-names-journal.test.ts` — 3파일 35개 통과.
- `npx vitest run` 1번: 165파일 1276개 중 2개 실패. 둘 다 `tests/ui-turn066.test.tsx`(AC4 · AC5)이고 TURN-098 기록에 적힌 것과 같은 기존 흔들림이다. 이 TURN 은 그 파일을 건드리지 않았다.

## 하지 않은 것

- `src/`, 기존 테스트 파일, vitest 설정, 의존성
- `release/` 재빌드
- `tests/ui-turn066.test.tsx` 흔들림 수정
- 테스트가 실제로 잘못을 잡는지 보는 확인(소스를 일부러 틀리게 바꿔 실패시키기)

## 확인 필요

- 테스트가 드러낸 틀린 동작은 없었다.
- `tests/ui-turn066.test.tsx` AC4 · AC5 가 로컬에서 계속 흔들린다. CI 에서도 빨개지면 이 PR 과 무관한지 먼저 본다.
- `local-llm` MCP 도구가 데스크톱 앱 세션에는 연결되지 않는다. 계속 이 방식으로 쓸지, 앱 세션에도 연결할지.
