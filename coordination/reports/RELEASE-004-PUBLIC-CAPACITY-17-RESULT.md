# RELEASE-004-PUBLIC-CAPACITY-17 — RESULT

- **REVIEW / TEST_ONLY_TIMER_AUTHORITY_SEPARATION, 운영은 PARTIAL/HOLD.** 정상 인코더 지연으로 인한 UI hint 오거부를 수정했다. 운영 허가·실 공급자 과금 보증은 아니다.
- 기준 `e788d96da3baf8eb7b0b8623fac62f36089f10e2`; 구현 `7e91e3c1c987313a977f732f2ce4ebd93994b2b4`.
- clean 상태에서 최신 원격을 ff-only 동기화하고 기준 작업 폴더에서 수행했다.
- 권장 GPT-6.1 Sol / High. 실제 실행 모델/추론 강도의 독립 attestation은 없으며 권장값을 실측값으로 주장하지 않는다.
- [정규화 VALIDATION](RELEASE-004-PUBLIC-CAPACITY-17-VALIDATION.json). ChatGPT 최종 판정 대기.

## 1. 읽기 전용 시간 데이터 흐름 조사

아래 모바일 파일은 동결 앱88 SHA와 현재 브랜치 사이 diff가 없음을 확인했으며 수정하지 않았다. 기기에서 실행됐다는 증거는 아니다.

| 단계·소비자 | 시간 출처·처리 | 권위 및 한계 |
| --- | --- | --- |
| `src/ui/RecorderPanel.tsx:30` | 120ms polling으로 draft/AudioService status.durationMillis를 받아 초로 표시, 분·초 표시는 floor | 표시 관측값. 파일 stts/PCM을 읽지 않음 |
| `src/services/recordingDraft.ts:33` 및 stop | RecordingPort 상태를 전달하고 stopRecordingAndVerify 완료 asset 저장 | 파일 완료와 UI 상태를 연결, 독립 계량 아님 |
| `AccountVaultModule.kt:267` | SystemClock.elapsedRealtime의 누적 구간, pause 시간 제외. 종료 시 release/stop/fsync 전에 elapsed 포착 | Android monotonic wall-clock 기반. 44.1kHz mono AAC MediaRecorder 설정이지만 코덱 출력 길이 검증값 아님 |
| `src/accounts/nativeVaultRecording.ts:101` | native stop 완료 후 URI/크기/양수 duration 검문, durationMillis 반올림하여 asset.duration_ms | 소유자·파일 identity·저장 경계 유지. stts 계량 아님 |
| `src/services/audioService.ts:163` 공용 경로 | recorder.getStatus.durationMillis, 없으면 currentTime*1000; stop 이전 값 포착, stop 후 파일 존재/size 검증 | native recorder 관측값. benchmark 별도 경로에는 Date.now fallback도 있음; 제품과 구별 |
| `learningPipelineService.ts:241`, recallAnalysisService | 저장된 asset.duration_ms를 ASR 요청과 transcript audio ref로 전달 | 힌트를 전달할 뿐 파일 시간을 새로 검증하지 않음 |
| `gatewayAiProvider.ts:15` → `betaRequest.ts:36` | multipart duration_ms 문자열 → 기존 Number 변환·유한 양수 검문 | wire 표현을 number로 정규화. 이 production 공용 파서는 이번에 수정하지 않음 |
| `accountAsrEvidence.ts` 테스트 후보 | 양의 safe integer hint 검문 후 실제 동일 Buffer의 sample table 검사, 원본 SHA 및 hint binding | hint는 권위 아님. stts 및 완전 AAC-LC frame bound가 180초 검문 |
| `accountCostAuthority.ts:99` | 정상 계량 evidence만 견적, 항상 180*audioSecondMicros | UI/파일 짧은 시간으로 선예약액 할인 없음 |
| AudioPlayback/RecordingFacts/feedbackRevealService | asset duration의 표시·진행 정보 | UX 관측값. 실 음성 시간 보증 아님 |
| answerLearning/scopedLearningRepository/recallAnalysisService | duration>0와 상태·size·소유자·파일 조건을 함께 검사 | 로컬 입력 무결성/UX 기본 검문. 서버 quota·비용 권위 아님 |
| qualitySignalService/qualityStore | recording_duration_ms를 진단에 전달하고 정수/양수 형식 검사 | 품질 진단 입력. 실측 계량으로 승격하면 안 됨 |
| serverOpenAiAdapters legacy LiveCallLedger | client duration/1000을 옛 usage.audioDurationSec 항목에 기록 | 의미상 위험은 남음. 해당 tracker의 실행 제한은 횟수이며 이 길이로 비용/권리 예약하지 않음 |
| betaUpstreamTelemetry/costTelemetry/costPricing | client 시간 별도, 공급자 usage를 구별; 비용은 provider_usage 없으면 미산정 | 기존 legacy client-duration을 실제 청구로 신뢰하지 않음 |

