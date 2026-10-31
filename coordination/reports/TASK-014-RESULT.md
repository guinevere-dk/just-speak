# TASK-014 결과보고서

**REVIEW — 설치 의존성 감사와 합성 Node 모듈 탈출 차단을 제출한다. 실제 의존성 복제는 BLOCKED다.** Codex가 최종 TASK PASS를 결정하지 않는다.

- 기준: `e4a18fc0b74a55c0f9fef2b527960043942df322`.
- 구현·테스트: **`aaa1b44833654658fdbec6c1b0c9dbfa2bb85060`**.
- 브랜치: `codex/isolated-learning-transfer`; 보고일: 2026-10-31 (Asia/Seoul).
- GPT-6 Astra / Ultra를 구현·테스트·inventory 담당 에이전트에 명시적으로 지정했다. 주 세션의 모델 식별자는 별도 검증하지 않았다.

## 결과와 범위

| 항목 | 결과 |
| --- | --- |
| 실행 범위 | **LOCK_AND_MODULE_GUARD_ONLY** |
| LOCK_CLOSURE_AUDITED | 공개 lock/설치 metadata·위치 그래프 한정; 전체 semver/runtime closure 아님 |
| DEPENDENCY_COPY | **BLOCKED_DEPENDENCY_ISOLATION**, 실물 후보0·복제0 |
| MODULE_ESCAPE_GUARD | **MODULE_ESCAPE_GUARD_PASS_LOCAL**, fresh trusted process·합성 manifest 범위 |
| 원래 Gradle `require.resolve(..., {paths})` | **BLOCKED_UNSUPPORTED**; 명시적 parentPath API만 합성 통과 |
| dependency stage | **NOT_EXECUTED / API 미구현** |
| Gradle cache / SDK 격리 | **NOT_VERIFIED / BLOCKED_NATIVE_ISOLATION** |
| DEBUG_NATIVE_IN_CLONE / 서명 | **NOT_EXECUTED / NO_GO_SIGNING_WRAPPER** |
| 출시 | **SIGNED_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false** |

Lock 876개 중 설치 manifest 865개는 이름·버전·dependency map이 일치하고, 없는 11개는 다른 플랫폼용 선택 package, extraneous는0개다. 정상 npm alias3개는 별도 설명했다. 공개 metadata와 tarball integrity를 현재 설치 파일의 출처·안전성 증명으로 사용하지 않았다.

제한 metadata 하한은 **28,708파일 / 485,199,354 bytes**다. 민감 가능 경계8·mutable cache9·native build13·local native build1을 내용 읽기에서 제외했다. 후보 절대 경로240자 초과 **603 entries**, 허용 metadata의 `.node`9개, ACL·전체 file provenance 미검증이 남는다. 실제 복제량·3GiB 여유를 확인했다고 주장하거나 복제를 강행하지 않았다. [INVENTORY](TASK-014-DEPENDENCY-INVENTORY.md)에 상세 근거와 재개 조건이 있다.

새 엔진의 실제 기준 저장소 **manifest 없는 읽기 전용 admission 1회**는 `PLAY_DEPENDENCY_LIMIT_EXCEEDED`로 거절됐다. 공개 오류는 정확한 한도 항목을 구별하지 않으므로 디스크 부족이나 특정 파일을 원인으로 단정하지 않는다. 엔진 SHA256 `43f97985177157f57170a55e43d9b4685d9046a3e3575a445534971842a38a3e`는 전후 동일했다. source candidate 준비나 dependency stage 실행은 아니다.

## 변경

새 `scripts/androidPlayDependencyIsolation.cjs`는 metadata부터 정규 경로·단일 링크·파일/크기/깊이 상한을 검사한다. 민감 파일명·token/DPAPI/DB sidecar·cache·native 생성물을 열기 전에 거부한다. 제외 entry도 상한에 포함하며 streaming directory 순회를 사용한다. 배포되는 `build/index.js`와 `android/build`·native outputs를 구별한다.

고정 공개 package/lock의 위치·버전·선언·도달 가능성을 비교하고, caller가 검토한 정확한 파일별 SHA256/크기 manifest와 대조한다. manifest는 신뢰하는 입력 계약이며 외부 서명된 provenance가 아니다. 실제 설치본의 승인 manifest는 만들지 않았다. 해석기는 exact version과 literal exports/imports만 지원하고 일반 semver/npm alias/pattern 등은 거부한다. 정상 기능의 미지원과 설치본 손상을 혼동하지 않는다.

기본 ancestor resolver로 넘기지 않고 내부 승인 파일/builtin만 반환하며 CJS/ESM load에 대조한 bytes를 공급한다. CJS fast cache 앞 검사, 사전 cache 거부, 관찰 가능한 source/dependency/hash/identity drift도 검사한다. 명시적 `parentPath` API는 RN package.json 기준 plugin metadata를 확인한다. Node hook에서 원래 Gradle `options.paths` 기준을 안전하게 재구성하지 못하므로 **원래 호출은 거부**한다. settings.gradle에 연결하거나 native 실행을 추가하지 않았다.

copy/stage/resume/build API·CLI 플래그는 없다. TASK-013 `SOURCE_COPY_COMPLETE_ONLY` 의미와 기존 엔진·서명 wrapper를 유지했다. [CONTAINMENT](TASK-014-CONTAINMENT-TESTS.md)에 합성 사례와 한계를 기록했다.

