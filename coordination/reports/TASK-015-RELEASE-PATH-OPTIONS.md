# TASK-015 — 출시 빌드 경로 결정

기준 source `4bd64adb4154497291932a044de18b86874c9d75`, 2026-10-31 (Asia/Seoul). **추천은 Option A 하나다. 실행 결정은 현재 STOP이다.** TASK-014 custom resolver를 출시 필수 런처로 확장하는 작업은 중단하고, 표준 Node/Expo/Gradle semantics를 유지하는 짧은 독립 물리 작업공간을 다음 설계 대상으로 선택한다. 완벽한 OS sandbox를 달성했다고 주장하거나 서명 차단을 해제하지 않는다.

## 고정 사실과 근거

- `app.json`, `src/config/appVersion.ts`, `android/app/build.gradle`: `com.justspeak.app`,1.1.9(88). 후보 계약은 `internalPlayRelease`, 단일 `arm64-v8a`, InternalPlayCanary/TransferWorkspace/AccountVerificationClient/AccountAiVerification/AccountBilling 5flag다. `android/gradle.properties`의 기본 ABI는 여러 개이므로 향후 명시적 단일 ABI 공급·산출물 대조가 필요하다.
- 공개 `android/play-upload-signing-policy.json`의 upload certificate SHA256은 `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0`이다. 공개 정책만 읽었다. 실제 키·fingerprint 일치나 Firebase client input은 검증하지 않았다.
- wrapper source와 PowerShell AST를 재확인했다. 첫 non-Preflight gate는 credential 기본 경로/환경값 취급보다 앞에서 exit1하며, Preflight도 종료한다. **Build/VerifyConfig 실행0·수정0**. TASK-012의 NO_GO_SIGNING_WRAPPER 유지.
- TASK-006은 JS/Hermes·문구,007~008은 devLocal/debug/x86_64 합성 UI,009는 당시 제공자 metadata,010은 오프라인 이행,011은 등록 writer의 단일 프로세스 합성 fence,012는 정적 사전검사/차단,013은 source-only,014는 metadata/합성 module guard의 제한 PASS다. 어느 것도 현재 Play ARM64 signed AAB나 운영 GO가 아니다. [012 출력 경계](TASK-012-OUTPUT-INVENTORY.md), [013 설계](TASK-013-ISOLATION-DESIGN.md), [014 inventory](TASK-014-DEPENDENCY-INVENTORY.md), [014 containment](TASK-014-CONTAINMENT-TESTS.md)를 사용했다.

## A/B/C 비교

