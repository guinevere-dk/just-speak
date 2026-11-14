# RELEASE-004-LAUNCH-RECOVERY-02 — 마이 오픽 출시 준비 자율 수행

- **상태:** REWORK / USER_APPROVED_A3_ONCE_CONDITIONAL_AFTER_STATIC_PREFLIGHT
- **권장 모델:** GPT-6 Astra / Ultra
- **한 줄 지시:** **마이 오픽 앱88의 서명된 Play Internal 후보·실기기 핵심 E2E·무료 3회/구독 33회 권리·AI 비용 상한과 긴급 중단·운영 복구·Play 정책까지 실제 증거로 검증해 출시 관문 L1~L6을 모두 해제 가능한 상태로 만들고, 그 과정의 조사·구현·수정·안전한 재시도·검증 순서는 코덱스가 자율적으로 결정하되 기존 권한 밖의 서명·배포·실결제·운영 변경은 실행 전에 승인받아라.**

## 2026-11-14 A2 REVIEW 이후 — 사용자 조건부 통합 승인 (현재 유효)

- **A2 결과와 새 권한 경계:** [A2 RESULT](../reports/RELEASE-004-LAUNCH-RECOVERY-02-A2-RESULT.md) 원격 `1a6685cd533a2990e9738543794319382224af69`. 이전 POM hash mismatch를 해결해 strict 검증 중 추가 미등록 파일 3개에서 정지했다. 회귀435 PASS, graph0, 추가 graph **2/3 소진**. 사용자는 이번에 **`조건부 통합 승인 (Recommended)`**을 선택하여 a3 **마지막 1회만 조건부 허용**했다. **사전 공식 검증이 불완료면 a3를 소진하지 말고 STOP**, a4·무제한 재시도 금지. 이전 a1/a2 사용 승인문은 완료된 역사이며 새 허가가 아니다.
- **고정된 알려진 누락 3개:** `org.jetbrains.kotlin:kotlin-serialization-compiler-plugin-embeddable:2.1.20` JAR/POM과 `com.google.code.gson:gson-parent:2.8.9` POM. [a2 미등록 목록](../reports/RELEASE-004-LAUNCH-RECOVERY-02-A2-EVIDENCE/next-missing-inputs.json)의 **cache에서 관측한 3개 SHA는 검증 전 신뢰 금지**. Maven Central 등 공식 배포처의 원문·좌표·크기·SHA-256 및 제공된 publisher checksum/서명(있을 경우)을 개별 확인하고 출처·대조·한계를 보고한다. 공식 원문 불일치·출처 미확인 시 FAIL CLOSED. 기존812 pin/기존 대안 모두 원형 보존, 의존성 좌표·버전/저장소 우선순위 변경 금지.
- **다음 missing-input 반복 예방:** 공개·비밀 제외 정적 정보(고정 Gradle 설정/lock, 포함 플러그인, 이미 보존된 metadata와 공식 Maven POM 전이 관계)를 이용해 **a3 전에 예상 bootstrap/설정 단계의 추가 미등록 의존성**을 가능한 한 전수 파악·공식 증거로 검토한다. 정확한 GAV+파일별 공식 원문 SHA가 별도로 검증되고 본 graph 진단에 실제 필요한 경우에만 **최소 범위 증분 pin** 등록 가능하다. 임의 cache hash, 생성 도구의 다운로드 결과, 무차별 `--write-verification-metadata`, 범용 trust/update/검증 완화는 신뢰 근거가 아니다. 추가 누락이 크거나 인벤토리 완결성을 판단하기 어렵다면 a3 실행 없이 REVIEW/BLOCKED; 자동 실행으로 발견 파일을 신뢰시키지 않는다.
- **a3 실행 예산:** 이전 동일 graph batch 누적120분을 **기존 사용분 전체 승계하는 총150분(+30분)**으로만 확대한다. 13:11:42 KST 최종 관측 `110분48.296초`와 이후 준비·공식 비교·검증·봉인·실행·후속 점검 소모를 **같은 기존 방식과 원래 baseline**에 누적; REVIEW 중 실제 작업 중단구간과 작업구간을 증거로 구분, 재시작·시간 재설정 금지. **a3 Gradle 단 1회·자체 실행 최대20분**, `:app:veroryPublicClosureProbe` / `internalPlayReleaseRuntimeClasspath` graph-only, strict verification 유지. 물리 호스트 누적 RX **8GiB**, batch root 누적 **10GiB**, 비용 **0원** 불변. **C: 시작 전 여유≥12GiB, 실행 중≥8GiB+128MiB**. 예산이 준비 또는 실행 중 부족하면 안전하게 중단하고 다른 시간/횟수로 보충하지 않는다.
- **보호/금지/판정:** 공유 Windows에서 OS 강제 격리·강제 egress quota 및 독립 publisher PGP 부재라는 잔여 위험은 그대로 기록한다. 앱88·runner·키/P12/DPAPI·Firebase·운영 DB·기존 cache·사용자 자료·녹음·기존 실패 및 a1/a2 원본 증거 불변. 파일 삭제·AVD/RAM 정리·기존 cache 교체/덮어쓰기, signed AAB 0/1 자동 사용, 실기기/Play/유료 AI/실결제/Render/운영 DB·flag/TASK-026/028/Track B 실행 금지. a3 이후 미등록 파일 발견 시 신규 해시 무승인 신뢰·재실행 없이 STOP. 이 승인으로 `AAB_READY=true`/L1 PASS/출시 GO 선언 불가.
- **자율 진행·증거:** 내부 설계·정적 수집·공식 비교·엄격한 증분 변환·합성 시험·시간/자원 감시 및 a3 여부 판단은 **GPT-6 Astra Ultra**가 일괄 처리한다. 사소한 비파괴 실패는 범위 내에서 스스로 해결하되 **a3 실행 전 official provenance/pins/계측이 모두 증명되지 않으면 호출 금지**. REVIEW에는 3개 및 추가 후보의 verified/unverified 개수·URL·기준SHA, 수정 전/후 정책 해시, 누적 전/후 예산, 호출 표식/영수증, 실제 graph 상태·L1~L6 및 추가 승인 필요 항목을 압축 보고한다. [ChatGPT 판정·승인 기록](../reports/RELEASE-004-LAUNCH-RECOVERY-02-A2-CHATGPT-REVIEW-20261114.md).

