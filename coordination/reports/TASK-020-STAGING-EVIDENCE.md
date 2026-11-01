# TASK-020 — 실제 합성 staging 증거

**STAGE_FIXTURE_PASS — 저장소 내부 합성 파일 복사 1회에 한정.** 실제 Release 후보 staging이나 안전한 외부 쓰기 승인이 아니다. `BLOCKED_RELEASE_PATH / NO_GO_SIGNING_WRAPPER / SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false` 유지.

## 구현 및 호출 경계

새 `scripts/androidPlayIsolatedStage.cjs`의 `stageFixture(options, environment)`는 파일을 실제 복사하는 동기 라이브러리다. CLI는 인자와 관계없이 `STAGING_NOT_AUTHORIZED`, exit1을 반환한다. 외부 production root를 받는 CLI, Gradle/서명/Node child/PowerShell/네트워크 호출, cleanup 기능은 없다.

입력은 `fixtureRoot`, `plan`, `manifest`, `manifestSha256`, `limits` 다섯 필드뿐이다. `plan`은 TASK-019의 검토된 Preflight 결과에서 **mode/status/sourceSha/applicationId/versionName/versionCode/variant/abi/selectors/taskIntent/buildAllowed/signedBuildReady/signingWrapper** 13필드만 추출한 receipt다. 전체 plan의 제안 외부 경로는 받거나 조사하지 않는다. receipt는 서명된 승인 토큰이 아니며, 검토된 plan과 manifest를 넘기는 신뢰된 호출자가 전제다. helper 자체가 Git/원격 승인이나 전체 source provenance를 재증명하지 않는다.

manifest는 `{sourceSha, files:[{path,kind,bytes,sha256}]}`이며, hash는 **`SHA256(UTF8(JSON.stringify(manifest)))`**다. 고정 SHA가 plan과 일치하고 종류·경로·개수·크기·해시가 유효해야 한다. 계획 대상 1.1.9(88)/internalPlayRelease/ARM64/5flag도 유지한다. 입력의 알 수 없는 option과 accessor/getter를 먼저 거부한다. 환경은 이름만 검사하며 signing/Firebase/private/execute/Gradle/Node injection 이름에 해당하는 값은 읽지 않는다. 출력은 검증된 상대경로·크기·해시·단계·허용된 오류 코드만 담는다.

`fixtureRoot`는 이 repository의 `artifacts/task-020-*` 직접 하위 디렉터리여야 한다. source는 그 안의 `input`, destination은 `stage`로 고정돼 source/destination override가 없다. fixture와 실제 조상의 lstat/realpath/identity를 검사하고 단일 `mkdir(stage)`로 원자 claim한다. 이미 있는 빈 폴더·파일·링크도 EEXIST이며 resume하지 않는다. 같은 fixture 이름이 claim token 역할을 하므로 같은 실행 root를 중복 확보하지 못한다.

파일은 manifest의 허용된 공개 경로·종류만 읽는다. `.env/.npmrc`, private credentials/Firebase JSON, 키/DPAPI/DB/녹음, outputs/cache/과거 candidate, 알 수 없는 확장자를 거부한다. 공개 Maven `expo.modules.sqlite` 디렉터리의 `.pom`은 DB 파일과 구분한다. 내용만으로 비밀을 자동 분류하는 도구는 아니므로 **manifest의 공개성 검토는 호출자의 책임**이다. 현재 허용목록은 실제 전체 RN/Expo 배포 closure로 검증되지 않았고 모르는 파일은 거부한다.

복사는 exclusive create·fsync를 사용한다. 파일별 source lstat/fd identity·nlink·크기·hash·mtime, 복사 후 destination hash/크기·별도 identity, 최종 source 재검사를 수행한다. 쓰기 전 root identity와 ancestry를 재확인한다. 한도는 최대50,000파일/입력1GiB/파일당16MiB, 여유 최소8GiB이며 fixture는 더 작은 상한을 사용했다. OS 오류·drift·누락 때 부분 파일을 지우지 않고 BLOCKED 결과를 반환한다. claim 소유권을 재확인할 수 있을 때만 새 `stage-result.json`에 오류를 남기며, 기록 실패도 반환값에 표시하고 덮어쓰지 않는다.

