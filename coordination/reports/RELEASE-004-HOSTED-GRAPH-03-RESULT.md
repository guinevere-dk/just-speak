# RELEASE-004-HOSTED-GRAPH-03 — REVIEW

2026-11-07 KST. 공개 진단기의 관측 손실을 오프라인에서 보완했다. **실제 release graph는 여전히 미확보**이며 `AAB_READY=false / PRODUCTION_NO_GO`다. 이번 CI dispatch·Gradle 프로세스·외부 의존성 다운로드·APK/AAB build/sign/install은 모두 **0회**다. 다음 TASK는 시작하지 않는다.

## 기준·구현·동기화

- [지시서](../tasks/RELEASE-004-HOSTED-GRAPH-03.md): `2fcc1cb873af0e18a97aba4faf4360cfd47b540e`로 깨끗한 협업 브랜치를 ff-only 동기화했다. 최신 AGENTS는 기존과 동일했고 변경하지 않았다.
- 구현 커밋: **`dcd273cc42bf644da7ffd82d929f956d614e094b`**, 지정 `codex/isolated-learning-transfer`에 보존한다.
- 기준 진단 코드: `660006891fca09600594eebf339deb22b3c1a040`. 협업 브랜치에 없던 관련 진단 코드/테스트 **28파일만 Git blob에서 가져왔다**. 전체 제품 브랜치를 병합하지 않았다.
- 그 28파일 중 실제 수정은 `scripts/hosted_graph02/execute.py`, `tests/hosted_graph02/test_execute.py`, `tests/hosted_graph02/test_workflow.py` 3개다. 나머지25개는 기준 bytes와 동일하다. 기존 공개 검사기·두 guard·probe·생성 workflow/INPUTS를 수정하지 않았다.
- 신규6파일은 `timings.py`, `error_observations.py`, `cache_observations.py`와 각각의 오류·cache·통합 회귀 테스트다. 이 최소 의존 코드/테스트 집합은 협업 브랜치에서 재현 가능하다.
- 실제 기본 브랜치의 `.github/workflows/`는 변경하지 않았다. `generated/`에 있는 과거 HG02 묶음은 실행 승인1/1이 소진된 **불변 기준 자료**다.

## 단계별 시간과 실제 프로세스 관측

receipt에 `stageTimings = {schemaVersion:1, clock:MONOTONIC_RELATIVE_MS, scope:SUPERVISED_STAGE_INTERVALS, stages:{...}}`를 추가했다. stage별 필드는 고정이다.

```json
{"status":"NOT_ENTERED","startedMs":null,"endedMs":null,"elapsedMs":null}
```

고정8단계는 `DOWNLOAD_PINNED_GRADLE`, `INSTALL_LOCKED_PUBLIC_NPM`, `GRADLE_FIRST_OBSERVATION`, `ERROR_CLASSIFICATION`, `CACHE_COLLECTION`, `TASK_ENTRY_COLLECTION`, `GRAPH_COLLECTION`, `METADATA_COLLECTION`이다. driver 시작을 공통 단조시계 원점으로 사용하고 정수ms 끝점의 차이를 경과로 기록한다. 실제 진입한 1ms 미만 단계는0ms일 수 있으나 미진입은 반드시null이다.

상태는 `NOT_ENTERED / RUNNING / COMPLETED / FAILED / TIMED_OUT / INTERRUPTED / CLOCK_INVALID`다. finally에서 종료를 기록하고, 역행/비유한 시계는 경과를null로 유지한다. `timingValid=false`이면 진단 성공으로 바꾸지 않는다. 직접 `TimeoutError`는 `TIMED_OUT` 및 `OPERATION_TIMEOUT`으로 구분하며 공통720초 만료로 단정하지 않는다. 모든 네트워크 라이브러리의 중첩 timeout 형태를 분류했다고 주장하지 않는다.

`processTiming`은 별도로 `{scope:POPEN_RETURN_TO_EXIT_OBSERVATION, clock:MONOTONIC_MS_FROM_INVOCATION_START, status, startedMs, endedMs, elapsedMs}`를 기록한다. `status`는 `NOT_STARTED / EXIT_OBSERVED / EXIT_NOT_OBSERVED / CLOCK_INVALID`다. 이는 **Popen 반환부터 직접 자식 종료 관측까지**의 구간이며 JVM 내부 작업별 시간이나 detached 자손의 수명이 아니다. stage 경과는 프로세스 준비/출력 reader/정리 시간을 포함할 수 있어 둘을 구분한다.

