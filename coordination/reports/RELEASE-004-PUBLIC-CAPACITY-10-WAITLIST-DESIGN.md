# CAPACITY-10 — 비공개 승인 정원·대기 설계 / REVIEW

**설계/합성prototype만 존재, 제품미구현.** 내부500명은 서비스승인계정 수이며 Firebase UID수·사람 수가 아니다. 클라이언트bundle·공개API·응답/헤더/알림·공개설정에 정원/현재인원/잔여자리/순번/증원수량을싣지 않는다. 기존승인자·구매권 보호가신규정원보다먼저다.

## 단일 권한과 승인 transaction

Firebase verifyIdToken(raw,true)의서명/issuer/aud/revoked/email_verified 검증 → 기존계정/이전권리연결 → 서버membership확인 → 서비스승인자만 월무료원장/enroll·AI·새구매화면진입 순서다. 로그인자체는pending상태에서도가능하되 무료지급·AI예약·신규구매 grant는금지한다. Firebase Auth계정은유료권리여부를대신하지않는다.

단일account서버의영속SQLite에 `admission_policy(revision,approved_limit,approval_id,paused)`와`memberships(uid_hash UNIQUE,state,internal_sequence,created,approved,rights_reference)`를두는최소설계다. 실제DB생성없음. 불변UID의서버HMAC참조를쓰고 원시email/기기fingerprint를새로모으지않는다. 내부sequence는공정한순서/감사에만쓴다.

`BEGIN IMMEDIATE` 안에서 기존state조회 → 기존active면유지 → 기존paid/migrated권리는검증된권리참조로복구 → 현재정책revision/복원HOLD확인 → active수와정원대조 → active또는pending INSERT → commit. count와INSERT를분리하지않고 uid UNIQUE·changeId UNIQUE로재시도멱등성을보장한다. 유효한기존권리복구로500을넘는경우 기존사용자를퇴출하지않고 신규승인을멈춘뒤소유자가재계산한다.

Gateway와Account가각각자기DB에서500을승인하면총정원이깨진다. Gateway는이권한서비스를호출하거나해당신규경로를닫아야한다. 별도Render disk끼리SQLite파일을복사·공유한다는해법은금지한다. 단일권한접근실패시신규승인fail-closed,기존paid조회/권리복구는보존경로로유지한다.

합성fixture는 **동일새SQLite를공유하는두Worker HTTP서버**에499개seed를넣고2/10/100동시요청을보냈다. 신규active는항상1·총500,동일UID양서버재신청·DBreopen후500·사용자응답은state한필드임을assert했다. 이는후보transaction패턴의증거이며 **현재제품통합·모든원장원자성·원격두disk안전성의증거가아니다.** [재현코드](RELEASE-004-PUBLIC-CAPACITY-10-SYNTHETIC.cjs), [결과](RELEASE-004-PUBLIC-CAPACITY-10-SYNTHETIC-RESULT.json).

## 사용자표현·결제·복구

- pending응답은 `{state:'pending'}`와 “현재 신규 이용 등록을 순차적으로 진행하고 있습니다.”만. 순번/정원/신청자수/대기기간을보내지않는다. pending은일관된status를쓰고capacity별에러코드·RateLimit-Remaining·버전설정에수치를넣지않는다. 클라이언트카운터계산도금지한다.
- 기존active,paid,migrated는새UID재로그인을새좌석으로세지않는다. 정체성연결검증실패는권리를삭제하지않고복구검토상태로보존한다. 운영기존승인자수는DB미조회로UNKNOWN.
- checkout intent전membership+현재공급능력검사. RTDN/restore는구매증빙/account binding/멱등grant를보존해야하며pending이라는이유로이미결제된영수증을버리지않는다. checkout승인과Play결제사이race는발생가능하므로intent lease/권리보존·운영자대사/환불정책이P0다. 새판매는공급기금없으면닫되기존잔액은만료시키지않는다.
- 코칭은reserve→단계journal→정상결과commit후완료차감. 실패/미전송release와unknown보류를기존ledger대로유지한다. 월무료3회는UTC가입기념일경계,구매5/15/30은기간없음. 새로운API가무료를재지급하거나실패고객횟수환급을이유로공급자비용cap을되살리면안된다.
- 재시작시admission/AI모두신규변경HOLD. 오래된snapshot의active수만으로재개하지않는다. 최신독립승인감사·paid증빙/미정산·공급자지출과대조후수동재개. DB/감사모두과거이면정원초과나무료재지급탐지가불가능하므로HOLD유지. 이번시험은정상close/reopen만실행했고실제crash/oldrestore는설계상미검증이다.
- 대기통지는**앱내로그인후상태재조회만**우선. 이메일보장을하지않는다. optional이메일알림은후속동의·목적/기간(제안신청종료후30일)·암호화·철회/삭제·전송outbox멱등성까지검토한후에만도입한다. 지금email수집/발송0. pendingUID정보도개인정보로취급해보존기간·폐기정책소유자승인이필요하다.

