# RELEASE-004-HOSTED-GRAPH-05 — ChatGPT 검토 / PASS (OFFLINE ONLY)

- **검토일:** 2026-11-07 KST
- **검토 기준:** 협업 원격 `892e0c7d05fa3bea5443f76dce63ced82e2d0c4a`
- **구현 커밋:** `27daf125d47da571f301b4a2565a064d064e8ef2`
- **판정:** **PASS — 오프라인 정적 후보 감사 및 순수 실패 분류기·단위시험 범위에 한정.** Gradle 실패원인, 실제 선택 그래프, AAB 준비 및 출시는 **BLOCKED / PRODUCTION_NO_GO**.

## 확인 사항

1. [HG05 RESULT](RELEASE-004-HOSTED-GRAPH-05-RESULT.md), 실제 `scripts/hosted_graph05/{first_failure.py,bindings.py}`, `tests/hosted_graph05/{test_first_failure.py,test_cache_boundary.py}`, HG04 실행기·출력 검증기를 GitHub 고정 SHA에서 직접 읽어 대조했다.
2. API는 입력 bytes만 받아 고정 8개 필드 `schemaVersion/phase/failureCategory/publicScriptRef/publicLine/recognizedPublicModule/evidenceLevel/ambiguous`를 반환한다. 별도 `validate_observation`이 공개 enum·값 범위·null·UNKNOWN 일관성을 확인한다.
3. 공개 3개 Gradle script의 실제 Git blob 기준 상대 경로, 줄 수, SHA256을 바인딩하며 임의 경로, 개인정보·원시 오류, 스택트레이스, 모듈 문자열을 공개하지 않도록 설계됐다. 복수 실패·중첩 cause·비정상/절단/1MiB 초과 입력은 보수적으로 UNKNOWN/ambiguous로 축소한다.
4. Code review상 새 분류기 import에 파일/프로세스/네트워크 I/O가 없다. 기존 HG04 `execute.py`·`security.py`·workflow·generated toolkit·receipt를 변경하지 않았다. 보고상 기존265 + 신규40 = 총305건에서 304PASS, 1SKIP(Windows hardlink 권한), 실패0. **ChatGPT가 별도 Windows 실행/시험을 재현한 것은 아니다.**
5. 정적 원인 감사에서 settings → Node require.resolve → Expo/RN plugin bootstrap 경로는 **실행 가능한 가설**로만 남는다. lockfile에 plugin 선언이 존재하고 Node 버전·PATH가 공개 조건을 만족한다는 점은 일부 가설을 반증하지만, 실제 Gradle exit1의 메시지는 공개 자료에 없어 특정 원인을 뽑을 수 없다. cache64거부는 Gradle 종료 후 관측이므로 exit1 원인이 아니다.

## 주의할 설계 한계 및 다음 결정

- HG05가 `android/settings.gradle` 같은 **정확한 상대경로만** 받아들이므로, 실제 GitHub-hosted Windows Gradle의 절대경로 `* Where:`는 UNKNOWN으로 처리된다. 현 추정 실패가 중첩된 `> ...` 원인이나 다중 줄이면 역시 UNKNOWN 가능성이 높다. **304PASS는 정보획득률 또는 실제 실패분류 검증이 아니다.**
- `OBSERVED_SYNTAX_UNTRUSTED`는 로그 문법의 형태 인식이지 원인·진실성·provenance 인증이 아니다. 임의 문자열을 모듈 오류로 확정하거나 특정 수정으로 연결하지 않는다.
- **HG06에서 별도 CI 없이** 정확한 public root 결속·현실적인 합성 Gradle 문법·폐쇄 스키마 발행/연결 가능성을 검증한다. 기존 HG04 실행 결과를 소급 변경하지 않는다. HG06 종료 후 다음 실행의 정보 이득이 낮으면 진단기 추가 개발을 중단하고 릴리스 검증 경로를 재검토한다.
- 신규 CI는 **별도 사용자 승인 전 0회**. HG02/HG04 CI 각각1/1 소진, 기존 AAB 빌드·서명 **0/1 미소진**, `AAB_READY=false`, Track B / TASK-026 / TASK-028 HOLD. 서명키·Firebase·Play·Render·실기기 변경 권한 없음.
