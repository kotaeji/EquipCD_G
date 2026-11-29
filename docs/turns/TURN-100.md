# TURN-100 시각 표기 · 가져오기 · 배경 도면 단위 테스트 (로컬 LLM 위임)

Issue: #253

상태: 검토 후보. 사람 검수 전. 정식 릴리스가 아니다. 앱 버전은 `0.3.0-prototype` 그대로다. `src/` 는 고치지 않았다. `release/` 는 다시 빌드하지 않았다. CI 확인 대기 — 루카가 Actions로 확인.

## 한 일

순수 함수 7개에 단위 테스트 18개(파일 3개, 137줄)를 더했다. 테스트 초안은 맥의 로컬 LLM(`local-coder` = Ollama `qwen3.6:35b-a3b`)이 썼고, Claude Code 가 검토 · 수정 · 저장 · 검증했다. Local 에는 함수 소스 발췌와 검사할 경우 목록만 넘겼다.

TURN-099 와 같이 `~/llm-gw/mcp/server.py` 의 `delegate_to_local` 을 명령줄에서 불러 같은 게이트웨이 · 같은 키(`key-claude-code`)로 보냈다.

| 위임 | 파일 | Local 시간 | 토큰(입력 / 출력) | 결과 | Claude 가 고친 것 |
|---|---|---|---|---|---|
| 1 | `tests/local-clock-labels.test.ts` (3개) | 53초 | 969 / 4,287 | 1회에 완성 | `clockIso` 테스트 하나를 「문자열은 그대로」와 「Date · 숫자 · 빈 값」 둘로 나누고 이름을 내용에 맞게 고침. 단정은 그대로 |
| 2 | `tests/import-direction-bytes.test.ts` (7개) | 91초 | 1,383 / 7,394 | 1회에 완성 | 「거절」 테스트 안에 있던 빈 바이트(통과 사례) 단정을 「읽힘」 테스트로 옮기고 테스트 이름을 고침. 단정은 그대로 |
| 3 | `tests/background-mime-distance.test.ts` (8개) | 64초 | 756 / 4,924 | 1회에 완성 | 없음 — 그대로 저장 |

Local 합계: 3회 요청, 208초, 입력 3,108 / 출력 16,605 토큰. 재시도 없음. TURN-099(5회 · 614초)보다 위임을 작게 잘랐다.

## AC

| ID | 결과 | 근거 |
|---|---|---|
| AC1 | 충족 | `local-clock-labels` 「utcOffsetLabel」 1개(6가지 값) |
| AC2 | 충족 | 같은 파일 「clockIso」 2개 |
| AC3 | 충족 | `import-direction-bytes` 「parseDirection」 4개 |
| AC4 | 충족 | 같은 파일 「roleLabel」 1개(`COLUMN_ROLES` 를 돌며 확인) |
| AC5 | 충족 | 같은 파일 「decodeCsvBytes」 2개 |
| AC6 | 충족 | `background-mime-distance` 「normalizeImageMime」 4개 |
| AC7 | 충족 | 같은 파일 「pixelDistance」 4개 |
| AC8 | 충족 | 바뀐 파일 5개(테스트 3 · 이 기록 · `README.md` 테스트 수 줄) |
| AC9 | 충족 | 위 표 |
| AC10 | CI 확인 대기 | 루카가 Actions로 확인 |

## 로컬 확인 (참고 — 통과 판정은 CI)

- `npx tsc --noEmit` 통과.
- 새 파일 3개만 실행: 18개 통과.
- `npx vitest run` 1번: 168파일 1294개 중 3개 실패 — `tests/ui-turn066.test.tsx` AC4 · AC5(TURN-098 · 099 기록과 같은 흔들림)와 `tests/ui-turn081.test.tsx` AC4. 세 개 모두 이 TURN 이 건드리지 않은 화면 테스트다. `ui-turn081` 은 단독 실행에서 통과했고, 이 브랜치의 변경을 걷어낸 상태에서 두 파일만 돌려도 9개 모두 통과했다. 전체 실행의 부하에 따라 흔들리는 것으로 본다(원인은 확인하지 않음).

## 하지 않은 것

- `src/`, 기존 테스트 파일, vitest 설정, 의존성
- `release/` 재빌드
- 화면 테스트 흔들림 수정
- 소스를 일부러 틀리게 바꿔 테스트가 실패하는지 보는 확인

## 확인 필요

- 테스트가 드러낸 틀린 동작은 없었다.
- `normalizeImageMime` 은 형식이 주어지면 확장자를 보지 않는다(`image/gif` + `x.png` → `image/gif`). 지금 동작대로 단정했다.
- 전체 실행에서 흔들리는 화면 테스트가 `ui-turn066` 에 이어 `ui-turn081` 에서도 한 번 나왔다. 별도 TURN 후보.
