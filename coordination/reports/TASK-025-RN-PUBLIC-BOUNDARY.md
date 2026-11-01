# TASK-025 — RN 공개 내부 경로 경계

**STATIC_KNOWN_GAPS_CLOSED_RUNTIME_UNVERIFIED** — 보고된 세 시작 파일에서 RN `src/private`로 이어지는 정적 literal 경로 누락을 해결했다. 전체 RN/Metro 실행 그래프나 빌드 성공을 증명한 상태가 아니다. `externalStageAllowed=false / buildAllowed=false / SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH` 유지.

## 실제 조사와 provenance

현재 설치 `node_modules/react-native/package.json`의 name/version은 react-native/0.86.3이고 lock의 version/integrity와 연결했다. package metadata SHA256은 `416224a4e7caf2ee1f8f9bead8508d0b608feed745371ce0a8f0e2cafa16d144`이다. lock integrity와 설치 metadata·파일 hash를 검증한 것이며 npm registry tarball 서명을 독립 검증한 것은 아니다.

공개 RN의 main은 index.js이며, 설치된 ExpoMetroConfig.js의 serializer.getModulesRunBeforeMainModule(269~273행)은 RN Libraries/Core/InitializeCore를 명시한다. 그 파일의 현재 SHA도 fresh manifest와 대조했다. 이 근거에서 `Libraries/Core/InitializeCore.js`, `Libraries/LogBox/LogBox.js`, `Libraries/Core/setUpReactDevTools.js` 세 파일로 추적을 시작했다. InitializeCore는 `src/private/setup/setUpDefaultReactNativeEnvironment`를 직접 require한다. 그 파일이 DOM·Core 초기화와 Debug devtools/LogBox 및 feature flag에 따른 observer 설정을 연결한다. LogBox는 `utilities/toExtendedError`를 import하고, ReactDevTools는 dispatcher·platform settings manager·native spec을 require한다.

정적 relative literal만 Android/native/default 확장자 후보(.js/.ts/.tsx/.json 및 index)를 실제 설치 파일에 해결했다. private 대상만 재귀 추적하고 비-private 외부 모듈 경계·bare package·동적/context/plugin 결과는 그 밖의 범위로 남겼다. 추적 그래프48파일 중 시작3개, 공개 내부45개/206,941bytes다. private literal 관련 edge158개 중 type-only55개, 확인 범위의 unresolved literal0개였다. 타입 전용 edge는 recursive runtime 선택에서 제외했으며, 같은 파일이 다른 runtime edge로 도달하면 포함될 수 있다. 전 package/private tree를 순회하지 않았다.

설치 Babel이14개 파일의 새로운 Flow 문법을 해석하지 못했다. 최초 AST-only 기록을 보존하고 최종에는 주석/문자열/template를 구분하는 보수적 quoted-literal token scanner로 그 파일을 보완했다. 이는 완전한 Flow parser나 Metro resolver가 아니며 조건부 branch 도달성·transform/plugin 의미를 확정하지 않는다. RN 소스 코드를 require/execute하지 않고 text/AST/literal과 hash만 조사했다. 초기 parser 부족을 없었던 일로 하지 않는다.

로컬 그래프 `artifacts/task-025-rn-01/trace-final/graph.json`에 from/specifier/target/line·판독 방법·파일별 SHA가 있다. 검사 대상은 공식 npm 배포 구조의 공개 구현 파일이며 사용자 개인 디렉터리의 비밀을 읽은 것이 아니다. 라이선스/배포 metadata·설치 version/lock association과 정확한 바이트를 구분한다.

| 선택 내부 범주 | 파일 수 | 대표 정적 경로/조건 |
| --- | ---: | --- |
| setup |4| setUpDefaultReactNativeEnvironment, setUpDOM 및 flag 조건 observer setup |
| utilities |2| toExtendedError → toError |
| devsupport |4| ReactDevTools dispatcher·Android settings manager·native specs; Debug 조건 |
| featureflags |3| ReactNativeFeatureFlags 및 기반/네이티브 연결 |
| renderer |1| DOM 노드의 공개 RN renderer helper 연결 |
| webapis |31| DOM·intersection/mutation observer의 literal 구현/네이티브 interface 연결; runtime 조건부 |

## 최소 예외와 소비 단계 보호