조사한 후보의 안전 계약이 클라이언트 시간만을 믿어야 성립하는 숨은 비용·권리 소비자는 발견하지 않았다. 기존 legacy live 경로 전체가 안전하다는 뜻은 아니며 운영 연결은 HOLD다. 이 때문에 허용된 test-only 후보 수정만 진행했고 공용/모바일 소비자나 운영 설정은 변경하지 않았다.

## 2. 재현·최소 수정

변경 전 CAP16 실제 fixture의 strict 검사만 실행: **4 PASS / 54 선택 제외**, 250ms/271ms가 거부되는 종전 동작을 재현했다. 이 선택 실행은 최종 회귀 합계에서 제외했다.

CAP16의 동일 합성 파일 SHA `d386b1035e258ef55015ad2577f08799ee3e14a04386059bdd78ed631bc22c61`와 저장된 영수증을 재사용했다. source 250ms, stts 13,024/48,000=271.333ms, PCM 13,312/48,000=277.333ms. **이번 FFmpeg/decoder 실행 0회**이며 CAP16의 같은 배포본 교차검증 기록을 재사용한다. 새 설치·다운로드·실행파일 취득 없음.

변경된 production 디렉터리 파일은 **accountAsrEvidence.ts 하나**이며 진입부 NODE_ENV=test 검문 안에서만 적용된다.

- duration_ms는 number 형식의 **1..Number.MAX_SAFE_INTEGER 정수**여야 한다. 누락·0·음수·소수·NaN/Infinity·unsafe integer·비정상 타입은 INVALID_REQUEST다.
- 정상 hint와 sample timeline의 대소 비교만 제거했다. 실 공급자에 적용할 ±N 허용 오차를 만들지 않았다. 아주 큰 safe integer도 불신 hint일 뿐이며 비용이나 서버 파일 상한을 바꾸지 않는다.
- 실제·mock 모두 같은 hint 계약을 사용하되 evidence tag는 그대로 분리한다.
- hint는 요청 중 변경되지 않았는지 기존 binding으로 계속 검사한다. 바이트 SHA, 파일 크기·mime/model·filename 검문 유지.
- m4aContainer.ts, Account cost authority, route 예약 순서, 실제 공급자 adapter 및 live 차단 코드는 **변경0**.
- 검증된 stts + complete LC frame bound≤180초, 180초 선예약, 고객 권리→비용→claim→fake upstream 순서 유지.
- 변경 파일: `src/server/accounts/accountAsrEvidence.ts`, `tests/accounts/accountAsrEvidence.test.ts`, `tests/accounts/m4aContainer.test.ts`, `tests/accounts/creditPackGateway.test.ts`.

기존 CAP16 fixture README의 strict timer 설명은 **당시 상태의 보존 기록**이다. 현재 후보의 변경 계약은 이 CAP17 보고서 및 구현 SHA가 기준이다.

## 3. 예측 가능한 처리표