실제 Popen 전 deadline 만료·시작 실패는 `launched=false`, null process 시간, `gradleLaunchCount=0`이다. `gradleInvocationAttemptCount`는 호출 시도와 별도다. 정상 반환 후에만 실제 launch 수를 반영한다. 강제 중단·출력 상한·로그 reader 시작 실패·cleanup 실패는 원래 종료 원인을 지우지 않는다. 공개 process code는 `PROCESS_FINISHED`, `EXECUTION_DEADLINE`, `PROCESS_LAUNCH_FAILED`, `PROCESS_INTERRUPTED`, `PROCESS_OUTPUT_LIMIT`, `PROCESS_LOG_IO_FAILED`, `PROCESS_SUPERVISION_FAILED` 등 고정 집합이다.

cleanup 오류는 `PROCESS_TREE_CLEANUP_FAILED / PROCESS_TREE_CLEANUP_TIMEOUT / PRIMARY_EXIT_UNCONFIRMED`만 기록하며 raw 예외를 내보내지 않는다. 직접 자식 종료·reader 종료가 미확인되거나 cleanup 오류가 있으면 cache 읽기를 하지 않고 `CACHE_WRITER_STOP_UNCONFIRMED`를 남긴다. Windows taskkill은 여전히 best effort다. `descendantContainmentProven=false`를 유지하며 OS 격리나 모든 자손 종료를 입증했다고 하지 않는다.

## 오류 관측 schema

`errorObservations`의 고정 필드는 `schemaVersion, phase, processStatus, exitCode, processResultValid, logStatus, observationStatus, errorKinds, moduleIds, inferredSignals`다.

- `phase`는8개 알려진 실행/관측 단계 또는 `UNKNOWN`, process status는 명시적 고정 집합 또는 `NOT_OBSERVED/UNKNOWN`이다. exit는 정수32bit/Windows DWORD 또는null만 허용한다.
- `logStatus`: `READ / EMPTY / MISSING / NOT_PROVIDED / UNREADABLE / NONREGULAR / SIZE_LIMIT`. 최대1MiB+1만 읽고 초과 자료를 일부만 보고 확정하지 않는다.
- `observationStatus`: `OBSERVED_ERROR_KINDS / UNKNOWN`. 명시적 로그 문법 관측과 근본원인 확정은 다르다.
- `errorKinds`: `NODE_MODULE_NOT_FOUND / GROOVY_COMPILATION_ERROR / GRADLE_UNKNOWN_PLUGIN / JAVA_OUT_OF_MEMORY / ANDROID_SDK_LOCATION_MISSING`.
- `moduleIds`는 `expo`, `expo/package.json`, `expo-modules-autolinking`, `expo-modules-autolinking/package.json`, `react-native`, `react-native/package.json`, `@react-native/gradle-plugin`, `@react-native/gradle-plugin/package.json` **8개만** 허용한다. 로그에서 임의 module 이름을 학습하지 않는다.
- 기존 broad regex 결과는 `inferredSignals` 및 호환 `failureClassifications`에만 남긴다. 설명/부정/인용 문구·중첩 오류를 합성 검증했다. 완전한 형태의 오류 문장이 단순 복사된 것인지 실제 진단인지 텍스트만으로 증명하지 못하므로 관측 종류도 근본원인으로 격상하지 않는다.

원문·환경변수·절대경로·자격 증명·예외 전문은 포함하지 않는다. `[A-Z_]+` 같은 형태 검사만으로 임의 예외를 공개하던 경로를 명시적 코드 집합으로 바꿨다.

## cache 부분 수집과 오류 독립성

collector는 이번 호출의 신규 work root 아래 files-2.1만 대상으로 한다. 기존 cache를 찾거나 재사용하지 않는다. 원본 artifact 행의 `group/module/version/name/size/sha256` 및 `FIRST_OBSERVATION_UNVERIFIED`, `trusted=false`를 유지한다.

추가 고정 필드는 `status, cacheRootObserved, cacheInventoryComplete, partialCollection, processedFileCount, rejectedEntryCount, visitedEntryCount, observedBytesRead, errors`다. `errors`는 고정 `{errorCode, stage, count}`로 집계하며 원본 경로·거부 파일명·내용을 포함하지 않는다. accepted bytes와 실제 읽기 bytes를 구분한다.

| 상황 | 표시 |
|---|---|
| root 미관측 | `NOT_OBSERVED`, `cacheInventoryComplete=null`, `totalBytes=null` |
| 확인한 빈/정상 cache | `COMPLETE`, complete=true |
| 일부 정상행 + 오류 | `PARTIAL`, complete=false, 정상행 유지 |
| 정상행 없는 오류 | `REJECTED`, complete=false |
| writer 종료 미확인 | collector 호출하지 않음. 축소된 `cacheObservation`의 고정 `errorCode=CACHE_WRITER_STOP_UNCONFIRMED`, complete=null. 상세 건수는 관측하지 않음 |

