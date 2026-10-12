# 내부 Play canary 준비와 모든 계정 상태의 AI 차단

최종 클라이언트/빌드 후보는 `e8922724baa6fc1c4f31ec099c216f7ff8c63aea`, 로컬 브랜치는 `codex/internal-play-account-canary`다. 모든 상태 차단 및 내부 변형 구현은 `46ac298`이며 기존 서명 wrapper 확장은 `e892272`다. 서버 리뷰 후보 `346c6ac7`의 `src/server`, Gateway 배포 설정/패키징 스크립트는 변경하지 않았다. 이 후보의 push·Play 업로드/게시·Render 배포·기기 설치는 하지 않았다.

## 구현과 검증

기존 옵션으로는 Release opt-in이 불가능했다. Gradle/generator/Kotlin/JS의 Debug-only 경계를 확인하고 별도 `internalPlayRelease`에 정확한 boolean `-PveroryInternalPlayAccountCanary=true`를 추가했다. 일반 release/playRelease 기본값은 닫힌다. 내부 옵션을 다른 변형·Debug auth와 섞으면 실제 task graph가 거절한다. 기존 외부 client config와 기존 Web OAuth client가 필요하며 config만으로는 활성화되지 않는다. 서버의 SDK/issuer/UID 검증·사용자1/기기1·strict Play 조건은 유지한다.

리뷰에서 발견한 guest AI 공백을 보완했다. 네이티브 canary **빌드 표식**으로 `GatewayTransport`, AI allowance/preflight, 일반 Play bootstrap을 토큰 조회·disclosure·native audio·fetch 이전에 차단한다. 로그인/로그아웃/guest/복원 및 auth/vault 리소스 누락에서도 동일하다. 일반 앱 guest는 기존 MOCK E2E에서 유지됨을 확인했다. 인증·서비스동의·무료 횟수 표시용 별도 account transport는 유지하고 구매/복원/AI dispatch는 닫는다.

내부 Play 계정 연결용 `getInternalPlayCanaryInstallAccess`는 configured credential을 읽기만 한다. 새 설치는 기존 strict Play challenge/verify와 native Integrity를 재사용하고 성공한 credential을 기존 저장소에 한 번 저장한다. 중복 호출은 공유하고 revoked/invalid는 초기화·재발급하지 않는다. AI·연구동의·서비스동의·결제를 실행하지 않는다. Debug canary는 기존 credential read-only 경로를 유지한다. 실제 서버 인증으로 이를 실행하지 않았다.

- 최종 TypeScript PASS; 전체 오프라인 Jest **137 suites / 1,627 PASS / 2 intentional online skips / 0 FAIL**, 57.568초. `scratch/internal-play-full-release-final.log`.
- 실제 Gradle 기본 Release: DEBUG=false, 내부 표식 false, auth/vault/Google false. `scratch/internal-play-default-closed.log`.
- 다섯 실제 dry-run 거절 PASS: 일반 Release로 opt-in 유출, 내부 opt-in 누락, Debug 혼합, 잘못된 versionCode, 일반 Play 서명 생략. `scratch/internal-play-negative-summary.json`.
- 미확정 테스트 값 33의 metadata-only Gradle 검사는 BuildConfig와 manifest 모두 33 반영 PASS. Console 충돌 확인/게시 코드는 아니며, 패키지32는 바꾸지 않고 generated metadata는32로 복원했다. `scratch/internal-play-version-override-summary.json`.
- 실제 wrapper 프로세스 합성 테스트 3 PASS: 작업/인자 전달, 로그 redaction, 일반 Play 경로 유지. 가짜 키 바이트·credential 변환 mock·fake Gradle만 사용했다. 실제 DPAPI 가독성을 검증한 것은 아니다.
- 패키징·해시·서명/리소스 증거는 [공개 검증 요약](../artifacts/verification-20261012/internal-play-canary-summary.json)에 기록한다. 새 기기 UI 캡처/실제 Google 인증/Play 판정은 미검증이다.

## unsigned preview와 기존 업로드 서명

Console 최고 versionCode는 확인하지 못했다. **32는 충돌 미확인 로컬 preview 값**이며 `.internal-play.preview`로 구분한다. 전역 app.json/build.gradle 기본 버전은 바꾸지 않았다. 실제 서명 내부 빌드는 Console에서 확인한 `veroryInternalPlayVersionCode`를 명시해야 한다. 형식 검사는 Console 충돌 검사가 아니다. unsigned AAB/APK는 업로드·설치 가능 산출물로 취급하지 않는다.

