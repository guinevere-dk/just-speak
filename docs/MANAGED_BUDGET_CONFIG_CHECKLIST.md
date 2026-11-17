# 자동 예산 설정 체크리스트 — 2026-11-17 금액 승인

배포 승인은 이미 있다. 아래는 source `6c3a100f5460327df8eea21f5003dc516e63fe90` / artifact `e070fde59ba363937a70cf569260d6bdb8c0f016`의 **현재 관측과 남은 검증 목록**이며 실행용 환경변수 파일이 아니다. 후보e070은 실제 LIVE이고 readiness HTTP 200을 확인했다. 같은 runtime의 비용 기준선 대사는 **HOLD**로 완료했으며 owner 재개·자동 예산 활성화는 아직 수행하지 않았다. 실제 UID·identity hash·토큰·키 값은 담지 않는다.

## 확인한 것과 아직 필요한 것

| 항목 | 현재 근거 / 남은 확인 |
|---|---|
| OWNER 계정 결속 | **2026-11-17 05:01:41 UTC**, 실제 Firebase 읽기 조회 1회로 지원 계정과 기존 단일 admin의 issuer/subject hash 일치를 검증. 결과 boolean만 확인했으며 UID·identity hash를 출력하지 않음. 같은 단일 admin 값을 OWNER로 파생하는 시작 명령을 저장했고 이후 후보가 LIVE. 기존 owner 인증 재개는 아직 수행하지 않음 |
| Render 조회 키 | Dashboard에서 오타 `RENDER_READONLY__API_TOKEN`을 `RENDER_READONLY_API_TOKEN`으로 이름만 수정·저장한 뒤, **05:45:16.761 UTC 실제 credential probe PASS**. 선택한 Account/Gateway 서비스2개·디스크2개의 GET과 구성 일치를 확인. 전체 권한을 조사한 것은 아니며 metrics는 미검증. [공개 probe 결과](../artifacts/managed-budget-policy-draft-20261117/actual-credential-probe-result.json) |
| Gmail | 실제 credential probe에서 OAuth refresh 성공·정확한 `gmail.send` scope·client audience 일치 확인. 이 probe의 외부 요청은 **Google POST2 + Render GET4**, 메일 발송0. API send 접근·발신자 주소·메일 도달은 미검증, OAuth 게시 상태는 **UNKNOWN**. 앞선 stdin 시도는 결과 미수신이므로 실제 요청·성공 횟수에 더하지 않음 |
| Render 서비스 | 이번 부모 작업자의 새 `get_service` 조회: Account/Gateway 모두 `serviceDetails.plan=0.5c-512mb`, 각 1 instance, 1GB `/var/data` 디스크. `buildPlan=starter`는 다른 항목이며 서비스 요금표 키로 사용하지 않음 |
| 비용 한도·연결 경고 | **05:00:14.242 UTC** 읽기 조회 4건·쓰기0 당시 조직 **USD 15**, 프로젝트 **USD 20**, 양쪽 `inactive`; 프로젝트 한도와 같은 USD 20의 email alert 정확히1개, 명시 수신자0개. 승인 금액·alert 결속은 변경 없음. 기준선 대사는 아래 별도 완료했으며 cap 쓰기0·메일 도달 미검증 |
| 승인된 초기 금액·설정 저장 | 사용자가 **“권장 초기값으로 진행”** 응답. 전체 월 USD 14.99, 무료 약 USD 10, **신규** 시험 약 USD 0.50, 일 USD 3, 여유 25%, 동시 1은 변경 없음. 승인한 비밀 아닌 환경변수 **4개 저장·적용 완료**, 이후 후보 runtime 시작. owner 재개·자동 예산 활성화와는 구분 |
| 저장된 배포 설정 | Dashboard의 branch `release/account-managed-budget-20261117`, e070 고정 build 명령, 단일 admin에서 OWNER를 파생하는 새 start 명령 저장 완료. **auto-deploy OFF** 유지, 이후 명시적으로 후보e070 실제 배포 **1회** |
| 직전 기존 소스 재배포 | MCP `update_environment_variables(replace=false)`가 예상 밖 기존 source4e 재배포 `dep-dbtu9b3l550s739cjuf0` 1회를 유발: **05:22:52 UTC 생성 → 05:23:42 UTC live**. 당시에는 같은 이전 소스·스키마였으며 후보 배포0. 이 과거 실행을 이후 후보 배포와 구분 |
| 현재 LIVE | 후보e070 배포 `dep-dbtukvpsrm7s73e3frrg`: **05:48:28.173246 UTC LIVE**, **05:49:16 UTC readiness HTTP 200**. 저장만 된 상태가 아니라 실제 후보 실행을 확인했으나 자동 예산 활성화 완료는 아님 |
| 같은 runtime 비용 대사 | **05:52:23.959 UTC**, prepare1·reconcile1 성공. 기존 공식 비용 **15,154 USD micros = USD 0.015154**를 기준선에 가산하고 `BASELINE_RECONCILED` / **HOLD** 확인. 별도 status1 + workflow status2. Costs 외부 HTTP 요청의 정확한 횟수는 미집계. owner resume0·cap 쓰기0·AI 호출0. [공개 대사 결과](../artifacts/managed-budget-baseline-operator-20261117-43635591/actual-baseline-result.json) |
| 남은 확인 | 사용자의 앱 재시작·기존 owner 인증 재개, 그 경로의 신선한 비용/인프라·적용 한도 영수증과 미정산 검증, 자동 예산 활성화 및 알림 수신. Gmail 게시 상태·발신자/전달·metrics는 현재 미검증 |

