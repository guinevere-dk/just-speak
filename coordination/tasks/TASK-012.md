# TASK-012 — Play 1.1.9(88) 서명 AAB의 비밀 비접근 사전검사·출력 격리 안전성 정비

- 작성자: ChatGPT
- 작성일: 2026-10-31 (Asia/Seoul)
- 상태: **PASS (정적 Preflight·signing 실행 차단 한정)**
- **권장 Codex 모델: GPT-6 Astra / Ultra** — PowerShell 서명 wrapper, Gradle 출력 경계·인증 flag·Firebase 입력·바이너리 신원 검증 등 출시 보안 관련 작업. 필요없는 광범위 변경은 금지.
- 저장소: `guinevere-dk/just-speak`; 기준 브랜치: `codex/isolated-learning-transfer`.
- 선행 TASK-011 제한적 PASS 검토 커밋: `209f2cc20c0a0a751f4898c8b19623b993b24cc6` (이후 CURRENT 갱신 커밋 정상).
- **PRODUCTION_GO=false. 실제 signed AAB 생성·서명키/Firebase 외부 파일 내용 열람·Play 업로드/게시·Render 배포는 이번 작업에서 승인하지 않는다.**

## 배경 및 해결해야 할 정확한 결함
2026-10-31 Play 직접 읽기 확인: Alpha 1.1.8(87)은 테스터 제공, 전체 67개 번들 최고 versionCode 87, 당시 88 충돌 없음, 한국 일회성 상품 5/15/30 가격·buy 일치. **결제 계정 긴급 경고**는 원인·판매 영향이 아직 미확인이다. 현 작업 소스는 1.1.9(88), `com.justspeak.app`이며 TASK-006~008의 `devLocal` Android36/x86_64 Debug QA만 PASS. 실제 Play용 **ARM64/내부 Play signed AAB**는 아직 없다. 법률 고지 개정 시행일·현재 설치 87과 신규 문구 정합성도 최종 승인 전이다.

현재 `scripts/buildAndroidPlayBundle.ps1`의 `Build`는 고정 `android/app/build/outputs/bundle/internalPlayRelease/app-internalPlayRelease.aab`, 고정 `.local-beta/verification-client-20261017/signed/gradle-redacted.log` 및 `identity.json` 경로를 사용한다. 다른 버전의 보존된 산출물·기존 Android Gradle intermediate·native codegen/cache를 덮어쓸 수 있다. `VerifyConfig`도 외부 upload keystore/DPAPI 암호를 읽는다. TASK-007/008의 isolated `devLocal` wrapper는 **인증/결제 OFF인 .dev 디버그 전용**이므로 이를 그대로 Play signing 빌드 증명에 사용하면 안 된다.

이번 목표는 **비밀/실계정에 접근하지 않고 release wrapper의 현재 실패 위험을 분석·패치하여, 차후 사용자가 signed AAB를 명시적으로 승인할 때만 안전하게 실행할 수 있는 엄격한 비변경 Preflight + 출력 충돌 차단 계약**을 만든다. 실제 signed Build는 실행하지 않는다.

