# TASK-014 — Node 모듈 경계 합성 검증

구현 `aaa1b44833654658fdbec6c1b0c9dbfa2bb85060`, 최종 신규2파일 **89 PASS/0 FAIL**, Node **v24.15.0 Windows x64**다. `MODULE_ESCAPE_GUARD_PASS_LOCAL` / **LOCK_AND_MODULE_GUARD_ONLY** 범위이며 실제 dependency 복제·native 실행·OS 격리 증명이 아니다.

## 반례와 positive

새 합성 parent 아래 `clone/workspace`를 만들었다. 부모에만 package가 있으면 실제 무보호 `createRequire(...).resolve`가 부모 node_modules를 반환했다. 이 단계는 경로만 해석했고 부모 sentinel code를 실행하지 않았다. guard를 적용한 동일 package require, CJS transitive require, ESM dynamic import는 모두 거절됐다.

동일한 합성 package를 부모와 clone에 독립 파일로 작성한 positive에서는 SHA256 일치·서로 다른 file identity·각 nlink1을 확인하고 clone entry 실행에 성공했다. 이는 작은 합성 입력의 독립성이며 실제 node_modules 복사 엔진 시험은 아니다. exports의 require/import 분기도 실제 CJS/ESM 자식에서 확인했다.

`resolveDependency(handle, '@react-native/gradle-plugin/package.json', {parentPath: resolvedRnPackageJson})`는 내부 metadata를 반환한다. 원래 Gradle `require.resolve(plugin, {paths: [require.resolve(rn)]})`는 Node24 hook에서 탐색 기준을 안전하게 재구성할 수 없어 **거부**한다. root 선언을 넓혀 허용하지 않았고 실제 settings.gradle에 연결하지 않았다. Kotlin/Java/Gradle 실행0회다.

## 검증 범주

| 범주 | 확인 |
| --- | --- |
| lock | root/설치 버전·map·요청 exact version 불일치, missing transitive/extraneous/orphan, 미지원 range/alias/link 거부 |
| 경로 | traversal/case/file URL alias, 외부 paths, symlink/junction/hardlink·사후 link 변경 거부 |
| Node | 내부 CJS/ESM literal exports/imports·transitive·builtin 허용; 부모 fallback·외부 target·미지원 pattern·native .node 거부 |
| cache/drift | 사전 CJS cache, 반복 require/import 사이 변경, manifest/bytes/identity/metadata drift 거부 |
| sentinel | password/Firebase/token/DPAPI/DB sidecar/audio/cache/native output은 content open 이전 거부 |
| 배포 입력 | shipped build JS와 빈 file positive; metadata entry/file/size/bytes/path 상한 |
| API | copy/stage/build/resume 진입점 없음; buildAllowed/workspacePrepared false |

기본 Node ancestor resolver로 넘기지 않는 보수적 resolver와 동기 resolve/load hooks를 사용한다. CJS fast cache 앞에도 검사한다. 일반 Node 해석 전체와 호환된다는 뜻은 아니다. [검증 runtime의 공식 module API](https://nodejs.org/download/release/v24.15.0/docs/api/module.html#moduleregisterhooksoptions)

지원 subset은 exact versions, literal exports/imports, 검토된 `.js/.cjs/.mjs/.json`이다. 일반 semver·정상 npm aliases·wildcard/array maps·TS/Metro 변환·native ABI는 자동 허용하지 않는다. 실제 Expo의 TypeScript entry를 실행했다고 주장하지 않는다.

## 증거와 보존

- raw Jest: `artifacts/task-014-validation-01/tests-003/jest-results.json`, SHA256 `30775f7f0daa327416fd111ffa4217cd0651cec68fa9106d9ce700de23936172`.
- input 전후 SHA256: 모두 `7a8f4696495f65d851c3510b157e621d19d0737f99f557c3051e369baeeb87ee`.
- unit index: `artifacts/task-014-unit-RxFLis/cases.json`, SHA256 `dd80afca7e36b1f1b6974f0db262b6835870c97e198a53249b812de9a1e0012a`.
- process index: `artifacts/task-014-process-9SEmGo/cases.json`, SHA256 `6813bf60b7e10ef5f961275067ac4b3fafbd9b2158ac17e66c3259f124f530ca`.
- 전체 시도 manifest: `artifacts/task-014-validation-01/tests-evidence-manifest.json`, SHA256 `4967adee1cecf112e36faf443d9d259b257d38ca89d9a9fc2a5b96b57a8d105a`.

89개 raw case hash를 대조했다. snapshot의 변화 경로는 시험에서 명시한 고의 변조 목록과 정확히 같고 나머지 source/sentinel SHA·mtime·identity는 보존됐다. `.node`는 가짜 bytes로 native loader에 도달하지 않았다. token/Firebase/DB/음성도 새 합성 sentinel이며 사용자 자료를 사용하지 않았다.

앞선52/58·72/73 시도와 개발 probe 실패를 보존했다. original Gradle positive 실패는 **미지원 계약으로 명시**한 것이며 호환 성공으로 숨기지 않았다. 최종89개만 채택했다. [RESULT](TASK-014-RESULT.md), [TESTS.json](TASK-014-TESTS.json)을 따른다.

## 미실행 단계·한계

실제 설치본의 provenance/경로/ABI/ACL 조건이 미충족이므로 **새 source 후보0 / dependency stage0 / 실제 의존성 복제0**이다. 기존 TASK-013 source-only 후보는 재개 가능한 workspace가 아니며 이번에 읽거나 재사용하지 않았다.

stage의 취소·공간 부족·부분 marker·두 프로세스 경쟁·kill 시험은 **NOT_EXECUTED — stage API 없음**이다. 기존 source race/SIGKILL 회귀를 이 단계의 증거로 대신하지 않는다. `DEPENDENCY_INPUTS_COMPLETE` marker도 만들지 않았다.

fresh trusted process·검토한 코드·현재 Node 내부 API를 전제한다. CJS 사전 cache는 탐지하지만 ESM cache 전체 검사 API는 없어 사전 ESM 실행이 없는 런처가 필요하다. 악의적 runtime 변경·일반 fs 쓰기·worker/subprocess·네트워크·같은 사용자 writer를 봉쇄하는 OS sandbox가 아니다. Node guard 통과는 native/Gradle/ClassLoader/CMake/SDK writer 증명이 아니다.

다음에는 정확한 공개 dependency provenance, native/cache 분류, 경로/ACL/용량 계약부터 확정해야 한다. 그 후 별도 지시로 새로운 source 후보의 독립 stage와 실패/중단 증거를 구현할 수 있다. 현재 **BLOCKED_DEPENDENCY_ISOLATION / BLOCKED_NATIVE_ISOLATION / NO_GO_SIGNING_WRAPPER / SIGNED_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false**다.
