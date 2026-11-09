# RELEASE-004-PUBLIC-CAPACITY-13 — admission × PUBLIC 비용 선예약 안전 통합 (격리 후보)

- 발행: **ChatGPT / 2026-11-09 KST**
- 상태: **READY — Codex 실행 가능**. 완료 시 반드시 **REVIEW로 제출·중단**, Codex 자체 PASS/다음 TASK 자동 진행 금지.
- 권장 모델·추론: **GPT-6 Astra / High**. 원장 동시성·과금 보존·비용 guard 병합 판단이 필요하므로 이 작업에는 Astra가 적합하다. 실제 사용 모델/추론은 보고서에서 구분.
- 브랜치: `codex/isolated-learning-transfer`; ChatGPT 검토 `4f4fad09630329597f8e9a98a7e2d30c38f42283` 이후 최신 원격 HEAD를 **clean / ff-only**로 확인해 시작. 구현 시작 전에 `coordination/CURRENT.md`가 CAPACITY-13 READY인지 확인.
- 근거: [CAPACITY-12 REWORK ChatGPT PASS](../reports/RELEASE-004-PUBLIC-CAPACITY-12-REWORK-CHATGPT-REVIEW.md), [CAPACITY-12 구현 RESULT](../reports/RELEASE-004-PUBLIC-CAPACITY-12-RESULT.md), `02c2a12517c3306aba729cc696dc8c638556ee40`, 08 참고 후보 `e040fe2240a8167e478e4b2b7ac23bcada154d6b`의 `docs/PUBLIC_COST_MINIMUM.md`.
- 출시 판정은 여전히 **`PRODUCTION_NO_GO / AAB_READY=false / PUBLIC_COST_CLOSURE=false`**. 입구 연결·운영 API·실사용 테스트를 허용하는 지시서가 아니다.

## 목표와 선행 교정

**현 협업 코드의 single admission ledger와 기존 유료권/삭제/복구/maintenance 계약을 유지하면서, 08의 핵심 비용 보호를 Account 서버의 AI 호출 전 경계에 통합하는 것**이 이번 목표다. 소스 읽기·계약표만 쓰고 멈추는 것이 아니라 **비운영 경로에서 실제 비용 권한 코드 연결 + 합성 HTTP/원장 시험**을 제출한다.

가장 중요한 계약 교정: **현재 확정 상품은 무료 월 3회, 무기한·비구독 5회 ₩2,900 / 15회 ₩6,900 / 30회 ₩11,900 횟수권**이다. 과거 `monthly-33` 월33회 구독/₩12,900·총33회·기존 beta 정책을 PUBLIC으로 되살리지 말 것. 08 후보 문서/코드에 구독 전제가 남아 있으면 현재 상품 계약에 맞게 재설계하며, 충돌 코드를 그대로 이식하지 않는다. 실제 Play 상품·가격 변경/판매 활성화는 이번에 금지.

**500명은 가입 admission의 내부 상한일 뿐 공급자 호출 예산이 아니다.** 현재 조직 OpenAI 월 **$15 enforced**는 관측됐으나 앱 전용 project cap/key 및 실제 사용·Admin API WRITE는 입증되지 않았다. $15만으로 500명 AI 공급 가능하다고 간주하지 말 것.

## 실행 순서와 수정 범위

### A. 충돌 계약을 구체적으로 고정하고 바로 구현

1. `08` 후보와 현 협업의 코드 기준으로 **보호 경계 대응표**를 작성한다: a) Account AI의 권한/무료3/유료5·15·30/reservation, b) admission PENDING과 기존 paid rescue, c) Play verify/RTDN/refund/삭제 tombstone, d) maintenance quiescence/복구, e) 구 Gateway 독립 live provider 경로, f) 비용 원장의 소유자·restart HOLD. 실제 파일/함수와 충돌 원인을 기입하고 검증 보고서에 남긴다.
2. **실제 수정 기준은 현 협업**이다. 08 전체 merge/cherry-pick/파일 통째 덮기·08의 구 상품 정책 복원 금지. 필요한 비용 기능을 소규모 수동/선별 반영하고 기존 안전 guard를 지우지 않는다. 신규 서비스·외부 authority·클라우드 자원은 만들지 않는다.
3. admission 생성자의 `NODE_ENV=test` 및 기존 런타임 기본 OFF, 배포 파일/원본 앱은 그대로 둔다. 합성 Account 서버에만 명시적으로 비용 authority를 주입한다. 공개 응답은 정원·승인자 수·미사용 유료 횟수·공급자 잔여예산을 노출하지 않는다.

