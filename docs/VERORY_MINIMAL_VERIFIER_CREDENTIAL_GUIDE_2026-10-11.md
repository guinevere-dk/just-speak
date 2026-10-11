# VERORY 최소 Firebase verifier 인증 준비안 — 2026-10-11

현재 **2/5: 실제 계정 서버 연결 준비**입니다. 이 문서는 승인·소유자 직접 입력용 안내이며 키 생성/다운로드/전송, IAM 변경, Render 저장/배포, push 또는 새 리소스를 수행하지 않습니다. 앱 소스는 `d016d0fb0446f471f14c8ddaf11e88a0e3fa863a`, LIVE 기준 소스는 `2c7e5c970cdf95a587178ed988dee1d6b2ada609`입니다.

## 확인된 범위와 최소 권한

소유자가 Render에서 **Secret Files 등록 없음**, **`GOOGLE_APPLICATION_CREDENTIALS` 변수 없음**을 직접 확인했습니다. 따라서 제안한 Secret File + 명시적 ADC 경로는 아직 준비되지 않았습니다. 다른 인증 방식 또는 다른 ADC 탐색 경로까지 없다고 판정하지 않습니다. Google ADC는 지정 변수 외에 표준 로컬 파일과 메타데이터 경로도 탐색합니다. 이 안내에서 그 경로를 추가 탐색하거나 새 OAuth 인증을 만들지 않습니다. [공식 ADC 탐색 순서](https://docs.cloud.google.com/docs/authentication/application-default-credentials).

기존 확인 기록의 대상은 **`verory-auth-verifier@verory.iam.gserviceaccount.com`**, 역할은 `projects/verory/roles/veroryAuthVerifier`, 포함 권한은 **`firebaseauth.users.get` 하나**입니다. 이번에는 그 기록을 현재 코드와 대조했으며 외부 IAM을 다시 조회하지 않았습니다. 과거 키 메타데이터는 private key 파일이 아닙니다. Documents 검색은 반복하지 않았습니다.

현재 `firebaseTokenVerifier.ts`는 runtime ADC로 named Firebase app을 만들고 매 요청 `verifyIdToken(raw, true)`를 호출합니다. 로컬 Firebase Admin 14.5.0 구현에서 이 옵션은 서명 검사 후 `getUser(uid)`를 호출해 disabled 상태와 `tokensValidAfterTime`을 확인합니다. SDK user-not-found/disabled/revoked는 `AUTH_REVOKED`, expired는 `AUTH_EXPIRED`, 그 밖의 오류는 `AUTH_INVALID`로 거절합니다. issuer/audience/UID/provider/만료/인증 이메일도 확인하며 emulator와 서명 검사만 하는 fallback을 허용하지 않습니다. [공식 revocation 검사](https://firebase.google.com/docs/auth/admin/manage-sessions).

SDK의 `getUser`는 `projects/{project}/accounts:lookup`을 사용하고, 공식 요구 IAM 권한은 `firebaseauth.users.get`입니다. 따라서 **이 검증 경로를 위해 기존 역할을 Firebase Admin/Editor/Owner로 넓힐 필요는 없습니다.** 실제 Render에서의 ADC 접근·API 권한 동작은 아직 검증하지 않았습니다. [공식 lookup 권한](https://docs.cloud.google.com/identity-platform/docs/reference/rest/v1/projects.accounts/lookup), [공식 IAM 대응표](https://docs.cloud.google.com/identity-platform/docs/access-control).

이 권한은 프로젝트의 Authentication 사용자 정보를 읽을 수 있는 권한입니다. canary의 계정 1~2개 allowlist는 앱 요청 제한이며 키 자체의 IAM 읽기 범위를 그 계정들로 한정하지는 않습니다. 키에는 사용자 생성/수정/삭제, provider 설정 변경, Firestore/Storage 또는 Play Publisher 권한을 추가하지 않습니다.

## 승인 후 소유자가 직접 준비할 최소 항목

**새 JSON 키 생성·다운로드는 아직 승인되지 않았습니다.** 승인받은 뒤 다음 정확한 기존 대상에서 소유자가 직접 수행하는 안입니다.

1. [Google Cloud 서비스 계정](https://console.cloud.google.com/iam-admin/serviceaccounts?project=verory)에서 프로젝트 **verory**와 이메일 **`verory-auth-verifier@verory.iam.gserviceaccount.com`**를 확인합니다. 새 서비스 계정을 만들지 않습니다.
2. 해당 계정의 **Keys → Add key → Create new key → JSON → Create**로 키 **한 개**를 생성·다운로드합니다. 공식 문서상 이미 다운로드한 private key는 다시 다운로드할 수 없습니다. 분실한 기존 키의 메타데이터/공개키만으로 private key를 복구할 수 있다는 안내를 하지 않습니다. 기존 키의 삭제·회전은 별도 승인 사항입니다. [공식 생성·재다운로드 제한](https://docs.cloud.google.com/iam/docs/keys-create-delete).
3. 생성 작업자가 해당 기존 서비스 계정에 대해 `iam.serviceAccountKeys.create`를 이미 갖고 있어야 합니다. 이는 키 생성 작업자의 권한이고 verifier 런타임에 추가할 권한이 아닙니다. 권한 부족 또는 조직 정책으로 생성이 막히면 그 단계에서 멈춥니다. verifier에 Key Admin 역할을 추가하거나 조직 정책을 완화하지 않습니다. [공식 키 생성 권한](https://docs.cloud.google.com/iam/docs/reference/rest/v1/projects.serviceAccounts.keys/create), [키 관리/정책 조건](https://docs.cloud.google.com/iam/docs/keys-create-delete)을 적용합니다.
4. 소유자가 로컬에서 `type=service_account`, `project_id=verory`, `client_email`의 정확한 대상 일치와 private key/key ID 존재를 확인합니다. Google이 내려준 **JSON 전체를 그대로** 사용하며 키 내용을 수동 재작성하지 않습니다. JSON·private key·토큰을 채팅/Library/Git/모바일 앱에 넣지 않고 에이전트에게 업로드하지 않습니다. 파일은 소유자의 안전한 위치에서 직접 취급합니다.

Render 입력은 **별도 LIVE 설정 저장 및 배포 영향 승인을 받은 뒤** 같은 소유자가 직접 수행합니다. 대상 서비스는 `srv-dapr62s9v7es739l8ejg`인지 확인합니다.

| 입력 | 제안 값 |
|---|---|
| Secret Files → Filename | `verory-auth-verifier.json` |
| Secret Files → Contents | 소유자가 생성 JSON 전체를 직접 입력; 문서/채팅에는 전달하지 않음 |
| Environment Variables → Key | `GOOGLE_APPLICATION_CREDENTIALS` |
| Environment Variables → Value | `/etc/secrets/verory-auth-verifier.json` |

두 항목은 인증 공급 준비용입니다. 키 저장만으로 검증된 계정 서비스/무료 원장을 연결하거나 canary를 활성화하지 않습니다. 현재 canary 후보는 내부적으로 프로젝트 `verory`와 검증 flags를 고정하며 일반 `VERORY_ACCOUNT_AUTH_ENABLED=1`을 금지합니다. 이 안내에서 일반 gate나 Google/commerce/Integrity 설정을 켜지 않습니다. 정확한 소스·allowlist·디스크/보존 범위·재시작 시점은 [기존 canary 승인안](VERORY_EXISTING_GATEWAY_CANARY_APPROVAL_2026-10-11.md)에서 별도로 승인해야 합니다.

## LIVE 자동 배포·재시작을 피하는 현재 확인된 절차

Render 공식 문서는 **환경변수**의 `Save only`를 지원하며, 다음 deploy까지 실행 서비스에 반영되지 않는다고 설명합니다. 반면 **Secret Files → Save Changes는 새 deploy를 시작**한다고 명시합니다. 환경변수의 Save only를 Secret Files에도 적용할 수 있다고 안내하지 않습니다. [공식 Render 저장 동작](https://render.com/docs/configure-environment-variables).

따라서 현재처럼 배포/재시작이 미승인인 동안에는 **LIVE Secret File을 저장하지 않는 것**이 확인된 운영 보존 절차입니다. 입력 항목과 경로만 준비하고 저장은 승인된 배포 창까지 보류합니다. 환경변수만 나중에 저장하도록 승인받았다면 그 항목의 `Save only`를 선택할 수 있지만 이것만으로 인증 파일 준비가 끝나지 않습니다. Secret Files 저장 시 배포 없는 선택을 실제 UI에서 확인하지 않은 상태이며, API·Auto-Deploy 비활성화·환경 그룹을 우회 수단으로 사용하지 않습니다. 새 deploy가 어느 소스 revision을 사용할지도 저장 전에 확인·승인해야 하므로 현재 pinned LIVE 소스가 유지된다고 가정하지 않습니다.

이번 작업에서는 새 키/인증/권한/Render 설정/자동배포 변경을 전혀 수행하지 않았습니다. Secret File 저장의 배포 영향까지 합의되기 전에는 소유자에게 지금 Save Changes를 누르도록 요청하지 않습니다.

## 단계별 남은 범위

- **1 Google 로그인·로컬 기록:** Flip5 v31 세션·노트7/단어장6 유지 확인; 기존 세션을 로그아웃하지 않음.
- **2 실제 서버 연결:** 명시적 ADC 공급 경로 없음 확인; 최소 verifier 준비안과 LIVE 저장/배포 승인 대기. 다른 인증 방식의 부재는 미판정.
- **3 구독:** 로컬 서버 검증·멱등성·계정 전환·복원/갱신/취소/만료 mock 검증 완료; 실제 Play 테스트 구매/RTDN 미검증.
- **4 최종 UI:** v31 여백·폼/오류/로딩 구현, 합성 비교6장 및 인증 상태 글자 확대 검증 완료; 로그아웃 native IME/접근성/작은 접힘 화면의 최종 실기기 검증 남음.
- **5 Play 통합:** 엄격한 기존 Play 설치 proof, 승인된 서버 activation, 최종 통합/비공개 테스트 전환 별도 승인·검증 대기.

문서 전용 작업으로 앱/서버 코드와 기존 테스트 결과는 바뀌지 않았습니다. 최신 전체 검증은 131 suites /1,594 PASS /2 intentional SKIP /0 FAIL, native v31 `1.0.0-beta.5-dev.ui.1`이며 [최종 UI 보고서](VERORY_BEDTIME_UI_SUBSCRIPTION_V31_2026-10-11.md)에 근거가 있습니다.
