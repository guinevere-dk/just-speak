# TASK-022 결과보고서

**REVIEW — BLOCKED_INPUT_CLOSURE.** 정적 근거로 필요한 공개 파일의 허용 규칙만 보완했다. ICU 동적 필요성과 전체 Release 입력 closure는 미검증이다. **SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH** 유지.

- 구현·집중 테스트·판단 문서 커밋: **`e0fd9458f9d5b92bfa1dc4b79a8cc44c468d20a1`**.
- 원격 READY `fd692aab1aa1735c98d3a90c41e22471400a8c1b`에서 clean fetch/ff-only 후 수행.
- 실제 모델 GPT-6.1 Sol. 권장 High 추론 수준은 독립 확인하지 않았다. 하위 에이전트 미사용.

## 변경과 파일 판단

`scripts/androidPlayIsolatedStage.cjs`에서 Windows Hermes 실행기/VC runtime4개, RN Gradle Kotlin scripts6개, 고정 SQLite publication25개와 selector1개, Android long header1개만 새 규칙의 대상으로 삼았다. 기존 일반 확장자 정책은 유지하고 범용 DLL/EXE/KTS/AAR/MD5 허용은 추가하지 않았다. 정확한 경로와 근거는 [INPUT-DECISIONS](TASK-022-INPUT-DECISIONS.md)를 따른다.

**icudt64.dll의 크기 예외는 추가하지 않았다.** 실제 hermesc.exe ordinary/delay PE import에서 동봉 runtime3개만 연결되며 ICU6개는 연결되지 않았다. ICU끼리의 import와 public 배포 사실만으로 hermesc의 필수 입력이라 단정할 수 없다. 동적 로딩은 UNVERIFIED로 남겨 기존 deny와 전체16MiB cap을 유지했다. 공개 바이너리의 내용은 정적으로 읽고 hash했으며 실행하지 않았다.

Android header184자만 경로 예외로 두고 나머지 iOS 장경로5개는 Android 후보에서 제외했다. 예상 Windows prefix38자에서는223자이나 실제 native generated 경로 검증은 아니다. `androidIsolatedQa.cjs/.init.gradle`은 현재 canonical Preflight의 source 검사 근거로만 읽었고 Release build 입력 허용에 추가하지 않았다. SQLite selector가 config에서 직접 지정된 것을 확인해 그 exact groovy 파일도 허용했다.

명시 공개60파일/39,706,720bytes의 경로·size·SHA를 기록했다. 그중 정적 허용 선택37개/7,233,685bytes는 최종 publicPath와 파일 크기/예상 Windows 경로 조건을 모두 통과했다. 나머지는 근거·제외·미확정 조사 파일이다. 선택37개를 실제 복사한 것은 아니다. 전체 node_modules hash/복사는 하지 않았다.

로컬 `artifacts/task-022-closure-01/inspect-final/manifest.json` SHA256은 **`2d4675e12883987dc01307e9f5128d36c6d13b51b91ddda615604551bc488f0f`**. 기준 Git SHA와 lock SHA는 manifest 및 [VALIDATION](TASK-022-VALIDATION.json)에 있다. TASK-021에서 이미 hash한 선택8파일은 현재 SHA도 일치했고 이전 metadata가 있는 선택 파일의 크기도 일치했다. 전체 설치 provenance나 registry 서명 검증의 증명은 아니다.

## 검증

최종 **4개 고유 Jest 파일 / 39 PASS / 0 FAIL / 2 SKIP**: 신규 예외14, 기존 메모리 경로11, 실제 synthetic copier9, wrapper AST5. 일반 DLL/EXE·다른 KTS/AAR/MD5·버전/경로 오용, private/absolute/traversal/device, 정확한 long header 범위와 cap 초과를 검증했다. 기존 case/prefix 충돌·원자 claim·부분 실패·source 보존·worker 경쟁도 변경 후 재실행했다. junction/hardlink는 새 fixture probe의 EPERM으로 각각 SKIP이며 실제 file symlink 거부는 실행했다. 권한 상승이나 mocked PASS로 대체하지 않았다.

초회39개 중1개는 가짜 iOS header가180자로 줄어 기존 정책상 허용됐는데 거부를 기대해 실패했다(38 PASS/1 FAIL/2 SKIP). 시험을 초과 길이로 바로잡고 SQLite selector exact 허용을 반영한 뒤 전체4파일을 최종 재실행했다. 초기 수치를 최종에 더하지 않았다. 최초 선택 manifest의 publication20개는 root metadata/checksum5개를 보완해 최종25개로 대체했다. 기존 raw 증거는 보존했다.

`npm run workspace:check`, `npx.cmd --no-install tsc --noEmit`, 변경 CJS/정적 검사 helper `node --check`, `git diff --check` 통과. Jest는 파일별 `node node_modules/jest/bin/jest.js --runInBand --runTestsByPath <file> --no-cache --cacheDirectory=<task cache> --testTimeout=30000 --json --outputFile=<task JSON>`로 실행했다. 부모 런처가 Node 시작 전에 환경을 비우고 task 전용 TEMP/npm config/cache를 사용했다. 정확한 raw JSON/log SHA·실행 명령·8개 보호 source hash는 VALIDATION에 기록했다. 앱 전체 검사는 실행하지 않았다.

## 남은 경계

완전한 입력 closure가 확정되지 않아 **PUBLIC_INPUT_CLOSURE_READY가 아니다**. ICU/OS runtime 동적 로딩, SQLite 실제 publication 선택, 전체 Metro dynamic assets·generated native inputs와 미분류 파일이 남았다. 이를 해결하기 위한 compiler/Gradle 실행은 이번 범위에 없어 수행하지 않았다.

실제 외부 staging·Release build·sign/upload0회다. 앱/서버/Gradle/서명 wrapper/Firebase/버전/lock 정책 변경, 외부 root·기존 APK/AAB/cache/과거 fixture 조사·정리, private key/DPAPI/Firebase·SDK/실계정/고객 DB/녹음·Play/Render/AI/결제/RTDN 접근, 다운로드·설치를 하지 않았다. 새 작은 synthetic 회귀 fixture와 정적 공개 파일 조사만 수행했다. 다음 owner 실행 승인 전에 전체 공개 입력 선택과 외부 root/ACL/reparse/경쟁 경계를 별도 검토해야 하며 서명/Firebase/Play88·법률/운영/실거래 gate는 유지한다. REVIEW 푸시 후 중단하고 다음 TASK를 시작하지 않는다.
