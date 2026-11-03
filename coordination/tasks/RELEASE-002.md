# RELEASE-002 — 7일 출시 P0 수정 스프린트 (실제 후보 코드·안정성 검증)

**상태: CODE_CANDIDATE_PASS / PRODUCTION_NO_GO — ChatGPT 최종 후보 검토 완료.** GPT-6 Astra / Ultra 권장. 우선 목표 2026-11-06까지 **서명/실기기 QA에 넘길 안정화 후보**. 공식 출시 목표 2026-11-10 KST이며 Google 계정 심사 결정을 보장하지 않는다.
Owner 방향(2026-11-03): Alpha87과 현재 GitHub 제품을 비교하고 안정성을 높이며, 서버까지 준비되면 즉시 정식 출시. **더 이상 CI/감사 설계만 반복하지 않고 실제 P0 코드를 구현한다.**
근거: [RELEASE-001 검토](../reports/RELEASE-001-CHATGPT-REVIEW.md), [Play](../reports/RELEASE-001-PLAY-GATES.md), [App delta](../reports/RELEASE-001-APP-DELTA.md), [Server](../reports/RELEASE-001-SERVER-GO.md).

## 실행 권한 및 브랜치 경계

- 앱 후보: **release/minimal-88-20261103**, 현재 기준 SHA **b3acfa1880a4ec2a3344031cb05dca24cdbf7f8f**. 부모 Alpha87 source **5a22872d21263f33bdcb90e1b5164101fa03e68b**. 실제 Git compare에서 수정은 app.json/android/app/build.gradle/src/config/appVersion.ts/src/config/privacyPolicy.ts/src/config/accountDeletion.ts/src/config/aiDataDisclosure.ts **딱 6파일**. 기존87 사용자 기능/UI/로컬 DB/네이티브/lock은 고정. 새 candidate 브랜치의 작업이 다른 브랜치/최신 서버 전체 병합을 의미하지 않는다.
- 현재 개발 기록은 **codex/isolated-learning-transfer**. 지시/보고와 서버의 P0 후보 수정은 이 브랜치 또는 **서버 전용 신규 branch**에서 실행하고, 같은 파일 동시 변경/예상치 못한 기존 변경을 덮지 않는다. 기존 account LIVE source SHA **6065f6f70f7ed2fc2fa522e65d90dfdcb5315044**로부터 *최소 서버 안정화 후보*를 별도 branch `release/account-p0-20261103`로 준비하는 것을 권장. 실제 LIVE compiled artifact4e1b54c6…나 gateway2c7e5c9…를 직접 바꾸지 않는다.
- `p1-ai-quality-spike`는 CI workflow 기본 브랜치다. 제품 코드 병합/CI 자동 실행·수정 금지. TASK-026/028 HOLD 유지.
- 이번 사용자 출시는 **제품 안정성 강화 지시**로 해석해 안전한 소스/테스트 수정까지 허용. Play 서명 키·Firebase private config·Render 운영 데이터/DB·고객 계정·실구매·과금 AI 요청·프로덕션 배포/게시, 모든 파괴적 저장자료 삭제는 **이번 작업 범위 밖**. 별도 실행 승인 없이 수행하지 않는다.

## A. 최소88 앱 후보 — 바로 안정성 검증/고지 정합성

1. `release/minimal-88-20261103` 원격 HEAD·6개 파일 원본 SHA, 87 full baseline 동일 tree를 확인. 병합·기능 추가 없이 TypeScript/기존 집중 테스트(중복 제외) 및 버전/기존 Play upload signing policy 정적 검사 실행. source lock을 변경하거나 새 native build infra에 의존하지 않는다.
2. `PRIVACY_POLICY_DATE='2026-10-19'`는 새 횟수권 내용에도 그대로 남아 있음. 실제 최초 공개/개정일 및 공지·AI 동의 재확인 버전과 법적/사용자 고지를 검토하여 **정확한 적용일·통지안**을 제시하고, 독립적으로 정당화 가능한 최소 수정만 후보에 커밋. 임의 날짜 소급, 계정 동의 강제 초기화, 과거 구독 무단 소멸 금지.
3. Play 활성5/15/30 buy·KRW 2,900/6,900/11,900, monthly-33 신규 비활성, 무료 월3회와 후보의 표준 문구 일치 확인. 앱 로그인·기존 기록·로컬 녹음/노트/복구·횟수권 구입 안내·AI 데이터 동의의 기존87 정책 동작은 그대로 유지.
4. **출시용 source DRAFT**를 확정하고 실제 changed files & tests 증거, 정확한 package com.justspeak.app/version1.1.9(88), AAB signer/릴리스 빌드는 별도 GO로 보류. 필요하면 안정성 P0 수정 1~2파일만 심각도/부작용 테스트 증거로 추가 제안. 새로운 UI/기능/DEX/대형화면 재작업 금지.