## 공통 자율성·승인 경계

- **자율 수행:** `AGENTS.md`·[공통 규약](../PROTOCOL.md)·[출시 현황표](../RELEASE-004-LAUNCH-GATES.md) 안에서 우선순위 결정, 원인 분석, 코드/테스트 수정, 공개·비밀 제외 정적 조사, 비파괴 테스트 및 일반 실패 복구/재시도, 같은 작업의 여러 내부 단계 진행. 사소한 방법 선택·일반 재시도를 ChatGPT에게 되묻지 않는다. 기존 사용자 파일/키/음성·운영 DB·캐시·고정 앱88/runner 보호 조건과 Git 비파괴 조건은 유지한다.
- **새 승인 없이는 실행 금지:** 기존의 별도 AAB 빌드·서명 **0/1 승인분 자동 사용**, P12/DPAPI·업로드 키·Firebase 비밀 접근, Play 업로드/트랙 변경/공개, 실제 구매·환불·유료 AI 요청, Render·Firebase·실운영 DB/flag 변경, 사용자 자료·기존 데이터 삭제, 허가된 수치를 넘는 실행 또는 고위험 재시도. 새 권한이 필요하면 서로 관련된 요청을 **한 번에 모아서** 구체적인 행위·대상·횟수·비용/위험·롤백 가능성을 제시한다.
- **성과와 중단:** 목표는 보고서 분량이 아니라 **출시 관문 변화**다. 안전하게 할 수 있는 조사·구현·검증을 먼저 끝까지 수행한다. 단순 일회성 실패는 이유를 분석해 안전 범위에서 복구한다. 권한, 실제 비밀/사용자 데이터, 원격 충돌, 증거 없는 무결성 같은 본질적 차단만 중단한다. 불가능한 PASS를 선언하지 않는다.
- **보고:** 의미 있는 최대 진전 또는 실제 승인/정보 필요 시에만 동일 작업 `REVIEW` 제출. 매 보고 첫 줄 `출시상태: NO-GO / 11월 11일 납기 초과`(상태가 바뀌면 정직하게 변경), L1~L6 이전→현재·증거/원격 SHA·실행 횟수/비용·남은 P0·추가 승인 목록·현실적인 출시 일정 근거를 짧게 기재한다. Codex는 최종 공개 GO나 본인 작업 PASS를 독단으로 선언하지 않는다.

이전 a2 사용자 승인·POM 정책과 과거 세부사항은 [2026-11-14 a2 실행 전 승인 버전](https://github.com/guinevere-dk/just-speak/blob/7fcfe6005d6571d35efb542df5e26cdb2d98afba/coordination/tasks/RELEASE-004-LAUNCH-RECOVERY-02.md), 2026-11-12 지시는 [원래 보존 버전](https://github.com/guinevere-dk/just-speak/blob/a5ddade5c82f81fdcf305e8b8a8418c047ca0eaf/coordination/tasks/RELEASE-004-LAUNCH-RECOVERY-02.md)에서 확인한다. 과거 설명은 **작업 절차 강제 목록이 아니라 권한·증거 이력**이다. 본 문서와 공통 규약의 명시적 안전 경계가 우선한다.
