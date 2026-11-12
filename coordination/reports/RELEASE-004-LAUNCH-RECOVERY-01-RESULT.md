# RELEASE-004-LAUNCH-RECOVERY-01 — RESULT

**출시상태: NO-GO / 11월 11일 납기 초과**

`RELEASE_STATUS: PRODUCTION_NO_GO` · **REVIEW / 2026-11-12 KST**. L1~L5 BLOCKED, L6 UNKNOWN. 6개 상태 변경 0건. 최우선 P0는 **서명된 Internal Play 앱88 후보 부재(L1)**다. 이 산출물의 SHA를 고정해야 로그인·vault 녹음과 Play 구매·권리 시험이 같은 후보를 검증할 수 있다. 비용 통제와 계정 심사에는 별도 차단이 있다. [출시 현황표](../RELEASE-004-LAUNCH-GATES.md)

## 판정 근거

| 범위 | 확인 결과 |
| --- | --- |
| 원격 기본 브랜치 | `git ls-remote --symref`의 HEAD는 `p1-ai-quality-spike` / `5a714c4d089bb433fbe491de50556e6772c94c5c`. 협업은 `codex/isolated-learning-transfer` / `fc3effe2f44d6d5c6daa00e938f316ef90e176eb` |
| 앱 및 실행기 | 내부 테스트 기준 후보 `release/minimal-88-20261103` / `0e632c59d775e072936044d5dce247ae74fb8cc2`, `com.justspeak.app` 1.1.9(88). 서명 실행기 `release/isolated-play-signing-20261104` / `b48b187cc959e177dea71d8363c3daacdee7bfad`. Production에 실제 제출할 바이너리·승격 승인 미확정 |
| 서버 후보 | `release/account-p0-completion-20261104` / `8d31ca303c7ab3cc40b910c667c013d537d5f9bf`, `codex/public-cost-closure-08` / `4bd798f48c12eb11618cd30eef4a89793f208796`, `codex/public-cost-minimal-08` / `e040fe2240a8167e478e4b2b7ac23bcada154d6b`. 서로 다른 보호 계약과 이력 보존 |

**L1.** QA06은 `com.justspeak.app.qa` code88 Debug, QA v2 서명과 ARM64/Hermes를 증명했다. 앱88의 Play 배포물은 아직 없다. 11/06 Play 화면에서 업로드 인증서 E7E31A…가 P12와 일치하고 Play 앱 서명 인증서 CF3129…가 Flip5 설치본과 일치했다. 이전 RSA challenge와 변조 거부도 성공했다. 11/07 SELECTION-04는 일회용 guest·파일 격리·egress·hard quota를 증명하지 못해 Gradle 0회였다. HG02/HG04의 과거 각 1회는 유효한 그래프를 남기지 못했다. 공개 입력 UNBLOCK-03의 일부 검증으로는 Node·Maven·Android 도구 전체를 결속할 수 없다. **현재 graph0/1 및 signed AAB0/1 미소진**이다. [QA06](RELEASE-004-QA-AUTONOMOUS-06-REWORK-RESULT.md) · [서명](RELEASE-004-PLAY-SIGNING-ROUTE-PREFLIGHT-RESULT.md) · [SELECTION-04](RELEASE-004-LOCAL-AAB88-SELECTION-04-RESULT.md) · [공개 입력](RELEASE-004-LOCAL-AAB88-UNBLOCK-03-RESULT.md)

