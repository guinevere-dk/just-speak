# RELEASE-004-PUBLIC-CAPACITY-18 — 실제 Android AAC·gpt-transcribe 과금 증거의 진입 관문

- **상태: READY / PREFLIGHT-ONLY (외부 시험·비밀정보 접근은 미승인).** Codex 단일 다음 TASK.
- **권장 모델: GPT-6.1 Sol / High.** 이번 작업은 read-only 실제 증거 진입 조건·소스 경로·실험 계약 작성이다. 외부 호출·지출·운영 보안 변경이 필요한 작업으로 범위를 확대하지 않는다. 실행 모델·추론 강도는 독립 기재.
- 브랜치 `codex/isolated-learning-transfer`, CAP17 제출 기준 SHA `3a4c0dd55d0b093682b424aafc5de1b85d2756b8`. 시작 전 최신 fetch 및 clean/ff-only 증명. `main` 병합·과거 08 보존 후보 전체 병합/cherry-pick·rollback 금지.
- 선행: [CURRENT](../CURRENT.md), [CAP17 ChatGPT REVIEW](../reports/RELEASE-004-PUBLIC-CAPACITY-17-CHATGPT-REVIEW.md), [CAP17 RESULT](../reports/RELEASE-004-PUBLIC-CAPACITY-17-RESULT.md), [VALIDATION](../reports/RELEASE-004-PUBLIC-CAPACITY-17-VALIDATION.json), `accountAsrEvidence.ts`, `m4aContainer.ts`, `accountCostAuthority.ts`, `accountAiRoutes.ts`, `serverOpenAiAdapters.ts`, `betaRequest.ts`, `AccountVaultModule.kt`, mobile recording stack. 실제 API 호출 코드는 read-only.
- 목적: CAP12~17의 테스트 전용 비용·미디어 계약을 **실제 운영 증명으로 착각하지 않고**, 첫 실기기/공급자 극소량 시험을 실행할 수 있는지 판정한다. 추가 `PASS 100건`이 아니라 **증거 출처·소유자 승인·기술/비용 하드 게이트**를 제출한다.

## A. Read-only 전제 검문

1. CAP17의 제품 녹음 경로 Android `MediaRecorder` AAC mono 44.1kHz, pause/resume/stop/flush, 앱 timer, 서버로 보낸 파일/metadata 경계를 재확인하고 **필요한 정확한 fixture 2개**의 획득·검증 계약을 만든다. (a) 1~3초 톤/무음, (b) pause/resume로 유효 녹음 1~3초. 사용자·제3자의 개인 음성이나 기존 기기 파일을 검색·복제·업로드하지 않는다.
2. 무관한 기존 AVD 데이터·사용자 Flip/Fold 기기·Google 계정·캐시/저장은 보호. 별도 승인된 빈 QA 환경이 없거나 앱 바이너리·입력·네트워크 완전 차단을 입증하지 못하면 **Android 녹음/에뮬레이터 실행 전에 중단**하고 필요한 owner 선택지를 간결히 보고한다. 이전 Flip5 일반 QA 허용을 비개인 음성 녹음/개인 저장소 조사로 확장해 해석하지 않는다.
3. 실 M4A에서 검사할 box/track/edit-list/metadata, byte length/SHA, stts·stsz·stsc·stco/co64, 프레임 padding, 독립 decoder PCM 길이, 기존 test-only parser 결과, 거부일 때의 운영 fail-closed 판정 표를 정의한다. CAP16 FFmpeg 동일 배포본 교차검증은 그대로 그 한계와 함께 적는다. **이번에 새 fixture 생성·읽기/디코딩·파일 접근·실기기 QA 0회**.
4. 계정 서비스의 `VERORY_PRODUCT_MODE` 미설정/legacy live 경로, 고객 권리·소유자·Play checkout 전 계수 gate, project/org API key routing, 180초 ASR 선예약과 `MOCK_ASR_USAGE`의 test-only 경계를 정적 추적한다. 실제 provider key/환경변수 값/운영 DB 열람 금지. 운영 교체 가능성을 `PASS`로 오판하지 않는다.

## B. OpenAI 공식 계약과 지출 차단 증거

