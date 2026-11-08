# RELEASE-004-PUBLIC-CAPACITY-10 — 초기 승인 500명 용량·투자금·대기열·증설 API 조사

- 작업 ID: **RELEASE-004-PUBLIC-CAPACITY-10**
- 작성자: ChatGPT
- 상태: **READY** (조사·설계 한정)
- 권장 모델: **GPT-6.1 Sol / High** (권장, 모델 미지원 시 실제 사용 모델 보고)
- 대상 브랜치: `codex/isolated-learning-transfer`
- 기준 원격 SHA: `7ebd789be6f57b39229faf68d3f7707e8c0d7cb1` (09 REVIEW)
- 현재 공개 출시: **PRODUCTION_NO_GO / AAB_READY=false**. 기존 승인·HOLD·유료0·보존 조건 유지.

## 목적 및 우선순위

유료 서비스의 공개 준비를 앱 빌드나 반복 실기기 QA보다 **가입 승인 정원 500명의 경제성, 저장공간, 동시 처리, 비용 통제, 사용자에게 비공개인 대기열** 중심으로 검증한다. 월 운영 투입 가능액은 기존 사용자 제안 **16만 원**이지만, 충분하다고 전제하지 말고 계산 결과에 따라 재권고한다. 지출 상한과 사용자권리를 동시에 지킬 수 없다면 분명히 NO_GO로 보고한다.

이번 TASK는 소스·공식 요금표·운영의 **비밀 제외 집계 메타데이터**에 근거한 조사 및 설계다. 운영 설정이나 DB를 수정하지 않는다. 결과를 REVIEW에 제출한 후 중단한다.

## 불변 사업 정책

1. 초기 **서비스 이용 승인 인원 500명**. Firebase Auth UID의 단순 생성 수와 구별한다. 기존 승인자와 유료 이용자 권리 보존.
2. 승인자 무료 지급은 **월 3회**. 무료 갱신일, 완료 차감, 실패·재시도 시 계수 정책을 실제 경로로 확인.
3. 활성 횟수권만 사용: `verory_coaching_5` 2,900원, `verory_coaching_15` 6,900원, `verory_coaching_30` 11,900원. **유효기간 없음**. `monthly-33`/월 33회 구독은 INACTIVE, 신규 판매·전환 가정에 넣지 않는다.
4. 승인 인원 도달 시 신규 신청은 **가입 대기**. 사용자에게 **500명이라는 내부 정원, 현재 가입자 수, 가입 순번, 대기 순번, 남은 자리, 증원 수량**을 UI·공개 API·응답·알림·앱 구성값 어디에서도 공개하지 않는다.
5. 사용자-facing 문구는 일반적인 “현재 신규 이용 등록을 순차적으로 진행하고 있습니다.”를 기준으로 한다. 실제 알림 경로가 구현되기 전에는 이메일 안내를 보장한다고 쓰지 않는다.
6. 운영자의 **별도 수동 승인** 후에만 가입 정원·AI/서버 예산·유료 공급 능력을 함께 조정한다. 구매금액 발생만으로 정원이나 공급자 cap을 자동 상향하지 않는다.

## 1. 기준 교정과 현재 상태 감사

먼저 `AGENTS.md`, `coordination/PROTOCOL.md`, `coordination/CURRENT.md`, `docs/CREDIT_PACK_SALES_ROLLOUT_2026-10-25.md`, 그리고 07·08·09 결과보고서를 읽는다. 소스·원격 HEAD·브랜치·미커밋 상태를 확인하고 충돌 시 기존 변경을 보존하여 BLOCKED 보고한다.

**09 보고서의 1000명/월 33회 구독 기반 매출표는 현재 판매 정책과 불일치한다.** 같은 원가 계산기 재사용은 허용하나 활성 횟수권·월 무료 3회를 기준으로 새로 계산하라. 기존 09 비용 숫자를 그대로 500명에 비례 축소해 확정값이라고 주장하지 말 것.

운영 account 서버의 SQLite 원장 및 Gateway 분리 구조, Firebase ID-token/UID, Play 구매·RTDN, 승인/무료 지급·유료 지급·차감·복원 경로, AI 유료 엔드포인트(중복 경로 포함)를 코드와 비밀 제외 증거로 감사한다. 운영의 실제 설정·유료 사용량·프로젝트 키 연결 관계를 확인할 권한이 없으면 UNKNOWN.

## 2. 500명/대기열의 서버 설계 검증

`Firebase 로그인 완료`와 `서비스 이용 승인`을 분리한다. 승인 정원은 클라이언트가 아닌 서버 트랜잭션으로 보장하는 방향을 조사한다.