## A. 기존 빌드·정책·인증/출력 경계 감사
1. `AGENTS.md`, `coordination/PROTOCOL.md`, `coordination/CURRENT.md`, TASK-005/006/007/008/009/010/011 보고·PASS, `npm run workspace:check`, git branch/HEAD/status/ff-only 동기화. 기존 untracked `.local-beta`, Android outputs, Gradle cache, 개인 녹음·DB, signing 파일 모두 보존한다. 강제 reset/clean, 백업 이동·삭제 금지.
2. `scripts/buildAndroidPlayBundle.ps1`, `android/app/build.gradle`, `internal-play-canary.gradle`, `firebase-client-config.gradle`, `local-fast-development.gradle`, `scripts/firebaseAndroidClientConfig.cjs`, `scripts/androidIsolatedQa.cjs`와 init.gradle, root `android/settings.gradle`, `android/gradle.properties`, `android/play-upload-signing-policy.json`(공개 예상 인증서 fingerprint/정책 상수만), `docs/releases/1.1.8-87.json`, Expo/Hermes entry, Android package/build flavor를 **저장소 소스에 한해** 감사하라.
3. 기존 wrapper가 signing input 검증 전후 언제 `Gradle`, `android/app/build/outputs`, `.local-beta/...`, autolinking, codegen, `.cxx`, `~/.gradle` 등 쓰기를 발생시키는지 정확한 출력 경로/충돌 가능성을 표로 정리. 경로 확인은 저장소의 기존 스크립트/코드·안전한 임시 synthetic fixture만 사용. **실제 외부 upload 키·DPAPI 비밀번호·Firebase config 내용, 외부 파일 원본·해시·위치·로그를 열거나 표시하지 말 것.** 파일 존재·권한 등도 외부 경로를 무단 탐색하지 말라.
4. Play signed 변형은 기존 정책대로 `internalPlayRelease` + `InternalPlayCanary` + `TransferWorkspace` + `AccountVerificationClient` + `AccountAiVerification` + `AccountBilling`, versionCode88, `arm64-v8a`만을 평가한다. 서버나 실제 Play 가격·현재 88 가용성 재확인 없이 결제 기능 출시 가능하다고 주장하지 말 것. 구독·상품·무료회차·개인정보 처리 정책/시행일, Firebase project/client/app, 패키지/업로드 서명 fingerprint를 임의 변경하지 마라.

## B. 비밀 비접근 Dry Run / 격리 Preflight 구현
1. 새 **별도 명시적 preflight 경로**(예: `-Mode Preflight`, `scripts/preflightAndroidPlayCandidate.ps1` 또는 CJS)가 (a) **서명키/DPAPI/Firebase 외부 파일을 읽기 전에**, (b) Gradle/build·계정/네트워크·서명 호출 전에, (c) 기존 보관 출력과 충돌 여부를 빠짐없이 평가하도록 만들라. Preflight는 signing/fingerprint/실제 Google 인증을 검증했다고 주장하지 않으며 이 항목은 `NOT_VERIFIED`.
2. Preflight 입력: 의도한 source SHA, app.json/appVersion/Gradle의 1.1.9/88·package, 10/31 Play 관찰의 versionCode(88은 '당시 미사용'일 뿐 **이번 조회/예약 완료 아님**), 내부 Play variant/flags/ABI, **Git 제외 고유 신규 출력 루트**, 정확한 Android resource/codegen/Gradle/manifest/native output과 최종 identity/log 후보 위치. UI/메시지에 외부 비밀 경로나 값 불출력. 입력 미지정/공백/불명 형식/브랜치 불일치/기존 파일·symlink·hard link/다른 빌드와 공유 output은 fail-closed.
3. 기밀 material을 쓰지 않는 **synthetic fixture**로 출력 충돌 검사를 수행하라. 기존 AAB/identity/log/Gradle intermediate/snapshot 등을 sentinel hash로 만들어 새 preflight가 실행 전 거절하는지, 거절 전후 sentinel hash/mtime이 불변인지 확인. 실제 사용자 캐시/산출물 대신 새 임시 root만 사용. 출력 격리를 'AAB 파일만 다른 경로로 복사'하는 방식으로 해결했다고 선언하지 말 것. **Gradle에서 실제 intermediate부터 final 파일까지 격리할 수 있는지**를 계약/정적 증거로 분리.
4. 기존 `scripts/androidIsolatedQa.init.gradle`은 `devLocal`만 허용하므로 그대로 signed `internalPlayRelease`의 검증이라고 재사용하지 않는다. 별도 narrowly scoped Gradle init/check가 필요하다면 exact `:app:bundleInternalPlayRelease`, auth+AI+billing flags true, versionCode88, ARM64, 인증/서명 검증 ON을 보호하고 다른 variant·`unsignedPreview`·debug/서명 바이패스·`devLocal`·prod env 변수를 거절할 것. 적용 가능한지는 **정적/무해 synthetic Gradle 테스트**까지만 판단. native CMake/React Native autolinking이 custom buildDirectory에서 오염·충돌한다면 즉시 `BLOCKED_NATIVE_ISOLATION`, 안전한 실행 경로를 확보했다고 주장하지 말라.
5. **현재 기본 Build/VerifyConfig의 보존 산출물 덮어쓰기 위험을 fail-closed로 차단할 대책**을 마련하라. 안전한 신규 빌드 계약을 강제하되 기존 signed wrapper의 Play package/version/서명/내부 계정/결제 제한은 약화하지 않는다. `-Mode Preflight`가 외부 파일/자격 없이 exit0로 끝나더라도 그것은 정적/경로 준비 검사만이다. 기존 서명 wrapper의 직접 `Build`가 불변 보호를 우회하면 릴리스 도구 준비가 PASS가 아니다. 설계상 불가능하면 실제 빌드를 BLOCKED로 기록하고 위험한 기본 경로는 실행하지 않는다.
6. 외부 Firebase 설정을 없애거나 가짜 `google-services.json`, dummy OAuth/서비스 계정·dummy Play key를 빌드에 넣어 우회하는 행위 금지. `-Mode VerifyConfig`는 기존 wrapper에서 키를 실제 읽으므로 **이번에 실행 금지**. 실제 signing까지 통과했다고 주장하지 않는다.

