# RELEASE-004-LAUNCH-RECOVERY-02 — ChatGPT A2 검토 및 사용자 조건부 A3 승인 (2026-11-14 KST)

- **검토 기준:** [A2 RESULT](RELEASE-004-LAUNCH-RECOVERY-02-A2-RESULT.md), 원격 SHA `1a6685cd533a2990e9738543794319382224af69`; A2 세부 영수증·missing-inputs·budget·preservation JSON 대조.
- **판정:** `A2_PARTIAL_ACCEPTED / GRAPH_BLOCKED / RELEASE_NO_GO`. 기존 공식 Kotlin marker POM 대안 문제는 해소되어 실제 Gradle 구성 단계에서 새 3파일 미등록으로 strict 검증이 안전 중단했다. 435 관련 회귀 PASS·0 FAIL·0 제외, Gradle a2 1회, 재시도0, Release graph 미수집·task 진입0, 실제 AAB/서명/배포0. L1~L5 BLOCKED, L6 UNKNOWN, `AAB_READY=false`.
- **검증 한계:** A2 캐시에서 관측한 3개 SHA는 아직 공식 배포 원문과 비교되지 않았으므로 신뢰 정책에 등록할 수 없다. 실제 Windows OS 접근/네트워크 egress의 강제 차단과 publisher PGP 독립 검증은 미입증. GitHub에 제출된 실행 영수증·코드·보고서 검토이며 ChatGPT가 원격 Windows에서 재실행 또는 실기기 검증을 수행한 것은 아니다.

## 발견된 미등록 입력

정확한 세 파일과 캐시 **관측값(신뢰 미등록)**은 [A2 미등록 증거](RELEASE-004-LAUNCH-RECOVERY-02-A2-EVIDENCE/next-missing-inputs.json)에 기록되어 있다.

1. `org.jetbrains.kotlin:kotlin-serialization-compiler-plugin-embeddable:2.1.20` JAR — 관측 SHA-256 `e696506710d2c48d017cc89ccc1ea49101799577092b7021feada95ff62fd57f`.
2. 동일 좌표 POM — 관측 SHA-256 `025d6b071e7d7cf3ec7a79f0d3fe477bd61dbde8abf596d89f8d432f7c019825`.
3. `com.google.code.gson:gson-parent:2.8.9` POM — 관측 SHA-256 `b16e026e63427c1972ad0fc68703ec379b1576e411ba49c32fa9a31ab0bbcffb`.

