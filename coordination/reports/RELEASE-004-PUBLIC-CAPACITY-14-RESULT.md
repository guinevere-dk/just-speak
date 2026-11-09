# RELEASE-004-PUBLIC-CAPACITY-14 — RESULT

- 상태: **REVIEW / ISOLATED_MOCK_INPUT_TOKEN_CANDIDATE_ONLY**. ChatGPT 검토 대기; Codex 최종 PASS 아님.
- 날짜: 2026-11-10 KST. 권장 모델 GPT-6 Astra / High. 이 세션의 실제 모델/추론 설정은 독립 런타임 메타데이터로 확인하지 못했으며 모델 변경·하위 에이전트 실행 없음.
- 브랜치: `codex/isolated-learning-transfer`.
- 원격 READY 동기화 기준: `d6c604f00a14a3e5133ad369707287339bc7cbe0` (clean → fetch → ff-only).
- 구현 커밋: `55c4ac4a33baf474d74c429277bffad00d75aa84`.
- 검증 요약: [VALIDATION](RELEASE-004-PUBLIC-CAPACITY-14-VALIDATION.json).

## 실제 변경

1. `src/server/serverOpenAiAdapters.ts`: 기존 AnswerGeneration model/system/user/schema/출력 설정을 `buildAnswerGenerationPayload` 하나로 추출했다. Luna 기존 경로와 Terra 실제 fetch가 이 함수를 사용한다. prompt/schema/model/제품 버전 변경 없음.
2. `src/server/accounts/accountInputTokenCounter.ts`: 같은 payload에서 계수 본문을 파생하고 prompt revision + 전체 생성 payload의 SHA-256을 내부 증거에 묶는다. 계수 직후, 고객 예약 직전, dispatch 직전 모델/본문/revision 일치를 재검사한다. 원문·해시는 로그/오류 응답에 출력하지 않는다.
3. `accountCostAuthority.ts` / `accountAiRoutes.ts`: async measure를 기다리고 인증·동의·admission·maintenance·구매 권리를 재검증한 뒤 고객 예약 → 영속 비용 선예약 → result claim → fake upstream으로 진행한다. 동일 writer의 HTTP facade들이 in-flight job fence를 공유한다. 분산 lease나 다중 writer 지원이라는 의미는 아니다.
4. `gatewayServer.ts`: 계수 중 maintenance drain/readiness가 바뀌면 예약 전에 거부하도록 현재 readiness 확인 함수를 전달한다.
5. `tests/accounts/accountInputTokenCounter.test.ts`, `tests/accounts/creditPackGateway.test.ts`: 실제 어댑터 fetch 경계 payload 대조, 실패/취소/동시성 및 합성 Account HTTP 통합 검증 추가.

## 생성/계수 대응표

| 항목 | 실제 생성 | 계수 및 검증 |
| --- | --- | --- |
| 모델 | 제품 고정 `gpt-5.6-terra` | 동일 값. quote/receipt/hash 불일치 차단 |
| system | 기존 전체 시스템 prompt + 선택 practiceGoal | 동일 전체 문자열, 클래스별 코칭 지침 포함 |
| user | promptEn, promptKo, originalStoryText, requestedStyle | 동일 전체 문자열; 한국어·합성 개인화 이야기 포함 |
| text.format | coaching JSON schema/name/type/strict | 동일 객체 전체. schema 생략 텍스트 계수 아님 |
| reasoning | effort `none` | 동일 |
| max_output_tokens | 1200 | count 필드에서 제외. 비용은 전체 1200 상한 예약 |
| store | false | count 필드에서 제외. 기존 generation 저장금지 유지 |
| prompt revision | 내부 `p5-09d-i-ae62f22` | API에 임의 필드로 보내지 않고 전체 생성 본문 해시와 내부 binding |
| requestId/costTrace/앱의 노트 식별자 | 기존 생성 입력 토큰에 포함하지 않는 메타데이터 | 비용 추정/모델 선택 권한으로 사용하지 않음 |

