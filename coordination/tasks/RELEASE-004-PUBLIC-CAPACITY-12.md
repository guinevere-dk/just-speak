# RELEASE-004-PUBLIC-CAPACITY-12 — 단일 가입 승인·비공개 대기열·관리자 정원 API 실제 제품 통합

- 작성: ChatGPT / 2026-11-09 KST
- 상태: **READY — Codex 실행 대기**. ChatGPT가 11의 제한적 PASS를 검토·기록하고 후속 작업으로 활성화함.
- 권장 모델·추론: **GPT-6 Astra / High** (보안·권리원장 동시성 설계가 필요한 작업, 필수 전환은 아님).
- 대상: `codex/isolated-learning-transfer`; CAPACITY-11 최종 원격 SHA `1d323ca5e0a85685d0be2515f6f1c6c73b96a392` 및 [ChatGPT 검토](../reports/RELEASE-004-PUBLIC-CAPACITY-11-CHATGPT-REVIEW.md)를 입력으로 사용한다. 공급자 실제 API GET·WRITE/원복은 **미검증**.
- 공개 출시 계속 **PRODUCTION_NO_GO / AAB_READY=false**, 서명 AAB·Gradle 그래프 0/1, TASK-026/028·Track B HOLD.

## 목표

11의 **실측 집계(UNKNOWN이면 명시)**와 CAPACITY-10 설계를 바탕으로, 운영과 분리된 제품 후보에 처음으로 "서비스 이용 승인 500명"과 "신규 이용 등록 대기" 기능을 **서버 authoritative 단일 상태**로 구현하고, **관리자 전용 정원 GET/PATCH**의 증액·감액·원복을 로컬/격리 환경에서 인수한다. 실제 운영 정책을 변경하거나 등록자를 퇴출하지 않는다.

사업 규칙: 기존 사용자의 유효권리와 비구독 **5회 ₩2,900 / 15회 ₩6,900 / 30회 ₩11,900**, 월 무료 **3회**·유효기간 없음. 과거 `monthly-33` 구독은 INACTIVE, 과거 만료 이력만 보존. 500명·현재 가입자수·대기순번·증원인원은 **앱/웹/공개 응답·헤더/번들·알림에 노출하지 않는다**.

## 활성화 조건

1. 11의 실제 집계·스키마·기존 paid 권리/레거시 사용자 수 및 UI/API 접근 증거를 읽고, 11에서 UNKNOWN인 것은 실제 UNKNOWN인 채로 테스트 사례 보강. 운영 Account 행 5개·5회권 원장 1건/유료잔액 5회를 각각 분리하고, 가입 승인자 총수·Play 정산은 UNKNOWN으로 취급한다. 운영 DB·PII 재조회, 증원·배포를 임의로 재개하지 않는다.
2. 11은 **조사·읽기·합성 범위에서만 PASS**로 종료되었다. 따라서 본 지시서의 **독립 후보 구현은 READY**다. 공급자 Admin REST 실 GET·WRITE/원복이나 운영 한도 변경이 성공했다는 의미가 아니며, 이들 검증은 계속 BLOCKED/NOT_TESTED로 보존한다.
3. branch/worktree와 원본 앱·서명·DB·증거/캐시를 보존하고, 실제 배포가 아닌 독립 임시 테스트 DB만 사용한다.

## 수정 가능 후보(착수 전 실제 코드 경로 확인)

- Account 서버 인증/계정원장 및 새 `membership/admissionPolicy` 저장·migration(기존 고객권리 보존), 서버 내부 admin controller/route, 새 pending 상태, 필요한 Gateway/클라이언트 상태 분기.
- 기존 credit-packs ledger·RTDN grant/환불/재로그인·보류 작업 경로에 최소 membership gate 추가. **결제 후 pending 처리 금지**와 권리복구 우선.
- 비용 guard는 정확한 경계만 연결하며, 현재 08 후보의 `PUBLIC subscription/credit-pack sales off` 충돌을 막는 **비구독 5/15/30회 분기**를 계획·검증한다. 저위험 구조로 끝나지 않는 FFmpeg/전체 토큰/공급자 cap·독립 Gateway 경로는 별도 P0로 명시, 임의로 fail-open하지 않는다.
- 실제 코드/DB 스키마의 권리/승인 사용자 정의가 예상과 다르면 강제 이관하지 말고 보존한 채 REWORK/BLOCKED.

## 서버 불변 동작

1. `Firebase sign-in`과 `SERVICE_APPROVED` 별도. 서버만 정원 정책 소유, `BEGIN IMMEDIATE` 등의 **일관된 트랜잭션 + UNIQUE**로 count·approve 함께 확정. 계정/Gateway 각각 로컬 DB 승인 금지. 최신 권한writer 실패 시 신규 admission **fail-closed**.
2. 기존 승인·유료이용·이관 계정의 재로그인/권리복구 우선, seat 재차감 없음. 500보다 기존권리 보유자가 많으면 퇴출하지 않고 신규승인 중단 및 운영자 검토. 다중 이메일/UID로 '1사람 1좌석' 입증했다고 주장 금지.
3. `PENDING` 사용자는 월 무료3회 지급·AI reserve·새 구매 checkout intent 이전에 차단. 구매→RTDN→권리복구 사이 race에서 유효한 기존 구매를 잃지 않도록 처리. 사용자가 취소·환불하지 않은 유효 paid credits를 줄이거나 만료시키지 않음.
4. 사용자 응답·상태 문구는 일반적인 "현재 신규 이용 등록을 순차적으로 진행하고 있습니다."만. 내부 정원/가입자/대기 순번/남은 자리·가격 기반 증원량은 공개 인터페이스에 없음; 서버 로그에 PII/운영 숫자 노출 제한.
5. **Admin API** `GET /internal/operations/admission-policy`(권한 있는 운영자에게만 현황), `PATCH`(최근 인증·적절한 RBAC·expectedRevision·changeId·감사기록·수동 승인 증거 필요) 구현. 500→501→500 증감·원복은 **격리 DB**에서만. 실제 `approved>newLimit` 요청 거부(409), 유료잔액/기존계정 보존. 비용·예비금·영속 budget·동시처리 검증 증거가 없으면 운영증원은 거부.
6. 주문 결제/재시도/중복 RTDN 및 free 3회 갱신은 기존 완료 차감/멱등 규칙대로 유지. 관리자 축소 시 기존 구매자 강제퇴출·기구매권 차감 금지. 오래된 DB/백업의 불확실성을 감지하면 신규 승인·판매에 HOLD, 관리자 수동 복구 관문 필요.
7. 11에서는 OpenAI cap Admin API의 실제 GET·POST/원복을 **한 번도 실증하지 못했다**. 그러므로 이번 정원 PATCH가 공급자/Render/Firebase/Google Cloud 설정을 자동 변경하거나 자동 동기화하지 않도록 한다. 제공자 상한의 실증 없이 전체 시스템이 자동 증설 가능하다고 주장하지 않는다. 매출 발생에 따른 무감사 자동 증원도 금지.