| 판단 기준 | A: 짧은 독립 물리 작업공간 — 추천 | B: 승인된 OS 격리 환경 | C: canonical repo 부분 출력 분리 |
| --- | --- | --- | --- |
| 현재 실행 판정 | STOP / NEEDS_OWNER_APPROVAL + 입력 BLOCKED | NOT_AVAILABLE_OR_NOT_VERIFIED | NO_GO_CANONICAL_BUILD |
| 출처 | 고정 Git source와 별도 검토된 dependency 파일 manifest 필요; lock만으로 부족 | image/toolchain/package provenance·반입 정책 필요 | 현재 설치본 출처/생성물 혼합은 그대로 |
| 기존 파일 보호 | 원본과 다른 file identity·nlink1·허용 파일만 새 root에 쓰기; 원본 읽기 대상도 제한 | 승인된 read-only mount와 쓰기 정책이 실제 적용됐다는 증거 필요 | hash는 사후 관찰; 이미 덮어쓴 캐시/생성물을 예방하지 못함 |
| Node/Gradle | 표준 resolver 유지; 원본 repo 밖이므로 그 ancestor fallback 경로 제거. 다른 ancestor/global/NODE_PATH는 여전히 검사 | 정상 resolver 유지 가능하나 guest 환경/경로 검증 필요 | 표준 resolver 호환되지만 원본 node_modules를 공유 |
| 긴 경로 | 예시에서106자 절감; 아래 계산 참조. 모든 native 경로 해결 아님 | Linux 경로 장점은 추정; 실제 guest/Windows signing 호환 미확인 | 최종 AAB staging만 짧아져 settings/codegen 경로에는 효과 없음 |
| Windows ABI | 현재9개 .node의 binary ABI·host 호환 확인 필요; 파일 복사만으로 검증 불가 | Windows용 binary를 Linux/WSL에 그대로 사용할 수 있다고 가정 금지 | 현 설치본 사용 가능성은 있으나 release/native 증거 없음 |
| settings/autolink | clone android/build와 clone dependency의 native build 경로를 유지하면 원본 고정 경로 충돌이 감소 | guest 전체 writer/input 경계와 autolink 경로 필요 | settings의 android/build/generated/autolinking, dependency codegen/CMake가 원본에 남음 |
| cache/SDK/JDK | clone 프로젝트 cache 및 별도 사용자 Gradle/Metro/temp 계획; 승인된 offline cache inventory·SDK 쓰기 검증 별도 | 설치·guest SDK/offline cache·자원 가용성 미검증 | 공유 cache/IDE/다른 writer를 충분히 보호하지 못함 |
| Firebase/서명 | clone android/.../build/generated/res 계약 유지 가능성; 실제 config·서명 입력은 별도 승인 | 안전한 secret 공급/host DPAPI 사용 가능성 미검증 | 기존 wrapper 잠금 해제만으로 안전해지지 않음 |
| 비용/복사량 | 과거 node metadata 하한485,199,354 bytes + 과거 공개 source6,570,463 bytes. 정확한 합계·새 whitelist/Gradle/cache 상한 아님 | image·SDK·VM storage/RAM 비용 미산정; 새 설치 금지 | 초기 복사는 적지만 원본 손상/재현성 비용이 큼 |
| 실행·실패 | 고유 새 root1회; 기존 root 충돌 시 중단; partial 보존·자동 resume/cleanup 없음 | snapshot/반출·실패 보존 정책부터 승인 필요 | 원본 generated/cache 변경 후 rollback이 안전하다는 증거 없음 |
| 사용자 승인 | 외부 경로·공개 파일 복제 범위·한도 개별 승인 필요 | 환경/feature 설치 및 실행은 별도 승인, 이번엔 탐색/설치 안 함 | 원본 mutable writes를 허용하는 승인을 기술적 안전 증거로 대체 불가 |
| 사업 P0 | 결제 경고·법률/고지 승인을 별도 충족 | 동일 | 동일 |

B는 이름만으로 사용 가능한 환경이 아니다. TASK-010의 과거 WSL Ubuntu/Node22.23.2 관찰은 승인된 Android SDK/Gradle/서명 환경 증명이 아니다. 이번에 OS 기능·VM·WSL·CPU/디스크·SDK를 새로 조회하지 않았다. A가 승인/입력 조건을 충족하지 못하면 B/C로 자동 fallback하지 않고 STOP한다.

## 경로와 리소스 closure

[PATH-MODEL](TASK-015-PATH-MODEL.json)은 문자열 계산과 Git 추적 공개 코드 분석뿐이다. 기존 후보 node_modules prefix 길이127, 허용 상대 길이112(240−127−1)다. **가짜 예시** `C:\b\t15`를 workspace로 두면 node_modules prefix21, 상대 길이218로106자 줄어든다. 경로 존재 확인·생성·복사하지 않았다.

TASK-014의 같은 관찰 범위에서 상대 길이180 초과는3 entries,240 초과0, 기존 후보 절대240 초과603이었다. 따라서 새 예시 prefix에서 초과는 **0~3개**, 기존 초과 중 최소600개 해소라는 경계만 도출할 수 있다. 정확히0개라는 주장은 불가능하다. 원본 node_modules를 재순회하거나 경로 목록/전체 SHA를 새로 수집하지 않았다. 제외 경계와 앞으로 생성될 CMake/Ninja/Gradle 경로, OS 도구의 실제 long-path 지원은 이 계산에 없다.

`index.ts → App.tsx`에서 literal relative import/require를 따라 공개 source251파일을 읽었다(정적 과대 근사, Metro graph 아님). 확인한 이미지 reference8건/고유6개는 모두 Git 추적이며 기존 assets whitelist에 들어간다: google-g.png, speaking-mark.png, icon.png와 adaptive icon3개. root app.json 및 Android manifest/Gradle script 경로도 기존 규칙에 포함된다. 프로젝트 Git 추적 .ttf/.otf는 없으며 package 배포 font closure는 별도다.

