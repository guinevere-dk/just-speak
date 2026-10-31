# TASK-012 — 비밀 비접근 Play 사전검사 사용·해석

**Preflight는 비변경 정적 검사다. 성공해도 `BLOCKED_NATIVE_ISOLATION` / `NO_GO_SIGNING_WRAPPER`이며 실제 signed Build는 실행할 수 없다.** 이번 검증은 서명값 없는 새 합성 저장소·출력 fixture에서만 수행했다. 아래 명령은 검토 이후 사용할 수 있는 **예시이며 실제 프로젝트를 대상으로 실행한 기록이 아니다**. 실제 결과·시도·원본 로그와 sentinel hash/mtime은 [TASK-012-TESTS.json](TASK-012-TESTS.json)에 있다.

## 안전한 명령 예시

정규 프로젝트 폴더의 깨끗한 `codex/isolated-learning-transfer` 브랜치에서, 의도한 현재 HEAD를 확인하고 사용한다. 신뢰된 로컬 PowerShell/Node/Git만 사용하며, 프로필을 로드하지 않는 새 PowerShell 프로세스에서 wrapper의 **명시적 `-Mode Preflight`**를 호출한다. 원격 동기화는 협업 규약의 별도 fetch/ff-only 절차이며 Preflight는 네트워크로 최신 여부를 확인하지 않는다.

```powershell
# 실행 예시: 현재 위치는 프로젝트의 정규 루트여야 한다.
$candidateSourceSha = (git rev-parse --verify HEAD).Trim()
$candidateToken = [Guid]::NewGuid().ToString('N')
$candidateOutputRoot = Join-Path (Get-Location).ProviderPath ('.local-beta\play-candidates\' + $candidateToken)

powershell.exe -NoProfile -NonInteractive -File .\scripts\buildAndroidPlayBundle.ps1 `
    -Mode Preflight `
    -SourceSha $candidateSourceSha `
    -OutputRoot $candidateOutputRoot `
    -Variant internalPlayRelease `
    -InternalPlayCanary -TransferWorkspace -AccountVerificationClient `
    -AccountAiVerification -AccountBilling `
    -InternalVersionCode 88 -VersionName 1.1.9 `
    -ApplicationId com.justspeak.app -ReactNativeArchitectures arm64-v8a
```

이 명령은 후보 경로 문자열만 만든다. `New-Item`, 파일 리다이렉션, 기존 출력 복사·이동·삭제가 없으며 후보 디렉터리를 미리 만들면 오히려 거부된다. 두 실행이 같은 경로를 검사해도 예약을 얻지 않는다. 임의의 `Build`, `VerifyConfig`, 승인/force/서명 우회 옵션으로 이어서 실행하지 않는다.

`KeystorePath`, `CredentialPath`, `FirebaseConfigFile`, `NativeBuildStagingDirectory`를 **빈 값이라도 명시하지 않는다**. wrapper는 그 인자들의 값·위치·존재를 조사하기 전에 거부한다. 금지된 암묵 환경변수가 있으면 값을 출력하거나 자동으로 해제하지 않고 종료한다. 실제 서명/환경 입력이 필요한 작업은 이후 별도 승인·격리 설계를 받아야 한다.

## 입력 계약과 결과 해석