`scripts/androidRnPublicFiles.json`은 version/integrity, package.json SHA/size와 **정확한45경로의 bytes/SHA**를 고정한 정책이다. 전체 목록을 일반 manifest dump로 게시한 것이 아니라 재현 가능한 exact allowlist/pin 정의다. policy SHA256은 `13497bd2f90cca89ff5d16d9de927ccec3efe70b4529daf9cc600a465559f0b1`.

publicPath는 **dependency kind + 정확한 정책 key**일 때만 `node_modules/react-native/src/private/` 한 구간에 대한 이름 기반 deny를 예외 처리한다. 다른 secret-like 구간과 숨김·escape·길이·device 검사, 기존 kind 판별은 그대로다. 다른 package/버전 경로, 임의 private 파일, `private.json/.env/.npmrc/credentials.json`, 대소문자 alias는 허용하지 않는다. publicPath 자체는 순수 문자열 판별이며 설치 version을 검사하는 API가 아니다.

실제로 bytes를 소비하는 두 단계에서 추가로 강제한다.

- read-only builder: lock package가 정확히 node_modules/react-native이고0.86.3/integrity·설치 package metadata SHA가 policy와 같아야 private input을 읽는다. 읽은 각 내부 파일도 policy bytes/SHA와 일치해야 한다. 다른 version이나 변경된 파일은 manifest 없이 실패한다.
- copier: private 파일이 포함되면 manifest 안에 pinned RN package.json dependency entry가 있어야 하고, 모든45정책 대상의 declared bytes/SHA가 맞아야 한다. 불일치는 source 조회/claim 전 거부한다. 실제 copy의 기존 source/destination byte hash·metadata 검증이 이어지므로 바뀐 metadata/파일로 성공할 수 없다. fixture-only scope/CLI 차단은 유지한다.

이렇게 이름만 같은 다른 RN 설치본을 승인하지 않는다. 반대로 새 RN 배포본에 적용하려면 자동 확장이 아니라 새 version/경로/바이트 검토가 필요하다. 앱/서버/Gradle/Firebase/wrapper/lock/설치 dependencies는 수정하지 않았다.

## fresh 전체 선택 manifest

전체 거부5,909개를 재조사하지 않았다. 이전 TASK-024 selection/manifest digest를 확인하고 현재 Git tree의 기존 source blob과 lock을 대조한 뒤, 기존 선택에45개만 추가해 새 구현 clean HEAD에서 전부 재해시했다. 이전 artifacts는 읽기 근거로만 쓰고 덮어쓰지 않았다.

| 항목 | 결과 |
| --- | --- |
| 실제 input/구현 SHA | `a217d7fab1a7ee3c63e6be0ce37d87fb1348a513` |
| lock SHA256 | `5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997` |
| 선택 전부 실제 hash | **14,918 files / 157,969,783 bytes** |
| source/dependency |469 /14,449 files |
| 이전 대비 |기존14,873개 변경0/제외0, 신규45개/206,941bytes |
| 최장 상대경로/예상 Windows 길이 |184/223자 (38자 prefix+separator 모델) |
| 새 RN 내부 파일 최대 |32,354bytes, 최대 상대경로109자 |
| 원시 manifest | `artifacts/task-025-rn-01/actual/public-manifest.json` |
| digest | **`f240a08dd9507729c3c1196ba9f0f8e3335866ee1f5b4022da2b8e970d191910`** |

파일 schema는 `{sourceSha,files:[{path,kind,bytes,sha256}]}`다. compact JSON 파일 hash와 정확한 `SHA256(UTF8(JSON.stringify(manifest)))`가 같다. 로컬 selection/result/provenance/summary·trace와 실행 로그를 보존하고 전체14,918경로는 커밋하지 않았다. source/lock/바이트 핀은 이 구현 SHA에서 검사한 기록이며 이후 보고 HEAD를 새 input SHA로 자동 승격하지 않는다.

