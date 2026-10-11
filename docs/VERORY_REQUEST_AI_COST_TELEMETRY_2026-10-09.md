# VERORY 요청별 AI 비용 계측 검증

정상 제출의 전사와 생성 API 시도를 같은 사용자 제출에 연결하고, 실패·재시도·응답 미확정의 사용량을 기존 운영 진단 로그에 남긴다. 로그의 관측 성공 영수증과 실제 성공 차감 원장을 구분한다. 2026-10-10 최종 검토에서 trace 타입 변환 예외, 오류 본문 읽기의 timeout 영향, 상충 종료 기록의 마지막 값 선택을 수정했다. 새 유료 호출은 0회이며 커밋·원격 게시·push·병합·배포는 하지 않았다.

## 2026-10-11 승인된 두 결함 후속 수정

2026-10-11 후속 검토에서 과거 ASR 길이 출처 오인과 혼합 모드 분모 오염을 수정했다. 새 비용 이벤트는 telemetryVersion=2이며 공급사 duration 사용량은 명시적 provider_usage 출처와 duration 타입까지 확인한다. 집계는 live/mock/unknown별 시도·영수증·사용량과 요청 행을 분리하며 모드 누락·충돌을 추정하지 않는다. 타입 검사, 관련 9개 스위트 126개 통과. 인증 파일·과거 개인 오디오를 자동 조회하는 벤치마크 6개 스위트를 제외한 전체는 81개 스위트에서 832개 통과·4개 기존 실패·2개 스킵이다. 기존 ea79d1b9 worktree에서 접근 제한을 건드리지 않는 실패 2개 스위트의 4개 이름·원인을 재현했고 실행 범위 신규 실패는 0이다. 이전 전체 11개 실패 중 나머지 7개는 이번에 재실행하지 않았다. 유료 호출·설치·커밋·push·병합·배포 없음.

이번 수정은 기존 비용 계측 변경을 보존하며 src/server/costTelemetry.ts, src/server/betaUpstreamTelemetry.ts, tests/server/costEventReconciliation.test.ts, tests/server/costTelemetry.test.ts와 이 문서·STATUS.md·IMPLEMENTATION.md에 한정한다. 저장된 전체 diff도 현재 내용으로 갱신한다. AGENTS.md와 관련 문서를 먼저 확인했으며 저장소 .agents 디렉터리는 없다. 원래 작업 폴더의 소스·미커밋 변경과 모델·프롬프트·재시도·차감·수집·보존 정책은 변경하지 않았다.

### 두 결함의 해결 근거

1. logCostEvent는 새 비용 이벤트에 telemetryVersion=2를 기록한다. ASR 집계는 지원 버전 2, audioDurationSource=provider_usage, providerUsageType=duration, 유효한 숫자를 모두 확인해야 usage.audioDurationSec와 complete_units를 인정한다. 과거 미버전 ASR의 기존 형태는 legacy_client로 구분하고 clientAudioDurationSec에만 표시한다. 버전·출처 미확인 또는 지원하지 않는 버전은 공급사 길이 null/unknown_units로 남긴다. 이미 기록된 로그를 변경하거나 timestamp·modelId로 출처를 추정하지 않는다.
2. 실제 공급사 adapter 경로의 시도는 live 모드를 명시하고 영수증은 기존 서버 옵션의 모드를 유지한다. summarizeCostEvents의 byMode.live/mock/unknown은 각각 시도 수, 관측 영수증 수, 상태, 사용량 부분합을 갖는다. 요청 행과 영수증 중복 제거 키도 (upstreamMode, requestKey)로 분리한다. 모드 누락·잘못된 값은 unknown이며 같은 요청의 다른 기록에서 모드를 추정하지 않는다. 같은 실제 전송 ID의 모드 충돌은 기존 충돌 처리에 따라 unknown/conflicted_units가 된다.

