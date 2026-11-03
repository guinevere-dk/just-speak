# 현재 협업 작업 — 2026-11-03 KST

| 항목 | 값 |
| --- | --- |
| **현재 최우선 작업** | **RELEASE-001 / READY — 87기준 출시 P0 안정화·서버·Play 차단 조사** |
| 목표 | **2026-11-10 KST 공식 출시 목표** (Google 심사/프로덕션 접근 권한에 좌우됨) |
| 지시서 | [RELEASE-001](tasks/RELEASE-001.md) |
| 기준 분석 | [RELEASE-001-BASELINE-20261103](reports/RELEASE-001-BASELINE-20261103.md) |
| 권장 모델·추론 | GPT-6 Astra / Ultra (선행 P0/릴리스 판단) |
| Alpha 현재 제공 버전 | **1.1.8(87)** / source **5a22872d21263f33bdcb90e1b5164101fa03e68b**, 2026-10-26 08:39 KST 테스터 제공(사용자 Play 화면) |
| 현행 앱 개발 source | **60fc2a2fa0d5f570786b7815a43f206efc9de69c** / 1.1.9(88) — UI/asset 코드 거의 그대로, 버전/안내/서버·개발 도구 변경 |
| 가장 중요한 계정 P0 | Play 11/29 앱·계정 삭제 경고. 10/31 Google 이메일 은행 인증 실패/11/28 기한, 11/02 은행 인증 완료 이메일. **Play Console issue 해결 확인 미완료** |
| 프로덕션 접근 | 미확인: Production 탭/조건 해당 여부/테스터12명·연속14일·승인 확인 필요 |
| Play 다른 경고 | DEX 난독화1% 기한2027-02, edge-to-edge/Android16 화면 지원권고: 실제 P0 error와 분리 |
| Render account | just-speak-account-verification LIVE 4e1b54c6ebf53bd7ef6f347be3e65441c829563e(10/27KST), autoDeploy OFF |
| Render gateway | just-speak-beta-gateway LIVE 2c7e5c970cdf95a587178ed988dee1d6b2ada609(10/12KST), autoDeploy OFF |
| 서비스 상태 근거 | 11/02~11/03 KST 메트릭 instance1/서버200 일부, **실제 API E2E 미검증**, 로그 API503 |
| 과거 Windows TASK-026 | **BLOCKED/HOLD**. 추가 native 시험 불허 |
| 과거 Linux CI TASK-028 | **BLOCKED/HOLD**. R1/R2 모두 소진, R3 발행/실행 불허 |
| 현재 승인 | 분석·읽기 전용 Play/Render 조사·안전한 정적/합성 테스트. **프로덕션 게시/Release 서명/운영 배포/실결제는 별도 명시 승인** |

## Codex 즉시 실행 — RELEASE-001

1. 최신 원격 coordination/CURRENT.md, tasks/RELEASE-001.md, reports/RELEASE-001-BASELINE-20261103.md 및 AGENTS/PROTOCOL을 읽고 git clean/fetch/ff-only로 동기화하라. **TASK-026/028은 어떤 이유로도 자동 재개하지 말 것.**
2. Alpha87 Play 상태·프로덕션 접근·11/29 계정 삭제 경고의 **현재 issue 상태**·상품/정책을 읽기 전용 확인하고 반드시 실제 화면/근거를 기록. 확인 불가면 UNKNOWN으로 보고. 결제 계좌/신원정보 읽거나 변경하지 말 것.
3. 87 signed AAB 기준 source와 최신 GitHub 앱을 Git SHA 기준으로 비교해 실제 차이만 파악. 출시 후보는 기본 87, 실제 결제 문구 mismatch면 **법률/버전만 반영한 최소88**를 추천. Android CI/신규 서버 기능 전체 병합 금지.
4. 87 핵심 시나리오 안정성 테스트(로그인·녹음·노트 저장·AI·잔액·구매/환불·탈퇴·연령)를 **합성·기존 안전한 테스트**에서 진행; 실서명 키·고객 자료·유료 AI/실결제/서버 배포·실기기 초기화 금지. 새로운 실행 권한을 추정하지 말 것.
5. Render 두 Live 서비스의 배포 SHA·readiness/메트릭·앱 API 호환·DB 백업 복원 가능성·구매/AI 멱등성·비밀정보 보존을 검증 근거와 UNKNOWN으로 분리해 표 작성. 기존 운영 DB·원본 로그/개인정보를 읽거나 변경하지 말 것.
6. RELEASE-001-PLAY-GATES/APP-DELTA/SERVER-GO/RESULT 문서와 CURRENT REVIEW를 분리 일반 커밋·푸시, 원격 SHA 대조 후 중단. **11월 6일 이내 출시 후보 제출 가능 여부를 명확히 GO/NO_GO로 판단**; 실제 Play 제출·게시·Release 서명·서버 배포는 사용자 별도 실행 승인까지 수행하지 말 것.

## 우선순위

**P0:** 계정 지급 인증 issue/Production 접근, 상품·정책 고지 일치, 사용자 데이터 영속성/계정·AI·결제·환불·RTDN·삭제, 실제 live 서버 안정성/백업복구, 서명/Play 심사 오류.
**P1:** Flip5 Android16 접기·큰 글자·portrait/edge-to-edge 화면 문제 중 실제 사용자 기능 파손.
**P2:** TASK-026/028 CI, DEX 난독화 경고 최적화(기한2027-02), 새로운 UI/기능, 대규모 서버 재작성.

**NO_PLAY_PUBLISH / NO_RELEASE_SIGNING / NO_LIVE_DEPLOY / NO_REAL_PURCHASE / TASK-026 HOLD / TASK-028 HOLD.**
