# RELEASE-003 — 출시 P0 실제 코드 마감: 복구·삭제·AI 비용·가격 대사

- 작성: ChatGPT / 2026-11-04 Asia/Seoul.
- 상태: **READY — 안전한 격리 소스 수정·합성 테스트만 승인 / 운영 실행 NO_GO**.
- 지정 모델/추론: **GPT-6 Astra / Ultra**. 고위험 DB/암호화/금전 정산과 보안 모델 설계·구현에 사용. 일반 테스트/문구는 저비용 모델로 위임 가능하지만 최종 코어 안전성은 Ultra 독립 검토.
- 선행: [RELEASE-002 ChatGPT verdict](../reports/RELEASE-002-CHATGPT-REVIEW.md) **CODE_CANDIDATE_PASS / PRODUCTION_NO_GO**.
- 앱 후보 **release/minimal-88-20261103 @ 0e632c59d775e072936044d5dce247ae74fb8cc2**. 이번 작업에서 앱 기능/버전/고지 날짜 변경 금지. 사용자 실제 공개/시행일 확인 전까지 DRAFT.
- 서버 후보 **release/account-p0-20261103 @ 99264144dc11151c1d41b6f6f5123fc3cea3e2a6**, live base **6065f6f70f7ed2fc2fa522e65d90dfdcb5315044**. 서버 후보에서 독립 개발 브랜치 **release/account-p0-completion-20261104** 생성 가능. 기존 후보/운영 branch 직접 덮어쓰기·병합 금지. final 검토 branch는 codex/isolated-learning-transfer.
- **TASK-026/028 BLOCKED/HOLD**. GitHub Actions R3, Android Gradle/실서명/Play 서명키, Render deploy, Google Play/Orders API 실호출, 실구매·실 AI·실DB·실키/녹음 접근은 별도 승인 전 **0회**.

## 목적 및 우선순위

RELEASE-002는 앱 핵심 UI/로컬 자료를 보존하면서 구매/AI 후보 코드를 구현하고 앱166/서버237 합성 검사를 통과했다. 하지만 다음 P0는 운영 배포의 실제 돈·데이터 손실과 직결된다. 문서 감사가 아니라 **격리된 출시 후보 코드와 합성 검증**을 제출하라. 빠른 출시 목표는 보안·환불/삭제/복구 기준 완화 근거가 아니다.

### P0-A. 구매·AI DB v2/v3 안전한 rollback 및 독립 백업 계약

1. 구 LIVE purchase DB v1/AI results v2 생성자가 candidate v2/v3을 거절한다는 이전 합성 사실을 재현·보존. **구 LIVE 바이너리 단독 redeploy rollback은 NO_GO**. old snapshot으로 임의 되돌리면 후보 배포 후 거래·refund/AI receipt·deletion watermark가 사라질 수 있다.
2. 기존 코드에서 이 위험을 최소화하는 **schema-aware forward-fix/compatible hold 경로**를 구현할 실익/변경량을 평가하여 꼭 필요한 최소 코드만 추가. 빈 v1→v2/v3, 정상 migration, 중간 crash, 복구 key mismatch, 중복 grant/charge, 환불 이후 rollback, old binary 거부, stale snapshot/watermark 거부를 독립 합성 테스트.
3. 승인된 독립 generation manifest/백업 API·read-only 검증/restore dry-run은 synthetic DB와 가짜 키로 구현. 단일 프로세스 fixture가 실제 writer/RTDN/AI drain 증거라고 주장하지 말고, 실제 종료 gate에 필요한 runtime fence hook/운영 명세만 준비. 운영 DB/실키/외부 저장소 접근·생성/백업/restore 금지.
4. 호환 rollback 실행 코드가 이번 범위에서 안전하게 완결 불가능하면 그 사실과 **출시 선행 owner 승인**을 정확히 보고하고, 대신 forward-fix/호환 아티팩트의 실행 사전조건·테스트를 준비. 구 schema version 속이기, journal DROP 금지.

### P0-B. 유료 계정 삭제 실제 실행 어댑터의 안전성

1. 현 유료 계정 삭제 API의 **기본 disabled** 및 ACCOUNT_DELETION_RETENTION_REVIEW_REQUIRED 차단을 유지. 단순 지원 이메일/SOP만으로 삭제 완료를 주장할 수 없다.
2. 승인된 exact case ID·계정 주체 확인·미소모 구매/환불·과거 구독·AI 미종결 정산·legal retention/분리 보존/외부 provider 조치·writer fence·현재 독립 백업세대/삭제 watermark의 **전제조건을 일괄 검증하는 no-op/dry-run과 단계별 journal adapter**를 격리 소스에서 구현. 위험한 실제 삭제는 owner case-specific 승인/비밀·운영 키 없이는 절대 수행되지 않도록 fail-closed.
3. 삭제 요청 후 신규 지급/RTDN/AI·오래된 backup restore 등 재등장/중복 지급을 방지하는 합성 테스트와 incomplete provider/retention/outage/replay/partial execution의 중단·재개 확인. 완전한 독립 retention/watermark 저장이 구현 불가라면 **BLOCKED_UNTIL_OWNER_RESOURCE**로 보고하고 executor enable 금지.

### P0-C. AI 원가 cap·검토·경보