## 승인된 초기 금액

사용자가 앞선 금액 질문에 **“권장 초기값으로 진행”**이라고 응답했다. 승인 범위는 전체 월 상한 **USD 14.99(20,023원)**, 그 안의 무료 배정 **USD 9.999447(13,348원)**·신규 시험 배정 **USD 0.499672(667원)**, **일 USD 3·여유 25%·동시 1**이다. [별도 승인 기록](../artifacts/managed-budget-policy-draft-20261117/policy-approval-20261117.json)을 추가했으며 과거 초안·검사 영수증의 당시 미승인 상태는 수정하지 않았다.

이후 실제 읽기 조회로 확인한 단일 full-cap alert ID만 v2에 추가한 [승인 설정](../artifacts/managed-budget-policy-draft-20261117/approved-config.json)을 별도 생성했고 승인 설정 4개를 실제 저장했다. [순수 parser 결과](../artifacts/managed-budget-policy-draft-20261117/approved-config-parser-result.json)는 그 필드 외 수치가 보존됐음을 확인한다. OWNER 결속은 위 별도 Firebase 조회로 검증했으며, parser와 설정 저장만으로 후보 예산 runtime 가동·경보 도달이 증명되지는 않는다.

`totalMonthlyBudgetKrw`는 무료·실구매·시험을 합친 **월 AI 상한**이다. Render 비용을 포함하거나 자동 차감하는 총운영비 상한이 아니다. 과거 **월 200,000원 제안은 계속 미승인**이며 기본값처럼 넣지 않는다. 여유율 25%는 이번 위 소액 초기 정책의 일부로 승인됐다. `trialMonthlyBudgetKrw=0`은 시험 AI를 비활성화하므로 실제 테스트 구매의 한도 연동을 시험하려면 전체 상한 안의 별도 배정이 필요하다. 가입·구매가 늘어도 전체 상한을 넘어 자동 증액하지 않는다. [계산·시험 계약](AI_BUDGET_OPERATIONS.md)

