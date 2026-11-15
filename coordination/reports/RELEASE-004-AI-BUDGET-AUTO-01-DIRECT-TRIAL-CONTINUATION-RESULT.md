# AI-BUDGET-AUTO-01 — 직접 시험 후속 REVIEW

2026-11-15 KST. **PARTIAL / REVIEW / PUBLIC_COST_CLOSURE=false / PRODUCTION_NO_GO**. 사용자 “남은 순서 진행해”에 따라 감액 오류 계측과 기존 v88 오류·이용권 복구 후보를 보완했다. 실제 공급자 차단은 아직 입증하지 못했다. [이전 시험](RELEASE-004-AI-BUDGET-AUTO-01-DIRECT-TRIAL-RESULT.md)은 그대로 보존한다.

## 결론과 실제 실행

이번 감액 POST의 응답은 **HTTP400, invalid_request_error, param=threshold_amount**였다. 거부된 필드는 확정했지만 정확한 금액 제약·최소값·거부 이유는 UNKNOWN이다. 최소 $1/$5 또는 현재 사용액 때문이라고 추정하지 않는다. HTTP200 한도 조회와 대시보드는 최종 $20을 확인했다. 신규 모델 호출은 **0회**다.

| 단계 | 실제 관측 |
|---|---|
| 실행 대상 | 기존 승인된 Render Gateway `srv-dapr62s9v7es739l8ejg`, Node v24.21.0. 동일 운영 프로젝트·기존 환경 키 사용. 키 원문 출력/파일화 없음 |
| 사전 확인 | 06:41:22 UTC, 이전 증거 5파일 SHA 일치. GET200, 2,000c, enforcement=inactive |
| 감액 전 집계 | 대상 Limits 화면 $0.02/$20, Limit enforced. 반올림 표시를 정확한 청구액으로 사용하지 않고 1센트 이상 확인에만 사용 |
| 진단 모듈 | `trial-resume-01.cjs`, 14,077bytes, SHA256 `dda86a1fc68b8e45165f3fbbeca4883cd78db8348abd08375e9ec574b96dbc87`. 이 중간본으로 실행했으며 최종 후보와 구분 |
| 감액 실행 | 06:47:54 UTC, 1,647ms. $0.01 POST **1회**, HTTP400 `invalid_request_error / threshold_amount`; request ID `8ea141f5-6cbd-4fb8-81bb-abcea83d5a3a` |
| 원래 결과 유지 | BLOCKED / LOWER_WRITE_UNCERTAIN / primaryReason=CAP_INVALID. 감액 확인 실패로 차단 모델 요청0. 후속 GET 두 번 모두 $20/inactive, 복원 POST0. 원래 restorationVerified=false를 성공으로 고치지 않음 |
| 추가 진단 준비 | 제한된 오류 문구 비식별화 함수를 작성·검증하고 원격 별도 파일 준비. 추가 감액 명령은 **자동 승인 검토가 실행 전에 거절**하여 전송되지 않음 |
| 최종 독립 조회 | **07:02:20 UTC GET200, 2,000c, inactive**, request ID `558527b9-8029-462a-b842-350ee1378ac1`. 추가 시도 claim/result 모두 없음 |

대시보드의 unsaved $0.01 입력에서 브라우저 자체 min/max/step 제약이나 오류는 없었다. **Cancel로 닫았고 저장0**이다. 이 UI 관측은 서버가 $0.01을 수용한다는 증거가 아니다. API `inactive`와 UI `Limit enforced`를 모두 기록하며 문자열 하나로 강제 차단 여부를 판정하지 않는다.

**이번 실제 호출:** cap GET5, 감액 POST시도1(400), 복원 POST0, 모델0, Costs GET0. **시험 누적:** 정상 모델1, 차단 모델0, 감액 POST시도2, 복원 POST0. 이전 정상 요청을 반복하지 않았다. 누적 보수적 claim 예약 $0.250368은 실제 청구가 아니다. 이전 정상 요청 추정 $0.012136~$0.015155, 화면 월 누적 $0.02, 정확한 청구액 UNKNOWN. 총 $1 시험 예산 유지. [상세 증거](RELEASE-004-AI-BUDGET-AUTO-01-DIRECT-TRIAL-CONTINUATION-EVIDENCE.json).

