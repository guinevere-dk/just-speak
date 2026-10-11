# VERORY 버전·계정·구독 로컬 통합 — 2026-10-11

## 결과와 정확한 범위

버전 표시 수정과 기존 계정/구독 구현의 로컬 통합을 완료했다. 계정별 후보 이용 횟수 원장과 실제 localhost HTTP Gateway 통합 테스트를 추가했다. **계정·결제 출시 활성화, 새 APK 설치, 실제 로그인/결제, 계정 AI 요청 차감 연결, LIVE 배포는 완료하지 않았다.** 기본 비활성 게이트는 유지한다.

작업 위치는 독립 canonical clone `C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak`, 브랜치는 `codex/account-subscription-integration`이다. 기준 telemetry HEAD는 `7fb7de1986dcbdd978e8c3ca2e273c826861883c`이며 기존 통합 branch `origin/p6-native-integration-gated-20261004`의 `d5e3e564`를 로컬로 통합했다. 원격 push/merge/Play 게시를 수행하지 않았다.

기존 worktree 읽기가 접근 거절되어 재시도하지 않고 별도 clone을 사용했다. `Documents/ChatGPT/just-speak`와 기존 worktree, 실제 사용자 DB/녹음/단어장은 열거나 수정하지 않았다. 연결 종료 중 손상된 이 checkout의 세 파일은 손상본과 Git stage를 ignored recovery 디렉터리에 보존하고 정확한 HEAD/index에서 복구했다. 기존 계정삭제/보존 접근 제한은 재시도하지 않았다.

## 기존 구현 재사용

