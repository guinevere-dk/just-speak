# RELEASE-004-PUBLIC-CAPACITY-11 — 운영 집계 검증 + 관리자 API 증감·원복 실증

- 작성: ChatGPT / 2026-11-09 KST
- 상태: **READY** — Codex 작업 가능. 사용자 직접 후속 요청.
- 권장 모델·추론: **GPT-6.1 Sol / High** (권장, 미지원이면 실제 모델 보고).
- 브랜치: `codex/isolated-learning-transfer`
- 기준 CAPACITY-10 검토/상태 SHA: `63e20b53812ca1b0a0cfae03bd2f9df41ab4f7a8`
- 제품 실행 후보(미배포): `e040fe2240a8167e478e4b2b7ac23bcada154d6b`.
- 공개 출시는 계속 **PRODUCTION_NO_GO / AAB_READY=false**. 기존 HOLD 모두 유지.

## 사용자의 이번 명시 승인과 범위

사용자는 **현재 가입 인원·구매 건수 확인**, API가 실제로 작동하는지 점검, **한도 증액·감액·원복 시험**, 후속 TASK 준비를 요청했다.

- 이번에 새로 허용된 실제 운영 데이터 접근은 **집계 COUNT/SUM 등 최소 read-only 조회만**이다. **사용자 행, 이메일, UID, 구매토큰, 영수증, 음성, 원문 로그·DB 파일 추출/복사/다운로드는 허용하지 않는다.** 프로덕션 DB에 쓰기, 원본 백업/스냅샷 복원, 실결제·유료 AI는 금지.
- API **실제 쓰기 시험은 다른 앱과 기존 이용권에 영향이 없는 기존 비운영 격리 대상에서만** 허용한다. 운영 OpenAI 조직 enforced $15, just-speak 실제 프로젝트·키, 운영 Render 두 서비스/디스크, Firebase/Cloud 운영 쿼터/지출 상한, Play 판매 상태에는 POST/PATCH/DELETE 금지. 실제 사업용 증원·감원 승인으로 해석하지 말 것.
- 조건을 만족하는 격리 프로젝트/서비스가 없다면 실제 쓰기 시험은 **BLOCKED / 미실행**으로 표시하라. 유료 리소스 생성·새 키 발급·권한 확대·비밀 우회·운영에 임시 변경을 가해 성공을 만드는 행위 금지. 읽기 가능 업무는 계속 보고한다.
- 결과의 핵심은 "API 문서가 있음"과 "해당 계정의 GET 성공", "격리 대상의 실제 WRITE 성공+원복 완료"와 "실운영 반영 여부"를 **각각 다른 상태**로 보고하는 것이다. mock/HTTP 스키마 검사만으로 실제 WRITE PASS 금지.

## 0. 안전관문

1. `AGENTS.md`, `coordination/PROTOCOL.md`, `coordination/CURRENT.md`, CAPACITY-10 RESULT/API MATRIX/WAITLIST, 판매정책 `docs/CREDIT_PACK_SALES_ROLLOUT_2026-10-25.md` 확인. `npm run workspace:check`, branch/remote, `git status --short --branch` 수행. 미커밋 변경·분기/원격 변경이 있으면 보존하고 STOP.
2. 기존 **승인된 공식 관리 도구/대시보드·정상 구성된 자격**만 사용. 토큰 문자열·환경변수 원문·키 이름 목록/설정 form schema를 조회하거나 결과로 출력하지 말 것. 09에서 거절된 Render env 필드 구조도 다시 시도하지 않는다.
3. 응답 증거는 HTTP status·요청 시각·메서드·리소스의 비밀 아닌 식별자(가능하면 분류)·전후 **비민감 숫자**·원복 결과만 남긴다. 헤더.Authorization·쿠키·비밀 JSON은 기록 금지. 권한 실패 401/403은 즉시 중단하고 UNKNOWN/BLOCKED로 분류.
4. 운영 서비스에 영향 가능한 수정/배포/업타임 변화가 탐지되면 관련 쓰기 시험 중단. 전후 청구·설정 비교 없이 "변경 없음" 단정하지 말 것.