공식 [Count API](https://developers.openai.com/api/reference/resources/responses/subresources/input_tokens/methods/count)의 입력에는 model/input/reasoning/text와 구조화 schema가 있고, 응답은 `response.input_tokens` 및 정수 `input_tokens`다. 생성 전 계수의 목적은 [Counting tokens](https://developers.openai.com/api/docs/guides/token-counting)와 대조했다(2026-11-10). count 요청에서 제외한 필드는 그 계약에 없는 `store`, `max_output_tokens` 두 개다. 이 문서상 계약은 현재 프로젝트의 **Terra+schema 실제 호환·실 토큰수·요율**을 증명하지 않는다.

## 계수 안전 경계

- URL 고정 `https://api.openai.com/v1/responses/input_tokens`, POST, redirect:error, 응답 최종 URL 일치, status200만 허용. 재시도0.
- 총 timeout 최대5000ms(헤더와 body 읽기 모두 포함), 동시 최대2, 스트림/선언 body 최대4096bytes. UTF-8, 두 응답 필드, 중복 key, 양의 safe integer 검증.
- HTTP401/403/429/5xx, redirect, malformed/truncated/연결 JSON, oversize, wrong object, zero/fraction/overflow, 오류 문자열은 모두 일반 SERVICE_NOT_READY로 변환한다.
- AbortSignal을 전달하고 취소/timeout 후 늦은 응답을 거부한다. 취소·timeout은 해당 counter 인스턴스를 poison하여 취소를 무시하는 transport 위로 후속 요청이 계속 겹치지 못하게 한다. 자동 재시도/자동 회복 없음. OS 네트워크 통제나 이미 전달된 provider 요청의 취소 보증은 아님.
- production default **미구성**. 명시적인 NODE_ENV=test, fake credential, 주입 mock fetch만 허용한다. env key lookup/default global fetch가 없으며 실제 개인정보 전송·동의/프로젝트 key·가격 승인을 구현한 운영 counter가 아니다.
- `MOCK_INPUT_TOKENS`와 `SYNTHETIC_ONLY`를 분리했다. 별도 `UNVERIFIED_PROVIDER_COUNT`는 비용 quote가 수용하는 증거 타입이 아니다. 모든 비용 authority와 Account mock gate는 비운영 제한을 유지한다.
- 이미 보존된 ASR/완료 답변/ai-result는 계수 전에 복구한다. unknown outcome 예약은 계속 상한을 점유하며 HOLD한다. 고객/비용 DB는 별개 트랜잭션이며 전체 원자성/자동 비용 환급을 주장하지 않는다.

## 모델별 판정

| 경로 | 판정 |
| --- | --- |
| Terra AnswerGeneration | 합성 count payload parity + async reserve 구현·시험 완료. 실 호환 NOT_TESTED |
| gpt-transcribe ASR | 기존 합성 음성길이 fixture만 유지. 실제 M4A 완전 디코딩/길이 검증 미구현 P0 |
| practice_analysis / 기존 Luna foundation | `accountGatewayComposition`이 제품 권리를 신규 답변 피드백에만 허용하므로 명시적503 유지. counter/provider/비용 예약0 시험. 임의 활성화·모델 교체 없음 |
| 기존 Luna AnswerGeneration | 공통 builder로 기존 payload 유지; 기존 저장금지 시험 통과. Account Terra 비용 경로로 임의 우회 없음 |

무료 월3회 + 만료 없는 비구독5/15/30회권(2,900/6,900/11,900원)을 보존했다. monthly-33 구독 INACTIVE이며 과거08의 월33회·12,900원 전제로 복귀하지 않았다.

## 시험과 증거

- 초회 집중 시험: **2 suites / 85 PASS / 0 FAIL**. `artifacts/capacity14-targeted-initial.json` 원본 보존.
- 동시성/HTTP 취소/스트림 검증 보강 후 최종: **15 suites / 318 PASS / 0 FAIL / 0 제외**. `artifacts/capacity14-regression-final.json` 원본 보존. 중복 합산하지 않음. 이번 실행의 실패·중단 시험 없음.
- 실제 생성 어댑터 fetch를 mock으로 가로채 전체 body를 비교했다. PUBLIC live가 활성화된 실제 서버를 호출한 시험이 아니다. 기존 betaGateway의 합성 live-mode 로그 역시 provider 실호출 증거가 아니다.
- 연결된 loopback HTTP + 실제 임시 SQLite 시험: count → 고객/비용 선예약 → fake upstream1, retained replay 재계수0, 동일 job 동시 재전송 계수1, 동시2 초과 거부, 오류별 새 provider/debit/cost0. logout/삭제 revoke/세션 만료/maintenance drain/환불을 count 대기 중 주입하고 새 dispatch/cost0 확인.
- CAPACITY-13 비용원장/HOLD·일월상한·재시작/오래된 snapshot·admission·5/15/30회권·RTDN/환불·삭제·AI settlement·maintenance·PUBLIC live 차단·비밀/저장금지 회귀 포함. suite별 정확한 수와 raw JSON hash는 VALIDATION에 기록.
- `node node_modules/typescript/bin/tsc --noEmit`: exit0.
- `npm run workspace:check`: exit0, canonical branch, v1.1.9(88), v82 ancestry 확인.
- `git diff --check`: exit0. 명시 변경7개 소스/시험 파일 민감정보·개인 절대경로 패턴 점검0건. raw 시험 JSON의 호스트 경로는 로컬에만 보존; Git에는 정규화한 검증 요약만 제출.

## 실제 수행 및 보호

실 OpenAI 계수/생성/ASR **0**, 유료 AI/실결제0, 운영 key/P12/DPAPI/Firebase/사용자 DB·녹음 열람0, Render/Play 배포0, Android 빌드/서명/기기 변경0. 공식 공개 문서 조회와 Git 동기화 외 운영 연결 없음. 기존 자료 삭제·추가 다운로드 없음(기존 테스트 fixture가 생성한 임시 DB만 해당 테스트 정리 계약으로 종료).

보호 branch HEAD 재대조:
- app88 `0e632c59d775e072936044d5dce247ae74fb8cc2`
- runner `b48b187cc959e177dea71d8363c3daacdee7bfad`
- server `8d31ca303c7ab3cc40b910c667c013d537d5f9bf`
- 08 worktree `e040fe2240a8167e478e4b2b7ac23bcada154d6b`, status clean. 전체 merge/cherry-pick 없음.

## 남은 P0 / 종료

1. 실제 Terra+schema 계수 호환/요율/프로젝트 key·개인정보 전송 승인, 공급자 cap·공유 소비자·단일 key/worker 및 실청구 미검증. 이번 mock counter를 운영으로 배포해서는 안 된다.
2. 신뢰 FFmpeg 버전·해시·OS 격리·실 M4A 전 stream 디코딩 길이, 검증된 동일 canonical audio 송신은 별도 미완료다.
3. 실제 영속 비용 owner·승인자·복구/HOLD·알림 및 `VERORY_PRODUCT_MODE` 누락 legacy live 위험은 운영 계약 P0다. 기존 guard 제거 없음.
4. checkout 전 gate·legacy 계정/원장 이관·관리자 RBAC·실판매/사용자 수·500명 공급 비용 보증은 미완료다. 조직 월15달러 관측을 이 시험 요율·정원 보증과 혼동하지 않는다.

**AAB_READY=false / PUBLIC_COST_CLOSURE=false / PRODUCTION_NO_GO** 유지. signed AAB0/1, release graph0/1 미소진. TASK-026/028 및 Track B HOLD. CURRENT는 REVIEW로 제출하며 다음 TASK 발행·착수 없음. 일반 push 뒤 원격 SHA 일치는 최종 응답에서 정확한 제출 SHA로 보고한다.