## 구현 후보

브랜치 `codex/ai-budget-auto-01`, **`9e1102e725f5d319ab5656c625bd904f72272585`**, 일반 push 및 원격 일치 확인. 기존 `dd91f8c` 위의 13파일 최소 수정이며 운영 배포하지 않았다.

- 직접 시험기는 실패 응답의 type/param/허용 목록 message class와 성공 응답 스키마를 보존한다. 추가된 문구 비식별화는 정확한 cap URL·HTTP400·invalid_request_error·threshold_amount에서만 작동하며 320자 ASCII 상한, 키·식별자 제거, URL/경로/이메일/의심 토큰 거부를 적용한다. 최종 비식별화 기능으로 실제 감액 POST를 실행하지 않았다.
- 서버 어댑터는 완결된 JSON HTTP429의 정확한 `project_spend_limit_exceeded`·`organization_spend_limit_exceeded`만 구별한다. 오류 본문 8KiB/250ms 상한을 적용하고 임의 문구를 노출하지 않는다. 불명확한 오류는 기존 보수적 경로로 유지한다.
- **기존 v88 호환성 결함을 재현·수정했다.** 새 오류 코드를 그대로 보내면 동결 v88은 CONNECTION_ERROR로 처리해 자동 재시도한다. 두 정확한 내부 오류만 기존 wire 코드 `SERVICE_NOT_READY / retryable:false`로 변환하여 v88에서도 요청1회 후 중단한다. 서버 내부 정확한 원인과 gw request ID는 보존한다. 기존 v88 UI는 기존 준비 중 안내를 표시하며 상세 한도 문구가 새로 생긴 것은 아니다.
- 확정된 공급자 거부는 사용하지 않은 고객 이용권 예약을 한 번만 해제한다. 먼저 성공한 ASR 비용은 유지한다. 불확실한 현재 호출 비용은 unknown 정산·보수적 예약·전역 HOLD를 유지한다. 같은 job의 중복·재시작은 재호출/이중 반환을 하지 않는다.

**운영 한계:** 공급자 한도를 올리거나 resume만 누른다고 unknown 원장이 해제되지 않는다. 비용 대사와 수동 HOLD 복구 절차가 필요하다. 선택적 evaluation/captureRaw 경로까지 새 분류가 연결됐다고 주장하지 않는다. 기존 운영 서버·앱에서 실제 이용권 복구가 된 것은 아니며 후보 합성 검증이다.

변경 파일: `scripts/providerCapDirectTrial.cjs`; `src/ai/contracts/gatewayError.ts`; `src/server/openAiSpendLimitError.ts`; `src/server/serverOpenAiAdapters.ts`; `src/server/betaUpstreamTelemetry.ts`; `src/server/accounts/accountAiRoutes.ts`; 관련 시험 7파일(아래 명령의 대상).

## 검증 및 패키지

최종 **7 suites / 137 tests PASS / 0 FAIL**, 21.125초. 아래 시험은 로컬 loopback mock만 사용하며 실제 AI 호출을 포함하지 않는다. 중간 52/78/59개 결과와 중복 합산하지 않는다.

```text
node node_modules/jest/bin/jest.js --runInBand --no-cache --testMatch '**/tests/server/providerCapDirectTrial.test.ts' '**/tests/server/openAiSpendLimitError.test.ts' '**/tests/security/frozenV88SpendLimitCompatibility.test.ts' '**/tests/security/betaClient.test.ts' '**/tests/server/betaUpstreamTelemetry.test.ts' '**/tests/accounts/accountAiSettlementGateway.test.ts' '**/tests/accounts/managedCreditPackGateway.test.ts' --json --outputFile artifacts/ai-budget-direct-resume-20261115/final-jest-loopback.json
node node_modules/typescript/bin/tsc --noEmit
node --check scripts/providerCapDirectTrial.cjs
git diff --check
npm run workspace:check
node scripts/buildBetaGateway.cjs
node scripts/buildBetaGateway.cjs --profile account-verification
```

