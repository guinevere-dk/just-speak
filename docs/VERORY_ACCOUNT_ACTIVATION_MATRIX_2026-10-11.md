# VERORY 로그인·구독 활성화 조건 및 Flip5 QA — 2026-10-11

이 문서는 `f75d675` 후보 이후의 추가 QA와 읽기 전용 외부 설정 확인 결과다. 앞선 [구현 보고서](VERORY_ACCOUNT_AI_RELEASE_CANDIDATE_2026-10-11.md)의 당시 검증 수치는 역사적 기록으로 보존한다. 최신 테스트·APK·Library 식별자는 [추가 검증 JSON](../artifacts/verification-20261011/account-activation-qa-summary.json)에 기록한다.

## 확인된 앱과 자료 보존 범위

- Flip5 `SM-F731N`의 설치 앱은 `com.justspeak.app`, **빌드 25 / `1.0.0-beta.5-dev.accounts.1`**이다. Play 내부 빌드 24 / `play.12`를 새로 게시한 것이 아니다. Settings는 실제 Android native 메타데이터를 표시한다.
- 동일 Debug 서명으로 `adb install -r`만 사용했다. 최초 설치 시각 `2026-09-18 14:50:41`과 앱 UID가 보존됐다. uninstall, downgrade, DB 초기화, 녹음, 음성 업로드를 하지 않았다.
- 추가 사용자 승인에 따라 최근 노트 목록 3개 화면에서 **서로 다른 노트 카드 7개**, 단어장 첫 화면에서 **보이는 항목 6개**를 확인했다. 개인 문구·녹음·상세 내용을 열거나 저장하지 않았다. UI hierarchy는 메모리에서 resource ID와 집계만 추출했다. 단어장 전체 개수나 파일 단위 무결성 감사를 뜻하지 않는다.
- 공개 설정 화면만 Library에 저장 완료: **`libfile_f7388ab8f7b481919eeed15b2622dffe`**, 원본 file ID `file_000000009f288206827ef7cde28dda15`, 파일명 `flip5-candidate-v25-settings-version.png`, 234,116 bytes, 버전 0. 로컬 PNG와 서버 반환 식별자 sidecar가 있다. Windows Python의 `os.setxattr` 미지원으로 로컬 xattr 적용은 실패했지만, Library 저장 성공 응답은 확인됐다. 재업로드하지 않았다.
- `ACCOUNT_VAULT_ENABLED=false`, `ACCOUNT_COMMERCE_ENABLED=false`, APK의 `verory_auth_enabled=false`, `verory_google_auth_enabled=false`를 유지한다. APK에는 Firebase project/app/API-key 및 Web OAuth client resource가 없다. 현재 실기기는 로그인 준비 UI와 기존 설치 베타 50회를 보여 준다. 실제 로그인·구독 결제·계정 3/33회 전환을 검증한 것으로 보고하지 않는다.

## 추가 로컬 수정

| 최신 검증 | 결과 |
|---|---|
| TypeScript | PASS |
| 전체 offline Jest | **121 suites / 1,493 passed / 2 의도된 online-only skips / 0 failures** |
| Account/guest/disclosure 집중 검증 | 5 suites / 46 passed |
| Android standalone candidate | `assembleDebug --offline` PASS, Hermes bundle 포함 |
| Flip5 최종 업데이트 | Success, lastUpdate `2026-10-11 17:19:40 KST`, UID 10351 및 최초 설치 시각 유지 |
| 실제 native 표시 | [최종 공개 Settings 캡처](../artifacts/verification-20261011/flip5-activation-v25-settings-version.png)에서 빌드 25 확인 |
| 콜드 재실행 | [실제 말하기 화면](../artifacts/verification-20261011/flip5-activation-v25-cold-relaunch.png), 새 PID 6835 |