합성 테스트 또는 논리 검증으로 다음 경계를 점검한다.

- 승인 499명에서 동시 가입이 2~100건 발생해도 승인된 수가 500을 넘지 않는 원자성.
- 같은 UID 재신청, 재로그인, 요청 재시도, 두 서버 중복 라우팅, 서버 재시작·복원, 장애 후 재실행의 멱등성.
- 기존 가입자, 유료 횟수권 보유자, 과거 이전 계정의 권리 및 재진입 유지.
- 대기 이용자가 AI 무료 지급을 소비하거나 결제창까지 먼저 들어가지 않도록 하는 진입 순서.
- 유료 결제 후 승인 거절·복구 불가 상태가 발생하지 않도록 하는 계약.
- 대기 신청의 실제 통지 수단, 이메일 보관 목적·기간·삭제, 대기자 중복 및 비정상 신청 억제.
- 운영자용 전체 현황과 사용자에게 보여지는 데이터 분리. 클라이언트 번들, HTTP response body/headers/status, 공개 status·에러 메시지, 웹·앱 카피에 정원/순번 누출이 없어야 함.
- 정원 증설 시 대기 신청 승인의 순서와 공정성, 허위 알림 및 중복 발송 차단.

기존 500명 이상이 이미 승인되어 있다면 임의 삭제·강제퇴출 없이 현황과 재개 조건만 보고한다. 운영 DB에서 실제 인원 조회가 별도 권한을 필요로 하면 조회하지 말고 UNKNOWN.

## 3. Render 실측 용량·부하와 저장공간

사용자가 승인한 워크스페이스: **`귀니비어's workspace`**.

기존 확인 상태(재검증할 대상):

| 서비스 | ID | 현재 컴퓨트 | 영속 디스크 |
| --- | --- | --- | --- |
| `just-speak-account-verification` | `srv-db9j7ndg1s2s738ts8mg` | 0.5 CPU / 512MB ×1 | 1GB /var/data |
| `just-speak-beta-gateway` | `srv-dapr62s9v7es739l8ejg` | 0.5 CPU / 512MB ×1 | 1GB /var/data |

승인된 read-only Render OAuth/MCP 또는 공식 API로만 확인한다. **Render GET 메트릭과 공개 요금표는 조사 가능하지만 운영 환경변수 원문·비밀 필드·DB 파일·사용자 행은 조회하지 않는다.** 이전 거부된 필드 구조·비밀값 조회를 우회하지 않는다.

공식 API 확인:
- `GET /v1/metrics/disk-usage` — 실제 디스크 점유량
- `GET /v1/metrics/disk-capacity` — 할당 저장량
- 서비스 CPU·RAM·요청량·지연시간·아웃바운드 트래픽의 read-only 집계
- UI의 Disk Usage 및 현재 플랜·청구서 집계(권한 허용 시)

실제 사용량과 유휴 시간대 관측을 구분하라. 낮은 현재 CPU/RAM 수치만으로 500명 동시 접속 가능하다고 판정하지 말 것.

저장량 모델에는 다음을 포함한다.
- 현재 계정/Gateway 디스크 실점유와 SQLite DB 전체 구조
- 승인 사용자 500명의 메타데이터·무료 회차·유료 횟수권 원장
- 월 무료 1500회와 추가 구매권 사용 이력: 1개월·8개월·12개월 성장
- 대기자 500/2000/10000명, 중복 신청 억제 메타데이터
- DB 인덱스·WAL 최대 증가·임시 디코딩 파일·보관기간·백업/복구 여유
- 원시 음성/AI 요청 본문이 실제 서버에 영구 저장되는지 여부(소스 근거, 추정 금지)
- 합성 row 크기, 안전 점유율(예: 70% 기준 가정), Render 디스크 최소 정수 GB와 증설 비용

**계정 서버 및 Gateway 각각** 현재 1GB 유지 가능 여부와 최소 권장 GB를 계산한다. 운영 DB를 읽거나 추출하지 않고 파일 구조는 소스·합성 샘플을 이용한다. 데이터 백업은 실제 운영 파일을 이동하거나 새로 생성하지 않고 기존 메타데이터와 공식 보관 정책으로 판단한다.

평균 1500회/월은 동시부하의 증거가 아니다. 합성 API/모의 OpenAI와 임시 DB에서 1·5·10·30 동시 요청, p95 응답·메모리·SQLite busy/lock/WAL를 조사한다. 운영 트래픽 발생·실제 유료 API 실행은 0회.

