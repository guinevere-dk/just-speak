# TASK-023 — 실제 공개 입력 manifest

**선택 파일의 manifest 생성 완료 / 전체 입력은 BLOCKED_INPUT_CLOSURE.** 생성기는 `PUBLIC_MANIFEST_PREPARED_RUNTIME_GATES_OPEN`을 반환했지만, 필수 후보 deny와 동적 경계가 남았다. `externalStageAllowed=false / buildAllowed=false / SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false`.

## 실물 산출물

| 항목 | 값 |
| --- | --- |
| 실제 검사 source SHA | `71c0d59b2d5535fdad6479581f73f4995f1d0b63` — 새 builder 구현 커밋의 clean HEAD |
| lock SHA256 | `5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997` |
| 파일별 SHA가 있는 선택 | **14,862 files / 157,700,428 bytes** |
| Git 공개 source / 설치 dependency | **469 / 14,393 files** |
| 최장 상대경로 / 예상 Windows 길이 | **184 / 223자** (제안 prefix38자+separator 모델) |
| 최대 선택 파일 | `node_modules/expo-sqlite/vendor/sqlcipher/sqlite3.c`, **9,486,677 bytes** |
| 파일 수/전체 bytes/파일당/예상 경로 상한 초과 | **0 / 0 / 0 / 0** |
| manifest digest | **`951c9a1e7d047269a445e78d09d7c57c60e52a9158ac24de3e88d6d892b645a5`** |
| 원시 manifest | `artifacts/task-023-manifest-01/actual/public-manifest.json` (Git 제외) |
| source 목록 fingerprint | `d890333b21c6dd11aa5e500a7a508c5ba7bb292d6b477740cf86480aa33b3b95` |

원시 파일은 `{sourceSha,files:[{path,kind,bytes,sha256}]}` compact JSON이며 newline을 추가하지 않았다. **`SHA256(UTF8(JSON.stringify(manifest)))`와 실제 manifest 파일 SHA가 같다.** metadata-only 수치가 아니라 선택14,862개의 실제 바이트 모두를 읽고 hash한 결과다. 실제 복사/실행은 하지 않았다.

같은 디렉터리의 selection.json은 선택 입력, result.json은 파일별 provenance와 검증 결과, unselected.json은 거부/보류 사유, summary.json은 집계다. helper `artifacts/task-023-manifest-01/actual.cjs`와 검증 raw logs도 보존했다. 그 SHA와 명령은 TASK-023-VALIDATION.json에 있다. 전체14,862경로·binary contents는 Git/채팅에 올리지 않는다.

## 선택과 provenance

새 `scripts/androidPlayPublicManifest.cjs`는 명시 선택 JSON만 처리하는 **읽기 전용 라이브러리**다. source selector·복사·실행 권한을 부여하지 않는다. CLI는 MANIFEST_SELECTION_REQUIRED/exit1이다. 실제 호출 helper가 clean Git HEAD를 전후 확인하고, Git ls-tree로 현재 추적 공개 entry/src/assets/Android·Firebase resource generator·공개 signing-policy JSON을 골랐다. 과거 QA helper2개는 TASK-022 판단대로 build 입력에서 제외했다. source469는 TASK-021 metadata source471에서 그2개를 제외한 것이다.

dependency는 Expo 및 앱의 Expo 모듈/vector-icons, React/RN/safe-area-context, RN Gradle plugin, Expo autolinking, Hermes, Metro/config를 seed로 삼아 **package-lock의 dependency/optional/peer edge를 따라 482개 package 위치**를 분류했다. 최상위와 중첩 node_modules는 실제 lock 위치별로 구별하고 nested package를 부모 distribution으로 다시 순회하지 않았다. Firebase-admin·서버 전용 root를 전체 node_modules라는 이유로 seed에 넣지 않았다.

그 범위의 공개 distribution 코드·JSON·native source/headers 중 기존 publicPath가 허용하는 파일만 후보에 넣었다. 이는 **정적 실행 최소집합이 아니라 공개 배포 파일의 보수적인 후보 집합**이다. test/type·다른 플랫폼 source나 SQLCipher 조건부 vendor source도 포함될 수 있다. 실제 번들 도달성/소비 여부는 주장하지 않는다. TASK-022의 exact 예외를 포함하며 허용 규칙은 수정하지 않았다.

선택 dependency는 lock package 위치와 설치 package.json version이 일치하고 integrity 필드가 있는지 확인했다. 각 파일에 lock/version·설치 metadata SHA를 연결했으나 **npm tarball의 파일별 해시와 대조한 것이 아니다**. `lock-associated-local-bytes`, `registryByteAttestation=NOT_VERIFIED`다. 실제 선택 파일의 unknown distribution은0개였고, 미설치 package10개는 모두 optional lightningcss의 다른 플랫폼 배포본이었다. 이것을 설치 손상이나 필수 누락으로 단정하지 않는다. 다른 optional lock edge 부재18개도 별도 제외했다.

source는 Git blob SHA1과 현재 bytes를 대조한다. Git이 LF를 저장하고 Windows가 CRLF를 사용하는 명시 텍스트 확장자에는 CRLF→LF 비교만 허용한다. **manifest SHA256은 정규화하지 않은 실제 현재 worktree bytes**다. sourceSha는 생성기의 별도 Git 조회가 아니라 신뢰된 호출자가 clean HEAD에 묶는 값이며, 합성 시험의 가짜 SHA를 실제 provenance 증명으로 사용하지 않는다.