**L2.** 검증할 단일 후보는 L1에서 생성할 **Play 서명으로 배포된 `internalPlayRelease` 앱88의 Internal 설치본**이다. 앱88 소스에서 internal canary와 transfer가 켜지면 `App.tsx → ProfileApp → AccountAppBoundary`로 진입한다. 로그인된 vault session이 `AppContent`에 전달돼 `useRecordingDraft → createScopedRecordingPort → AccountVaultModule`로 이어진다. 검증·AI·billing 기능은 명시 opt-in이 필요하고 기본값은 false다. 동결 실행기의 격리 모드는 canary/transfer/verification/AI/billing 모두 true와 ARM64/code88을 요구한다. 이 구성의 최초 설치·접속은 시험 계정과 서버의 기본 차단을 입증한 이후에만 승인할 수 있다. 분석 `practice_analysis`는 계정 조합에서 거부되므로 로그인·저장이나 ASR·생성 성공 후에도 별도 확인이 남는다. QA06 APK는 CAP20의 바이너리 리소스와 소스에서 vault=false 및 expo-audio로 확인됐고 기기 설치·녹음은 0회다. [variant 가드](../../android/app/internal-play-canary.gradle) · [ProfileApp](../../src/features/profile/ProfileApp.tsx) · [녹음 분기](../../src/ui/useRecordingDraft.ts) · [계정 조합](../../src/server/accounts/accountGatewayComposition.ts) · [CAP20](RELEASE-004-PUBLIC-CAPACITY-20-RESULT.md)

**L3.** 소스 계약은 `verory_monthly_33/monthly-33`, KRW 12,900/P1M, 무료 월3·유료 월 총33이다. 기존 조회는 상품 미활성 및 현재 운영의 횟수권/테스트 경로와의 전환 위험을 남겼다. 후보의 entitlement, 고객 권리 예약·차감 및 중복 보호, RTDN 구매 복구·취소/환불·보존 검사는 정적·합성 근거다. 해당 트랙의 checkout→검증/ACK→33회 지급→차감·실패 복구→갱신/취소·환불→RTDN·재설치 복원과 기존 구매 보호를 승인된 테스터로 검증해야 한다. 실제 판매·RTDN 상태는 UNKNOWN이다. [상품 계약](../../src/commerce/billing/INTEGRATION.md) · [운영 확인](RELEASE-004-PUBLIC-OPS-VERIFY-09-RESULT.md) · [서버 P0](RELEASE-003-RESULT.md)

**L4.** CAP12 REWORK의 입장·권리 후보, CAP13 일/월·동시성 선예약과 HOLD, CAP14 실제 생성 본문 결속 mock 계수, CAP15~17 원본 바이트·180초 비용 선예약·AAC 구조와 UI timer 분리는 test-only다. CAP17 508건은 과거 테스트다. CAP16의 합성 파일 디코딩과 CAP20 기기 신원 확인으로 실제 Android 파일의 provider usage를 알 수 없다. 11/08 OPS09의 **공유 조직 강제 $15·80/100% 경고**와 **just-speak 프로젝트 한도 없음**은 날짜가 있는 과거 관측이다. 경고 수신·실사용 키 귀속·현재 한도는 UNKNOWN이다. 별도 전용 프로젝트의 cap·키 권한과 영속 최대2회 제어, 첫 오류/usage 누락 시 HOLD, 재시도0을 확보한 뒤 비개인 원본 두 파일의 gpt-transcribe 최대2회와 청구 대조만 별도 승인 대상으로 제안한다. CAP18 추정 최대 예약 $0.027 및 제안 승인 범위 $0.05는 당시 요율 기반이며 실제 상한을 보장하지 않는다. Terra 계수·생성은 모델·payload·토큰과 요청·비용 한도, 승인 범위 확정 이후 별도 검증한다. legacy 진입점도 공통 비용 통제 아래에서 긴급 OFF·기동 HOLD·재개·알림 수신을 검증해야 한다. [CAP12 REWORK](RELEASE-004-PUBLIC-CAPACITY-12-REWORK-CHATGPT-REVIEW.md) · [CAP13](RELEASE-004-PUBLIC-CAPACITY-13-CHATGPT-REVIEW.md) · [CAP14](RELEASE-004-PUBLIC-CAPACITY-14-CHATGPT-REVIEW.md) · [CAP15](RELEASE-004-PUBLIC-CAPACITY-15-CHATGPT-REVIEW.md) · [CAP16](RELEASE-004-PUBLIC-CAPACITY-16-CHATGPT-REVIEW.md) · [CAP17](RELEASE-004-PUBLIC-CAPACITY-17-CHATGPT-REVIEW.md) · [CAP18](RELEASE-004-PUBLIC-CAPACITY-18-RESULT.md)

