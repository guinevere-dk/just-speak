# VERORY 이메일·Google 로그인 후보와 활성화 인계 — 2026-10-11

이메일 가입·인증·재설정과 Google 로그인/명시적 연결을 **로컬 구현**했다. 실제 Firebase 가입·메일 수신·Google 계정 선택 성공은 아직 검증하지 않았다. Flip5의 v26 후보는 설정 대기 상태를 분명히 표시하며 외부 인증 동작을 비활성화한다. 이 문서는 이전 활성화 진단의 가입/서비스 참여 미구현 항목을 갱신한다. 운영 활성화·삭제/보존 정책의 차단은 해소됐다고 주장하지 않는다.

## 구현과 동작

1. 이메일·8자 이상 비밀번호 입력 → Firebase `createUserWithEmailAndPassword` → 미인증 상태. 가입만으로 메일을 자동 발송하지 않는다. 비밀번호는 UI 메모리에서 제출/닫기 시 지우며 별도 저장·로그를 남기지 않는다.
2. 사용자가 인증 메일 보내기를 선택 → `sendEmailVerification` → 메일 링크를 직접 확인 → 앱에서 인증 완료 확인 → `reload`와 `getIdToken(true)`. SDK의 boolean 인증 상태가 true가 되기 전에는 로컬 계정 소유자 연결도 하지 않는다.
3. 서버는 공식 Admin SDK의 `verifyIdToken(token, true)`로 서명·issuer·audience·UID·만료·revocation을 확인하고 `email_verified === true`를 요구한다. 클라이언트의 표시·구매·인증 체크박스로 권한을 부여하지 않는다. 미인증 요청은 session/service/billing/AI 권한을 얻을 수 없다.
4. Google은 Credential Manager의 사용자 계정 선택과 Firebase SDK를 재사용한다. 인증된 이메일 계정에서 최근 로그인 확인 후 사용자가 Google 연결을 선택하면 `currentUser.linkWithCredential`를 호출한다. UID가 달라지면 로그아웃한다. 다른 UID의 동일 이메일이나 연결 충돌은 자료·권한을 병합하지 않는다. 계정 연결은 현재 이메일 계정에 Google을 추가하는 방향이다. 별도 Google 계정에 새 password provider를 추가하는 흐름은 제공하지 않는다.
5. 인증 후 기존 게스트 기록은 명시적인 연결/게스트 유지 선택을 받는다. 로그아웃·다른 계정·늦은 인증 응답은 이전 vault/요청을 무효화한다. 기존 파일·녹음·단어장은 삭제하거나 클라우드 동기화하지 않는다.
6. 신규 일반 계정의 서비스 이용 확인은 `account-service.sqlite`의 별도 versioned 기록에 서버의 account ID로 저장한다. 이 저장소는 기존 학습/베타/계정 DB를 읽거나 마이그레이션하지 않는다. 명시적 확인 전에는 무료 원장 등록/유료 검증/AI dispatch를 차단한다. 재동의·중복 요청은 횟수를 지급하지 않는다.
7. 서비스 동의와 베타/품질 연구는 분리했다. 계정 AI에는 서버가 검증한 서비스 동의를 요구하며 기존 설치 인증·Play Integrity·일일/전체 안전 한도·rate/concurrency 검사를 그대로 수행한다. 게스트 베타 동의 경로는 유지한다. 계정 자료의 연구 수집 route 차단도 유지한다.
8. 비밀번호 재설정은 SDK 메일 요청이다. 계정 존재 여부를 노출하지 않는 동일한 안내를 사용한다. 실제 메일 발송은 이 QA에서 하지 않았다.