정확한 cache 오류 코드는 다음과 같다.

```text
CACHE_WORK_PATH, CACHE_INVALID_LIMIT, CACHE_ROOT_READ_FAILED,
CACHE_PATH_TYPE, CACHE_PATH_DEPTH, CACHE_COORDINATE, CACHE_ARTIFACT_NAME,
CACHE_HASH_DIRECTORY, CACHE_LINK, CACHE_PUBLIC_TOKEN_REJECTED,
CACHE_ENTRY_INTERRUPTED, CACHE_ENTRY_READ_FAILED, CACHE_ENTRY_CHANGED,
CACHE_READ_FAILED, CACHE_HASH_FAILED, CACHE_TRAVERSAL_FAILED,
CACHE_FILE_COUNT_LIMIT, CACHE_ENTRY_COUNT_LIMIT, CACHE_BYTE_LIMIT,
CACHE_TIME_LIMIT, CACHE_COLLECTION_FAILED
```

기본 상한은 regular file 후보10,000 / 읽기2GiB / 탐색 entry100,000 /30초다. 링크·reparse·하드링크·읽기 전후 identity 변화를 거부한다. 키/token/password 형식의 명시적인 credential 표식도 좌표/파일명에서 거부한다. 임의 영숫자 식별자가 비밀인지 모두 판별하는 장치나 동시 악성 writer에 대한 OS 보호는 아니다.

`collectionObservations.phases`에는 task-entry/graph/metadata/error/cache 5개 키를 미리 만들고 `{status, errorCode}`를 기록한다. 한 단계 오류가 나머지 독립 관측을 버리지 않는다. 단계 상태는 `NOT_ENTERED / NOT_OBSERVED / COMPLETE / PARTIAL / REJECTED / FAILED / INTERRUPTED`다. 부분·실패 시 상위 `COLLECTION_INCOMPLETE`를 남기고 성공으로 바꾸지 않는다. 중단은 현재 단계를 `INTERRUPTED`로 확정하고 미진입 단계 키도 유지한다.

create-new 출력을 유지한다. 기존 파일 충돌은 `EVIDENCE_ALREADY_EXISTS`로 구분하고 덮어쓰지 않는다. JSON/XML/IO 오류는 `EVIDENCE_JSON_INVALID / METADATA_XML_INVALID / EVIDENCE_IO_FAILED`, 로그 읽기 거부는 `ERROR_LOG_REJECTED`, 알려지지 않은 예외는 `COLLECTION_PHASE_FAILED`다. 검증된 graph의 구조 결과와 cache/metadata의 완결성은 서로 다른 항목으로 남는다.

## 검증 결과

기준121개를 먼저 실행해121 PASS를 확인한 뒤 보완했다. 최종 **199개 실행 / 198 PASS / 실패0 / 오류0 / skip1**이다. 신규78개 중77 PASS·skip1이며 기존121개는 유지했다. [기계 판독 집계](RELEASE-004-HOSTED-GRAPH-03-TESTS.json).

| suite | 실행 / 결과 |
|---|---|
| `tests/hosted_graph02` |125 /124 PASS·skip1 |
| `tests/hosted_graph` |10 /10 PASS |
| `tests/public_closure` |64 /64 PASS |
| Python AST |15파일 PASS |
| canonical workspace |`npm run workspace:check` PASS, 1.1.9(88), release82Ancestor=true |

개별 재현 명령은 `python -B -m unittest discover -s <위 경로> -v`다. 실제 최종 실행은 `python -B -`에 stdin으로 세 경로를 순회하는 `unittest.TestLoader().discover(root)`를 전달하고 `unittest.TextTestRunner(verbosity=1).run(suite)`로 합산했다. 동일 호출에서 AST와 생성 묶음 원본 byte 대조 및 JSON 집계를 수행했다. 모의 Popen·네트워크 응답 함수만 사용한 orchestration, 가짜 프로세스 출력, 합성 clock/cache/log로 검증했다. 실제 Gradle·Node·JDK 진단 프로세스는 실행하지 않았다. 실제 symlink 거부와 모의 hardlink 거부는 통과했다. **실제 hardlink 생성 시험1개는 Windows 권한이 허용하지 않아 skip**했으며 통과로 세지 않았다.

정상·공통 timeout·별도 operation timeout·조기 실패·미진입·강제 중단·reader 시작 실패·cleanup timeout·출력 상한·누락/불완전 cache·link·읽기/해시 실패·상한·중복 evidence·비밀 유사 문자열을 포함한다. 기존 workflow 테스트2개는 최신 실행기와 과거 payload를 동일하다고 가정하던 비교를 **과거 embedded bytes 대 과거 manifest** 검증으로 정정했다. immutable hash 검사는 유지하고 신규 코드와 과거 payload의 불일치를 별도 테스트한다.