최종 선택 **4개 고유 Jest 파일/45 PASS/0 FAIL/3 SKIP**. RN boundary19개, 실제 synthetic copier9개, manifest12개, wrapper AST5개다. 최초44개 통과 후 metadata가 맞아도 내부 bytes가 변하면 builder가 거부하는 시험1개를 추가해 신규19개 파일만 재실행하고 나머지26개를 채택했다. 이전 TASK 수치를 합산하지 않았다. source→dependency 혼동·case/prefix collision·unknown private/version·secret/escape/길이·metadata/바이트 핀·manifest drift·기존 작은 copy/claim/실패 보존을 검사했다. 기존 copier의 VM capability 제한에는 정확한 public JSON policy 한 개만 추가로 허용했다.

copier2개/manifest1개의 junction/hardlink 시험은 생성 권한으로 SKIP. 새 capability probe도 두 종류 EPERM을 기록해 NOT_VERIFIED이며 mock PASS로 대체하지 않았다. TypeScript/workspace/CJS syntax/diff 및 기존 보호8파일 hash 불변도 확인했다. metadata 재검증은 우발적 drift 검사이며 hostile OS race/전체 ACL 보호 증명은 아니다.

## 다음 결정 — 단발 실측의 사용자 승인 또는 STOP

보고된 세 seed의 **private-literal 참조 누락**은 닫혔다. 모든 RN non-private module의 더 깊은 참조나 Metro 실제 branch 도달성까지 조사한 상태는 아니다. Hermes ICU/OS loader, SQLite selector, Metro dynamic/context/assets, native generated/CMake/toolchain, Windows ACL/reparse·적대적 교체와 registry byte attestation은 RUNTIME_UNVERIFIED다. 이런 사실을 해소하려고 전체 후보의 새 정적 스캔을 자동 반복하지 않는다.

다음 결정은 아래 **단일 회차 실행 승인** 또는 구체적 STOP 사유다. 현재 승인/실행은0이다.

> 검토된 source `a217d7fab1a7ee3c63e6be0ce37d87fb1348a513`, policy `13497bd2f90cca89ff5d16d9de927ccec3efe70b4529daf9cc600a465559f0b1`, manifest `f240a08dd9507729c3c1196ba9f0f8e3335866ee1f5b4022da2b8e970d191910`의 공개14,918개/157,969,783bytes만 새 고유 short root `C:\b\t025-a217d7f-f240a08d`에1회 물리 복사·SHA 검증한다. 사용자 명시 승인이 Debug 단계까지 포함하고 선행 격리 검토가 통과한 경우에만 그 root에서 새 disposable Debug 키 생성 및 단일 `:app:bundleDebug` 최대1회/ARM64·기능 기본 OFF를 실행하고, AAB identity/JS/Hermes/ABI/Debug 인증서를 검사한 뒤 REVIEW에서 종료한다. 공개 복사와 Debug 허가는 따로 또는 함께 명시할 수 있다. 재취득/SDK·npm 설치는 포함하지 않으며, 후보 내 공개 Gradle/Maven 취득이 필요하면 그 범위도 별도로 명시 승인받아야 한다. 비밀/upload keystore/DPAPI/Firebase·Play release/업로드·기기·운영 호출은 포함하지 않는다.

**선행 조건:** 현재 source/lock/모든 bytes·manifest/policy 핀 재확인, 새 root 조상/leaf 절대경로·ACL/reparse/link·원자 claim, 표준 Node/Expo resolver가 후보 내부 물리 파일을 찾는지, source/기존 candidate write 격리 및 후보 전용 Gradle/TEMP/HOME/Android user home/npm/Metro cache·clean child env와 승인된 기존 도구 사용을 검토한다. 파일당16MiB, 총1GiB/50,000개, 후보10GiB·준비 여유18GiB/유지8GiB를 지킨다. root/SDK/JDK의 현재 존재는 이번에 조회하지 않았다. 아직 fixture-only인 copier의 gate를 승인만으로 제거하지 않고 별도로 검토된 실행 경로가 필요하다.

**STOP:** source/version/integrity/hash drift, root 충돌/link/reparse·claim 실패, 외부/원본 write 경로, 누락된 파일/미승인 재취득/비밀 요청·디스크 한도, mixed variant/기존 guard 거부. 누락이 실측되면 정확한 비민감 module/task/error와 partial을 보존해 중단하며 자동 수정/clean/재시도하지 않는다. 이전 TASK-018 Debug AAB/root를 새 source나 서명 입력으로 재활용하지 않는다. Debug 한 번의 성공도 release/signing/실거래·Play88·법률/운영 GO가 아니다.