TypeScript·구문·diff PASS. canonical workspace 검사 PASS(1.1.9(88), 기존 계보). 동결 앱 SHA `0e632c59d775e072936044d5dce247ae74fb8cc2`의 실제 transport/error/retry 소스를 읽어 VM에서 합성 실행했으며 원본 수정0. HTTP429의 잘못된 코드·부분 응답·출력/시간 초과·취소, 비밀 출력 경계, 재시작/중복 이용권, 선행 ASR 비용 보존을 검증했다.

첫 통합 시험은 sandbox의 localhost 권한 EACCES로 102통과/35실패였다. 원본 JSON을 보존하고 loopback 사용 권한을 부여한 동일 명령으로 137개 통과했다. 테스트 선택기 `--runTestsByPath`가 0건을 선택한 선행 오류도 있었고, 실제 저장소에 맞는 명시적 testMatch를 사용했다. 실패를 숨기거나 보호를 완화하지 않았다. JSON은 로컬 절대경로를 포함하므로 원본은 로컬에 보존하고 집계·SHA만 공개한다.

| 오프라인 서버 후보 | 파일 수 | bytes | artifact.json SHA256 |
|---|---:|---:|---|
| Gateway | 176 | 1,668,112 | `6437a7004a3f6f495df8ac856d3503975ab34d470b358392eaa92e553a0c645b` |
| Account verification | 177 | 1,680,850 | `592a61b0e200bc0e19ee533f70a58bf53f982282952dedee9fc1182ac2ea24a1` |

각 `dist/<profile>/<artifactId>`에 별도 생성했다. manifest의 sourceRevision은 구현 SHA와 일치하고 모든 파일 해시를 재대조했다. 패키지 생성은 실제 운영 환경/DB 호환 시험이나 배포 승인이 아니다. 기존 패키지 삭제·덮어쓰기0.

## 보존과 남은 순서

이전 Render journal5개 및 이번 새 파일4개를 보존했다. `/tmp`는 인스턴스 교체 시 영속 보장되지 않으므로 소실 시 새 claim으로 횟수를 초기화하지 않는다. canonical의 기존 미추적 초안3개·첨부자료·원본 AAB·키·DB·녹음·기존 캐시를 보존했다. 신규 정상/차단 AI0, 실결제0, 앱/기기 요청0, 실제 DB 변경0, Render 배포0, Android 빌드0, Play0, 삭제0. TASK026/028·Track B HOLD.

**최우선 차단 하나:** 공급자가 $0.01 감액을 거부한 정확한 제약을 확인하지 못해 실제 지출 한도 429 시험을 진행할 수 없다.

다음 최소 승인 요청은 같은 프로젝트·키에서 **감액 POST 최대1회**를 추가해 검증된 비식별화로 거부 문구만 수집하는 것이다. 받아들여지면 기존 집계·적용 조건을 재확인하고 **남은 차단 모델 요청 최대1회**, 전체10분 안에 $20 원복/독립 확인. 신규 정상 호출0, 총$1 예산, 타 조직/서버 배포/앱/DB 변경 금지를 유지한다. 거부·불확실 시 새 금액을 임의 적용하거나 반복하지 않는다.

**자동 승인 검토가 위 추가 운영 cap POST와 조건부 모델 요청을 거절했다.** 명시적인 추가 재시도 승인이 없고 읽기 전용 진단이 더 안전하다는 이유다. 해당 명령은 실행 전 거절되어 새 claim/결과/추가 요청이 없다. 우회하지 않고 현재 한도 확인, 후보 구현·패키징·REVIEW 제출을 완료했다.

공급자 실제 차단 입증 후에는 후보 운영 연결의 단일 writer/영속 예산/키 역할/전체 원장 복구/HOLD 대사를 검토한 다음 배포와 앱 이용권 E2E 범위를 확정해야 한다. 이 단계들을 이번 합성 PASS로 대체하지 않는다. 다음 TASK는 발행하지 않는다.
