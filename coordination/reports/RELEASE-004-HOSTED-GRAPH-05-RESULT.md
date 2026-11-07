# RELEASE-004-HOSTED-GRAPH-05 — REVIEW / OFFLINE IMPLEMENTED

독립된 순수 bytes 분류기와 검증기를 구현하고 정적 원인 후보를 대조했다. 신규40개 포함 **305실행 / 304PASS / 실패0 / 오류0 / SKIP1**이다. HG04 실제 실패 원인은 여전히 `GRADLE_EXIT_1_BEFORE_PROBE / ROOT_CAUSE_UNKNOWN`이며 graph는 미확보다. 이번 구현 성공을 실제 진단 성공으로 승격하지 않는다. Codex는 REVIEW로 제출하며 PASS 판정은 ChatGPT 검토 대상이다.

## 기준과 변경

- 협업 브랜치 `codex/isolated-learning-transfer`가 깨끗함을 확인하고 원격 fetch 후 `7d7096e7828e35a22e01dc1518d9fe3985cd3cb6`까지 ff-only 동기화했다. AGENTS/PROTOCOL/CURRENT/HG05/HG04 검토·결과·receipt와 저장공간 정책을 읽었다.
- 구현·테스트 전체 SHA: `27daf125d47da571f301b4a2565a064d064e8ef2` (아래5파일). 보고서/CURRENT는 별도 커밋한다. 보고 커밋 SHA는 최종 응답에서 제출한다.
- `scripts/hosted_graph05/__init__.py`, `bindings.py`, `first_failure.py`: 공개 blob hash/줄 범위, bounded 순수 관측 함수 및 독립 schema 검증.
- `tests/hosted_graph05/test_first_failure.py`, `test_cache_boundary.py`: 신규40시험. 기존 HG02/HG03/HG04 코드는 수정하지 않았다.
- 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` 원본 불변. 아래 앱 파일·줄은 전부 이 앱88 SHA의 Git blob 기준이다. execute 참조는 기존 HG04 구현 `94e26d74feed564af4deb63dc3bfb15c4f6c3eff` 기준이다.

## 정적 원인 후보 표

표의 분류는 적힌 명제에만 적용한다. 경로 존재/호출 선언과 실제 실행 실패를 구분한다.

| 가설·검토 명제 | 분류 | 근거 및 한계 |
|---|---|---|
| app task 진입 전에 settings가 Node로 RN/Expo plugin 경로를 해석한다 | EVIDENCE_SUPPORTED | `android/settings.gradle:3–8`, `11–17`에서 providers.exec/require.resolve/includeBuild. `20–23`에서 react.settings/expo-autolinking-settings 선언. 실패 가능한 경로가 있다는 증거이며 해당 구간이 HG04에서 실패했다는 증거 아님 |
| 이번에는 community-autolinking 환경 분기로 강제했다 | EVIDENCE_CONTRADICTED | settings `25–30`은 EXPO_USE_COMMUNITY_AUTOLINKING=1일 때만 community 경로. execute `81–98` child_environment는 처음부터 구성하며 해당 변수를 전달하지 않는다. 선언상 Expo rnConfigCommand 분기 |
| 공개 RN/Expo plugin package가 lockfile에서 누락됐다 | EVIDENCE_CONTRADICTED | `package-lock.json:3280` RN Gradle plugin0.86.3, `4837` Expo57.0.23, `4963` expo-modules-autolinking57.0.13, `9837` RN0.86.3. npm 공개 URL/SRI 존재. settings의 package 이름과 일치. npm ci 성공 관측은 있으나 실제 require.resolve의 성공까지 증명하지 않음 |
| Node22.23.4 자체가 RN/plugin의 선언 Node 범위를 벗어났다 | EVIDENCE_CONTRADICTED | lock의 RN/plugin engines는 `^20.19.4 || ^22.13.0 || ^24.3.0 || >=25.0.0`; receipt22.23.4는 이 범위 안. 모든 전이 도구 호환성 증명은 아님 |
| child PATH 전체에서 Node가 빠졌기 때문에 실패했다 | EVIDENCE_CONTRADICTED | execute `85`는 node.parent를 PATH 첫 경로로 구성하고 `766–775`에서 node --version 성공 확인. Java bin/System32도 포함. 후속 plugin 자식의 실행 결과는 UNKNOWN |
| ignore-scripts 설치로 필요한 bootstrap 산출물이 빠져 Node 해석이 실패했다 | UNKNOWN | execute `785–790` npm ci --ignore-scripts, 이후 require.resolve 경로가 존재. 설치 script를 허용하지 않았고 실제 실패 모듈/파일 증거가 없어 원인 단정 불가 |
| Java17·Gradle9.3.1 또는 plugin 조합이 비호환이다 | UNKNOWN | wrapper.properties `3`은9.3.1, execute `771–784`와 receipt는 Java17.0.20.1/Gradle9.3.1. android/build.gradle `8–11`, `23–24`는 버전 없는 plugin classpath/root plugin. 실제 선택·실패 문맥이 없으며 버전 숫자만으로 호환/비호환을 단정하지 않음 |
| Firebase BOM·Hermes·Maven runtime 선택이 현재 근본원인이다 | UNKNOWN | app/build.gradle `175`, `181–182`, `205–206`에 runtime 의존성 선언. 실제 runtime graph/task 진입이 없어 어떤 선택 edge가 실패했는지 모름. BOM을 설치 의존성으로 만들거나 variant를 합치지 않음 |
| app 설정의 Node 해석/NDK 요구가 실패했다 | UNKNOWN | app/build.gradle `16–18`에 RN/Hermes/codegen require.resolve, `64`에 autolink, `86`에 ndkVersion. receipt NDK 부재는 관측이나 이 구간 진입/실패 증거가 없음 |
| Windows native0xC0000142/CMake 문제가 이번에도 발생했다 | UNKNOWN | 이번 receipt는 직접 자식 Gradle exit1만 확인. node/java 초기 실행 성공과 모든 후속 native 프로세스 성공은 다름. native 시험/빌드 미실행 |
| cache의64건 거부가 Gradle exit1을 발생시켰다 | EVIDENCE_CONTRADICTED | receipt상 Gradle 종료653,703ms 뒤 cache 수집653,812ms 시작. 이 수집기의 거부는 이미 끝난 Gradle의 exit 원인이 아님. 거부 대상 형식 자체는 UNKNOWN |
| timeout이 이번 직접 종료 원인이다 | EVIDENCE_CONTRADICTED | HG04 receipt PROCESS_FINISHED/exit1/624,016ms, cleanupAttempted=false. HG02의 과거720초 만료와 구분 |

public lock SHA256 `d9a7cb89994d393af1c22658a085881f1473d3aa5c35416b1813799d106fb9ce`를 Git blob에서 재확인했다. lock의 선언·출처/SRI 존재는 plugin 실행 또는 다운로드 bytes 전체의 독립 신뢰 검증이 아니다. 외부 문서 조회/의존성 다운로드/Node 실행 진단 없이 정적 근거만 사용했다.

## firstFailureObservation의 공개 schema

API는 `observe_first_failure(raw: bytes) -> dict`, `validate_observation(value)`다. 파일 경로 대신 bytes만 받으므로 링크·파일·환경 접근 기능 자체가 없다. **고정8키**만 허용하며 추가키·타입 강제변환·임의 문구는 거부한다.

| 필드 | 허용값 |
|---|---|
| schemaVersion | 정수1 (bool 불가) |
| phase | UNKNOWN / SETTINGS_EVALUATION / PLUGIN_RESOLUTION / SCRIPT_COMPILATION / CONFIGURATION / DEPENDENCY_RESOLUTION / TASK_ENTRY |
| failureCategory | UNKNOWN / EVALUATION_FAILED / PLUGIN_NOT_FOUND / SCRIPT_COMPILE_FAILED / DEPENDENCY_UNRESOLVED / NODE_MODULE_NOT_FOUND / PROBE_EXECUTION_FAILED |
| publicScriptRef | null 또는 아래3개 정확한 상대경로 |
| publicLine | null 또는 해당 blob의 유효한1-based 정수 |
| recognizedPublicModule | null 또는 expo, expo/package.json, react-native, react-native/package.json, expo-modules-autolinking, expo-modules-autolinking/package.json, @react-native/gradle-plugin, @react-native/gradle-plugin/package.json |
| evidenceLevel | UNKNOWN / OBSERVED_SYNTAX_UNTRUSTED |
| ambiguous | bool |

| 허용 script | 유효 줄 | SHA256 |
|---|---:|---|
| android/settings.gradle | 1–39 | `f9f11ccf33de131b8451dc5de8be3b1336e83db488327d7f96edf7a57d0f97d1` |
| android/build.gradle | 1–24 | `bdb916d3fe7085c9e9f3bb45bd5eacb97f5d2c5a2b2af965642f7d904739ca68` |
| android/app/build.gradle | 1–210 | `3d361d6cd3b442d8da5a0a81a42d95f2f753b1a77a5424fd38f138f4f031bd54` |

세 경로는 frozen Git blob과 기존 HG04 INPUTS의 hash를 각각 대조했다. 로그가 allowlist/hash/줄 범위를 바꿀 수 없다. P12/Firebase 등의 보호 파일은 입력이 아니다.

관측기는 정확한 FAILURE 헤더1개와 완결된 What/Where/Try 구조를 보수적으로 인식하고, What 바로 뒤의 단일 문법만 관측한다. 최초 블록의 줄 위치/offset은 내부 범위 선택에만 사용하고 실제 작성자의 provenance나 발생 순서를 인증하지 않는다. 다수 heading/실패·중첩 Caused by·복수 본문·위치 충돌은 ambiguous=true 및 UNKNOWN으로 축소한다. 후속 stack/help의 문자열은 승격하지 않는다.

빈/짧은/잘린/1MiB초과/비정상 UTF-8·NUL·제어문자는 UNKNOWN이다. **1MiB 정확한 경계**도 시험했다. 절대 Windows/사용자 경로, URL, 백슬래시·대소문자 차이·../link/임의 경로와 범위외 줄은 공개 위치로 인정하지 않는다. 공개 위치가 모호하면 전체 관측을 축소한다. 합법적인 Windows Gradle 절대경로 메시지도 이 버전에서는 보수적으로 UNKNOWN이 될 수 있다. 향후 trusted root를 바인딩하는 별도 검토 없이 절대경로 suffix만으로 공개 경로로 승격하지 않는다.

고정 문법이 맞아도 plugin이 위조할 수 있어 항상 OBSERVED_SYNTAX_UNTRUSTED다. exception 전체명·인수·원문·환경·사용자명·URL·토큰·임의 module은 출력하지 않는다. 실제 Gradle task-entry marker와 `TASK_ENTRY` 문법 분류는 다른 증거다. phase UNKNOWN과 공개 module 문법 관측의 조합도 허용하며 위치 없는 Node 오류를 임의의 settings 실패로 바꾸지 않는다.

## 캐시 서브 이슈

기존 `scripts/hosted_graph02/cache_observations.py:226–227`은 `group/module/version/hash` 깊이4 디렉터리에서 lowercase hex40 또는64 외 이름을 CACHE_HASH_DIRECTORY로 거부한다. 신규 공개 합성 fixture는 정상40/64, 대문자·39/41/63/65자리·비hex·임의 이름과64개 거부 집계를 확인했다. 기존 보안 경계는 수정하지 않았다.

HG04의 거부64건은 entry 수이며 정확한 이름·bytes·그 아래 artifact 개수는 공개 자료에 없다. 합성64건이 실제64건의 원인을 재현했다는 뜻이 아니다. 실제 원인은 UNKNOWN으로 유지하며 고정 오류코드를 없애거나 거부를 성공으로 만들지 않는다.

## 검증 기록과 한계

다음 명령을 각 suite별 독립 Python 프로세스로 실행했다. 설치·network/Popen 실행 진단 없이 기존 모의 suite를 유지했다. 테스트 자체의 git show는 공개 Git blob 읽기 전용이며 Gradle/Node 진단 호출이 아니다.

```text
npm run workspace:check
python -B -m unittest discover -s tests/hosted_graph02 -p test_*.py
python -B -m unittest discover -s tests/hosted_graph -p test_*.py
python -B -m unittest discover -s tests/public_closure -p test_*.py
python -B -m unittest discover -s tests/hosted_graph04 -p test_*.py
python -B -m unittest discover -s tests/hosted_graph05 -p test_*.py
```

| suite | 실행 | PASS | SKIP | 실패/오류 |
|---|---:|---:|---:|---:|
| hosted_graph02 | 125 | 124 | 1 | 0 |
| hosted_graph | 10 | 10 | 0 | 0 |
| public_closure | 64 | 64 | 0 | 0 |
| hosted_graph04 | 66 | 66 | 0 | 0 |
| hosted_graph05 | 40 | 40 | 0 | 0 |
| 합계 | 305 | 304 | 1 | 0 |

SKIP은 실제 Windows hardlink 생성 권한 제한이며 PASS로 바꾸지 않았다. workspace:check는 canonical/1.1.9/88/release82Ancestor=true로 PASS. 신규 Python AST5파일 PASS. 관측기 import는 re와 정적 binding만 허용하는 AST 검사, open/Popen 차단 상태에서 reload/호출 시험 PASS. 신규 파일 민감정보 literal 검사 및 최종 diff 검사도 수행했다.

초기 합성 fixture의 1MiB 앞 공백이 헤더를 손상시킨 경우와 Windows의 대소문자 동일 경로 충돌을 발견해 fixture를 수정했다. 최종 결과는 위40개이며 초기 실패를 최종 성공에 숨겨 합산하지 않는다. 실제 HG04 로그8,747bytes는 이 작업에 없으므로 위 fixture는 실제 실패 재현이 아니다.

## 향후 통합 제안과 추가 승인

현재 HG04 security/generated/toolkit/workflow·과거 receipt·artifact·run hash는 전부 불변이다. 새 분류기를 배포하거나 기존 실행기에 연결하지 않았다. 향후 별도 승인이 있다면 (1) 신뢰된 제어 코드가 private bytes를 읽어 이 순수 함수에 전달, (2) 새 closed schema publisher가 출력8키를 재검증, (3) 새 manifest/toolkit에 코드 SHA 결속, (4) 공개 입력/비밀 배제·무료 잔여·billable0/과금차단·one-shot·시간·잔여 hosted 위험을 다시 검토한 **새 CI 최대1회**로만 관측한다. 관측 불충분 시 UNKNOWN을 유지한다.

Windows 절대경로의 공개 위치 변환이 필요하다면 먼저 frozen source root 및 파일 hash/줄 범위를 trusted control에 결속하는 설계를 검토해야 한다. 로그가 주장하는 root·suffix·script명으로 자체 인증하지 않는다. 새 CI 승인이나 근본원인 수정 승인을 이번 작업에서 발행하지 않는다.

최우선 차단은 여전히 **Gradle exit1의 실제 최초 실패 문맥 부재**다. 정확한 원인 관측 → 필요한 최소 수정 검토 → 실제 release graph·선택 artifact 신뢰/closure 검증 → native/runner 준비 → 별도 AAB 빌드·서명 단계가 남는다.

## 보존·횟수·저장공간

이번 CI/Gradle/Android probe/외부 Node 진단/다운로드/실제 native 시험/빌드/서명/설치/Play·Render·DB·키 접근은 **0회**다. workspace:check의 기존 Node 실행만 지시된 예외로 사용했다. 과거 HG04 CI1/1 및 HG02 CI1/1 소진 유지, AAB 빌드·서명0/1 미소진, AAB_READY=false / PRODUCTION_NO_GO, Track B·TASK-026/028 HOLD. 다음 TASK 자동 시작 없음.

새 영역5파일만 metadata 측정했다. 기존 cache·작업공간의 전수 재귀 스캔/재해시를 하지 않았다. 아래 수치는 논리 bytes이며 디스크 할당량과 다르다. 직전 동일 범위 측정이 없어 증가량 비교는 불가하다. Git 코드·테스트는 C등급 보존이며 기존 사용자 자료/보존 증거 삭제0, 실제 정리0bytes, 볼륨 여유 변화 미측정이다. 임시 합성 cache fixture는 test가 해당 시험에서 생성·사용한 자기 소유 파일만 TemporaryDirectory 종료로 제거한다. 기존 cache는 접근하지 않는다.

| 신규 범위 | 파일 | 논리 bytes | 처리 |
|---|---:|---:|---|
| scripts/hosted_graph05 | 3 | 7,609 | C / 보존 |
| tests/hosted_graph05 | 2 | 11,044 | C / 보존 |

공식 보고서와 CURRENT도 C등급 보존이다. 구현과 별도의 보고 커밋을 일반 push하고 원격 SHA를 확인한 뒤 REVIEW로 중단한다.
