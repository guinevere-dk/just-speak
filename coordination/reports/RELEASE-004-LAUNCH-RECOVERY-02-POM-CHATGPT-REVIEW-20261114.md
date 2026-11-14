# RELEASE-004-LAUNCH-RECOVERY-02 — ChatGPT POM REVIEW / 조건부 사용자 승인 (2026-11-14 KST)

- **판정:** `POM_ROOT_CAUSE_ACCEPTED / GRAPH_BLOCKED / RELEASE_NO_GO`. 검토 기준 Codex 원격 SHA `aadbc12abec1d776d4c57da9979e5f9a53ba9a31`.
- **현재 출시 관문:** L1~L5 BLOCKED, L6 UNKNOWN, `PRODUCTION_NO_GO`, `AAB_READY=false`. 2026-11-11 납기 미달. 본 기록의 승인만으로 GO 판정 불가.

## 검토 근거 및 한계

[공식 출처 POM 차이 분석](RELEASE-004-LAUNCH-RECOVERY-02-POM-REVIEW-20261114.md)과 같은 디렉터리의 POM 비교 증거, 예산 분석, 기존 잠금 정책을 GitHub에서 검토하였다.

- 정확한 좌표: `org.jetbrains.kotlin.plugin.serialization:org.jetbrains.kotlin.plugin.serialization.gradle.plugin:1.9.24`의 해당 `.pom` 1건.
- Gradle Plugin Portal 원문: 707 bytes, SHA-256 `e15425b74ed3c48d6aee0f21deef4c4399e96d5e25677bf155954d3816116482`.
- Maven Central 원문: 1509 bytes, SHA-256 `b24f5df79d10a8df52b0c7fc2766ec4907ab8c3cefe2b95082c95f3f870a0327`.
- 두 원문은 GAV·packaging·직접 종속성 `org.jetbrains.kotlin:kotlin-serialization:1.9.24`이 같고 XML 설명/라이선스/개발자/SCM/서식이 다르다. 정적 수집기 Portal-first, 실제 Expo 포함 빌드 Central-first의 충돌을 정당한 검증 실패의 원인으로 판단한다.
- 검토는 Codex가 수집해 GitHub에 보존한 공식 원문 증거에 기반하며, 이번 ChatGPT 세션이 별도 발행자 PGP 서명·실제 개별 HTTP origin을 독립 입증했다는 뜻은 아니다. 운영체제 수준 하드 격리와 강제 전송 차단 부재의 잔여 위험은 해소되지 않았다.
- Gradle 공식 dependency verification 문서의 `also-trust` 사용 취지에 따라 **해당 한 파일에 대한 검토된 정확한 대안 SHA만** 허용하는 것이 조건부로 타당하다. 임의 artifact, 전체 Kotlin, repository-wide relaxed verification은 승인하지 않는다.

## 사용자 명시 승인 — 조건부 통합 승인

사용자 선택: **`조건부 통합 승인 (Recommended)`**. 아래 경계는 승인되었고, **Codex가 실제 정책 적용이나 Gradle 실행을 했다는 뜻은 아니다**.

1. 위 정확한 POM의 기존 Portal SHA를 **절대 대체/삭제하지 않고**, Central SHA 하나만 `also-trust`로 추가한다. 기존 317 components, 809 artifacts, 811 checksums, 2 alternative records를 유지하며 예상 812 checksums, 3 alternatives 외 변동은 재검토. Strict verification, 다른 SHA 불일치·미등록 artifact 차단 유지. 원본 실패 증거와 원래 검증 정책 사본 보존.
2. 이전 Phase A graph 1/1 및 신규 graph 묶음의 a1 1/3은 **소진 상태 그대로**. 다음 **a2 단일 graph-only 진단 1회·Gradle 자체 최대20분**만 추가 수행 승인. a3 **HOLD**. 기존 별도 AAB/서명 승인 0/1은 미사용 상태로 남고 이번 작업에서 사용 불가.
3. 2026-11-13의 신규 graph 묶음 **누적 wall time 총60→120분(+60분)**. 이전 확인 53분29.132초 및 이후 POM 조사·후속 준비·회귀 검증·실행 시간을 **같은 원래 baseline에서 모두 승계**하고 리셋하지 않는다. 기존 전체 물리호스트 다운로드/수신 누적 8GiB, 새 batch root 저장 누적10GiB, 외부 비용0원 유지.
4. **C: 드라이브 여유 시작 전 12GiB 이상**, 실행 중 **8GiB+128MiB 이상**을 계측해 보호한다. 2026-11-14 09:50 KST 관측 9,173,958,656 bytes(약8.54GiB)로 당장 진단 **시작 금지**. 새 파일 삭제·AVD/RAM 정리·캐시 교체/삭제는 승인하지 않는다. 공간이 확보되지 않으면 Gradle 호출 전 REVIEW/BLOCKED 보고.
5. 사용자 원본 앱88, 고정 runner, 기존 cache, 키/P12/DPAPI, Firebase·운영 DB, 녹음·기존 사용자 자료, 실패 근거/계획·로그 보존. AAB 빌드·서명/Play 업로드 및 트랙 변경/실거래·유료 AI/Render·운영 변경/기기 조작/TASK-026·028/Track B는 모두 기존 HOLD/별도 승인.
6. 해당 POM 변경, 승인 범위 바인딩·합성 시험, C: 여유와 누적 소모량 증명을 먼저 완료한 뒤 조건 충족 시에만 a2 실행한다. 기타 무결성 오류나 비가시적 외부 접근·차단 실패가 발견되면 근거 보존 후 STOP. 문제를 임의 예외 추가나 검증 완화로 우회하지 않는다.

## 전달 지침

[한 줄 목표·권한 경계](../tasks/RELEASE-004-LAUNCH-RECOVERY-02.md)와 [출시 관문 현황표](../RELEASE-004-LAUNCH-GATES.md)를 기준으로 **GPT-6 Astra Ultra**가 조사·최소수정·시험·조건부 a2까지 자율 판단한다. 사소한 구현 결정은 자율 복구하지만 이번 승인 범위 밖의 권한/삭제/고위험 재시도는 묶어서 요청한다. `REVIEW` 제출 시 L1~L6 변화, 기소진/신규 실행 횟수, 원래 baseline 누적 시간/수신/저장/비용, 공간 계측, SHA 및 미해결 P0를 증거와 함께 기록한다.

**이 검토·승인 기록 작성 자체는 Gradle 0회, 새 신뢰 정책 실제 적용 0건, AAB/서명/배포 0회다.**