## 읽기/검증 경계

모든 선택에 공유 `validatePublicPaths`를 적용해 allowlist·case/prefix 충돌을 먼저 검사한다. lock digest·설치 package version/provenance → 전 파일 metadata precheck → read-only fd에서 byte hash·Git blob 비교 → 선택 전 파일/lock/package metadata 재검증 순서다. size/mtime/ctime/dev/ino/nlink·경로 alias·symlink/hardlink를 검사하고, drift/한도/누락이 생기면 manifest를 반환하지 않고 phase/error와 partialFiles만 보존한다. 라이브러리는 파일을 쓰지 않으며 caller가 새 ignored 결과 파일을 exclusive create한다.

전체 source/dependency를 무차별 hash하지 않았다. private/숨김/DB/녹음/credential·generated/cache·알 수 없는 파일은 내용 읽기 전에 제외/보류했다. 선택 밖 숨김·비빌드114개, generated 디렉터리29개, nested package 경계35개를 집계했다. 제외 카운트는 파일 수와 디렉터리 수가 섞인 필터 횟수이므로 hash 파일 차이와 단순 합산하지 않는다. 시스템 SDK/외부 root/기존 artifacts·cache는 조사하지 않았다.

metadata 재검증은 우발적인 변경 감지이며 적대적인 OS race/ACL/특수 reparse의 완전한 보장은 아니다. registry 공급망 provenance와 런타임 충분성도 별도다.

## 정적/동적 결정과 실제 blocker

| 항목 | 분류 | 결과 |
| --- | --- | --- |
| Git source와 lock-associated 공개 bytes | STATIC_INCLUDE | 선택14,862개에 실제 hash. 전체 manifest의 읽기 검증 완료 |
| Hermes 실행기/runtime4개 | STATIC_INCLUDE | TASK-022 exact 허용·PE import 근거 사용. binary를 실행하지 않음 |
| Hermes ICU/OS LoadLibrary | RUNTIME_UNVERIFIED | ICU deny 유지. OS runtime 존재나 동적 로딩을 조사/실행하지 않음 |
| Metro assets | RUNTIME_UNVERIFIED + 정적 deny | vector-icons Fonts 등의 `.ttf`, distribution `.png` 후보를 stager가 거부. 전부 필수라고 주장하지 않지만 안전하게 무시할 근거도 없음 |
| SQLite publication25개/selector | STATIC_INCLUDE / 최종 선택 RUNTIME_UNVERIFIED | 공개 바이트는 선택 대상. 실제 Gradle property와 publication 선택을 실행하지 않음 |
| Android native/generated | RUNTIME_UNVERIFIED + 정적 deny | `node_modules/expo-sqlite/android/CMakeLists.txt`, `node_modules/react-native-safe-area-context/android/src/main/jni/CMakeLists.txt` 등은 INPUT_REJECTED. 이미 확인한 native CMake 경로를 목록에서 조용히 없애지 않음 |
| iOS 전용 장경로·credentials/cache/숨김/DB/음성 | STATIC_EXCLUDE | 현재 Android 공개 후보의 선택에서 제외. 비밀 내용은 읽지 않음 |

거부된 공개 후보는 **5,920개**, 미설치 optional 분류10개다. 거부 중 CMakeLists/Gradle Kotlin/font/image/groovy에 해당하는 잠재 빌드 후보173개가 있지만 **173개 모두 필수라는 결론은 아니다**. README/map/iOS 등도 거부 목록에 섞여 있다. 이 분류가 끝나지 않았으므로 전체 결과는 **BLOCKED_INPUT_CLOSURE**다. stager 규칙을 이 TASK에서 추가로 넓히지 않았다.

## 다음 단 한 번의 공개 staging 승인 제안

전체 closure를 확정한 뒤 검토된 launcher/외부 경계가 준비되면, **새 `C:\b\p023-71c0d59b-951c9a1e`에서 이 digest의 선택14,862개/157,700,428bytes만1회 복사·hash 대조하고 종료**하는 승인 단위를 제안한다. 아직 외부 경로 존재/충돌을 확인하지 않았다. 다른 파일 추가·재취득·npm/SDK 설치·Gradle/Hermes/Metro·키/Firebase/서명은 제외하며 누락·drift·충돌이면 중단한다. 후보와 partial/evidence를 보존하고 자동 clean/재시도하지 않는다.

상한은 선택 count/byte 고정 및 파일당16MiB, 총1GiB/50,000개를 넘지 않는 조건이다. 준비 여유18GiB/유지8GiB와 candidate10GiB 경계도 승인 대상에 명시해야 한다. 현재 stager는 fixture-only이므로 owner 동의만으로 gate를 제거하지 않고 외부 ancestry/ACL/reparse/claim·경쟁 검토를 선행해야 한다. 더 완전한 입력이 필요하면 **새 manifest/digest와 승인 범위를 다시 검토**해야 하며 이번 목록을 완전한 빌드 source로 승격하지 않는다. Play88/정책·법률/유료 탈퇴·보존·운영 백업/실거래도 계속 별도 gate다.
