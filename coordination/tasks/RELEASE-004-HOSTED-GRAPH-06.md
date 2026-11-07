# RELEASE-004-HOSTED-GRAPH-06 — 실제 오류 관측 준비성 오프라인 연결 검증

- **작업 ID / 상태:** RELEASE-004-HOSTED-GRAPH-06 / ChatGPT READY
- **권장 모델 / 추론:** **GPT-6.1 Sol / High** (권장, 필수 아님)
- **대상 협업 브랜치:** `codex/isolated-learning-transfer`
- **기준 원격 SHA:** `892e0c7d05fa3bea5443f76dce63ced82e2d0c4a`
- **선행 검토:** [HG05 PASS](../reports/RELEASE-004-HOSTED-GRAPH-05-CHATGPT-REVIEW.md) · [HG05 RESULT](../reports/RELEASE-004-HOSTED-GRAPH-05-RESULT.md) · [HG04 실제 실패](../reports/RELEASE-004-HOSTED-GRAPH-04-RESULT.md)
- **실행 승인:** 새 GitHub Actions/CI **0회**, 새 Gradle **0회**, 재시도 **0회**. 실제 AAB 빌드·서명 0/1 승인 미소진.

## 왜 필요한가: 릴리스 문제를 먼저 해결할 수 있어야 한다

HG04의 Gradle은 624,016ms 후 exit1로 종료했고 probe 진입/선택 graph는 0이다. HG05 정적 감사는 실패 원인 단정 근거를 얻지 못했다. HG05의 안전한 8필드 분류기는 **실제 runner와 독립**이며, Windows의 일반적인 **절대 `* Where:` 경로와 중첩 Gradle 오류**를 보수적으로 UNKNOWN 처리한다. 이 상태에서 무작정 세 번째 CI를 실행해도 원인 정보 없이 추가 승인을 소모할 위험이 있다.

**이 TASK의 성공 기준:** 새 CI를 호출하지 않고도, 향후 별도 승인된 실행기에 연결할 후보가 (1) 현실적인 합성 Windows Gradle 실패에서 유용한 제한된 오류 관측을 얻고, (2) 보안 공개 경계를 어기지 않으며, (3) 실제 공개 runtime graph를 얻지 못했을 때 실패로 보고하도록 **오프라인 end-to-end로** 검증된다. 분류기 성능 한계를 숨기면 실패다. 추가 보일러플레이트만 만드는 작업이 아니다.

## 작업 범위

