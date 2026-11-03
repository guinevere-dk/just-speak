# RELEASE-002 — ChatGPT 최종 후보 코드 검토

**판정: CODE_CANDIDATE_PASS / PRODUCTION_NO_GO.** 검토일 2026-11-04 (Asia/Seoul). 실제 서명, 운영 서버 배포, 실구매·실 AI, Play 게시를 허용하는 PASS가 아니다.

## 기준 및 사실 검증

- 협업 REVIEW 원격 HEAD: ce5065309f130ffbe8b9de4541ce2678a590e8f7. 관련 제출 보고서 coordination/reports/RELEASE-002-RESULT.md, CANDIDATES.json 및 앱/구매/AI/복구/운영 보고를 대조했다.
- 앱 후보 release/minimal-88-20261103 원격 SHA **0e632c59d775e072936044d5dce247ae74fb8cc2** 확인. 기존 Alpha87의 app/UI/local data/권한/lock 등 주요 입력은 보존, 제품 변경6파일(버전+고지), 테스트2파일. 1.1.9(88)/com.justspeak.app. TypeScript 654파일 진단0, 17 suites/166 PASS. 주장이 아닌 실제 코드 커밋·검증 로그가 제출됐다.
- 서버 후보 release/account-p0-20261103 원격 SHA **99264144dc11151c1d41b6f6f5123fc3cea3e2a6** 확인. 운영 source6065f6f70f7ed2fc2fa522e65d90dfdcb5315044의 직접 자식, 지정29파일로 고정. 구매 RTDN recovery, AI dispatched/settlement 및 고지, runtime Node 템플릿 보안 패치를 선별. TypeScript 664파일 진단0,16 suites/237 PASS. 독립 RTDN/AI/provider outage/계정 변경/DB v1→v2·v1/v2→v3 rollback 거부 등 합성 검증.
- 실제 LIVE compiled account artifact4e1b54c6ebf53bd7ef6f347be3e65441c829563e 및 gateway2c7e5c970cdf95a587178ed988dee1d6b2ada609는 변경 없음. TASK-026/028 BLOCKED/HOLD 유지. 이번에 실서명/빌드·Play/DB/키 접근/실구매/서버 배포0.
- 앱/서버 고지 blob 동일하며 종전 방침 2026-10-19와 신규 개정 작성 2026-11-03을 구분. 신규 실제 공개일·시행일은 null. 이를 생산용 날짜로 사용 금지. 기존 구독 사용자 권리를 새 일회성 상품의 문구로 임의 변환하지 않음.

## 출시 차단 게이트 — 책임과 우선순위

### P0-1. 데이터·DB 스키마 복구/롤백

- CREDIT DB v1→v2, AI DB v1/v2→v3을 구 live constructor가 거부하는 사실이 테스트로 확인됐다. 따라서 **새 서버에 새로운 거래를 기록한 후 이전 LIVE 바이너리만 배포하는 rollback은 실행 불가**. 동시 writer/RTDN/AI 정산을 포함한 실제 전체 DB+키 세대의 독립 암호화 백업과 네트워크 분리 복원 리허설, schema-aware 호환 rollback 또는 forward-fix 후보가 출시 선행조건.
- 12개 scope 합성 복원 PASS는 운영 디스크·현재 모든 DB·키 세대/삭제 watermark의 복원 증거가 아님. 독립 보관 위치와 담당자/범위·승인 없이 운영 DB/키를 읽거나 전송하지 말 것. 이미 사용된/환불·삭제된 거래 복구 후 중복 지급이 발생하지 않는지도 실제 release gate.

### P0-2. 유료 사용자 계정 삭제 실처리

- 계정 삭제 메일·웹 요청 경로 및 SOP와 실제 완료 executor를 구분. 현재 유료 이력의 삭제 실행 경로는 retention/archive/writer-fence/provider confirmation/watermark 없어서 BLOCKED. 지원 메일로 접수했다고 최종 삭제됐다고 표기하면 안 됨.
- Google Play 공식 계정 삭제 정책은 앱 내부와 외부 웹에서 요청 가능해야 하고, 실제 사용자 데이터 삭제/정당한 보존 범위 고지를 요구한다. 참고: https://support.google.com/googleplay/android-developer/answer/10144311 및 https://support.google.com/googleplay/android-developer/answer/13327111
- 후속 소스 작업은 유료 삭제 최종 실행을 아직 활성화하지 않은 상태로 독립 retention/watermark/fencing adapter와 합성 E2E를 구현해야 한다. 운영에서 실제 사용자 삭제는 건별 별도 명시 승인.