최종 APK SHA-256는 `45430a2877e8204b801ab66a361b4fcf7fefd36064fdcb2d8cab36b31738ed5a`이다. 이전 f75 후보 APK의 `0f9c79...`와 구분한다. 앱 versionName/code는 같은 개발 후보 25를 유지하고, 파일 hash와 source manifest로 이 추가 수정 빌드를 식별한다. 모든 API 테스트는 합성 identity/provider/음성 bytes 및 localhost/임시 SQLite를 사용했다.

직접 계정 헤더를 포함한 `/beta/*`, `/quality/*` 요청이 설치 기준 연구 동의 경로로 들어가지 않도록 **서버에서도 503으로 차단**했다. 기존 클라이언트 차단에 더한 방어이며, 계정별 연구 동의를 구현하거나 기존 게스트 수집을 바꾸지 않는다. 합성 HTTP 테스트는 동의 값 불변, provider 호출 없음, 게스트 경로 유지까지 확인한다.

말하기 화면의 기존 `ensureBetaParticipation` 호출과 설치 베타 잔여 표시가 계정 기능 활성화 후에도 남는 연결 누락을 발견했다. `speakingAllowanceService`를 추가해 로그인 계정은 **현재 vault에 바인딩된 서버 검증 client의 allowance**만 조회하고, 게스트는 기존 베타 경로를 사용하도록 수정했다. 계정의 잔여/총 횟수·UTC 갱신일·소진 시 설정의 구독 안내를 표시한다. 계정 전환 후 늦게 도착한 응답은 폐기하고, 성공/실패한 AI 작업 및 구매·복원 후 상태를 다시 조회한다. 이 조회는 표시와 사전 확인일 뿐이며 실제 권한·차감은 서버가 결정한다.

**남은 필수 로컬 구현/정책 경계:** 서버 `BetaStore.reserve()`는 기존 설치의 활성 베타 참여를 여전히 요구한다. 현재 합성 계정 AI HTTP fixture는 명시적으로 이 참여를 먼저 승인한 설치를 사용한다. 신규 비참여 계정의 동의·서비스 가입 경로는 준비되지 않았다. 계정 호출에서 설치 베타 동의를 자동 수락하거나 연구 동의를 우회하지 않았다. 신규 계정 공개 활성화 전에 계정 기준 서비스 약관/참여 상태와 그 UI·서버 저장·취소 및 소유권 fence를 정하고 구현해야 한다. 이메일 기존 계정 로그인만으로 신규 일반 사용자 AI 이용 준비가 끝났다고 판단하면 안 된다.

## 외부 설정: 현재 확인 / 미확인 / 없음

읽기는 기존 Firebase/gcloud 인증으로만 수행했다. 새로운 로그인, 토큰 scope 확대, SA impersonation, 키 다운로드, API 활성화, 설정 변경은 하지 않았다. access token과 Android SDK config는 메모리에서 필요한 공개 메타데이터만 추출했고 원문·API key·private key는 저장하거나 출력하지 않았다.