## 11 검토에 따른 추가 안전 불변 조건

- 운영 Account 원장 5개·Firebase 월 활성 6은 **고유 사용자 수·기존 승인 좌석 수와 다르다**. 기존 승인/유료/이관자를 단순 UID 수·활성 세션 수로 역산해 마이그레이션하지 않는다. 검증되지 않은 권리 이관은 fail-closed(신규 승인과 신규 판매만 중단) 처리하고 기존 잔액 조회/복구 경로는 보존한다.
- 기존 구독(`monthly-33`)은 더 이상 판매 정책이 아니다. 활성 상품은 월 무료 3회와 비구독 5/15/30회권이다. 새 가입자가 pending인 동안 결제 의도를 생성하지 못하게 하되, 이미 지급된 미사용 5회권 1건 등의 권리가 소멸하지 않게 한다.
- 서버 코드 기반이 별도 08 후보 SHA에만 존재하고 현재 브랜치와 안전하게 결합할 수 없으면 무단 merge/cherry-pick으로 대체하지 말고 보고한다. 확인한 제품 후보 경로·기존 권한 writer·Gateway의 과금 우회 경로를 명시하고, 구조적 단일 writer 불가능 시 결과를 PARTIAL/BLOCKED로 제한한다.
- 500명은 내부 목표이며 비용 추정상 16만 원/조직 $15가 500명 공급을 보장하지 않는다. 정원 구현 완료와 **운영 활성화 가능**은 별도의 판정이다.

## 인수 테스트(격리 합성·원본 보존)

- 499명 → 동시2/10/100 UID 승인 시 총500 이하, 같은UID 반복·두 서버 같은 승인writer 접근·프로세스 재기동 후 멱등.
- 500명 경계의 신규 pending, 기존 active 재진입, 미사용권 5/15/30 구매자/이관 사용자 재진입·구매권 보존. `500` 등 내부 숫자가 UI/API(body/header/error/버전·번들)에 없는지 부정 테스트.
- `GET/PATCH`에서 관리자/일반사용자 401/403, revision conflict 409, changeId 재전송 멱등, 승인 수 이하 축소 거부, 500↔501 정상 round-trip. 변경/감사 이벤트 원자성 및 재시작 HOLD.
- Play checkout race·RTDN 중복/환불·미완료 AI reserve와 stale snapshot 복구 시 권리·재원 동시성 (실제 결제·AI 호출 없이 fixture).
- 08 PUBLIC 비용 gate와 10 판매 정책 충돌 재발 검증; 다른 서비스 Gateway 독립 AI 경로가 승인검사 없이 과금되는 경우 공개 불허.
- 최소 필요한 테스트·타입검사만 수행. 실제 앱 빌드·서명·디바이스 설치·Play·Render/Firebase 프로덕션 배포·실AI/결제·새 클라우드 유료 리소스 금지.

## 산출물 / 종료

- 실제 후보 변경과 재현 가능한 합성 테스트(전체 변경 diff·SHA).
- `coordination/reports/RELEASE-004-PUBLIC-CAPACITY-12-RESULT.md`: 11 실측과의 대조, 정책/원장/관리 API 통합, 검증 근거·미해결 P0·보호 데이터 및 NO_GO.
- `coordination/CURRENT.md` REVIEW로 제출, 원격 SHA 일치 확인.
- 작업 종료 뒤에도 생산 설정/고객 DB·OpenAI/Render 한도는 변경하지 않는다. 기존 HOLD 유지, 다음 작업 자동 착수 금지.

### 선행 근거

- `coordination/reports/RELEASE-004-PUBLIC-CAPACITY-11-CHATGPT-REVIEW.md`
- `coordination/reports/RELEASE-004-PUBLIC-CAPACITY-11-RESULT.md`
- `coordination/reports/RELEASE-004-PUBLIC-CAPACITY-11-COUNT-MATRIX.md`
- `coordination/reports/RELEASE-004-PUBLIC-CAPACITY-11-API-EVIDENCE.json`
- `coordination/reports/RELEASE-004-PUBLIC-CAPACITY-10-CHATGPT-REVIEW.md`
- `coordination/reports/RELEASE-004-PUBLIC-CAPACITY-10-WAITLIST-DESIGN.md`
- `coordination/reports/RELEASE-004-PUBLIC-CAPACITY-10-API-MATRIX.md`
- `coordination/tasks/RELEASE-004-PUBLIC-CAPACITY-11.md`