## C. 보안·계약 부정 테스트
- Preflight에서 실행 flags 6개 중 하나라도 누락/혼합, 다른 package/applicationId, versionName/code drift, 87 재사용/88 충돌 알림, ABI 임의 확장, `unsignedPreview`, debug/LocalFastDevelopment, 허용치 않은 출처 branch/source SHA, 외부 config가 제공되지 않은 상태의 sign 요청을 각각 fail-closed.
- 입력 경로 traversal, symlink/junction/hard link, 기존 고유 root/출력/로그 오염, 두 동시 빌드 예약 충돌, 제3자 root/outside repo, Windows 대소문자 경로/상대 경로, cache/codegen 고정 경로 공유를 부정 검사. 기존 output과 source file hash/mtime 불변 검증. 보안 결함이 있으면 사용자가 승인하더라도 자동 실행할 수 없는 `NO_GO_SIGNING_WRAPPER`로 명시.
- Preflight가 자동으로 external file / DPAPI / env secret / credential / Google Play/Render/HTTP를 요청하지 않음을 mock/spy/정적 call graph 검증, 출력 JSON/로그에 계정 이메일·개인정보·키/경로/원문이 없음을 확인.
- 기존 Play upload 서명 certificate/hash 검증, release flag/default-off 정책, 앱/AI/계정·구매 제한, 고객 data/Android QA scripts에 영향을 주지 않는지 기존 Jest + 필요한 격리 PowerShell/Node 테스트. 서명 알고리즘·keystore 처리·별도 외부 입력 파일을 변경하지 않도록 한다.

