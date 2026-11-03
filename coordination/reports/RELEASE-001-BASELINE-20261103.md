# RELEASE-001 — 공식 출시 기준선 / 2026-11-03 읽기 전용 감사

**목표: 2026-11-10 KST 이내 가능한 한 공식 출시. 조건 미해결·Google 심사 지연 시 출시일을 보장하지 않으며, 심각한 P0 기능 문제를 무시하고 게시하지 않는다.**

## 1. 현재 Google Play 정보와 핵심 blocker

- 사용자 제공 2026-11-03 Play Console 캡처: 비공개 Alpha 1.1.8(87) / com.justspeak.app, 테스터 제공 완료 표시, 게시 2026-10-26 08:39 KST, 대상 국가/지역1개, 트랙 active.
- 첫 화면 상단 빨간 경고: 개발자 프로필 및 모든 앱이 2026-11-29에 Google Play에서 삭제 예정. 2026-10-31 공식 Google 알림 이메일은 구체 사유를 **판매자 지급용 은행 계좌 인증 실패**로 명시하고, 2026-11-28까지 해결하라고 통지.
- 2026-11-02 Google Payments에서 **은행 계좌 확인 완료** 이메일 확인. 이것은 은행 인증 완료 근거이지 Play Console의 policy issue 해결 상태를 실시간으로 증명하지 않는다. 캡처에 경고가 남아 있으므로 Console 계정 issue 상세의 현재 RESOLVED/UNRESOLVED를 **P0 최우선으로 재확인**하고 unresolved면 account/payment 프로필 일치와 Google 안내 후속 상태를 확인. 은행 번호/결제 프로필 ID/개인정보를 Git에 기록하지 않는다.
- 프로덕션 접근 권한/신규 개인 계정 12명×14일 테스트 이력·프로덕션 액세스 신청/승인 여부는 캡처에서 확인 불가. 공식 Play 지침: 해당 자격 대상 계정이면 12명 이상 14일 연속 opt-in 후 프로덕션 접근 신청 및 승인 필요. 이 앱의 해당 요건 충족은 UNKNOWN. Play 앱 대시보드/프로덕션 화면을 read-only 확인.
- 두 번째 캡처: DEX 난독화(1%) 경고, 해결 기한2027-02(화면 표시). Android15 edge-to-edge 기존 API / Android16 크기 및 방향 제한 권고도 있음. Play 심사 오류와 일반 경고는 구분; 현재 스크린샷만으로 이 세 가지를 출시 차단 확정이라고 주장하지 않음. Flip5/API36의 실제 화면 기능 테스트로 치명성 결정.
- Google Play는 기존 signed closed-testing AAB를 프로덕션 후보로 활용할 수 있지만 반드시 프로덕션 권한·정책·release error 확인이 필요하다. 첫 프로덕션 출시에는 일반적인 단계적 rollout 퍼센트 선택이 제공되지 않을 수 있으므로 국가/지역 범위를 신중히 확인.

## 2. 87 Alpha와 GitHub 제품 소스 독립 SHA 비교

- 검토 기준 Alpha 앱 코드 Git SHA: 5a22872d21263f33bdcb90e1b5164101fa03e68b. 근거 docs/releases/1.1.8-87.json. AAB 26,418,191bytes, SHA256 dc252905989b66a9786ed4562168fe8feda5c69b6549203d7e492d8903643a63, Play upload signer SHA256 E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0.
- 비교 대상 **실제 앱 개발 브랜치** codex/isolated-learning-transfer HEAD 60fc2a2fa0d5f570786b7815a43f206efc9de69c. GitHub 기본 브랜치 p1-ai-quality-spike는 TASK-028 CI workflow 등록용이며 제품 최신 소스와 혼동 금지.
- 두 HEAD의 recursive Git tree blob SHA로 1,447→1,702 tracked files, 변경304개 확인. 세부분류: coordination170, tests63, server src23, scripts24, docs7, deploy5, app config4, android Gradle2, dev preview3, 기타3. **주요 사용자 UI/기능 코드 App.tsx와 기존 앱 화면·asset blob 변경0**, 신규 기능을 통째로 가져올 이유 없음.
- 정확한 앱 변경: app.json, android/app/build.gradle, src/config/appVersion.ts의 버전 1.1.8(87)→1.1.9(88); android/app/local-fast-development.gradle의 Debug task graph safeguard/flag 개선; 앱 안내 src/config/accountDeletion.ts, src/config/aiDataDisclosure.ts, src/config/privacyPolicy.ts의 실제 결제·보관·연령 문구 개선.
- **기능보다 출시 고지 차이가 중요:** v87 앱 안내에는 구독/구독 취소 표현이 남음. 최신 Github 안내는 월 무료3회 + 일회성 AI 5/15/30회권, 자동 갱신 없음, 환불·기존 구독 상태/미성년 구매 조건을 구분. 현재 Play 활성 상품·실제 서버 판매 정책과 맞는지 검증 없이 v87의 그대로 출시를 P0 GO로 선언하지 말 것.
- 87 출시 기록은 focused tests97 PASS·TypeScript PASS·기존 signer/ABI 검증, full test suite 완료 아님, 실기기/실구매/실 AI 검증 미수행. 88 Debug AAB TASK-018은 이전 고정 소스에서 성공했지만 **실제 Play 서명 AAB/새 버전 배포 증명 아님**. TASK-028 Linux R1/R2 실패를 제품 기능 장애와 혼동하지 않는다.

