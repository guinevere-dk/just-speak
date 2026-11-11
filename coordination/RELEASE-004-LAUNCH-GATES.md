# RELEASE-004 — 출시 관문 단일 상태표

- 작성/초기 문서 검토: **2026-11-12 KST**. 이후 매 지시서 발행·REVIEW 검토 시 갱신.
- 최초 약속한 공개 출시일: **2026-11-11 — MISSED**.
- 대상: 한국 출시명 **마이 오픽(My OPIc)**, 월 33회 `monthly-33` 12,900원, 무료 3회 정책. 제품·가격·무료 정책 변경은 별도 사용자 결정.
- 증거 기준: `codex/isolated-learning-transfer` 원격 `7db57e17317f0076b4de8ee8c60cfddd0294d9cb`, [CURRENT](CURRENT.md) 및 아래 보고서. **현재는 과거 문서 증거를 재평가한 초기값**이며, 실제 Play/Render/OpenAI·실기기 현 상태를 새로 실행·조회한 실측이 아니다.
- 전체: **PRODUCTION_NO_GO / AAB_READY=false / PUBLIC_COST_CLOSURE=false / 기능 OFF**. 이 문서의 상태를 외부 배포 승인으로 해석하지 않는다.

## 필수 출시 관문 (2026-11-12 기준)

| ID | 필수 관문 | 현재 | 현재 확인된 증거 | GO를 위해 필요한 신규 증거 |
| --- | --- | --- | --- | --- |
| L1 | 배포 후보·서명 AAB | **BLOCKED** | release graph 전용0/1, signed Play AAB0/1, `AAB_READY=false`. [SELECTION-04](reports/RELEASE-004-LOCAL-AAB88-SELECTION-04-RESULT.md) OS 격리 증거 미입증으로 Gradle0 | 실제 출시 대상 소스·variant·의존성 고정, 서명 경계 검증, AAB 생성/검증, Play 콘솔 수용 여부 |
| L2 | 핵심 앱 E2E | **BLOCKED** | QA06 standalone Debug APK 검증, Flip5 신원 확인. [CAP20](reports/RELEASE-004-PUBLIC-CAPACITY-20-RESULT.md) 설치0·녹음0, QA 경로 불일치 | 실제 배포 후보에서 Google 로그인 → 질문 → 실제 녹음·저장·재실행 → ASR → 생성/분석 결과·오류 복구 확인 |
| L3 | 무료·구독·권리 | **BLOCKED** | 무료3/유료33 및 기존 유료권/RTDN 회귀는 합성·정적 중심. 실제 Play 구매·복원·환불 대사 불확실 | Play 테스트 트랙에서 가격·결제→권리 33회→차감/복구/구독 갱신·취소·환불/RTDN end-to-end 실증 |
| L4 | AI 비용·한도·긴급 중단 | **BLOCKED** | CAP12–17의 mock·합성 회귀. [CAP18](reports/RELEASE-004-PUBLIC-CAPACITY-18-RESULT.md) 실 공급자 usage·조직/프로젝트 cap·키/운영 적용 미입증 | 모든 live AI 우회 차단, 실 비용 계수/예산 원장, 일·월 상한/동시성/긴급 OFF/복구/경보, 안전한 소규모 실청구 대조 |
| L5 | 운영 연결·배포·롤백 | **BLOCKED** | Render/Firebase 과거 읽기 전용 상태만. 08 후보 미배포/기능 OFF, 운영 키·실 DB·모니터링 증거 미완료 | 승인된 인프라 설정·민감정보 분리·헬스/로그/경보, 점진 배포 및 롤백·DB 보존 확인 |
| L6 | Play 공개 심사·스토어 규정 | **UNKNOWN** | AAB/출시 없음. 현재 Play 정책·스토어 listing·privacy/Data safety·테스트 트랙 심사 증거를 이번 문서에서 새로 조회하지 않음 | 실제 Play Console 현상태·정책/테스트 자격·스토어 준비도·심사/승인 확인 |

**판정 규칙:** `PASS_SOURCE`, `PASS_MOCK`, `PASS_DEVICE`, `PASS_PROVIDER`, `PASS_PLAY`, `PASS_OPERATIONAL`을 혼동하지 않는다. 출시 GO는 필수 L1–L6의 관련 실증 및 사용자 최종 승인에만 가능. UNKNOWN은 PASS가 아니다. 1개의 회귀 테스트 수로 복수 관문을 닫지 않는다.

## 매 지시서/REVIEW에 적용할 추적 규칙

1. 먼저 이 파일·[CURRENT](CURRENT.md)·최신 결과보고서·실제 원격 SHA를 대조한다. 날짜만 새로 쓰고 근거 없는 PASS로 격상하지 않는다.
2. **각 관문별 이전→현재 상태, 신규 증거 링크·SHA, 미완료, 현재 단일 최우선 P0, 다음 행동/승인 주체**를 기록한다. 시험이 없었다면 변화없음/NOT_RUN 명시.
3. 다음 READY 작업은 **출시 관문 하나 이상을 직접 진전**시켜야 한다. 설계·검토만 반복하며 임의 CAPACITY 번호를 늘리지 않는다. 필수 검증 전제와 승인 경계를 설명하고, 막힌 관문을 같은 환경에서 재시도하지 않는다.
4. 모든 지시서에 권장 모델·추론 수준, 수정 허용·금지, 실사용 비용/데이터/배포 권한, 종료 조건을 명시. Codex는 REVIEW까지만, ChatGPT가 PASS/REWORK 및 다음 READY 결정.
5. **누적 차단 3건 우선순위:** (1) 출시에 쓸 signed AAB 부재, (2) 실제 사용 흐름/Play 권리 E2E 부재, (3) 비용·운영 kill switch의 실환경 미증명. 이 순서는 다음 task의 읽기 전용 증거로 재정렬할 수 있으나 이유를 기록한다.
6. 사용자에게 보고할 때 첫 줄에 `출시상태: NO-GO / INTERNAL_TEST_READY / PUBLIC_GO` 중 하나를 쓰고, **원래 11/11 납기 초과**를 GO까지 보존한다.
7. 새 납기는 **필수 관문별 소요/외부 심사 의존을 근거로 제시**한다. 근거 없는 다음날 배포 약속과 실제 Play 심사 승인 시각 확약을 금지.
8. 과거 승인된 signed AAB0/1·release graph0/1는 조건부 권한일 뿐 기존 OS 격리 제한 해제 권한이 아니다. 실제 AI, Play 구매/배포, Firebase/Render/운영 DB 변경은 별도 사용자 명시 승인이 필요하다.

## 이전 근거

- [CAPACITY-20 결과](reports/RELEASE-004-PUBLIC-CAPACITY-20-RESULT.md) · [ChatGPT 검토](reports/RELEASE-004-PUBLIC-CAPACITY-20-CHATGPT-REVIEW.md)
- [CAPACITY-18 사전검토](reports/RELEASE-004-PUBLIC-CAPACITY-18-RESULT.md)
- [CAPACITY-13 선예약 후보](reports/RELEASE-004-PUBLIC-CAPACITY-13-RESULT.md)
- [QA06 Debug APK 결과](reports/RELEASE-004-QA-AUTONOMOUS-06-REWORK-RESULT.md)
- [SELECTION-04 AAB release graph 차단](reports/RELEASE-004-LOCAL-AAB88-SELECTION-04-RESULT.md)

## 이번 문서 승인 범위

이 상태표는 **문서 기반 출시 위험 추적**이다. AAB·Release/Play·실 OpenAI/결제·운영·사용자 데이터 접근을 개시하지 않는다.
