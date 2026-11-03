# TASK-028 R2 후속 — 제한된 Gradle 오류 요약 설계

2026-11-03 KST. **REVIEW / DESIGN_AND_SYNTHETIC_TESTS_ONLY / R3_NOT_AUTHORIZED.** 지시 기준 `6383326e3b2204dff6ede3e4e432d039ed516b44`와 [ChatGPT 최종 검토](TASK-028-R2-CHATGPT-REVIEW.md)를 따른다. 요청 모델 GPT-6 Astra / Ultra. 이번 산출물은 협업 문서와 오프라인 검증용 prototype이며 기존 workflow·기본 브랜치·앱 실행 코드에 적용하지 않았다.

**권장안은 기존 `verification.json` 안에 최대8KiB의 `gradleDiagnostic` 객체를 추가하는 것이다.** 원시 로그 문장을 마스킹한 뒤 재출력하지 않는다. 미리 검토한 유한한 task/exception/cause/guard/dependency 값만 출력하고, 나머지는 버리거나 `DIAGNOSTIC_UNAVAILABLE`로 처리한다. 기존 artifact 파일 집합과 업로드 경로를 늘리지 않는다.

R2의 구체적인 Gradle exit1 원인은 계속 **UNKNOWN**이다. 아래 합성 오류 예제와 분류는 R2 원인을 추정하거나 재현한 것이 아니다. 원본 stdout/stderr는 runner 종료 후 접근할 수 없고 두 SHA만으로 복원할 수 없다. R1/R2 각1회 승인 소진, R3 및 기본 브랜치 수정은 미승인이다.

## 등록된 workflow의 실제 증거 흐름