## B. 서버 P0 최소 수정 후보 — 실제 구현·합성 내구성 검사

1. live 기준 account server source **6065f6f70f7ed2fc2fa522e65d90dfdcb5315044**에서 새 수정 격리 브랜치를 준비. 기존 개발 계보의 TASK-001(PURCHASED RTDN 앱 verify 전 종료 복구)와 TASK-002(미정산 AI dispatched/final result/TTL) 및 TASK-003/004(유료 삭제/백업) 결과 중 필요한 핵심만 `git diff`로 증명해 선택적으로 적용. 최신 서버 23파일/1,316줄 전체 일괄 병합 금지. schema 변경·정산/중복 지급 위험과 rollback 호환 조건을 제일 먼저 검증.
2. **구매:** 앱이 verify하기 전에 종료되고 RTDN PURCHASED만 도착해도 현재 Play Publisher 상태를 다시 확인하고 사용자 소유권·상품/수량/가격·결제상태를 검증한 뒤 **멱등 지급+consume**하는 경로 구현. 동일 RTDN 중복/순서역전/앱 재로그인/consumed·환불/미확인 구매/다른 owner/영구 outage에 '이중 지급 0' 테스트. 원본 결제키 및 실제 order/token은 합성 only.
3. **AI:** provider 호출 전 durable dispatched, 실패/timeout/retain 후 commit 중단/결과1h TTL/계정전환/환불/삭제/재시작 등에서 재호출·이중 차감 없이 유한 settlement 및 operator review 상태를 확보. 기존 서비스 계약·부채/잔여 원장 변경은 호환 사양으로 제한. 금액 기준 운영 cap/모델 비용이 본 소스에는 자동 보장되지 않으므로 증거 부족을 별도 P0로 표시.
4. **유료 계정 삭제:** 자동 worker/법정 retention 임의 작동 금지. 지원 메일 접수/본인 확인·잔여 구매분/환불/과거 구독·법정 보존/외부 제공자·백업 재삭제/영수증과 완료 처리를 사람 운영 가능하도록 닫힌 SOP 및 합성 증거 생성. 기존 계정 삭제 API 기본 disabled; 기능 enable은 별도 검토.
5. **백업/복구:** live 영속 디스크/암호화 키·DB 전체 묶음 세대/외부 보관·이관/Play purchase/삭제 watermark의 호환 manifest/롤백 계획·오프라인 모의 restore 테스트 구현. **실제 운영 DB 복사/키 read/배포/restore는 금지**. 실제 복구 검증 필요 조건은 보고서에서 ONE CLEAR OWNER ACTION으로 분류.
6. 고정 샘플/테스트만 이용해 기존 테스트 + fault injection + upgrade/rollback + load≤bounded 합성 검증. 관찰되지 않은 고객 장애 건수·실구매 성공 주장 금지. 서버 후보를 실제로 배포하지 않고, build/runtime 계약·원격 commit SHA/딱 수정한 파일 목록 보고.

## C. 웹 고지와 출시 인증 경로

- 공개 개인정보 및 계정 삭제 URL은 account Render LIVE 서버의 HTML이고 여전히 구독 표현. **live 소스6065f6f 기준 웹 고지 최소 변경 코드 후보**를 서버 후보에 추가하되 임의 배포 금지. 법적 시행일·기존 구독 처리·계정 삭제/환불 책임·AI 데이터 안내와 앱88 문구를 함께 리뷰. 서비스 전체 서버/설정 통째로 교체하지 않는다.
- 실제 account issue는 11/03 21:49 이의 제기 제출, Console APPEAL_PENDING·11/29 삭제 예정 경고, 앱 정책 오류 없음/Production UI open. 이번 작업에서는 READ-ONLY 상태 확인만 가능, appeal/계정은행/프로필 변경 금지. 정책 심사는 R2/결제/AI 수정과 별개 외부 게이트.

## 완료 조건 및 보고