| 항목 | 검사 또는 제한 |
| --- | --- |
| Source | 소문자 전체 40자리 SHA, 현재 HEAD와 일치, 지정 브랜치, 깨끗한 작업 트리, 고정 source 목록 Git 추적 여부. 전체 인덱스의 assume-unchanged/skip-worktree도 거부한다. 현재 원격 HEAD·검토 승인·서명된 출처를 인증하는 기능은 아니다. |
| 버전·패키지 | app.json/appVersion/Gradle의 `1.1.9` / `88` 및 `com.justspeak.app` 일치. 공개 upload 정책 상수와 release 진입 계약 대조. 실제 키·실제 AAB 신원 검증과 구별한다. |
| 여섯 선택자 | `internalPlayRelease` **variant 1개 + 명시적 boolean flag 5개**: canary, transfer, account verification, AI verification, billing. 하나라도 빠지거나 false/문자열/다른 variant·추가 bypass 선택자가 있으면 거부한다. 새로운 여섯 번째 권한 flag를 만들지 않았다. |
| ABI/금지 모드 | `arm64-v8a` 하나만 허용. debug/devLocal/LocalFastDevelopment/unsignedPreview/다중 ABI·임의 Gradle 인자·서명/예약 요청은 거부한다. |
| 출력 | 정규 저장소 아래 `.local-beta/play-candidates/<소문자 32자리 hex>`의 절대 신규 경로만 허용하고 Git 제외 여부 확인. 상대/traversal/다른 root/대소문자 alias/기존 leaf·파일·directory·link, ancestor symlink/junction을 거부한다. source 파일의 link/hard link도 거부한다. |
| 환경 | signing/계정/Gradle/Node 주입 관련 환경변수는 이름만 확인해 거부한다. 값이나 자격 내용을 출력하지 않는다. Git 자식에는 필요한 세 OS launch 값과 고정 안전 옵션만 전달한다. |
| 종료 0 | 정적 계약과 경로 관찰을 통과했다는 뜻이다. `output.created=false`, `reserved=false`, `routingApplied=false`, `buildAllowed=false`가 유지된다. |
| 종료 1 | 고정 오류 코드만 출력하며 입력 경로·비밀값·원본 예외를 노출하지 않는다. 충돌 파일을 덮어쓰거나 자동 정리/재시도하지 않는다. |

다음은 출력 일부의 **형식 설명용 예시**다. `<현재 HEAD 전체 SHA>`는 자리표시자이며 실제 실행 결과가 아니다. 전체 출력은 공개 상대 후보 경로도 포함하지만 외부 signing/Firebase 경로·값은 받지 않는다.

```json
{
  "mode": "STATIC_PREFLIGHT_ONLY",
  "staticPreflight": "CHECKED",
  "sourceSha": "<현재 HEAD 전체 SHA>",
  "branch": "codex/isolated-learning-transfer",
  "versionName": "1.1.9",
  "versionCode": 88,
  "applicationId": "com.justspeak.app",
  "variant": "internalPlayRelease",
  "abi": "arm64-v8a",
  "sixSelectors": {
    "variant": "internalPlayRelease",
    "internalPlayCanary": true,
    "transferWorkspace": true,
    "accountVerificationClient": true,
    "accountAiVerification": true,
    "accountBilling": true
  },
  "nativeIsolation": "BLOCKED_NATIVE_ISOLATION",
  "signingWrapper": "NO_GO_SIGNING_WRAPPER",
  "buildAllowed": false,
  "outputReservation": false,
  "SIGNED_AAB": false,
  "PLAY_UPLOAD": false,
  "PRODUCTION_GO": false
}
```

## 후보 출력 계획은 아직 적용되지 않았다

JSON의 `output.layoutStatus=PROPOSED_ONLY_NOT_EXECUTABLE`은 **새 root 아래에 필요한 모든 출력 범주를 표현한 계획**이다. Gradle에 전달된 설정이나 실제 생성 파일 목록이 아니다. root/project/dependency build, Gradle 사용자/프로젝트 cache, Kotlin·Metro·임시 파일, app/library native staging, resource/codegen/autolinking/manifest/JS·source map/AAB 및 `evidence/identity.json`·`evidence/gradle-redacted.log` 목적지를 표시한다. 동적 포함 프로젝트 식별자는 `<unique-project-id>`로 미확정 상태를 유지한다.

RN settings는 project 설정 전에 `android/build/generated/autolinking`에 쓰고, 일부 native CMake는 라이브러리의 고정 `android/build/generated/source/codegen/jni`를 참조한다. 기존 Firebase resource generator는 저장소 `android` 내부의 `build` 경로 계약을 강제하므로 `.local-beta` 아래 후보 resource 경로도 현재 적용할 수 없다. 이 정책을 느슨하게 만들지 않았다. 전체 경로·근거는 [OUTPUT-INVENTORY](TASK-012-OUTPUT-INVENTORY.md)를 따른다.

