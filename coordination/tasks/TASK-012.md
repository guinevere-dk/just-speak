# TASK-012 — Play 1.1.9(88) 서명 AAB의 비밀 비접근 사전검사·출력 격리 안전성 정비

- 작성자: ChatGPT
- 작성일: 2026-10-31 (Asia/Seoul)
- 상태: **READY**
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