## 단 한 번의 성공 실행

fixture: `artifacts/task-020-fixture-xrIfiw`, source `input`, destination `stage`. 원시 증거는 `artifacts/task-020-evidence-wL2nWq/evidence.json`이다. **3파일, 107 bytes**의 콘텐츠를 복사했고 claim/result JSON 2개는 메타데이터이므로 콘텐츠 수치에 포함하지 않았다.

| 공개 합성 상대경로 | bytes | source = destination SHA256 |
| --- | ---: | --- |
| `src/sample.ts` | 31 | `aeace2d67ef267dee27907fa06fe7c06e846937823aad339de7def4e65bfe631` |
| `node_modules/demo/package.json` | 34 | `01597b1bc6ac8074c7e0032620ff1f469fa40e781867e977b7afcbe04d8ab6b5` |
| `node_modules/expo-sqlite/local-maven-repo/expo.modules.sqlite/demo/1/demo-1.pom` | 42 | `8df28206860389790ad1050bdfcf08b1d26089b6bae3d2eab69b67c32a90b50d` |

manifest SHA256: `574691f6893a081424fcd65ed48b2d46e9a72fae32f552c242ef3aa07da3aada`. receipt sourceSha `723d40eac782c110f72777b8f9d7c8f9e520403a`는 TASK-019 검토 plan에서 가져온 **계약 핀**이다. 이 3개 합성 literal이 해당 Git commit의 실제 앱/dependency blob이라는 뜻은 아니다. 구현 SHA는 TASK-020 RESULT에 별도로 기록한다.

source before/after hash·bytes·mtime·nlink·identity가 동일하고 destination은 hash/bytes 동일, nlink1, 다른 file identity였다. VM에서 staging 모듈에 fs/path/crypto만 제공했고 process/network/child 기능을 주지 않았다. 관찰한 모든 mkdir/쓰기 open은 이 새 destination 아래였다. 재호출은 EEXIST이며 성공 산출물과 메타데이터의 hash/mtime가 그대로였다. 이는 전체 OS syscall 감시가 아닌 함수 호출 경계의 증거다.

## 실패·경쟁·보존

| 검사 | 실제 결과 |
| --- | --- |
| 빈 기존 root / sentinel | 둘 다 claim 거절. sentinel hash/mtime 및 source 불변 |
| 두 번째 입력 hash 불일치 | 첫31byte 파일만 검증 복사 후 SOURCE_HASH_MISMATCH. partial과 실패 JSON 보존. 재호출 EEXIST, partial hash/mtime 불변 |
| 쓰기 중 ENOSPC 주입 | COPY 단계에서 실패. exclusive create된0byte 파일과 실패 JSON 보존; source 불변. 실제 디스크 고갈/프로세스 kill 시험은 아님 |
| 실제 병렬 claim | Worker2개가 공유 barrier에서 동시에 시작. 1개만 claim, 다른1개 EEXIST. claim 승자는 의도한 두 번째 hash 불일치로 종료. **추가 성공 stage0회**, source 불변 |
| 입력 오류 | plan/SHA·manifest hash drift, 파일 수/bytes/여유 한도, 누락 파일·크기 불일치, private/unknown/절대/상대·경로 혼동 거부. 외부 fixtureRoot는 FS probe 이전 거부 |
| 대소문자 중복 | `src/sample.ts`와 `src/SAMPLE.ts` PATH_COLLISION. 초기 `SRC/SAMPLE.ts`는 허용목록에서 INPUT_REJECTED여서 시험 입력만 고침; 거부 정책 약화 없음 |
| 실제 파일 symlink | 새 fixture 내부 link 생성 가능. source 읽기 전 SOURCE_UNSAFE로 거부 |
| junction / hardlink | 새 fixture probe 생성 각각 **EPERM → 2 SKIP / NOT_VERIFIED**. mock 통과로 대체하거나 권한을 올려 재실행하지 않음 |
| CLI / 기존 보호 | CLI는 실제 실행 요청 인자에도 STAGING_NOT_AUTHORIZED. wrapper Build/VerifyConfig AST5검사 통과. TASK-018 Debug guard hash와 좁은 예외/Release·mixed 거부 조건 유지; 실제 Groovy/Gradle 실행 없음 |