최상위 apiCalls/observedSuccessReceipts는 모든 모드의 진단 총수다. 실제 비용 평균의 분모와 사용량은 반드시 같은 byMode.live 버킷과 모드가 명시된 요청 행에서 가져와야 한다. mock/unknown 관측을 live 성공 영수증과 합치지 않는다. 관측 영수증은 기존 성공 차감 원장과 별개이며 공급사 청구액 확정 증거가 아니다.

회귀 테스트 2개는 과거 ASR 로그, 버전·출처·타입 누락 및 미지원 버전, 명시적 0, 신구 로그 혼합과 live/mock/누락/잘못된 모드 혼합, 같은 요청의 모드별 영수증, 중복·역순, 시작·종료의 모드 충돌을 검증한다. 정상 gateway mock-fetch 테스트에도 발행 버전·live 모드·공급사 길이 출처 및 모드별 영수증 단언을 보완했다. 기존 연결·재시도·중복 제거·상충 종료·실패 경로·차감 회귀 테스트도 통과했다.

### 이번에 실제 실행한 검사

설치 명령과 npx 다운로드 경로를 사용하지 않고 기존 node_modules의 실행 파일로 검사했다. Jest 실행에는 RUN_ONLINE_PROVIDER_CAPABILITY=0을 지정했으며 기존 offlineValidation이 외부 fetch를 차단한다. 공급사 adapter 검증은 합성 mock fetch 또는 localhost다.

| 검사 | 이번 실행 결과 |
| --- | --- |
| node node_modules/typescript/bin/tsc --noEmit | 통과, 출력 파일 없음 |
| 핵심 비용 계측 Jest 3개 스위트 | 46개 통과 |
| 관련 Jest 9개 스위트 | 126개 통과, 실패·스킵 0 |
| 허용 범위 전체 Jest, --runInBand --silent | 81개 스위트 중 79개 통과·2개 실패. 832개 통과·4개 실패·2개 온라인 스킵 |
| 동일 ea79d1b9 기존 baseline의 실패 2개 스위트 | 14개 통과·4개 실패. 실패 이름·오류 첫 줄이 이번 실행과 일치 |
| git diff --check 및 갱신 diff 적용 가능성 검사 | 통과; 커밋·적용은 하지 않음 |

관련 9개 경로는 tests/server/costTelemetry.test.ts, costEventReconciliation.test.ts, betaUpstreamTelemetry.test.ts, betaGateway.test.ts, closedBeta09A.test.ts, answerGenerationDiagnostics.test.ts, responsesDataMinimization.test.ts와 tests/learningPipelineSlice.test.ts, tests/recallGateway.test.ts다. 이전 137개 보고와 선택 경로가 다르므로 통과 수 증감을 비교하지 않는다.

전체 선택 명령은 다음과 같다.

```powershell
$env:RUN_ONLINE_PROVIDER_CAPABILITY = '0'
node .\node_modules\jest\bin\jest.js --runInBand --silent --testPathIgnorePatterns 'tests/ai-quality/(stage1Runner|targetedRetestPrep|qwenRetest|localApiEnv|durableAudioExport|stage2Runner)\.test\.ts$' --json --outputFile <현재 작업 공간>/cost-review-evidence/available-full.json
```

stage1Runner, targetedRetestPrep, qwenRetest는 이전 접근이 차단된 개인 오디오와 기본 인증 파일 경로를 조회하므로 제외했다. localApiEnv, durableAudioExport, stage2Runner 역시 일부 테스트가 기본 프로젝트 인증 파일을 자동 로드하므로 이번 허용 범위에서 제외했다. 합성 fixture로 제한 조건을 바꾸거나 개인 자료를 복사하지 않았다. 따라서 2026-10-10 전체 963 통과/11 실패/2 스킵을 이번 전체 재실행 결과로 주장하지 않는다. 과거 11개 실패 중 4개는 문서 부재 1개 및 CRLF/LF assertion 3개로 이번에 기준 worktree와 재현·대조했고, 접근 제한과 관련된 나머지 7개는 이전 기록으로만 남는다.

