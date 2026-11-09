# RELEASE-004-PUBLIC-CAPACITY-13 — ChatGPT 검토 / PASS (비운영 비용 후보 한정)

- 검토일: **2026-11-10 KST**
- 대상: `codex/isolated-learning-transfer`; 선행 `1efeba6f278d042923c2ec063d36505270656715` → 구현 `5e7727530bd3e55f5760e5c0b0b3be5548068575` → 최종 보고 `7be72c38e381419c2c41f883f6a088ae06e6e53e`.
- ChatGPT 판정: **PASS / ISOLATED_SYNTHETIC_COST_CANDIDATE_ONLY**. 코드와 보고된 증거가 CAPACITY-13의 **테스트 전용 비용 선예약·HOLD·명시 PUBLIC live 거부** 범위에 부합한다. **운영 비용 보호 검증 PASS·공개 출시 승인·실 API 검증이 아님**.
- 계속 **`PUBLIC_COST_CLOSURE=false`, `PRODUCTION_NO_GO`, `AAB_READY=false`**.
- 자료: [CAPACITY-13 Codex RESULT](RELEASE-004-PUBLIC-CAPACITY-13-RESULT.md), [검증 JSON](RELEASE-004-PUBLIC-CAPACITY-13-VALIDATION.json), [CAPACITY-13 지시서](../tasks/RELEASE-004-PUBLIC-CAPACITY-13.md).

## 근거와 제한

GitHub compare에서 소스·테스트의 실제 변경을 확인했다. `accountCostAuthority.ts`가 test-only SQLite 단일 writer를 구성하고, `BEGIN IMMEDIATE` 내에서 승인된 정책의 일/월·동시성/동일 작업 비용 선예약, 재시작 HOLD·generation fencing, 미정산/실패 보수적 차단, 감사 롤백을 수행한다. `accountAiRoutes.ts`는 **새 provider 호출 이전**에 명시적 합성 계수 → 고객 예약 → 비용 선예약 → 결과 claim → Gateway admission 순으로 연결했다. 기존 보유 결과 조회·paid verify/RTDN·삭제/maintenance 회귀 경로를 보존했다.

| 경계 | 이번 판정 |
| --- | --- |
| 단일 비용 선예약/중복 차단/일·월 예산 | **격리 후보 PASS.** 정책·요율은 합성 정수 fixture. 독립 호스트/운영 단일 writer·실 청구액은 미검증. |
| 오류·unknown·재시작·구 DB snapshot·stale writer | **격리 후보 PASS.** 비용 예약을 임의 반환하지 않고 새 AI를 차단한다. 독립 최신 snapshot 증명·운영자 실 대조/재개는 없음. |
| Admission PENDING·기존 미사용 유료권·ASR 진행 중·완료 결과 | **합성 회귀 PASS.** 네 개 이상의 원장이 하나의 원자 트랜잭션이라는 뜻은 아니다. |
| PUBLIC live 경로 차단 | **명시 `VERORY_PRODUCT_MODE=PUBLIC`에서 PASS.** 구 Gateway·Account runtime·provider adapter의 시작/호출 전 거부 코드 확인. `VERORY_PRODUCT_MODE`가 **없으면 기존 CLOSED_TEST/beta 호환을 위해 live를 절대 거부하지는 않는다**. 실제 배포 모드·SHA·키 연결 확인 전에는 운영에서 fail-closed 입증 불가. |
| 운영 입력 계수 | **NOT_IMPLEMENTED/P0.** `SyntheticMeasurement.evidence='SYNTHETIC_ONLY'`와 fake `measure`만 허용; 실제 FFmpeg 완전 디코딩이나 공식 Responses 입력 토큰 계수/요율 바인딩 없음. |
| AI operation coverage | **PARTIAL/P0.** 새 비용 `quote()`는 `transcription`과 `answer_generation`만 처리하고 `practice_analysis`는 거부한다. 따라서 비용 우회는 없지만 **분석 워크플로의 제품 완결성이 입증된 것은 아니다**. 분석 활성 범위/모델을 현 승인 정책과 대조해야 한다. |
| 실제 가입·구매·앱 UI·운영 권한 | **NOT_TESTED/P0.** 앱 checkout pre-gate, 기존 가입자 이관, 관리자 RBAC/예산 승인 callback, 실 Play 정산/실 DB/키는 미연결. |

Codex가 제출한 JSON은 **14 suites / 최종 253 PASS / 0 FAIL / 0 제외**, `tsc --noEmit`·workspace·diff 검사 exit0을 기록한다. Windows test fixture의 `EBUSY` 1회 실패와 fixture 수정 후 별도 재실행을 보존했다. ChatGPT는 변경 소스·테스트 계약·보고 증거를 GitHub에서 직접 대조했지만 **로컬에서 독립적으로 253개 시험을 재실행하지 않았다**. 해당 SHA에 GitHub combined CI status는 등록되지 않았다.

## 공개 출시를 계속 막는 핵심 이유

1. **실 계수·실 비용 없음**: 매 호출의 ASR 실 오디오 길이, 모델별 전체 prompt/schema 입력 토큰, 보수적 출력 상한, 검증된 공식 요율과 실제 공급자 사용량이 single ledger에 연결되지 않았다. 현재 253개 합성 시험은 이 문제를 해결하지 않는다.
2. **출시 모드/실 provider 권한 불확실**: PUBLIC 플래그 없는 기존 live 경로를 현재 코드가 포괄적으로 막지는 않는다. 배포의 실제 environment, 전용 프로젝트·키, 다른 소비자/worker, Account만 키를 소유하는지 확인되지 않았다.
3. **고객·운영 계약 미결**: 기존 구매권/삭제·환불 증거, admin 승인자, 보존/백업, 비용 미정산 reconciling, 가입자 migration 및 Android 앱 구매 전 gate의 운영 검증이 없다.
4. **공급자 cap과 수익구조 별개**: 조직 enforced `$15/month` 관측만으로 500명 용량 또는 5/15/30회 유료권 공급을 보증할 수 없다. API Admin 실제 GET/WRITE와 실 Play 정산은 여전히 미실행.

## 결정과 다음 작업

- CAPACITY-13을 **PASS / ISOLATED_SYNTHETIC_COST_CANDIDATE_ONLY**로 종료하고 기능 기본 OFF, 실제 공급자/DB/Play/Render/키·서명·AAB/릴리스 graph 변경 금지, TASK-026/028·Track B HOLD를 유지한다.
- 다음 **CAPACITY-14 READY**는 공식 Responses input token-count의 **서버 전용 계수 어댑터·전체 Terra 요청 payload 일치·비용 원장 async 선예약 연계**를 비운영에서 구현한다. 현재 `practice_analysis`의 model/제품 활성 범위를 별도로 확인하고, 지원되지 않은 호출을 조용히 누락하거나 임의 모델로 전환하지 않는다.
- 안전한 FFmpeg 완전 디코딩/실 음성 길이·실 provider 프로젝트/한도·운영 복구 권한 및 앱 checkout 연결은 후속 별도 P0다. CAPACITY-14의 합성 성공으로 이를 완료했다고 선언하지 않는다.
- 08 후보의 과거 월33회 구독 전제는 현재 제품 정책(무료 월3회, 비구독 5/15/30회권)에 우선하지 않는다.

검토 결과는 코드 후보 한정이다. **지금 운영 live에 기능을 켜는 것은 금지**한다.