## 검증과 실패 보존

최종 **28개 고유 파일 / 583 PASS / 0 FAIL / 0 SKIP**다. 이번에 재실행한 기존26/494 + 신규2/89이며 과거 결과나 중간 시도를 더하지 않았다. `npx.cmd --no-install tsc --noEmit`, `npm.cmd run workspace:check`, CJS syntax2개, Git diff/staged 공백 검사도 통과했다. 전체 앱 Jest·온라인 Expo·native 검사는 실행하지 않았다.

- 기존 source unit1파일은 실행기180초 상한에 걸려 raw Jest JSON 없이 중단됐다. 동일 검사를 새 temp/cache·900초 상한으로 재실행해54개 통과했다. 다른25파일440개는 최초 결과를 채택했다. 최초 실행기의 행정 exit0을 전체 PASS로 사용하지 않고 파일별 JSON을 집계했다.
- 신규 attempt001은52/58 통과: 합성 link EPERM2, 거부 시점 assertion3, 원래 Gradle positive1 실패였다. 개발 중 입력 변경도 있어 채택하지 않았다.
- attempt002는 동일 입력에서72/73 통과했다. 남은 Gradle positive 실패는 미지원 경계를 드러냈다. 기준을 넓혀 허용하지 않고 **원래 호출 거부 + 명시적 parent API positive**로 계약을 구분했다. 이를 Gradle 호환 성공으로 보고하지 않는다.
- 최종 attempt003은89/89 통과했다. 독립 검토의 token/DB sidecar·제외 entry 상한·native output 분류·요청 버전 불일치도 보완했다. 구현/테스트/helper5개 SHA256·mtime 전후가 동일하다. 개별89기록에서 고의 변조 경로만 바뀌고 나머지 hash/mtime/identity가 보존됐음을 대조했다.

Node 시작 전 .NET 부모가 환경을 비우고 매 실행 새 TEMP/TMP·Jest cache와 `--no-cache`를 사용했다. npm은 새 cache와 서로 다른 빈 user/global config를 사용했다. 초기 workspace 진입 확인은 기존 환경에서 실행한 것이며 clean launcher의 증거로 소급 사용하지 않는다. 초기 PowerShell 실행 정책 거절은 process-only Bypass로 해결했고 전역 정책은 바꾸지 않았다.

[TESTS.json](TASK-014-TESTS.json)에 최종 파일별 결과, 이전 실패, raw JSON/log/launcher hash,89개 보존 digest, 실제 inventory와 read-only 거절을 넣었다. 공개 source·설정·HEAD/index19개 snapshot 전후 SHA256은 `456b1312533c1dd0ecf8695f022eff59ac88e3233e76d8a91702db8719fad75e`로 동일했다. 이 구간은 **정상 stage/commit 이전**까지이며 이후 index 변경이나 전체 cache·개인 자료의 불변 증명이 아니다.

## 미실행 단계와 남은 조건

TASK-014 D의 실제 복제 선행 조건을 충족하지 못해 source 후보·dependency stage를 만들지 않았다. stage 취소·공간 부족·부분 marker·2프로세스 경쟁·SIGKILL 시험은 **NOT_EXECUTED — stage API 없음**이다. 기존 source 준비의 race/kill 회귀는 재실행했지만 새 dependency stage의 증거로 대신하지 않는다.

guard는 fresh trusted process와 검토한 코드를 전제한다. CJS 내부 API 계측, 사전 ESM cache 전체 탐지 불가, 일반 fs/worker/subprocess·네트워크·동일 사용자 writer 미봉쇄의 한계가 있다. OS sandbox나 전체 Metro/RN/Expo·Kotlin/Java/ClassLoader/CMake·SDK/JDK/외부 Gradle cache 격리를 증명하지 않는다. 현재 Node 버전 외 호환도 미검증이다.

이전 `ee29...` 후보·lease·marker는 읽기/복제/수정/삭제/재개하지 않았다. Inventory의 한 공개 코드 검색은 Expo plugin root의 파일명을 열거할 수 있었지만 생성물/cache 내용은 읽지 않았고 이후 검색은 명시 source root로 좁혔다. 합성 read 차단과 선택 hash 보존을 시스템 전체의 접근 추적 증거로 확대하지 않는다.

앱/서버·Android/버전/서명/Firebase·package/lock은 변경하지 않았다. 실제 키/DPAPI/Firebase 입력·사용자 DB/음성·외부 cache/SDK/JDK·운영 계정/결제/AI에 접근하지 않았고 설치·native/서명·배포도 하지 않았다. Play 결제 계정 경고, 개인정보/유료 탈퇴·보존, ARM64/실계정 E2E, 운영 writer fence/백업·키·삭제 watermark 등의 P0는 유지한다.

다음 최소 조건은 공개 artifact 기반 정확한 file whitelist, generated/native/ACL·긴 경로 처리 계약, 정확한 용량·여유 확인이다. 이후 별도 지시로 새로운 단일 source 후보와 독립 stage를 검토해야 한다. **TASK-015는 시작하지 않는다.**

변경: 새 엔진1개, 테스트/helper4개, RESULT·INVENTORY·CONTAINMENT·TESTS 보고서4개와 CURRENT. 최종 PASS/REWORK는 ChatGPT에 남긴다.
