# RELEASE-004-LOCAL-AAB88-SELECTION-04 — ChatGPT 검토

- 검토: 2026-11-07 KST
- Codex REVIEW HEAD: `c16af30e6b41f350c242ec1df7d58b3ef0d72d34`
- 판정: **PASS (승인된 실행 전 STOP 판단 한정) / RELEASE SELECTION BLOCKED**
- 원본 코드 변경 0 / 신규 Gradle 0 / 공식 repo download 0 / QA APK·AAB 빌드·서명 0.

## 확인한 사실

공유 Windows 사용자 workspace에서 별도 OS guest의 존재/격리 정체성과 host private file 미공유, 공식 repo만의 OS egress, 30분·2GiB·10GiB 강제 quota 및 공개 plugin/tool trust를 검증하지 못했다. Docker·Podman·VM CLI는 단순 PATH 검색에서 확인되지 않았으며, WSL 명령은 있으나 상태 조회가 exit4294967295로 실패했다. 이를 장치 전체의 설치 부재라고 단정하지 않은 보고가 정확하다.

이 상태에서 Gradle을 호출하지 않은 것은 지시서에 부합한다. 실 graph component/edge/variant/constraint/unresolved는 계속 UNKNOWN. SELECTION-04 Gradle 권한 **0/1 미소진**, 기존 AAB build+sign **0/1 미소진**. 앱88/동결 runner/기존 cache/키·Firebase/기기·운영/Play는 보존, AAB_READY=false / PRODUCTION_NO_GO.

## 경영·기술 판단

이전 SELECTION-04의 모든 OS guest/egress/hard quota를 반드시 입증한 다음에야 첫 공개 graph task를 실행하라는 조건은 현재 사용 가능한 환경에 비해 과도했다. 이 설계 선택은 ChatGPT의 책임이다. 같은 검증 절차를 반복하라고 하지 않는다.

이미 TASK-017에서 `:app:assembleDevLocal` 개발 APK가 성공했지만 `devLocal`에는 내장 JS bundle이 없고 로그인·AI·billing이 꺼져 있다. 이 아티팩트만으로 상품 핵심 기능 QA가 끝났다고 할 수 없다. 앱88의 `react.debuggableVariants=['devLocal']` 설정상 일반 `debug` 계열은 JS bundle을 내장할 수 있는 구조다. 실 QA에 의미 있는 다음 경로는 **별도 앱 ID의 독립 실행 QA Debug APK**를 표준 로컬 개발 환경에서 한정 빌드하는 것이다. 다만 이것은 이전 guest-only 승인 범위를 벗어나므로 사용자 GO가 필요하다.

[QA-STANDALONE-05 DRAFT](../tasks/RELEASE-004-QA-STANDALONE-05-DRAFT.md)는 새 위험/권한 선택 전에는 실행하지 않는다. Play Internal signed AAB와 실제 로그인·AI/유료 구매의 출시 QA는 별도 관문이다. TASK-026/028·Track B HOLD 유지.