## 1. 실제 가입·판매·보유권 집계 — 읽기만

출처·조회시각·시차·집계 계약(테이블·필터명은 민감정보 제외)을 보존하고, 아래 항목별 VERIFIED / ESTIMATED / UNKNOWN을 작성한다.

- **Firebase Auth** 계정 총수(가능하면 google/email별·활성/중단), 서로 다른 UID 수. UID 수가 사람 수를 의미하지 않음. Console/승인된 **집계 API** 우선; 전체 user row 반환이 필요한 listUsers를 자료추출 수단으로 사용하지 않는다. 집계 경로 없으면 UNKNOWN.
- **Account 원장**: 기존 서비스 접근 가능 계정 수, 실제 **가입 승인**의 현행 정의/테이블 존재 여부, 유효한 기존 paid/migrated 계정 수. `admission_policy`가 미구현이면 500명 approved라고 꾸며내지 말고 `NOT_IMPLEMENTED`; legacy eligible 계정 수와 별도.
- **구매**: 5/15/30 상품별 `성공한 고유 purchase_ref 건수`, 지급 credits, 완료 차감, 미사용 확정 잔액, reserved/unknown 보류, 환불/voided/revoked, 구매자 수(중복 제거), 현재 유료권 보유 계정 수. 구독 만료는 별도 legacy/INACTIVE; 활성 판매로 합산 금지. 과거 판매 문서의 5계정은 현재 실측 아님.
- **회차**: 활성/무료 3회 지급 및 사용 누계·미완료 예약, 남은 무료/유료 권리의 기준일. `가입자 수×3`은 제공 의무 최대치이지 실제 사용 건수는 아님.
- **Google Play** 실제 결제·취소/RTDN·정산과 내부 원장 비교가 가능한 범위만. PurchaseToken 없이 모든 판매내역을 공식 Publisher GET으로 열람 가능하다고 가정 금지; 데이터 접근 불가하면 내부원장 수/Play 콘솔 합계/UNKNOWN을 구분한다. 실결제·refund·consume 등 mutation 금지.
- **중복 이메일**: 동일인 판별 불가를 확정. 이번 업무에서 새 fingerprint/개인식별정보 수집 금지.

집계 경로 우선순위: (1) 기존 소유자 전용 summary/dashboard (2) 기존 정당한 read-only SQL/운영 shell의 **미리 코드/스키마로 검토한 COUNT/SUM만** (3) unavailable. 운영 sqlite를 읽는 경우 SELECT-only/짧은 busy timeout/동일 DB snapshot 가능 범위를 확인하고 **인덱스/DDL/PRAGMA 쓰기/ANALYZE/백업·vacuum·파일복사 금지**. 계정·구매 등 여러 DB 집계가 동시 원자 snapshot이 아니면 시차 기재. WHERE를 포함한 쿼리에서 개인행을 출력하거나 로그에 남기지 말 것. 정상 접근권이 없으면 보호 경계를 우회하지 않는다.

## 2. API의 실제 동작 확인

테이블: `대상 | 공식 엔드포인트 | 계정/서비스 | GET HTTP 결과·전후 값 | WRITE 결과 | 원복 증거 | 실운영 적용 여부 | 권한/비용/재배포/주의`.

### OpenAI 조직·프로젝트 월 지출 상한