## HG02를 읽기 전용 fixture로 대조한 범위

| 현재 증거로 알 수 있음 | 알 수 없음 / 소급하지 않음 |
|---|---|
| Gradle1회, probe진입0, driver721.281초,720초 deadline | Gradle 단독 소요시간, 단계별 지연 |
| `NODE_AUTOLINKING_FAILED` broad 신호 | 실패 module·정확한 Node 오류·인과관계 |
| `COLLECTION_REJECTED` | 실제 거부 cache 항목·정확한 사유 |
|137좌표·201 artifact 최초 관측 |선택 runtime component/edge/variant/constraint/unresolved 개수 |
|344source files의 기존 전후 hash 일치 |전체 application/plugin/native closure, 실제 AAB 가능 여부 |

HG02 receipt SHA256 `ef068c7336c3d54a8bd46a90cdce25af61f15904e76f309ca182d92d5633e649`를 읽기 전용 회귀에서 대조했다. 과거 receipt에 새 `stageTimings`나 `errorObservations`를 추가하지 않았다. 137좌표·201건의 최초 관측 등급도 그대로다.

## 다음 CI의 시간·비용·위험 평가

이번 코드는 다음 진단의 정보 보존을 개선할 뿐 실행 승인이나 graph 성공 증거가 아니다. 과거 generated INPUTS SHA `4d1bd7a3ee460ace94a3240bcc1173e87cb497b3fda7780d1b09578a308b2781`, workflow SHA256 `7fd9dd289b87fb9bbaf771d9ce2dbf1217d18156c8f8286a8b22aad98173d88d`는 불변이다. 새 helper3개와 수정 execute는 과거 bundle에 없으므로 **그 workflow가 새 관측기를 실행한다고 주장하지 않는다**. 후속 별도 승인에서 새 코드 commit·manifest·toolkit·one-shot run binding을 검토해야 하며 이번에는 재생성/등록/dispatch하지 않았다.

공통 실행기12분, 과거 진단 job15분 경계와 분리해 수집 단계 시간을 관측할 수 있다. 신규 clock 기록은 고정8행이고 log읽기는 최대1MiB+1, cache수집은 기존 한정 root에서30초/10만entry로 제한한다. 다음 실환경의 총시간이나 종료 성공은 오프라인 테스트로 보장하지 못한다. 기간 확대·재시도는 승인하지 않는다.

HG02의 과거 실제 월 사용량 증가$0.14 및 billable$0는 비용 참고값이다. 동일 Windows 요율/5+15분 한도가 유지된다는 가정에서 최대 약$0.20의 포함 compute 소비를 검토할 수 있으나 **현재 잔여 무료량·단가·과금 차단을 확인한 신규 비용 보장은 아니다**. 다음 실행 직전 무료 잔여 및$0 Usage blocked를 다시 확인해야 한다. 이번 작업의 CI 사용량은0이다.

검증 전 public plugin 실행·same-VM 파일/runtime credential 접근·외부 네트워크·전체 저장량 통제 한계는 그대로다. 새 오류 필터/부분 수집을 firewall나 sandbox로 표현하지 않는다. 최우선 후속은 이 오프라인 변경의 ChatGPT 검토이며, 추가 CI는 사용자의 별도 승인 전 금지다.

## 보존·저장공간·종료

동결 app88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, server `8d31ca303c7ab3cc40b910c667c013d537d5f9bf`와 기본 workflow/HG02 원본 증거를 보존했다. 실제 secrets·키·Firebase·DB·녹음·기기·Play·Render 접근0, 기존 파일 삭제0. HG02 hosted/Gradle1/1은 소진 상태 그대로, **AAB0/1 미소진**, Track B·TASK-026/028 HOLD다.

[변경 범위 metadata 점검](RELEASE-004-HOSTED-GRAPH-03-STORAGE.json): 진단 코드34파일485,866 logical bytes, 새 Python bytecode3개45,103bytes. 이전 동일 범위 실측이 없어 전후 볼륨 확보량은 비교 불가다. 기존 cache/전체 workspace 재귀 조사는 하지 않았다. 코드·공식 증거는 C등급으로 보존한다. bytecode는 재생성 가능한 A 후보지만 삭제하지 않고 정확한3경로를 `.git/info/exclude`로 개별 로컬 제외했다. B 기존 cache·작업공간은 접근/정리하지 않았다.

구현과 보고서는 별도 커밋이며 CURRENT를 **REVIEW / ChatGPT 검토 대기**로 갱신한다. 일반 push·원격 SHA 일치 확인 후 중단한다. Codex 최종 PASS 처리 및 다음 TASK 자동 발행은 하지 않는다.