## 수동 증원·공정성

내부관리자API초안 `PATCH /internal/operations/admission-policy`는일반사용자라우트와분리한다. 서버검증admin identity,최근MFA,승인권한과실행권한분리,changeId/expectedRevision,예산·미사용권충당·compute/disk검증참조·증원목적을필수로한다. 기존admin관제자격재사용여부검토후구현하며숨긴URL만으로보안처리하지않는다. audit/outbox와정책을같은transaction으로저장,사용자API에는정책값미노출. 이번엔구현/호출없음.

소유자승인뒤내부신청시각+tie-breaksequence로pending을순차전환하되약관위반검토등예외는감사기록을남긴다. active확정후에만알림outbox1건생성,재전송은같은receipt ID사용. 전송실패로승인을반복하거나허위승인메일을보내지않는다. 증원수량은어떤알림에도넣지않는다. 승인상태자체의관측으로부터간접추론가능성을완전히제거했다고주장하지는않는다.

비용80%알림→신규신청pending/신규paid판매보류→미사용paid공급기금·현재작업확인→상한직전신규AIdispatch중단 순서다. 확정된유료권리는보존하고지연/장애안내·CS/환불경로를제공한다. 공급자cap오류를우회할다른키·서버자동전환금지. 상한이월초풀려도수동HOLD는자동해제하지않는다.

## 다중 이메일 악용

Firebase UID는사람아니다. 실제코드는Firebase유효성/취소확인·설치token·PlayIntegrity검증경계를갖지만실제적용env는UNKNOWN. App Check/deviceRecall이활성이라는근거는찾지못했으며없다고전플랫폼을단정하지않는다. 설치ID는재설치/공유기기와사람구별을보장하지않는다.

| 대안 | 효용 | 오탐·조건·위험 |
|---|---|---|
| 신규UID 시간/일·무료AI 총비용 제한 |07/08가입counter·비용gate재사용,공통예산남용억제|공격자가슬롯소진해정상가입대기시킬수있음.경보/수동검토 필요|
| 동일기기반복신호 |서버검증Integrity/install신호를보조로사용|가족공유·중고기기오탐,재설치우회.자동영구차단/새fingerprint수집금지|
| deviceRecall |재설치/리셋뒤에도3bits의남용상태확인가능|[공식beta](https://developer.android.com/google/play/integrity/device-recall).beta승인·Playlicensed·최신Play필요,에뮬레이터불가.개발자계정앱들간bits공유·전파지연,개인추적금지.현재승인/사용UNKNOWN,활성화0|
| 위험시단계적휴대전화확인 |중복획득비용증가가능|사람1명보증아님·개인정보/SMS비용·접근성.기본수집안함,별도검토필요|

후속인수시험은동시승인,auth/pending순서,기존paid재진입,결제race,oldrestore/HOLD,중복RTDN/알림,공개body/header/bundle누출을같이포함해야한다. 새정원설정이나기존회원삭제로이번설계를실행하지않았다.
