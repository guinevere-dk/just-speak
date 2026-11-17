# 자동 예산 설정 결정 체크리스트 — 2026-11-17 초안

배포 승인은 이미 있다. 아래는 source `6c3a100f5460327df8eea21f5003dc516e63fe90` / artifact `e070fde59ba363937a70cf569260d6bdb8c0f016`의 **미완료 설정·검증 목록**이며 실행용 환경변수 파일이 아니다. 이 문서 작업에서 OWNER 매핑, 정책·요금 JSON 저장, 운영 설정 변경은 하지 않았다. 실제 UID·identity hash·토큰·키 값은 담지 않는다.

## 확인한 것과 아직 필요한 것

| 항목 | 현재 근거 / 남은 확인 |
|---|---|
| Render 조회 키 | 사용자 **Save only** 완료. 새 runtime 반영·키 범위·대상 GET 성공은 아직 별도 확인 |
| Gmail | API 활성화 완료, 전용 OAuth client 준비 중. 발신자 동의·refresh token·실제 알림 수신은 별도 |
| Render 서비스 | 이번 부모 작업자의 새 `get_service` 조회: Account/Gateway 모두 `serviceDetails.plan=0.5c-512mb`, 각 1 instance, 1GB `/var/data` 디스크. `buildPlan=starter`는 다른 항목이며 서비스 요금표 키로 사용하지 않음 |
| 비용 한도 | 기존 조직 **USD 15**, 프로젝트 **USD 20**을 올리지 않음. 현재 월 누적액·남은 여력·최신 cap/alert 상태는 재대사 필요 |
| 미확정 | 실제 owner 계정 결속, 월 AI 총상한과 무료/시험 배정, 여유율·일 한도, 현재 공식 모델 단가·환율·유효기간, 인프라 추정 범위 |

## 소유자에게 필요한 금액 결정 — 한 질문

> **기존 조직 한도 USD 15를 유지하면서, 월 AI 총상한을 그 이하 얼마로 두고 그 안에서 가입 무료 이용과 소유자 테스트 구매에 각각 얼마를 배정할까요?** 세 금액은 USD 또는 KRW로 정하고, 확정 환율로 설정 정수에 변환합니다.

`totalMonthlyBudgetKrw`는 무료·실구매·시험을 합친 **월 AI 상한**이다. Render 비용을 포함하거나 자동 차감하는 총운영비 상한이 아니다. 기존 **월 200,000원·여유율 25%는 미승인 제안**이며 기본값처럼 넣지 않는다. `trialMonthlyBudgetKrw=0`은 시험 AI를 비활성화하므로 실제 테스트 구매의 한도 연동을 시험하려면 전체 상한 안의 별도 배정이 필요하다. 가입·구매가 늘어도 전체 상한을 넘어 자동 증액하지 않는다. [계산·시험 계약](AI_BUDGET_OPERATIONS.md)

## 정확한 설정 형식

모든 금액·시각·횟수는 JSON 숫자 정수다. 아래 필드 목록은 값이 채워진 배포 설정이 아니다. [공통 parser](../src/server/accounts/accountVerificationPreparation.ts), [예산 writer](../src/server/accounts/managedAiBudget.ts)

| 설정 / 객체 | 허용 필드와 검사 |
|---|---|
| OWNER | `VERORY_OPERATIONS_OWNER_IDENTITY_SHA256`: 소문자 SHA-256. `VERORY_OPERATIONS_ADMIN_IDENTITIES_SHA256_JSON`은 **동일 hash 하나만** 포함 |
| `VERORY_MANAGED_AI_BUDGET_JSON` 최상위 | `policy`, `tariff`, `cutoverAtMs`, `trialMonthlyBudgetKrw`, `ffmpeg`; 선택 `capLinkedAlertId`. 최대 8,192자 |
| `policy` | `totalMonthlyBudgetKrw` 1~1,000,000,000; `freeMonthlyBudgetKrw` 0~전체; `safetyBufferBps` 0~10,000; `dailyLimitMicros` ≥1; `maxConcurrent` 1~16. 정확히 이 5필드 |
| AI `tariff` | `validFromMs`, `validUntilMs`, `fxKrwPerUsdMicros`, `inputMicrosPerMillion`, `outputMicrosPerMillion`, `asrMicrosPerMinute`. 모두 양의 정수, 종료>시작, 실행 시 현재 유효기간 안 |
| `trialMonthlyBudgetKrw` | 0~전체 상한. 세션은 별도 owner 인증으로 1~60분/세션 금액을 설정하며 월 시험 누적액을 초기화하지 않음 |
| `ffmpeg` | 정확히 `executablePath`, `executableSha256`. 후보 값은 `/usr/bin/ffmpeg`와 `0dafc1360bb07743f76abeb1e4ae16b0aaa1331e9041a0e8d6a8524111dc0cbb`; 실제 검증 영수증과 대조 |
| `cutoverAtMs` | 첫 이행은 다음 KST 월초. 2026-11 중 첫 전환이면 **2026-12-01 00:00 KST = 1796050800000**. 이미 이행된 DB는 저장된 값을 유지 |
| `capLinkedAlertId` | 필요한 경우 기존 full-cap alert **한 개의 정확한 ID**만 결속. 임의 생성·수신자 변경·여러 alert 추정 금지 |