현재 작업 공간 C:/Users/Guiny/Documents/Codex/2026-10-10/task-2/cost-review-evidence에 focused.json, available-full.json, baseline-failures.json, verification-summary.json과 수정 전 코드·문서 스냅샷을 보존했다. 이는 합성 테스트의 검사 기록이며 개인 데이터나 인증 파일을 수집하지 않는다. 계정 삭제·보존 제한 영역은 재시도하지 않았다.

## 기준과 작업 위치

- 최초 구현: 2026-10-09 KST. 최종 검토·검증: 2026-10-10 KST.
- GitHub: `guinevere-dk/just-speak`, 원격 기준 브랜치 `p1-ai-quality-spike`.
- 기준 및 현재 작업 HEAD: `ea79d1b9545124faea1329c6c9db3d2784d02d24`. 2026-10-11 로컬 조회에서도 동일하다. 원격 ahead/behind 0 기록은 이전 검증의 결과이며 이번에는 원격 조회하지 않았다.
- 작업 브랜치: `codex/ai-cost-telemetry`.
- 작업 worktree: `C:/Users/Guiny/.codex/worktrees/ai-cost-telemetry/just-speak`.
- 원래 폴더: `C:/Users/Guiny/Documents/ChatGPT/just-speak`. HEAD `d647e041e5ecea3374751b931ed0f9b004d3b24b`와 기존 수정·미추적 파일을 유지했다. 원격 기준과 다른 로컬 체크아웃을 reset하거나 덮어쓰지 않았다.
- 저장소 AGENTS.md, STATUS.md, IMPLEMENTATION.md를 먼저 확인했다. 의존성 설치 없이 기존 node_modules를 junction으로 참조했다. 작업 변경은 아직 커밋하지 않았다.

## 요청과 재시도 연결

기존 `submissionId = learning_<audioAsset.id>`를 사용자 요청의 기준으로 사용한다. 인증된 소유자 ID와 제출 ID를 함께 SHA-256 처리한 `requestKey`만 새 비용 이벤트에 남긴다. 원본 소유자 ID나 제출 ID는 새 이벤트에 추가하지 않는다.

| 필드 | 의미 |
| --- | --- |
| requestKey | 같은 소유자의 같은 제출을 연결하는 서버 생성 해시 |
| invocationKey | 한 번의 파이프라인 실행을 연결하는 해시. 전사·생성에서 공유 |
| logicalAttemptKey | 실행·단계·시도 번호를 연결하는 해시 |
| gatewayRequestId | 서버가 발급한 개별 실제 전송 시도 ID |
| attemptNumber | 단계별 1 또는 2. 수동 재시도는 새 실행의 1에서 시작 |
| retryKind | initial, automatic, manual |
| retryOfLogicalAttemptKey | 자동 재시도의 같은 단계 1차 시도 연결 |
| retryOfInvocationKey | 같은 녹음을 화면에서 다시 제출한 경우 이전 실행 연결 |
| modelId, providerModelId | 요청한 모델과 공급사 본문에서 반환한 모델. 미반환 모델은 null |
| promptHash, promptRevision | 기존 생성 시스템 프롬프트의 SHA-256과 리비전. 전사는 프롬프트를 보내지 않으므로 null |

시간 인접성으로 재시도 관계를 만들지 않는다. 수동 재시도의 부모는 화면 메모리에서 보관하며, 새 녹음으로 바뀌면 이전 녹음의 부모를 사용하지 않는다. 앱 재시작·화면 재생성 뒤에는 같은 제출의 requestKey로 묶을 수 있지만 이전 실행 부모는 미확인이다. 이 연결 정보를 새로 영속 저장하지 않았다.

클라이언트 연결 필드는 진단 정보이며 인증·한도·재시도 결정을 바꾸지 않는다. 형식이 잘못됐거나 구버전 클라이언트가 제공하지 않으면 실행·시도 관계는 null이다. 서버 전송 ID와 실제 공급사 사용량은 별도로 기록한다. 프롬프트 해시는 기존 시스템 지시문 기준이며 개인 질문·대본과 동적 사용자 입력은 포함하지 않는다.

## 사용량과 실패 기록

