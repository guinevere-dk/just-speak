# RELEASE-004-PUBLIC-CAPACITY-18 — RESULT

- **REVIEW / OWNER_INPUT_REQUIRED/BLOCKED — 승인 전 사전검토 완료, 실제 시험 NO-GO.**
- 기준 원격/동기화 SHA: `cf048a60fa64ba6dfc33e1b7b1bf1a9df93c5efa`. clean 상태에서 fetch 및 ff-only 동기화했다. CAP17 제출 `3a4c0dd55d0b093682b424aafc5de1b85d2756b8`의 후속 지시만 수행했다.
- 확인일: 2026-11-11 KST. 권장 GPT-6.1 Sol / High. 실제 실행 모델·추론 강도의 독립 attestation은 제공되지 않아 권장값을 실측으로 표시하지 않는다.
- 코드·테스트·운영 설정 변경 없음. [정적 검증 영수증](RELEASE-004-PUBLIC-CAPACITY-18-VALIDATION.json). ChatGPT 최종 판정 대기.
- **가장 먼저 필요한 것은 비개인 Android 입력과 전용 시험 프로젝트를 책임질 owner의 증거 및 한정 승인이다.** 이 작업의 READY는 녹음이나 유료 호출 승인으로 해석하지 않았다.

## 1. 네 가지 관문

PASS_STATIC/PASS_DOC는 해당 소스 또는 공식 계약 확인만 뜻한다. 실환경 PASS가 아니다.

| 관문 | 이미 증명 가능한 것 | 미확인·차단 | 다음 단계 GO 조건 |
| --- | --- | --- | --- |
| Android | PASS_STATIC: 제품 native 경로는 MIC→MPEG-4/AAC, 44.1kHz mono·128kbps. pause 시간 제외 timer와 파일 종료/fsync가 분리됨 | UNKNOWN: 실제 Android 원본 2개·출처·바이너리 SHA·빈 QA 환경·실효 네트워크 차단. BLOCKED: 녹음/기기 진입 | 아래 A1/A2 계약과 owner 승인. 기존 개인 기기나 저장소 검색 금지 |
| provider | PASS_DOC: gpt-transcribe 파일 전사와 optional usage 계약. PASS_STATIC: 실제 adapter와 test-only 경계 확인 | UNKNOWN: 전용 프로젝트 owner·모델 허용·최소권한 키 경로. BLOCKED: 재시작/동시 실행에도 총2회인 독립 제어 미구현 | 승인된 프로젝트에만 라우팅, 명시된 두 파일만 Buffer 입력, 영속 요청수 제어 검증 후 별도 실행 승인 |
| cost cap | PASS_DOC: org/project 강제 월 한도와 알림의 차이 확인. 계산상 두 요청 최대180초씩 $0.027 | UNKNOWN: 실제 강제 한도 활성/금액·소진액·다른 호출·경고 상태. 조직 월 $15/80·100% 경고 진술은 hard cap 증거가 아님 | 소유자의 최신 한도 증거, 다른 writer 없음, 별도 호출수 제한, 아래 잔여 위험 수용. $0.05 절대 중단 보증 불가 |
| operational legacy | PASS_STATIC: 미설정 mode/legacy live, test-only admission/cost 및 provider key fallback 경로 확인 | UNKNOWN: 현재 운영 배포/환경값과 실제 Play checkout 연결. BLOCKED: 운영 교체·공개 출시 | 운영 owner가 별도 승인한 연결 검증 필요. 이번 극소량 시험이 성공해도 운영 GO로 승격 불가 |

새 mock을 늘리거나 기존 보호 장치를 제거해서 관문을 통과시키지 않았다.

## 2. Android 입력 2개와 검증 계약 — 이번 실행 0회

### 정적 데이터 흐름

