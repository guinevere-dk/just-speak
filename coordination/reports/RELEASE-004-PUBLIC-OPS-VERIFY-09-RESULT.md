# RELEASE-004-PUBLIC-OPS-VERIFY-09 — REVIEW

2026-11-08 KST. **PARTIAL / PRODUCTION_NO_GO / AAB_READY=false**.

이번에는 실제 OpenAI 로그인 화면과 Render OAuth/MCP 읽기 전용 조회에 성공했다. 조직 한도 UNKNOWN 일부를 해소했다. **조직 월 $15 강제 한도와80/100% 경고는 존재하지만, just-speak 프로젝트에는 한도가 없다. 운영 서버는07·08 후보를 배포하지 않았다.** 키 사용처/예산 상태 등 미확인 항목을 추정으로 통과시키지 않았다.

## 기준과 수행 범위

- 사용자 직접09 지시. 시작 협업 SHA `820bf4ea164bd59bcb7d6ae3274602cca0f28285`, fetch/local-remote0/0·clean 확인. 별도 원격09 지시서 파일은 발견되지 않아 사용자 지시로 수행했다.
- 기존 후보 `e040fe2240a8167e478e4b2b7ac23bcada154d6b` (`codex/public-cost-minimal-08`) 그대로. 구현 변경 없음, 이번 변경은 보고서·비용 JSON·CURRENT만이다.
- 기존 [08 최소 설계](https://github.com/guinevere-dk/just-speak/blob/e040fe2240a8167e478e4b2b7ac23bcada154d6b/docs/PUBLIC_COST_MINIMUM.md), [08 경로](RELEASE-004-PUBLIC-COST-CLOSURE-08-ROUTES.md), [07 비용](RELEASE-004-PUBLIC-OPS-GATE-07-COSTS.md)을 재사용했다.
- OpenAI Docs, Render Monitor skill 지침 적용. 사용자 승인된 Render 워크스페이스에서 조회. 설정 저장·key 생성/교체·배포·유료 호출0.

## 운영 확인표

VERIFIED는 명시한 관측 사실만 확인했다는 뜻이며 전체 출시 PASS가 아니다. FAILED는 출시 조건 미충족, UNKNOWN은 접근·증거 부족이다.

| 항목 | 상태 | 실제 증거 / 범위 |
|---|---|---|
| 조직 강제 한도 | VERIFIED | Personal 조직 Limits의 **Limit enforced**, **$0.00/$15.00**,22일 후 reset 표시. 다른 프로젝트도 같은 조직 한도 공유 |
| 조직 지출 경고 | VERIFIED |80%($12),100%($15) 경고 행 표시. 수신자·실제 발송/수신은 UNKNOWN |
| 자동 충전 | VERIFIED | 잔액$5일 때$10으로 복원 표시. auto-reload 월 한도는 UNKNOWN; 사용액 cap과 별개 |
| 프로젝트 한도/경고 | FAILED | just-speak Limits의 **No spend limit set**, 한도를 설정해야 지출 알림 활성화 가능하다는 안내. 프로젝트 cap 없음; 조직 cap까지 없다는 뜻은 아님 |
| 프로젝트 구분 | VERIFIED | 활성 프로젝트 just-speak 및 Default project 확인. 운영/개발 전용 프로젝트가 따로 있다는 증거 없음 |
| 대상 프로젝트 키 목록 | VERIFIED | just-speak-2 Active/All/last used10월21일, local test key Revoked/All/last used9월27일. 두 키 모두 just-speak에 속함. 키값·tracking ID·개인 이름 저장 안 함 |
| 운영/개발 키 분리 | UNKNOWN | 폐기된 로컬 키가 동일 프로젝트였던 사실은 확인. 현재 개발 도구가 다른 키를 쓰는지, Render key와 활성 키가 같은지 미확인. 키 이름을 역할 증명으로 사용 안 함 |
| 다른 앱/서버의 소비 | UNKNOWN | Default project에도 다른 활성 키가 있어 조직 예산 공유 가능. just-speak 활성 키의 실제 배포처 목록은 UI에서 입증 못함 |
| 사용량 조회 | VERIFIED | just-speak/All API sources/All API keys/**Week to date Nov02–08**, Total Spend No data·requests0·tokens0. 조직 November spend$0/$15 표시. 청구서/과거 전체 기간/실제 호출 단가 증거는 아님 |
| Render 계정 서비스 | VERIFIED | live **4e1b54c6ebf53bd7ef6f347be3e65441c829563e**, deploy dep-dbfu8uh42hec73d11e2g, 제품 sourceRevision6065f6f70f7ed2fc2fa522e65d90dfdcb5315044 |
| Render Gateway | VERIFIED | live **2c7e5c970cdf95a587178ed988dee1d6b2ada609**, deploy dep-db6bvdajnfac73d753o0 |
| 인스턴스/별도 worker·cron | VERIFIED / UNKNOWN | MCP 전체 서비스 목록은 web2개, 각 instance1, 별도 background worker0/cron0. 프로세스 내부 worker/예약 작업 및 다른 워크스페이스 작업은 UNKNOWN |
| 디스크 | VERIFIED | 각각 /var/data에1GB 영속 disk 연결, autoDeploy off. DB별 실제 존재/사용량/백업 상태는 미조회 |
| account 저장 위치 | VERIFIED / UNKNOWN | 배포된 compiled config는 `/var/data/verory-account-verification` 및 그 아래 `gateway.sqlite`를 필수로 요구. 실제 DB 파일 열지 않음. 새 공통 budget DB가 운영에 있다는 증거 없음 |
| 금액 cap/Gateway 우회 방지 | FAILED | 현재 두 live SHA는 후보보다 이전. Gateway runGateway는live를 허용하는 코드 경로,07/08의LEGACY_PAID_AI_DISABLED가 없다. 실제 live/mock·key 접근/호출 활성 여부는 UNKNOWN |
| 재시작·복원 HOLD | FAILED / UNKNOWN | 현재 live에는 새 공통 예산/모든 기동 HOLD가 통합되지 않음. 실제 재시작·복구 시험0, 보존된DB가 최신 비용인지 UNKNOWN |
| 수동 복구/알림 | UNKNOWN | Render notifyOnFail=default는 배포 실패 설정이며 비용 알림 증거가 아님. 실제 예산 중단 알림 수신·복구 책임자·재개 승인 경로 미입증 |

근거 화면: [OpenAI 조직 Limits](https://platform.openai.com/settings/organization/limits), [Projects](https://platform.openai.com/settings/organization/projects), [키 메타데이터](https://platform.openai.com/settings/organization/api-keys), [Usage](https://platform.openai.com/usage), [Account Render](https://dashboard.render.com/web/srv-db9j7ndg1s2s738ts8mg), [Gateway Render](https://dashboard.render.com/web/srv-dapr62s9v7es739l8ejg). OpenAI가 선택한 just-speak가 Render 운영 키의 실제 project인지는 아직 연결 증거가 없다.

조직/프로젝트 hard limit은 적용 지연 중 초과 가능하며 정확한 초과액 상한 보증은 확인 못했다. 조직 한도는 전 프로젝트, 프로젝트 한도는 해당 프로젝트에 적용한다. [공식 Spend limits](https://developers.openai.com/api/docs/guides/spend-limits).

### UNKNOWN을 끝내기 위한 소유자 확인 항목

1. OpenAI Projects→just-speak→Limits에서 monthly amount/enforcement/alerts를 확인. 조직 Limits와 나란히 범위 구분. 키 원문 대신 프로젝트·service account·권한·사용처 목록만 대조.
2. API Keys의 프로젝트·이름·상태와 배포 비밀 관리 기록의 key 참조 식별자를 대조한다. 서버별 키 원문을 복사하거나 공개 로그에 fingerprint를 올리지 않는다. 개발/benchmark/다른 앱 배포처도 목록으로 확인한다.
3. Usage에서 프로젝트/전체키/Month to date 및 필요한 이전 기간을 선택해 집계·모델별 사용량, 조직 Billing의 확정 invoice를 구분한다. Settings→Limits의 경고 수신자는 별도 확인. 고객 prompt/Logs는 필요 없음.
4. Render 각 서비스 Environment에서 비밀이 아닌 live/mock,authorization,비용 project ID,billing model,기존 quota,root/path·프로필 플래그만 소유자가 확인한다. OPENAI_API_KEY·admin key·Firebase/Publisher secret·key file 내용은 열지 않는다.
5. Disk 탭의 연결 경로와 운영자 보관 목록에서 예산 DB/WAL·백업·복원 순서/책임자를 확인한다. 실제 운영 DB 열기·복구·재시작은 이번에 하지 않는다.

Render Dashboard 로그인은 성공했다. env key **이름** 중 OPENAI_API_KEY/OPENAI_COSTS_ADMIN_KEY/OPENAI_COSTS_PROJECT_ID/BETA_STORE_PATH/BETA_PERSISTENT_ROOT/VERORY_BILLING_MODEL 등이 존재함을 확인했으나 값은 masked다. 비밀 제외 필드용 selector는 no-match였고, 이후 입력 필드 구조 조회는 **비밀값 출력 가능성으로 자동 승인 검토가 거부**했다. 거부된 조회를 우회하지 않고 값은 UNKNOWN으로 남겼다. secret reveal/export/copy·운영 secret file 열기는0이다. 이 보고서 완성에는 비밀 열람 승인이 필요하지 않다.

## 유료 AI 전체 실행 경로

| 진입점 | 유료 호출 | 현재 운영 / 후보 |
|---|---|---|
| Account POST /api/v1/transcribe | OpenAI /v1/audio/transcriptions, gpt-transcribe | 계정·설치·quota 통제. 공통 비용 cap 운영 미배포; 후보는 측정·예산·permit 필요 |
| Account POST /api/v1/generate-answer | /v1/responses, gpt-5.6-terra, output1200 | 같은 계정 실행 경로. 후보에서 전체 입력 계수; 실제 counter 미연결 |
| Account POST /api/v1/analyze-practice | Luna 호출 시도 거부 | 배포된 accountGatewayComposition의 practice_analysis 거부 코드 직접 확인 |
| Gateway POST /api/v1/transcribe | gpt-transcribe | 운영의 별도 설치 토큰/BetaStore 경로. 계정 예산을 공유하지 않음 |
| Gateway POST /api/v1/generate-answer | gpt-5.6-terra | 같은 독립 경로, 운영 설정이live/key/authorization을 갖추면 비용 우회 가능 |
| Gateway POST /api/v1/analyze-practice | gpt-5.6-luna | 독립 분석 경로. 후보 실행기는 Gateway live 자체를 거부하지만 현재 운영에 미적용 |
| GET account operations/status→OpenAiCosts | GET /v1/organization/costs | 추론 아닌 비용 조회, 관리자 키 이름 존재만 확인; 이번 API 호출0 |
| 새 OpenAiInputTokenCounter | POST /v1/responses/input_tokens | 후보 코드만 존재, 기본 runtime 미연결. 무료 계수여도 이번 실제 호출0 |
| 배포 밖 검증/benchmark 도구 | stage1Runner, blindFeedbackComparison08H, verificationGatewayServer 등 | 운영 진입점 밖. 소유자가 같은 키로 실행하면 공급자 한도는 공유해도 서버 예산은 통과 안 함. 도구 실제 실행/키 사용처 UNKNOWN |

이 목록은 두 고정 배포 SHA/기존 경로 감사와 후보 import closure에 근거한다. 환경값·Shell·운영 로그·사용자 DB를 보지 않았으므로 숨은 외부 소비자가 없다고 단정하지 않는다.

## 무료3·유료총33 대조

| 정책 | 코드 증거 | 실제 DB/상품 |
|---|---|---|
| 무료 월3 | allowancePolicy.free=3, UTC 가입기념일 월 경계, 최초3회가 월분 포함 | 운영 프로필별1/3/5/33 등 제한 코드가 따로 존재. 실제 profile/DB 주기 UNKNOWN |
| 유료 총33 | approvedProduct.paidTotal=33, 무료 사용분 포함.3+33 아님 | 운영 billing model/활성 구독/과거 횟수권 잔액 UNKNOWN |
| 월12,900원 | verory_monthly_33/monthly-33/KRW/P1M/12900000000micros | Play 실제 지역 가격·offer·판매 활성 UNKNOWN, 이번 Play 접근/결제0 |
| 중복/실패 | 기존 멱등성·원장·미정산 보존 후보, 실패 예약 비용 반환 안 함 | 네트워크 timeout은 이미 과금됐을 수 있음. 고객 중복 차감 방지와 공급자 비용은 별개; actual 재시도율 UNKNOWN |
| 가입 폭증 | 후보 시간/일 신규 UID 카운터+공통 비용 cap | 운영 연결 미입증; 동일인 식별/추가 개인정보 수집 안 함 |
| 개인정보/기존 구매 | credit-packs.sqlite 존재 시 자동 구독 전환 거부, 원장/기존 권리 보존 | 데이터 삭제·변경·임의 migration0. 실제 잔액/환불 부채 미조회 |

## 비용·예비금 권고

[재현 가능한24행 COSTS JSON](RELEASE-004-PUBLIC-OPS-VERIFY-09-COSTS.json). 기존 계산기를 재사용하고 새 계산기를 만들지 않았다. 실제 호출별 계량·청구서는 없음. UI의 주간0요청으로 호출당0원이나 미래 무료운영을 주장하지 않는다.

공식 단가는 ASR$0.0045/분, Terra input$2/M·output$12/M. cache-write1.25배를 입력 전체에 보수 적용한다. [ASR](https://developers.openai.com/api/docs/models/gpt-transcribe), [Terra](https://developers.openai.com/api/docs/models/gpt-5.6-terra). 음성120초/input2000/output1200 가정에서 코칭$0.0284, 실패/추가시도10%를 계획 충당하면$0.03124. 실제 길이·token p95/p99·실패 mix는 UNKNOWN. 서버 adapter의 자동 retry0도 사람의 새 요청/이미 처리된 timeout 비용을0으로 만들지 않는다.

FX1400원/$·VAT10%·Play15%·환불2%는07과 같은 가정. 두0.5CPU/512MB 서버와2GB disk의 공개 목록가는 기본$14.5/월, 백업/관제 계획$5를 더해$19.5를 기존 표에 사용. workspace plan/세금/청구·DB 성장/외부백업 실비는 UNKNOWN이다. [Render 가격](https://render.com/pricing), [영속 디스크](https://render.com/docs/disks). disk가 연결됐다는 사실은 SQLite 백업의 일관성 증명이 아니다.

| 초기 코호트1000 / 전환 | 요청 스트레스 | 월AI 추정USD | 월전체 추정KRW | 순매출 차감 월손익KRW |
|---|---:|---:|---:|---:|
|0%|1x|93.72|158,508|-158,508|
|0%|2x|187.44|290,119|-290,119|
|1%|2x|206.18|316,506|-218,818|
|3%|2x|243.67|369,280|-76,216|
|5%|2x|281.16|422,054|66,387|

1万/5万 코호트도JSON에 포함. 권리 전량 소진의2x는 같은 매출에서 실패/남용/중복 provider 호출이2배인 손실 시험 가정이며 권리를2배 지급한다는 정책이 아니다. 신규 가입만 늘고 전환0이면 무료 이용 비용이 선형 증가한다. 같은 가정에서1만/5만·0%·2x의 AI만$1,874.4/$9,372로 초기 예산을 초과하므로 자동 확장/한도 인상 금지다.

**초기1000코호트 계획 권고: 서버 일$20·월$300, 전용 프로젝트 enforced 월$330, 동시 paid dispatch1, retry0.** 일 cap이면 월 cap을 넘길 수 있다는 오해 없이 둘 모두 강제한다. 프로젝트 경고50/80/100%, 서버 예산80%·HOLD 즉시 운영자 알림 권고. 모든 새 UID도 같은 예산에 포함. 단가·상한은 실제 측정 후 만료일과 함께 승인해야 하며 이는 현재 설정값이 아니다.

**현재 조직$15는 그대로 유지했다.** 제안한 프로젝트$330를 실제 제공하려면 조직의 앱 배분도 최소$330 이상 필요하다. 앱 몫 계획은$350로 두되 조직 전체 한도는 `$350 + 다른 프로젝트의 별도 승인 배분액`을 소유자가 확정해야 한다. Default project의 사용자를 확인하지 않고 공유 조직 한도를 임의로 올리거나 내리지 않는다. 현재15는 표준 계획 코칭 약480회분에 불과하고 다른 소비가 있으면 더 적다.

**8개월 예비금600만 원 권고:** `(프로젝트 계획330 + 서버/DB/백업/관제 충당30)USD × 스트레스FX1600 ×8개월 ×1.25 = 5,760,000원`, 반올림600만. 매출0으로 적립하며 세금/지연초과/실측 인프라 차이를25% 충당에 포함하는 계획이다. 미공개 provider 초과액의 절대 보증이나 무제한50K 서비스 비용은 아니다. 기존 고객 환불/미사용권 부채·인건비/법률/마케팅 자금은 별도 추가한다. 비용cap 도달로 유료33 제공이 중단될 위험도 있으므로 유료 판매 전 용량/환불·안내 정책 확인이 필요하다.

## 통합 상태·P0와 후속 한 건

| 항목 | 현재 단계 | 최소 변경 |
|---|---|---|
| M4A FFmpeg | 미구현 | 신뢰된 배포본 고정·hash, 비권한/비밀없는 worker, EOF PCM 길이·출력/time/자손 cap. 기존 WAV 측정 재사용, 직접 decoder 개발0 |
| 공식 token counter | 구현·운영 연결 필요 | OpenAiInputTokenCounter18합성시험 보존. Terra/schema 계약과 server key scope 확인 후 meter에 주입, count실패→생성0 |
| 영속 예산 | 구현·운영 연결 필요 | SqlitePublicAiGate/SqliteAccountAiBudget 기존 schema·선예약·중복/실패 처리 재사용. 고정 root/public-ai-gate.sqlite와 ai-budget.sqlite를 실제 disk에 연결·일관 백업 검증 |
| 모든 시작 HOLD | 미구현 | 현재 DB initial_hold와 기존 pause만으로 부족. 매 프로세스 기동 admission CLOSED, DB running으로 자동 재개 금지 |
| 수동 재개 | 부분 구현 | gate.resume revision/approval 검증 재사용. 현재 기동nonce·operator권한·미정산/공급자 대조에 연결, restore시HOLD 유지 |
| 알림/모바일 관제 | 부분 구현·실운영 검증 필요 | gate snapshot.delivery=not_sent, 기존 operations/status·Costs adapter 재사용. 한 수신 채널에80%/HOLD 보내고 실제 수신 확인. 배포 알림과 구분 |
| Gateway 차단 | 후보 구현·운영 검증 필요 | LEGACY_PAID_AI_DISABLED 보존, 이후 별도 운영 승인에서 Gateway key 접근 제거·유료 route 차단 확인 |

P0: (1) 프로젝트 cap 없음·공유 조직$15와 계획 불일치, 키 소비처 미입증 (2) 실제 Gateway 독립 paid 경로와 운영 공통cap 부재 (3) FFmpeg/count/기동HOLD·복구/알림 미통합 (4) 실제 billing profile/상품·기존 구매권/환불·보존 전환 검증 부족. **기존 guard/witness를 대체 증거 없이 제거하지 않는다.**

**최소 후속 작업 한 건: ‘08 후보의 단일 서버 비용 권한 통합 및 비운영 인수 검증’.** 같은후보에서 위6구성요소만 연결하고 새 DB/정상M4A/위조길이/계수실패/unknown과금/월경계/중복/old snapshot/재시작/수동재개/알림수신을 합성·격리 환경에서 묶어 확인한다. 기존301회귀·서버packaging 재사용, 새 witness서비스·토크나이저·decoder·CI·앱빌드 개발 없음. 운영자에게는 비밀제외 환경/키사용처/비용배분 증거만 요구한다. 실제 OpenAI 계수·FFmpeg 취득/실행·알림 전송이 필요하면 명령·입력·목적지 범위를 먼저 확정한다. 운영 배포/한도변경/유료호출/실거래는 별도 승인, 이번에 후속 자동 시작하지 않음.

## 검증·보존·종료

이번 문서 작업은 기존 비용계산기의 구독24행·단위$0.0284·예비금5,760,000원 산술 assertion, 두 배포 SHA public compiled source, workspace:check1.1.9/88·v82ancestor, JSON/diff/민감정보 검사를 수행했다. 기존301시험은08에서 수행된 결과로만 인용하며 이번에 재실행하지 않았다. 실제 OpenAI/OpenAI Costs API·운영 DB·AI·결제·빌드·서명·Play·배포·재시작·복원·삭제0. 실제 조회는 운영 메타데이터/비밀 제외 UI와 한 시간CPU·memory집계다. 계정 서비스61점 중 peak CPU0.00087093335core, memory96,825,340bytes(2026-11-08 10:00–11:00UTC); 무부하 관측으로 출시 용량 보증 불가.

저장공간은 이번 보고서/비용JSON·CURRENT 변경 영역만 metadata 측정했다(종료 문구 추가 전 스냅샷: 새 보고서2개33,697bytes, CURRENT24,725bytes). baseline없어 증감 비교 불가. 원시OAuth URL·로그인식별자·key·고객본문·DB복사본을 저장하지 않는다. 소스/공식 보고서·기존 QA APK·키·실패 증거 C등급 보존, 기존 자료 삭제0.

signed AAB0/1·별도 graph0/1 미소진, TASK-026/028·Track B HOLD. REVIEW 일반push/원격SHA 대조 뒤 중단. 다음 TASK 자동 발행/시작 없음.