- 공식 [Admin API](https://developers.openai.com/api/docs/guides/admin-apis): `GET/POST/DELETE /v1/organization/spend_limit`; `GET/POST/DELETE /v1/organization/projects/{project_id}/spend_limit`. **관리 API 키**는 일반 추론 키와 다르다. `threshold_amount`는 cents 정수, `currency=USD`, `interval=month`.
- 정상 구성된 admin권한으로 조직과 just-speak 프로젝트의 **GET만** 호출해 실제 월 cap·enforcement·시각 기록(가능할 때). 기존09의 조직 $15/프로젝트 없음이 더 최신 GET과 다르면 불일치 보고만; **조직 쓰기 절대 금지**.
- 격리 프로젝트의 **기존 존재/비운영 여부·소유권·활성 서비스 키 없음·월 현재 사용량 0·다른 앱 영향 0**을 명확히 입증한 경우에만 해당 프로젝트 cap의 실 WRITE 테스트를 1회 시퀀스로 실행:
  1) `GET` baseline과 사용량/권한/프로젝트 ID 기록(원문 비밀 불포함),
  2) `POST` 월 **$1.00(100 cents)** → GET 확인,
  3) `POST` 월 **$2.00(200 cents)** → GET 확인(증액),
  4) `POST` 월 **$1.00(100 cents)** → GET 확인(감액),
  5) **반드시 finally 원복**: baseline 한도가 있었다면 원래 cents로 POST, 없었다면 격리 project cap만 DELETE; GET 재조회 및 원복 PASS 증거.
- 다른 actor가 그 사이 baseline을 변경했으면 쓰기를 중단하고 임의 덮어쓰기 금지. 중간 API 오류 시 원복을 우선하고 실패하면 **즉시 BLOCKED·소유자에게 변경 잔존 위치만 보고**. 유료 추론호출/한도 도달 유도 테스트 **0**. 격리 프로젝트가 없거나 admin자격 미확인 시 **LIVE_WRITE_NOT_TESTED**, mock은 별도 표기.
- OpenAI project cap이 동작하더라도 조직 hard cap 지연과 다른 앱 몫·계속되는 결제 의무는 해결되지 않는다. 실계정 $165/$180 계획값은 요청으로 자동 적용하지 않는다.

### Render 컴퓨트·디스크

