# RELEASE-004-PUBLIC-COST-CLOSURE-08 — REVIEW

2026-11-08 KST. **PARTIAL / PUBLIC_COST_CLOSURE=false / PRODUCTION_NO_GO**.

공개 비용 방어의 후보 코드를 구현했다. 기존 Gateway의 독립 live 실행기 차단, PUBLIC 필수 예산, 서버 음성 측정, 전체 요청 토큰 검사 경계, 단일 예산 승인, 오래된 DB 거부, 신규 UID 가입 속도 제한이 합성 검증됐다. 그러나 **운영에서 모든 AI 호출의 동일 지출 상한이 강제된다는 완료 판정은 불가**하다. 독립 witness와 전체 요청 토큰 카운터의 실제 구현·배치가 없고 기존 앱의 M4A를 안전하게 해석할 서버 디코더도 없다. 기본 실행기는 PUBLIC 선택 시 비밀/DB 접근 전에 멈춘다.

## 기준과 제출

- 협업 기준 `5b12ee6dc19b211e05d073a52b78e96825c24a0a`; fetch 결과 local/remote 0/0, clean. CURRENT는 07 REVIEW였으며 이 채팅의 사용자 직접 08 지시로 진행했다. 임의 READY/TASK를 만들지 않았다.
- 부모 후보 `16fe37c423b44660510275ff342153cff76240be`. 별도 브랜치 **`codex/public-cost-closure-08`**, 구현 SHA **`4bd798f48c12eb11618cd30eef4a89793f208796`** ([후보 코드](https://github.com/guinevere-dk/just-speak/commit/4bd798f48c12eb11618cd30eef4a89793f208796)). 일반 push 및 원격 SHA 일치 확인. 기존 깨끗한 managed worktree를 재사용했으며 07 브랜치/커밋은 보존했다.
- [호출 경로·실제 Render·상품 대조](RELEASE-004-PUBLIC-COST-CLOSURE-08-ROUTES.md).
- [검증 및 파일 해시](RELEASE-004-PUBLIC-COST-CLOSURE-08-VALIDATION.json).
- 07 보고서, APK, 소스·키·캐시와 모든 이전 실패 증거는 보존. 출시/서명/Play/배포 권한으로 확대하지 않음.

## 1. 구현 결과

| 요구사항 | 실제 구현/검증 | 운영 판정 |
|---|---|---|
| 모든 호출 경로 열거 | 계정 ASR/Terra, 구 Gateway ASR/Terra/Luna, 관리자 Costs 읽기, 배포 밖 검증 도구 구분. Render 실제 live SHA 재조회 | READY(목록); 활성 env·키 공유 UNKNOWN |
| 단일 권한 | 구 runGateway live를 DB/키/listener 전에 차단. 계정 PUBLIC은 `FencedPublicCostAuthority` 필수, 고정 namespace, 일회용 전송 permit 없으면 provider fetch 불가 | BLOCKED(미배포/witness 미구현) |
| 음성/모델/토큰 상한 | PCM16 mono의 실제 샘플 수; 16/24/48kHz, 최대180초. 고정 모델, 전체 wire 입력 토큰과 출력1200, USD integer/BigInt 올림 계산 | PCM 합성 READY / 기존 M4A 및 실제 counter BLOCKED |
| PUBLIC fail-closed | 누락/손상 예산, 모드 오타, production의 CLOSED_TEST fallback, 정책 만료, 저평가 단가, 미지원 모델/도구/이전 응답 연결, 미측정·위조 envelope 거부 | READY(합성); 공개 활성화 아님 |
| 복구·재시작 | 공유 DB+독립 head 대조, 오래된 완전 DB 사본/다른 root/ACK 손실/미완료 witness 거부. 현재 DB 재개 시 pending/사용량 유지 | READY(합성); 실제 외부 내구성·프로세스 강제종료 미검증 |
| 3/33/12,900원 | PUBLIC 구독만, 테스트 구매 false, 횟수권/판매 활성화 충돌 거부. 원장 갱신·환불·중복 회귀 | 실제 catalog/잔액 전환 UNKNOWN/BLOCKED |
| 신규 UID 악용 | 신규 account INSERT 직전 공통 시간·일 카운터, 로그인 재사용은 제외. 기존 개인정보 외 새로운 식별자료 저장0 | READY(합성 완화); 동일인 판별 완결 아님 |

원본 v88 앱·서버 동결 커밋을 수정하지 않았다. 후보 변경은 서버 14파일과 새 합성 테스트 1파일이다. 앱 UI/상품/의존성/lockfile/workflow 변경 없음.

## 2. 비용·전송 경계

`publicCostEnvelope.ts`의 PCM 검사는 컨테이너 duration 필드를 신뢰하지 않는다. RIFF 전체 길이, fmt/data의 고정 위치·길이, PCM16/mono/sampleRate/blockAlign/byteRate 및 실제 데이터 샘플 수를 교차 검사한다. 추가 chunk·trailing bytes·잘린 파일·M4A/AAC는 거부한다. PUBLIC multipart parser도 서버 측 길이를 사용한다. 원본 앱이 보내는 M4A를 억지로 WAV로 이름만 바꾸어 통과시키지 않는다. 이번 WAV는 합성 입력이며 실제 사용자 녹음/재생 QA가 아니다.

생성은 system/user/schema를 포함한 **한 번 직렬화한 동일 wire 문자열**을 trusted `FullRequestTokenCounter`에 전달하고 바로 그 문자열을 전송한다. 클라이언트 token 숫자, 문자열 길이÷4, UTF-8 bytes를 정확한 토큰으로 취급하지 않는다. 해당 모델의 framing/schema까지 검증된 counter가 없으면 PUBLIC runtime은 준비되지 않는다. 공식 [token-counting API](https://developers.openai.com/api/docs/guides/token-counting)는 대안의 문서 근거일 뿐 이번 호출·키 접근·무료 여부 입증은0이다. 별도 계수 통신의 비용/정보전달 조건을 검토하지 않고 자동 추가하지 않았다.

단가 하한은 조회한 공식 USD 요율이다: [gpt-transcribe](https://developers.openai.com/api/docs/models/gpt-transcribe) $0.0045/분; [Terra](https://developers.openai.com/api/docs/models/gpt-5.6-terra) input$2/M·output$12/M, cache-write는 input1.25배. 후보는 입력 전체를 $2.5/M 이상, 출력 $12/M 이상으로 잡고 cached 할인0으로 계산한다. 272K 초과 입력은 거부하여 다른 장문 요율을 혼용하지 않는다. tariffEvidenceSha256은 **승인 근거 참조 필드**이며 문자열 형식 검증만으로 그 단가의 독립 증명/전자서명이 되는 것은 아니다. 실제 공급자 계약·승인된 유효 기간 확인이 필요하다.

- ASR 상한 = `ceil(검증된 샘플 길이/60초) × 분당micros`. 합성61초는9,000µUSD($0.009), 신고duration1ms로 줄일 수 없음.
- 생성 상한 = `ceil((전체 입력tokens × inputMicrosPerMillion + 1200 × outputMicrosPerMillion)/1,000,000)`. 합성 전체2,000 tokens이면19,400µUSD($0.0194).
- 실제 측정 객체는 WeakMap의 서버 생성 일회용 quote만 허용. budget이 승인하고 독립 head가 갱신된 뒤 생성된 permit을 provider가 소비해야 fetch 가능. 단순 callback 성공/JSON 위조로 전송하지 못함.
- 모든 fetch는 HTTPS 고정 OpenAI 경로, PUBLIC의 baseUrl override 금지, redirect error, 자동 재시도 없음. 이것은 OS egress 차단이나 공급자 전체 키 지출을 통제했다는 뜻이 아님.
- 성공 사용량이 예약액을 초과하거나 모델/단위 증거가 없으면 review/unknown HOLD. 실패/환불/탈퇴/재시도로 지출 예약을 반환하지 않는다. 실제 청구를 사후 취소할 수는 없으므로 공급자가 증명된 단위 계약을 지킨다는 운영 검증이 여전히 필요하다.

## 3. 단일 예산·DB 복구·가입 제한

기존 account budget은 요청 envelope의 승인된 보수적 최대액을 먼저 예약한다. 새 공통 authority는 서버 측 계산액을 일/월 및 pending 한도에 예약한다. 두 DB 사이 실패는 과예약을 남길 수 있고 보상 전송/환불로 비용 한도를 되살리지 않는다. 동일 금액의 중복 고객 차감은 기존 원장과 결과 journal이 막는다. PUBLIC route는 구형 budget 객체만으로도 실행되지 않도록 publicBound를 검사한다.

`FencedPublicCostAuthority`는 독립 저장 head와 `public-ai-gate.sqlite`의 control/periods/attempts 전체 논리 digest를 비교한다. 다른 root·복원된 과거 DB는 최신 head와 다르면 거부한다. 일/월 cap 등 거부 과정의 pause 변경도 head에 반영한다. witness 저장/ACK 실패 후에는 해당 인스턴스를 영구 poison하고 전송을 승인하지 않는다. pending은 TTL로 삭제/반환하지 않는다. 정상 완료는 slot만 해제하고 금액은 남긴다.

**독립 witness 구현은 미완료**다. 테스트의 메모리 Witness는 오직 합성이며 운영 어댑터/새 외부 자원을 생성하지 않았다. witness가 원본 DB와 같이 롤백되면 안전하지 않다. 현재 계약의 동기식 ACK 제약과 전체 상태 해시의 처리비용도 남아 있으므로 실제 원격 어댑터·고부하·복구 준비가 완료됐다고 보고하지 않는다. 공개 실행기에는 witness/counter를 자동 주입하는 코드를 추가하지 않았으며, env JSON만 넣어도 우회되지 않는다.

새 가입 제한은 시간·일 전체 카운터만 추가한다. Firebase가 검증한 새 UID의 account INSERT 직전 적용하고, 실패한 INSERT가 소비한 슬롯도 보수적으로 유지한다. 같은 계정 재로그인은 새 슬롯을 쓰지 않는다. 계정 삭제·새 UID는 전역 사용액이나 가입 카운터를 초기화하지 않는다. IP·장치 fingerprint·주민정보·새 개인정보 해시 수집은 없다. 공격자가 가입 슬롯을 소진해 가용성을 낮추는 문제와 동일인의 기간간 재가입은 별도 정책/용량 위험으로 남는다.

## 4. 검증 결과

최종 고유 회귀 **277 PASS / 0 FAIL**, 15 suites. 14 suites는 전체 묶음의 결과, 최종 authority 프로토콜 변경의 영향을 받는 `publicCostClosure.test.ts`는 별도 최종 실행38개를 사용한다. 중복 실행을 더하지 않는다. TypeScript **689파일/진단0**. 정확한 집계·파일별 SHA는 VALIDATION을 따른다.

명령은 기존 `coordination/reports/RELEASE-003-VALIDATE.cjs <CANDIDATE> <INSTALLED_PACKAGES> test <VALIDATION의 suite 목록>` 및 `typecheck`. canonical `npm run workspace:check`1.1.9/88·v82 ancestor 통과. 코드 diff whitespace/민감정보 검사를 수행했다. 실제 서버 배포·APK/AAB·dependency 설치는 없다.

중간 실패를 숨기지 않는다: 초기 TSC11진단은 생성자 추가 위치 오류를 수정했다. 첫 좁은 묶음91/92는 기존 config 오류코드 호환 문제를 수정했다. 다음 확장 묶음273/280 중 신규 ASR fixture1건은1MiB input 한도에61초 PCM을 넣은 테스트 구성 오류였고 실제 허용4MiB로 수정했다. 나머지 **배포 패키징6건은 `gatewayDeployment.test.ts`의 child build가 SYNTHETIC_EXTERNAL_IO_BLOCKED로 차단**됐다. 이를 PASS/skip으로 바꾸거나 가드를 해제하지 않았다. 해당6건은 **BLOCKED / 미검증**으로 별도 남기며 최종277개 집계에 포함하지 않는다. 실제 runGateway의 live 거부는 별도 in-process import 테스트로 검증했다.

외부 네트워크·일반 자식 프로세스 차단 harness, localhost 및 직접 fake fetch, 합성 Firebase identity·Publisher·SQLite·PCM을 사용했다. 예산의 restart/restore 시험은 SQLite 연결 재개 및 합성 snapshot 사본 시험이며 실제 운영 OS 강제 종료·외부 witness 장애복구가 아니다. 어떤 실제 고객 데이터·키·영수증도 테스트에 사용하지 않았다.

## 5. 남은 P0와 최소 다음 운영 검증

**최우선 P0: 단일 예산 권한의 운영용 독립 내구성/직렬화 구현이 없음.** 현재 서비스별 disk만으로는 오래된 복구나 별도 서비스 writer를 안전하게 판정할 수 없다. 가장 작은 다음 결정은 **기존 Gateway의 유료 egress를 폐쇄하고 계정 서버 한 곳만 writer로 유지하는 배치 및 그 disk와 독립된 최신 budget head 보관 위치·책임자·복구 권한을 확정**하는 것이다. 자원 생성/과금/배포를 여기서 승인한 것으로 취급하지 않는다.

그 결정 뒤 필요한 검증 범위:

1. 인증된 두 서비스의 **비밀 제외 설정**만 대조: live/mock, PUBLIC, 모델·project, 키는 존재/분리 여부, 기존 Gateway provider key 제거/egress 폐쇄 계획. 읽기 전용은 기존 승인 범위지만 현재 도구의 env 조회 부재·로그인 관문 때문에 UNKNOWN. 실제 변경은 별도 운영 승인.
2. 독립 witness의 단일 namespace·내구 ACK·동시 writer·분할/ACK 손실·오래된 DB 복원·witness 자체 복원 금지 시험. 필요하면 async 전송 경계 구현 후 재검증. 합성 adapter를 운영에 복사 금지.
3. M4A/AAC의 제한된 검증/디코드 경로와 완성된 Terra 요청의 정확한 token counter, 고정 모델·가격 증거를 구현·검증. 현재 앱 변경/PCM 재녹음 강요/잘못된 duration metadata 우회 금지. publicReservations 및 전체 state digest의 메모리·시간 증가도 규모 시험 필요.
4. Play의 `verory_monthly_33/monthly-33`, KRW12,900/P1M 실제 활성·지역/offer, 기존 횟수권 잔액·미종결 거래의 보존 전환 계획을 읽기 전용 검토. 기존 DB 존재 시 거부하는 guard를 삭제해서 전환하지 않음. 판매·실결제0 유지.
5. 위 조건을 검토한 뒤에만 별도 승인된 최소 비운영 통합 검증 및 배포 패키지/중단·복구 훈련. 실제 배포나 유료 호출은 이 보고서로 자동 승인되지 않음.

## 6. 보존 및 종료

앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, 기존 runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 원본 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf`, 07 후보 커밋은 변경하지 않았다. 신규 managed checkout/의존성 복사0; 기존 작업공간에08 후보 브랜치를 만들었다.

운영 DB/키 직접 접근·유료AI·실결제·APK/AAB·서명·설치·Play 게시·Render 배포·CI 실행 **모두0**. 기존 파일 삭제0. 테스트 자체가 생성한 이전 회귀용 임시 파일 정리는 해당 harness 범위이며 사용자 자료 정리가 아니다. 새 합성 보존 영역189개/198파일은5,156,864bytes이고 변경된15개 파일 전체 크기는227,268bytes(순증가량 아님)다. 직전 동일 범위 측정이 없어 증감 비교 불가. 새 공식 보고서·합성 증거는 C등급 보존; 변경 파일/이번 TASK temp의 metadata만 측정하고 기존 대용량 캐시를 스캔하지 않았다.

**AAB_READY=false, PRODUCTION_NO_GO**, signed AAB0/1·별도 graph0/1 보존. TASK-026/028·Track B HOLD. CURRENT는08 REVIEW, ChatGPT 검토 대기. 일반 push/remote SHA 확인 후 중단하며 다음 TASK를 자동 발행하지 않는다.