분석 기준 [workflow commit70d25af](https://github.com/guinevere-dk/just-speak/blob/70d25af9c569f5d7f52d8dd9f64a16d196e339d2/.github/workflows/task028-debug-aab.yml), Git blob `bdb868615d963f3d3e3d3084561571c9bd1259e5`, 파일58,867bytes SHA256 `14bc9a1b18d14eb0db68c275d41a84af87aea18ae15c0b7f37719f78b624cbf1`. 원격 현재 기본 HEAD도70d25af이며 보존한 R2 후보와 같음을 확인했다. 아래 줄번호는 이 고정 파일 기준이다.

| 위치 | 현재 동작 | 진단이 사라지는 이유 / 유지할 보호 |
|---|---|---|
| 162–189 `run()` | logs/명령.stdout·stderr를 xb로 만들고 Popen 출력을 파일로 리디렉션 | 콘솔로 raw 출력하지 않음. 185–187에는 exit/시간/SHA만 남김 |
| 173–184 | 진행 중 disk 및 출력 합계 한도 검사, 예외 시 process group 종료 | 이 중단 코드를 진단 기능이 완화하거나 재실행하면 안 됨 |
| 188 | nonzero면 `COMMAND_FAILED_…` Stop | 189의 stdout 반환에 도달하지 못함 |
| 683–693 | 고정 Debug 명령, retry guard, invocation1, BUILD_STARTED 후 run 호출 | R2는 여기서 Gradle exit1; 성공 후 검사/775의 public/debug.aab 복사 미도달 |
| 787–798 | Stop을 BUILD_FAILED/event로 기록, 일반 예외의 임의 메시지는 직렬화하지 않음 | `str(error)`/traceback/출력 tail을 새 진단으로 공개하면 기존 보호가 약해짐 |
| 799–805 | verification.json과 event code만의 sanitized.log 작성 | stdout/stderr 본문은 두 파일에 없음 |
| 806–812 | 정확한 파일 집합·regular/non-symlink·합계100MiB-64KiB 검사 후 upload_ready | 파일명 검사는 JSON 내부 내용의 안전성을 대신하지 못함 |
| 852–865 | ready 조건·고정 action SHA·verification.json/sanitized.log/debug.aab만 업로드,1일 | logs/**·glob·디렉터리 전체 업로드 금지; 기존 명시 경로 유지 |

[R2 원문 검증 JSON](TASK-028-R2-CI-VERIFICATION.json)은 Gradle exit1/27.01초와 stdout/stderr SHA를 기록한다. [플랫폼 증거](TASK-028-R2-CI-EVIDENCE.json)와 [정제 로그](TASK-028-R2-CI-SANITIZED.log)도 같은 중단 코드를 확인한다. 지난 작업과 ChatGPT가 읽은 전체 job log에 상세 Gradle 오류가 없다는 사실은 유지하며, 이번에 재다운로드하거나 새 runner를 실행하지 않았다.

## 공개할 정보와 버릴 정보

[순수 prototype](TASK-028-R2-DIAGNOSTIC-PROTOTYPE.py)는 bytes 두 개를 받아 닫힌 schema 객체로 바꾸는 정책 예제다. filesystem/process/environment/network 기능은 없고 `capture()`의 reader는 메모리 callback만 사용했다. 이 prototype 자체가 runner용 정제기 완성본은 아니다.

| 필드 | 허용 내용 |
|---|---|
| schema / status / reason | 고정 schema 및 AVAILABLE/UNAVAILABLE·고정 실패 사유 |
| rootCause | 항상 **UNCONFIRMED**; 분류 결과를 확정 원인으로 올리지 않음 |
| task | 기존 승인 명령의 APP_BUNDLE_DEBUG 또는 UNKNOWN. 다른 task명은 복사하지 않음 |
| exception | 검토된 Gradle/GradleScript/UnknownPlugin/HttpRequest exception 유형4개 또는 UNKNOWN |
| causes | 의존성 resolve/not-found, DSL compilation, task, plugin, timeout, TLS, guard의 고정 분류 중 최대4개 |
| guard | 현재 고정 workflow의 Gradle init guard 코드9개 또는 UNKNOWN |
| dependency | 현재 workflow가 정확히 pin한 bundletool1.18.1의 고정 ID 또는 UNKNOWN. 임의 GAV/버전/사설 저장소는 출력하지 않음 |

각 분류에는 제한된 실패 문맥과 정확한 템플릿이 필요하다. stdout/stderr 문맥을 합치지 않고 `* Try:` 이후 권고문 등은 제외한다. 알 수 없는 task/좌표의 값은 버리되 알려진 구조가 맞으면 TASK_EXECUTION/DEPENDENCY_RESOLUTION 같은 고정 분류만 남길 수 있다. exception 상세 메시지도 복사하지 않는다. URL·키워드·환경 할당·경로 등을 포함한 고위험 줄은 통째로 제외한다.

정규식은 **탐지 보조**다. 알 수 없는 비밀 문자열을 패턴으로 모두 찾을 수 없으므로 입력에서 잘라낸 문자열을 출력하는 경로 자체를 두지 않는다. raw line·raw tail·자유 텍스트·stacktrace·명령 인자·환경 dump·URI/host/query·개인 경로·계정/메일·인증 값·새 내용 hash/길이를 이 객체에 넣지 않는다. 기존 명령 SHA 기록은 유지한다.

출력은 고정 키/값 검증 후 직렬화하며, 별도의 닫힌 값 조합으로 만든 canonical JSON과 bytes 동일성을 재검사한다. 추가 키·중복 키로 숨긴 데이터·오염된 serializer 출력·허용 외 값·8KiB 초과이면 **객체 전체를 고정 fallback으로 대체**한다. 문자열을 중간에서 잘라 '정제 완료'로 처리하지 않는다. 최종 JSON의 UTF-8 bytes 상한은8,192이며 현 합성 시험 최대 관측은375bytes다.

입력은 각 stream≤256KiB, 합계≤512KiB, 각 stream≤4,096줄, 한 줄≤4,096문자다. strict UTF-8, LF/CRLF 및 TAB만 허용하는 제어문자 정책을 적용한다. ESC/ANSI/OSC/NUL/단독CR/bidi/zero-width/BOM 등 이상은 전체 요약을 거부한다. 초과 로그의 일부 tail이나 잘못된 UTF-8을 replace하여 임의로 이어 붙이지 않는다. 진단 가능성을 줄이는 선택이며 큰 정상 로그도 UNAVAILABLE일 수 있다.

## 다음 승인이 있을 때만 검토할 최소 통합 변경

**아래는 설명용 diff 설계다. 실제 workflow patch 파일·수정 YAML·기본 브랜치 커밋을 생성하지 않았다.** 새 실행 번호·부모·비용 pin도 이번에 변경하지 않는다.

1. 가장 좁은 훅은 `run()`의 Gradle label/nonzero 분기, 즉 기존 명령 exit/SHA 기록과188의 실패 전파 사이이다. 정제 대상은 이미 종료한 `gradle-bundle-debug` 한 건만이며 다른 명령·prepare·성공 경로는 요약하지 않는다. 호출 전 `gradleDiagnostic=DIAGNOSTIC_UNAVAILABLE/NOT_CAPTURED`를 초기화해 RAW_LOG_LIMIT·disk/기타 예외가 정상 종료 처리를 건너뛰어도 의미가 남도록 한다. 안전하게 완료된 snapshot만 이 기본값을 갱신한다.
2. stdout/stderr를 다시 경로로 여는 방법보다 **최초 생성한 읽기 가능한 FD를 유지**하는 Linux adapter를 후속 구현 후보로 권장한다. 현재 xb는 write-only이므로 Gradle 명령만 x+b로 열고, 닫기 전 bounded snapshot을 준비하도록 `with` 수명 배치가 필요하다. 모든 명령의 파일 모드를 일괄 변경하지 않는다.
3. 기존 명령 SHA 기록과 검증된 snapshot SHA를 대조한 뒤, 순수 정제기에 bytes만 넘긴다. reader/정제/직렬화/최종 검증 실패는 고정 UNAVAILABLE를 남긴다. 원래 Gradle exit·Stop·status·횟수·재시도 금지는 그대로 전파한다.
4. `report['gradleDiagnostic']`에 **검증된 객체만** 붙인다. 일반 예외를 JSON 문자열로 넣지 않는다. `sanitized.log`는 기존 event-only를 유지한다. 필요하면 고정 AVAILABLE/UNAVAILABLE event 추가만 별도 검토하며 prototype에는 기존 event 기록을 수정하는 기능이 없다.
5. 기존 `verification.json` writer, 정확한 expected 파일 집합,100MiB 상한, upload path 세 개,1일 보존을 유지한다. 새 summary 파일·logs glob·원시 stdout/stderr artifact·GitHub step summary/raw console 출력은 필요 없다. 삽입 후 파생 chunk/driver 해시와 전체 보안 검토가 다시 필요하다.

개념 흐름(실행 가능한 완성 patch 아님):

```text
Gradle 호출 전 -> 고정 DIAGNOSTIC_UNAVAILABLE/NOT_CAPTURED 초기화
Gradle child 종료 -> 기존 exit/시간/SHA 기록 유지
  if label == gradle-bundle-debug and exit != 0:
      bounded FD snapshot 검증 -> closed-schema classify -> encode -> 재검증
      실패 시 고정 DIAGNOSTIC_UNAVAILABLE
      report.gradleDiagnostic = 검증한 객체
  기존 nonzero Stop 그대로 전파
finally: 기존 verification.json / event-only sanitized.log / artifact gate 유지
```

### Linux reader의 필수 계약 — 아직 미구현·실물 미검증

- log 쌍은 고정 `gradle-bundle-debug.stdout/.stderr`만. 로그가 지시한 경로, glob, 상대 이동, 환경에서 받은 임의 경로를 사용하지 않는다. 소스·키·다른 로그를 읽는 API를 정제기에 제공하지 않는다.
- 생성 시 검토된 logs directory FD/부모 경계, regular file, 소유 UID, mode0600, nlink1, symlink/reparse 부재를 확인한다. FD와 expected basename의 identity를 확인하고 예상 inode/device가 다르거나 디렉터리 경계가 변하면 거부한다. 경로 재개방이 필요해지는 대안은 O_NOFOLLOW/O_DIRECTORY·dir_fd·fstat·nonblocking 등의 별도 검토 없이는 채택하지 않는다.
- 원래 FD로 pread하여 offset을 변경하지 않고 각 limit+1 이내로만 읽는다. 읽기 전후 device/inode/mode/nlink/size/mtime/ctime를 대조하고 두 stream 모두 안정적이어야 한다. 바이트 상한 초과·짧은 읽기·누락·FIFO·link·파일 교체·read error·기록 SHA 불일치는 고정 UNAVAILABLE. 부분적으로 유효한 stream만 공개하지 않는다.
- `p.poll()` 종료가 모든 descendant/Gradle daemon의 쓰기 종료를 증명하지 않는다. 잔여 writer 여부를 입증하지 못하거나 snapshot이 변하면 진단을 거부한다. 자동 재시도/대기 반복/빌드 추가 실행으로 안정성을 '만들지' 않는다. 이 수명 검증 및 실제 FD tests가 후속 구현 검토의 차단 조건이다.
- metadata 안정성 검사만으로 적대적 동일 UID 프로세스를 완전히 격리할 수 없다. 기존 runner의 토큰 분리·소스 pin·네트워크 잔여 위험 수용을 대체하지 않으며, artifact 검사 이후 같은 UID가 바꿀 수 있는 기존 경계도 이 설계만으로 해결됐다고 주장하지 않는다.
- snapshot/hash 전체 I/O 안전성, syscall 조합, 공개 JSON 쓰기의 실패 경로와 artifact gate는 후속 명시 승인된 구현에서 검증해야 한다. 현재 reader 예외 시험은 메모리 계약1개이며 링크/레이스 실물 통과 주장이 아니다.

## 합성 보안 검증

명령: `python -B coordination/reports/TASK-028-R2-DIAGNOSTIC-TEST.py`. 표준 라이브러리만, 설치/네트워크/앱/Gradle/실제 workflow driver 실행0. [시험 소스](TASK-028-R2-DIAGNOSTIC-TEST.py)와 [결과](TASK-028-R2-DIAGNOSTIC-VALIDATION.json)를 보존한다.

**87개 통과·실패0**, 이 중 비밀 치환 속성 시험은256쌍을 비교했다. 모든 값은 새 합성 canary이며 실제 자격증명을 읽어 시험하지 않았다.

- 의존성/DSL/task/plugin/timeout/TLS/알려진 exception·guard 분류, 임의 task·좌표/exception 비공개, 실패 문맥 부재 및 stream 분리.
- token/PAT·authorization·환경 dump·URL userinfo/query/fragment/percent encoding·개인 경로/메일·PEM/멀티라인 키·Firebase/JSON·임의 text/숫자/인코딩 값 비노출.
- invalid/overlong/surrogate UTF-8, ANSI/OSC/NUL/CR/bidi/zero-width/BOM/DEL, 한 stream 손상 시 전체 거부, 입력/줄/행 수 한도, exit0/비정상형 읽기 금지.
- reader 거부 계약, classifier 예외, 임의 DTO·추가 키·중복 cause·길이·잘못된 rootCause 주장, serializer 예외/중복 JSON 키/과대/원문 주입 실패 폐쇄.
- 256개 비밀값만 바꿔도 출력 bytes 동일, 고정 schema 최대 구성을 포함한 상한, 모호한 분류 집합 거부, hostile object의 str/repr 미호출. 모의 catch/annotate/rethrow가 원래 실패와 호출1회를 유지하는 계약 예제도 포함하나 **실제 workflow 통합 시험은0**이다.

이 시험은 정보 공개 정책의 유한한 사례 검증이다. 실제 Linux FD adapter·동시 writer·Gradle 로그 형식 호환성·artifact 종단 통합·CI 성공·R2 원인 확인을 증명하지 않는다. 악성 플러그인이 고정 오류 문구를 위조하거나 분류 선택에 정보를 부호화할 수 있으므로 분류 자체도 제한된 파생 정보이며 완전한 비밀 비간섭 증명은 아니다. 일반 regex가 놓친 비밀이라도 원문 bytes를 복사하지 않는 점이 주요 보호다. 식별력이 부족하면 정직하게 UNKNOWN/UNAVAILABLE로 남긴다.

프로세스 강제 종료·runner 소실·치명적 자원 부족은 Python fallback이나 finally 자체를 실행하지 못하게 할 수 있다. 이 경우 진단 산출물 부재도 UNAVAILABLE로 판단하며, 요약이 항상 생성된다고 보장하지 않는다. 독립 읽기 전용 검토에서 확정 원문 누출 경로는 발견하지 못했으나, reader의 메모리 상한과 실제 I/O 제한을 구분하고 조기 guard 기본값·통합 미검증 한계를 이 문서에 반영했다.

## 후속 승인 조건과 중단

권고 단계는 **실행 없이 이 설계·prototype을 먼저 ChatGPT가 검토**하는 것이다. 실제 adapter/통합을 완성·검증하고 R3를 검토할 때에는 별도 사용자 승인에 workflow 한 파일의 정확한 diff 및 파생 해시, 새 진단 객체의 공개 범위·8KiB/기존 artifact100MiB/1일, source/INPUTS 불변·비밀정보 제외, 현재 계정 추가 청구$0 재확인, HTTPS 잔여 egress 위험 미통제, 수동 Linux1회/60분·Gradle1회·Debug key1개·실패 시 중단을 명시해야 한다. R2 승인을 이월하지 않는다. 이번에는 승인 요청이나 실행 대기를 이어가지 않고 REVIEW로 보고한다.

기본 브랜치/workflow/소스/lock/서명/계정 변경0, 새 CI/Gradle/키/의존성 다운로드/원시 로그 취득/삭제0. TASK-026 **BLOCKED/HOLD**, TASK-029 미시작. **SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NETWORK_EGRESS_ENFORCEMENT_NOT_IMPLEMENTED** 유지.

신규 자료는 coordination/reports의 C등급 설계·합성 시험 증거만이다. 변경 파일 metadata만 측정하고 기존 R1/R2/초안·TASK-017/018/026/benchmark/p1b-stage2 보존, 삭제·확보0. 대규모 스캔/전수 해시/외부 cache 조사 없이 종료 보고에 새 파일 bytes를 기록한다.