**정확한 좌표와 배포 원문·제공 checksum/서명·크기·SHA를 공식 Maven repository에서 다시 확인하기 전까지 위 값은 승인된 trust entry가 아니다.** Gradle [Securing Dependencies](https://docs.gradle.org/current/userguide/dependency_verification.html)에 따르면 자동 verification metadata 생성은 현재 내려받은 artifact를 기록하므로 이를 곧바로 신뢰 근거로 사용할 수 없다.

## 자원·실행 검토

- 과거 Phase A 1/1 소진; 2026-11-13 추가 Graph a1+a2 **2/3 소진**, 원래 a3 HOLD. signed AAB0/1 승인 미사용 상태.
- [A2 예산](RELEASE-004-LAUNCH-RECOVERY-02-A2-EVIDENCE/budget-accounting.json): 실행 종료 누적103분42.748초/120분, Cfree 최저16,357,752,832bytes, host RX3,778,854,445bytes/8GiB, 새 batch root4,943,787,148bytes/10GiB, 외부 비용0원.
- [최종 관측](RELEASE-004-LAUNCH-RECOVERY-02-A2-EVIDENCE/final-resource-observation.json): 13:11:42 KST 기준 기존 누적 **110분48.296초/120분**(잔여 약9분11.704초), RX3,806,131,191bytes, Cfree16,354,164,736bytes. 이는 공유 호스트의 관측치로 다시 확인해야 하며 강제 OS quota가 아니다.
- **결론:** 미등록 3개만 기계적으로 추가해 a3를 바로 호출하면 다른 미등록 전이가 이어질 위험이 있다. a3 전에 비실행 정적 추가 누락 탐지와 공식 원문 대조·정확한 pin 검증을 한 번의 작업으로 묶는다.

## 사용자 명시 선택 — 조건부 통합 승인

사용자는 2026-11-14 ChatGPT 승인 질문의 **`조건부 통합 승인 (Recommended)`**을 선택했다. 따라서 아래 조건을 **모두 충족하는 경우**에 한하여 Codex가 사전조사·정책 증분·a3 1회까지 자율 수행할 수 있다.

1. **정확한 알려진 3파일**의 공식 Maven 원문과 개별 해시/좌표/크기 대조 및 가능한 publisher checksum·서명 확인. 기존 캐시 관측 SHA만으로 승인 금지. 불일치·출처 부재·검증되지 않은 버전 충돌은 STOP.
2. A2에서 실제 필요했던 공개 Gradle/Expo 포함 빌드 bootstrap의 의존성 경로를 **공개 정적 증거**(고정 설정·lock·POM 전이·기존 manifest 등)로 조사해 추가 예상 미등록 artifact를 최대한 발견한다. 이번 graph 목적에 필요한 정확한 GAV/파일만 공식 증거로 개별 검증해 최소 증분 pin 등록 가능. 원래 **812개 pin**(및 기존대안)은 무변경 보존, 정책 완화·무제한 trust·`--write-verification-metadata` 자동신뢰 금지. 정적 확인이 불충분하면 a3 실행 금지.
3. 이전 전체 사용량과 후속 준비·검증·실행/보고 시간을 **원래 기준에서 승계**하여 신규 총 **150분**(기존120분 대비+30분). a3 **정확히 1회, Gradle 자체≤20분**, 명령은 원래 허가된 `:app:veroryPublicClosureProbe` 대상 `internalPlayReleaseRuntimeClasspath`의 strict graph-only. a4 또는 이번 a3 실패 후 임의 재호출 금지.
4. 물리 host 누적 RX **8GiB**, 새 batch root 누적 저장 **10GiB**, 비용 **0원**, C: 시작 전 여유 **≥12GiB**, 실행 중 **≥8GiB+128MiB**. 준비 중 사용량 초과 또는 검증/보호 부족이면 Gradle 전에 중단. 이전 REVIEW 대기 구간은 실제 비작업 중단 구간이라고 입증할 때만 기존 회계 관례대로 제외.
5. 기존 앱88·runner·키/P12/DPAPI·Firebase·운영 DB·사용자 녹음/자료·기존 cache/실패 root·a1/a2 영수증/manifest 불변. **파일 삭제, 저장소 정리, 캐시 교체, 실제 AAB/서명/Play·실기기·유료AI·실결제·Render·운영 flag/TASK026/028·TrackB 작업 미승인**.
6. a3 중 새로운 미등록 checksum이 나오면 자동 신뢰·동일 승인 재사용 없이 안전 중단하고 REVIEW에 남긴다. 결과와 무관하게 L1~L6 해제나 `AAB_READY=true` 선언은 해당 관문의 실제 증거 확보 후 별도 검토해야 한다.

[최신 Codex 지시서](../tasks/RELEASE-004-LAUNCH-RECOVERY-02.md)·[단일 관문표](../RELEASE-004-LAUNCH-GATES.md)로 **GPT-6 Astra Ultra**가 실행 방식과 안전한 내부 재시도를 자율 결정한다. REVIEW에는 preflight 증거·공식 URL·정확한 추가 pin 개수/해시·a3 실제 횟수/남은 예산·graph 결과/미해결 P0만 요약하고 보존한다.

**본 ChatGPT 검토·승인 GitHub 문서 갱신 자체: Gradle 0회, 추가 SHA 신뢰 실제 적용0, 파일 삭제0, AAB/Play/운영 접근0.**