| 공개 소스 | 확인 내용·한계 |
| --- | --- |
| [AccountVaultModule.kt](../../android/app/src/main/java/com/justspeak/app/AccountVaultModule.kt) start/pause/resume/stop | monotonic elapsed 누적, pause 구간 제외. stop 시 timer를 먼저 포착하고 recorder.stop/release→fsync→descriptor close. timer가 encoded sample 시간이라는 보장은 없음 |
| [nativeVaultRecording.ts](../../src/accounts/nativeVaultRecording.ts), [RecorderPanel.tsx](../../src/ui/RecorderPanel.tsx) | 소유자/URI/양수 시간/크기 검사 후 asset.duration_ms 저장. UI는 120ms 간격 status를 표시. 파일 stts/PCM 계량이 아님 |
| [audioService.ts](../../src/services/audioService.ts), [recordingDraft.ts](../../src/services/recordingDraft.ts) | 공용 경로는 status/currentTime을 stop 전에 포착하고 파일 존재·크기를 나중에 검문. benchmark의 wall-clock fallback을 제품 증명으로 쓰지 않음 |
| [learningPipelineService.ts](../../src/services/learningPipelineService.ts), [gatewayAiProvider.ts](../../src/ai/adapters/gatewayAiProvider.ts), [betaRequest.ts](../../src/server/betaRequest.ts) | 저장된 duration_ms→multipart 문자열→Number/유한 양수 검문. client metadata는 불신 힌트이며 공급자 청구량이 아님 |
| [accountAsrEvidence.ts](../../src/server/accounts/accountAsrEvidence.ts), [m4aContainer.ts](../../src/server/accounts/m4aContainer.ts) | NODE_ENV=test 안에서 양의 safe-integer hint, 원본 SHA/binding, 제한된 AAC-LC sample table·180초 상한을 검문. payload의 실제 디코딩·Android 호환성은 보증하지 않음 |

### 필요한 파일은 정확히 두 개

| ID | 획득 조건 | 별도로 기록할 것 |
| --- | --- | --- |
| A1 | 승인된 빈 QA 환경에서 제품 native 녹음 경로로 비개인 톤/무음 연속 1~3초 | 원본 M4A, 녹음 시작/정지 순서·UI timer·stop/fsync 완료. 목소리/배경 대화가 섞이면 사용 금지 |
| A2 | 같은 제품 경로에서 pause/resume을 포함하고 유효 녹음 구간 합계 1~3초의 비개인 톤/무음 | 각 활성 구간 및 pause 시간, resume/stop/fsync 완료. pause가 media timeline에 반영되는 실제 결과는 추정 금지 |

공통 출처 명세: owner, 비개인 확인, 생성 일시, 앱 소스 SHA/바이너리 SHA, Android/encoder 식별 정보, 설정(44.1kHz mono AAC/MPEG-4·128kbps), 정확한 승인 저장 위치·파일명·bytes·SHA256, 보존 기간/책임자. 현재 실제 두 파일의 bytes/SHA는 **UNKNOWN**이다. 기존 파일을 찾아 읽거나 CAP16 fixture를 다시 읽지 않았다.

owner가 이미 생성한 비개인 두 파일과 출처를 제공하는 방법을 우선한다. 새 녹음이 필요하면 별도 빈 QA 환경·앱 바이너리·ADB 타깃·실효 네트워크 차단 증거를 먼저 승인받아야 한다. 이전 Flip5 QA 승인으로 개인 저장소 열람이나 새 녹음을 허용하지 않는다. 이번에는 AVD/기기 목록 조회도 하지 않았다.

### 후속 승인 후 검사 순서와 거부 기준

| 단계 | 필요한 증거 | 실패 시 |
| --- | --- | --- |
| 입력 identity | 허용된 두 원본만, bytes와 SHA256을 검사/전송 전후 고정; 변경/대체 없음 | STOP, 업로드 금지 |
| 컨테이너 | ftyp/moov/mdat 경계, audio track 하나, AAC-LC 설정, mdhd timescale, stts/stsz/stsc/stco 또는 co64의 개수·offset·chunk/sample 일치 | 알 수 없는 구조·불일치·범위 초과는 거부 |
| edit-list/metadata | elst 등 edit 영향, priming/padding, 추가 track 및 개인 metadata 유무. 문서화하지 않은 edit를 생략하지 않음 | 현 parser 지원 밖이면 fail-closed. 원본을 고쳐 통과시키지 않음 |
| 실제 미디어 | 출처/버전/무결성이 확인된 decoder의 완전 디코딩, PCM sample 수·채널·sample rate·오류/잘림·frame padding | 디코딩 실패나 미검증 시간 변환이면 전송 금지 |
| 시간 비교 | UI timer, stts 시간, 완전 AAC frame 상한, decoded PCM 시간을 각각 보존. 서버 cap은 파일 증거로 판정 | client timer로 cap 할인/통과 금지; 모호하면 STOP |
| 기존 parser | test-only 결과 및 거부 사유를 실제 파일 증거와 대조 | parser PASS만으로 실 provider/운영 PASS 금지 |

