# RELEASE-004-HOSTED-GRAPH-06 — REVIEW / OFFLINE_E2E_VALIDATED

검증한 실제 Windows 공개 root와 정확한 절대경로를 결속하고, 상위 Gradle 오류 + 단일 공개 모듈 중첩 오류를 제한적으로 관측하는 독립 오프라인 후보를 구현했다. 합성 private bytes → parser → 독립 closed schema → versioned public JSON → 재검증 E2E가 통과했다. **346실행 / 345PASS / 실패0 / 오류0 / SKIP1**이다.

이 판정은 **합성 연결 후보의 검증**이다. 실제 runner 연결·실제 오류 정보획득률·graph 준비 GO가 아니다. `NEW_CI_NOT_RECOMMENDED`, `AAB_READY=false`, `PRODUCTION_NO_GO`를 유지한다. HG04의 실제 근본원인과 graph는 여전히 UNKNOWN / NOT_CAPTURED다. ChatGPT 검토 대기로 REVIEW 제출한다.

## 커밋·범위·보존

- 원격 `71b00088ce903cfe2ad2e7e3a03b3fd30c50a76f`까지 깨끗한 지정 협업 브랜치를 ff-only 동기화했다. AGENTS/PROTOCOL/CURRENT/HG04·HG05 지시·결과·HG05 검토, HG04 실행기/검증기/bootstrap, HG05 코드와 보존 정책을 대조했다.
- 구현·시험 전체 SHA: `6ea0505895b6beccb9942beb691ff47665ce2d2c`, `codex/isolated-learning-transfer`. 신규7파일만 구현 커밋했고 보고서/CURRENT는 별도 커밋한다.
- 신규 `scripts/hosted_graph06/{__init__.py,root_binding.py,parser.py,publisher.py,toolkit.py,generated/toolkit-manifest.json}` 및 `tests/hosted_graph06/test_integration.py`.
- HG05 코드까지 전부 읽기 전용으로 재사용했다. HG02/HG03/HG04 코드·generated·workflow·receipt·artifact·보고서는 변경하지 않았다. 기본 브랜치 변경도 없다.
- 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` 원본 불변. 공개 source344개 전체 사본을 새로 만들지 않았다.

## 실제 공개 위치 결속

외부 trusted control이 `bind_public_root(root)`에 **단일 Windows root 문자열**을 명시적으로 준다. root는 로그에서 유도하지 않는다. 드라이브 절대경로 형식과 각 segment를 검사하고 UNC/device/ADS/traversal/슬래시 보정·예약명 등을 거부한다. 모든 ancestor/root/입력3파일의 lstat로 symlink/reparse 경계를 검사하며 일반 파일·hardlink 수1·size 제한·읽기 전후 파일 identity·SHA256·줄 수를 확인한다.

대상은 HG05의 `android/settings.gradle`(39줄), `android/build.gradle`(24줄), `android/app/build.gradle`(210줄)과 기존 frozen SHA256 그대로다. 이 3개 공개 Git blob만 시험 입력으로 사용했다. 운영 설정·캐시·외부 checkout은 없다.

그 뒤 로그의 `* Where:` **전체 경로 문자열이 검증 시 만든 3경로 중 하나와 정확히 일치할 때만** 공개 상대 경로와 유효 줄을 출력한다. 다른 drive/root/user path·대소문자·slash·유사 이름·suffix·..·ADS는 위치를 자체 인증하지 못한다. 상대경로 로그도 이 후보에서는 root 검증을 우회해 인정하지 않는다. 잘못된 위치는 UNKNOWN/ambiguous로 축소한다. private root는 repr·JSON·상태·예외에 포함하지 않는다.

일반 Windows 파일에서 root/파일 검사는 **현재 Windows OS에서 실측**했다. 실제 정션·심볼릭 링크·hardlink를 생성하지 않았으며 해당 거부 정책은 lstat 모의 입력으로 시험했다. 이들을 실제 OS 링크 거부 실측으로 표시하지 않는다. 정상 파일 snapshot 검사와 종료 플래그는 악의적 동시 writer/detached 자손의 OS 격리가 아니다. 실제 연결에는 writer/reader 종료를 trusted control이 별도 입증해야 한다.

## 문법 관측과 공개 발행

HG05의 bytes-only core 및 공개8키 schemaVersion/phase/failureCategory/publicScriptRef/publicLine/recognizedPublicModule/evidenceLevel/ambiguous를 유지했다. HG06 순수 parser는 exact bound Windows 위치를 내부 상대경로로 변환한 후 HG05 core를 사용한다. 일반 단일 오류 또는 상위 settings/configuration 평가 오류 아래 **들여쓰기된 `> Error: Cannot find module '<허용 공개 모듈>'` 1개**만 추가로 허용한다. module은 기존8개만 가능하고 예외 전체명이나 원문을 반환하지 않는다.

복수 본문/중첩2개/`Caused by:` 체인/다중 heading/불완전 구조·위치 충돌은 UNKNOWN이다. help/후속 stack에서 문자열을 골라 원인으로 승격하지 않는다. phase는 공개 문법의 위치 문맥이며 root cause가 아니다. 모든 비UNKNOWN 관측은 `OBSERVED_SYNTAX_UNTRUSTED`로 남긴다. plugin이 위조한 문법을 인증하지 못한다.

`publisher.candidate`는 종료가 확인된 collector/reader, 최대1MiB bytes, trusted expected input SHA256, 고정 output path `hg06/first-failure-observation.json`을 요구한다. 실제 파일을 쓰거나 로그를 읽는 실행기가 아니라 bytes 발행 후보 API다. 필요하면 expected output SHA도 대조한다. 독립 validator가 fixed8키·타입/enum/줄/module/null·UNKNOWN 일관성을 검사하고 canonical ASCII JSON을 만든다. 직렬화한 bytes를 다시 검증하며 중복 JSON 키·추가키·비정상 수치·임의 문구를 거부한다.

성공한 관측 전달의 control 상태도 항상 `OBSERVATION_ONLY_NO_GRAPH`다. task 성공/graph 성공/AAB 준비를 나타내는 상태가 없다. UNKNOWN도 안전한 JSON 후보일 뿐 graph 성공이 아니다. 미종료는 PRIVATE_COLLECTION_INCOMPLETE, 과대 입력은 PRIVATE_INPUT_REJECTED, input/output hash/path 충돌은 PUBLIC_BINDING_REJECTED, schema/내부 실패는 PUBLIC_OUTPUT_REJECTED 고정 코드만 반환한다. stdout/stderr/logger/traceback으로 원문을 출력하지 않는다. 비밀 유사 marker를 가진 OSError/RuntimeError 주입에서도 출력0·고정 상태만 확인했다.

## 효용과 미시험 구분

| 사례 | 결과 | 관측/제한 |
|---|---|---|
| 검증된 실제 Windows root의 절대 Where + 단일 settings 평가 오류 | SYNTHETIC_RECOGNIZED | SETTINGS_EVALUATION / EVALUATION_FAILED, 공개 script/줄만 출력 |
| 위 형태 + 들여쓰기된 공개 module 오류1개 | SYNTHETIC_RECOGNIZED | SETTINGS_EVALUATION / NODE_MODULE_NOT_FOUND, 허용8개 module 각각 시험 |
| 위 합성 bytes 전체 발행·재검증 | SYNTHETIC_RECOGNIZED | 고정8키 JSON, OBSERVATION_ONLY_NO_GRAPH |
| 다른 root/drive/case/slash/UNC/device/ADS/traversal/유사 이름 | SYNTHETIC_UNKNOWN | 위치 null / UNKNOWN, 로그가 신뢰 root를 만들지 못함 |
| line0/40/음수/bool/소수 (settings), 마지막 유효39 | SYNTHETIC_UNKNOWN / SYNTHETIC_RECOGNIZED | 범위외 거부,39 허용 |
| 중첩2개·Caused by 체인·다중 heading/실패·잘림·NUL·비UTF8 | SYNTHETIC_UNKNOWN | 임의 원인 선택 없음 |
| 임의 module/사용자 경로/URL/가짜 token | SYNTHETIC_UNKNOWN 또는 원문 없는 평가 문법 관측 | 출력에 marker 없음; root cause로 승격 불가 |
| 1MiB 정확한 bytes 경계 / 초과 | SYNTHETIC_RECOGNIZED / 거부 | 경계는 완결된 합성 로그, 초과시 root I/O·발행 없음 |
| reparse/symlink/hardlink 정책 | 모의 거부 PASS / 실제 생성 NOT_TESTED | 실제 Windows 일반 파일 확인과 구분 |
| 실제 GitHub runner root·실제 Gradle nested output·실제 정보획득률 | NOT_TESTED | 새 CI/Gradle0, HG04 private 원문 없음 |
| 악의적 동시 writer·네트워크 차단·자손 종료·Native/CMake | NOT_TESTED | 이 작업은 OS sandbox/실행기 구현 아님 |

## immutable manifest와 향후 연결 파일

신규 manifest는8개 제어 파일의 path/bytes/SHA256, schemaVersion1, HG06 task, 앱88 SHA, versioned output path를 고정한다. 외부에서 검토한 **manifest digest가 먼저** 주어져야 검증한다. 자체 제공 hash를 독립 신뢰로 삼지 않는다. verifier는 고정 allowlist에서 파일 bytes를 다시 읽고 manifest 전체를 재생성해 일치 여부를 확인한다. path/version/hash/size 변화나 duplicate JSON key는 통과하지 못한다. 임의 코드를 import/실행하는 bootstrap은 아니다.

- manifest: `scripts/hosted_graph06/generated/toolkit-manifest.json`, 1,551bytes.
- SHA256: `c4c1b7713f5358f1fec29f7b7e0b2d27b237bbfff7998f66960d640bf3e4cb18`.
- 제어8개: HG05 `__init__.py/bindings.py/first_failure.py`와 HG06 `__init__.py/root_binding.py/parser.py/publisher.py/toolkit.py`.
- **모든 제어 hash를 구현 커밋의 Git blob 바이트와 별도 대조**했다. Windows HG05 작업 파일2개의 CRLF를 발견해 원본은 그대로 두고 별도 `artifacts/release004-hosted-graph06-offline/toolkit-git-lf`에 정확한 Git blob bytes만 준비했다. 후보 manifest는 이 바이트 묶음을 기준으로 재생성·검증했다. checkout의 자동 CRLF 변환본을 그대로 전달하면 verifier는 실패해야 한다. 경계 완화/자동 정규화는 하지 않는다.

향후 새 실행기에 연결하려면 **별도의 새 버전**으로 아래 파일/입력 계약이 필요하다. 이번에는 작성/등록/실행하지 않았다.

1. 새 prepare/generator: 고정 구현 SHA의 위8제어 blob + 공개 source manifest를 추출, 새 manifest 외부 digest에 결속. 후보 생성 API는 toolkit.create_manifest, 검증 API는 verify_manifest다.
2. 새 standalone bootstrap: HG04 원본을 바꾸지 않고 import 전에 새 control bytes/manifest/버전을 검증. 이 작업의 verifier 자체도 외부에서 신뢰된 제어 코드여야 한다.
3. 새 execute/collector: 단일 공개 root의3파일 검증, private log byte size/hash와 collector/reader 종료를 신뢰된 경로에서 확인한 뒤 candidate 호출. 로그가 root/expected digest/종료 플래그를 제공할 수 없음.
4. 새 publisher/upload 계약: `hg06/first-failure-observation.json`만 후보 경로로 명시하고 새 독립 validator·hash 재검증 사용. HG04 기존5문서 security 계약이나 receipt에는 추가하지 않음.
5. 실행을 검토한다면 그때 별도 새 workflow/authorization/one-shot·source SHA·manifest digest·무료 잔여/과금차단·시간/hosted 잔여 위험·원시 출력 비공개 계약을 승인받아야 함. 이번 결과는 승인 요청 또는 CI 실행 GO가 아님.

## 정보 이득과 출시 경로 결정

**NEW_CI_NOT_RECOMMENDED.** 대표적인 합성 중첩 module 오류는 관측할 수 있지만, 실제 Gradle의 generic process-exit 메시지·복잡한 nested chain·알려지지 않은 plugin 예외는 여전히 UNKNOWN이다. HG04 원문이 없어 어떤 문법이 나올지 검증할 근거가 없다. 345PASS를 실제 정보획득률로 환산할 수 없으므로 동일 CI를 곧바로 반복할 근거가 충분하지 않다.

| 대안 | 정보/출시 가치 | 승인·한계 |
|---|---|---|
| 이 후보를 붙여 hosted graph CI 반복 | 일부 module/위치 문법 구분 개선 | 원인 여전히 UNKNOWN 가능, 새 CI 승인·비용/잔여 위험 재검토 필요. 현재 비권장 |
| **기존 TASK-018 성공 방식을 기준으로 최소88의 재현 가능한 빌드·QA 경로를 다시 설계** | 실제 제품 산출물/출시 관문에 직접 연결 | **권장 계획 대안**. 성공 당시 입력/도구/공개 의존성·격리 조건과88 차이부터 검토하고 공개 빌드와 비밀 서명 단계를 분리해 실행 계약 수립. 현재 native/closure 미검증이므로 실행 GO 아님 |
| 기존 Alpha87 산출물을 출시 후보로 재평가 | 신규 빌드 없이 기존 산출물 QA 가능성 | 기능·법률·결제 P0 및 데이터 보존 QA를 별도로 검토해야 하며87 출시 승인 아님 |

권장안은 진단기 반복 추가를 멈추고 **TASK-018 근거를 이용한 최소88 빌드·QA 실행계획 검토로 전환**하는 것이다. 이 계획 작업도 이번 HG06에서 시작하지 않는다. 실제 원인 수정·graph/closure·native 준비·AAB 생성·서명·출시는 각각 미완료 관문으로 남긴다.

## 테스트·보존·종료

```text
npm run workspace:check
python -B -m unittest discover -s tests/hosted_graph02 -p test_*.py
python -B -m unittest discover -s tests/hosted_graph -p test_*.py
python -B -m unittest discover -s tests/public_closure -p test_*.py
python -B -m unittest discover -s tests/hosted_graph04 -p test_*.py
python -B -m unittest discover -s tests/hosted_graph05 -p test_*.py
python -B -m unittest discover -s tests/hosted_graph06 -p test_*.py
```

기존 suite는 각자 독립 Python 프로세스로 재실행했다. 125(124PASS/1SKIP)+10+64+66+40+신규41=**346실행/345PASS/1SKIP**, 실패·오류0이다. SKIP은 실제 Windows hardlink 생성 권한 제한으로 유지했다. 신규6개 Python 파일 AST/정적 import allowlist PASS. 기존 HG04 execute/security/bootstrap import 상태 변화 없음, 명시적 프로세스·파일 open 차단과 stdout/stderr 검사 PASS. 다만 cached import 시험과 AST top-level 검사이며 실제 runner 실행을 재현한 것이 아니다. Python -O에서도 malformed schema 거부를 확인해 보안 검증이 assert 최적화에 의존하지 않음을 검사했다.

workspace:check는 canonical/1.1.9/88/release82Ancestor=true로 PASS. 초기 fixture의 trailing-backslash raw literal 문법을 수정했고 최종 신규41개는 위 결과다. mutable 작업 파일의 CRLF 차이를 수정·덮어쓰지 않고 별도 blob 후보로 해소했다. sensitive literal/최종 diff/원본 불변 범위를 확인한다.

새 영역만 metadata로 측정했고 기존 cache·사용자 자료 전수 스캔/재해시를 하지 않았다. 합성 root/좁은 공개3파일 fixture/변형 fixture/제어8파일 후보는 전부 **C등급 보존**이며 자동 삭제하지 않는다. 이전 같은 범위 측정이 없어 증가량 비교 불가다. 논리 bytes는 실제 디스크 할당량·볼륨 여유와 다르다.

| 신규 영역 | 파일 | 논리 bytes | 건너뛴 link | 처리 |
|---|---:|---:|---:|---|
| scripts/hosted_graph06 | 6 | 14,102 | 0 | C / 보존 |
| tests/hosted_graph06 | 1 | 15,528 | 0 | C / 보존 |
| artifacts/release004-hosted-graph06-offline | 58 | 165,403 | 0 | C / 보존 |

공식 보고서/CURRENT도 C등급이다. 기존·신규 보존 파일 삭제/정리0bytes, 실제 확보량0, 볼륨 여유 변화 미측정. 새 CI/Gradle/외부 Node 진단/추가 다운로드/native 시험/APK·AAB/서명/기기/운영·키·Firebase 접근0. workspace:check의 기존 Node 실행만 지정 예외다. 과거 HG02·HG04 CI 각1/1 소진, AAB 빌드·서명0/1 미소진, AAB_READY=false / PRODUCTION_NO_GO, Track B·TASK-026/028 HOLD를 유지한다. 일반 push·원격 SHA 확인 후 REVIEW로 중단하고 다음 TASK나 CI를 시작하지 않는다.
