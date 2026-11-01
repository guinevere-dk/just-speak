# TASK-025 결과보고서

**REVIEW — STATIC_KNOWN_GAPS_CLOSED_RUNTIME_UNVERIFIED.** 보고된 RN 세 시작 경로의 공개 내부 literal 참조 누락을 해결하고 새 manifest를 생성했다. 전체 RN/Metro/native 빌드 성공을 선언하지 않는다. **externalStageAllowed=false / buildAllowed=false / SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH** 유지.

- 구현: **`a217d7fab1a7ee3c63e6be0ce37d87fb1348a513`**.
- READY 기준: `f2aab021a51c4214faece1b703ee9a61a5ff650c`, clean fetch/ff-only 후 수행.
- 실제 모델 GPT-6.1 Sol. 권장 High 추론 수준은 독립 확인하지 않았다. 하위 에이전트 미사용.

## 변경

RN0.86.3의 `InitializeCore.js`, `LogBox.js`, `setUpReactDevTools.js`에서 private namespace로 가는 literal import/require를 추적했다. 전체48파일 중 공개 내부45개/206,941bytes를 exact policy로 고정했다. AST가 지원하지 못한 Flow14파일에는 보수적인 static-literal scanner를 사용했고, 최초 parser 부족 기록도 보존했다. Type-only 및 조건부 참조를 구별하며 dynamic/실제 Metro branch 의미는 미확인이다.

새 `scripts/androidRnPublicFiles.json`은45경로와 파일별 bytes/SHA, RN version/integrity·package metadata SHA를 고정한다. stager의 private deny는 **그 exact dependency 경로의 RN namespace 한 구간만** 예외로 두고 다른 private/credential/hidden/escape 차단을 유지했다. builder는 metadata/version/integrity와 각 파일 pin을 확인하고 copier도 manifest의 pinned metadata·내용을 요구한다. 다른 버전/바이트/경로는 성공할 수 없다. publicPath 단독으로 version을 보장한다고 하지 않는다.

기존 copier VM 시험에는 정확한 JSON policy 데이터만 허용했고 다른 실행 capability 제한은 유지했다. 앱/서버/Gradle/Firebase/signing wrapper/Android manifest·버전/lock·설치 dependencies는 수정하지 않았다.

## 실제 manifest와 검증

새 구현 clean HEAD에서 **14,918개/157,969,783bytes 전부**를 재해시했다. source469/dependency14,449개다. 이전14,873개는 hash 변경0·제외0이고45개/206,941bytes만 추가됐다. 기존 선택과45개만 읽었으며 거부5,909개나 RN private tree 전체 스캔을 반복하지 않았다.

manifest: `artifacts/task-025-rn-01/actual/public-manifest.json`, digest **`f240a08dd9507729c3c1196ba9f0f8e3335866ee1f5b4022da2b8e970d191910`**. 정확한 JSON.stringify UTF8 hash와 compact 파일 hash가 같다. lock은 `5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997`, policy는 `13497bd2f90cca89ff5d16d9de927ccec3efe70b4529daf9cc600a465559f0b1`이다. 최대 길이184자이며 예상 prefix38자에서는223자다. 입력 핀은 구현 SHA 기준이고 보고 HEAD의 자동 실행 승인이 아니다.

최종 선택 **4개 고유 Jest 파일/45 PASS/0 FAIL/3 SKIP**: boundary19,synthetic copier9,manifest12,wrapper AST5. 초기44개 통과 후 실제 altered internal bytes의 pin 거부1개를 보강해 boundary19만 재실행했다. 기존26개를 채택했으며 중복·과거 TASK 수치를 더하지 않았다. hardlink/junction 생성은 EPERM으로 SKIP/NOT_VERIFIED이고 actual file symlink 거부는 실행됐다. capability probe를 검사 수에 더하지 않았다.

`npm run workspace:check`, `npx.cmd --no-install tsc --noEmit`, 변경 CJS/trace/helper `node --check`, `git diff --check` 통과. Jest는 파일별 `node node_modules/jest/bin/jest.js --runInBand --runTestsByPath <file> --no-cache --cacheDirectory=<task> --testTimeout=30000 --json --outputFile=<task JSON>`이며 부모가 Node 시작 전에 환경을 비웠다. 기존 보호8파일 hash와 wrapper AST의 Build/VerifyConfig 무조건 NO-GO도 확인했다. 테스트 raw 명령/JSON·log SHA와 trace/parser 한계·manifest diff는 [VALIDATION](TASK-025-VALIDATION.json)에 있다.

## 남은 경계와 인계

[RN-PUBLIC-BOUNDARY](TASK-025-RN-PUBLIC-BOUNDARY.md)에 파일 단위 참조, RN public API의 private namespace와 사용자 credential의 구별, fresh manifest 및 단일 승인 초안을 기록했다. 알려진 세 seed의 private literal 경로는 해결했지만 non-private outgoing 경계의 더 깊은 참조와 전체 runtime closure까지 조사한 것은 아니다. npm registry tarball attestation·Hermes ICU/OS loader·Metro dynamic assets·SQLite selector·native generated/toolchain·외부 ACL/reparse/교체는 RUNTIME_UNVERIFIED다.

다음 의사결정은 검토된 manifest의 **PUBLIC-only external staging1회 및 disposable bundleDebug 최대1회에 대한 명시적 사용자 승인**, 또는 root/입력/격리/누락 등 구체적인 STOP이다. 새 정적 후보 전수조사를 자동 후속으로 제안하지 않는다. 현재 fixture-only gate와 NO-GO는 유지하며 승인 초안의 source/policy/manifest/root·bytes 한도·별도 도구/재취득·partial 보존·STOP 조건을 먼저 검토해야 한다.

이번 실제 외부 root 조회/복사·Gradle/Debug/Release 빌드·Hermes/Metro/native·서명·키/DPAPI/Firebase 접근은0회다. 시스템 SDK/JDK·과거 외부 APK/AAB/root/cache·기기/계정/Play/Render/AI/RTDN/결제·고객 DB/녹음은 조사하지 않았다. 새 작은 synthetic fixture에서는 공개 package metadata 한 파일 복사와 dummy bytes/링크만 사용했고 node_modules 대량 복사나 검사 대상 RN 모듈 실행은 없다. Node/Jest와 설치 Babel parser는 검증 도구로만 사용했다. 이전 raw manifest/fixture는 읽기 근거로만 사용하고 수정·삭제하지 않았다. REVIEW 푸시 후 다음 작업 없이 중단한다.