로컬 [AI v2 초안](../artifacts/managed-budget-policy-draft-20261117/managed-ai-budget.proposed-v2.json)과 [인프라 초안](../artifacts/managed-budget-policy-draft-20261117/managed-infrastructure.proposed.json)의 공통 만료는 **2026-12-17 00:00 UTC = 09:00 KST**다. AI 유효기간은 30일, 인프라는 30일 미만으로 최대31일 조건을 만족하며 12월 1일 무료 정책 전환보다 뒤다. 만료 후 자동 연장하지 않고 readiness/HOLD 관문에서 차단하므로 수동 요율 재검토가 필요하다. 이전 초안은 보존했다.

[순수 parser·모의 검증 결과](../artifacts/managed-budget-policy-draft-20261117/pure-parser-result-v2.json)는 AI JSON 검사, 두 서비스·2GB의 인프라 계산, 만료 시 전송 전 거부와 31일 초과 요율 거부를 확인했다. **모의 응답 6개, 외부 API 호출 0**이며 실제 설정·권한 검증 결과가 아니다. [추정 범위와 제한](../artifacts/managed-budget-policy-draft-20261117/DRAFT-SCOPE.md)에 따라 무료·시험 배정에는 25% 여유가 포함된다. 기존 USD 1 시험 예약 USD 0.333824와 신규 시험 배정 USD 0.499672의 합은 USD 0.833496이다. 과거 예약이 새 원장으로 자동 이관되는 것은 아니므로 실제 검증은 모든 funding의 신규 비용을 별도로 누적하고 기존 예산을 초기화하지 않는다.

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

OWNER hash는 이메일 문자열이나 UID 단독 hash가 아니다. [서버의 `adminIdentityHash`](../src/server/admin/adminMonitor.ts)가 검증된 Firebase principal의 issuer/subject를 JSON 배열로 묶어 SHA-256한다. 이번 실제 Firebase 조회로 기존 단일 admin과 지원 계정의 일치를 확인했고, 같은 값을 OWNER로 파생하는 시작 명령을 저장했다. 목록 존재나 시작 명령의 형식 검사만으로 계정 매핑을 대신한 것이 아니다.