검사는 어떤 root도 생성·잠금·예약하지 않는다. 동시에 두 Preflight가 같은 미생성 root를 관찰할 수 있으며, 이후 파일이 생기면 이전 결과를 Build 허가증으로 쓸 수 없다. signed 실행 경로는 양쪽 모두 항상 닫혀 있으므로 이번 결과가 두 빌드 간 배타 lease를 증명한다고 주장하지 않는다. 실제 새 Gradle 격리·원자적 예약·실패/중단 후 보존 계약은 후속 작업이다.

## 비밀 비접근의 경계와 후속 조건

wrapper는 `Build`/`VerifyConfig` 및 그 외 모든 non-Preflight 모드를 legacy credential 환경값 저장·외부 경로 계산/검사·DPAPI·Gradle·로그 쓰기보다 앞에서 거부한다. 승인/force 옵션은 없다. legacy 암호 검증·certificate/hash/manifest 조건은 도달 불가능한 원래 body로 보존했고, 이를 다시 열려면 별도 설계·코드 검토가 필요하다. OS 차원에서 임의 사용자의 직접 Gradle 호출을 금지한 것은 아니다.

PowerShell wrapper는 Node를 시작하기 전에 `NODE_OPTIONS`/`NODE_PATH` 존재를 검사한다. `node scripts/androidPlayPreflight.cjs ...`를 직접 호출하면 Node 시작 시점의 주입이 스크립트 검사보다 먼저 실행될 수 있으므로, 직접 CLI를 비밀 비접근 진입 경계로 권장하지 않는다. 신뢰되지 않은 shell 프로필·PATH executable·Node/Git runtime의 악성 변경을 방어하는 sandbox도 아니다.

Preflight는 공개 source 파일·후보 경로 ancestor 및 **Git local metadata/config**를 읽는다. Git global/system config, 외부 ignore/attribute 파일, hook/fsmonitor, optional locks를 억제하고, local `filter`/`include`/`includeIf` **이름**이 있으면 status 전에 거부한다. 자격 프로세스나 외부 include 내용을 요청하지 않는다. 설치된 Git 및 저장소 metadata가 신뢰된 상태라는 전제가 있으며, 공격자가 검사 도중 런타임/config를 바꾸는 상황의 원자적 격리까지 증명하지 않는다. 출력의 `secretsAccessed=false`는 이 경로에서 signing/Firebase 입력·DPAPI·비밀 환경값을 요청하지 않았다는 범위다.

다음 조건은 모두 **NOT_VERIFIED**이며 static 성공으로 대체되지 않는다.

- 실제 upload key/DPAPI와 certificate fingerprint, 서명된 AAB의 package/version/권한/ARM64, 실제 Firebase project/client/app·Google 로그인·실기기.
- Play versionCode88의 **현재** 사용 가능 여부. 2026-10-31 관찰의 최고87/당시88 미사용은 이번 조회나 예약이 아니다. 실제 업로드 직전 직접 재조회해야 한다. 충돌 알림을 전달하거나87을 재사용해도 이 도구가 이를 우회 승인하지 않는다.
- Play 결제 계정 긴급 경고의 원인·판매 영향에 관한 소유자 확인, 실제 상품/구매·환불·RTDN·AI E2E.
- 개인정보 시행일·기존 이용자 고지·미성년 결제·유료 삭제/보존의 제품·법률 승인.
- 운영 전체 writer 배타 제어, 독립 암호화 backup·동일 키·외부 결제/삭제 watermark·격리 실복원 및 목표 Linux 환경 증거.

실제 signed Build·외부 입력 사용·Play 업로드/게시·운영 배포는 별도의 명시적 승인이 필요하다. 그 승인이 있어도 현재 `BLOCKED_NATIVE_ISOLATION`을 해소하는 코드·검증 없이 이 wrapper를 자동으로 실행할 수 없다.