공급사가 반환한 안전한 숫자 필드만 추출한다. 누락·음수·비정상 타입은 null로 남긴다. 공급사가 명시적으로 반환한 0은 그대로 0이다. 정상 HTTP 오류 경로는 기준 커밋처럼 본문을 취소하며 진단용으로 읽지 않는다. 따라서 HTTP 오류 본문의 토큰·길이는 미확인이다. 오류 본문을 기다리다가 기존 502 UPSTREAM_ERROR가 504 UPSTREAM_TIMEOUT으로 바뀌는 결함을 제거했다. 기존 명시적 평가 observer가 원래부터 본문을 읽는 별도 경로에서만 숫자 메타데이터를 추출하며 새 원문 수집은 추가하지 않는다.

| 기록 필드 | 공급사 필드 또는 출처 |
| --- | --- |
| usage.inputTokens | usage.input_tokens 또는 prompt_tokens |
| usage.cachedInputTokens | input_tokens_details 또는 prompt_tokens_details의 cached_tokens |
| usage.cacheWriteTokens | 같은 details의 cache_write_tokens |
| usage.outputTokens | output_tokens 또는 completion_tokens |
| usage.reasoningTokens | output_tokens_details 또는 completion_tokens_details의 reasoning_tokens |
| usage.uncachedInputTokens | I, C, W 모두 확인되고 유효할 때만 I − C − W |
| usage.audioDurationSec | 버전 2·provider_usage 출처·duration 타입이 확인된 공급사 usage.seconds |
| telemetryVersion | 새 비용 이벤트는 2. 누락·미지원 버전은 공급사 길이 미확인 |
| audioDurationSource | provider_usage, legacy_client, unknown. legacy_client는 집계에서만 과거 형태 구분 |
| providerAudioDurationSec | 공급사 본문의 duration. 청구 사용량과 분리 |
| clientAudioDurationSec | 기존 앱 duration_ms. 공급사 수치와 분리 |
| providerUsageType | 공급사가 반환한 tokens 또는 duration. 미제공은 null |

입력 I에 캐시 읽기 C·쓰기 W를 다시 더하지 않는다. 추론 토큰은 출력 O의 하위 항목이며 O에 다시 더하지 않는다. C + W > I 또는 추론 토큰 > O 같은 모순은 `usageIntegrity=invalid`로 표시하고 일반 입력 파생값을 만들지 않는다. 공급사가 캐시 필드를 생략했다고 0이나 캐시 미사용으로 판단하지 않는다. 공급사 모델 문자열은 요청한 공개 모델명 또는 날짜가 붙은 같은 모델 snapshot만 허용하며 다른 문자열은 null이다.

`costMeasurement`는 complete_units, partial_units, unknown_units, invalid를 구분한다. 전사의 complete_units는 공급사 duration 사용량이 확인됐다는 의미다. 생성의 complete_units는 I·C·W·O가 모두 확인됐다는 의미다. 이 표시만으로 실제 달러 청구액이 확정되는 것은 아니다. 토큰 방식 전사는 반환된 토큰을 그대로 기록하고, duration 사용량이 없으면 분당 비용은 길이 기반 추정으로만 계산할 수 있다.

## 이벤트와 집계

| 이벤트 | 처리 |
| --- | --- |
| beta_upstream_attempt_started | 기존 한도 예약 성공 후 fetch 직전. 시작만 있고 종료가 없으면 unknown |
| beta_upstream_attempt | 같은 gatewayRequestId의 종료. success, failure, unknown과 사용량·검증 실패 단계 |
| beta_result_reused | 서버에 이미 있는 전사·생성 결과 재사용. API 호출을 추가하지 않음 |
| beta_success_receipt | 기존 complete 성공 반환 뒤에만 기록. 같은 모드·requestKey의 반복 확인은 관측 영수증 1건으로 집계 |

