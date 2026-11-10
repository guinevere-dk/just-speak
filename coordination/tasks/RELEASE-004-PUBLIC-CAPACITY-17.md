# RELEASE-004-PUBLIC-CAPACITY-17 — 녹음 타이머/컨테이너 시간 권위 분리 및 실제 입력 호환 관문

- **상태: READY / 단일 다음 TASK.**
- **권장 모델: GPT-6.1 Sol / High.** 범위는 모바일·서버 시간 계약과 테스트 전용 최소 회귀다. 신규 코덱/운영 보안 아키텍처 구현으로 확대하지 않는다. 실제 사용 모델·추론 강도는 보고서에 분리 기록한다.
- 브랜치 `codex/isolated-learning-transfer`, CAP16 제출 `2886972c345a0384daaa8db029e80416cb6401a0`와 최신 원격 SHA 검문. 시작 전 clean/ff-only, 다른 협업 변경·08 보존 후보 및 `main` 병합 금지.
- 선행: [CURRENT](../CURRENT.md), [CAP16 ChatGPT REVIEW](../reports/RELEASE-004-PUBLIC-CAPACITY-16-CHATGPT-REVIEW.md), [CAP16 RESULT](../reports/RELEASE-004-PUBLIC-CAPACITY-16-RESULT.md), [VALIDATION](../reports/RELEASE-004-PUBLIC-CAPACITY-16-VALIDATION.json), `src/server/accounts/m4aContainer.ts`, `accountAsrEvidence.ts`, `accountCostAuthority.ts`, `accountAiRoutes.ts`, 모바일 녹음 타이머와 업로드 payload 작성 코드, CAP12~16 보존 테스트.
- 목표: **녹음 중 흘러가는 UI 초수는 표시용 관측값**이고 비용·ASR 허용 길이는 **서버가 수신한 동일 음성 바이트의 검증된 길이**라는 계약을 명확히 한다. 정상 M4A 인코더 priming/프레임 패딩 때문에 250ms 대 271.333ms가 되는 오거부를 해결하되 비용 상한/권리·SHA 검문을 완화하지 않는다.

## 선행 조사와 중단 관문

1. 실제 앱 UI 녹음 타이머, 녹음 중단/파일 flush, `duration_ms` 추출 및 서버 요청 필드의 출처를 **read-only**로 추적한다. wall-clock/UI timer/녹음기 metadata/파일 `stts`/AAC decoded PCM을 구별한 데이터 흐름을 작은 표로 보고한다. 기존 앱88 코드는 수정하지 않는다.
2. CAP16 실제 합성 M4A 1개의 source 250ms, stts 271.333ms, FFmpeg decoded PCM 277.333ms와 현행 strict timer 거부를 재현한다. 동일 배포본 검증과 실 Android 녹음/실 provider 미검증을 분리 표기한다.
3. `duration_ms`가 비용 계산·180초 한도·기타 권리/품질/모바일 UX 판단의 **숨은 유일 권위**인지 조사한다. 파일 검증이 아닌 클라이언트 시간을 신뢰해야만 안전 계약이 성립하는 경로가 발견되면 임의 완화하지 말고 **BLOCKED**와 정확한 소비자를 보고한다.

## 허용 구현 (서버 테스트 후보만)

1. **서버 검증된 컨테이너 sample timeline 및 완전 AAC-LC frame bound**로 180초 상한을 판정한다. `duration_ms`는 신뢰하지 않는 UI telemetry/hint이며, 그 값이 `stts`보다 작다는 이유만으로 정상 fixture를 자동 거부하지 않는 분리 계약을 만든다. 단, 이상값을 처리하는 정책은 명시하고 유효 범위/형식 기본 검문, 계정·요청 제한, SHA 바인딩을 보존한다. 근거 없는 `±N ms`를 실제 공급자 허용 오차로 발명하지 않는다.
2. **항상 ASR 최대 180초 비용을 선예약**하고 동일 수신 바이트 SHA-256 및 원본/파서 복사본 동일성, 권리 예약→비용 예약→claim→fake upstream 순서를 보존한다. 클라이언트가 1ms라고 주장하거나 임의 값을 넣어도 예약액·file cap·credit admission이 줄어들어선 안 된다.
3. 변경은 `NODE_ENV=test` 전용 경계의 작은 코드/테스트로 제한. 실제 요청에 test-only evidence 주입, 운영 parser 전환, 서비스 flag ON, 공개 live/OpenAI 사용으로 진입할 수 없게 한다. `MOCK_ASR_USAGE`와 실제 공급자 usage 혼합 및 임의 오차 승인 금지. 실제 실 provider usage/rounding가 없으면 HOLD.
4. 표본 테이블은 AAC payload 유효성 증명이 아니다. 이를 mask하는 자동 fallback/codec dummy 처리 금지. 미지원 edit list, 조작 sample/chunk, 상한 초과, 암호화/외부 track, 취소/권리변경은 기존처럼 fail-closed. 새 파서 기능 증식은 하지 않는다.

