# RELEASE-004-LOCAL-AAB88-RUNNER-02 — 실제 동결 서명 runner의 첫 차단 원인 확정

- 작성: ChatGPT / 2026-11-07 KST
- 상태: **READY**
- 권장 모델: **GPT-6.1 Sol / High** (필수 아님, 실제 사용 모델/추론은 확인된 범위 보고)
- 협업 브랜치: `guinevere-dk/just-speak` / `codex/isolated-learning-transfer`
- 기준: LOCAL-AAB88-PATH-01 보고 HEAD `bbb98aa19459786b3c3566a904993c96882727d4` 및 ChatGPT 새 READY 커밋을 clean ff-only 동기화.

## 과제 — 가짜 차단을 제거하고 실제 차단 하나를 특정

이전 후보 launcher의 fixture는 PASS지만 AAB 생성 기능이 없다. 또한 현재 `androidPlayPreflight.cjs`가 요구하는 QA helper2개는 고정 앱88에 없다. **그러나 실제 동결 서명 runner는 다른 Source/Control 계약을 가지고 있다.** 이 차이를 풀지 않고 새 staged-root runner/앱 변경을 승인받으려 하면 불필요한 경로 교체가 된다.

**최종 성과:** 기존 동결 runner만으로 이미 승인된 QA용 `internalPlayRelease` AAB 1회 시도가 가능한지, 아니면 **처음으로 실제 막히는 정확한 관문 하나**가 무엇인지, 위임 가능한 공개 증거로 판정한다. 결론을 `기존 runner 경로 유지 / 수정 필요·정확한 위치 / 아직 증명 불가` 중 하나로 내린다. HG 계측기 추가·일반 fixture 증식·새 계획 JSON 반복은 하지 않는다.

## 확인할 기준

1. `AGENTS.md`, `coordination/PROTOCOL.md`, `CURRENT.md`, RELEASE-004 승인서, LOCAL-AAB88-PATH-01 RESULT/ChatGPT 검토, TASK-018·019·025 결과를 읽는다. `npm run workspace:check` 및 git status/remote/fetch/clean ff-only. 미커밋/미추적 자료와 보호 APK/AAB/캐시/키/로그는 보존한다.
2. **앱** `release/minimal-88-20261103 @ 0e632c59d775e072936044d5dce247ae74fb8cc2`. **서명 runner** `release/isolated-play-signing-20261104 @ b48b187cc959e177dea71d8363c3daacdee7bfad`. **협업 후보** 이 지시 직전 HEAD. 대상은 `com.justspeak.app` 1.1.9(88), `internalPlayRelease`, `arm64-v8a`, 5개 account/billing flags만. `P/E=null`이므로 QA-only이다.
3. 필수 소스: 고정 runner의 `scripts/buildAndroidPlayBundle.ps1`, `scripts/playIsolatedPreflight.ps1`, `scripts/playWindowsJob.cs`; 고정 앱88의 공개 소스, 그리고 협업의 `scripts/androidPlayPreflight.cjs`, `scripts/androidPlayLocalAab88/launcher.cjs`. 실제 각 branch/Git blob SHA와 정확한 차이를 기록한다. **동결 runner `Assert-PlayIsolatedSource`는 자체 branch/HEAD 및 앱88 baseline 차이 allowlist가 있고, `Build` 코드도 조건부로 존재한다.** 협업 wrapper의 무조건 NO_GO와 혼동 금지.

## 작업 순서와 한계

1. 먼저 **helper 2개가 실제 release 실행 경로에 import/호출되는지** 고정 앱88과 동결 runner의 추적된 소스 참조로 확인한다. `androidPlayPreflight.cjs`의 SOURCE_FILES 목록이 더 최신이라는 이유만으로 필수 runtime 입력이라고 하지 않는다. 고정 앱88에 없던 파일을 source SHA를 유지한 채 주입하거나 Git 관측을 mock해서 PASS로 만들지 않는다.
2. 동결 runner의 **실제 preflight 흐름**을 source-level control-flow로 확인한다: branch/HEAD/diff allowlist, public manifest와 lock/npm/Maven 선택 검증, SDK/JDK/native/쓰기 root, 비밀 접근 시점, Gradle·서명. 각각 어느 파일/조건에서 first STOP인지 구분한다. Release `--dry-run`도 키 접근할 수 있으므로 호출 금지. 기존 `scripts/aab88_public`의 BOM/variant fix가 동결 runner에 자동 적용됐다는 주장 금지.
3. 기존 공개 manifest(TASK-025의 14,918파일 등)와 동결 runner 기대 schema/sourceSha·manifest hash·물리 계보가 실제로 결합 가능한지 **읽기 전용** 비교한다. 없다면 첫 부족 입력을 경로/속성 단위로 특정한다. 전체 의존성을 무작정 재해시·복제하거나 실제 최신 설치 상태를 추정하지 않는다.
4. 의미가 있다면 **작은 비밀 비접근 read-only 검증기** 또는 독립 비교 시험을 협업 브랜치에 추가해 실제 두 고정 Git commit/blob의 일치·불일치 근거를 남긴다. 변경이 필요 없으면 **코드 변경 0도 허용**한다. 단, 해시/경로/브랜치 검사에서 synthetic Git mock 성공을 실제 고정 runner PASS로 둔갑시키지 않는다. frozen 앱·runner 변경, 새 runner/새 계약 생성은 이번 범위 밖이다.
5. 최종 보고를 **한 페이지**로 작성: (A) 실제 runner는 두 QA helper를 요구하는가 `YES/NO/UNKNOWN`, (B) 기존 wrapper가 Build를 무조건 차단하는가 `YES/NO`, (C) 첫 real blocker의 정확한 조건과 증거, (D) 이미 승인된 AAB 0/1을 사용하기 전 추가로 필요한 **하나의 최소 작업/owner 결정**. 출시용 최종 AAB가 아니라 QA 전용이며 실비밀/실 AAB 검증 전에는 GO 금지.

## 이번 금지 및 검증

- **CI/Gradle/실제 AAB·APK 빌드/서명/기기 설치 0회, 새 full staging/캐시 복사·다운로드 0회, upload key/P12/DPAPI/Firebase 암호·운영 DB·고객 데이터 접근 0회.** Render/Play 수정·실구매·유료 AI 없음. 원본/이전 fixture·generated 증거 삭제 없음.
- AAB 빌드·서명 조건부 승인 **0/1 미소진**, HG02/HG04 CI 승인 소진 유지, Track B·TASK-026/028 HOLD. `AAB_READY=false`, `PRODUCTION_NO_GO` 유지.
- 필요한 focused 검증과 `npm run workspace:check`, 가능 시 TypeScript/구문·diff/비밀 검사만. 이미 통과한 177 fixture 테스트를 이유 없이 재실행·합산하지 않는다.
- `coordination/reports/RELEASE-004-LOCAL-AAB88-RUNNER-02-RESULT.md`에 실제/미실행 근거·구현 SHA(변경한 경우)·다음 단일 작업 제안을 보고. `CURRENT.md` REVIEW로 일반 push 후 원격 SHA 확인, 다음 TASK 없이 중단. 코드가 미변경이면 증거 보고 커밋만 허용한다.

## ChatGPT 검토

대기. 기존 동결 runner의 first blocker가 실제 근거로 구분됐는지 검토한다.