`summarizeCostEvents`는 기존 로그를 전달받는 순수 메모리 집계 함수다. 라이브 로그 수집기·새 테이블·외부 분석 서비스·보존 기간은 추가하지 않는다. 시작과 동일 종료의 중복 전달, 뒤바뀐 순서, 같은 성공 영수증의 반복 확인을 중복 합산하지 않는다. 같은 논리 시도라도 서로 다른 gatewayRequestId로 실제 다시 전송했다면 각각 센다. 시작만 남은 시도의 공급사 사용량은 null이다. 전송 ID가 없는 이벤트는 unidentifiedAttemptEvents로 표시하며 서로 같은 호출이라고 추정하지 않는다.

같은 gatewayRequestId의 상충하는 종료 기록은 eventConflict=true, outcome=unknown, costMeasurement=conflicted_units로 표시한다. 종료 기록이나 연결 식별자가 충돌하면 사용량을 null로 남기고 서로 다른 메타데이터 관측을 conflictingTerminals에 보존한다. 요청 연결 자체가 충돌하면 requestKey도 null이다. 순서와 관계없이 마지막 값이나 큰 값을 선택하지 않는다. 종료만 있는 경우 missingStart를, 시작만 있는 경우 missingFinish를 표시한다.

반환값은 관측된 고유 API 전송 ID 수(apiCalls), 관측된 고유 성공 영수증 수(observedSuccessReceipts), 요청별 성공·실패·미확정·충돌 수, 개별 시도와 항목별 knownSum·knownAttempts·missingAttempts다. 확인된 값이 전혀 없으면 knownSum=null이며 명시적으로 관측한 0만 0으로 집계한다. missingAttempts가 있으면 부분합을 전체 합계로 사용하지 않는다. 관측 영수증이 0이라고 실제 차감이 0이라고 판단할 수 없으며 실제 차감 근거는 closedBetaStore의 기존 성공 원장이다. 모델·단계·프롬프트별 비용 계산에는 attempts를 분리해 사용한다.

현재 성공 원장·한도 예약·재시도 횟수·오류의 재시도 여부·차감·결과 재사용은 변경하지 않았다. Recall의 기존 진단 이벤트 수는 유지했다. mock 모드는 실제 공급사 API 이벤트를 만들지 않는다. 아래 검증은 live adapter 경로의 fetch를 전부 mock으로 대체하거나 localhost 공급사를 사용했다.

## 2026-10-10 이전 mock 검증 기록

| 시나리오 | API 시도 수 | 성공 차감 수 | 확인 사항 |
| --- | ---: | ---: | --- |
| 정상 성공 | 2 | 1 | 전사·생성 연결, 공급사·앱 길이 분리, 캐시·추론 중복 없음 |
| 전사 재시도 | 3 | 1 | 전사 1차 실패와 2차 연결 |
| 생성 재시도 | 3 | 1 | HTTP 실패 시도는 포함하고 취소된 본문의 사용량은 null |
| 생성 검증 실패 후 재시도 | 3 | 1 | schema_parse 실패 및 사용량 보존 |
| 응답 미확정 후 재시도 | 3 | 1 | 첫 전송 unknown, 사용량 null |
| 캐시 필드 누락 | 2 | 1 | 캐시·일반 입력 파생값 null, partial_units |
| 같은 결과 재조회와 성공 확인 반복 | 2 | 1 | 결과 재사용 2건, 추가 호출·차감 없음 |
| 생성 2회 실패 뒤 수동 재시도 | 5 | 1 | 실패 2건 포함, 새 실행과 명시적 이전 실행 연결 |

시작만 남은 경우, 종료만 남은 경우, 중복·역순 이벤트, 상충 종료(상태·사용량·연결·오류 코드), 다른 실제 전송 ID, 반복 영수증, 모순된 캐시·추론 수치를 검증했다. 조작·누락 trace, 동기 로그 sink 예외, 끝나지 않는 HTTP 오류 본문, 끝나지 않는 HTTP 성공 본문도 검증했다. 영수증 로그가 모두 유실됐지만 원장 used=1인 mock 사례로 관측치와 차감 권한을 구분했다. mock 값이며 실사용 원가 평균으로 사용할 수 없다.