| 입력 | 결과 | 비용/보증 |
| --- | --- | --- |
| UI250ms + 실제 271.333ms 컨테이너 | fake ASR 허용 | **180초 예약**; source/PCM/청구 시간과 동일하다고 하지 않음 |
| UI1ms + 179.989초 구조 변형 파일 | fake ASR 허용 | **180초 예약**; 장시간 fixture는 table mutation이며 독립 decode 아님 |
| UI1ms + 32kHz 정확180초 구조 변형 | fake ASR 허용 | **180초 예약** |
| UI1ms + 180.001초 파일 | upstream 전 거부 | 비용0·새 호출0 |
| UI1ms + stts180초이나 48kHz 마지막 frame이180초 초과 | upstream 전 거부 | 기존 보수적 frame cap 보존 |
| 정상보다 큰 hint/180001/최대 safe integer + 짧은 정상 파일 | 허용 | 비용은 그대로180초, hint는 단위 추정 근거 아님 |
| missing/빈 문자열/음수/0/소수/unsafe/NaN/Infinity/비정상 타입 | 거부 | 원시 wire의 문자열은 기존 Number 변환 후 검사. 직접 number 계약의 문자열·boolean·object는 거부 |
| sample 수/offset 불일치·truncate·파일 bytes cap 초과 | 거부 | hint1ms도 우회 불가 |
| 파서 복사본·업로드 원본·hint 중간 치환 | 거부 | 기존 SHA·요청 binding 보존 |
| 악성 AAC payload + 정상 sample table + UI250ms | **컨테이너는 통과할 수 있음**, fake ASR도 통과하는 한계 시험 | 180초 예약은 유지하지만 **CODEC_NOT_VALIDATED / 운영 금지** |

## 4. 검증·실패 이력

| 최종 독립 그룹 | suites | PASS | FAIL/제외 |
| --- | ---: | ---: | ---: |
| M4A/ASR/입력 계수/비용/PUBLIC | 5 | 175 | 0/0 |
| HTTP + 임시 SQLite gateway | 1 | 126 | 0/0 |
| 권리·환불·삭제·복구 원장 | 5 | 116 | 0/0 |
| 서버·maintenance·비밀/응답 경계 | 6 | 91 | 0/0 |
| **합계** | **17** | **508** | **0/0** |

TypeScript, workspace:check(v1.1.9/88, release82Ancestor=true), diff --check 모두 exit0. 독립 CI0. 무료 월3·비구독5/15/30·monthly-33 INACTIVE·소유자/admission/PENDING, 일·월·동시성 한도, retained recovery, 탈퇴/동의/RTDN/환불/maintenance/timeout/disconnect, practice_analysis503 및 PUBLIC live 거부 기존 회귀를 유지했다. 낮은 hint 새 시험에서도 원본 바이트 동일성과 180초 선예약을 fake upstream 내부에서 확인했다. 기존 로그의 live 라벨 시험은 loopback 모의 서버·실행 거부 시험이며 실제 API 호출이 아니다.

초회 parser 그룹 115 PASS. 초회 gateway **123 PASS / 3 FAIL**:
1. invalid hint가 공용 request parser에서 원장 등록 전에 거부되는데, 시험은 등록된 원장을 조회했다. 미등록/비용0 기대값으로 수정.
2. 큰 Buffer를 Jest deep equality로 비교한 장시간 fixture 두 건이 5초 시험 제한을 넘었다. Buffer 타입+Buffer.equals의 정확 바이트 비교로 바꾼 후 같은 입력이 통과했다. 독립 CPU 프로파일링을 한 것은 아니며 호스트 지연 가능성까지 해소했다고 주장하지 않는다.
3. 서버/시험 timeout, 비용 상한, 운영 guard를 늘리거나 우회하지 않았다.

최종 4그룹만 집계했다. 모든 초기·최종 JSON의 파일 크기/SHA/시험 수는 VALIDATION에 분리했다.

## 5. 실제 증거를 얻기 위한 한정 시험 제안 — 이번 실행 0

다음은 승인 요청에 쓸 **계획 초안**이지 현재 실행 권한이 아니다.

### Android corpus

우선 소유자가 제공하거나 별도 승인된 빈 QA 환경에서 만든 **개인 음성 없는 Android MediaRecorder AAC 2개**를 확보한다. 연속 1~3초 톤 1개와 pause/resume 후 총 유효 1~3초 톤 1개가 최소 범위다. 각각 package/source SHA, Android/encoder 버전·44100Hz/mono/AAC 설정, stop/flush·UI/native elapsed, byte length/SHA, stts/stsz/stsc/stco/co64 및 edit list/metadata, 독립 decoder PCM sample 수·도구 출처를 기록한다.

