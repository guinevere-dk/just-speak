# TASK-028 R2 — ChatGPT 독립 검토 / CI 세 번째 실행 보류

- 검토일: 2026-11-03 KST.
- 대상 협업 원격 SHA: 73a933fd3986c59b84d7892954b3852ec68e4add.
- 기본 브랜치 등록 SHA: 70d25af9c569f5d7f52d8dd9f64a16d196e339d2 (부모 f09490205aeaff90438b8f08040acb50096432f7). GitHub commit diff는 기존 workflow .github/workflows/task028-debug-aab.yml **한 파일만 변경**.
- R2 GitHub Actions run: https://github.com/guinevere-dk/just-speak/actions/runs/41537598436, job 125593315054, workflow_dispatch/run_number2/attempt1, 2026-11-03 KST.
- GitHub run/job metadata 독립 확인: failure, 소스 취득 단계 success, Debug build/AAB verification 단계 failure, 정제 artifact 단계 success. Runner 검증 JSON과 일치.

## 판정: TASK-028 BLOCKED / GRADLE_BUILD_FAILED_ROOT_CAUSE_UNKNOWN

- CMake tool 검증은 **PASS**. 공개 소스 344 paths/343 Git blobs, npm ci, Gradle 배포 ZIP SHA, sdkmanager NDK/CMake 확인도 Gradle 이전 단계를 통과했다.
- :app:bundleDebug **실제 호출1회, exit1, 약27초**. 임시 Debug key1개 생성. **검증·업로드 Debug AAB 0개**. Gradle 원시 stdout/stderr 파일은 runner 내에만 있었고, Git 기록과 private artifact에는 각각 SHA256만 보존됐다.
- 원시 stdout SHA256: 0a6e3ee20b0956af15b8e6a19ee1f323f87c164281c7fdb527400cd625721a47. 원시 stderr SHA256: 0da583ece991a37703c50377be14bd9ced02ea790345d91b9d35bfcd14d309a5. SHA만으로 오류문을 복원할 수 없다.
- GitHub R2 job의 전체 916행(약88.7KB) 로그를 별도로 확인했으나 Gradle 실행에 대한 오류 본문, Failure/What went wrong 메시지가 없음. 스크립트 인라인 소스 echo가 있을 뿐이며 build output은 파일로 리디렉션됨. Gradle 프로세스가 27초 내 실패한 이유는 로그만으로 **불명확**. 설치/JDK/Maven/Plugin/code/Gradle init guard 중 특정 원인을 추측해 PASS 또는 FAIL 원인으로 기록하지 않음.
- 이 시점 runner는 이미 종료. 보존되지 않은 원시 로그를 GitHub Actions artifact·SHA로 다시 얻을 수 없음. Gradle stdout/stderr raw를 승인 없이 GitHub artifact에 새로 올리려 하지 말 것.
- R2 보호: source 859b9c3e84fd6a8897b5c440f212b876206637fb 고정, 기존 공개 INPUTS 수정 없음, contents:read, NETWORK_EGRESS_ENFORCEMENT_NOT_IMPLEMENTED 및 명시적 사용자 위험 수용 그대로. 디스크 가드 유지, Play/Release/운영·실계정 접근0.
- R2 종료 후 확인한 billing 화면은 Actions billable $0, included compute 남음, Actions/Packages Usage blocked. 사용량 반영 지연으로 최종 청구서 확정 아님.
- R1/R2는 각각 승인된 1회 소진. **추가 CI/Gradle/Debug/키·과금·기본 브랜치 수정은 미승인**. TASK-026 BLOCKED/HOLD 유지, TASK-029 자동 발행 금지.

## 다음 지시: 증거 보존 개선 설계만, 새 CI 실행 금지

같은 TASK-028의 진단 하위 단계에서 Codex **GPT-6 Astra / Ultra**는 원격 AGENTS/PROTOCOL/CURRENT/TASK-028, 실제 등록 workflow 및 R2 RESULT/CI-EVIDENCE/runner JSON/job log를 읽고 다음을 **정적 설계·테스트 초안만** 작성할 수 있다.

1. **Gradle exit1 사유의 안전한 가시화**를 우선 설계. 기존 raw stdout/stderr를 runner 내부에서만 검사하여 실패한 task, exception type/short cause, Maven dependency 좌표/네트워크 실패, Gradle initialization/guard code를 가능하면 식별하는 8~16KiB 이내의 제한된 실패 요약만 추출하는 방법 검토. 전체 raw log 업로드/환경 dump/stacktrace 전체 공개는 금지.
2. 안전한 fail-closed 정제기 설계: 토큰/secret/credential, URL userinfo/query, 사용자 절대경로·개인정보, 높은 위험의 임의 메시지 등을 먼저 마스킹·거부하고, 허용된 줄/구조만 정제 artifact 또는 Github log에 출력. 무작정 grep을 허용 목록으로 간주하거나 패턴 검사를 완벽한 보안 증명으로 주장하지 말 것. 에러 문맥이 남지 않으면 DIAGNOSTIC_UNAVAILABLE로 정직히 보고.
3. **정적 테스트만**: 합성 Gradle 로그로 의존성 resolve 실패/Gradle DSL 실패/태스크 실패/로그 인코딩 이상/키·토큰·URL·경로 포함 메시지의 비노출, 길이 제한, 예외·거부 경로 검증. 기존 `run` helper 및 `public/sanitized.log`와 upload-artifact의 파일 allowlist 제약을 정확히 짚어 필요한 최소 변경과 비밀 누출 위험을 제시. 참고로 기존 public/sanitized.log는 event code만 담음.
4. R3를 검토하려면 새 기본 브랜치 workflow 변경, 사전 $0 과금 확인, 수동 CI 실행 1회/최대60분, Gradle1회와 새 정제 실패 요약 artifact 종류·보존·노출 범위를 각각 사용자가 **새로 명시 승인**해야 한다. 승인 전 기존 기본 브랜치 수정0·CI dispatch0·앱/Gradle/키/소스 변경0·의존성 취득0. 이미 보존된 R2 증거는 절대 삭제하지 말 것.
5. 새 결과는 coordination/reports/TASK-028-R2-DIAGNOSTIC-DESIGN.md(제안)와 TASK-028-RESULT의 후속 절, CURRENT REVIEW로 문서만 일반 커밋·푸시, 원격 SHA 확인 후 중단. TASK-029 새 번호는 자동 시작하지 않는다.

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH.**