## 3. 실제 Render 두 서비스 (2026-11-03 연결 읽기 기준)

- account-verification: Render service srv-db9j7ndg1s2s738ts8mg, live deploy dep-dbfu8uh42hec73d11e2g, commit 4e1b54c6ebf53bd7ef6f347be3e65441c829563e, 배포 2026-10-27 KST. 자동 배포 OFF, 싱가포르, 유료 starter, disk1GB, instance1.
- beta-gateway: srv-dapr62s9v7es739l8ejg, live deploy dep-db6bvdajnfac73d753o0, commit 2c7e5c970cdf95a587178ed988dee1d6b2ada609, 배포 2026-10-12 KST. 자동 배포 OFF, 싱가포르, 유료 starter, disk1GB, instance1.
- Render Metrics 2026-11-02 12:00Z~2026-11-03 12:00Z의 instance_count 두 서비스 각각1로 지속, 메모리 계정 약96MB/gateway 약67MB, HTTP200 요청 일부 존재. **이것만으로 /readiness 인증·실제 API 경로/결제/AI 품질이나 자동 복구 PASS 아님**. Render 로그 query는 503로 열람 불가, 외부 /readiness 직접 읽기는 네트워크 접근 실패. 라이브 E2E 및 백업/복구는 미검증.
- 최신 GitHub src/server/** 23 파일은 v87 Git source와 차이가 있으며 실제 live Render 배포의 커밋과도 다르다. 서버 최신 코드 전체 배포 금지; 실제 v87 API와 live 서버 간 계약, 계정·AI·잔여 횟수/구매·환불·RTDN, 데이터/키/백업/복구, 실패 알림을 먼저 확인하고 P0만 별도 위험 검증 후 배포 계획.

## 4. 실행 우선순위 및 범위

**P0 / 즉시:** (a) Play 개발자 계정 삭제 warning 문제 상세와 은행 인증 해소 반영, (b) 프로덕션 접근 여부 및 정책·스토어 등록 차단 항목, (c) 실제 Play 상품/무료 횟수와 v87 개인정보·구독/횟수권 안내 일치, (d) 기존 Alpha87의 로그인, 녹음 영구 저장·재시작, AI 응답·횟수 차감·중복방지, 구매/복원/환불, 계정 삭제 경로의 핵심 시나리오와 기존 사용자 자료 보존, (e) 두 Render 서비스 readiness/API 및 데이터 백업 복원 가능성, 비밀·AI 비용 상한·오류 로그 누출·운영 복구.
**P1 / 출시 전 가능할 때:** Galaxy Flip5 Android16 portrait/접기/대형 글씨와 앱 강제종료·오프라인/온라인 재연결, 제품 내 판매 문구 최신화(최소 v88), Android15 edge-to-edge·Android16 창 크기 리스크 심각성 확인, 부하 및 장애 알림 최소치.
**P2 / 출시 후:** 신규 CI TASK-028 및 Windows TASK-026 개발 재개, DEX 난독화1% 최적화(화면상2027-02 기한), 미관 개선·대형 UI 재설계·신기능·과도한 진단 인프라.

## 5. 출시 후보와 결정권

- 기본 GO 후보는 **v87 사용자 기능을 기준으로 한 최소 안정화 후보**. 실제 구매/삭제/AI 고지와 정책이 기존87과 일치하면 재빌드 없이 기존87 AAB 프로덕션 승격 가능. 만약 v87 안내가 실제 횟수권/결제 정책과 불일치하면 **최소 v88 서명 AAB**(버전 세 곳 + 검증된 안내 문구 + 꼭 필요한 Android guard)로 교체. 새로운 앱 UI/서버 23파일 전체 병합 금지.
- 새 Release 서명키/Firebase 설정 접근, 고객·실결제 테스트, Render 배포 및 실제 Play 프로덕션 제출·게시 등은 고위험 운영 변경이므로 위 단계의 안전성 결과·정확한 범위 확인 후 별도 명시적인 사용자 승인/GO로 진행. 사용자 본 요청은 일주일 내 출시를 목표로 준비 작업을 추진하는 지시이며 모든 비밀 접근·결제·운영 배포·Play 공개를 즉시 허용한 것으로 해석하지 않음.
- 2026-11-10 KST 출시 목표. Google 프로덕션 액세스/정책 심사 기간은 사용자나 Codex가 강제 단축할 수 없다. 최종 공개 성공을 날짜만으로 보장 금지.

**NO_PRODUCTION_POST_YET / NO_PLAY_RELEASE_SIGNING_YET / NO_LIVE_SERVER_DEPLOY_YET / TASK-026 HOLD / TASK-028 HOLD.**