생성이 필요하면 신규 빈 QA AVD **1개**, 승인된 비개인 tone 입력만 사용, 계정/로그인·기존 Flip5/다른 AVD·개인 자료 분리 및 실제 외부 통신 차단을 먼저 입증해야 한다. 기존 승인된 QA 바이너리를 식별할 수 없으면 설치/빌드 승인부터 별도로 받아야 하며 자동 설치·빌드하지 않는다. 첫 실패 시 자동 재시도하지 않는다. 원본·가공본 해시는 각각 보존하고 edit list 때문에 거부돼도 parser를 즉석에서 완화하지 않는다. 2개로 모든 Android 구현 호환성을 보증할 수 없다.

### 실제 gpt-transcribe

공식 모델 문서는 `gpt-transcribe`의 file transcription 지원과 **$0.0045/분**을 표시한다. API reference는 duration usage의 seconds/type을 정의하지만 사용량은 선택 필드이며 모델별 실제 반올림/청구와 이 fixture 수용을 입증하지 않는다. [모델](https://developers.openai.com/api/docs/models/gpt-transcribe), [API reference](https://developers.openai.com/api/reference/resources/audio/subresources/transcriptions/methods/create). 2026-11-11 조회, 운영 계정 가격·접근 권한 실측 아님.

승인서 초안은 **승인된 비개인 파일2개, 직접 전사 요청 총2회, 자동 재시도0, 생성/분석0, 별도 시험 프로젝트·제한 credential·소유자·허용 endpoint·기록 위치·총 예산 명시**로 한정한다. 각 파일 SHA를 전송 직전/직후 대조하고 다른 파일 입력을 금지한다. 총2회의180초 보수적 예약을 문서 요율로 계산하면 $0.027이며 **승인 예산 제안 $0.05**다. 이는 실제 청구 hard cap 보증이 아니므로 owner가 적용 가능한 비용 차단과 동일 프로젝트의 다른 호출 부재를 입증하지 못하면 실행 전 중단한다. 키 본문을 출력·Git에 보관하지 않는다.

응답에서는 HTTP 결과·요청 ID의 안전한 참조·model·usage 필드 존재/타입/seconds·전송 SHA·소요시간만 최소 보존하고 인증 header/원문 전사를 공개 로그에서 배제한다. 공식 사용량/청구 관측과 컨테이너·PCM 시간을 별도 대조한다. 두 표본으로 반올림 규칙을 일반화하거나 임의 ±N을 승인하지 않는다. usage 누락·불일치·권한·요율 불확실 시 예약을 감액하지 않고 HOLD하며 추가 호출은 별도 승인이다.

## 6. 보존·잔여 차단·종료

최우선 잔여 차단은 **실 Android 인코더 호환·AAC payload 유효성과 실제 공급자 계량/청구 증거 부족**이다. 기존 운영 owner/key/cap·Terra schema/요율·legacy live·구매 관문 미검증도 유지한다. 이번 수정은 UI hint 오거부를 해결했을 뿐 공개 출시 조건을 충족하지 않는다.

앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` ref 불변. 08 보존 후보·기존 캐시·fixture·사용자 파일 미수정. 실제 키/운영DB/기기/AI/결제/Play/Render/Firebase/Android build·서명 접근·실행0. AAB 및 graph 승인0/1 유지.

원시 JSON7개 **283,043 logical bytes**를 ignored artifacts에 로컬 보존, 공개 normalized report에는 상대경로·SHA·집계만 기록했다. 소스/시험4개 논리 증가량은 기준 Git blob 대비6,335bytes이며 디스크 실제 할당 증가량은 아니다. 기존 전체 저장공간과 cache 재귀 스캔 없음, 신규 도구/파일 corpus 복사 없음, 추가 삭제0. 기존 합성 시험의 자체 임시 SQLite teardown만 기존 범위대로 동작했다. 공식 코드·증거는 C등급 보존, 실제 볼륨 확보량 주장 없음.

**PRODUCTION_NO_GO / PUBLIC_COST_CLOSURE=false / AAB_READY=false**, TASK-026/028·Track B HOLD. CURRENT REVIEW 일반 push 후 원격 SHA를 대조하고 종료한다. 다음 TASK/주문 자동 발행이나 main 병합은 하지 않는다.