1. 기존 dispatched/24h/7d settlement logic 유지; 추가적으로 **실제 AI 호출 전에 fail-closed per-request budget 및 bounded daily total**의 서버 측 capability를 구성/검증한다. 가격·모델/요청량이 실제로 확인되지 않으면 임의 달러 단가·상한을 만들지 말고 **운영자 승인된 명시적 configuration 요구**로 처리. 미설정 값은 활성화 불가.
2. 비용 추정/실제 usage의 분리 기록, 동시 요청/재시도/종료·계정 전환/환불/settlement 후 중복 차감 방지, overflow, 모델 override, 시각 기준, 모니터링 알림의 승인 담당 경로 합성. 실제 AI API 호출·유료 리소스/자동 알림 전송/계정 설정 변경 금지.
3. read-only, page bound operator view/CLI(민감 ID 마스킹/원시 음성·AI 본문 노출 금지)는 안전할 경우 구현. 특정 settlement 강제 적용·지급·환불처럼 상태를 바꾸는 명령은 이번 범위에 넣지 말 것.

### P0-D. Google Play 실제 주문 금액은 별도 재무 대사로

1. 기존 ProductPurchaseV2 **구매 상태/소유자/상품/옵션/수량/토큰 기반 권리 지급 판단**과 **실제 청구금액/세금/할인/국가별 통화의 후행 재무 대사**를 분리할 것. `catalogPriceKrw`를 paid amount라고 주장하거나 catalog 금액과 사용자가 실제 낸 금액의 **무조건 정확한 일치**를 구매 지급 gate로 추가하지 말 것.
2. 공식 Orders API orders.get 모델에서 order ID, purchase token, lineItems[].total/listingPrice/tax, 환불 이벤트를 검토해 **read-only synthetic adapter / bounded retry/미확인·권한 오류 상태/민감정보 최소 보존**만 설계·구현. Google 공식 문서 https://developers.google.com/android-publisher/api-ref/rest/v3/orders/get 및 https://developers.google.com/android-publisher/api-ref/rest/v3/orders. 실제 Orders API token/권한·Play Console/결제·고객 주문 조회 금지.
3. Discount/tax/currency discrepancy를 악의적 구매로 임의 판정하지 않고 회계 review 상태로 연결하는 테스트. 결제/정산 일치가 실제 외부 테스트로 미검증임은 계속 출시 전 확인 항목.

## 고지·Play·QA 출시 게이트 (운영자·외부 결정)

- 고지 공개일(P)·시행일(E)/개정 통지·필요 동의는 실제 운영자 결정 및 공개 증거가 필요. 임의 날짜 소급·실제 시행 전 표시/메일·푸시 발송 금지. 앱과 웹 config는 현재 DRAFT/null 유지.
- Play account appeal 2026-11-03 당시 APPEAL_PENDING·11/29 경고; 이번에는 Play Console 수정·재심사/계정 설정 변경 금지. 계정 상태 최신 조회는 별도 사용자 운영 검토에서, RESOLVED 추정 금지.
- 11/06 실서명·실기기 QA, 11/10 출시 일정은 **조건부 목표**. Native/Android/서명 키/Play/Render 배포는 새로운 명시적 승인과 구체적인 Source/App/Server/DB 버전 일치 확인 후 별도 실행.
- 실제 whole-set DB+키 독립 저장공간/담당자 지정 및 네트워크 단절 복원 리허설은 **ONE OWNER ACTION**으로 따로 승인 필요. 사용자 승인이 없으면 운영 데이터를 접촉하지 말고 synthetic only.

## 실행 방법 / 검증 / 제출

1. AGENTS, PROTOCOL, CURRENT, RELEASE-002/3, STORAGE_POLICY 및 구매/AI/복구/SOP 결과를 확인. 원격 clean fetch/ff-only; 브랜치·parent 고정. GitHub 서버 후보 head가 위 SHA와 다르면 STOP·보고.
2. 승인된 서버 source의 좁은 소유 파일을 영역별 분리; 서로 파일 충돌이면 직렬 통합·독립 리뷰. 코드 diff와 실제 호출 경로, start/stop 경계 테스트 위주. 새 `node_modules` 다운로드/빌드/배포 금지. 기존 오프라인 Node/TS/Jest를 이용하고 실제 출구 네트워크·기밀 환경변수를 차단한 합성 SQLite/provider만 테스트.
3. 모든 비밀 제외·bounded 테스트, crash/recovery/upgrade/rollback, exact old constructor, payment entitlement integrity, no double AI charge/paid delete, fail-closed behavior를 검증. 명세상 미충족 항목은 FAIL/P0로 남겨두고 기본 disabled를 해제하지 않는다. 기존 RELEASE-002 검증 166/237을 이번 새 PASS로 중복 주장하지 않는다.
4. 서버 신규 후보 release/account-p0-completion-20261104에 최소 코드·테스트 commit, 변경 파일·source/input SHA 및 tests 기록; 기존 release/account-p0-20261103/head와 LIVE 서비스 변경하지 않음. 앱88은 별도 owner 판단 전 freeze 유지.
5. coordination/reports/RELEASE-003-RESULT.md에 각 P0별 IMPLEMENTED/TESTED/BLOCKED, 실제 테스트 exit/suites/count, 금전/고지/키·운영·Play/실기기 남은 gate, 호환 DB 스키마, 백업 owner request, 합성 vs 실증을 구분. CURRENT REVIEW와 원격 SHA 확인 후 중단. RELEASE-004 임의 시작 금지.

**PRODUCTION_NO_GO / SIGNED_PLAY_AAB=false / NO_PLAY_PUBLISH / NO_LIVE_DEPLOY / NO_REAL_PURCHASE / NO_PAID_AI / TASK-026 HOLD / TASK-028 HOLD**.