1. 신뢰 원문: [gpt-transcribe 모델과 분당 요금](https://developers.openai.com/api/docs/models/gpt-transcribe), [전사 API 응답의 optional usage](https://developers.openai.com/api/reference/resources/audio/subresources/transcriptions/methods/create), [조직/프로젝트 spend hard limits](https://developers.openai.com/api/docs/guides/spend-limits), 필요 시 [조직 전사 사용량 집계](https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/usage/methods/audio_transcriptions). 출처·확인일·모델을 고정하고 최신 개정 재확인. 원시 민감 로그/전사 내용은 증거로 수집하지 않는다.
2. **Spend alert ≠ enforced limit.** 사용자가 알려준 조직 월 $15/80·100% 경고만으로 hard cap 보증 금지. 별도 비운영 시험 프로젝트의 **owner, 최소권한 credential, `Enforce a hard limit` 활성 여부, 현재 소진액/다른 동시 호출 없음, model 제한, 강제 차단 외 독립 호출 수 제어**의 확인 방법과 증거 상태를 PASS/UNKNOWN/BLOCKED로 명시. 접근 권한이 없으면 추측하지 않고 OWNER_INPUT_REQUIRED. 한도 값을 설정·변경하거나 API key를 꺼내는 행위 금지.
3. 실험 후보는 기존 CAP17 제안대로 **비개인 합성/승인 Android M4A 최대2개, `gpt-transcribe` 파일 전사 총2회, 재시도0, 생성/Terra/분석0**. 전송 전후 SHA, 요청 ID의 안전한 참조, HTTP status, usage가 `duration.seconds`/tokens/없음 중 무엇인지, file timeline vs 사용량 vs 집계 청구를 서로 구분할 표를 미리 설계한다. 2회·파일 각각180초 최악 상한과 최신 요금으로 예상액을 계산할 수 있지만, **월별 hard limit은 정확한 단일 시험의 $0.05 절대 차단을 보증하지 않는다**는 한계를 명시한다.
4. 공식 예시의 `usage.seconds`가 오디오 디코딩 sample timeline과 반드시 같거나 소수 정밀도로 온다고 주장하지 않는다. 누락/반올림/통계 지연/요율 변경·불일치 시 실용 비용은 **최대 180초 예약 유지 + 원장 HOLD + 재시도 금지** 제안. 실제 응답 없이 `±N초` 허용 오차를 확정하지 않는다.
5. 실제 owner가 **(i) 비개인 시험 입력 2개 출처·저장/삭제 정책, (ii) 고립된 시험 프로젝트 및 강제 spend cap 상태, (iii) 총2회와 제안한 비용, (iv) 비밀키 접근 경로, (v) 시험 후 비활성/자료 보존**을 승인한 증거가 없으면 **실제 시험을 시작하지 않는다**. 이 TASK의 READY는 preflight만 뜻하며 결코 2회 호출 동의가 아니다.

## C. 산출물 및 정지

- `coordination/reports/RELEASE-004-PUBLIC-CAPACITY-18-RESULT.md` 및 필요 시 VALIDATION: 미확인·기존 자료만으로 증명 가능한 것·실제 승인 필요를 **Android / provider / cost cap / operational legacy** 네 가지 게이트로 분리. 소스 참조/최소 실험 데이터/공식 문서 링크/필요 owner 결정 1~3개·GO/NO-GO 차단 조건. 누락이 남아도 새 mock을 늘리거나 운영 연결을 시도하지 않는다.
- 검증은 문서 링크·source hash/보존 ref·`git diff --check` 및 필요한 안전한 정적 검사만. 실제 OpenAI 계수/ASR·Android 녹음/설치/빌드/AAB·Play/Render/Firebase·운영 DB·키/P12/DPAPI 접근/변경/프로젝트 cap 변경 **0회**. 사용자 데이터 및 모든 기존 캐시·08 후보/앱88/runner/server frozen ref 불변.
- 결과 `PREFLIGHT_READY_FOR_OWNER_AUTHORIZATION` 또는 `OWNER_INPUT_REQUIRED/BLOCKED`로 REVIEW 제출. 승인 전 실 호출이나 증거 없는 PASS 금지. 원격 SHA 대조 후 **다음 TASK 없이 중단**, ChatGPT 판정 전 CAP19·main 병합 금지.
- 기능 OFF. **PRODUCTION_NO_GO / PUBLIC_COST_CLOSURE=false / AAB_READY=false**, signed AAB0/1·release graph0/1 미소진, TASK-026/028·Track B HOLD.
