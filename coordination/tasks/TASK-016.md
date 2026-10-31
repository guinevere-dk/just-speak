# TASK-016 — 매일 오픽 1.1.9(88) 짧은 독립 빌드 경로 사전검사와 실제 실행 승인 범위 고정

- 작성자: ChatGPT
- 날짜: 2026-11-01 (Asia/Seoul)
- 상태: **READY**
- 권장 Codex 모델: **GPT-6 Astra / High**. 운영 비밀·서명·전체 native build를 다루지 않는 제한적 코드 및 검증 작업. 범위가 native/서명으로 확대될 때는 자동 승격하지 말고 중단 후 새 지시를 받는다.
- 저장소: `guinevere-dk/just-speak`, 브랜치 `codex/isolated-learning-transfer`.
- 기준: TASK-015 제한적 PASS / SHORT INDEPENDENT ROOT Option A (승인 전 실행 STOP). 현재 CURRENT 갱신 뒤 최신 HEAD에서 fetch/ff-only로 동기화한다.
- **SIGNED_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_DEPENDENCY_ISOLATION / BLOCKED_NATIVE_ISOLATION** 유지.

## 사용자 분류 정정 — SideClock 지급 알림은 매일 오픽 출시 P0가 아님
사용자 직접 확인: 2026-10-31 관찰된 Play Console의 **결제 계정 긴급 알림은 SideClock의 수익금 지급 절차**와 관련되며, 사용자가 별도로 처리할 사항이다. **이 특정 알림을 매일 오픽 기술 작업 중단 사유나 이번 TASK의 P0로 사용하지 않는다.** 당시 원인 미확인 보고는 역사 기록일 뿐이며 [TASK-015-OWNER-GATES 정정](../reports/TASK-015-OWNER-GATES.md)이 최신 분류다. 해당 SideClock 지급·결제 프로필·신원/계좌 정보·경고 상세 조회는 이번 TASK에서 절대 하지 않는다. 단, *매일 오픽 자체의* 판매/결제 불가 증거가 별도로 새로 나오면 그 사실만 새 출시 P0로 보고하라. **이 정정은 매일 오픽의 Google Play Billing 실제 E2E/정산이 성공했다는 증거가 아니다.**

## 목적 — 문서만 늘리지 않고 승인 전에 실제 구현 가능한 범위 끝내기
TASK-015는 A/B/C 중 A(짧은 별도 물리 작업공간)을 조건부 추천했다. TASK-013은 실제 원본 Git의 **473개 공개 소스, 6,570,463 bytes**를 독립 물리 파일로 복제했지만 현재 그 이전 후보는 일회용 보존 자료다. TASK-014는 lock 876위치와 설치 865 manifest를 대조했지만, 실 dependency 복제0, 240자 초과 후보 경로603, native `.node` 9, Node/Gradle 중첩 `require.resolve({paths})` 미지원, 전체 file SHA provenance 없음. TASK-012 서명 wrapper의 `Build`/`VerifyConfig`는 의도적으로 무조건 차단돼 있다.

**TASK-016의 단 하나 목표:** 실제 서명·Gradle·외부 경로 쓰기 없이, A안을 **작동하는 안전한 dry-run 경로 검사와 작은 합성 원본/의존성 물리 복제 실험**으로 구체화하여, 사용자가 나중에 승인할 정확한 외부 경로/파일 범위/실행 단계와 남은 blocker를 결정한다. 단순 문서 찬반이나 또 다른 거대한 Node 모듈 보안 hook 개발에 그치지 말 것. 아직 승인된 짧은 외부 root가 없으므로 **실제 프로젝트/dependency를 외부 폴더에 복제하는 실행은 금지**한다.

## 1. 시작·현 상태 보존
1. `AGENTS.md`, `coordination/PROTOCOL.md`, `CURRENT.md`, TASK-012~015 구현·PASS/보고서/출시 NO-GO, `scripts/androidPlayPreflight.cjs`, `androidPlayIsolatedWorkspace.cjs`, `androidPlayDependencyIsolation.cjs`, `buildAndroidPlayBundle.ps1`, `android/settings.gradle`, `package.json`/`package-lock.json`, `.gitignore`, `TASK-015-PATH-MODEL.json`을 확인.
2. `npm run workspace:check`, `git status --short --branch`, origin URL/branch, fetch/ff-only, dirty/untracked 사전 보호. 기존 `ee29...` 후보, 다른 `.local-beta`, `android/build`, `node_modules`, `~/.gradle`, 기기, 고객/실제 음성·DB·키·개인파일은 수정·삭제·복사·재사용하지 않는다.
3. 목표 Play 후보는 `com.justspeak.app`, 1.1.9(88), `internalPlayRelease`, `arm64-v8a`, 명시적 InternalPlayCanary/TransferWorkspace/AccountVerificationClient/AccountAiVerification/AccountBilling 플래그로 고정. 현재 Play에서 88이 비어 있는지는 **TASK-009 당시 관찰**이며 이번 native/업로드 승인 아님.