현재 프로세스에 PLAY_UPLOAD_SIGNING 변수 네 개가 없는 것만 확인했으며 키의 부재로 판단하지 않았다. [v24 기록](VERORY_INTERNAL_RELEASE_2026-10-11.md)은 기존 `scripts/buildAndroidPlayBundle.ps1`의 성공을 기록한다. wrapper의 기존 경로는 `%USERPROFILE%\Documents\Codex\private-signing\just-speak-play\just-speak-play-upload.p12` 및 인접 `just-speak-play-upload.password.dpapi`다. 기존 업로드 인증서 `E7E31AC2…`는 현재 policy와 일치하며, Play app signing `CF312918…`와 구분된다. 오래된 shared DKSoft signer를 upload signer 대신 사용하지 않는다.

같은 wrapper/경로/Windows user-bound DPAPI/redaction/환경 복구/서명 fingerprint 검증을 재사용하도록 내부 옵션만 확장했다. 실제 키/credential은 읽지 않았다. **새 키/서명 grant가 필요한 것으로 단정하지 않는다. 실제 서명 빌드는 Console versionCode 확인에서 보류했다.**

Console 확인 후 기존 인증을 가진 소유자가 실행할 한 명령(여기서는 실행하지 않음):

```powershell
# $confirmedCode에는 Console에서 충돌 없음을 확인한 코드만 넣는다.
./scripts/buildAndroidPlayBundle.ps1 -InternalPlayCanary -InternalVersionCode $confirmedCode -FirebaseConfigFile 'C:\Temp\verory-approved-google-v28\google-services.json' -NativeBuildStagingDirectory 'C:\Temp\verory-internal-play-native' -ReactNativeArchitectures arm64-v8a
```

누락된 version/config는 실제 서명 입력을 읽기 전에 거절한다. 서명 AAB 검증/공개 identity는 `.local-beta/internal-play-canary/signed`에, unsigned preview와 보완 Debug는 별도 폴더에 둔다. 실제 서명 접근이 거절되면 다른 사용자/키/인증으로 우회하지 않는다.

**이전 `346c6ac7` Debug v32 APK(해시 `02f2c3dd…`)는 guest 차단이 부족하므로 사용하지 않는다.** 기존 Debug 키로 보완한 새 APK도 설치하지 않았다. Flip5는 v31 그대로이며 기존 기록을 이동/삭제/초기화하지 않았다.

## 다음 직접 행동 — 세 묶음

1. **기존 서버 확인**: 승인된 Render Shell의 [읽기 전용 점검](../scripts/accountCanaryHostPreflight.cjs)과 Dashboard quota를 확인한다. credential R_OK/regular, 실제 disk used/free, concurrency/security 설정, 본인 Firebase issuer/UID 및 기기의 유효 strict Play session hash 각각 하나가 필요하다. statfs만으로 Render 1GB quota 여유를 확정하지 않는다. 새 proof가 없으면 아래 준비만 하고 gate는 닫아 둔다.
2. **내부 후보 준비·승인**: 기존 Console의 새 versionCode, 기존 Play signer의 Google 로그인 등록 상태, 기존 DPAPI 서명 공급을 한 번에 확인하고 위 wrapper를 사용한다. 필요한 새 등록/권한은 별도 승인 단계다. 업로드/내부 게시·설치 경로는 따로 승인받는다. 현재 Flip5 Debug/Play signer가 다르므로 uninstall/reset으로 교체하지 않는다. 승인 기기에 이미 존재하는 호환 Play 설치 경로가 없으면 실제 설치 검증은 보류한다. 다른 계정/기기/프로필을 추가하거나 자료를 이동하지 않는다.
3. **본인 설치·계정 검증**: 승인된 Play 설치에서 본인 기존 계정으로 설치 proof를 확인한다. gate가 닫힌 첫 연결은 실패할 수 있으므로 strict bootstrap 결과/자신의 session hash를 확인한 뒤 무작정 반복하지 않는다. 모든 host/대상 조건이 확인된 후 소스 guard·승인 source·정확한 hash 설정을 맞추어 제한 canary를 활성화하고 계정 연결·동의·무료3/갱신일·logout/복원을 확인한다. 실제 AI·결제·음성 업로드는 하지 않는다.

**`.env`의 hash placeholder를 복사해 `VERORY_ACCOUNT_CANARY_ENABLED=1`을 켜지 않는다.** gate는 0으로 유지하고 본인 실제 proof에서 만든 정확한 hash 두 개와 배포 조건이 확인됐을 때만 기존 조건부 승인 범위로 활성화한다. 원격 source 게시만으로 host/배포 조건이 충족되는 것은 아니다.

기존 유효 strict Play session이 이미 있다면 보완 Debug로 계정 연결만 검증할 수 있다. 이는 Debug binary의 새 Play 인식 증거가 아니다. 새 end-to-end 판정에는 내부 Play 설치가 필요하다. [공식 판정 기준](https://developer.android.com/google/play/integrity/verdicts), [서명과 업데이트](https://developer.android.com/studio/publish/app-signing).
