# RELEASE-004-LAUNCH-RECOVERY-01 — 납기 초과 후 출시 차단 관문 수렴

- **상태: READY / 출시 회복 1회성 제한 감사.**
- **작성자: ChatGPT. 날짜: 2026-11-12 KST.**
- **권장 모델: GPT-6.1 Sol / High (필수 아님).** 근거 문서·코드 정적 검증과 출시 우선순위 수렴 작업이다. 실제 사용 모델·추론 강도가 독립 확인되지 않으면 미확인으로 기록.
- **기준 원격 SHA: `7db57e17317f0076b4de8ee8c60cfddd0294d9cb`**, 브랜치 `codex/isolated-learning-transfer`. 시작 때 remote/head 최신성과 clean/ff-only 확인. 변경/분기 충돌이면 안전 중단.
- 원래 **공개 출시 납기 2026-11-11 경과(MISSED)**. 출시는 아직 `PRODUCTION_NO_GO / AAB_READY=false / PUBLIC_COST_CLOSURE=false`. 사용자 명령: **앞으로 매 지시서 작성 전 출시 상태를 점검하고 같은 상태표를 갱신하라**.
- 읽을 것: `AGENTS.md`, `coordination/PROTOCOL.md`, [CURRENT](../CURRENT.md), [출시 관문표](../RELEASE-004-LAUNCH-GATES.md), [CAP20 결과](../reports/RELEASE-004-PUBLIC-CAPACITY-20-RESULT.md), [CAP20 ChatGPT 검토](../reports/RELEASE-004-PUBLIC-CAPACITY-20-CHATGPT-REVIEW.md), [SELECTION-04 AAB 차단](../reports/RELEASE-004-LOCAL-AAB88-SELECTION-04-RESULT.md), [QA06 독립 APK](../reports/RELEASE-004-QA-AUTONOMOUS-06-REWORK-RESULT.md), [CAP18 실제 AI 관문](../reports/RELEASE-004-PUBLIC-CAPACITY-18-RESULT.md)와 관련 최신 12–17 보고서. 파일 전체 무차별 탐색 대신 정확한 증거·변경 대상만 읽을 것.

## 0. 목표 — 다음 출시 실행을 1개로 좁혀라

새로운 synthetic 테스트나 CAPACITY-21, 또 다른 격리 중단 보고를 만드는 것이 아니다. **출시까지의 critical path를 1회의 증거 기반 확인으로 확정**하고, 다음 실제 P0 작업이 더는 잘못된 APK/빌드 경로를 선택하지 않도록 만든다.

- 최근 몇 주의 검증 결과에서 **소스·mock PASS와 실제 운영 GO를 분리**한다.
- 내일 출시 가능하다고 임의 약속하지 않는다. 무엇을 먼저 해야 내부 테스트가 가능하고, 무엇이 끝나야 공개 출시할 수 있는지 명시한다.
- 원격/서버/Play/기기 실태가 확인되지 않으면 UNKNOWN으로 기록하고, 추정으로 green gate를 만들지 않는다.
- 목표 시간 **90분 이내의 문서·소스 정적 확인**. 자원 소모가 예상보다 크거나 전수조사로 번지면 확인된 근거와 NOT_RUN을 보고하고 종료.

## 1. 출시 관문 6개만 재판정

[출시 관문표](../RELEASE-004-LAUNCH-GATES.md)의 L1–L6를 아래 출처와 분리된 판정으로 갱신한다.

1. **L1 출시 바이너리:** 무엇이 실제 공개 대상 branch/commit인가? GitHub 저장소의 실제 기본·릴리스·협업 브랜치 명칭을 read-only로 확인하되 `main`이라는 이름을 가정하지 않는다. 앱88, QA code88, frozen runner, Play upload/app signing 연결, AAB0/1·release graph0/1의 정확한 차단 이유. 실행 가능성 있는 최소 빌드 경로 1개와 필요한 새 사용자 승인 경계를 적는다.
2. **L2 실제 사용자 가치 흐름:** Google 로그인→질문→실제 M4A 녹음/저장·재실행→ASR→답변 생성/분석의 실제 출시 예정 feature-flag·앱 구동 경로 확인. QA06 APK는 vault=false/expo-audio 경로이므로 `AccountVaultModule` 실증이 아님. **어떤 APK에서 어떤 경로를 검증할지** 소스/바이너리 근거로 단일 선택, 없으면 BLOCKED.
3. **L3 가격·권리·과금:** 무료3/월33 `monthly-33` 12,900원, entitlement/예약·차감, Play checkout/RTDN/복원·환불의 현재 정적 증거와 미실측 단계를 구분. 실 구매, Play Console 설정 변경은 하지 않는다.
4. **L4 AI 비용 보호:** CAP12–17 원장/180s/토큰·HOLD·우회 차단의 test-only 범위와 실제 운영 노출 여부, live provider usage와 비용 상한/kill switch/알림·복구의 불확실성을 구분. 프로젝트/조직 실 hard cap이 구현돼 있다고 추정하지 않는다. 정확히 어떤 소규모 유료호출/설정 승인과 증거가 필요한지 명시. 호출/secret 열람0.
5. **L5 운영 배포:** Render 2서비스/Firebase/DB/기능 flag의 후보 vs 실제 배포 SHA, 알림·롤백·모니터링·예비금과 운영 책임자 증거를 기존 보고서에서만 확인. 새 서비스 호출/DB 조회/배포/설정 변경0.
6. **L6 Play 공개 절차:** 현재 repo가 증명하는 Play 계정·track/AAB·권리·스토어 등록·심사 준비 정보와 미확인 정책/심사 자격을 분리. Play Console 로그인·변경0. Play 정책 확인이 필요한 정보는 공식 문서 링크가 이미 있으면 확인, 없으면 `OWNER_VERIFICATION_REQUIRED`로 남긴다.