신규 파일의 최종 선택 결과는 **9 PASS / 2 SKIP**, 기존 wrapper **5 PASS**다. 초회 신규8 PASS/1 FAIL/2 SKIP에서 case-collision 시험의 fixture 입력 한 줄만 수정하고 그 **부정 시험1개만** 재실행해 PASS로 대체했다. 이미 성공한 실제 stage를 다시 실행하지 않았다. raw 전체 suite가 마지막에 한 번 모두 통과했다고 표현하지 않는다. 제품 staging 코드는 성공 실행 이후 바꾸지 않았다. 세부 assertion별 채택과 raw JSON/log 해시는 TASK-020-VALIDATION.json을 따른다.

## 보장하지 않는 것과 다음 승인 단위

일반 source file의 nlink/identity와 symlink 경계를 검사하지만 Windows의 모든 reparse tag/ACL, 외부 ancestor의 적대적 동시 교체, 검사와 open 사이의 OS race를 완전히 검증하지 못한다. 결과에 `aclAndHostileConcurrentReplacement=NOT_VERIFIED`, `unusualReparseTags=NOT_VERIFIED`, `externalStageAllowed=false`를 항상 표시한다. **안전하다고 가정해 외부 staging을 허용하는 분기가 없다.** 이 fixture helper를 source 그대로 외부 root에 적용할 수 없다.

다음 한 가지 owner 승인 제안은 **`C:\b\p020-7b61c84e`라는 새 후보 root에서 공개 입력만 1회 stage하고 종료**하는 범위다. 아직 그 경로의 존재도 확인하지 않았고 충돌하면 중단해야 한다. 승인 전에 별도 지시/검토로 외부 ancestry·일반/비정상 reparse·hardlink/ACL/경쟁 경계를 검증할 수 있는 경로를 준비하고, 최신 검토 source SHA의 실제 파일별 manifest를 확정해야 한다. owner 동의만으로 현재 fixture gate를 제거하지 않는다.

대상 범위는 고정 Git 공개 앱 entry/src/assets/Android config·두 공개 signing-policy JSON·필수 공개 helper, canonical 설치 RN/Expo/공개 Maven 파일의 검토된 manifest뿐이다. source/dependency 합계 최대1GiB·50,000 dependency files, source당 최대16MiB, 준비 여유18GiB/유지8GiB, 후보 전체10GiB를 상한으로 제안한다. 실제 blob/package bytes는 새로 대조해야 하며 과거472/28,968개 수치를 최신 입력으로 간주하지 않는다. cache/outputs/개인 파일·실 DB/음성·키/Firebase는 제외한다. **다운로드·npm/SDK 설치·공개 의존성 재취득도 이 staging 승인에는 포함하지 않고, 누락이면 중단**한다.

실 서명/Firebase·Gradle Release graph·versionCode88/Play 트랙·법률·Render·실기기/AI/결제/RTDN은 모두 별개다. 기존 TASK-017/018 외부 APK/AAB/root/cache는 열거나 수정하지 않았다. 기존 파일 보존을 새 전체 hash 조사로 증명했다고 주장하지 않으며 이번 fixture와 partial 증거도 자동 삭제하지 않는다.