- Account `srv-db9j7ndg1s2s738ts8mg`, Gateway `srv-dapr62s9v7es739l8ejg`의 플랜·instance·디스크용량과 사용률을 **GET**(기존 승인범위); 서비스/디스크 상세·metrics API GET의 성공/권한 거절 구분.
- **디스크 `PATCH /v1/disks/{id}`는 용량 증가만 지원하고 감소 불가**. 실제 디스크 왕복 시험(증액→감액)은 불가능하므로 운영/격리 디스크 실제 PATCH를 금지. 공식 API 스키마 및 불가 이유를 결과로 명시. [Render 공식 디스크](https://render.com/docs/disks).
- 컴퓨트 plan의 `PATCH /v1/services/{id}` 및 deploy는 가용성/요금에 영향. 운영 서비스는 GET만; 이미 존재하는 **명확한 비운영·무과금 영향 서비스**와 안전한 중단창·복구/원복·소유자 권한이 모두 입증되지 않으면 실제 PATCH 금지. 실제 변경 없이 POST/PATCH 지원만으로 성공 처리 금지.
- Disk-attached 서비스는 단일 instance. 두 Render 디스크를 공동 승인 DB로 착각하지 않는다.

### Firebase/Google Cloud

- 프로젝트·Auth·RTDN/PubSub 등 **실제 사용 중인 서비스의 집계/쿼터/청구 상한을 승인된 read-only API로 확인**하고, Cloud Quotas preference와 Budgets alerts/spend cap의 차이 명시. Firebase Auth 가입자수/사용료와 API quota는 별도.
- 운영 quota·Billing budget을 write로 건드리지 않는다. 기존 무과금 격리 프로젝트와 권한이 명확하고 완전원복 가능하다는 증거가 없는 경우 Google quota write는 `NOT_TESTED`. Google spend-cap eligible 목록에 Firebase Auth/전체 Blaze가 포함된다고 추정 금지.

### 서비스 자체 승인 정원 API

- `PATCH /internal/operations/admission-policy`는 CAPACITY-10 기준 아직 **실제 제품에 없음**. 운영 API 호출로 500을 변경했다고 주장 금지.
- 최소 로컬 격리 fixture에서 **GET 500 → PATCH 501 → GET → PATCH 500 → GET**, `approved>limit` 감소 거부, `expectedRevision/changeId` 멱등, pending 공개 응답의 정원/순번 비노출을 검증한다. mock/fixture PASS는 실제 제품 API PASS와 분리 기록.

## 3. 실측에 따른 합리적 증감 제안 (운영 반영 금지)

- 500명 내부 목표는 유지하되 실제 승인자 수가 500을 넘을 경우 퇴출·기존권리 삭제·일괄축소 금지. Firebase UID count로 사용자 정원 자동 설정하지 말 것.
- `현재 legacy 승인 가능 계정 + 3회 매월 갱신 의무 + 구입권 미사용·예약된 credits + 최신 사용량/p95 + 서버 RAM/WAL/디스크`를 분리해 현재 cap/필요 cap **제안 전후 표**를 작성한다.
- 비용 계산은 CAPACITY-10의 `$0.03124/회`를 ESTIMATED로 보존, 정상/2x/3x·환율1400/1600·Play수수료15/30%·예비금·미사용 유료권 충당을 나눠 산정. 실제 구매건수만으로 미래 모든유료권의 동시사용·분기매출을 보장한다는 가정 금지.
- 500명 전체 무료 의무 1500회 및 미사용 유료권을 동시에 감당 못하면 500명 목표는 정책이나 실제 승인/공급가능 용량이 아닌 **상한 목표**로 표시. 월160,000원 예산 자동 확대/감액, 공급자 cap 자동 상향·새 판매 활성화 금지.
- 플랫폼별 `수동증액 가능/감액 가능/재배포 필요/실제 테스트됨/실운영 변경승인 별도` 판정과 다음 실행 우선순위 제공.

## 필수 인수·결과

1. `coordination/reports/RELEASE-004-PUBLIC-CAPACITY-11-RESULT.md`: 각 실제 GET·COUNT·WRITE·원복의 원천/시각/권한/상태·UNKNOWN 및 API 구현 여부, 현재 계정·상품별 구매·미사용 credits 집계, 현재 500명 정책 대비 여유/초과, 재무 최적 수용정원 **권고만**. 성공하지 않은 실제 테스트는 성공이라 쓰지 않음.
2. `coordination/reports/RELEASE-004-PUBLIC-CAPACITY-11-API-EVIDENCE.json`: 식별정보 없는 status/cap/rollback 결과(민감 응답 본문·키/URL query 토큰 제외).
3. `coordination/reports/RELEASE-004-PUBLIC-CAPACITY-11-COUNT-MATRIX.md`: Firebase Auth vs legacy 계정 vs 승인자 vs 구매건수/수량/미사용/환불 차이를 데이터 출처와 함께 분리.
4. `coordination/CURRENT.md`를 REVIEW로 갱신하고 제품·원격 SHA, 중단/HOLD 현황 유지. 새 제품 기능·운영 변경은 없어야 함.
5. 가능한 공식 SDK/GET 및 mock fixture 테스트와 `npm run workspace:check`·JSON/민감정보 검사. 실제 API 요청 횟수·실패·원복(특히 401/403) 정확히 보고. Android/Gradle/서명/Play/Render 배포/유료 AI/고객 데이터 export 없음.
6. APPROVED / VERIFIED / ESTIMATED / UNKNOWN / BLOCKED 구분. **읽기 또는 쓰기가 불가능하면 이유와 소유자의 최소 필요 조치**를 남기고 다른 보호 경계를 우회하지 말 것.

작업 완료시 REVIEW로 원격 push와 SHA 대조 후 종료. `RELEASE-004-PUBLIC-CAPACITY-12`는 **QUEUE/DRAFT**이며 11이 PASS되기 전 자동 착수 금지.