## D. 결과·의사결정 및 출력
1. `coordination/reports/TASK-012-OUTPUT-INVENTORY.md`: 모든 예상 빌드 intermediate/산출물/로그/원시 input·cache 공유 경로, synthetic 충돌 재현, 수정된 불변조건, 아직 안전 보증 불가한 부분(특히 RN codegen/CMake 및 signing).
2. `coordination/reports/TASK-012-PREFLIGHT.md`: **비밀/파일 접근 없이 실행 가능한 안전한 사전검사 명령**, 결과 JSON(일반 source SHA/버전/flag만), 차후 별도 signing 승인이 필요한 조건. 현재 Play 88 미사용 증거는 10/31 당시 값이며 업로드 직전 직접 재조회가 필요하다고 명시.
3. `coordination/reports/TASK-012-RESULT.md`: 구현 SHA, 실제 변경 파일과 최소 방어 코드, 테스트 통과/실패, preflight는 무엇을 검증하고 **무엇을 검증하지 않았는지**, `SIGNED_AAB=false`/`PLAY_UPLOAD=false`/`PRODUCTION_GO=false`, P0 billing-account warning·법률/서명/Firebase/실기기·운영 독립 backup/전체 writer fence/실거래 E2E 미해결.
4. `coordination/reports/TASK-012-TESTS.json`: 이번 검사 고유 파일/테스트/시도·원본 로그 hash·최종 대체 재실행, output sentinel/경로 collision 음성 결과. 새 PowerShell preflight를 **서명값 없는 새 임시 입력**으로만 실행.
5. `npm run workspace:check`, `npx tsc --noEmit`, 관련 Android signing/Release version/Firebase/devLocal/보안·앱 정책 테스트, 변경된 스크립트 syntax/unit 경계 확인. App/Server 실행 소스·policy/상품/모델/가격/버전/데이터 보존·운영 서버 변경은 하지 않는다. 전체 앱 테스트는 필요에 따라 실행하되 TASK-011 795와 중복 가산 금지.
6. 구현 commit과 보고서+CURRENT REVIEW commit 분리, git fetch/ff-only/normal push 및 remote SHA 확인. Codex는 PASS/운영 GO 선언·다음 작업 시작 금지.

## 안전 규칙/남은 P0
이번 TASK는 **코드·합성 검사·정적 Build preflight의 자동 승인을 받은 것**이고 Play용 signed Build/DPAPI/keystore/Firebase 입력 사용 또는 실제 AAB 제작 승인으로 확대하지 않는다. Play/Render/Firebase/Cloudflare/OpenAI 운영 UI·계정·상품·설정 변경, 실결제/RTDN/유료 AI/삭제·백업/고객/운영 DB 접근, 서명 wrapper Build/VerifyConfig, 개인 기기/녹음 접근/출력 덮어쓰기/유료 설치/force push 금지.

P0 Play 결제 계정 긴급 경고는 계정 소유자의 원인/판매 영향 확인이 필요하다. 개인정보 정책의 실제 개정 시행일·기존 사용자 고지/청소년 결제·유료 삭제/법정 보존은 제품/법률 승인 필요. 운영 전역 writer lease/독립 암호화 backup·동일 키 복구 및 외부 결제/삭제 watermark, Linux Node24.22.1·Play/RTDN/AI·실기기 E2E/ARM64도 별도 증거가 필요하다.

## ChatGPT 검토
미검토. 실제 immutable output/signed Build 금지·Preflight의 secret 비접근·표면/문구/Android 기존 wrapper 계약 불변·부정 테스트/출력 collision 및 생산 NO-GO를 확인한 뒤 PASS/REWORK 판정.


## ChatGPT 최종 검토 — 2026-10-31