## 4. 500명 재무 모델과 초기 투자금

기본 무료 의무량: **500명×3회=월 1500회**. 09의 가정 한 회 $0.0284, 실패/추가 호출 10% 포함 $0.03124는 **검증 전 임시 수치**로만 사용한다. 공식 최신 ASR·GEN 단가와 실제 평균/상위 p95 음성 길이·입출력 토큰·모델 경로를 대조한다.

최소 계산 행:
- 무료 100% 이용×정상/2배/3배 공급자 과금
- 구매 전환율 0/1/3/5/10% 및 **5·15·30회 상품별** 판매 믹스
- 구매 즉시 사용/6개월 후 사용/미사용 잔액의 미래 제공 의무
- OpenAI ASR/GEN 구분, Render 기본료/상향 요금, 저장·백업·전송, Firebase/Auth·RTDN·Cloud 서비스, 관제·경보
- 한국 VAT·Play 실제 수수료(15% 자격 인정 여부 확인), 환불·부정거래 충당, 환율 1400/1600원 시나리오
- 취득 불가한 실제 청구서·서비스 사용량은 UNKNOWN, 공식 목록가는 ESTIMATED

**매출 총액은 증원 재원이 아님.** 정산된 순유입액에서 플랫폼 수수료·세금·환불 충당금·미사용 횟수권 제공에 필요한 미래 AI 비용을 따로 적립한 잔액만 증원 재원으로 모델링한다. 무료 3회가 매월 갱신되는 지속비용임을 반영한다.

결과 표에는 아래를 반드시 넣는다:
1. 500명 정상 운영 월 지출 / 2배·3배 스트레스 지출.
2. **월 160,000원으로 실제 운영 가능한지**와 위험 조건.
3. 권장 서버 일·월 상한, OpenAI 프로젝트/조직 cap. 현재 **조직 enforced $15**, just-speak **project cap 없음**을 실상태로 보존.
4. 매출 0원/낙관적 매출 구분한 **8개월 예비금**, 안전여유 25% 이상을 적용한 비교.
5. 추가 승인 100명당 **매월 반복 무료 비용**과 필요 예비금.
6. 사용자에게 무료·유료 서비스를 제공할 능력을 지키면서 비용이 상한에 접근할 때 운영자에게 통지·가입 대기·AI 중단하는 순서와 유료 이용권 장애·환불 대응.

기존 1000명 600만원 계획이나 500명 218만원 추정은 산술 참조치일 뿐 확정 결론이 아님을 명시한다.

## 5. 용량·예산을 API로 변경할 수 있는지

공식 2026년 현재 API 문서를 근거로 **조회 가능 / 변경 API 존재 / 현재 권한 확인 / 변경 후 배포 필요 / 다운타임 / 비용 / 구현 필요**를 구별한 표를 작성한다.

- Render 디스크: `PATCH /v1/disks/{diskId}` `sizeGB` 증설 가능, **축소 불가**. 실변경 금지.
- Render CPU·RAM: `PATCH /v1/services/{serviceId}`의 `serviceDetails.plan` 및 **별도 deploy 필요**. 디스크 연결 시 컴퓨트 변경 중 서비스 중단 가능.
- Render 인스턴스: 디스크 연결 서비스는 2대 이상 수평 증설/자동 스케일 불가. 무단 디스크 분리·DB 교체를 해법으로 실시하지 않음.
- Render 요금제/디스크 사용률/청구서/워크스페이스 Hobby·Pro 적용 범위와 정확한 차액.
- Firebase Auth/Google Cloud API quotas: 사용한 실제 서비스와 지원되는 Cloud Quotas API를 항목별 판정. 허용량 증가와 청구 상한 변경은 다름.
- Google Cloud: alerts-only budget은 실제 지출 차단이 아님. 적격 서비스에서만 제공되는 spend-cap budget API의 범위·권한·적용 지연 여부 구분.
- OpenAI: org/project monthly spend limit의 **공식 변경 API 존재 여부**와 관리자 UI 의무 여부, 적용 지연과 예산 격리. 임의 추정·실변경 금지.
- 앱 내부 승인 정원: **서버 측 소유자 전용 제어 API**를 추가할 경우의 설계(관리자 인증, MFA/권한 분리, 변경 감사, 멱등성, 영속 트랜잭션, 예산/수용량 승인과 연결). 이번에는 구현하지 않는다.

각 항목에 공식 URL과 실제 권한 확인 방법을 첨부한다. API가 없다면 “없음/미확인”으로 구분해 보고한다. API를 통한 **자동 증설**은 유료 제공 의무·비용 예산·서버 승인 관문을 통과하기 전에는 금지한다.