### B. 단일 AI 비용 선예약 권한 구현 (후보)

1. **Account 서버의 AI dispatch 이전**에 서버가 확인한 (인증·admission·고객 권리/기존 예약·검증된 입력 상한) 계약과 영속 비용 예산의 **원자적 선예약**을 묶는다. 예산을 실제 provider 호출 후에 검사하는 구조 금지. 같은 `job/request id` 재전송으로 예산/고객 차감이 두 번 일어나면 실패다.
2. 비용 권한은 **한 SQLite writer/한 계정 서비스 소유권**을 기준으로 설계한다. 여러 독립 서버/DB를 전역 원자적 예산이라고 주장하지 않는다. 저장소가 이미 제공하는 비용/불확실 호출 모델을 우선 재사용하고, 충돌/미완료 결과는 낙관적으로 예약액을 반환하지 않는다.
3. 입력 비용이 불확실하면 **새 AI dispatch 0회**. 검증되지 않은 M4A duration/클라이언트 길이값·글자/4 추정·잘린 `-t` 출력, schema/output 누락 토큰으로 저렴한 비용을 산정하지 않는다. 실 공급자 token-count API 및 신뢰된 FFmpeg OS 격리가 아직 없으면 이번에는 **격리 합성 검증값만 사용**, 운영 live는 명시적으로 계속 차단. 외부 API 실제 유료 호출은 0회.
4. 일/월 예산·요청별 최대 비용과 동시성은 작은 합성 fixture에서 검증한다. 임의 환경변수/복원된 DB의 `OPEN`만으로 AI가 재개되지 않아야 한다. **매 프로세스 시작 CLOSED/HOLD**, 새로운 generation/nonce와 신뢰된 운영자 승인 없이는 재개 불가; 예산 원장 누락·손상·stale 복원·미정산·알 수 없는 공급자 결과/한도 오류 시 보수적으로 HOLD. 이번 시험의 수동 승인자는 fake operator이며 운영 권한은 불허.
5. 취소/환불/삭제·기존 미사용 5/15/30회권은 비용 원장을 재계산하거나 고객 권리를 삭제해서 해결하지 않는다. 이미 예약된 AI 결과 조회/정산·기구매 Play verify/RTDN 복구는 유지하되, 재시작 뒤 **새 호출**은 HOLD한다.
6. 비용 승인 전 **구 Gateway 독립 provider 호출/별도 예산 우회**가 가능한 경로를 찾아 fail-closed시킨다. 기존 인증된 beta/내부 가짜 upstream 시험까지 무차별 삭제하지 말고 PUBLIC live 경로만 보수적으로 격리. 계정 서버의 값이 없는 Gateway를 PUBLIC 대체 공급자로 쓰지 않는다.
7. 새 비용 API를 웹이나 앱에 공개하거나 실 관리자 수정 API를 활성화하지 않는다. 단일 authoritative budget에 정책값을 주입할 때 **공급자 project/org hard cap은 실제 구성·계정 귀속이 검증된 경우에만 개별 증거로 표시**한다. 이 작업에서 OpenAI 관리자 Admin API 조회/변경은 하지 않는다.

### C. 인수 시험 — 합성만, 제품 변경 증거 포함