- **판정: PASS (정적 Play 사전검사·비밀 비접근·기존 signing Build/VerifyConfig 안전 차단과 synthetic output collision 검증에 한함)**. **`BLOCKED_NATIVE_ISOLATION` / `NO_GO_SIGNING_WRAPPER` / `SIGNED_AAB=false` / `PLAY_UPLOAD=false` / `PRODUCTION_GO=false` 유지**. TASK-012 완료는 실제 빌드 안전성, 버전88 사용 가능, Firebase/키 승인, ARM64 signed AAB 또는 Play/운영 GO가 아니다.
- 검토 구현 커밋 `985af2233937e3fd168924100015a8a0e3ae8263`; 보고 커밋 `eff025714ad3d3e3efc213a104f1a1c4fb1d5caa`. 코드 변경: `scripts/buildAndroidPlayBundle.ps1` 및 `scripts/androidPlayPreflight.cjs`, 보안/프로세스 테스트. Android/Gradle/Firebase 설정, 앱·서버 실행 소스/결제·정책·버전/의존성/운영은 변경 없음.
- **직접 코드 검토**: PowerShell wrapper의 parameter binding 뒤 `$Mode -ne 'Preflight'`는 기존 credential path/default 해석·hash·DPAPI·로그·Gradle 실행문 앞에서 무조건 exit1. Preflight도 별도 Node 검증으로 넘긴 후 exit하므로 legacy build body로 fallthrough하지 않는다. 이전 signing/hash/certificate/manifest 검증 본문은 보존되어 있지만 **실행되지 않았다**. Node `androidPlayPreflight.cjs`는 source HEAD/branch/clean index, 알려진 Git 설정 주입/숨김 index flag, 1.1.9(88)/com.justspeak.app, internalPlayRelease+5개 필수 auth/AI/billing flags, 단일 ARM64, Git 제외 고유 신규 후보 root, 경로/link/기존 파일 충돌·환경변수 이름 검증을 수행. 모든 성공에도 `buildAllowed:false`, `reserved:false`, `routingApplied:false`, `NO_GO_SIGNING_WRAPPER`을 반환하며 외부 secrets를 인자로 받지 않음. trust boundary는 설치된 PowerShell/Node/Git 및 local metadata이며 악의적 실행파일·동시 교체 보호/실제 원자 예약은 아님.
- **기술적 blocker를 숨기지 않음**: RN settings fixed `android/build/generated/autolinking`, node_modules native codegen/CMake 기존 build 경로, Gradle library/includes/Metro/cache, Firebase generator의 `android/.../build/.../generated/res` 경로 제약. app Gradle output만 다른 위치로 옮기거나 완성 AAB를 복사하는 방식은 안전한 native isolation이 아님. 해당 라우팅/예약·전체 빌드/서명/키·Firebase 실검증 미구현이므로 실제 Build를 차단한 것 자체를 이번 범위에서 PASS로 판정한다. 외부 OS에서 직접 Gradle 호출까지 OS 차단됐다고 주장하지 않는다.
- **테스트 집계 독립 확인**: `TASK-012-TESTS.json`의 `finalSuites` 23 **고유 파일, 402 PASS/0 FAIL/0 SKIP**을 사례별 재계산. 기존20/246, wrapper AST1/5, 신규2/151(단위138+실제 PowerShell/Git 합성13). 중간 실패/미완료 실행 28개 이력은 최종 집계로 대체했고 가산 안 함. 합성 보존 sentinel hash/mtime과 런처 환경·비밀 비접근 부정 테스트가 기록됨. TypeScript/workspace/node syntax/PowerShell AST/diff-check PASS는 Codex의 로컬 실행 증거; ChatGPT가 실제 키·Gradle·원본 Windows PC에서 재실행하거나 실서명 검증한 것은 아니다.
- **운영 P0 지속**: Play 결제 계정 긴급 경고 원인/판매 영향 미확인, 개정 개인정보 방침 실제 시행일·기존87 고지/청소년·유료 탈퇴 및 법적 보존 승인, Firebase 입력 및 upload signing 외부 키의 승인된 경로/ARM64 signed AAB, 업로드 직전 88 현황, 실제 결제·RTDN·AI/환불 E2E, Render 목표 Linux Node24.22.1/전역 writer fence/독립 백업·동일 키·외부 삭제/결제 watermark·격리 실복구. 최신 서버 로컬 코드/합성 PASS를 현재 Live 배포로 취급하지 않음.
- **다음 TASK-013**: 비밀/서명 없이 **출력 격리 가능한 폐쇄형 별도 Android 빌드 작업공간/고정 RN codegen 경계**를 검증하고, 원자 예약/기존 자료 불변/Gradle·캐시·native staging 경로를 구체적으로 막는다. 여전히 signed Build/VerifyConfig·실제 Firebase/키·AAB 및 Play 업로드·운영 변경 금지. 실행 경로가 증명되지 않으면 정확한 blocker와 fail-closed 상태를 유지하라.