- A: 앱 release 후보 브랜치 정확한6파일 변경 또는 근거 있는 최소 추가 변경, TypeScript/리그레션, 개인정보 시행일과 실제 Play 상품 고지 정합성.
- B: 서버 live 기반 분리 후보 branch/최소 diff와 구매·AI/유료 삭제·백업 모의 복원 테스트 증거. **운영 배포가 아니라 후보 코드 GO**.
- C: Play/서버 공개 웹 문구 최소 변경 후보, 향후 실제 테스트 E2E 범위 및 백업·실서명·운영 배포를 위한 승인 단위/회수·rollback/중단 조건.
- `coordination/reports/RELEASE-002-RESULT.md`에 candidate branch/commit SHA/파일 diff, 초점 테스트, 신규 P0 수정, 지원되는 exact model/source, 남은 NO_GO, 실행0(서명·배포·실구매)을 기록. `CURRENT`를 RELEASE-002 REVIEW로 갱신, Git 일반 commit/push/remote SHA 일치 확인 후 멈춘다.
- 동일7일 일정: 11/04 최소 후보 안정화, 11/05 테스트·백업/서버 P0 staging, 11/06 승인된 실제 서명/실기기·프로덕션 준비, 11/10 조건 충족 시 공개. Google 심사 기간 보장 불가.
- 다른 Task 번호 자동 발행·새 진단 인프라 연구·무제한 재검증·원본 git clean/reset/삭제 금지.

**SIGNED_PLAY_AAB=false / NO_PLAY_PUBLISH / NO_LIVE_DEPLOY / NO_REAL_PURCHASE / NO_PAID_AI / TASK-026 HOLD / TASK-028 HOLD**.

## ChatGPT 최종 후보 검토 — 2026-11-04 KST

**판정: CODE_CANDIDATE_PASS / PRODUCTION_NO_GO.** 결과 제출 원격 ce5065309f130ffbe8b9de4541ce2678a590e8f7, 앱 후보0e632c59d775e072936044d5dce247ae74fb8cc2, 서버 후보99264144dc11151c1d41b6f6f5123fc3cea3e2a6. GitHub 실제 원격 SHA/변경 파일을 검토했으며 후보의 앱 TypeScript/166 및 서버 TypeScript/237 **합성 테스트 제출 증거를 승인**한다. 검토는 실제 Release/AAB/서명/운영 E2E 통과가 아니다.

### 결정적인 출시 보류

- 서버 credit-pack DB v1→v2 및 AI result DB v1/v2→v3는 이전 실제 live constructor로 열리지 않는다. 새 거래를 기록한 후 옛 LIVE 이미지만 재배포하는 rollback 금지. 실제 DB·키 세대 독립 백업/격리 복원/계정삭제·환불 watermark 일치 및 compatible rollback/forward fix가 P0.
- 유료 사용자 계정 삭제는 메일 접수와 실제 실행이 다르다. 기본 disabled/ACCOUNT_DELETION_RETENTION_REVIEW_REQUIRED 우회 금지. 독립 보존·외부 제공자 처리·writer fencing·영구 watermark/완료 증거가 미완료.
- AI 24시간/7일 유한 정산 합성 PASS라도 배포 모델/비용 hard cap/알림·운영자 대응과 실환경 실패 복구는 P0. 실제 비용 모델/금액 상한 임의값 적용 금지.
- Play ProductPurchaseV2의 상품·상태·binding 검증을 권리 지급 기준으로 유지. 실제 주문 총액·세금/할인은 Google Orders API가 제공할 수 있으므로 카탈로그 KRW와 실제 청구액을 정확히 일치시키는 잘못된 지급 조건 금지. Order API는 **후행 대사용 read-only** 후보로만 별도 설계; 실제 Play/권한 접근 금지.
- 신규 고지 공개/시행일 아직 null(DRAFT) 및 공지/동의 증거 미완료. 11/10 목표를 법적 시행일로 거짓 기입 금지. Play 계정 appeal status 11/03 관측만(11/29 경고), 최근 상태 재확인/실서명 AAB/Flip5 QA/실결제/운영 E2E는 미완료.

**RELEASE-002 종료. RELEASE-003 SAFE_SOURCE_ONLY READY 지시서를 ChatGPT가 별도 발행.** 11/06 QA·11/10 출시 목표는 별도 사용자 승인·외부 심사에 의존하는 조건부 목표. APP 88/서버 P0 후보는 코드/테스트 수준에서만 합격, PROD 적용 NO_GO. 상세: coordination/reports/RELEASE-002-CHATGPT-REVIEW.md.

**PRODUCTION_NO_GO / SIGNED_PLAY_AAB=false / NO_PLAY_PUBLISH / NO_LIVE_DEPLOY / NO_REAL_PURCHASE / NO_PAID_AI / TASK-026 HOLD / TASK-028 HOLD**.
