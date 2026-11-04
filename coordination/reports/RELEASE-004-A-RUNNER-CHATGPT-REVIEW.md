# RELEASE-004-A-RUNNER — ChatGPT 코드 후보 검토 (2026-11-04 KST)

**판정: CODE_PATCH_PASS(오프라인 합성 범위) / AAB_READY=false / PRODUCTION_NO_GO.** 새 빌드/실서명 실행 승인이 아니다.

## 실제 원격 확인

- 협업 REPORT remote `e7bd8048d456597e651ea5645d0ee662998063cd`, 수정 브랜치 `release/isolated-play-signing-20261104` remote `7c97e82c1f1623a3f141a647ab0c8f903c2b6c55`. GitHub compare는 앱88 base `0e632c59d775e072936044d5dce247ae74fb8cc2` 대비 commit1 / **변경5파일** (`scripts/buildAndroidPlayBundle.ps1`, 신규 `scripts/playIsolatedPreflight.ps1`, 신규 test fixture, 기존 두 security tests). 원본 최소88 브랜치/source 및 서버 P0 후보 보존.
- 실제 wrapper 신규 opt-in 파라미터 `-IsolatedGradleUserHome`, `-PublicDependencyManifest`, `-ExpectedSourceSha`, `-ExpectedManifestSha256`; 격리 모드에서 공개 preflight→보호 경로 metadata→key/DPAPI 접근 순서. 기존 호출은 일반 경로를 유지. 사용자 기능·Gradle signing-policy·package-lock·인증서·버전 변경 없음.
- 제출된 PS5 focused 89/89, PS7 focused90/90, 변경 테스트/fixture TypeScript targeted PASS·git diff PASS. 두 shell에서 같은 검사 suite를 실행한 것이므로 **독립179개 검사**라고 주장하지 않는다. 모두 synthetic fake Gradle/키. 정상 synthetic 경로도 fake Gradle 강제 EXIT2; 실제 bundle build 성공·signer verification/업로드·계정 Firebase E2E는 미실행.
- 실제 보존/횟수: signing key·DPAPI·Firebase read/hash/decrypt0, Gradle/Java/native/AAB 실행0, 설치0, 앱88 원본·현재 cache·운영 B 접촉0. AAB 승인한도0/1 그대로.

## 위험을 두 가지로 나눔

**P0-A. 프로세스 자손 종료 미보장:** 실제 `playIsolatedPreflight.ps1` `Invoke-PlayIsolatedProcess`는 시간초과/출력 제한 뒤 `Process.Kill()`로 **직접 자식만 종료**한다(해당 helper 104–107행의 자체 주석도 명시). `gradlew.bat→cmd.exe→java.exe/daemon/native` 계보에서 비밀 환경변수가 보존된 자손이 살아남을 수 있는가를 현재 합성 테스트가 증명하지 않았다. `.NET Process.Kill(true)`도 운영체제·자손 권한/추적의 한계가 있으므로 '무조건 완전 종료' 보장이 아니다. Windows Job Object는 소속 process tree 단위로 관리하고 `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`를 제공하지만, **실제 적용·escape/assign race·legacy Windows PowerShell5 호환 검증 전에는 signing GO 금지**. 공식 근거: https://learn.microsoft.com/en-us/windows/win32/procthread/job-objects
**P0-B. 공급망/운영 입력 완결성 없음:** RELEASE-004-A-PUBLIC-DEPS `3,911파일/308,572,701bytes`는 Gradle distribution/RN 일부뿐. 후보 `node_modules` 전체 lock graph 및 lodash2개·Maven React Android/Hermes/Foojay 전이/variant, 공식 서명된 manifest의 독립 해시/정확한 full root, Firebase 현행 project/package/OAuth binding, native toolchain/소스 이외 자기 로그 쓰기 경계가 실증되지 않음. 새 helper의 엄격한 Node optional/all-lock 검사·Maven POM/BOM/동적 version unsupported는 아직 실제 release graph로 통과한 것이 아님. 기존 manifest의 자기선언 `REVIEWED_OFFLINE_CLOSURE`만으로 AAB_READY=true 금지.

## 결정 및 후속

1. **수정 코드는 부정 테스트를 통과한 소스 후보로 PASS**. 현재 HEAD를 앱88 원본이나 라이브 branch에 합치지 않는다. Play product·버전·출시 설정·실서명키를 변경하지 않는다.
2. 다음 단계는 새 CI/대규모 재작성 아니라 **자손 프로세스 종료/실행 중 비밀 보호의 OS-level 검증(실제 비밀 없이)** + **현실적으로 충족 가능한 공개 Node/Maven graph와 정확한 Firebase/보호 로그 바인딩**이다. 범위를 좁혀 매 단계 테스트와 STOP을 확보한다. 새로운 Job Object launcher/native helper/외부 권한, 원본 cache의 수정, 비밀 읽기, 실제 Gradle build는 이번 REVIEW에서 자동 승인하지 않는다. 필요하다면 owner에게 한 번에 명시 scope 보고.
3. 동시에 **기존 실제 Alpha87 AAB**는 불변 제품 기능의 QA 근거로 재사용할 수 있는지 검토할 실익이 있으나, 그 APK 변환·격리 설치는 별도 범위/보존 preflight가 필요하고 **88 AAB 검증을 대신하지 못한다**.
4. 트랙 B는 independent encrypted storage·operator/reviewer·비용·writer drain·key custody 미확정으로 BLOCKED_PRECHECK. Play 11/04 account deletion issue 11/29 경고 및 appeal pending; 앱 privacy policy P/E null DRAFT. 출시 NO_GO.
5. **11/10 공식 출시는 현재 미입증.** 더 많은 합성 PASS 수보다 프로세스 포함 종료·공개 dependency full closure·Firebase/고지와 운영 복구 실증이 우선. TASK-026/028은 HOLD 유지. 원본 앱후보0e632c5/서버8d31ca3 변경 금지.

**CODE_PATCH_PASS / AAB_READY=false / SIGN_ATTEMPT=0/1 / NO_PLAY_PUBLISH / NO_LIVE_DEPLOY / NO_REAL_PURCHASE / NO_PAID_AI / PRODUCTION_NO_GO / TASK-026 HOLD / TASK-028 HOLD.**
