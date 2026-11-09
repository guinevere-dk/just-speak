# RELEASE-004-PUBLIC-CAPACITY-14 — ChatGPT 검토 (2026-11-10 KST)

- **판정: PASS / ISOLATED_MOCK_INPUT_TOKEN_CANDIDATE_ONLY.** 운영 사용 가능 판정 아님.
- Codex 구현 `55c4ac4a33baf474d74c429277bffad00d75aa84`; 원격 REVIEW 제출 `518bdd645c22c8c8eac42ae30a745c8222a3a09e`.
- 근거: [RESULT](RELEASE-004-PUBLIC-CAPACITY-14-RESULT.md) · [VALIDATION](RELEASE-004-PUBLIC-CAPACITY-14-VALIDATION.json) · 해당 커밋의 소스/시험. ChatGPT는 GitHub 소스·diff·보고서 정합성을 검토했으나 독립적인 실행/CI 승인 증거는 없다.

## 범위 내 수용 근거

1. `serverOpenAiAdapters.ts`의 단일 `buildAnswerGenerationPayload`가 기존 Terra 생성 fetch 및 Luna 호환 경로에 사용된다. model/system/user/개인화 텍스트/strict JSON schema/reasoning을 반영한 **그 본문**에서 계수 요청을 만든다. `store`·`max_output_tokens`만 계수 API 본문에서 제외하며 출력 한도 1200은 비용 예약에 유지한다.
2. `accountInputTokenCounter.ts`는 모델·prompt revision·실제 생성 본문 SHA-256 binding을 이용한다. mock 계수 → 고객 권리 선예약 → 비용 상한 선예약 → fake upstream dispatch를 통과하기 전에 binding/인증/동의/입장/maintenance를 재검증한다.
3. 카운터는 테스트 모드 및 주입 mock 전용이다. 고정 URL, no redirect/retry, 짧은 timeout·크기/동시성 상한, 응답 스키마 엄격 검증, abort/늦은 응답 차단에 대한 실패 경로가 있다. 이는 **운영 네트워크 취소 또는 공급자 청구 없음**을 증명하는 것은 아니다.
4. Codex 최종 검증 보고는 15 suites / **318 PASS, 0 FAIL/제외**, TypeScript·workspace·diff 검사 exit 0이다. 초기 집중 시험 85건을 318건에 중복 합산하지 않았다.
5. Retained 결과 우선 복구, 동일 writer in-flight fence, 계수 대기 중 revoke/logout/expiry/maintenance·환불 차단, `practice_analysis` 명시적 비지원(503), 월 무료3회+비구독 5/15/30회권 보존이 소스·시험·보고서에 일치한다.

## 이 판정이 증명하지 않는 사항 — P0 HOLD

- `gpt-5.6-terra`와 현재 JSON schema가 실제 `/v1/responses/input_tokens`에서 호환되는지, 실제 input token 수/요율/상한, API key와 프로젝트 단위 공급이 충분한지 **NOT_TESTED**. mock 결과를 실 계수라고 부르지 않는다.
- `gpt-transcribe`용 ASR 오디오 길이는 여전히 **합성 측정**이다. 신뢰 실행파일/OS 격리에서 M4A 전체 stream을 디코딩하고 **실제 provider에 보낼 동일 canonical audio**를 검증하는 작업이 없다.
- 계수 중 비용/고객 원장의 분리 트랜잭션, 다중 호스트 분산 lease·owner/recovery, 운영 RBAC/승인자·legacy 이관·Play checkout 전 gate·기본 product mode 미설정의 legacy live 위험이 미해결이다.
- `practice_analysis`의 현재 Account workflow 비용 지원 부재를 503으로 차단한 것은 fail-closed이지만, 그 기능을 출시할 수 있다는 뜻은 아니다.
- Account 원장 행5, Firebase MAU6, 5회권 구매/grant1, 미사용 유료5는 서로 다른 지표이다. 실제 가입 승인자·Play 정산/실매출과 500명 API 비용 공급능력은 확인되지 않았다. 조직 월 $15 관측을 사업비용 보증으로 쓰지 않는다.

## 다음 결정

- **RELEASE-004-PUBLIC-CAPACITY-15 / READY**: 비운영 ASR 오디오 길이·canonical 본문 안전성 검증. **GPT-6 Astra / High** 권장. 검증된 격리/신뢰 FFmpeg가 없으면 실제 자식 프로세스 실행 전에 중단하고 합성 의존성 주입 후보만 제출한다.
- 앱88 원본, runner, 키/P12/DPAPI, Firebase/운영 DB, 기존 캐시/사용자 녹음·Play/Render를 변경하지 않는다. 실제 OpenAI 생성/계수/전사·결제·업로드·Android 빌드/서명/배포는 승인되지 않았다.
- **AAB_READY=false / PUBLIC_COST_CLOSURE=false / PRODUCTION_NO_GO**, signed AAB 0/1·release graph 0/1 미소진; TASK-026/028·Track B HOLD. 다음 출시 관문을 풀지 않는다.