### P0-3. AI 비용/대사 운영

- 24시간 보류/7일 강제 종결 로직, 1시간 본문 TTL 및 journal 메타데이터 보존은 코드/합성으로 부분 검증. **현재 실제 모델·AI 비용 hard cap·정산 경보·담당자 read-only 대응 경로와 운영 키/TTL 설정 검증이 별도로 필요**. 무한 자동 재요청이나 승인되지 않은 AI 비용/라이브 네트워크 호출을 금지한다.

### P0-4. 실제 결제금액 증거의 의미 바로잡기

- ProductPurchaseV2 기반 상태/상품/소유자/quantity/옵션/구매토큰의 서버 검증은 구매권 지급 안전성의 핵심. CatalogPriceKrw를 실제 charged amount라고 써서는 안 됨.
- Google Play Developer API **orders.get** 및 Orders resource는 주문 ID별 total/line item listingPrice·total/세금·환불 이벤트를 제공한다. 공식 자료: https://developers.google.com/android-publisher/api-ref/rest/v3/orders/get 및 https://developers.google.com/android-publisher/api-ref/rest/v3/orders
- 따라서 실청구액 증거가 없다는 이유만으로 '카탈로그 금액과 정확히 같아야 구매권 지급' 하는 새 로직은 권장하지 않음. 세금·할인·현지통화에 따라 금액이 달라질 수 있다. 주문 금액은 read-only **후행 정산·모니터링/불일치 검토 기록**으로 분리 검증하고, 주문 API 권한/실제 계약/동기화 지연·비용·정확한 처리 실패 정책은 합성 테스트 후 검토. 실제 ProductPurchaseV2 상태 검증 실패는 계속 지급 차단. Orders API 실호출과 실제 구매 검증은 별도 승인이 필요.

### P0-5. 사용자/외부 결정을 기다려야 하는 항목

- 개인정보 고지 신규 실제 공개일과 시행일·통지/필요 동의 조건은 운영자·법률검토의 실제 근거로 결정. 11/10 목표일을 소급 시행일이나 공지 완료 증거로 사용 금지. 게시 완료와 앱/웹/Play Listing 고지 일치 확인이 필요.
- 2026-11-03 당시 Play 개발자 계정 이의 제기 심사 대기 및 11/29 경고는 당시 관측치만. RELEASE-002에서 재조회하지 않았으므로 현재 상태가 RESOLVED라고 추정하지 말 것. 공식 심사 일정은 11/10 출시 보장 안 됨.
- 같은 upload signer의 실제 Android88 AAB·실기기 Flip5 로그인/계정 전환/녹음 재시작/재생/질문노트/10회/다시 말하기·백업복원·결제/AI E2E는 미실행. 프로덕션 게시뿐 아니라 실서명·Play 업로드·운영 서버 변경은 각각 별도 승인 필요. Debug·QA 빌드는 추가 승인 전 실행하지 않음.

## 방향

**RELEASE-002 종료: CODE_CANDIDATE_PASS.** 다음 RELEASE-003은 사용자 외부 자격증명·실데이터 없이 할 수 있는 구체적인 마지막 P0 소스 구현과 합성 보안 검증으로 바로 이동. 복원/삭제 실행·실결제/실AI·서명/배포는 별도 OWNER GO 필요. 새 백업 저장소/키·계정 설정 변경이나 유료 자원 활성화 금지.

**11/06 서명·실기기 진입/11/10 출시**는 성공 목표이며, 위 P0가 충족되지 않은 현재로선 고정 약속이 아님. 일정 때문에 지급·데이터 삭제·DB rollback·개인정보 고지 검증을 생략하는 것은 NO_GO.

**SIGNED_PLAY_AAB=false / NO_PLAY_PUBLISH / NO_LIVE_DEPLOY / NO_REAL_PURCHASE / NO_PAID_AI / PRODUCTION_NO_GO / TASK-026 HOLD / TASK-028 HOLD.**