**L5.** 11/08 저장된 실제 Render 관측은 Account `4e1b54c6ebf53bd7ef6f347be3e65441c829563e`, Gateway `2c7e5c970cdf95a587178ed988dee1d6b2ada609`, 각각 영속 디스크와 autoDeploy off였다. 당시 08 미배포였고 Gateway에 별도 live 코드 경로가 있었다. 현재 배포 SHA·그 경로의 실제 사용·Firebase 앱/cert 연결·DB와 flag는 UNKNOWN이다. 운영 책임/수신자·독립 저장과 키 보호·writer 정지·복원·롤백은 미증명이다. 8개월 약 600만 원은 OPS09 스트레스 계획치이며 실제 적립은 UNKNOWN. **비용 통제 후보의 배포와 Track B 복원은 서로 다른 승인**으로 다루고, 구 LIVE 바이너리 단독 롤백으로 원장 호환을 가정하지 않는다. [OPS09](RELEASE-004-PUBLIC-OPS-VERIFY-09-RESULT.md) · [Track B](RELEASE-004-RESULT.md)

**L6.** 11/03의 Production 화면·버튼, 앱 정책 및 listing 관측과 11/04의 개발자 계정 삭제 경고·이의 제출 이력을 보존한다. 이후 메뉴 재확인 실패와 11/06 서명 페이지 확인으로 경고 해결이나 현재 트랙 자격은 입증되지 않았다. `OWNER_VERIFICATION_REQUIRED`는 현재 계정·이의 결과, Internal/Production 자격·code88, 스토어/개인정보/Data safety·삭제 처리와 심사다. 일반 정책상 해당 신규 개인 계정의 Production 신청에는 연속14일 동안 최소12명 참여한 폐쇄 테스트가 필요하다. 앱 내 계정 생성 시 앱 내·웹 삭제 요청 경로가 필요하며, Data safety는 실제 앱·SDK 수집/처리와 대조해야 한다. 정책 적용 여부와 현재 심사 상태는 소유자가 확인한다. [Play 관측](RELEASE-001-PLAY-GATES.md) · [Play 후속](RELEASE-004-PLAY-FOLLOWUP-R2.md) · [테스트 요건](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en) · [계정 삭제](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en) · [Data safety](https://support.google.com/googleplay/android-developer/answer/10787469)

## 필수 P0와 의존관계

아래 시간은 **입력과 승인이 갖춰진 뒤의 작업 추정**이다. QA06의 Gradle 성공 8분50초는 Debug 선례로만 사용했다. AAB native 빌드, 실제 Play 심사, 데이터 복구 및 승인 대기에는 재현된 소요 근거가 없다.

| 순서·의존 | P0와 해결 관문 | 작업 추정·전제 | 필요한 승인·실패 시 HOLD | 완료 조건 |
| --- | --- | --- | --- | --- |
| 1 | **앱88 서명 AAB 확보 (L1)** | 4–12시간 추정, code88 및 의존성·도구 확보 후. 미확보 입력에 따라 초과 | 사용자 로컬 실행 경계, graph와 서명 각각 명시 승인. 불일치 시 비밀 접근 전 STOP, 실패본 보존 | 고정 그래프·도구/의존성 manifest, AAB SHA·버전/플래그·서명 검증 |
| 2 · 1과 병행 가능 | Play 계정·트랙·정책 적격성 (L6) | 소유자 조회·대조 1–3시간 추정. 이의·필수 폐쇄 테스트·심사는 외부 대기 | 소유자 상태 확인, 사용자 테스트 제출·공개 승인. 미해결 시 해당 트랙 HOLD | 현재 계정 경고/트랙/code88 및 스토어·삭제·데이터 선언 근거, 공개 전 Google 심사 승인 |
| 3 · 제한 운영 연결 전 | 운영 복구와 안전 배포 기반 (L5) | 설정·복구 연습 6–16시간 추정, 책임자·독립 보관 및 복원 환경 확보 후 | 저장소·키 보관·writer 중단·복원 승인, 이후 별도 배포 승인. 원장 불일치 시 기능 OFF·호환 HOLD | 두 서비스 SHA/설정 증거, 복원·롤백에서 권리/비용/삭제 watermark 일치, 운영 알림 수신 |
| 4 · 3의 시험 경계 필요 | 모든 live AI 비용 통제 (L4) | 통합 및 검증 8–24시간 이상 추정, 실제 비용 집계는 지연 가능 | 전용 프로젝트/키/한도, 제한 실호출 및 운영 반영 별도 승인. usage 불명·우회 시 HOLD | 공통 비용 예약과 legacy 차단, ASR/Terra 사용량·청구 대조, 긴급 OFF·재시작·복원·알림 실증 |
| 5 · 1/2 후, 실 AI는 3/4 후 | 같은 Internal 설치본에서 핵심 E2E (L2) | 최초 연결/로컬 2–4시간, AI/분석·복구 추가 3–8시간 추정. 분석 코드 보완 시 별도 산정 | Internal 배포·테스터/기기·비개인 음성·제한 AI 승인. 실패 시 후보 배포 중단, 운영 OFF | 로그인→질문→vault M4A 저장/재실행→ASR→생성/분석·오류 복구의 SHA 결속 증거 |
| 6 · 1/2/3 및 비용·권리 안전 경계 후 | Play 무료·구독 권리와 기존 거래 보존 (L3) | 테스트 4–12시간 추정, 상품/RTDN 준비·이벤트 도착 시간 별도 | 상품·라이선스 테스터·테스트 거래/환불 별도 승인. 대사 불일치 시 판매 HOLD | 무료3·월총33, 검증/ACK, 중복 차감 방지, 구매 복구·갱신/취소/환불·RTDN과 과거 권리 보존 |

- **내부 테스트 배포 가능일 — 미산정.** L1 서명 AAB와 L6 Internal 계정·버전 수용 확인, 전용 시험 환경의 AI/checkout 기본 차단과 승인된 테스터 범위가 먼저다. 기능 연결 시험은 L3~L5의 해당 안전 경계가 확인된 순서로 연다.
- **일반 사용자 공개 출시 가능일 — 미산정.** L1~L6 실증, 확정 Production 후보와 최종 사용자 승인·Google 심사가 필요하다. 24~72시간은 준비 작업의 계획 범위다. 적용되는 폐쇄 테스트·이의·심사, 아직 입증되지 않은 분석·비용·복구 작업 때문에 그 안에 공개를 약속할 수 없다.

## NEXT_TASK_PROPOSAL

**앱88 Internal Play 서명 후보 확보** · 권장 GPT-6.1 Sol / High. 실행 경로 후보는 **Alpha87 성공 이력이 있는 로컬 internalPlayRelease 계열의 새 짧은 물리 사본과 동결 runner** 하나로 좁힌다. 앱88·runner SHA 고정, variant·manifest·도구/의존성 결속과 로컬 실행 경계만 다룬다. 표준 로컬 호스트에서 공개 의존성을 취득·실행할 때의 잔여 위험을 명시해 사용자 승인을 받는다. SELECTION-04의 미입증 guest를 다시 요청하거나 기존 승인을 이 경로에 전용하지 않는다.

1. 실행 전 소유자가 정확한 Play 앱의 code88 사용 가능 여부, 승인된 Firebase 앱/패키지·공개 인증서 결속을 확인한다. 공개 단계는 승인된 신규 경로에 고정 소스와 신뢰 검증한 공개 도구만 사용한다. 공식 저장소·다운로드와 시간/디스크 상한을 승인서에 수치로 정하고, 비밀이 없는 실행 환경에서 실제 release graph 최대1회와 전체 dependency closure를 확인한다.
2. 그래프·입력 결속, runner schema 및 오프라인 실행 경계가 검토되면 **별도 사용자 승인 후** 기존 upload 서명 경로로 AAB 빌드·서명 최대1회를 실행한다. 서명 단계는 검증된 오프라인 입력만 사용하고 공개 의존성 취득과 P12/DPAPI/Firebase 입력을 시간과 작업 영역으로 분리한다. 검증 대상은 SHA·패키지/버전/플래그·ARM64/Hermes와 upload cert다. 경계 불일치 시 실행 전 중단하고 증거를 보존한다.
3. 산출물 확보를 종료 조건으로 삼는다. Internal 업로드·테스터 설치, 실제 AI·결제, 운영 배포와 Production 승격은 각각 별도 단계다. 이 제안은 새 READY 지시서가 아니다.

## 정적 소스 해시

| 기준 SHA 접두부 | Git blob 경로 | SHA-256 |
| --- | --- | --- |
| 0e632c59 | android/app/internal-play-canary.gradle | 48d598b2fd2ff5489a56694c4b560d7691552022095e993bcfb46013696f3ac2 |
| 0e632c59 | android/app/transfer-workspace.gradle | 8197a934ea0dd781367801873495def9227e8a105a265a31b3d6a8dafd2a0016 |
| 0e632c59 | src/ui/useRecordingDraft.ts | f82ffaa67564343c7641cce4bcab1a6130e0f9bfe73c338d2a03d957866d23f8 |
| 0e632c59 | src/features/profile/ProfileApp.tsx | fc5324264a89a21a0039393965b0e0d9781a9649fbd49929408374fd7ff693b4 |
| 0e632c59 | src/commerce/billing/approvedProduct.ts | 5f75090881094fcc6f54bb00a3724102c385bc7f200135511046cfd64fd2b310 |
| b48b187c | scripts/buildAndroidPlayBundle.ps1 | b927fd6c73dc8b0d7c72078f180ae73e9f86c3ff834ef6f00f0f19a162324b31 |
| fc3effe2 | src/server/accounts/accountCostAuthority.ts | 6148d275ebaf8af51e09ff91cfaf36e070917d122c967f9e64d152a5fa4959a1 |
| fc3effe2 | src/server/accounts/accountGatewayComposition.ts | 3ca8bf35cb6ec81c92a97a97c58a2509f882584633a3878575f8ed8494e5f52a |

## 검증·보존

시작 `7db57e17317f0076b4de8ee8c60cfddd0294d9cb`에서 clean, ahead0/behind4, ff-only로 `fc3effe2f44d6d5c6daa00e938f316ef90e176eb`를 반영했다. `npm run workspace:check` exit0, 1.1.9/code88·release82Ancestor 확인. 원격 기본/협업/동결 ref, 대상 소스 blob과 기존 해시 기록, 상대 링크·문서 민감정보 패턴·staged diff 검사 수행. 실제 모델 GPT-6.1 Sol, High 적용 여부 독립 확인 불가.

소스·새 테스트/스크립트 변경 0. 실행하지 않은 검사에는 Android/Gradle/CI/빌드/서명/AAB·기기/ADB·provider·구매·Play Console/Render/Firebase/DB/운영 변경이 포함된다. 공개 Play 도움말만 정책 확인에 사용했다. signed AAB 0/1·release graph 0/1, TASK-026/028·Track B HOLD. 앱88/runner/server/08 및 사용자 자료 보존. 신규 실행 데이터·캐시·삭제 0, 문서만 보존. 산출물은 이 보고서, 출시 관문표 및 CURRENT의 REVIEW 갱신이며 다음 작업은 ChatGPT 검토 대기다.