## 필수 시험/증거

- CAP16 실 M4A: UI 250ms hint와 271.333ms container를 구분해 정상 시나리오를 검증하고 `reportedMs < measuredMs`인 모든 케이스를 무제한 통과시키는 우회가 아닌지 증명. 값 미존재/음수/0/극단/비정상 타입, 정상보다 큰 hint, 파일 180초 경계, 오디오 sample 수/offset 불일치, truncate, 바이트 치환·SHA 불일치에 대한 예측가능한 PASS/FAIL 표.
- 특히 **클라이언트 1ms + 검증된 거의 180초 파일**, **클라이언트 정상 250ms + 271ms 파일**, **가짜 1ms + 실제 180초 초과 파일**, **악성 AAC payload + 정상 컨테이너**의 보장 범위를 분리. 최초 둘의 비용은 같은 180초 예약이어야 하고, 셋째는 upstream 이전 거부. 넷째는 codec payload 검증 미완료/운영 금지로 정직하게 표기.
- 모의 HTTP+임시 SQLite에서 소유자·무료 월3/비구독 5·15·30회권/monthly-33 INACTIVE, 동일 SHA/다중 요청/일·월 cap, retained replay/PENDING, 탈퇴·동의·환불/RTDN·maintenance·취소·timeout, `practice_analysis` 503 및 PUBLIC live 우회 거부 회귀를 유지한다. 실패 시 비용 원장 HOLD/180초 예약을 깨지 않는다.
- 가능한 기존 합성 fixture만 사용. 새로운 도구 설치·다운로드·임의 exe 실행·자산 삭제 금지. 실제 안드로이드 인코더/공급자 검증을 했다고 주장하지 않는다. 기기 호환성을 입증하려면 별도의 **검증된 비개인 녹음 fixture/일회용 격리 QA** 조건과 필요한 승인, 해시, 최소 호출량을 **실행 전 계획**으로 보고한다.
- 최종 **서로 겹치지 않는** suite PASS/FAIL/제외 수, TS/workspace/diff 결과, 초회 실패 및 수정 기록, changed files, 보존 SHA, 제출 원격 SHA를 보고한다. 독립 CI 실행이 없다면 있다고 쓰지 않는다.

## 배포 이전 실제 증거 관문 (조사만, 실행 금지)

- 다음 단계에서 필요한 실 Android 녹음기 컨테이너 variant(priming/edit list/metadata 포함) 및 실제 OpenAI `gpt-transcribe`의 사용량 필드·반올림·요율을 구체적으로 확인할 수 있는 **최소 한정 시험 제안**을 작성한다. 실제 사용자 음성·개인 파일은 시험 입력으로 사용하지 않는다. API 키/비밀값 또는 운영 자원을 얻기 위해 승인 절차를 우회하지 않는다.
- 실제 provider 호출·사용량/결제, Android 빌드·설치/기기 접근, Play/Render/Firebase/운영 DB·서명/P12/DPAPI/키 접근은 이번에 **0회**. 승인된 이전 AAB/그래프 기회도 소진하지 않는다.

## 보존/종료

- 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 기존 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf`, 08 후보/기존 사용자 자료·caches 모두 불변. 이번 신규 test-only 후보만 작업 브랜치에 제출. 기존 Git 사용자 변경은 건드리지 않는다.
- `coordination/reports/RELEASE-004-PUBLIC-CAPACITY-17-RESULT.md`, 필요 시 `...-VALIDATION.json`, `coordination/CURRENT.md`로 REVIEW 제출; 원격 SHA 대조 후 **다음 TASK 없이 중단**. ChatGPT 단독 다음 판정 전 CAP18 금지. `main` 병합 금지.
- 기능 기본 OFF, **PRODUCTION_NO_GO / PUBLIC_COST_CLOSURE=false / AAB_READY=false**, signed AAB 0/1·release graph 0/1 미소진, TASK-026/028·Track B HOLD.