**추적 누락 입력은 `src/dev/fixtures/synthetic-tone.m4a`**다. `RecordedControlsPreview.tsx:12`, `loadLocalDevelopmentExamples.ts:32`의 Asset.fromModule(require(...))가 참조하지만 기존 audio 금지 규칙이 제외한다. 오디오 본문을 읽지 않았다. 이번 index.ts 정적 탐색에서는 LocalDevelopmentApp에 도달하지 않았고 해당 참조는 dev entry 쪽이다. 따라서 **무조건적인 전체 runnable source claim은 ASSET_CLOSURE_BLOCKED**, 현재 Play entry의 필수 음원 누락으로는 미확정이다. 이미지/manifest의 확인된 누락은0이며 production asset closure 전체는 NOT_VERIFIED다. whitelist를 완화하거나 음원을 복사하지 않았다. Metro 조건·package export·플랫폼별/dynamic asset closure는 후속 승인된 검증에서 구분해야 한다.

native route는 `android/settings.gradle:5,13`의 RN/Expo 중첩 resolve 및 includeBuild, `android/app/build.gradle:15–23`의 Expo entry/Hermes/codegen/CLI resolve에 의존한다. TASK-014 hook은 이 {paths} 의미와 일반 Expo/Metro semantics를 지원하지 않는다. hook 확장으로 따라잡는 대신 표준 Node를 유지하고 physical input/location을 검증하는 A를 택한다. [012 inventory](TASK-012-OUTPUT-INVENTORY.md)의 RN settings 고정 출력, safe-area CMake 고정 codegen 입력, Firebase generator의 android/build 내부 계약은 clone 구조에서 검증할 대상이며 현재 해결됐다고 주장하지 않는다.

## 가장 작은 다음 실행 하나

**NEXT_STEP_KIND=NEEDS_OWNER_APPROVAL**: 승인된 짧은 외부 경로에서 **한 번의 공개 source+검토된 dependency 입력 준비 및 표준 Node metadata 경로 검증**만 수행하는 후속 작업을 제안한다. native/Gradle/서명/SDK 실행을 묶지 않는다. 이번에는 외부 경로 승인도 요청·획득하지 않았으며 실행0이다.

승인만으로 provenance가 해결되지는 않는다. 정확한 public file whitelist/허용 입력 출처, source SHA·Play asset 분류, path240 잔여 항목, filecount/bytes 상한·3GiB 여유 확인 방법, read-only 원본 범위가 구체화되지 않으면 **BLOCKED, 복제0**이어야 한다. 새로운 artifact 취득/설치가 필요하면 현 network/install 금지 아래에서 중단하고 별도 범위를 제시한다. 기존 설치본의 의심 파일을 조사하거나 통째로 복사해 이 조건을 우회하지 않는다.

후속 구현 검토 대상은 별도 `scripts/androidPlayShortWorkspace.cjs`, `tests/security/androidPlayShortWorkspace.test.ts`, `tests/security/androidPlayShortWorkspaceProcess.test.ts`로 한정하는 안이다. 기존 `androidPlayIsolatedWorkspace.cjs`의 one-shot/출처/물리 복제 원칙을 참조하되 기존 후보 handle 재사용과 기존 path 계약의 암묵 완화는 금지한다. source asset 분류와 독립 경로·표준 resolve negative fixture 설계는 **READY_FOR_SCOPED_IMPLEMENTATION(후속 지시 필요)**, 실제 stage는 위 승인/입력 조건 전까지 BLOCKED다. 이 파일들은 이번에 생성/수정하지 않았다.

성공하면 실제 입력 준비0에서1로, 긴 prefix/원본 ancestor fallback/맞춤 resolver 비호환이라는 세 가지 장애를 실측 가능한 범위로 좁힌다. 그 다음에도 offline Gradle cache/SDK writer 검증, native ARM64, Firebase/서명·AAB 검증·Play upload라는 별도 단계가 남는다. 다음 실행의 성공 기준은 AAB 생성이 아니다. **BLOCKED_DEPENDENCY_ISOLATION / BLOCKED_NATIVE_ISOLATION / NO_GO_SIGNING_WRAPPER 유지**.