| 항목 | 현재 결과 | 다음에 검토할 정확한 작업과 영향 |
|---|---|---|
| Firebase 프로젝트·Android 앱 | **확인**: ACTIVE `verory`, project number `14422954741`, Android app `1:14422954741:android:22bd27e05c1055b2076bbc`, package `com.justspeak.app`. 서버에 등록된 Android SDK config와 API-key 항목 존재를 확인했다. | 프로젝트나 키를 새로 만들 필요가 있다고 단정하지 않는다. 승인된 기존 Android client config를 Git 밖 파일로 제공하고 `-PveroryFirebaseConfigFile=...`에 주입한다. 현재 APK에는 없으므로 별도 staging 빌드·검증이 필요하다. 생성 스크립트는 config 주입만으로도 native auth booleans를 자동 활성화하지 않는다. |
| Email/password·Google provider | **미확인**: 각 설정 읽기 1회가 HTTP 403. 이전 문서의 Email/password 활성 기록은 현재 상태 증거가 아니다. 거절한 endpoint/다른 인증으로 재시도하지 않았다. | 기존 권한을 가진 소유자가 Console에서 provider 상태와 테스트 계정을 확인한다. 필요한 설정 조회 권한은 `firebaseauth.configs.get`이다. 이를 runtime verifier에 추가하지 않는다. 새로운 테스트 계정 생성도 이번에 수행하지 않았다. [GetConfig](https://docs.cloud.google.com/identity-platform/docs/reference/rest/v2/projects/getConfig), [Google provider 조회](https://docs.cloud.google.com/identity-platform/docs/reference/rest/v2/projects.defaultSupportedIdpConfigs/get). |
| Google OAuth·서명 등록 | **확인된 부재 범위**: 해당 Android SDK config에서 유효 OAuth client ID 0개, Firebase 해당 Android app의 SHA 등록 0개. **미확인**: 프로젝트 전체 OAuth client/consent 및 실제 Play App Signing SHA-1. | 첫 활성화는 기존 이메일 로그인부터 할 수 있다. Google 로그인은 별도 승인 단계로 둔다. 기존 Web client가 있는지 소유자가 확인한 뒤 필요한 경우에만 OAuth client/provider/consent·등록 서명을 승인한다. Android client ID를 Web audience로 사용하지 않는다. Debug SHA-1 `5e8f16062ea3cd2c4a0d547876baa6f38cabf625`, SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`는 설치 APK와 일치했다. source Integrity 정책의 Play SHA-256은 Console 현재 값 검증과 구분한다. |
| Firebase runtime verifier | **확인**: 활성 SA `verory-auth-verifier@verory.iam.gserviceaccount.com`, 단일 unconditional custom role `projects/verory/roles/veroryAuthVerifier`, 권한 **`firebaseauth.users.get`만** 포함. USER_MANAGED key metadata 1개, 생성 시각 `2026-10-05T03:54:42Z`. **미확인**: 승인된 private credential 파일 위치, staging ADC 접근/실행 및 LIVE mount. | 먼저 기존 승인된 credential 재사용 가능 여부를 확인한다. 새 Firebase key 생성이 기본 선행조건이 아니다. revoked/disabled/deleted-user 검사를 위해 `verifyIdToken(..., true)`를 유지한다. 필요 시 별도 승인된 staging에 같은 최소 권한 ADC를 공급한다. Firestore/Storage, 사용자 생성·삭제, password hash 권한을 추가하지 않는다. |
| Publisher principal·Play 앱 접근 | **미확인**: 기존 Publisher principal, `com.justspeak.app` app-scoped Play 권한, runtime `androidpublisher` credential. verory에서 조회된 SA 두 개만으로 다른 프로젝트/Play Console 권한 존재를 판정할 수 없다. | 소유자가 기존 API 연결과 app-scoped principal을 확인한다. 기존 인증의 scope 오류 이력은 우회하지 않는다. 재사용할 권한이 없다면 **auth verifier와 별도** billing principal 및 `https://www.googleapis.com/auth/androidpublisher` scope를 승인한다. 공식 financial-data 조회와 Manage orders/subscriptions 권한은 환불/취소 능력도 포함하므로 그 영향까지 승인해야 한다. 구현은 get/acknowledge/list-voided만 호출한다. [Publisher 설정](https://developers.google.com/android-publisher/getting_started). |
| Play SKU/base plan | **미확인**: Console 실제 subscription SKU/base-plan/지역 가격/라이선스 테스터. **로컬 기본값 없음**: 승인된 `VERORY_PLAY_SUBSCRIPTION_PRODUCTS_JSON`가 없으면 상품 배열은 비어 있다. | 상품 ID·월 자동 갱신 base-plan ID·KRW 12,900·총 33회 정책을 확정하고 실제 존재/가격을 조회한 뒤 구성한다. 이번에 SKU가 없다고 단정하거나 생성하지 않았다. 실제 가격은 Play offer에서 표시한다. 실제 결제 대신 승인된 license-test staging부터 검증하며 `VERORY_PLAY_ALLOW_TEST_PURCHASES=1`을 LIVE에 사용하지 않는다. |
| RTDN/Pub/Sub | **verory 내 없음 확인**: topics/subscriptions list 성공, 각 0개, next-page token 없음. **미확인**: 다른 프로젝트 리소스와 Play Console의 기존 RTDN topic 설정. | 승인 후 만들 후보는 topic `verory-play-rtdn`, push subscription `verory-play-rtdn-push`, 별도 push SA `verory-rtdn-push@verory.iam.gserviceaccount.com`이다. **아직 생성하지 않은 제안 이름**이다. staging HTTPS endpoint·OIDC exact audience·expected email을 확정한다. `google-play-developer-notifications@system.gserviceaccount.com`은 해당 topic publisher만, Pub/Sub agent `service-14422954741@gcp-sa-pubsub.iam.gserviceaccount.com`은 해당 push SA에 필요한 OIDC token 생성 권한만, 설정자는 해당 SA `actAs`만 검토한다. 새 리소스·IAM·운영 비용 승인이 필요하다. [RTDN 준비](https://developer.android.com/google/play/billing/getting-ready), [인증 push](https://docs.cloud.google.com/pubsub/docs/authenticate-push-subscriptions). |
| 저장소·암호화·보존 | **로컬 필수값 확인**: subscription token 저장소와 account AI result 저장소에 각각 명시적 32-byte AES-GCM key가 필요하다. result recovery TTL은 1ms~24h 범위의 명시적 값이다. **미확인**: 기존 승인된 운영 key/secret store·disk/ACL·backup/rotation. | 기존 secret의 존재·권한 메타데이터를 먼저 확인한다. 없을 때만 독립적인 256-bit key 두 개의 생성/공급을 별도 승인한다. 합성 `Buffer.alloc` key를 운영에 쓰지 않는다. **TTL은 복원 거절만 하며 암호문을 물리 삭제하지 않는다.** 보존 기간·삭제 요청·자동 정리 정책 승인 및 구현 없이 launch 완료로 취급하지 않는다. 이전 삭제/보존 접근 거절을 재시도하지 않았다. |
| 서버 composition·운영 | **없음 확인**: `runGateway.ts`에 account billing/allowance-AI/RTDN mount가 없다. 개별 factory 및 mock HTTP composition은 검증됐다. | 승인된 staging에 verified account service + subscriptions + allowance + explicit encrypted results + fresh Publisher refresh를 연결한다. RTDN 별도 OIDC route 및 retry/dead-letter/manual review를 구성한다. uncertain dispatch는 신뢰 가능한 provider evidence로 조정하며 timer로 재호출/환불하지 않는다. 기존 Render LIVE `srv-dapr62s9v7es739l8ejg` 소스 `2c7e5c9`/정책은 변경하지 않는다. |
| 신규 가입·삭제 요청·공개 출시 | **로컬 미구현/미검증**: 앱은 기존 이메일 sign-in만 있고 sign-up/password-reset·확인된 in-app/web 삭제 요청 path가 없다. | 먼저 서비스 참여 경계와 계정 생성/연결/복원 UX를 완성하고, 허용된 환경에서 삭제 요청·관련 자료 보존 고지를 확인한다. Play의 계정 생성 기준에는 앱에서 외부 생성으로 보내는 경우도 포함한다. sign-up 버튼을 숨기는 것만으로 전체 정책 충족을 주장하지 않는다. Data Safety 검토와 관련 자료 삭제/정당한 보존 안내가 필요하다. 기존 접근 제한을 우회하지 않는다. [Play 계정 삭제 요건](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en). |

## 3회/33회 코드의 정확한 의미

현재 **후보 정책**이며 최종 Play 상품 승인으로 단정하지 않는다. 최초 3회는 첫 월 무료 3회와 같은 지급이다. 최초 가입 보너스 3회를 별도로 더하지 않는다. paid 기간은 총 33회이고 무료 3회를 더해 36회로 만들지 않는다. `freeAllowancePeriod()`와 SQLite ledger가 이 규칙을 적용한다.

무료 기준 시각은 Firebase 계정 생성일·앱 설치일이 아니라 **이 ledger가 최초 인증된 allowance/billing/AI 요청에서 계정을 등록한 UTC 시각**이다. 매월 원래 날짜와 시각에 맞춰 다음 기간을 계산하며, Jan 31 → Feb 28 → Mar 31처럼 짧은 달만 clamp한다. 기간 경계 후 첫 요청에서 새 3회를 lazily 지급한다. 한국 달력 매월 1일 지급과 다르며 이월하지 않는다.

현재 무료 기간에서 2회를 쓴 뒤 유료로 업그레이드하면 **31/33회**가 남는다. 실제 성공 order ID + purchase reference의 해시가 새 유료 기간을 식별한다. 새 갱신은 한 번만 새 33회를 부여하고 restore/중복 알림/grace 만료 연장만으로 다시 지급하지 않는다. 유료 만료 뒤 새 무료 기간에서 사용한 횟수도 재구독 시 공제한다. 만료 시 겹치는 무료 anniversary 구간에서는 무료 3회를 즉시 추가하지 않으며 다음 eligible 경계부터 적용한다. 불확실한 pending 작업이 있으면 업그레이드를 차단한다.

현재 제품의 무료 3회/유료 총 33회 이용 단위는 **신규 답변 AI 피드백 성공**이다. 기존 읽기·다시 말하기·반복 연습은 **AI 호출 없이 무료이며 추가 차감이 없다**. 이전 보고에서 recall-analysis까지 33회 상품 범위에 포함한다고 쓴 것은 잘못된 설명이며 철회한다. 미사용 legacy recall service와 미장착 범용 서버 factory의 분석 분기는 제품의 연습 화면에 연결되지 않았고, 상품 기능으로 승인되거나 활성화되지 않았다.

확정할 선택은 UTC 가입일 기준 대 한국 calendar 월, 유료 만료 후 겹침 처리, 불확실 작업 수동 조정 UX, supported resubscribe 범위다. Practice AI 추가는 이번 로그인·구독 개발 승인 범위가 아니다. linked replacement token/Play-center 외부 resubscribe/prepaid/installments/offer는 현재 fail closed다. 네트워크가 없거나 Publisher paid 검증이 신선하지 않으면 유료 권한을 허용하지 않으며, 임의 추가 결제·무제한 제공은 없다.

## 가장 작은 다음 승인 단위

1. **기존 설정 확인과 이메일-only staging 계획**: provider/test-account 상태, 기존 Android config와 verifier ADC의 승인된 공급 경로 확인. 기존 권한으로 조회할 수 없는 provider 설정은 소유자가 확인한다. OAuth/권한 확대를 묶어서 자동 승인받은 것으로 해석하지 않는다.
2. **서비스 참여·가입·보존 정책 결정**: 신규 계정의 참여와 무료 월 경계 및 33회 설명, account 자료 보존·삭제 요청 경계. 결정 후 필요한 로컬 구현과 합성 검증을 먼저 끝낸다.
3. **별도 Publisher/상품/RTDN/암호화 staging 설정**: 정확한 principal·app 권한·SKU/base-plan·OIDC audience·두 encryption key·disk/TTL/cleanup 정책을 검토 가능한 값으로 확정한다. 새로운 credential/grant/IAM/resources는 각각 승인을 받는다.
4. **출시 단계**: 승인된 staging에서 실제 로그인/logout/A↔B/offline/무료 경계/license-test purchase·restore·renewal·expiry·RTDN와 백업 복원 QA를 마친 뒤 remote push/merge, LIVE rollout, Play 게시를 별도로 승인한다.

사용자가 잠자리 1시간을 요청한 부모 작업의 창은 `2026-10-11 07:58:07–08:58:07 UTC`이다. 이 하위 작업은 승인된 QA·로컬 누락 수정까지만 진행하고, 새로운 권한·정책 결정 단계에서는 안전하게 정지한다. 수면 요청은 credential/결제/배포/삭제 승인이 아니다.