USD 1 = 1,000,000 micros. 환율 필드는 **KRW/USD ×1,000,000**, 모델 입력·출력 단가는 **USD/1M tokens ×1,000,000**, ASR은 **USD/minute ×1,000,000**이다. 현재 [고정 모델](../src/config/aiModels.ts)의 공식 단가와 최근 공식 교차환율을 v2 초안에 반영했고 출처·확인일·유효기간을 남겼다. 위 정책 금액과 실제 저장된 설정은 유지하며 후보 runtime의 HOLD 시작·비용 대사와 자동 예산 활성화를 구분한다. [공식 API 요금표](https://developers.openai.com/api/docs/pricing)

변환 후 `floor(floor(totalMonthlyBudgetKrw × 10^12 / fxKrwPerUsdMicros) / 10000) × 10000`이 **10,000~15,000,000 USD micros**인지 검사한다. 이는 센트 단위 월 상한이며 남은 잔액이 아니다. 이미 발생한 비용·이월 미정산을 빼거나 초기화하지 않는다. 초기 `maxConcurrent=1`은 승인·저장됐고 후보는 HOLD로 시작했으며 owner 재개·자동 승인은 대기 중이다. 일 한도는 최대 작업비용뿐 아니라 **기준선 대사의 당일 비용 가산**도 고려한다.

## Render 인프라 JSON과 기본 추정

`VERORY_MANAGED_INFRASTRUCTURE_JSON`은 최대 16,384자이며 최상위 필드는 정확히 **`serviceIds`, `postgresIds`, `disks`, `tariff`**다. `disks` 원소는 `{id, serviceId}`로 실제 연결 디스크를 고정한다. 전체 ID는 중복 없이 1~8개, 서비스별 디스크는 최대 한 개다. 이번 `postgresIds: []`는 선택한 두 SQLite 서비스의 애플리케이션 구성 범위이며 Render 계정 전체의 Postgres 부재를 조사한 결과가 아니다. SQLite를 별도 Postgres 비용으로 다시 더하지 않는다. [runtime 연결](../src/server/accounts/accountVerificationRuntime.ts), [인프라 수집기](../src/server/admin/infrastructureMonitor.ts)

인프라 `tariff` 필드는 `observedAtMs`, `expiresAtMs`, `servicePlans`, `postgresPlans`, `diskMicrosPerGbMonth`, `postgresDiskMicrosPerGbMonth`, `additionalMonthlyMicros`다. 요금은 모두 **USD micros/월** 또는 **USD micros/GB/월**의 0 이상 정수다. 요금표 종료는 확인 시각보다 뒤이고 간격은 최대31일이다. 실제 API의 서비스 plan 이름을 `servicePlans` 키로 사용한다.

현재 [공식 Render 요금표](https://render.com/pricing)의 0.5CPU/512MB는 USD 7/월, 디스크는 USD 0.25/GB/월이다. 관측한 구성이 유지될 때 `servicePlans["0.5c-512mb"]=7000000`, `diskMicrosPerGbMonth=250000`에 따른 **두 인스턴스+2GB의 월환산 기본 추정은 USD 14.50**이다. 실제 청구액, 트래픽·빌드·workspace 요금, 세금, Firebase/기타 자원 비용을 포함한 총액으로 표시하지 않는다. 추가 추정 범위와 제외 항목을 명시하고, 모르는 비용을 확인된 0으로 채우지 않는다. 서비스 plan/인스턴스/디스크 ID·용량은 적용 직전 다시 대조한다.

초안의 `additionalMonthlyMicros=0`은 추가 비용을 모델에 넣지 않았다는 뜻이며 추가 비용이 실제 0임을 확인한 값이 아니다. Postgres 가격표와 디스크 단가도 현재 빈 Postgres 목록에서는 사용하지 않으며 향후 Postgres 구성에 재사용하지 않는다.

## 재개 전 남은 확인

1. 검증된 OWNER 계정 결속과 승인·저장된 금액을 유지한다. 확보한 실제 credential probe PASS는 한정된 OAuth2요청·Render4조회 증거이며 [자격증명 인계](MANAGED_BUDGET_CREDENTIAL_HANDOFF.md)의 발신자·메일 도달 검증을 대신하지 않는다. 공식 단가·환율·인프라 요금표의 유효기간을 유지한다.
2. 기존 순수 parser·새 백업/복원·사본 이행·decoder 증거를 참조한다. readiness HTTP 200만으로 자동 예산 활성화·메일 수신 완료를 주장하지 않는다. 기존 `ai-approved`, `credit-packs`, operations 및 공급자 프로젝트/키 귀속도 유지한다.
3. 조직 USD 15/프로젝트 USD 20을 올리지 않는 계획을 재확인한다. 정확한 기존 full-cap alert 결속이 필요하면 하향 시 alert→cap 순서를 따른다. 공급자 `inactive`는 설정 부재가 아니라 현재 차단 상태의 구분이다. [공급자 동기화 코드](../src/server/admin/budgetConnections.ts)
4. 후보의 HOLD 시작과 같은 runtime의 공식 비용 **15,154 micros** 대사는 완료했다. 사용자의 앱 재시작 후 기존 owner 인증 재개 경로에서 신선한 비용·인프라·적용 한도 영수증과 미정산 상태를 검증한다. 한도보다 기존 비용이 크거나 검증이 부족하면 HOLD를 유지한다. [기준선 전용 운영 경로](AI_BUDGET_DEPLOYMENT_CONTROL.md)

현재는 OWNER 결속·credential probe PASS·기존 source4e 재배포1회·후보e070 배포1회·readiness200·같은 runtime의 기준선 대사 HOLD까지 실제 관측했다. 자동 배포는 꺼져 있으며 **owner 재개 및 자동 예산 활성화는 아직 0회**다. Gmail 게시 상태·발신자·전달 및 metrics 확인을 완료로 표시하지 않는다.