## 2. 가장 작은 실제 코드 산출물 — 읽기 전용 short-root dry-run
1. 새 `scripts/androidPlayShortWorkspacePlan.cjs` (또는 동등한 최소 CJS) 구현. **기본 실행과 모든 허용 CLI는 dry-run만**; 어떠한 실 external root/기존 candidate/root, source 또는 node_modules 복제/Gradle/SDK/서명 프로세스도 실행하지 않는다. `--execute`, `--create`, `--copy`, `--build`, `--sign`, `--resume`, `--cleanup`, `--force`, `--approve` 등은 무조건 거절. Node start 전 loader/환경 우회가 없는 trusted test launcher 범위를 명확히 하라.
2. 입력은 **문자열 가짜 후보 경로** 또는 추후 소유자가 승인할 새 short-root의 **경로 계획 문자열**만; 기존 실제 외부 경로의 존재/내용/ACL/키를 탐색하지 않는다. Windows 절대 경로, 정규화·대소문자 alias, reserved name, traversal, junction/link의 '미검증' 분리. `C:\\b\\t16` 같은 예시는 **실제 생성/승인 경로가 아니라 path-length 테스트용 literal**.
3. 현재 Git tracked 공개 source만(필요하면 Git object/hash 및 앱 Play entry의 *literal* asset reference) 읽어 `1.1.9(88)` source SHA, 공개 source/asset 항목수, Play entry vs dev-only synthetic audio 차이와 **완전한 Metro/native closure 미확인**을 출력. dev audio 파일의 실제 바이트·녹음/ignored/private 파일을 열거나 copied asset으로 허용하지 않는다. Git 추적 여부 외에 dynamic require/platform entry를 알 수 없으면 `ASSET_CLOSURE_NOT_VERIFIED` 유지. `SOURCE_COPY_COMPLETE_ONLY` marker를 `BUILD_READY`로 바꾸지 않는다.
4. TASK-014 603 long-path라는 과거 관찰/112/218자 상대 길이 임계 모델을 출처 표시해, 가짜 새 짧은 경로의 prefix 차이와 가능한 감소 범위를 **정적 계산**한다. 승인 전에는 root 존재/짧은 native 생성경로/Win32 SDK 호환을 실측했다고 주장하지 않는다. 과거 865 package manifest와 9 .node/11 플랫폼 optional도 메타데이터 출처 그대로 두고 실 설치 파일을 광범위 재스캔하지 않는다.
5. 순수 dry-run 결과 스키마에는 `sourceSha`, `applicationId/versionCode`, `mode=DRY_RUN_ONLY`, `candidatePathCreated=false`, `candidateReserved=false`, `fileCopyCount=0`, `inputManifestStatus=INCOMPLETE`, `dependencyStage=NOT_EXECUTED`, `nativeBuild=NOT_EXECUTED`, `buildAllowed=false`, `SIGNED_AAB=false`, `PLAY_UPLOAD=false`, `PRODUCTION_GO=false`를 항상 포함. 값이 없는 필수 데이터는 추정해 PASS 만들지 않고 FAIL_CLOSED/UNKNOWN으로 기록.
6. 최소한의 의존성·출력 안전 판단은 기존 TASK-012~014 코드의 **읽기 전용 공개 계약**을 재사용하되, 새 native launcher·custom `registerHooks`/Gradle plugin rewrite를 만들지 않는다. signing wrapper/`android/app` 설정·빌드 플래그/패키지/상품/개인정보 문구와 server 로직은 수정하지 않는다.

## 3. 새 합성 fixture에서만 물리적 경로/모듈 동작 확인
1. Git 제외 새 `artifacts/task-016-*` **합성 작은 저장소 및 더미 의존성 몇 개**에서 두 physical directories를 생성해 O_EXCL 바이트 복사, 독립 inode/file identity·nlink1·SHA256/mtime 보존, 정상/실패 중단 시 원본 보존을 실제 시험. **실제 앱 source 473개, 설치된 node_modules 28,708개 파일, Gradle cache를 복제하지 말 것**. 합성 fixture의 성공을 실제 app/source/Gradle dependency stage 성공이라고 주장하지 않는다.
2. 실제 Node 기본 `require.resolve` 및 `require.resolve(plugin,{paths:[require.resolve(rn/package.json)]})` **동일 형태**를 작은 합성 short-root/parent 구조에서 실행·비교. 다른 원본의 `node_modules` fallback이 발생할 수 있는 반례를 구성하고 절대 경로가 승인된 가짜 후보 안으로만 향하는지 확인. 실제 RN/Expo package script·Gradle/JDK/SDK/서명 호출은 금지. 특수 Node hook의 미지원 패턴을 우회 성공으로 꾸미지 말고 **표준 Node 해석이 되기 위한 파일 구조/출처 조건**을 명확히 기술.
3. PATH/TEMP/캐시, 240자 한계, 부모 fallback, symlink/hardlink/junction, 기존 root 충돌/중복 token, immutable source SHA, 권한 부족/중단·원본 mutation을 **합성** 부정 검사하고 dry-run/fixture의 두 범위를 독립 출력. 합성 parent directory가 repo의 원본 node_modules를 발견하는 경우 즉시 reject. 임의 사용자 파일/외부 shell profile·real OS SDK 상태 변경 금지.
4. test-only write는 새로운 ignored `artifacts/task-016-*` 아래만 허용; 사전/사후 SHA+mtime sentinel과 실행환경 allowlist를 기록. 테스트 실패로 만들어진 증거/partial fixture를 자동 정리하거나 기존 작업 파일을 지우지 않는다.