근거 API: [Firebase 이메일 가입](https://firebase.google.com/docs/auth/android/password-auth), [인증·재설정·재인증](https://firebase.google.com/docs/auth/android/manage-users), [Google Credential Manager](https://firebase.google.com/docs/auth/android/google-signin), [명시적 provider 연결](https://firebase.google.com/docs/auth/android/account-linking). 자체 JWT 검증·REST 로그인·anonymous/emulator fallback은 추가하지 않았다.

## 정책과 권한 경계

무료 첫 3회는 첫 이용 기간의 정기 3회와 같은 원장 기간이다. 이후 매월 3회, 유료는 무료분을 포함한 총 33회로 기존 후보 정책을 유지한다. 유료 전환 전 사용분도 33회 안에 포함되며 복원·중복 알림·expiry 연장만으로 다시 지급하지 않는다. 기준 월 12,900원은 아직 실제 SKU/base plan 가격·상품을 확인한 최종 설정이 아니다. 무료 갱신 기준은 기존 서버 원장의 최초 승인 요청 시각에 따른 UTC 월 주기다. 한국 달력 월 1일 지급 여부 등 최종 상품 선택은 별도 검토다.

3/33회는 신규 답변 AI 피드백 생성 범위다. 읽기·다시 말하기·반복 연습은 로컬이며 무료·비AI다. 이번 작업은 practice AI를 활성화하지 않는다. 모델·프롬프트·기존 피드백은 변경하지 않았다.

`ACCOUNT_VAULT_ENABLED`, `ACCOUNT_COMMERCE_ENABLED`, native auth/Google flags는 닫혀 있다. Android client config 주입만으로 자동 활성화되지 않는다. `runGateway.ts`에 새 billing/allowance/AI/RTDN/service 저장소를 자동으로 만들거나 mount하지 않았다. 새 auth·동의 route는 명시적으로 구성한 로컬 mock 조합에서 검증했다. LIVE Render `srv-dapr62s9v7es739l8ejg` / 소스 `2c7e5c9`, Play 내부 v24, 운영 보안 설정은 변경하지 않았다.

## 실기기 증거

최종 TypeScript PASS, 전체 오프라인 Jest **123 suites / 1,517 PASS / 2 의도된 online-only skips / 0 실패**, 종료 코드 0이다. SDK/계정/동의 관련 6개 suite 124개도 별도 통과했다. 마지막 요청 크기·전체 timeout·HTTP 100-continue 보완은 별도 7개 HTTP 통합 테스트 및 최종 전체 검증에 포함됐다. 모든 계정/provider/purchase/음성 bytes는 합성이며 HTTP는 localhost, SQLite는 임시 파일이다. 제품 테스트는 외부 fetch 차단을 유지한다.

Android 공식 SDK Kotlin 컴파일과 `assembleDebug --offline` PASS. Expo install check는 의존성 일치이며 offline 검증의 한계를 표시했다. Expo doctor는 **20/21 PASS**: 기존 native 폴더와 app.json의 비CNG 자동 동기화 경고 1건이다. prebuild로 기존 native 변경을 덮어쓰지 않았으며 app.json·Gradle·source fallback 버전을 26으로 직접 일치시켰다. 마지막 서버-only 요청 방어 변경은 설치된 APK의 native/client 코드를 바꾸지 않았다.

최종 전체 재실행 한 번은 15개 suite 뒤 요약 없이 종료되어 성공으로 산정하지 않았다. 새 HTTP 테스트를 별도 확인하고 종료 코드를 보존해 재실행했으며 위 **123/1,517/exit 0**은 확인된 완료 실행의 결과다.

승인된 기존 파일 `C:\Users\Guiny\Documents\ChatGPT\just-speak\android\app\debug.keystore`를 signing 참조로만 사용했다. 기존 checkout을 수정하지 않았다. APK 공개 인증서 SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`, SHA-1 `5e8f16062ea3cd2c4a0d547876baa6f38cabf625`를 확인하고 `adb install -r --no-streaming`으로 업데이트했다.

Flip5 `SM-F731N`에서 버전 `1.0.0-beta.5-dev.auth.1` / code **26**, appId **10351**, 최초 설치 `2026-09-18 14:50:41`를 유지했다. 업데이트 시각은 기기 표기 `2026-10-11 18:12:56`이다. 노트 카드 **7개**, 초기 단어장 **보이는 6개 행**, 4탭·콜드 재실행을 확인했다. 개인 텍스트/녹음은 캡처·저장·업로드하지 않았다. 버전은 화면에서 실제 native 값으로 표시됐다.

- [계정 설정](../artifacts/verification-20261011/flip5-auth-v26-settings-account.png)
- [이메일 로그인](../artifacts/verification-20261011/flip5-auth-v26-login.png)
- [이메일 가입](../artifacts/verification-20261011/flip5-auth-v26-signup.png)
- [비밀번호 재설정](../artifacts/verification-20261011/flip5-auth-v26-reset.png)
- [native 버전](../artifacts/verification-20261011/flip5-auth-v26-settings-version.png)
- [콜드 재실행](../artifacts/verification-20261011/flip5-auth-v26-cold-relaunch.png)

폼 외부 제출과 Google 동작이 비활성화됨을 확인했다. 인증 후 verification/service consent/계정 연결 화면의 **실제 provider 연동 실기기 성공**은 아직 확인하지 못했다. mock 결과와 구분한다. APK SHA-256은 `4e69ab70c4eb0a78051d763637da34f65ba4edb8e1533d6d47565dc78bd34a56`, 크기 157,803,409 bytes다.

## 다음 단계에 필요한 액션타임 승인·입력

이것은 새 인증정보/OAuth grant 생성·설정 주입·권한 확대를 따로 승인받으라는 위임 작업의 명시적 제한이다. 기존 403은 재시도하거나 우회하지 않았다.

| 대상 | 필요한 확인/승인 및 영향 |
|---|---|
| Firebase `verory`, Android app `1:14422954741:android:22bd27e05c1055b2076bbc`, package `com.justspeak.app` | 기존 등록된 SDK config의 **Git 외부 승인 파일 경로**와 APK 주입/인증·vault gate 활성화 승인. client config는 APK에 포함되는 공개 앱 식별 설정이며 verifier private key는 넣지 않는다. 기존 API key가 존재하므로 새 키 생성을 기본 요구하지 않는다. |
| Email/password·Google provider | 관리자 Console에서 상태 확인. 이전 각 1회 provider 조회는 403이며 현재 활성 여부는 미확인이다. 꺼져 있다면 해당 provider 활성화에 별도 승인이 필요하다. runtime SA에 configs.get이나 사용자 쓰기 권한을 덧붙이지 않는다. |
| Google Web OAuth / Firebase Android 인증서 | 기존 Web client ID와 승인된 config 확인. 관측된 Android SDK config의 유효 OAuth client ID와 해당 Firebase Android SHA 등록은 각각 0개였다. 프로젝트 전체 OAuth 목록은 미확인이다. 위 Debug SHA 등록은 신규 Firebase 설정 변경이므로 승인 필요. 기존 Web client가 없다면 생성 범위를 먼저 승인받는다. Android client ID를 Web audience로 대체하지 않는다. Play signing은 별도 확인하며 LIVE Integrity 허용 목록을 확대하지 않는다. |
| 서버 SDK verifier / staging | LIVE가 아닌 승인된 HTTPS staging URL, 기존 `verory-auth-verifier@verory.iam.gserviceaccount.com` credential/ADC 경로. 확인된 기존 custom role은 `firebaseauth.users.get`만이다. 기존 key metadata 1개가 있으므로 새 private key 생성이 기본 전제가 아니다. 실제 파일/ADC 가용성은 미확인. staging mount·서버 저장소·서비스 고지 검토 후 활성화하며 LIVE 배포는 별도 승인이다. |
| 실제 계정·메일 QA | 사용자가 새 테스트 계정 이메일·비밀번호/Google 계정을 직접 선택·입력한다. 비밀번호/토큰/메일 본문을 채팅·로그·파일로 넘기지 않는다. 사용자 인계 없이 임의 계정 생성·메일 발송·Google 동의를 하지 않는다. |
| 출시 | 서비스 고지 version 1 문구·3/33회/월 가격·갱신 기준, 기존 계정 삭제/자료 보존/외부 삭제 요청 경로 및 Data Safety를 별도 승인·검토. 삭제/보존 접근 거절은 재시도하지 않았다. 실제 결제·유료 AI·private voice 업로드·새 Play 게시·push/merge는 이번 QA에 포함하지 않는다. |

외부 승인 전에 가능한 로컬 구현과 mock 검증은 완료했다. 실제 사용할 수 있는 로그인으로 활성화됐다고 보고하지 않는다.


## 로컬 인계 식별자

구현 커밋 `4252a050d2bcd0068b7a60523ff1bc6dc4ea563b`, branch `codex/account-subscription-integration`. Gateway artifact `e3d16e5b663598e39df2ec098d856943c45ae2e10f25ce90d010ef3ecab5de83` / 92 files, sourceRevision 동일, Node 24.15.0 runtime/hash check PASS. 배포하지 않았다. 이후 증거 기록 커밋은 문서·메타데이터만 바꾼다. [기계 판독 검증 기록](../artifacts/verification-20261011/auth-lifecycle-v26-summary.json).

Firebase의 프로젝트 전체 provider/one-account-per-email 설정은 조회 403으로 검증하지 못했다. 앱은 이메일로 소유자·원장·자료를 매핑하지 않으며 SDK가 반환한 검증된 issuer+UID만 사용한다. 실제 provider 연결 동작은 승인된 설정에서 추가 실기기 확인이 필요하다.