CAP16의 250ms source / 271.333ms stts / 277.333ms PCM은 **기존 보고**이며 동일 FFmpeg 배포본의 검사/디코딩이라는 한계가 있다. 이번에 재측정하지 않았다. 이를 독립 decoder나 Android 실측 증명으로 승격하지 않는다. 향후 decoder 출처와 독립성을 따로 기록해야 한다.

## 3. 비용·권리·legacy 경계의 정적 추적

| 경로 | 이번 확인 | 운영 의미 |
| --- | --- | --- |
| [publicLiveBoundary.ts](../../src/server/publicLiveBoundary.ts) | mode가 undefined이면 이 guard는 거부하지 않음. 명시 PUBLIC은 거부, CLOSED_TEST는 허용 | 미설정만으로 실제 호출한다는 뜻은 아님. 다른 live/key/권한 관문이 있지만 mode 미설정이 public 비용 보호의 증명도 아님 |
| [runGateway.ts](../../src/server/runGateway.ts), [accountVerificationRuntime.ts](../../src/server/accounts/accountVerificationRuntime.ts) | legacy live/key 경로 존재. ai-approved runtime의 서버 생성 인자에는 serviceCost/serviceAdmission 연결이 없음 | 운영 env·배포 SHA 미열람, 사용 여부 UNKNOWN. 테스트 비용 후보를 운영 전체 상한이라고 주장 불가 |
| [accountGatewayComposition.ts](../../src/server/accounts/accountGatewayComposition.ts), [accountVerificationServer.ts](../../src/server/accounts/accountVerificationServer.ts) | admission/cost는 test-only 조합, creditPacks/results/admission 의존. practice_analysis 거부 경계 유지 | 운영 라이브 대체 구현이 아님 |
| [accountAiRoutes.ts](../../src/server/accounts/accountAiRoutes.ts) | 고객 권리/세션/maintenance 재검문, 파일 binding→고객 예약→비용 예약→결과 claim→upstream 순서. retained/replay 경계 존재 | 실제 공급자와의 원자적 정산 보장으로 확대하지 않음 |
| [accountCostAuthority.ts](../../src/server/accounts/accountCostAuthority.ts) | test-only 증거로 최대180초 선예약. 짧은 client timer에 따라 할인하지 않음 | 정책 요율과 실 provider 과금이 일치하는지는 미검증 |
| accountAsrEvidence / accountAiRoutes | MOCK_ASR_USAGE는 서버 Symbol인 mock 계약. INCONSISTENT는 unknown 정산/HOLD. MISSING은 180초 비용을 유지하지만 success 경로여서 자동 HOLD와 같지 않음 | 아래의 missing/rounding/unknown HOLD는 **후속 실험 요구사항**이며 이미 구현됐다고 주장하지 않음 |
| [accountAdmissionRoutes.ts](../../src/server/accounts/accountAdmissionRoutes.ts) | 인증/세션/권리 검문 뒤 checkout-intent에 SERVICE_APPROVED 요구, test-only | src 전체 checkout-intent/requestPurchase/requestSubscription/checkoutIntent 문자열 검색은 서버 경로만 확인. 동적 호출 등 실제 모바일/Play 결제 연결까지 입증하지 못함 |
| [serverOpenAiAdapters.ts](../../src/server/serverOpenAiAdapters.ts) | gpt-transcribe, 기본 api.openai.com/v1, config key→env key fallback; ASR에 명시 project/org header 없음. Buffer 없을 때 URI 파일 읽기 fallback | 실제 키의 프로젝트 귀속 UNKNOWN. 무작정 기존 adapter를 실험 실행기로 호출하면 안 됨 |
| 같은 adapter 및 [adminMonitor.ts](../../src/server/admin/adminMonitor.ts) | 기존 live tracker는 process-local 총6/종류별2. 비용 조회용 별도 project 설정이 ASR routing 증명은 아님 | 재시작에도 총2회 제한이 아님. 실제 값/키/관리 API 조회 0회 |