| 기존 작업 | 재사용 내용 |
|---|---|
| [PR #3](https://github.com/guinevere-dk/just-speak/pull/3) | 서버 소유 commerce identity, SQLite 원장·결과 영수증 기반 |
| [PR #4](https://github.com/guinevere-dk/just-speak/pull/4) | Firebase 기존 계정 로그인, guest/account local vault 및 note/audio scope |
| [PR #5](https://github.com/guinevere-dk/just-speak/pull/5) | Google Play 서버 검증·구매 복원·acknowledgement, 결제 UI/native module |
| [PR #6](https://github.com/guinevere-dk/just-speak/pull/6) | 게이트된 native/App 통합 및 합성 테스트 수리 |

telemetry 쪽 신규 모델·프롬프트·비용 계측을 보존하고 Gateway import 충돌만 양쪽 기능을 포함하도록 해결했다. Firebase Android 공개 config를 외부에서 주입하는 기존 검증 스크립트, 삭제된 Firebase 자동 초기화 provider, release 서명 guard를 유지한다. 기존 문서의 과거 테스트 수치는 이번 검증 결과로 읽으면 안 된다.

## 이번 구현

- `AppBuildInfoModule.kt`에서 실제 Android `BuildConfig.VERSION_NAME`/`VERSION_CODE`를 제공한다. 설정 표시와 quality metadata는 동일한 `getAppBuildInfo()`를 사용한다. JS가 더 최신이어도 설치 native 버전을 우선한다. native가 없을 때만 source fallback을 사용한다. source/app.json/Gradle은 `24 / 1.0.0-beta.5-play.12`로 일치한다.
- `AccountCommerceClient`는 vault epoch에 묶인 서버 계정 session과 Firebase token을 기존 Play installation credential과 함께 전송한다. token/password를 별도 저장하지 않는다. account 변경/로그아웃 시 오래된 응답을 폐기한다. UI는 서버 잔여량만 표시하며 grant를 만들지 않는다.
- `createAccountBillingRoutes`는 실제 계정 인증·재검증과 기존 Gateway Play Integrity/installation admission/rate/concurrency 보호 아래 선택적으로 연결된다. 비동기 검증 이후 권한 공개 직전에 synchronous session fence를 추가했다. 30초 요청 deadline이 지나면 늦은 검증 결과로 grant를 공개하지 않는다.
- `SqliteAllowanceLedger`는 별도 `allowances.sqlite` 파일만 사용한다. 앱 DB8/BetaStore/기존 commerce DB를 migrate하지 않는다. foreign DB·잘못된 directory·symlink/hardlink를 거부하고 schema/application ID/integrity를 검사한다. 단일 host/local disk용이며 운영 Linux ACL·backup·보존 검증은 별도다.
- 무료 enrollment는 계정당 한 번만 저장된다. 재설치/새 session/DB reopen은 최초 무료 지급을 재생성하지 않는다. atomic reservation, immutable fingerprint, unique job/result, durable receipt metadata로 동시 마지막 차감과 응답 유실 후 재시도를 처리한다. 중복 reserve는 redispatch 권한을 주지 않는다. 불명확한 provider timeout을 자동 환불하지 않는다.
- Play purchase token이 구매의 기본 unique identity다. 서버 `subscriptionsv2.get` 결과의 `lineItems.latestSuccessfulOrderId`와 token reference를 hash한 별도 renewal key를 사용한다. expiry 연장/같은 알림/복원은 새 33회 지급 근거가 아니다. renewal evidence 누락과 linked replacement는 grant/ack 이전에 거부한다.
- active/canceled-unexpired/grace만 최신 검증 하에 eligible이다. pending/hold/paused/expired/revoked/unknown·오프라인 재검증 실패는 paid 권한을 보류한다. 서버 원장 반영 후 acknowledgement하며, pending ack는 재검증/복원으로 재시도한다.
- 설정의 계정/구독 준비 안내와 선택적 account-commerce 구성을 연결했다. 활성화 시 잔여/총량, UTC 갱신일, 소진·복원·취소 관리 안내를 보여준다. native Play에서 읽은 가격/offer를 다시 검증하며 12,900원을 확정 판매 가격으로 hardcode하지 않는다.

## 후보 상품 정책 — 최종 승인 아님

합성 구현 기준은 **무료 최초 3회 = 첫 이용 월 3회**, 이후 무료 월 3회, 유료 월 총 33회, 제안 가격 월 12,900원이다. 무료/유료 잔여는 이월하지 않는다. 유료 가입 때 해당 무료 기간에 이미 쓴 횟수는 최초 유료 33회에서 뺀다. 예: 무료 2회 사용 후 가입하면 유료 잔여 31회이며 34회가 아니다. 다음 provider 확인 갱신은 총 33회다.

무료 월은 account enrollment 시각의 **UTC 월 기념일** 후보 구현이다. 1월 31일 → 2월 말일 → 3월 31일로 원래 일자를 복구하며 최초 bonus를 별도로 주지 않는다. 예약된 미결 AI job이 있으면 업그레이드를 거부하여 free/paid race를 막는다. paid 종료가 현재 free 기념일 기간과 겹치면 다음 기념일까지 free 추가 지급을 거부하는 보수적인 후보 동작이다.

출시 전 선택이 필요하다: (1) UTC 기념일 방식 또는 한국 시간/달력월 방식, (2) paid 만료 뒤 무료 복귀 시점, (3) 미결 job 정산과 업그레이드 UX, (4) 구매 replacement/resubscribe 지원, (5) 결과 제공 가능 기간과 refund/voided purchase 정책. 현재 후보는 추가 지급을 막는 쪽으로 제한하며 확정 상품 설정이라고 주장하지 않는다. 기존 installation beta quota/표시 50회는 이 계정 원장으로 자동 변환되지 않는다.

## 실행한 검증

| 명령/범위 | 결과 |
|---|---|
| `npm ci --ignore-scripts --no-audit --no-fund --cache ./scratch/npm-cache-recovery` | 865 packages 설치; 기존 cache 보존 |
| `npm rebuild better-sqlite3` | 로컬 native test dependency 정상 |
| `npm run typecheck` | PASS; 최종 작은 client cleanup 뒤에도 PASS |
| 관련 Jest 24 suites | 428 PASS |
| 신규 HTTP/client integration 2 suites | 7 PASS |
| 전체 offline Jest `--runInBand --json --outputFile=scratch/account-commerce-full.json` | **118 suites PASS / 1451 tests PASS / 2 기존 online-only skip / 0 fail** |
| 마지막 client 수명 관리 수정 후 해당 suite | 3 PASS |
| `npm run gateway:build` | 로컬 artifact 생성 PASS; deploy 없음 |
| `gradlew.bat -p android :app:compileDebugKotlin --offline --no-daemon --no-configuration-cache --console=plain` | PASS; version/auth/vault/billing native Kotlin 포함 |
| `EXPO_OFFLINE=1 EXPO_NO_TELEMETRY=1 npm exec --offline -- expo export --platform android --output-dir scratch/account-candidate-export` | PASS; 800 modules, Hermes Android bundle 생성; APK 설치 아님 |
| `EXPO_OFFLINE=1 npm exec --offline -- expo install --check` | dependencies up to date; offline mode 신뢰 제한 경고 |
| `EXPO_OFFLINE=1 npm exec --offline -- expo-doctor` | **20/21 PASS**; native folders와 app.json의 non-CNG 자동 동기화 경고 1개 |
| `git diff --check` | PASS |

전체 테스트는 실제 외부 fetch를 거부하는 기본 Jest guard 하에 실행했다. output의 `live` mode telemetry도 synthetic/local mock 요청이며 실제 유료 AI 호출이 아니다. 날짜·시각과 원시 결과 hash, skip 이름은 [검증 요약](../artifacts/verification-20261011/verification-summary.json)에 있다. 마지막 작은 JS cleanup 뒤에는 typecheck와 관련 client suite를 다시 실행했고 native/source Gateway 코드는 바꾸지 않았다.

핵심 시나리오: 두 독립 SQLite connection 및 **동시 child process 두 개**의 마지막 1회 경합, 재설치에 해당하는 동일 account/new session/reopen, 최초/월 지급 경계·윤년·월말, 성공 응답 유실 뒤 receipt 재조회, duplicate reservation/conflicting fingerprint, 가입/복원/동일 renewal/renewal change/그레이스 expiry extension, pending·오프라인·hold 및 cross-account token 소유 거부, auth await 도중 로그아웃, 미결 job 업그레이드 차단, 자료 scope 분리 및 합성 note/recording bytes 보존.

## Flip5 증거와 한계

연결된 SM-F731N의 기존 설치본은 Android package metadata `versionCode=24`, `versionName=1.0.0-beta.5-play.12`다. 기존 앱을 열고 설정 tab/스크롤만 수행했다. 기존 설정 화면에는 **`1.0.0-beta.5-play.11`**이 보이므로 오류를 직접 재현했다: [버전 화면 PNG](../artifacts/verification-20261011/flip5-existing-v24-settings-version.png). [말하기 baseline](../artifacts/verification-20261011/flip5-existing-v24-baseline.png)은 녹음을 시작하지 않은 기존 화면이다.

이 캡처는 **수정 전 설치본**이다. 새 후보 APK를 설치하지 않았으므로 새 버전 표시/로그인/결제 실기기 PASS 증거가 아니다. 새 clone에는 기존 Debug keystore가 없고 기존 key 경로에 대한 접근 거절을 우회하지 않았다. 다른 key 생성/다른 서명 설치/앱 제거/데이터 초기화를 하지 않았다. 동일 signer로 기존 데이터를 보존하는 후보 update 설치와 실제 email 로그인/A-B 자료분리/복원/Play 테스트 구매 QA는 미검증이다. 실제 note/audio 내용을 조회하지 않았으므로 이전 7개 note/6개 단어장 보존 결과를 이번 결과로 재인증하지 않는다.

## 출시 차단과 정확한 다음 작업

1. **계정 AI dispatch와 delivery가 아직 연결되지 않았다.** `assertGatewayAccountConfigured`는 account vault AI를 계속 거부한다. 서버 결과 payload의 실제 durable retention/owned delivery와 allowance reserve/complete/recovery, 외부 dispatch reconciliation을 기존 AI pipeline에 연결해야 한다. 현재 결과 원장은 metadata만 저장한다. client purchase 표시만으로 기능을 켜면 안 된다.
2. **외부 auth 설정**: owner-approved `verory` Firebase Android config와 설치 signing fingerprint 확인, 명시적 auth flag, 같은 project 서버 ADC와 `firebaseauth.users.get` 필요. 과거 문서의 Email/Password enabled는 기존 관측이며 이번 실제 provider 검증이 아니다. Google Web client/consent/provider는 별도 gate이며 이번에 생성/활성화하지 않았다. 신규 인증정보/OAuth grant/권한 확대는 승인 이후의 정확한 작업이다.
3. **계정 생성·삭제**: 현재 기존 email 계정 sign-in만 제공한다. account creation을 공개하려면 in-app 및 외부 웹 삭제 요청 경로·보존 안내를 완결해야 한다. 이전 삭제/보존 접근 거절 영역은 미변경·미검증이다. account deletion UI/서버 구현을 완료했다고 주장하지 않는다.
4. **Play 서버**: 확정 product/basePlan/가격·혜택 정책, 승인된 Publisher `androidpublisher` 권한과 Play Console 접근, runtime token 공급, authenticated RTDN 처리·알림 후 provider 재조회, 주기 재정산, refund/voided purchase 차단·linked token replacement 원자 정산이 필요하다. 기존 Play Integrity token/scope를 재사용하거나 확대하지 않았다. request/foreground 재검증은 구현했지만 RTDN/운영 background worker는 구현하지 않았다.
5. **운영 저장소**: account/subscription/allowance 파일의 Linux ACL, single host persistence, backup/recovery, 암호화된 token vault·보존 규칙 검증이 필요하다. 현재 `runGateway`는 allowance/billing factory를 열거나 활성화하지 않는다. 실제 server flags/Render resources/보안정책은 변경하지 않았다.
6. **후보 기기 설치/출시**: 기존 signer 접근을 owner가 승인한 환경에서 확보해 데이터 보존 update APK를 만들고 실기기 QA를 해야 한다. native compile 성공은 APK/device acceptance를 대체하지 않는다. 다음 Play 업로드에는 현재 최대 code 24보다 높은 code가 필요하며 이번에는 새 code/게시를 만들지 않았다.

## 공식 기준 대조

- [Google Play Billing deprecation FAQ](https://developer.android.com/google/play/billing/deprecation-faq): Billing 7 신규 앱/update 기본 종료 2026-08-31, 승인 extension 2026-11-01; 8은 2027-08-31, 9는 2028-08-31. 통합 source와 merged Android manifest는 **Billing 9.1.0**을 확인했다. APK의 dependency manifest는 아직 만들지 않았다.
- [구매 보안](https://developer.android.com/google/play/billing/security): 서버 검증, purchase token unique identity, pending 미지급, 서버 acknowledgement 및 voided purchase 회수 기준을 대조했다. 주문 번호는 primary purchase identity가 아니라 별도 renewal 증거로만 사용한다.
- [구독 lifecycle](https://developer.android.com/google/play/billing/lifecycle/subscriptions) 및 [subscriptionsv2 schema](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.subscriptionsv2): RTDN은 wake-up이며 provider 재조회가 기준이다. latestSuccessfulOrderId와 expiry를 구분한다. linked replacement는 구현 없이 허용하지 않는다.
- [계정 삭제 요구](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en): account creation 제공 시 in-app/웹 request 경로를 갖춰야 한다. 미완성 삭제 경로를 생성 기능의 활성화 근거로 사용하지 않는다.

실제 결제·유료 AI·개인 음성 업로드·자료 삭제·인증정보 생성·권한 확대·원격 push/merge·Play 게시·LIVE Render 설정/배포를 수행하지 않았다.