- **비용**: 허용 1회 → 저장된 예산·권리 선예약 → fake upstream 1회, 거의 한도 도달 상태에서 새 호출 0회, 동시10/100의 총 예약 예산 초과 0, 같은 id 재전송과 결과/timeout/unknown/refund에서 과금·권리원장 불일치 방어.
- **가입**: 499→500 및 초과 PENDING이 새 무료 지급/AI/checkout를 못 하는지; 기존 `SERVICE_APPROVED`/verified paid 및 기예약 결과 복구는 cap·HOLD에서 보존되는지.
- **상품**: 무료3·비구독 5/15/30 분기, 과거 monthly-33 비활성, RTDN 중복·환불·미등록 구매 복구, Play checkout이 아직 앱에 연결되지 않았음을 결과의 P0로 표시.
- **재시작/복구**: 예산/approval storage stale·DB 복원·중복 writer·generation nonce·감사 rollback·maintenance drain에서 신규 AI provider dispatch 0회, 기존 고객 권리는 그대로.
- **우회**: Account API를 건너뛴 Gateway AI live/구 상품/추가 key 경로가 비용 제한을 우회하지 못함을 **실제 소스 진입점 별 부정 테스트**. 필수 구성이 없는 live 호출은 서버 시작 시 거부되거나 호출 전 명확히 차단.
- **비밀·개인정보**: 가짜 account/token만 사용; 로그/에러/응답에 API 키·녹음·지문·민감 토큰·내부 정원·예산 세부 미노출.
- 최종 테스트 결과는 **정확한 suite별 PASS/FAIL/제외·중단 이력**을 제공한다. TypeScript noEmit, workspace check, diff --check, 기존 `CAPACITY-12` admission/credit-pack/recovery/deletion/maintenance/AI settlement 회귀를 실행하되, 테스트 수를 무조건 늘리는 것보다 실제 경계 통과를 증명한다. 실 동시 멀티호스트를 합성 loopback으로 대체했다는 사실 명시.

## 중단 조건과 예외 처리

- 작업 A의 충돌 대응표를 작성했으면 **비용 권한 단일 writer 연결(B)을 실제로 시도**한다. 이전 CAPACITY-12처럼 08의 통합 차이만 이유로 제품 구현0인 BLOCKED로 끝내지 않는다.
- 다만 기존 paid/삭제/RTDN/maintenance 보호를 침해하거나 시스템이 실제로 2개의 독립 writable cost ledger를 필요로 한다는 증거가 나오면 **fail-closed에서 중단**한다. 구체 파일/함수, 최소 수정 대안과 현재 보호 증거를 보고하고 광범위한 리팩터링은 승인 없이 진행하지 않는다.
- 운영 RBAC·legacy admission migration·실 Play checkout 화면·신뢰 FFmpeg M4A 검증·공식 Terra input token 계수·실 provider project cap/키 분리·배포 환경의 단일 process 증빙은 이번 합성 비용 연결의 **실제 운영 P0 후속**이다. 거짓 PASS 처리하면 안 된다.

## 절대 금지 / 종료 계약

- 운영 DB/고객자료·키 내용 접근 또는 변경, 실제 OpenAI 유료 호출/관리자 cap WRITE, Play 결제·정산·상품 설정, Render/Firebase/Cloud 배포·실 운영 env 변경, 안드로이드 실제 빌드·서명·AAB·기기 설치/사용, 외부 권리 migration **전부 금지**.
- 기존 앱88 원본/runner/QA/서명키/캐시·08 원본 후보·실패 증거를 보존한다. 협업 clean/ff-only 범위에서 필수 소스·테스트·보고서만 수정. 쓰레기 파일/원본 삭제나 광범위한 저장공간 정리 금지.
- 기존 **signed AAB 0/1, release graph 0/1, TASK-026/028, Track B HOLD**를 계속 유지한다. 출시 금지.
- 산출: `coordination/reports/RELEASE-004-PUBLIC-CAPACITY-13-RESULT.md`(계약 대응표·변경 경계·정확한 테스트/이력·후속 P0·보존 SHA), 필요시 합성 fixture/검증 JSON, `coordination/CURRENT.md`를 **CAPACITY-13 / REVIEW**로 갱신. 원격 SHA 일치 확인 후 중단하며 임의 CAPACITY-14 발행/시작 금지.

**인수 의미: 합성 비용 연결이 PASS여도 PUBLIC 판매/AI/입장 기능을 켜거나 출시하는 권한은 발생하지 않는다.**