| 검사 | 결과 |
| --- | --- |
| npx tsc --noEmit | 최종 변경에서 통과 |
| 최종 관련 Jest 9개 스위트 | 137개 통과, 실패·스킵 0 |
| 최종 전체 npm test -- --runInBand | 82개 스위트 통과, 5개 실패. 963개 통과, 11개 실패, 온라인 전용 2개 스킵 |
| 기준 커밋의 실패 스위트 대조 | 변경 없는 별도 worktree에서 5개 스위트 109개 통과·11개 실패. 실패 이름 11개가 변경 후와 정확히 일치 |
| git diff --check | 통과 |
| EXPO_OFFLINE=1 npx expo install --check | 통과. 도구가 오프라인 검사의 신뢰도 제한을 경고 |
| npx --no-install expo-doctor | 로컬 캐시 미설치로 ENOTCACHED. 패키지 다운로드 없이 중단 |

필요한 코드·테스트·문서 수정 후 최종 상태에서 타입 검사, 관련·전체 테스트, diff 검사를 다시 실행했다. 기준 커밋의 기존 11개 실패와 이름 및 assertion/오류 원인이 같으며 신규 실패는 0이다. 비교에서는 worktree 경로와 Jest 실행기 stack만 제외했다.

| 실패 스위트 | 개수 | 기준 커밋과 같은 원인 |
| --- | ---: | --- |
| stage1Runner | 5 | 과거 녹음 접근 불가로 gold SHA 메타데이터·READY 조건 누락 3건, capability fixture의 credential_available=false 1건, 녹음 사전 차단으로 DeepSeek 자격 증명 단계 전 중단 1건 |
| targetedRetestPrep | 1 | 과거 녹음 사전 조건이 없어 dry-run READY 대신 EXECUTION_BLOCKED |
| qwenRetest | 1 | 같은 과거 녹음 사전 조건 누락으로 dry-run READY 대신 차단 |
| blindFeedbackComparison08H | 1 | 기준 커밋에 추적되지 않은 docs/피드백_Sample.md 부재 |
| feedbackRevealPolish09E | 3 | Windows CRLF 소스에 대한 LF 문자열 assertion |

과거 개인 자료·오디오·인증정보를 복사하거나 해당 실패 조건을 변경하지 않았다. 기준 검증 worktree는 `C:/Users/Guiny/.codex/worktrees/ai-cost-final-baseline/just-speak`이며 HEAD가 동일한 ea79d1b9다. 커밋을 만들지 않기 위해 새 검증 worktree의 archive snapshot도 실행하지 않았다.

유료 API, 온라인 공급사 capability 검사, 실제 기기·Render·Play 운영 검증, 배포는 미실행이다. 계정 삭제·보존 제한 작업은 재시도하거나 우회하지 않았다. 기존 테스트는 합성 파일과 임시 테스트 DB만 사용했다.

## 변경 파일

| 구분 | 파일 |
| --- | --- |
| 연결 계약 | src/ai/contracts/costTrace.ts, transcription.v1.ts, answer-generation.v1.ts |
| 앱 제출·전송 | src/features/story/InitialStoryScreen.tsx, src/services/learningPipelineService.ts, src/ai/adapters/gatewayAiProvider.ts |
| 서버 연결·집계 | src/server/betaRequest.ts, gatewayServer.ts, costTelemetry.ts |
| 공급사 계측 | src/server/betaUpstreamTelemetry.ts, serverOpenAiAdapters.ts, answerGenerationDiagnostics.ts |
| 테스트 | tests/server/costTelemetry.test.ts, tests/server/costEventReconciliation.test.ts, tests/server/betaUpstreamTelemetry.test.ts, tests/learningPipelineSlice.test.ts |
| 문서 | 이 문서, docs/STATUS.md, docs/IMPLEMENTATION.md |

## 측정 범위와 남은 한계