각 gate는 **status(BLOCKED/PARTIAL/UNKNOWN/PASS_WITH_EVIDENCE), 최신 증거일·SHA, 어느 계층의 PASS인지(source/mock/device/provider/Play/operation), 실사용 차단 위험, 정확한 해제 작업, 승인 필요 여부, 다음 재검증 방법**을 표로 낸다. 과거 508 테스트 통과를 Android/E2E/운영 PASS로 쓰지 않는다.

## 2. 24~72시간 출시 회복용 최소 경로

- **필수 P0만 최대 8개**로 제한해 의존관계 순서로 정리한다. 각 행에 *실제 해결될 gate*, 예상 소요 범위(추정과 근거 분리), 필요한 사용자/외부 승인, 실패 시 되돌리기·HOLD, 확인 가능한 완료 조건을 적는다.
- **현재 실환경 GO를 막는 single highest-leverage blocker 하나**를 추천하고, 그 다음 구현 작업의 이름·목적·수정 범위·실행 조건·모델을 `NEXT_TASK_PROPOSAL`로 제출한다. **새 READY TASK나 실행은 이번 작업에서 금지**: ChatGPT 검토 후 다음 지시서를 결정한다.
- 두 개의 서로 다른 재납기를 구분: `내부 테스트 배포 가능일`과 `일반 사용자 공개 출시 가능일`. 실제 Play 심사/외부 권한은 일정에 불확실성으로 포함; 확약 금지. 정확한 달력 날짜가 불가능하면 `미산정 — 사유`로 기록.
- 이미 반복 BLOCKED인 AVD, Windows isolated guest, QA vault-disabled APK를 그대로 재지시하는 제안은 **불합격**. 위 실패 전제를 제거하거나 사용자의 새 선택이 필요한지 먼저 밝힐 것.
- 비용 안전/결제 보존/출시용 서명은 금전·데이터에 직접 영향을 미치는 P0이므로 "일단 배포하고 나중에 검증" 제안 금지. 사용자가 기능 제한 베타를 명시적으로 선택했다면 공개 출시와 구별해서만 제안.

## 3. 수정·검증 범위

**허용:** `coordination/reports/RELEASE-004-LAUNCH-RECOVERY-01-RESULT.md`, 필요한 소형 비식별 evidence/validation, `coordination/RELEASE-004-LAUNCH-GATES.md`, `coordination/CURRENT.md` 문서 갱신만. 기존 보고서·지시서 이력 수정 금지. 구현 코드 변경·새 helper/스크립트 생성0.

**금지:** Android/Gradle/CI/빌드/서명/AAB/Play 업로드/실결제·실 AI·운영 키/DB/Firebase/Render/계정·기기/ADB/AVD 접근, 일반 빌드와 대용량 cache 처리, 사용자 파일·음성·P12 접근, 외부 공유, 가격/상품/무료 정책 변경, 기존 frozen 앱88/runner/server/08, main/default/release 브랜치 병합, 파일 삭제. 과거 조건부 빌드 승인을 소진하거나 우회하지 않는다.

- `npm run workspace:check` (환경에 설치된 신뢰 가능 node_modules 사용, 없으면 NOT_RUN), 관련 링크/레퍼런스·Git diff check·기존 source hash. 다른 테스트는 새 구현이 없으므로 무의미한 반복을 피한다.
- 결과에 `RELEASE_STATUS: PRODUCTION_NO_GO`, 6 gate 요약, P0 8개 이하, NEXT_TASK_PROPOSAL 정확히 하나, 이번 문서/정적 검증 범위, 미실행, 기준 SHA와 보존 상태 기록.
- 저장소 절차대로 **REVIEW**, 전체 SHA 대조 후 중단. CAP21/RECOVERY-02 자동 시작 금지. ChatGPT가 보고서를 검토해 다음 READY 발행.

## 4. 사용자 전달용 요약

첫 줄: **`출시상태: NO-GO / 11월 11일 납기 초과`**. 그 아래 최우선 P0 3개와 사용자가 반드시 승인해야 하는 단계만 5줄 이내. 지시서·결과보고서 GitHub 경로 첨부.

## ChatGPT 검토

검토 대기. 증거 없는 GO·재납기 또는 새 하위 개발 자동 시작 시 REWORK.