## 6. 여러 이메일 무료 지급 중복 이용 위험

Firebase UID는 한 사람을 증명하지 않는다. 동일 기기에서 다수 Google 계정·재설치·반복 신규 가입으로 무료 지급을 여러 번 받을 수 있음을 전제로 한다.

현행 Firebase token/Play Integrity/App Check/설치 토큰/가입 속도 제한 기능의 실제 적용 여부를 코드로 확인하고, 아래 위험 기반 대안을 비교한다.
- 동일 기기 반복 가입의 탐지 신호와 정상 가족 공동 기기 오탐
- 시간대/일 단위 신규 UID·무료 AI 사용 제한
- Play Integrity deviceRecall 같은 공식 기능의 지원 여부와 활성 조건
- 필요할 때만 단계적 추가 확인(휴대전화 인증의 개인정보·SMS 비용 포함)
- 고유한 사람을 100% 식별한다고 주장하거나 무리한 개인정보 수집 금지

단순한 500 UID 한도가 500 실사용자를 의미한다고 주장하면 실패.

## 7. 다른 P0와 명확히 분리

07·08 비용 guard 후보는 live 미적용이고 Gateway의 독립 유료 AI 경로, FFmpeg·token 계산·예산 영속·기동 HOLD·수동 복구·알림 통합 등이 미완료다. 재조사 때 이를 실운영 PASS로 승격하지 않는다.

이번 TASK로 **Gradle/AAB/서명/Play/Render/Firebase 배포, 운영 DB, 실제 결제·AI 사용, SDK/키 교체, 신규 서버·DB 생성, 실제 정원 500 설정**은 하지 않는다. 기존 signed AAB 0/1·graph 0/1·TASK-026/028·Track B HOLD 유지. 반복 실기기 QA나 새 앱 빌드를 임의로 시작하지 않는다.

## 결과 제출 / DONE

다음 파일을 작성해 REVIEW로 일반 push하고 원격 SHA를 대조하라.

- `coordination/reports/RELEASE-004-PUBLIC-CAPACITY-10-RESULT.md` — 운영 사실/UNKNOWN/판정·500명 비용·권고 한도·초기 투자금
- `coordination/reports/RELEASE-004-PUBLIC-CAPACITY-10-COSTS.json` — 공식 단가 출처, 수식, 가정, 8개월 예비금, 0/1/3/5/10% 전환율
- `coordination/reports/RELEASE-004-PUBLIC-CAPACITY-10-API-MATRIX.md` — 항목별 read API/write API/권한/다운타임/비용/출처
- `coordination/reports/RELEASE-004-PUBLIC-CAPACITY-10-WAITLIST-DESIGN.md` — 500명 내부 정원, 원자 승인, 대기안내 비노출, 관리 API/개인정보
- `coordination/CURRENT.md` — REVIEW와 실제 구현/보고서 SHA 보존

각 주요 항목을 **VERIFIED / ESTIMATED / UNKNOWN / FAILED**로 나눈다. 정확한 사용량 확인을 위해 운영 DB·비밀값 조회나 권한 범위 확대가 필요하면 **조회하지 말고 UNKNOWN 및 별도 승인 요청**으로 남긴다.

소스 코드는 가능한 변경하지 않는다(이번 TASK는 read-only 감사·합성 검증이며 새 제품 기능 구현 아님). 사용자파일·개인 녹음·DB·기존 보고서·QA 산출물 삭제 없음. 민감정보를 GitHub 보고서에 포함하지 않는다. 커밋은 지시 범위만 포함하고 main·기본 브랜치는 변경하지 않는다. 완료 뒤 **다음 TASK를 자동 발행·착수하지 말 것**.

### 검토 근거
- 판매 전환: `docs/CREDIT_PACK_SALES_ROLLOUT_2026-10-25.md`
- 09: `coordination/reports/RELEASE-004-PUBLIC-OPS-VERIFY-09-RESULT.md`
- Render disk usage: https://api-docs.render.com/reference/get-disk-usage
- Render disk capacity: https://api-docs.render.com/reference/get-disk-capacity
- Render disk resize: https://api-docs.render.com/reference/update-disk
- Render compute plan: https://render.com/docs/compute-plans
- Render disk constraints: https://render.com/docs/disks
- Firebase prices: https://firebase.google.com/pricing/
- Cloud Quotas API: https://docs.cloud.google.com/docs/quotas/view-manage
- Google budget spend caps: https://docs.cloud.google.com/billing/docs/how-to/budgets-spend-caps
