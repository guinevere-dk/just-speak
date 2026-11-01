# TASK-016 — 짧은 독립 경로 사전검사 계약

구현 `e628fc0491cf6eea28122ebc46160f1010df02d1`. **DRY_RUN_ONLY**와 **SYNTHETIC_ONLY**를 분리한다. 어느 것도 실제 project/dependency stage나 native 승인이라고 해석하지 않는다.

## 제품 코드: 목적지 문자열과 공개 Git 입력만

`scripts/androidPlayShortWorkspacePlan.cjs`의 기본값은 **가짜** `C:\b\t16`이며 허용 CLI는 무인자 또는 `--candidate <계획 문자열>`뿐이다. execute/create/copy/build/sign/resume/cleanup/force/approve와 기타 인자·중복 인자는 거부한다. destination stat/realpath/ACL 조회·폴더 생성·예약·복사 API는 없다.

대문자 drive + 소문자 ASCII component의 좁은 Windows 절대 경로 문법만 허용한다. traversal, UNC, drive-relative, separator alias, reserved name, ADS, trailing dot/space와80자 초과를 거부한다. 이를 실제 filesystem canonicality 증명으로 오인하지 않는다. 대소문자/8.3 alias·junction/link·존재·소유권은 **NOT_VERIFIED/NOT_CHECKED**이며 원본 repo와 같은/상하위 계획은 거부한다. 경로 승인은 NOT_GRANTED다.

기존 `androidPlayIsolatedWorkspace.cjs`에 `inspectPublicSource`라는 **읽기 전용 export**만 추가했다. 기존 guarded Git reader의 설정 검증·정규 Git provenance·HEAD/branch/clean/index·drift 검사, sourceMap의 commit/tree hash와 whitelist 분류를 재사용한다. 준비/lease/marker API는 호출하지 않는다. blob 내용은 고정 app.json/appVersion.ts/app build.gradle 세 파일만 읽고 hash·버전을 대조한다. audio는 Git tree의 분류 대상일 뿐 본문을 읽지 않는다.

실제 clean HEAD에서 공개 source473개·assets whitelist10개를 집계했다. 이는 전체 runnable asset/dependency closure가 아니다. 개발용 synthetic-tone.m4a 참조와 Play entry 미도달은 **TASK-015의 과거 literal 감사**라고 출력하며 이번에 전체 graph를 재분석했다고 주장하지 않는다. `ASSET_CLOSURE_NOT_VERIFIED`, `inputManifestStatus=INCOMPLETE` 유지. source SHA·필수 데이터가 검증되지 않으면 FAIL_CLOSED와 null 값으로 출력하며 성공을 추정하지 않는다.

후보 계약은 com.justspeak.app/1.1.9(88),internalPlayRelease,단일 arm64-v8a,5개 canary/transfer/account/AI/billing flag다. 실제88 가용성·키/Firebase 검증은 없다. 모든 결과는 candidatePathCreated=false,candidateReserved=false,fileCopyCount=0,dependencyStage/nativeBuild=NOT_EXECUTED,buildAllowed=false,SIGNED_AAB=false,PLAY_UPLOAD=false,PRODUCTION_GO=false다. 과거 SOURCE_COPY_COMPLETE_ONLY marker를 읽거나 변경하지 않는다.

경로 모델은 TASK-014의 과거 metadata와 TASK-015 모델을 표시한다. 기존 node_modules prefix127·상대 임계112에 비해 예시 prefix21·임계218은106자 짧고 기존603 초과 entry의 잔여는0~3개로만 추론한다. 다른 긴 입력에는 보수적 넓은 상한을 반환한다. 실제 native 생성경로·Win32 도구 호환·제외 경계·현재 설치 파일은 미확인이다.

## test-only 물리 복제 및 표준 Node

`tests/helpers/task016Fixture.cjs`는 코드 내부 고정 더미4파일을 새 ignored `artifacts/task-016-fixture-*`에만 만든다. production copy API가 아니며 caller의 앱 source/실 설치본을 받지 않는다. 새 clone root의 atomic mkdir와 O_EXCL fd 쓰기/fsync, SHA256·다른 dev/ino·nlink1, source hash/mtime snapshot을 검사한다. 기존 root/중복 사용은 EEXIST, partial은 보존하고 자동 resume/삭제하지 않는다.

symlink/file hardlink/junction, 사전 원본 변경, 중간 원본 mutation, 동기 cancel, 주입 EACCES를 시험했다. **권한 부족은 합성 fault injection이며 실제 Windows ACL 시험이 아니다. 중단도 실제 프로세스 kill이 아니다.** 같은 OS 사용자의 동시 악성 path 교체를 막는 sandbox나 실물 복제 엔진 증명으로 확대하지 않는다.

별도 Node 자식에서 hook 없이 기본 require.resolve를 실행했다. 더미 `@task016/rn/package.json`을 기준으로 `require.resolve('@task016/plugin/package.json', {paths:[require.resolve('@task016/rn/package.json')]})`와 같은 형태가 독립 clone 내부로 해결됐다. 불완전 sibling clone은 합성 parent node_modules로 탈출했고 결과 경로가 clone 밖이라 거부 판정했다. 실제 RN/Expo code·native loader를 실행하지 않았으며 더미 이름만 사용해 실제 repo node_modules로의 package fallback을 성공 처리하지 않았다.

실제 source와 dependencies를 함께 복제하면 표준 Node semantics를 유지할 수 있다는 구조적 근거지만 전체 Expo/Metro/Gradle plugin compatibility 증명은 아니다. CJS/ESM custom hook을 추가하지 않았다. runtime/native generated path와 SDK/JDK/cache writers는 계속 BLOCKED다.

## 실행환경과 증거 한계

검증은 기존 .NET clean launcher를 새 `artifacts/task-016-validation-01`에 재사용했다. Node 시작 전 환경을 비우고 trusted Node/Git/Windows PATH, 새 TEMP/TMP를 공급했다. Jest는 --no-cache와 새 cacheDirectory, npm은 빈 user/global config와 새 cache다. 라이브러리 내부 검사로 이미 실행된 NODE_OPTIONS loader를 되돌릴 수 없으므로 이 pre-Node 경계가 전제다. 직접 상속 환경 CLI를 OS sandbox로 권장하지 않는다.

실제 plan의 기본/명시 호출과 execute 거부를 검사했고 선택 원본8파일(공개 source/설정·HEAD/index)의 전후 SHA/mtime가 같았다. 합성8개 보존 기록과35개 신규 Jest는 서로 다른 집계다. 기존 QA/전체 cache/개인 파일을 조사해 불변을 증명한 것이 아니라 해당 경로를 코드 경로에서 사용하지 않았다. 세부 원시 hash는 [TESTS](TASK-016-TESTS.json)에 있다.

**BLOCKED_DEPENDENCY_ISOLATION / BLOCKED_NATIVE_ISOLATION / NO_GO_SIGNING_WRAPPER 유지.** 실제 경로·정확한 file provenance·용량·독립 cache/SDK 및 전체 writer 계약 없이 승인 문자열만으로 실 복제를 열지 않는다.