OWNER hash는 이메일 문자열이나 UID 단독 hash가 아니다. [서버의 `adminIdentityHash`](../src/server/admin/adminMonitor.ts)가 검증된 Firebase principal의 issuer/subject를 JSON 배열로 묶어 SHA-256한다. 기존 admin 한 명이 실제 지원 계정이라는 근거를 확인한 뒤 같은 값을 OWNER에 연결한다. 목록에 값이 존재한다는 사실만으로 계정 매핑 완료라고 하지 않는다.

USD 1 = 1,000,000 micros. 환율 필드는 **KRW/USD ×1,000,000**, 모델 입력·출력 단가는 **USD/1M tokens ×1,000,000**, ASR은 **USD/minute ×1,000,000**이다. 현재 [고정 모델](../src/config/aiModels.ts)의 공식 단가·환율 출처와 확인 시각을 기록하고 유효기간을 둔다. 이 초안은 단가·환율 숫자를 확정하지 않는다. [공식 API 요금표](https://developers.openai.com/api/docs/pricing)

변환 후 `floor(floor(totalMonthlyBudgetKrw × 10^12 / fxKrwPerUsdMicros) / 10000) × 10000`이 **10,000~15,000,000 USD micros**인지 검사한다. 이는 센트 단위 월 상한이며 남은 잔액이 아니다. 이미 발생한 비용·이월 미정산을 빼거나 초기화하지 않는다. 초기 `maxConcurrent=1`은 보수적인 운영 제안이며 아직 적용하지 않았다. 일 한도는 최대 작업비용뿐 아니라 **기준선 대사의 당일 비용 가산**도 고려한다.

## Render 인프라 JSON과 기본 추정

`VERORY_MANAGED_INFRASTRUCTURE_JSON`은 최대 16,384자이며 최상위 필드는 정확히 **`serviceIds`, `postgresIds`, `disks`, `tariff`**다. `disks` 원소는 `{id, serviceId}`로 실제 연결 디스크를 고정한다. 전체 ID는 중복 없이 1~8개, 서비스별 디스크는 최대 한 개다. Postgres가 없음을 확인한 경우에만 `postgresIds: []`로 둔다. SQLite를 별도 Postgres 비용으로 다시 더하지 않는다. [runtime 연결](../src/server/accounts/accountVerificationRuntime.ts), [인프라 수집기](../src/server/admin/infrastructureMonitor.ts)

인프라 `tariff` 필드는 `observedAtMs`, `expiresAtMs`, `servicePlans`, `postgresPlans`, `diskMicrosPerGbMonth`, `postgresDiskMicrosPerGbMonth`, `additionalMonthlyMicros`다. 요금은 모두 **USD micros/월** 또는 **USD micros/GB/월**의 0 이상 정수다. 요금표 종료는 확인 시각보다 뒤이고 간격은 최대31일이다. 실제 API의 서비스 plan 이름을 `servicePlans` 키로 사용한다.

현재 [공식 Render 요금표](https://render.com/pricing)의 0.5CPU/512MB는 USD 7/월, 디스크는 USD 0.25/GB/월이다. 관측한 구성이 유지될 때 `servicePlans["0.5c-512mb"]=7000000`, `diskMicrosPerGbMonth=250000`에 따른 **두 인스턴스+2GB의 월환산 기본 추정은 USD 14.50**이다. 실제 청구액, 트래픽·빌드·workspace 요금, 세금, Firebase/기타 자원 비용을 포함한 총액으로 표시하지 않는다. 추가 추정 범위와 제외 항목을 명시하고, 모르는 비용을 확인된 0으로 채우지 않는다. 서비스 plan/인스턴스/디스크 ID·용량은 적용 직전 다시 대조한다.

## 적용 전 확인 순서

1. OWNER 계정 결속과 위 금액 결정을 확정하고 공식 단가·환율·인프라 요금표를 채운다. [자격증명 인계](MANAGED_BUDGET_CREDENTIAL_HANDOFF.md)의 Gmail/Render 범위 검증도 완료한다.
2. 실제 값을 노출하지 않는 순수 parser로 설정을 검사한다. parser 합격은 API 권한·DB 이행·decoder·메일 수신 성공을 뜻하지 않는다. 기존 `ai-approved`, `credit-packs`, operations 및 공급자 프로젝트/키 귀속도 유지한다.
3. 조직 USD 15/프로젝트 USD 20을 올리지 않는 계획을 재확인한다. 정확한 기존 full-cap alert 결속이 필요하면 하향 시 alert→cap 순서를 따른다. 공급자 `inactive`는 설정 부재가 아니라 현재 차단 상태의 구분이다. [공급자 동기화 코드](../src/server/admin/budgetConnections.ts)
4. 검증된 후보를 HOLD로 시작하고 같은 runtime의 공식 비용 준비 영수증을 검토해 정확한 금액·digest로 대사한다. 한도보다 기존 비용이 크면 HOLD를 유지한다. 이후 신선한 비용·인프라·적용 한도 영수증과 미정산 상태를 확인한 뒤 기존 owner 인증 재개 경로를 사용한다. [기준선 전용 운영 경로](AI_BUDGET_DEPLOYMENT_CONTROL.md)

이 체크리스트 작성은 OWNER 설정 저장, 정책 승인, 운영 배포 또는 자동 증감 가동 완료를 의미하지 않는다.