## 4. 승인 패키지(아직 승인 아님)와 기술 STOP
- `coordination/reports/TASK-016-SHORT-ROOT-CONTRACT.md`: 합성 short-root/프로젝트 clone/일회용 원자 claim, 표준 Node/RN/Expo nested resolve의 경로·asset 문제와 남은 위험, Windows 240자 모델, 실제 프로젝트 파일/Gradle/SDk·JDK 단계가 왜 미허용인지 근거 포함.
- `coordination/reports/TASK-016-OWNER-ACTION.md`: 다음 실제 실행의 **분리된 승인 단위**를 간단하게: (A) 소유자가 직접 새 짧은 실제 경로 제시/기존 파일 보존 승인, (B) 공개 source(정확한 manifest)와 공개 installed dependency별 hash·읽기/복제 범위·최대 파일/bytes/디스크 상한, (C) 필요 시 Gradle cache/SDK read-only inventory, (D) native 일회 실행, (E) Firebase 입력·서명·Play/운영/실거래. 단계 A의 동의가 B~E를 자동 허용하지 않으며, **이번 TASK는 어느 단계도 실제 수행하지 않음**.
- `coordination/reports/TASK-016-TESTS.json`: 고유 Jest/fixture 테스트수와 변경 전후 해시, 재실행 대체, dry-run 외부 경로 비접근·기존 source/input/QA 보존 증거, 제외한 실물/native 미실행 목록.
- `coordination/reports/TASK-016-RESULT.md`: 구현 SHA, 실제 수정 파일, 코드는 dry-run+합성만인지, `NEXT_STEP_KIND=NEEDS_EXPLICIT_PATH_AND_COPY_APPROVAL`, 실 작업에 남은 파일 출처/OS sandbox/Gradle/SDK 차단과 출시 GO=false. SideClock 정산 알림은 매일 오픽 P0에서 제외했다고 한 번 기록하고 반복 조사하지 않는다.
- 실제 Play 결제/RTDN/AI·Firebase/서명/ARM64 AAB/실기기, 개인정보 개정 시행일·기존 Alpha87 사용자 고지·미성년 구매/유료 탈퇴/보존, Render 현재 Live 대비 신규 서버 격차·전역 writer fence/독립 backup/같은 키/외부 구매·삭제 watermark·목표 Linux Node runtime 등 **매일 오픽 고유의 출시 P0는 유지**한다.
- 검증: `npm run workspace:check`, `npx --no-install tsc --noEmit`, 이번 새 code+Jest 합성 경로 부정 사례, 기존 short preflight/서명 gate/React Native 버전/ASSET 범위 관련 핵심 회귀, `git diff --check`. 이전 TASK-014 583 PASS를 중복 계산하지 않음. 안전한 실물 빌드를 위해 네트워크 설치·기기·Gradle/SDK/서명 runtime을 추가하지 않는다.
- 코드 구현 commit→결과/CURRENT REVIEW commit 분리, `coordination/PROTOCOL.md` 일반 push/원격 SHA 확인. Codex는 최종 PASS/REWORK·TASK-017 생성/운영 GO를 결정하지 않음.

## 강제 금지
**외부 짧은 경로 실제 생성·파일 복사, 실제 Git source/installed node_modules 의존성의 대량 물리 복제, 기존 TASK-013 candidate의 lease/source/marker 재사용·변경·삭제, 원본 Gradle caches/Android outputs·SDK/JDK/개인 파일 수정/삭제/광범위 탐색, signing wrapper Build/VerifyConfig 실행·차단 해제, ARM64/devLocal/release 네이티브 빌드/AAB/Play 업로드·게시, Firebase/DPAPI/keystore 열람·키 생성, Google Play/Render/Cloudflare/OpenAI 운영 변경, 실제 계정/유료 AI/RTDN/실구매·환불/실삭제·고객 데이터 접근, 유료 리소스·force push/파괴적 Git 명령 금지.**

## ChatGPT 최종 검토
미검토. 실제 수정된 JS가 외부 경로/비밀에 접근·생성하는지, source/asset/장경로를 실제 BUILD_READY로 오판하지 않았는지, 합성 Node nested `require.resolve({paths})`의 포착 범위, 다음 owner 행동이 정확히 분리됐는지 확인하여 제한적 PASS 또는 REWORK 판정.