1. **협업/원본 보존 사전관문:** `AGENTS.md`, `coordination/PROTOCOL.md`, `coordination/CURRENT.md`, HG04/HG05 지시·결과, `scripts/hosted_graph04/{execute.py,security.py,bootstrap.py}`, `scripts/hosted_graph05/`와 관련 테스트를 읽는다. `npm run workspace:check`, git branch/remote/status 확인·clean/ff-only만. 미커밋/미추적 자료는 변경·자동 stash·삭제하지 않는다. 원격 예상 외 분기면 BLOCKED.
2. **정확한 공개 위치 신뢰 결속:** HG05 `PUBLIC_SCRIPTS`의 3개 상대 경로+frozen Git blob SHA256+줄 수를 유지한다. 향후 실행기의 신뢰된 외부 control이 미리 검증한 **단일 공개 소스 root**를 명시적으로 주입하고, 그 root 아래 실제 입력3개가 안전한 일반 파일/링크·reparse point 아닌지, freeze hash가 기대값인지 선행 확인한 뒤 **전체 경로가 정확히 일치할 때에만** Windows `* Where:`를 해당 공개 상대경로·유효 줄번호로 바꾼다. 로그가 말한 root·임의 suffix/대소문자 보정·`..\`·UNC/drive/device/ADS·다른 사용자경로·유사 이름으로 자체 신뢰를 만들 수 없다. 조건 미충족이면 `publicScriptRef/publicLine=null` 또는 전체 UNKNOWN/ambiguous; 문자열 원문을 결과에 넣지 않는다. 실제 OS에서 테스트할 수 없는 root-binding 케이스는 `NOT_TESTED`로 남기고 합성 fixture와 혼합하지 않는다.
3. **실제 형태와 가까운 합성 Gradle 문법:** 기존 HG05 bytes-only pure core와 closed 8-key schema를 기본으로 유지한다. 정상 헤더/`* Where:`/`* What went wrong:`/`* Try:`, Windows 경로·들여쓰기된 `> ...`·한 개의 명확한 중첩 메시지·다중/중복 실패를 **합성 bytes만으로** 시험해 어떤 경우에 안전하게 고정 category를 낼 수 있는지 명시한다. 허용 문법이 좁아도 되지만, 대표적인 Windows 절대경로 1개 이상과 top-level+중첩 조합 1개 이상에 대해 기대되는 비UNKNOWN 관측이 실제로 발생해야 한다. 그러지 못하면 `INTEGRATION_NOT_READY`로 보고하고 runner 연결 준비 완료를 주장하지 않는다. 여러 후보/문맥 충돌은 UNKNOWN, 임의 모듈/예외명/사용자 파일명은 출력 금지. 문법 인식은 언제나 `OBSERVED_SYNTAX_UNTRUSTED`; 문법 관측을 root cause, 성공한 task entry, 그래프 증거로 바꾸지 않는다.
4. **독립 폐쇄형 발행 인터페이스:** 기존 HG04 `execute.py`/generated toolkit/실행된 workflow를 **수정하지 않는다**. `scripts/hosted_graph06/`에 향후 collector가 **private Gradle log bytes(최대1MiB)**를 주입할 때 HG05/HG06 parser·독립 공개 schema validator를 통과한 **8키만** 밖으로 내보내는 versioned 오프라인 adapter/publisher를 만든다. 출력 목적 파일은 별도의 versioned `first-failure-observation.json` 후보 또는 명확히 버전이 구별된 receipt field로 설계한다. 기존 HG04의 5문서 `security.py` 계약에 몰래 끼워 넣거나 이전 receipt를 고치지 않는다. JSON 원문·경로·에러텍스트·환경변수·stack·PII/credential 출력 및 stderr/traceback에 대한 유출 테스트를 추가한다. `UNKNOWN`은 유효한 안전 결과지만 고정 schema 검증 실패는 `PUBLIC_OUTPUT_REJECTED` 계열 **고정 코드만** 내고, 원문 로그를 인용하지 않는다.
5. **오프라인 실행기 결속 증명:** 새 adapter와 필요한 코드가 향후 **별도 새 manifest/toolkit 버전**에서 포함·hash 검증될 수 있도록 작은 생성/검증 경로를 마련한다. `HG04 generated` 및 이전 workflow/receipt/artifact의 바이트는 불변. 실제 runner를 돌리지 않고 합성 private bytes → parser → independent security gate → public JSON 후보 → 재검증 순서를 모의 E2E로 입증한다. input/output의 expected hash·path·version 충돌을 검사하고, collector/reader 미종료·초과 bytes·중복 실패에서는 정보 유출/성공 판정이 불가능하도록 검증한다. 외부 checkout·키·Firebase·실제 npm cache/Gradle private output·다운로드 자료를 합성 fixture에 섞지 않는다.
6. **효용·정지 조건:** 정적 `README` 또는 결과보고에 `SYNTHETIC_RECOGNIZED / SYNTHETIC_UNKNOWN / NOT_TESTED` 사례 표와 관측 가능한 phase/category·미확정 root cause를 분리한다. 실제 runner에 코드를 연결하려면 무엇이 변경돼야 하는지 **파일 목록과 immutable binding**을 구체적으로 제시한다. 한 번 더 CI를 쓰더라도 실패 원인 구분이 충분치 않다면 `NEW_CI_NOT_RECOMMENDED`를 명시하고 **진단기 반복 추가 대신 빌드·출시 경로 재설계 대안**을 비교한다. 이 TASK는 CI 승인 요청 자체나 실행 준비 GO 판정이 아니다.

## 필수 보안/회귀 테스트

- 기존 suite `tests/hosted_graph02`, `tests/hosted_graph`, `tests/public_closure`, `tests/hosted_graph04`, `tests/hosted_graph05`를 유지하며 신규 `tests/hosted_graph06`를 추가한다. 기존 최종 기준: **305개 실행/304PASS/1SKIP**, 이 1SKIP은 권한 제한이며 PASS로 세지 않는다. `npm run workspace:check`와 Python AST/정적 allowlist 검사.
- 대표 합성 good/bad fixture: Windows 드라이브 경로 정확 일치/다른 root/drive·case·slash/UNC/reparse point/링크/relative traversal, 줄0·범위초과·bool, 한 개 완결 오류/다중 heading·`Caused by`·들여쓰기 원인/잘림·NUL·비UTF8·1MiB 경계/초과, public module 8개/임의 모듈 및 가짜 token·secret·URL·user path, schema 추가키/부정 타입/메시지 주입.
- **기존 실행 코드의 side effect 0**을 테스트한다. 합성 테스트는 실제 OS 프로세스 Gradle·CI·Network·P12·operational DB를 호출하지 않는다. mock/open 차단 테스트에서도 민감 문맥 값이 exception·log·artifact로 나오면 실패. 새로운 생성 파일은 C급 보존, 기존 data/cache 삭제0.

## 변경·제출

- 허용: 신규 `scripts/hosted_graph06/`, `tests/hosted_graph06/`, 필요 시 HG05 순수 함수/fixture의 최소 호환 수정, 이번 `coordination/reports/RELEASE-004-HOSTED-GRAPH-06-RESULT.md`, `coordination/CURRENT.md`. 과거 HG04 toolkit/runner/workflow/증거/보고서 등은 불변. 별도 새 versioned manifest 소량 허용.
- 동결 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` 및 기존 공개 입력/hash 불변.
- **금지:** 신규 GitHub Actions workflow 등록/수정/dispatch·CI 재실행, Gradle/실제 Android compile·APK/AAB 빌드·서명, native 재시험, 추가 외부 다운로드, 계정/운영 키·Firebase·DB·개인녹음·기기/ADB/AVD·Play/Render/유료 API 접근, 삭제/정리, main 병합, force push. 기존 HG02·HG04 CI 각1/1 소진; AAB 빌드·서명0/1 승인 **미소진**. `AAB_READY=false`, `PRODUCTION_NO_GO`, Track B / TASK-026 / TASK-028 HOLD.
- 검증 결과에는 코드/테스트와 실측 숫자, SYNTHETIC vs NOT_TESTED, 새 파일/용량 보존, 0회 실행, 해시와 readiness/no-go의 근거를 구분. 구현 커밋 후 보고서+CURRENT REVIEW 별도 커밋. 푸시 전 원격 lease/clean 확인, 일반 push 및 원격 SHA 대조. **다음 TASK·새 CI 자동 착수 금지.** 환경 차단이나 조건 미충족 시 원인/재개 조건과 함께 BLOCKED 또는 PARTIAL로 보고.