진단 로그가 온전히 전달된 정상 제출에서는 전사·생성·실패·자동/수동 재시도를 요청별로 묶고, 전송 시도와 확인된 사용량을 성공 영수증 관측과 분리할 수 있다. 공급사 미제공 사용량, HTTP 오류 취소 본문, 응답 미확정·충돌은 미확인으로 남긴다. 전송 직전 시작 이벤트는 fetch 시도이며 공급사 접수·청구 확정의 증거는 아니다.

기존 진단 sink는 최선형 로그이므로 로그 자체 유실, 시작 기록 전 프로세스 종료, 원장 성공 직후 이벤트 유실을 완전히 복원할 수는 없다. 성공 차감의 최종 근거는 기존 원장이며, 로그 집계는 관측된 고유 성공 영수증 수다. 클라이언트 시도 관계는 진단용이고 공급사 청구서와 대사하지 않았다. 누락 없이 영속 복구하는 새 원장·보존 확대는 구현하지 않았으며 별도 결정이 필요하다.

달러 청구액, 당시 적용 요금·할인·무료 크레딧, 환율은 이번 계측에서 저장하거나 추정하지 않았다. 생성 비용을 재계산할 때는 각 시도의 I−C−W, C, W, O에 해당 모델·시점의 공식 요금을 각각 적용한다. 어떤 항목이 미확인이면 전체 비용도 미확인으로 표시해야 한다. 전사에 공급사 duration 사용량이 없으면 기존 앱 길이로 구한 금액은 추정이라고 명시해야 한다.

## 기존 동의 범위와 자료 출처

현재 `src/config/aiDataDisclosure.ts`의 운영 정보·진단 로그 고지는 사용량, 요청 구분 번호, 처리 시각·결과·처리 시간·오류 종류를 포함한다. 그 범위에서 가명 연결 정보와 숫자 메타데이터만 기존 `onLog`/console sink에 보완했다. 해시는 연결·재식별 가능성을 남기므로 해시만으로 익명성을 보장하지 않는다. 원본 식별자·음성·대본·질문 내용·이메일·접속 코드·API 키·Authorization 값은 새 비용 이벤트에 넣지 않았다. 기존 일반 운영 로그의 내부 tokenId 필드는 이번 변경에서 확대하지 않았다. 품질 개선 동의·수집·보존, 모델·프롬프트, 녹음 제한, 구독 정책은 변경하지 않았다.

## 검토 결론과 diff 파일

costTrace는 타입을 강제로 문자열로 변환하지 않고 허용된 리터럴만 검사한다. 인증·한도는 기존 인증 토큰과 원장, 결과 재사용은 기존 명시적 제출 identity, 재시도는 기존 PipelineError/GatewayError 규칙을 사용한다. trace가 선언하는 시도·부모는 검증된 권한 증거가 아니며 비용 연결용 클라이언트 신고 정보다. 로그 sink의 동기 예외는 기존 응답·실패 코드·retryable·한도 예약·차감·결과 재사용에 영향을 주지 않는 것을 mock으로 확인했다.

기준 ea79d1b9 대비 변경은 코드 12개·테스트 4개·문서 3개, 총 19개 파일이다. [전체 변경 diff](diffs/VERORY_AI_COST_TELEMETRY_FINAL_2026-10-10.diff)는 이 19개 파일의 미커밋 변경이며 diff 파일 자체는 제외한다. 기존 .env·개인 참고 대본·음성·DB·테스트 실행 로그를 diff에 포함하지 않는다. 고정된 19개 코드·테스트·문서만 포함하며 개인 자료·환경 파일은 열지 않는다. 기준 worktree에서 git apply --check로 형식과 적용 가능성을 확인한다.

공급사 필드 해석은 [OpenAI 음성 전사 API](https://developers.openai.com/api/reference/resources/audio/subresources/transcriptions/methods/create)와 [OpenAI Prompt caching](https://developers.openai.com/api/docs/guides/prompt-caching)를 2026-10-09 확인했다. 로컬 근거는 위 변경 파일, 기존 closedBetaStore.ts의 성공 원장, aiDataDisclosure.ts의 고지, [기존 검증 기반](P5_DISCOVERY_REVIEW_FOUNDATION.md), 합성 mock 테스트다.