후속 실험의 최소 실행 경계는 고정 endpoint/model, 명시된 두 Buffer와 SHA만 입력, ambient key/URI fallback 차단, 승인된 전용 프로젝트에 한정된 최소권한 credential, 시작 전 영속 attempt 슬롯 소비, 동시 실행·재시작 후 추가 호출 거부다. timeout/HTTP 오류도 이미 보낸 1회로 계산한다. retries=0이며 오류/불명확한 usage가 발생하면 다음 호출도 중단한다. 이 제어의 코드·합성 검증 및 실제 실행은 **후속 승인 범위**로 남긴다. 현재 guard를 완화하지 않았다.

## 4. 공식 계약 재확인과 비용

아래 네 공식 원문을 2026-11-11에 읽기 전용 확인했다. 실제 API/계정 화면에 접속한 증거가 아니다.

- [gpt-transcribe 모델](https://developers.openai.com/api/docs/models/gpt-transcribe): 파일 전사 요율 **$0.0045/분**. 이번 계획의 모델은 gpt-transcribe로 한정한다. 별도 불변 dated snapshot을 확인했다고 주장하지 않는다. 실행 직전 모델·요율을 다시 대조하고 변경 시 STOP한다.
- [전사 응답 계약](https://developers.openai.com/api/reference/resources/audio/subresources/transcriptions/methods/create): usage는 optional이며 duration 또는 tokens 형태가 가능하다. duration.seconds는 number이지만 stts/PCM과 동일한 시간이나 특정 소수 정밀도·반올림을 보장하지 않는다. 실제 응답 전에는 허용 오차를 정하지 않는다.
- [강제 지출 한도](https://developers.openai.com/api/docs/guides/spend-limits): alert는 통지 기능이다. org/project 월 hard limit은 초과 요청을 거부하지만 반영 지연 때문에 기록된 지출이 한도를 조금 넘을 수 있다. 조직은 전체 프로젝트, 프로젝트 한도는 해당 프로젝트 청구 범위다. 별도 usage-tier 제한과도 구별한다.
- [조직 전사 사용량 집계](https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/usage/methods/audio_transcriptions): project/key/model 필터·그룹과 시간 bucket을 지원한다. seconds는 정수 집계이고 num_model_requests가 별도다. 요청별 sample 길이나 공식 결제 청구액 자체가 아니며 집계 지연 SLA를 확인하지 못했다.

### owner가 직접 확인할 화면과 증거

[조직 Limits](https://platform.openai.com/settings/organization/limits) 및 [설정에서 선택한 시험 프로젝트](https://platform.openai.com/settings/)의 Limits → Spend → Edit spend limit에서 **Enforce a hard limit** 활성/금액을 확인한다. 변경하지 말고 현재 증거를 제공해야 한다. owner/권한, 전용 비운영 프로젝트 귀속, 모델 허용, 현재 소진액, 다른 writer/프로젝트 공유 여부, timestamp가 필요하다. project/key 원문·개인 식별자·관리 토큰은 보고서에 넣지 않는다.

현재 해당 화면/환경값은 열람하지 않아 모두 UNKNOWN이다. 최소권한 시험 credential의 안전한 주입 위치와 회수 책임자도 미확정이다. 채팅이나 Git에 키를 보내는 방식은 허용하지 않는다.

### 두 요청의 예상 비용과 상한 한계

- 2 × 180초 ÷ 60 × $0.0045 = **$0.027**: 각 파일을 180초로 예약하는 보수적 전사 예상액.
- 제안 승인 envelope: **$0.05**. 별도 두 요청 제한과 owner의 잔여 위험 수용을 포함하는 승인 범위이며 공급자에 강제한 정확한 거래별 한도가 아니다.
- 월 hard limit은 이미 소진된 금액·다른 호출·집계 지연·동시성에 영향받는다. $0.05 시험 한도를 정확히 보장하지 않는다. 세금/환율/공식 청구와 파일별 반올림 차이도 이번 실측 없음.
- 요청 2회는 최대치다. 첫 요청에서 usage 누락·예상 밖 tokens 형태·반올림 불확실·통계/요율 불일치·timeout이면 **180초 예약 유지 + 원장 HOLD + 다음 호출/재시도 금지**. ±N초를 임의 채택하지 않는다.
- 공식 청구 확인은 시험 프로젝트/시간/요청수를 구분한 집계와 비용 자료를 owner가 나중에 대조해야 한다. 전체 조직 비용을 이 두 요청의 실측으로 사용하지 않는다.

## 5. 후속 시험 영수증 설계 — 현재 모두 NOT_EXECUTED

| 입력 | 원본 bytes/SHA 전·후 | UI / stts / frame / PCM | 모델·attempt 슬롯 | HTTP·안전한 request 참조 | usage 형태·원시 수치 | 집계 seconds/요청수·공식 비용 |
| --- | --- | --- | --- | --- | --- | --- |
| A1 연속 | UNKNOWN / NOT_EXECUTED | UNKNOWN | gpt-transcribe / 미소비 | NOT_EXECUTED | NOT_EXECUTED | UNKNOWN |
| A2 pause/resume | UNKNOWN / NOT_EXECUTED | UNKNOWN | gpt-transcribe / 미소비 | NOT_EXECUTED | NOT_EXECUTED | UNKNOWN |

원문 전사 내용, Authorization, 개인 절대경로, 전체 raw 응답/환경변수는 증거로 저장하지 않는다. 허용 필드만 새 영수증에 남기며 request ID는 제한된 안전 참조로 연결한다. 실제 비용과 계산상 예약액은 별도 열이다. 실패한 요청도 시도 횟수에서 빼지 않는다. trial ledger와 증거 보존 위치/접근권한/기간은 실행 전에 owner가 확정한다.

## 6. owner 결정은 세 가지로 묶는다

1. **입력·QA 경계:** A1/A2 비개인 Android 원본과 출처를 제공할지, 별도 빈 QA 환경에서 새로 만들지 선택. 정확한 파일/환경·바이너리·네트워크 차단 증거, 저장 위치·보존 기간·책임자를 확정. 개인 음성/기존 사용자 파일은 범위 밖.
2. **시험 프로젝트·비용 방어:** 전용 비운영 프로젝트 owner가 강제 org/project cap 활성/금액·잔여액·다른 writer 없음·모델 제한을 증명. 최소권한 키를 비밀 노출 없이 주입/회수하는 경로와 책임자를 지정. alert만 있거나 귀속이 불명확하면 BLOCKED.
3. **한정 실행·종료 승인:** 위 자료와 영속 총2회 제어의 검증 결과를 본 뒤 gpt-transcribe 최대2회·재시도0·예상 최대예약 $0.027/제안 envelope $0.05 및 강제한도 지연 위험을 명시 수용. 오류 즉시 HOLD, 시험 후 호출 비활성화·credential 처리·증거 보존을 확정. 생성/Terra/분석은 0회 유지.

현재 이 증거와 승인이 없으므로 이번 제출은 **OWNER_INPUT_REQUIRED/BLOCKED**다. 결정 전 새 fixture/실험용 코드/운영 연결을 추가하지 않았다. 세 항목을 충족해도 이번 문서가 스스로 실행 권한을 발급하지 않는다.

## 7. 검증·보존·종료

- 수행: 안전한 공개 소스 정적 읽기·문자열 검색, 공식 문서 읽기, source SHA256/보존 ref 대조, 문서 링크 검사, workspace 검사, diff 검사. 상세는 VALIDATION.
- `npm run workspace:check` exit0: 기준 작업 폴더, version1.1.9/code88, release82Ancestor=true. CAP18에서 unit/TS/미디어 테스트는 실행하지 않았다. CAP17의 17 suite/508 PASS는 과거 결과이며 이번 결과로 재집계하지 않는다.
- 신규 fixture 생성·읽기/디코딩·오디오 파일 접근, Android/AVD/ADB/설치/녹음/빌드, 유료/실 OpenAI 및 계수 API, 계정 설정/키/환경값/DB/P12/DPAPI 접근, Firebase/Play/Render, 다운로드·삭제·CI 실행 **모두 0회**.
- 제출 파일은 RESULT·VALIDATION·CURRENT 세 문서뿐. 소스/테스트/앱88/runner/server frozen ref와 08 worktree·캐시·기존 증거는 수정하지 않았다. 캐시/보호 파일 전체 스캔으로 불변을 증명했다고 주장하지 않는다.
- 현재 제품 기록 무료 월3·비구독 5/15/30회권·monthly-33 INACTIVE 유지. 기능 OFF, **PRODUCTION_NO_GO / PUBLIC_COST_CLOSURE=false / AAB_READY=false**.
- signed AAB **0/1**, release graph **0/1** 미소진. TASK-026/028·Track B HOLD. REVIEW 일반 push와 원격 SHA 대조 후 종료하며 다음 TASK를 발행/시작하지 않는다.
