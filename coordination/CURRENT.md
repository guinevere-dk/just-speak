# 매일 오픽 — 현재 작업 (2026-11-17 KST)

## RELEASE-004 — AI 재개 결과 안내 수정 / REVIEW

**UI_FIX_VERIFIED / LIVE_RESUME_UNCONFIRMED.** 재개 버튼 하단에서 발생한 결과가 화면 맨 위에만 표시되는 문제를 재현·수정했다. 설치된 v89는 변경하지 않았고 실제 Account는 13:05:38 UTC에도 HOLD, revision2, 공급자 적용 영수증 없음이다.

- [결과보고서](reports/RELEASE-004-ADMIN-RESUME-FEEDBACK-20261117-RESULT.md).
- 후보 구현 `e621bdbde81a8cfa5d8748e4622a81cb3ee5d369`, 브랜치 `codex/managed-budget-live-20261117`. UI41·client11 합계52 PASS, TypeScript·정본 workspace 통과.
- 재개 결과가 성공/실패하면 안내로 이동한다. 폴링·취소·계정 변경·늦은 응답의 보호 경계는 유지한다. 새 빌드·설치·배포 없음.
- 실제 최우선 P0: 앱 요청의 정확한 결과와 최초 자동 한도 적용 확인. 사용자에게 현재 앱 화면 맨 위 오류 문구를 요청했다. 인증 우회·DB 강제 재개 없음.
- OpenAI 읽기 관측은 프로젝트20·조직15 USD, 자동 한도 영수증과 구분한다. 기존 비용 대사·복원 증거 보존, 공개 GO 아님. TASK026/028·Track B HOLD. 다음 TASK 자동 시작0.

## 직전 작업 기록 — 아래는 당시 상태로 보존
# 매일 오픽 — 현재 작업 (2026-11-17 KST)

## RELEASE-004 — 자동 예산 서버 배포·비용 대사 완료 / REVIEW

**DEPLOYED_HOLD / OWNER_RESUME_PENDING.** 승인된 Account 서버 후보 `e070fde59ba363937a70cf569260d6bdb8c0f016`가 실제 Live이며 `/readiness` HTTP200이다. 같은 runtime에서 기존 월 비용 **USD 0.015154**를 대사했고 결과는 **HOLD**다. 자동 증감 활성화 완료 또는 공개 GO로 표시하지 않는다.

- [결과보고서](reports/RELEASE-004-MANAGED-BUDGET-STAGING-20261117-RESULT.md) · [구조화 증거](reports/RELEASE-004-MANAGED-BUDGET-STAGING-20261117-EVIDENCE.json) · [실제 배포](https://dashboard.render.com/web/srv-db9j7ndg1s2s738ts8mg/deploys/dep-dbtukvpsrm7s73e3frrg).
- 배포 소스 `6c3a100f5460327df8eea21f5003dc516e63fe90`, 복구 도구 구현 `4899be0a6b94f9d24372d218bd8382228c1ea9fc`; 작업 브랜치 `codex/managed-budget-live-20261117`. Gateway·v89 불변.
- 사용자 승인 초기값: 월 AI 최대 USD14.99, 그 안 무료 약10·신규 시험 약0.50, 일3, 여유25%, 동시1. 조직 USD15를 증액하지 않았다. 공급자 한도 쓰기는 아직0.
- 실제 Gmail 갱신·send-only scope·OAuth client 결속 및 Render 두 서비스·디스크 읽기 검증 완료. 메일 도달·OAuth 게시 상태·최초 자동 한도 영수증은 미확인.
- 최신 Account DB11·키3의 암호화 백업, PC 복원, 별도 사본의 4개 스키마 이행·기존 권리 보존·재시작 검증 완료. 운영 DB를 과거 백업으로 덮어쓰지 않았다.
- 다음은 기존 v89 앱 완전 종료/재실행 → 지원 계정의 설정·운영 현황 → **AI 재개**, 필요 시 정상 재인증이다. 배포용 Shell은 소유자 재개를 대행하지 않는다. 사용자 응답 대기.
- 예상 밖 기존 source4e 재배포1회도 보고서에 별도 기록했다. 후보 배포1회, AI·결제·Play·기기 조작·기존 자료 삭제0. TASK026/028·Track B HOLD, 다음 TASK 자동 시작0. ChatGPT 최종 검토 대기.

## 직전 작업 기록 — 아래는 당시 상태로 보존

# 매일 오픽 — 현재 작업 (2026-11-17 KST)

## RELEASE-004 — 자동 예산 운영 연결 후속 / REVIEW

**PREFLIGHT_PROGRESS / 인증·정책 연결 대기.** 운영 배포 승인은 유지한다. 실제 Linux 제어 28개 확인, 후보 FFmpeg 공개 M4A 디코딩 1회, 기존 Account 복원본의 별도 사본 이행 1회가 통과했다. 원본 11개 파일은 불변이며 운영 DB 이행·배포·자동 한도 활성화는 아직 하지 않았다.

- [후속 결과](reports/RELEASE-004-MANAGED-BUDGET-PREFLIGHT-20261117-RESULT.md) · [구조화 증거](reports/RELEASE-004-MANAGED-BUDGET-PREFLIGHT-20261117-EVIDENCE.json).
- 새 이행 도구·합성 시험·인증 안내 구현: `cd51072a02158bf8e1662451e99a56ce5daeb155`, 후보 브랜치 `codex/managed-budget-live-20261117`. 이행 시험 28개 통과, 이전 관련 415개 결과 보존. 기존 서버 artifact `e070fde59ba363937a70cf569260d6bdb8c0f016` 불변.
- Render 읽기 전용 권한 선택은 사용자 화면에서 확인했고 Save only 저장은 사용자 완료 응답으로 기록했다. Gmail API는 사용 설정됨. OAuth client/token과 실제 runtime 연결·메일 수신은 아직 미확인이다.
- 다음은 send-only 인증과 owner·예산·인프라 설정, HOLD 배포, 공식 비용 기준선 대사, 소유자 재개 및 자동 한도 영수증 확인이다. 조직 USD15 한도를 임의 증액하지 않는다.
- Account `4e1b54c` / Gateway `2c7e5c9`, v89 내부 후보 및 기존 자료 유지. 실제 AI·결제·Play·기기·기존 자료 삭제 0. TASK026/028·Track B HOLD. 최종 PASS·공개 GO 선언 없음.

## 직전 작업 기록 — 아래는 당시 상태로 보존

# 매일 오픽 — 현재 작업 (2026-11-17 KST)

## RELEASE-004 — 가입·구매 자동 예산 운영 연결 / REVIEW

**DEPLOYMENT_BLOCKED_BY_CONFIGURATION / 자동 증감 운영 적용 미완료.** 사용자는 운영 서버 배포를 승인했다. 실제 Account 환경에서 필요한 owner·예산·인프라 설정과 Render 조회 토큰·Gmail 발신 인증이 없음을 확인했다. 필수 검사를 우회하지 않았으며 이번 운영 deploy/설정 쓰기/한도 변경/AI·결제 호출/DB 접근은 0이다.

- [결과보고서](reports/RELEASE-004-MANAGED-BUDGET-LIVE-20261117-RESULT.md) · [구조화 증거](reports/RELEASE-004-MANAGED-BUDGET-LIVE-20261117-EVIDENCE.json) · [배포 절차](../docs/AI_BUDGET_DEPLOYMENT_CONTROL.md).
- 소스 `codex/managed-budget-live-20261117`, 구현 `6c3a100f5460327df8eea21f5003dc516e63fe90`. 관련 시험415 PASS, TypeScript/workspace PASS.
- 서버 전용 `release/account-managed-budget-20261117`: `e070fde59ba363937a70cf569260d6bdb8c0f016`, 일반 push/원격 SHA 일치. 182파일, 기존 운영 대비24추가/36수정/0삭제. Render에 연결/배포한 것은 아니다.
- 현재 운영 Account `4e1b54c`, Gateway `2c7e5c9` 유지. 기존 사용자 데이터·키·복구 증거·v89 내부 테스트 버전 보존.
- 다음 필요한 연결은 Render 비용 조회와 Gmail send-only 인증이다. 정책/owner 결속, Linux FFmpeg·socket 실제 검증, 최신 백업 복원본 이행 확인을 거쳐 HOLD 배포·비용 대사·소유자 재개·자동 한도 영수증을 확인해야 한다.
- Codex PASS/공개 GO 선언 없음. TASK026/028·Track B HOLD, 다음 TASK 자동 시작0.

## 직전 작업 기록 — 아래는 당시 상태로 보존

# 매일 오픽 — 현재 작업 (2026-11-16 KST)

## RELEASE-004 — 최소 비용·복구 확인 마감 / REVIEW

**MINIMUM_PRELAUNCH_CHECKS_COMPLETE / PHONE_CUSTODY_DEFERRED / PRODUCTION_REVIEW_PENDING.** 먼저 확인하기로 한 고정 AI 한도 적용 범위와 두 서버의 실제 암호화 백업·PC 별도 SQLite 복원은 완료됐다. [마감 보고서](reports/RELEASE-004-MINIMUM-RECOVERY-CLOSURE-RESULT.md) · [최신 L1–L6](RELEASE-004-LAUNCH-GATES.md).

- 고정 한도: Account/Gateway 운영 키의 같은 프로젝트 귀속, 프로젝트 USD20·조직 USD15 관측, 기존 실제 공급자 차단·복원 증거. 자동 증감 실배포 완료를 뜻하지 않는다.
- 복구: Account DB11·키3 및 Gateway DB1·보존4파일의 백업·PC 복원/인증 완료. 실제 운영 원본에 복원하지 않았다.
- 소유자가 Flip5 잠금 없음을 확인했다. 휴대폰 키 보관은 후속으로 분리하며 **잠금 답변 대기 아님**. 실제 키 복사0, `PHONE_COPY_VERIFIED=false`, 독립 장치 보관 미완료. 기존 guard 유지.
- 이 두 최소 확인 안의 추가 기술 P0는 없다. 예정된 내부 실사용·결제 확인과 최종 공개 검토는 남는다. 공개 GO/PASS·게시 완료로 처리하지 않는다.
- 문서만 정리, 이번 운영 요청/키 접근/기기 작업/백업·복원 재실행/배포/삭제0. TASK026/028·Track B HOLD, 다음 TASK 자동 시작0. ChatGPT 검토 대기.

## 직전 작업 기록 — 아래 판정은 당시 상태로 보존

## RELEASE-004 — Gateway 실제 백업·복원 완료 / 휴대폰 키 확인 대기

| 항목 | 현재 |
|---|---|
| 지시/상태 | 남은 복구 작업 진행. **REVIEW / GATEWAY_BACKUP_AND_RESTORE_VERIFIED / PHONE_PENDING**. 최종 PASS·공개 GO 아님 |
| 구현 | 후보 `codex/account-recovery-01`: 최초 `9b7b2ad747461afb74c10d83cf7e42c102d54a8e`, Linux 링크 수 수정 `aa32927f765d3cdb23b7a9f796e2e23a67b67916`, 인증 도구 `43935d2d72337fc9a673023dd671b500c6e9faaa` |
| 결과 | [실제 Gateway 결과](reports/RELEASE-004-GATEWAY-BACKUP-AND-PHONE-RESULT.md) · [구조화 증거](reports/RELEASE-004-GATEWAY-BACKUP-AND-PHONE-EVIDENCE.json) |
| 실제 백업 | 고정 Gateway SHA `2c7e5c970cdf95a587178ed988dee1d6b2ada609`, DB1·97행·372,736bytes. 추가 보존4파일·65,880bytes. ZIP446,034bytes 양쪽 SHA·exit0 |
| 실제 복원 | 19.587초·exit0, SQLite/기준선/완료 영수증 검증. 영수증 `9178013505df306531e3bd34e7275d0ede2ffb6775c0fc2c1cf5381a1586a0aa` |
| 보존물 인증 | 22.665초·exit0, 4파일 암호문 복호화·해시 대조 후 메모리 폐기. `owner09a.enc` 의미 UNKNOWN 유지, 보존 완료 |
| 기존 Account | 실제 DB11/키3 백업·복원 및 영수증 유지. 재캡처·재복원0 |
| PC 보관 | `C:\MyOPIcBackups\server\pc-20261116t020530-451a828b\gateway`; 별도 복원 `C:\MyOPIcRestoreChecks\pc-20261116t020530-451a828b\gateway\data` |
| 원인 수정 | Linux 하위 디렉터리 생성 시 nlink 증가를 새 출력 폴더 검사에서만 처리. 수정 전 재현2개·수정 후 회귀 통과, 원본 검사 유지 |
| 남은 하나 | Flip5 PIN·패턴·비밀번호 잠금 여부 소유자 확인 후 실제 키 복사·회수 인증. 도구 합성15 PASS, 실제폰 키 읽기/쓰기0. 키 원문 응답 불필요 |
| 한정 판정 | Account/Gateway 백업·SQLite 복원 VERIFIED, Gateway 보존 암호문 인증 VERIFIED. **PHONE_COPY_VERIFIED=false / 통합 BACKUP_READY=false / RESTORE_READY=false / PRODUCTION_NO_GO** |
| 횟수/보존 | Gateway 캡처2회(실패1·성공1), PC수신/intake/복원/보존물인증 각1회. 성공 후 캡처 재실행0, 기존 자료 삭제0 |
| 검증/종료 | TypeScript·정본 workspace·회귀·민감정보 검사 통과. 운영 배포/복원·유료AI·실결제·Play0. 고정 비용 범위·v89 내부 후보 유지, TASK026/028·Track B HOLD, 다음 TASK 자동 시작0. ChatGPT 검토 대기 |

## 직전 작업 기록 — 원문 보존

# 매일 오픽 — 현재 작업 (2026-11-15 KST)

## RELEASE-004-AI-BUDGET-AUTO-01 — REVIEW

| 항목 | 현재 |
|---|---|
| 지시/승인 | 사용자 직접 승인한 AI 예산·관리자 공간 계획 및 “Implement the proposed plan.”. [범위 기록](reports/RELEASE-004-AI-BUDGET-AUTO-01-RESULT.md). 신규 다음 TASK 발행 아님 |
| 모델 | 현재 세션 모델 사용, 작업 중 모델 전환 주장 없음 |
| 상태 | **REVIEW / 관리자 화면 및 로컬 한도 상향·하향 검증 / 실제 OpenAI 한도 검증 대기**. Codex PASS 처리 없음 |
| 후보 브랜치 | `codex/ai-budget-auto-01` |
| 구현 커밋 | `39c197abc9b399f69cb9fe96c0010791b2a33437` |
| 후속 구현 | 관리자 화면 `1ecff187af7125eb16835402a4e6ad4386d3962e` · 한도 감액 `6073d22b7fe8a4d2f4e3eb2c27f08df8ca148e27` |
| 후속 보고 | [관리자 화면·비용 통제 검증](reports/RELEASE-004-AI-BUDGET-AUTO-01-ADMIN-TEST-RESULT.md). 10파일 162 PASS. 실제 한도 변경 0회. 관리자 키 비밀 연결과 시험 프로젝트 지정 대기 |
| 결과보고서 | [RELEASE-004-AI-BUDGET-AUTO-01-RESULT.md](reports/RELEASE-004-AI-BUDGET-AUTO-01-RESULT.md) · [검증 집계](reports/RELEASE-004-AI-BUDGET-AUTO-01-EVIDENCE.json) |
| 구현 | KST 월초 무료3회·기존 잔여 bridge, 영구 이용권·출처별 비용 부채, 공통 AI 지출 제한, 전용 UID 관리자, 공급자 한도/알림/Render 읽기 연결, UI180초·실제185초 원본 허용 |
| 검증 | 변경 관련 파일별 최종23파일546 PASS. TypeScript/workspace/서버2패키지 PASS. 확장 회귀의 기존 백업7개는 사라진 공개 캐시 JAR로 실행 불가, 전체 PASS 아님 |
| 기존 v88 | 서명 AAB 크기/해시 불변, 재빌드0. 새 관리자 UI는 후속 앱 후보. 동결 원본3개 보존 |
| 출시 관문 | Play 자격은 사용자 해결 확인. v88 실사용·결제 E2E는 사용자 예정 내부 테스트로 이관. 비용·운영 연결은 미검증이며 PUBLIC_COST_CLOSURE=false / PRODUCTION_NO_GO 유지 |
| 최우선 P0 | 실제 전용 프로젝트·관리자 UID·구매 출처·영속 DB를 연결하고 중단/복구를 검증할 운영 증거 부재 |
| 실행 제한 | 유료AI·메일발송·실결제·Play/Render/Firebase 변경·Android 빌드/서명·기기 작업0. TASK026/028·Track B HOLD |
| ChatGPT 검토 | **검토 대기**. 다음 TASK 자동 시작하지 않음 |

---

## 2026-11-14 이전 기록 — 원문 보존

**출시상태: NO-GO / 2026-11-11 납기 초과**

# 매일 오픽 — 협업 현재 상태 (2026-11-14 KST)

- `PRODUCTION_NO_GO / PUBLIC_COST_CLOSURE=false`, AI 공개 기능 OFF 방침 유지. 현재 운영 flag 실측과 혼동하지 않는다.
- **v88 서명 AAB 생성·독립 검증 완료. L1 REVIEW**, L2~L5 BLOCKED, L6 UNKNOWN. 최종 PASS는 ChatGPT 검토 대기이며 운영/Play E2E는 미실행이다. 기존 영수증의 `AAB_READY=false`는 별도 출시 관문 미해제를 뜻하며 파일 미생성을 뜻하지 않는다.
- [출시 현황표](RELEASE-004-LAUNCH-GATES.md) · [RECOVERY-03 새 목표](tasks/RELEASE-004-LAUNCH-RECOVERY-03.md) · [02 검토/전환](reports/RELEASE-004-LAUNCH-RECOVERY-02-A3-CHATGPT-REVIEW.md).

## 보존 이력 — RELEASE-004-LAUNCH-RECOVERY-03 / REVIEW — v88 서명 AAB 확보

| 항목 | 현재 |
|---|---|
| 상태/지시 | **REVIEW / SIGNED_AAB_ARTIFACT_VERIFIED**. [RECOVERY-03](tasks/RELEASE-004-LAUNCH-RECOVERY-03.md) · [최종 결과](reports/RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-CONTINUATION-RESULT.md). ChatGPT 검토 대기, Codex PASS 처리 없음 |
| 실제 실행 | 추가 R6/R7 실패 후 **R8 BUILD SUCCESSFUL in 1m51s**, 282 tasks. 이번 Gradle3회/로컬누적8회/서명 성공 산출물1개. 성공 후 재빌드0·다음 TASK0 |
| 결과물 | 프로젝트 `artifacts/release004-v88-signed-20261114/Maeil_OPIc_v88_1.1.9_internalPlayRelease_signed.aab`, **26,418,882bytes**, SHA-256 `80b534b4d660add400126467368bd3aeb502eafbcab3a4f8debcc3412d0e7742` |
| 실물 검증 | **1.1.9(88)/com.justspeak.app/ARM64/Hermes**, payload1543/1543 서명·예상 업로드 인증서 일치. strict exit4의 self-signed/chain/JarInputStream/timestamp 경고 보존. [검증 영수증](reports/RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-CONTINUATION-EVIDENCE/aab-verification.json) |
| 구현/시험 | 실제 성공 `c154095f08244b4a859c42ba6e177a4fbcc8ba03`; 사후 공개 서명 검사기 수정 `972b42609a18551334d6a0d5c08b75ee280878ce`. **341회귀 PASS**, PS5/PS7 합성12사례 포함·workspace PASS |
| 후처리 오류 구분 | R8 wrapper exit1 원본 보존. 실제 빌드 후 PowerShell5가 Java stderr 안내를 오류 처리한 원인 재현. AAB 독립 검증 성공·후속 생성기만 수정·R8 입력 불변·재서명0 |
| 승인/자원 | 사용자 빌드 횟수·수신 상한 해제 기록 결속. 수신 계수 단절로 전체RX UNKNOWN, 관측하한1,713,993,333bytes. root관측최고5,336,904,602bytes/종료여유56,545,980,416bytes·시간/저장/자손 guard 유지 |
| 보존 | source389/Node28,968/동결ref3 전부 일치, 실행별 승인 비밀입력3개 불변·값 미공개. 기존 실패·캐시·사용자 자료 삭제0 |
| 다음 단계/출시 | 동일 AAB 해시의 ChatGPT 검토 후 **별도 승인된 Play 내부 테스트·실기기 E2E**. 이번 업로드/설치/실거래/유료AI/운영 변경0. PRODUCTION_NO_GO, TASK026/028·Track B·02a3 HOLD 유지 |

## 보존 이력 — RELEASE-004-LAUNCH-RECOVERY-03 / 로컬 추가 3회 REVIEW — 당시 AAB 미생성

| 항목 | 현재 |
|---|---|
| 상태/지시 | **REVIEW / PARTIAL / SIGNED_AAB_BLOCKED**. [RECOVERY-03](tasks/RELEASE-004-LAUNCH-RECOVERY-03.md), [추가3회·60분 승인](reports/RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-R3-R5-AUTHORIZATION.json). ChatGPT 검토 대기 |
| 실제 실행 | R3/R4/R5 **3/3 소진**, Gradle25/84/106초·exit1·AAB0·종료 자손0. 이번 세션 R2포함4회, 이전R1포함 로컬 서명 빌드 시도누적5회. 실제 AAB 서명 성공0. [최종 보고](reports/RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-R3-R5-RESULT.md) · [R2](reports/RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-R2-RESULT.md) |
| 진전 | init 호출 오류·transform-api 캐시 참조 오류 해소. 공식 lint18파일 검증, 기존1,652pin 보존+18=1,670. Release lint·STRICT 유지, 원본 앱 변경0 |
| 최우선 차단 | lint detachedConfiguration의 **error_prone_annotations2.28.0 / httpclient4.5.6** POM·JAR 누락. 다른 구성의 상위 버전으로 충족된다는 판단이 불충분했다. 동종6건의 추가 고유좌표 수 UNKNOWN |
| 구현/검증 | 실제 마지막 실행 `03602a855bc8a96da5add5528436ef8b8ef7cbc3`·300시험 PASS. 사후 검사 `4301ff1f0ef553ba04f50631acc53cbb657f2612`·8회귀 PASS·추가 빌드0. 별도 Groovy12/11/11 합성 통과 |
| 보존/자원 | 소스389·Node28,968·동결ref3·R1~R5 입력/영수증 일치, P12/DPAPI/Firebase3개 불변. 종료RX누적1,284,078,020bytes·root 관측최고3,008,370,615bytes. 절대peak/OS네트워크차단 미증명 |
| 최소 후속 | 해당 lint 구성의 정확한 버전·상속·필수 POM/JAR/metadata 검증과 공개 입력 보충. 새 서명 빌드는 **잔여0이므로 별도 유한 승인 필요**. 임의 실행/다음TASK 시작0 |
| 출시/권한 | **AAB_READY=false / PRODUCTION_NO_GO**, L1~L5 BLOCKED/L6 UNKNOWN, 해제0/6. TASK026/028·Track B·02a3 HOLD, Play/기기/운영 변경·기존자료삭제0 |

## 보존 이력 — RELEASE-004-LAUNCH-RECOVERY-03 / Alpha87 로컬 방식 REVIEW — AAB 미생성

| 항목 | 현재 |
|---|---|
| 상태/승인 | **REVIEW / PARTIAL / AAB BLOCKED**. 사용자 기존 입력으로 로컬 서명 AAB1회 승인. [승인](reports/RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-AUTHORIZATION.json) · [상세 결과](reports/RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-RESULT.md). ChatGPT 검토 대기 |
| 실제 실행 | 로컬 Windows, 동결 앱88, Alpha87과 같은 internalPlayRelease·5개 기능 flag. **Gradle1회 / 서명 빌드 시도1/1 소진**, 로그1m38s·감독115.951초·exit1·AAB0·자손0. 신규 CI0 |
| 직접 원인 | 새 캐시에서 정책 미등록 Central transform-api JAR을 보존 격리하고 그 저장소별 메타데이터 참조를 남긴 **이번 준비 변경**. Google 변형은 남아 있어도 offline 참조 대체 불가. 앱88 기능/native 실패로 오인하지 않음 |
| 완료된 준비 | 공식 추가830artifact 검증·실제 정책1,651pin, Node 빌드 hook298위치/8,058파일 일치, Firebase6개 사용값 Alpha87과 일치. native 도구8개 exit0. 원본 전체 npm archive 완결/실제 Release 그래프/앱 native 성공은 미입증 |
| 구현/시험 | 실제 실행 `1e3493bfda74575699f707eaf69a5f29c47f2a20`, 기반 `7cc7a80`·예약 변수 수정 `558e737`. 전체258 PASS·최종 집중2 PASS·후속 후보 순수3 PASS. 최초 HOME 변수 오류는 자식/Gradle/키 접근 전, 승인 미소진 상태에서 수정 |
| 최소 후속 | [두 공식 변형 근거와 미적용 후보](reports/RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-EVIDENCE/transform-api-cause.md): 보존 Central 파일을 정확한 참조 위치로 복원하고 검증된 hash1개만 추가한 후보를 검토한 후 **새 명시 승인1회**로 동일 로컬 빌드. 정책/복원 적용0·재호출0 |
| 보존/자원 | P12·DPAPI·Firebase 원본3개 불변. 동결 app/runner/server ref 및 소스389/Node28,968파일 전후 일치. root 저장 표본 최고2.40GB·종료 여유51.04GB·실행 종료 호스트RX누적574,940,157bytes. 기존자료삭제0·클라우드비용0 |
| 출시/권한 | **AAB_READY=false / PRODUCTION_NO_GO**. L1~L5 BLOCKED/L6 UNKNOWN·해제0/6. signed AAB 시도1/1, 기존02a3 0/1 HOLD, TASK026/028·Track B HOLD. Play/설치/운영 작업0, 다음 TASK 자동 시작0 |

## 보존 이력 — RELEASE-004-LAUNCH-RECOVERY-03 / 성공 빌드 대조 REVIEW — BLOCKED_FREE_SPACE

| 항목 | 현재 |
|---|---|
| 상태/지시 | **REVIEW / 구현 PARTIAL / AAB BLOCKED**. 사용자 성공 Alpha87부터 비교·수정·실제 빌드 지시의 [승인 기록](reports/RELEASE-004-LAUNCH-RECOVERY-03-BUILD-COMPARE-AUTHORIZATION.json) · [상세 결과](reports/RELEASE-004-LAUNCH-RECOVERY-03-BUILD-COMPARE-RESULT.md). ChatGPT 검토 대기 |
| 성공 기준 대조 | 실제 Alpha87 AAB26,418,191bytes/SHA 일치. 앱87→88 제품6파일은 버전·고지 변경, package/lock/native 빌드 입력 변경 없음. Windows warm cache/internalPlay에서 새 Linux cold cache/unsigned defaultRelease로 실행 환경·variant가 달라짐 |
| 실제 실행 | [run6](https://github.com/guinevere-dk/just-speak/actions/runs/43582539577), dispatch1·npm1 성공·**Gradle1/2,217.498초**, 여유 공간 보호선으로 강제 종료(exitCode=null). 엄격0·확보AAB0·자손0 |
| 기술 진전 | Android 전용 설정 폴더·원래 HOME 보호·TLS/프로젝트 권한 실제 PASS. CMake/Ninja/Clang/AAPT2/Hermes 실제 실행5개 PASS. 앱 native 전체 빌드 성공 판정 아님 |
| 실행 SHA | 구현 `e4f6b67a1c28ba47fa6c71261bce0d782f26f29e`, workflow `57a64b05c636222a940d8fb73232d7f834c55174`. 실행 전227시험 PASS. 사후 용량/실패 계측 후보 `dc31f3936f69444d875f9dc6c764799cc6412dca`·238 PASS; 추가 실제 실행0 |
| 최우선 차단 | **새 빌드 VM 용량 부족**. 시작13.57GiB에서 보호선8GiB+128MiB를 제외하면 약5.45GiB만 사용 가능. 작업10GiB+보호선 동시 수용에는 최소18.125GiB, 권장20GiB 여유 필요 |
| 계측 한계 | 저장 표본 최고5,879,315,564bytes, 최종RX/실패시 정확한여유/Gradle후 source/npm SHA검사 UNKNOWN·미완료. 과거·이번 절대peak 미입증 유지. 추가청구$0·포함사용$0.49/$12 |
| 최소 후속 | 새 일회용 VM의 불필요한 사전설치 공개 도구만 공간 준비하는 명시 범위와 새 유한 빌드 묶음 제안. 실제20GiB 이상 확인 후 같은 VM에서 관측/공식검증/엄격 빌드. 현 세션 남은1회 미사용·자동재개0 |
| 보호/출시 | 동결 앱88·runner·서버·키·사용자 자료 보존, 금지접근0·기존자료삭제0. signedAAB0/1·02a3 0/1, TASK026/028/TrackB HOLD. L1~L5 BLOCKED/L6 UNKNOWN, **AAB_READY=false / PRODUCTION_NO_GO** |

## 보존 이력 — RELEASE-004-LAUNCH-RECOVERY-03 / 재시도 REVIEW — UNSIGNED_AAB_BLOCKED

| 항목 | 현재 |
|---|---|
| 상태/지시 | **REVIEW / PARTIAL**, 실제 AAB0. 사용자 “다시 시도해봐” [승인 기록](reports/RELEASE-004-LAUNCH-RECOVERY-03-BUILD-RETRY-AUTHORIZATION.json) · [재시도 결과](reports/RELEASE-004-LAUNCH-RECOVERY-03-BUILD-RETRY-RESULT.md). ChatGPT 검토 대기 |
| 실제 실행 | [CI run5](https://github.com/guinevere-dk/just-speak/actions/runs/43579373056), dispatch1·npm1 성공·**Gradle1/2,267.809초 exit1**, 엄격0·graph증거0·AAB0·자손0 |
| 기술 진전 | JDK17/21 TLS와 프로젝트 폴더 쓰기/원본 보호 실제 PASS. 이전 RN shared 오류를 넘어 Expo Gradle plugin classes까지 진행. Android 앱/native 컴파일 성공은 미확인 |
| 실행 SHA | 구현 `85aa1c9f91a217b30a1f7d208fa5c4f0ca8606ff`, workflow `69753d43edc80239c666bcf3f13fbc68ec05704b`. 실행 전213시험 PASS |
| 최우선 차단 | **실제 Gradle 실패 원인 UNKNOWN**. 요약기의 잘못된 `E:` 매칭·16줄 상한으로 핵심 예외 누락. 사후 수집기 수정 `2cbd1c54f06a2fde4aa702ef1e91c068af0a329a`·219시험 PASS; 실제 재실행0 |
| 입력/자원 | 승인된 비서명 사본 source389·npm28,853개 SHA 불변. 수신 charge3,927,834,228bytes, 저장 관측 최고4,468,921,227bytes, 전체 peak미입증. 추가 청구$0·포함 compute$0.44/$12 |
| 남은 호출/후속 | 새 세션1회 미사용. 종료 VM 저장 상한 미입증을 완전한 이월 증거로 바꾸지 않음. 수정된 오류 수집과 명시적 저장 조건을 갖춘 별도 유한 비서명 실행1묶음만 제안, 자동 시작0 |
| 보호/출시 | 동결 앱88·runner·서버·키·사용자 자료 불변, 금지 접근0·삭제0. signedAAB0/1·02a3 0/1, TASK026/028/TrackB HOLD. L1~L5 BLOCKED/L6 UNKNOWN, **AAB_READY=false / PRODUCTION_NO_GO** |

## 보존 이력 — RELEASE-004-LAUNCH-RECOVERY-03 / 후속 REVIEW — UNSIGNED_AAB_BLOCKED

| 항목 | 현재 |
|---|---|
| 상태/지시 | **REVIEW / PARTIAL**, 실제 AAB 미확보. 사용자 “좋아. 빌드해”의 [직접 승인 기록](reports/RELEASE-004-LAUNCH-RECOVERY-03-BUILD-AUTHORIZATION.json), [후속 결과](reports/RELEASE-004-LAUNCH-RECOVERY-03-BUILD-RESULT.md). ChatGPT 검토 대기 |
| 실제 실행 | [CI run4](https://github.com/guinevere-dk/just-speak/actions/runs/43574954411), 이번 세션 dispatch1, npm1 성공, **Gradle1/2·24.095초 exit1**, 엄격 재빌드0·graph0·AAB0·자손0 |
| 기술 진전 | JDK17/21 공개 CA·공식 Foojay HTTPS200/715bytes/SHA 확인. 다음 단계의 RN `:shared` 프로젝트 폴더 쓰기 권한 오류 확인. 앱 컴파일 전 실행기 보호 설정과 Gradle9 요구 충돌 |
| 실행/수정 SHA | 실제 실행 `d79199ae2c25a4ebe4d4dc3a32cd6e888edcfe28`, workflow `f2edcb6f6b1f671b331592b8607d4c29bbd8079e`. 사후 최소 권한 수정 `12358450273c6206f5eae01c779ff85d6121c1c0`, **206 PASS/0 FAIL/0 제외**. 수정 후 실제 Linux 재실행0 |
| 입력 보존 | source389개·npm28,853개 SHA 불변. 동결 앱88·runner·서버 불변, 키/Firebase/DB/기기/운영 접근0, 기존 자료 삭제0 |
| 자원·비용 | 실행 수신 charge4,539,116,559bytes, 저장 관측 최고3,634,573,158bytes, **절대 peak 증명은 미완료**. 추가 청구$0, 포함 사용 표시$0.39/$12. 새 세션60분·2회 예산 및 이전 이력 별도 보존 |
| 단일 재실행 차단 | **STORAGE_CARRYOVER_UNPROVEN**. 기존 실행 VM 종료 후 새 VM과의 누적 저장 상한을 검증 완료로 바꿀 근거 없음. 남은1회는 미사용. 두 호출은 현재 구현의 관측/엄격 단계이며 Gradle 자체의 필수 조건은 아님 |
| 최소 후속 | 수정 실행기로 별도 유한 비서명 빌드1묶음(최대2회·전체60분·8GiB수신/10GiB저장·$0) 승인 제안만 기록. 자동 실행/다음 TASK 발행0 |
| 출시/권한 | L1~L5 BLOCKED/L6 UNKNOWN, **AAB_READY=false / PRODUCTION_NO_GO**. signedAAB0/1·기존02a3 0/1, TASK026/028/TrackB HOLD |

## 보존 이력 — RELEASE-004-LAUNCH-RECOVERY-03 / 이전 세션 REVIEW — UNSIGNED_AAB_BLOCKED

| 항목 | 현재 |
|---|---|
| 상태/모델 | **REVIEW / BLOCKED**, 권장 GPT-6 Astra Ultra. [지시서](tasks/RELEASE-004-LAUNCH-RECOVERY-03.md) · [실제 결과보고](reports/RELEASE-004-LAUNCH-RECOVERY-03-RESULT.md). 실제 AAB 미확보, ChatGPT 검토 대기 |
| 변경 근거 | [RECOVERY-02 A3 REVIEW](reports/RELEASE-004-LAUNCH-RECOVERY-02-A3-PREFLIGHT-RESULT.md) = 9공식파일·821pin미실행후보·460시험PASS/그런데 graph0/AAB0. [ChatGPT 검토·사용자 전환 승인](reports/RELEASE-004-LAUNCH-RECOVERY-02-A3-CHATGPT-REVIEW.md). 기존 +90분/누적240분 요청은 **미승인** |
| 실행 자율성/한도 | 보호 정보 없는 공식 공개 입력/검증된 일회용 OS 우선, 안전한 경로 선택·수리·내부 재시도는 Codex 자율. **새 TASK 전용 Gradle 시작 최대2회, 각≤20분, 활동120분/hostRX8GiB/root10GiB/비용0원**, 시작볼륨여유≥12GiB·실행중≥8GiB+128MiB. 경계 증명 실패면 실행0 |
| 실제 실행 | 공개 입력389개·npm SRI876개, npm1회 성공. 새 Ubuntu VM/container에서 격리 canary PASS. **Gradle 1/2 사용**, 23.815초·exit1: Foojay1.0.0 marker 해석 실패, 세부 원인 UNKNOWN. 엄격 재빌드0·graph0·AAB0, 최종 자손0. [CI R3](https://github.com/guinevere-dk/just-speak/actions/runs/43569453784) |
| 구현·증거 | R3 실행 구현 `d4f327fe611f18a0d6ba5337fe38188ed3f8ee96`, workflow 등록 `f0902af593e735feabb85bc9d9c6934ac30c6c34`. 사후 누적 계측·Java 공개 CA 경계·CDN 해시/오류 요약 보완 `f6af4af723f9ad0d4fb63746f77ade2206421f0f`, **182 PASS/0 FAIL/0 제외**, 실제 재실행0. 동결 앱88·runner·서버 불변 |
| 자원·안전 중단 | R1/R2는 Gradle0, R3는 실제1회. VM 간 저장량 누적 누락 발견으로 취소 요청, 영수증 보존. 종료 저장 표본 합계5,856,080,275bytes이나 전체 peak10GiB 준수는 입증 불가. 추가 청구$0 관측, 예산 변경0 |
| 단일 차단·후속 | Foojay 해석 실패 원인 분류 및 엄격 AAB 경로 미완성. 기존 남은1회로 새 VM의 관측+엄격2회 경로를 실행하지 않음. 별도 유한 실행1건의 묶음 승인 제안만 보고, 자동 재개0 |
| 기존 권한 보존 | RECOVERY-02 추가graph **2/3 소진**, a3 **0/1 HOLD** 및 원래 누적150분 회계·기존 receipt 불변. 이전 PhaseA1/1, 별도 signedAAB0/1 미소진. 새 TASK의 호출 횟수/시간과 혼용 불가 |
| 출시 관문 | L1~L5 BLOCKED, L6 UNKNOWN, 관문해제0/6. **AAB_READY=false / PRODUCTION_NO_GO**. Play Internal 검증·핵심기기/구독33·무료3·AI 비용 상한·운영/Play 심사는 후속 증거 필요. 실제 새 출시일 미산정 |

## 보존 이력 — RELEASE-004-LAUNCH-RECOVERY-02 / REVIEW — A3_PREFLIGHT_BLOCKED (ChatGPT PARTIAL_ACCEPTED / HANDOFF)


| 항목 | 현재 |
|---|---|
| 상태 | **REVIEW / 구현 PARTIAL, 실행 BLOCKED_BOOTSTRAP_INVENTORY_COMPLETENESS_UNPROVEN.** 알려진3개 포함 공식9파일 검증. 추가 전이 범위 미완결로 a3 미실행 |
| 지시/기준 | [LAUNCH-RECOVERY-02](tasks/RELEASE-004-LAUNCH-RECOVERY-02.md), 원격 `28279263e32d17ce7203ca1343cce781757fadac` clean/fetch/ff-only |
| 구현 | `e2651edfd4a0d8455e4403e0e25fd67a62e5a83e`. 공식 원문·체크섬 증분 변환기, a3 승인/누적시간/완료된 사전검사 결속 및 시험5파일 |
| 정책 | 기존812pin·대안3개 전부보존 → **821pin 미실행 후보**. candidate SHA `ac8614ad1e36dc3f8fad606c3e748abb62f6b7ee819fa42d80d636c0c1c7b8c7`. 기존 실행 정책 변경0 |
| 검증 | **460 PASS /0 FAIL/0 제외**, workspace/구문/diff 통과. 독립 검토에서 후보 원문 재현·기존 pin 보존 확인 |
| 추가 누락 | 공식 POM310/module61개 추적. 초기 미등록71좌표 후보 중5개 검증, **66후보와 상속/속성 미해결48선언** 남음. 실제 Gradle 선택/필수 artifact 수로 오인하지 않음 |
| 실제 실행 | 이번 Gradle **0회**, a3 폴더/표식/영수증0. 사전검사·정책 실행 SHA 미결속으로 실행 차단. 실제 graph없음 |
| 횟수/권한 | 추가batch **2/3**, 조건부 a3 **0/1 미소진·HOLD**, a4 금지. 이전 PhaseA1/1·AAB/서명0/1 불변 |
| 자원 | 기존 차감 **6,845,917ms**를 승계하고 13:30KST부터 준비·공식비교·시험·보고 계속 가산, 총한도150분. [최종 관측](reports/RELEASE-004-LAUNCH-RECOVERY-02-A3-PREFLIGHT-EVIDENCE/resource-observation.json). HTTP37회/확인응답본문728,037bytes; 호스트RX와 구분. 비용0 |
| 보고 | [a3 사전검사 상세](reports/RELEASE-004-LAUNCH-RECOVERY-02-A3-PREFLIGHT-RESULT.md) · [공식증거](reports/RELEASE-004-LAUNCH-RECOVERY-02-A3-PREFLIGHT-EVIDENCE/official-input-provenance-a3.json) · [정적후보](reports/RELEASE-004-LAUNCH-RECOVERY-02-A3-PREFLIGHT-EVIDENCE/static-bootstrap-inventory.json) · [RESULT](reports/RELEASE-004-LAUNCH-RECOVERY-02-RESULT.md) |
| 단일 차단/후속 | **bootstrap metadata/artifact 인벤토리 완결 미입증.** 같은 TASK에서 공식 metadata 전용 parent/property/BOM 문맥 완결이 우선. 필요 누적시간 증액은 보고서의 미승인 제안. 새로운 실행 횟수·a4·서명 승인 아님 |
| 출시/검토 | ChatGPT 검토 대기. L1~L5 BLOCKED/L6 UNKNOWN·AAB_READY=false·NO_GO, TASK026/028/TrackB HOLD. 다음 TASK 자동 시작0 |

## 보존 이력 — RELEASE-004-LAUNCH-RECOVERY-01 / REVIEW → ChatGPT PASS (문서만)

| 항목 | 현재 |
| --- | --- |
| TASK | **LAUNCH-RECOVERY-01 / REVIEW** |
| 지시서 | [RELEASE-004-LAUNCH-RECOVERY-01](tasks/RELEASE-004-LAUNCH-RECOVERY-01.md) |
| 모델 | GPT-6.1 Sol. 요청 High의 적용 여부 독립 확인 불가 |
| 기준 | `fc3effe2f44d6d5c6daa00e938f316ef90e176eb`까지 clean/fetch/ff-only |
| 결과 | **L1~L5 BLOCKED, L6 UNKNOWN. 상태 변화 0/6.** [출시 현황표](RELEASE-004-LAUNCH-GATES.md) · [결과보고서](reports/RELEASE-004-LAUNCH-RECOVERY-01-RESULT.md) |
| 단일 최우선 P0 | **L1 서명된 Internal Play 앱88 후보 부재.** 공개 입력 그래프·무결성 검증과 오프라인 서명을 단계별로 승인받는 로컬 경로 후보 제안 |
| 재납기 | 내부 테스트 배포 가능일 미산정. 공개 출시 가능일 미산정. 각각 AAB/트랙 수용과 전체 관문/외부 심사 의존 |
| 구현 커밋 | 없음. 문서 3개 제출, workspace/ref/source hash·링크·diff 확인 |
| 출시·승인 | **PRODUCTION_NO_GO / AAB_READY=false / PUBLIC_COST_CLOSURE=false / 기능 OFF**. signed AAB0/1·release graph0/1, TASK-026/028·Track B HOLD |
| ChatGPT 검토 | [PASS / DOCUMENTED_CRITICAL_PATH_ONLY](reports/RELEASE-004-LAUNCH-RECOVERY-01-CHATGPT-REVIEW.md). 새 RECOVERY-02는 DRAFT/승인 대기 |

## 보존 이력 — RELEASE-004-PUBLIC-CAPACITY-20 / ChatGPT ACCEPTED_SAFE_STOP

- 2026-11-11 제출 `7db57e17317f0076b4de8ee8c60cfddd0294d9cb`, [CAP20 RESULT](reports/RELEASE-004-PUBLIC-CAPACITY-20-RESULT.md) · [CAP20 ChatGPT REVIEW](reports/RELEASE-004-PUBLIC-CAPACITY-20-CHATGPT-REVIEW.md).
- CAP20 지시가 **vault 비활성화된 QA APK**를 지정하고 `AccountVaultModule` native 녹음을 필수라고 잘못 요구했다. 독립 APK/Flip5 read-only 신원·서명 확인만 완료, 앱 설치/녹음/추출0. **SAFE_STOP 인정, Android/운영 PASS 아님.**
- 본 작업 승인으로 CAP20 실기기 녹음 승인이나 기존 AAB 0/1 조건을 확대하지 않는다. 출시 초과 회복을 우선한다.

## 승인 기록 — CAPACITY-20 / Flip5 실기기 한정

- 사용자 최종 승인: **2026-11-11**, CAP19의 기존 AVD 경로 대신 추천된 **Flip5에서 비개인 시험 녹음 2건과 해당 파일만 추출·오프라인 검사**.
- 이 승인은 별도 QA 앱 `com.justspeak.app.qa`의 검증된 기존 APK를 최초 설치하는 조건부 실기기 QA에 한정한다. 기존 `com.justspeak.app`/QA 데이터를 업데이트·삭제·초기화하지 않는다.
- 기존 QA APK의 정확한 서명/해시·offline runtime·패키지 신규 설치 상태/target identity·비개인성·file-scoped extraction 중 하나라도 증명 불가 시 fail-closed. 실제 AI/과금/운영·다른 개인 기기는 승인 범위 밖이다.

## 보존 이력 — CAPACITY-19 / ChatGPT ACCEPTED_SAFE_STOP

- 제출 SHA `65446a66517e71e25710810561409a05da94e38b`; ChatGPT GitHub diff 확인: CURRENT + RESULT + VALIDATION 문서3개, 코드 변경0.
- 사전 OS 네트워크/host/자원 격리 증명 실패로 AVD 부팅0·녹음0. 지시서에 따른 **안전 중단 인정**, Android 호환성 PASS 아님.
- [CAP19 ChatGPT REVIEW](reports/RELEASE-004-PUBLIC-CAPACITY-19-CHATGPT-REVIEW.md)에 근거·전환 범위·출시 HOLD 기록.

## 승인 기록 — CAPACITY-19 / Android QA 한정

- 사용자 승인: 2026-11-11. 격리된 **빈 QA 가상기기**에서 Codex의 비개인 A1/A2 생성만 승인.
- 구현·앱88·기존 실기기·Play/Render/운영/실 OpenAI 제한 해제는 **0건**. CAP18 차단 항목 중 **입력 확보 방식 선택**만 해소됐다.
- 안전 격리/입력 증명 실패, 원본 생성/PCM 증거 결함은 `PARTIAL/BLOCKED`로 중단한다. 대체 파일/세 번째 샘플/일괄 빌드로 관문 우회 금지.

## 보존 이력 — RELEASE-004-PUBLIC-CAPACITY-18 / OWNER_INPUT_REQUIRED

| 항목 | 판정·증거 |
| --- | --- |
| 제출 | `d1e5f0b10538737222c67316a2d73f8abfbd761f`. [RESULT](reports/RELEASE-004-PUBLIC-CAPACITY-18-RESULT.md) · [VALIDATION](reports/RELEASE-004-PUBLIC-CAPACITY-18-VALIDATION.json) |
| ChatGPT 판정 | **PASS / PREFLIGHT_DOCUMENTATION_ONLY, OWNER_INPUT_REQUIRED/BLOCKED**. [검토 보고](reports/RELEASE-004-PUBLIC-CAPACITY-18-CHATGPT-REVIEW.md) |
| 수행 | 공식 문서·공개 소스/모바일 녹음 흐름/운영 legacy/비용 예산 정적검토. 코드·테스트·실 AI·실기기 0. workspace/diff PASS 보고 |
| 남은 3개 owner 결정 | 비개인 Android A1/A2 출처·책임, 강제 프로젝트/org hard spend cap·키 경계, 요청수 제어 검증 후 최다 2회 실 전사/$0.05 제안 범위 승인 |
| 운영 차단 | 실제 ASR usage/청구·Android 호환·key/project cap/legacy live 미검증, missing usage와 HOLD 계약 차이. 출시 NO-GO 및 AAB 승인 미소진 |

## 보존 이력 — RELEASE-004-PUBLIC-CAPACITY-17 / ChatGPT 제한적 PASS

| 항목 | 판정·증거 |
| --- | --- |
| 구현·제출 | `7e91e3c1c987313a977f732f2ce4ebd93994b2b4` · `3a4c0dd55d0b093682b424aafc5de1b85d2756b8`. [RESULT](reports/RELEASE-004-PUBLIC-CAPACITY-17-RESULT.md) · [VALIDATION](reports/RELEASE-004-PUBLIC-CAPACITY-17-VALIDATION.json) |
| ChatGPT 판정 | **PASS / TEST_ONLY_TIMER_AUTHORITY_SEPARATION**. [검토](reports/RELEASE-004-PUBLIC-CAPACITY-17-CHATGPT-REVIEW.md); 운영 PARTIAL/HOLD |
| 코드·검증 | `reportedMs`를 신뢰되지 않는 telemetry로 분리. 소스/테스트 4파일, 17 suite/508 PASS0 FAIL/제외, TS/workspace/diff0. ChatGPT 독립 CI/실 runtime0 |
| 정상 오거부 | source 250ms vs stts271.333ms 실제 CAP16 합성 fixture를 UI hint250ms로 test-only 처리. 클라이언트 1ms+거의180초 파일도 180초 예약, 180초 초과 원본 거부 |
| 잔여 위험 | AAC payload 손상은 컨테이너 검사만으로 통과 가능, Android 인코더·실 gpt-transcribe usage/과금·공식 문서 반올림·조직/프로젝트 강제 지출 한도·legacy live 경로 미검증 |
| 출시 | 비공개 기능 OFF·AAB0/1·graph0/1, PRODUCTION_NO_GO / PUBLIC_COST_CLOSURE=false / AAB_READY=false 유지 |

## 보존 이력 — RELEASE-004-PUBLIC-CAPACITY-16 / ChatGPT 제한적 PASS

| 항목 | 판정·증거 |
| --- | --- |
| 구현·제출 | `49e2b85e3406a9df75e689c238d5cdaee429c1c7` · `2886972c345a0384daaa8db029e80416cb6401a0`; [RESULT](reports/RELEASE-004-PUBLIC-CAPACITY-16-RESULT.md) · [VALIDATION](reports/RELEASE-004-PUBLIC-CAPACITY-16-VALIDATION.json) |
| 최종 판정 | **PASS / TEST_ONLY_REAL_M4A_CONTAINER_CANDIDATE, RUNTIME_PARTIAL**. [ChatGPT 검토](reports/RELEASE-004-PUBLIC-CAPACITY-16-CHATGPT-REVIEW.md). 제품 승인 아님 |
| 시험 | Codex 17 suites / 469 PASS / 0 FAIL·제외, TS/workspace/diff exit0. ChatGPT 독립 CI/로컬 재실행 0 |
| 실제 입력 | 비개인 250ms 톤 AAC, 3,176 bytes, SHA `d386b1035e258ef55015ad2577f08799ee3e14a04386059bdd78ed631bc22c61`, 동일 FFmpeg 배포본 구조/PCM 검증. 다른 codec/Android/실 OpenAI 미검증 |
| 핵심 차단 | timer 250ms vs stts271.333ms, 정상 녹음 오거부 위험. 조작된 AAC payload가 컨테이너만으로 검증되지 않음; codec·실 인코더·공급자 시간/비용·운영 보안 미입증 |
| 보존/출시 | 기존 frozen 앱88/runner/server/08 보호, 기능 OFF. PRODUCTION_NO_GO / AAB_READY=false / PUBLIC_COST_CLOSURE=false, TASK-026/028·Track B HOLD |

## 보존 이력 — RELEASE-004-PUBLIC-CAPACITY-15 / PASS (합성 ASR 후보 한정)

| 항목 | 판정·증거 |
| --- | --- |
| 구현·제출 | `4948480cf79c318d1f5f636c77cc929ce0949018` · 제출 `8f3eaee7035f07a2bcdb3ede22c359c1a441b9e0`. [RESULT](reports/RELEASE-004-PUBLIC-CAPACITY-15-RESULT.md) · [VALIDATION](reports/RELEASE-004-PUBLIC-CAPACITY-15-VALIDATION.json) |
| ChatGPT 판정 | **PASS / ISOLATED_MOCK_ASR_CANDIDATE_ONLY**. [검토보고서](reports/RELEASE-004-PUBLIC-CAPACITY-15-CHATGPT-REVIEW.md). 실제 M4A parser/AAC 디코딩·독립 CI/실 OpenAI **0건** |
| 검증 | Codex 최종 16 suite/391 PASS 0 FAIL/제외, TS/workspace/diff exit0. 초회 실패·중간 exit1 원인 미확정 포함한 test history 보존 |
| 구현 | sample-timeline/chunk/account 원본 SHA binding, 180초 비용 상한 예약, mock `usage.seconds` MATCHED/MISSING/INCONSISTENT 분류·불일치 전역 비용 HOLD, retained replay 및 권리/maintenance 재검증 |
| 실질적 구멍 | `moov` JSON·dummy `mdat`는 실제 AAC 아님. 외부 표준 BMFF 파서/실 M4A 호환·사용량 반올림·운영 공급자 키/cap 미검증. 실제 180초 비용 보증 아님 |
| 출시 정책 | 실행/영업 승인 없음. AAB_READY=false, PUBLIC_COST_CLOSURE=false, PRODUCTION_NO_GO 및 TASK-026/028·Track B HOLD 유지 |

## 보존 이력 — RELEASE-004-PUBLIC-CAPACITY-14 / PASS (mock 계수 후보 한정)

| 항목 | 판정·증거 |
| --- | --- |
| 구현·제출 | `55c4ac4a33baf474d74c429277bffad00d75aa84` · 제출 SHA `518bdd645c22c8c8eac42ae30a745c8222a3a09e`; [RESULT](reports/RELEASE-004-PUBLIC-CAPACITY-14-RESULT.md) · [VALIDATION](reports/RELEASE-004-PUBLIC-CAPACITY-14-VALIDATION.json) |
| ChatGPT 판정 | **PASS — mock 토큰 계수/payload parity/async 비용 선예약 후보 한정**. [검토보고서](reports/RELEASE-004-PUBLIC-CAPACITY-14-CHATGPT-REVIEW.md); 독립 런타임/CI 재실행 없음 |
| 시험 | Codex 최종 15 suites/318 PASS, 0 FAIL/제외. TypeScript/workspace/diff exit0. 실제 OpenAI 계수/생성/ASR 0회 |
| 코드/보존 | 단일 Terra 생성 payload 및 mock count 본문 binding, 1200 output 상한 비용 예약, count 중 인증/권리/maintenance 취소, Retained 결과 재계수0; `practice_analysis` 503 fail-closed |
| P0 | 실제 Terra count/schema/요율·계정 프로젝트 cap, ASR 신뢰 FFmpeg 완전디코딩·동일 canonical 전송, 운영 owner/키/승인/RBAC, Play checkout 전 gate 및 legacy live 기본값 검증 |
| 출시 | 공개 출시/AI/판매 권한 없음. PRODUCTION_NO_GO, AAB 0/1, graph 0/1, TASK-026/028·Track B HOLD |

## 보존 이력 — RELEASE-004-PUBLIC-CAPACITY-13 / PASS (합성 비용 후보 한정)

| 항목 | 판정·증거 |
| --- | --- |
| 구현·제출 | `5e7727530bd3e55f5760e5c0b0b3be5548068575` · 최종 `7be72c38e381419c2c41f883f6a088ae06e6e53e`. [Codex RESULT](reports/RELEASE-004-PUBLIC-CAPACITY-13-RESULT.md) · [VALIDATION](reports/RELEASE-004-PUBLIC-CAPACITY-13-VALIDATION.json) |
| 시험 | Codex 보고 최종 **14 suites / 253 PASS, 0 FAIL/제외**. TypeScript/workspace/diff 0. 초회 Windows EBUSY fixture 실패 보존. ChatGPT 독립 CI/로컬 재실행 없음 |
| ChatGPT 판정 | **PASS / ISOLATED_SYNTHETIC_COST_CANDIDATE_ONLY**. [검토 보고](reports/RELEASE-004-PUBLIC-CAPACITY-13-CHATGPT-REVIEW.md) |
| 핵심 코드 | `SqliteAccountCostAuthority` test-only 단일 writer/선예약·재시작 HOLD·generation/감사, Account AI 비용 예약 후 fake upstream, 명시 PUBLIC live 실행/adapter 거부·generic fallback 차단 |
| 유의한 구멍 | 합성 `SYNTHETIC_ONLY`만, 실제 FFmpeg/공식 토큰·실요율·실 AI/단일 운영 owner 미검증. `practice_analysis` 새 비용 견적 미지원. `VERORY_PRODUCT_MODE` 누락된 legacy live는 별도 운영 계약 필요 |
| 권리 보존 | 기존 paid 5/15/30회권·RTDN/환불/삭제·미완료 ASR/retained 결과/maintenance 합성 회귀. 비용·권리 DB 원자성 별개 |
| 출시·권한 | 500명은 내부 가입 정원, 보장된 AI 공급량 아님. 실 계정 승인자/Play 결제/실 cap UNKNOWN; PUBLIC 판매/AI 활성화 금지·HOLD 유지 |

## 보존 이력 — RELEASE-004-PUBLIC-CAPACITY-12 / PASS (격리 후보 한정)

| 항목 | 판정·증거 |
| --- | --- |
| 기존 최초 제출 | `4df7767baa3c28822a1d15428f73f1ab26ae4b47` **BLOCKED / REVIEW** — 08와 보호 계약 충돌로 제품 변경0. ChatGPT **REWORK** |
| REWORK 구현 | `02c2a12517c3306aba729cc696dc8c638556ee40`, 최종 제출 `3e58c141a64148553562ef0cbbc0b9f22ef0df23`; admission/관리자/합성 API 실제 소스·테스트 추가 |
| Codex 시험 결과 | 최종8 suites/184 PASS·0 FAIL 보고, 타입·workspace PASS. 초기 RTDN 테스트 가정 오류와 요약 없는 exit1 이력 보존. ChatGPT 독립 재실행/CI check 없음 |
| ChatGPT 판정 | **PASS — 비운영 단일 승인·PENDING·admin GET/PATCH 후보 구현만**. [재작업 검토 보고서](reports/RELEASE-004-PUBLIC-CAPACITY-12-REWORK-CHATGPT-REVIEW.md), [RESULT](reports/RELEASE-004-PUBLIC-CAPACITY-12-RESULT.md), [검증 JSON](reports/RELEASE-004-PUBLIC-CAPACITY-12-REWORK-VALIDATION.json) |
| 기능 시험 | 내부 500명·동시 승인·중복 방지·재시작 HOLD·generation fencing·500↔501↔500·409/403·감사 rollback·기존 paid/AI/RTDN 복구·비공개 공개 응답. 같은 writer의 두 HTTP facade 합성, 분산 멀티호스트 아님 |
| 미완료 P0 | 운영 관리자 RBAC·예산 승인자·기존 계정 migration/원장 보존·snapshot 최신성·앱 Play checkout 전 gate·08 전체 비용 선예약·Gateway 우회 차단·실 provider cap·500명 실제 부하 |
| 안전·HOLD | 명시적 `NODE_ENV=test`/mock 의존성 연결 외 OFF. 출시/운영 권한 없음; AAB 0/1, graph0/1, TASK-026/028·Track B HOLD |

## 보존 이력 — RELEASE-004-PUBLIC-CAPACITY-11 / PASS (운영 집계·읽기·합성 한정)

| 항목 | 결과 |
| --- | --- |
| 지시서 | [CAPACITY-11](tasks/RELEASE-004-PUBLIC-CAPACITY-11.md) — GPT-6.1 Sol / High 권장 |
| 상태 / 판정 | Codex `PARTIAL / REVIEW` → ChatGPT **PASS(안전한 조사/합성 범위)**. **LIVE_ADMIN_API_WRITE_NOT_TESTED / P0** |
| 기준 / 구현 | `8a368459c98d207a057bd19ae272c55c226715ee`, 제품 후보 `e040fe2240a8167e478e4b2b7ac23bcada154d6b` 보존. 테스트 fixture `1d631c4e95df4b917355ebc6b409610b13283540` |
| 검토한 원격 SHA | `1d323ca5e0a85685d0be2515f6f1c6c73b96a392`; 해당 diff는 보고서/fixture/CURRENT 문서에 한정 |
| 계정 집계 | Account 5개/비활성0/유효 세션0; Firebase 월 활성6. 공개 승인자/고유 사람/총 Auth UID = UNKNOWN |
| 판매·권리 집계 | 내부 5회권 grant 1건, 완료 차감0, 예약0, 미사용 유료 5회. 15/30회권 0. Play 실제 결제/입금·환불 대사 UNKNOWN |
| 실제 API | OpenAI 조직 월 $15 enforced UI, just-speak project cap 미설정 UI. Admin REST GET0/WRITE0, 격리 대상 미입증. Render/Firebase 읽기 일부 확인, WRITE0 |
| 합성 API | 로컬 loopback GET/PATCH 500→501→500 외 13 assertion PASS. 제품 관리자 API는 NOT_IMPLEMENTED |
| 비용·판단 | 500명·3회/월 정상 추정은 월16만원 가능하나 2~3배/유료권/실서비스 스트레스 공급 불확실. 실제 안전 승인수 UNKNOWN, 권고 월40만원·8개월320만원+유료권 충당 |
| 보고 | [RESULT](reports/RELEASE-004-PUBLIC-CAPACITY-11-RESULT.md) · [API EVIDENCE](reports/RELEASE-004-PUBLIC-CAPACITY-11-API-EVIDENCE.json) · [COUNT MATRIX](reports/RELEASE-004-PUBLIC-CAPACITY-11-COUNT-MATRIX.md) · [ChatGPT 검토](reports/RELEASE-004-PUBLIC-CAPACITY-11-CHATGPT-REVIEW.md) |
| 보존 / 후속 | 운영 변경·유료호출·결제·배포0, AAB_READY=false·PRODUCTION_NO_GO 및 HOLD 유지. CAPACITY-12만 READY, 공급자 live 한도/복구/부하 검증은 별도 P0 |

## 보존 이력 — RELEASE-004-PUBLIC-CAPACITY-10 / PASS (조사·설계 한정)

| 항목 | 현재 |
| --- | --- |
| **보존 작업 / 상태** | **RELEASE-004-PUBLIC-CAPACITY-10 / PASS (조사·설계 한정)** |
| 지시서 | [500명 운영 용량·투자금·대기열·증설 API 조사](tasks/RELEASE-004-PUBLIC-CAPACITY-10.md) |
| 모델·추론 | **GPT-6.1 Sol / High** (권장) |
| 기준 구현/브랜치 | 동기화 `0e9a02e007bab01b70926130077c7f8df197071c`, 제품 후보 `e040fe2240a8167e478e4b2b7ac23bcada154d6b` 보존 / `codex/isolated-learning-transfer` |
| 조사·합성증거 SHA | **`b760f81cfc83ee2d175bceb1c7429f13dc770ac6`**, 최종비용이연확장 **`dec71b175ff006b8338bbdc23d5045bc0c66ee69`**. 제품기능구현 아님 |
| 목적 | 공개 정원 **500명(내부 비공개)**, 월 무료3회, 활성 5·15·30회 비구독 상품; 500명 용량·월16만원 적정성·8개월 예비금·API 증설 가능 여부 확인 |
| 실행 범위 | 운영 비밀 제외 read-only 메타데이터·기존 코드 감사·모의 부하/합성 비용 계산·대기열 설계. 운영 DB 실조회·비밀/키 열람 금지 |
| 최우선 교정 | 09의 **1000명·월33회 구독** 전제 폐기. subscription inactive, 5/15/30회 횟수권만 유효 |
| 결과 | **PARTIAL/NO_GO**. 무료 정상기초 월9.3~10.6만원 추정,2x·환율1600은18.1만원. 월16만원으로무료·유료공급보장불가 |
| 권고 | 안전월투입 약40만원,8개월320만원＋미사용권제공충당. 서버일$6/월$150·project$165·org앱배분$180 계획만,실설정변경0 |
| 용량 증거 | disk표시 Account2.2MB/Gateway0.6MB·각1GB. 합성19assert·240금융시나리오 검증. 제품/Linux/복구/실부하 용량 PASS 아님 |
| P0 | PUBLIC credit-packs/단일admission·기존paid/checkout race,운영공통비용·FFmpeg/count/HOLD/알림,실요금·quality총량/복구 미검증 |
| 보고 | [RESULT](reports/RELEASE-004-PUBLIC-CAPACITY-10-RESULT.md) · [COSTS](reports/RELEASE-004-PUBLIC-CAPACITY-10-COSTS.json) · [API MATRIX](reports/RELEASE-004-PUBLIC-CAPACITY-10-API-MATRIX.md) · [WAITLIST](reports/RELEASE-004-PUBLIC-CAPACITY-10-WAITLIST-DESIGN.md) |
| ChatGPT 검토 | **PASS (조사/합성 한정)**, 검토 대상 `d85f56495c3201f6e0c1f554b22d8db2824ee16b`. [근거·잔여 P0](reports/RELEASE-004-PUBLIC-CAPACITY-10-CHATGPT-REVIEW.md). 비용계산·공식 API 대조; 실용량/영속예산/동시부하/상품 전환은 아직 FAILED/UNKNOWN |
| 종료 | ChatGPT가 조사 산출물만 PASS로 종결. 500명 실처리/공개 출시 인증 아님. 신규 TASK 자동 발행·착수 금지 |
| 출시/보존 | **PRODUCTION_NO_GO, AAB_READY=false**, signed AAB0/1·graph0/1, TASK-026/028·Track B HOLD, 07/08 미배포 및 조직 월$15 유지. 운영·실결제·AI·Play·빌드·배포0 |

## 보존 이력 — RELEASE-004-PUBLIC-OPS-VERIFY-09 / REVIEW

| 항목 | 현재 |
|---|---|
| **현재 작업 / 상태** | **RELEASE-004-PUBLIC-OPS-VERIFY-09 / REVIEW** |
| 지시 | 사용자 직접09 지시. 모델 GPT-6.1 Sol / High. 임의 후속 TASK 발행 없음 |
| 기준 후보 / 보고 | `e040fe2240a8167e478e4b2b7ac23bcada154d6b` / `820bf4ea164bd59bcb7d6ae3274602cca0f28285`, 보존 |
| 실제 OpenAI | 조직 enforced 월$15·80/100% 경고 확인. just-speak 프로젝트 cap 없음(FAILED). 활성키1·폐기 로컬키1 동일project, 실제 Render key 매핑 UNKNOWN |
| 실제 Render | Account4e1b54c/Gateway2c7e5c9 live,각instance1·/var/data1GB. 후보 미배포·공통 비용cap/Gateway 차단 미적용. env값·DB상태 UNKNOWN |
| 결과 | **PARTIAL / PRODUCTION_NO_GO**. 운영 계약 및 통합 P0 미종료 |
| 비용 권고 | 초기1000코호트 서버일$20/월$300·project$330·8개월600만원 계획안. 현재org$15 유지, 실제 설정 변경0 |
| 검증 | 문서·공개 compiled source 대조·비용24행/예비금 산술·workspace:check·JSON/민감정보/diff 검사. 기존301시험 재실행 없음 |
| 보고서 | [RESULT](reports/RELEASE-004-PUBLIC-OPS-VERIFY-09-RESULT.md) · [COSTS](reports/RELEASE-004-PUBLIC-OPS-VERIFY-09-COSTS.json) |
| 최소 후속1건 | 기존08 후보의 FFmpeg/count/영속budget/매기동HOLD/수동재개/알림 통합·비운영 인수검증. 자동 착수 안 함 |
| 보호/검토 | 실제 키/DB·운영변경·유료호출·결제·배포·Play·새빌드0. AAB_READY=false·signed AAB0/1·graph0/1·TASK-026/028/Track B HOLD. ChatGPT 검토 대기 |
| 종료 | 일반 push 및 remote SHA 대조 뒤 중단 |

## 보존 이력 — 08 후속 최소 구조 REVIEW

| 항목 | 현재 |
|---|---|
| **현재 작업 / 상태** | **RELEASE-004-PUBLIC-COST-CLOSURE-08 후속 최소 구조 / REVIEW** |
| 지시 | 사용자 채팅의08 PARTIAL 검토·실용적 최소 비용 방어1–7항. 새 TASK 발행 없음 |
| 구현 / SHA | `codex/public-cost-minimal-08` / **`e040fe2240a8167e478e4b2b7ac23bcada154d6b`**, 일반 push/원격 일치 확인 |
| 권장 구조 | 전용 OpenAI project hard limit + 단일 AI 계정 서버 + 영속 예산 + 재시작/복구 HOLD·수동 재개. 실제 대체 통제 입증 전 witness/기존 guard 유지 |
| 판정 | **PARTIAL / PUBLIC_COST_CLOSURE=false / PRODUCTION_NO_GO**. 공식 provider hard limit은 지연 초과 가능; 실제 설정 UNKNOWN |
| 구현 진전 | 공식 input-token counter 후보18시험, 서버 패키징 검증 경로/Node 표기/구 Gateway exit1 기대 수정. FFmpeg 설계·최소 P0 기준 문서화, runtime 자동 연결 없음 |
| 검증 | 고유301 PASS(회귀295+패키징6),17suites,TypeScript694파일 진단0. 중간 Windows native0xC0000409 기록 보존, 분할 최종 JSON만 집계. target Linux/Node24.22.1 배포 미검증 |
| 최우선 P0 | 실제 project enforcement·키/소비자 격리·단일writer 운영 계약 증거. 이후 FFmpeg·Terra 실제 계수 계약·기동 HOLD/복구를 통합 검증해야 witness 대체 가능 |
| 상품/자료 | 무료3/유료총33·월12,900원·구 Gateway 독립 AI 차단·개인정보/DB/결제 보존 유지. 실제 settings/판매 활성화 변경0 |
| 보고서 | [MINIMUM RESULT](reports/RELEASE-004-PUBLIC-COST-CLOSURE-08-MINIMUM-RESULT.md) · [VALIDATION](reports/RELEASE-004-PUBLIC-COST-CLOSURE-08-MINIMUM-VALIDATION.json) · [후보 최소 설계](https://github.com/guinevere-dk/just-speak/blob/e040fe2240a8167e478e4b2b7ac23bcada154d6b/docs/PUBLIC_COST_MINIMUM.md) |
| ChatGPT 검토 | 대기. Codex 자체 PASS 처리 없음 |
| 보호/HOLD | 기존08·앱/키/DB/QA 증거 보존. 실제 AI(계수 포함)·결제·배포·Play·모바일 빌드0. AAB_READY=false·signed AAB0/1·graph0/1·TASK-026/028/Track B HOLD |
| 종료 | REVIEW 일반 push·원격 SHA 확인 후 중단. 다음 TASK 없음 |

## 보존 이력 — 08 최초 PARTIAL / REVIEW

| 항목 | 현재 |
|---|---|
| **현재 작업 / 상태** | **RELEASE-004-PUBLIC-COST-CLOSURE-08 / REVIEW** |
| 지시서 | 사용자 채팅의08 직접 지시1–7항. 원격5b12ee6의07 REVIEW를 보존하고 별도 후보에서 수행. 새 TASK 자동 발행 없음 |
| 구현 후보 / SHA | `codex/public-cost-closure-08` / **`4bd798f48c12eb11618cd30eef4a89793f208796`** |
| 결과 | **PARTIAL / PUBLIC_COST_CLOSURE=false / PRODUCTION_NO_GO**. Gateway live 차단·PUBLIC 필수 예산·서버 측 비용 상한·독립 head 대조·가입 속도 제한 후보 |
| 검증 | 고유277 PASS,15 suites,TypeScript689파일 진단0. 배포 패키징6건은 child build 가드에 막혀 별도 BLOCKED/미검증 |
| 남은 최우선 P0 | 독립된 단일 예산 witness의 운영 구현·내구성/직렬화 미입증. 전체 요청 token counter와 M4A decoder도 없음. 기본 PUBLIC 실행기는 키/DB 접근 전 차단 |
| 운영 관측 | Render 두 live SHA/진입점 재조회, 자동배포off. 08 미배포. 실제 env·키 공유·billing mode·Play 가격 UNKNOWN |
| 상품 | 무료3/유료총33·월12,900원 기준. PUBLIC 횟수권/테스트 구매 충돌 거부, 판매명시0. 기존 구매 DB 보존·전환 자동화 없음 |
| 보고서 | [RESULT](reports/RELEASE-004-PUBLIC-COST-CLOSURE-08-RESULT.md) · [ROUTES](reports/RELEASE-004-PUBLIC-COST-CLOSURE-08-ROUTES.md) · [VALIDATION](reports/RELEASE-004-PUBLIC-COST-CLOSURE-08-VALIDATION.json) |
| ChatGPT 검토 | 대기. Codex 자체 PASS 없음 |
| 보호 / HOLD | 원본 앱88·runner·서버·07 후보·QA APK/키/증거 보존. 유료AI·실결제·운영DB/키 직접접근·빌드·서명·설치·배포0. AAB_READY=false, signed AAB0/1·graph0/1, TASK-026/028·Track B HOLD |
| 종료 | 일반 push 및 remote SHA 확인 후 중단. 다음 TASK 시작 안 함 |

## 보존 이력 — PUBLIC-OPS-GATE-07 REVIEW

| 항목 | 현재 |
|---|---|
| **현재 작업 / 상태** | **RELEASE-004-PUBLIC-OPS-GATE-07 / REVIEW** |
| 지시서 | 2026-11-08 사용자 채팅의 PUBLIC-OPS-GATE-07 1–7항 직접 지시. 원격 기준27849da에는 QA06 PASS만 있었으며 별도 READY/TASK를 임의 발행하지 않음 |
| 모델 / 추론 | 사용자 요청 GPT-6 Astra / xhigh. 별도 모델 전환·하위 에이전트 없음 |
| 구현 후보 / SHA | `codex/public-ops-gate-07` / **`16fe37c423b44660510275ff342153cff76240be`**, 일반 push 및 remote SHA 일치 확인 |
| 결과 | **PRODUCTION_NO_GO**. 일·월 liability cap/공유 동시성/중단·복구 후보 구현. 13 suites **196 PASS**, TypeScript685파일 진단0. 운영 적용 아님 |
| 운영 확인 | Play Alpha87 테스터 제공, Firebase verory/Blaze/Google·email 로그인/MAU4, Render2서비스 과거 live SHA·readiness200. 실제 env/공식청구/DB용량 UNKNOWN |
| 최우선 P0 | 모든 운영 AI 경로의 금액 cap·실제 음성/토큰 비용 상한 미입증. billing mode/재가입/RTDN·미정산/삭제·복구·실제 경보도 남음 |
| 비용 | 명시적 가정48개 시나리오/8개월 예비금 제출. 실제 청구액·운영 용량 보증 아님 |
| 보고서 | [RESULT](reports/RELEASE-004-PUBLIC-OPS-GATE-07-RESULT.md) · [COSTS](reports/RELEASE-004-PUBLIC-OPS-GATE-07-COSTS.md) · [OPERATIONS](reports/RELEASE-004-PUBLIC-OPS-GATE-07-OPERATIONS.md) · [VALIDATION](reports/RELEASE-004-PUBLIC-OPS-GATE-07-VALIDATION.json) · [Render 증거](reports/RELEASE-004-PUBLIC-OPS-GATE-07-RENDER.json) |
| ChatGPT 검토 | 대기. Codex 최종 PASS 처리 안 함 |
| 보호 / HOLD | 원본 앱88·runner·서버·기존 QA APK/키/증거 보존. 새 빌드·서명·설치·CI·유료AI·실결제·운영DB 직접접근·배포0. AAB_READY=false, graph0/1·signed AAB0/1, TASK-026/028·Track B HOLD |
| 종료 | REVIEW 제출 후 중단. 다음 TASK 자동 시작·발행 없음 |

## 보존 이력 — QA06 PASS (2026-11-07)

| 항목 | 현재 |
|---|---|
| **현재 작업 / 상태** | **RELEASE-004-QA-AUTONOMOUS-06 / PASS — QA_APK_READY, 새 READY 없음** |
| 지시서 | [QA06 PASS / 보존 이력](tasks/RELEASE-004-QA-AUTONOMOUS-06.md). 시도3 사용 권한은 작업 PASS로 종료, 자동 재실행 금지 |
| 모델 / 추론 | GPT-6 Astra / 사용자 지정 XHigh. 별도 추론 ID 미노출, 하위 모델/에이전트0 |
| 동기화 기준 | 이번 ChatGPT PASS 변경 전 Codex REVIEW 원격 `9b8097f3065ec8b44fd556492c7624e848360b3e`; PASS 커밋 이후 원격 확인 및 clean/ff-only 유지 |
| 구현 브랜치 / SHA | `codex/isolated-learning-transfer` / **`b014e93d91cd65c145c8dd0b02df938d92597a26`** |
| **결과** | **PASS / QA_APK_READY=true** (동결 앱88 기반 독립 QA Debug APK 빌드·산출물 증거 확인). **실기기·기능 E2E·출시 PASS 아님** |
| 실제 실행 | QA06 **2/3 사용**: 시도1 이전 예산 중단 보존, 시도2 이번 성공, 시도3 미사용. QA05 1/1 별도 보존 |
| 빌드/시간 | BUILD SUCCESSFUL in8m50s,185 tasks(157 executed/28 up-to-date). 시도2 stopwatch538.4855339초, 전체778.426189초 |
| APK | `C:/b/q06-99bc944/android/app/build/outputs/apk/qaDebug/app-qaDebug.apk`, **59,689,501bytes** |
| APK SHA256 | **`6c6a5d9689bb42dfa726dc116c58f4048dffc5ac6ed4c5bbea68416163cbc7f6`** |
| 신원/서명 | **com.justspeak.app.qa / 1.1.9.qa / 88 / My OPIc QA 88**, debuggable. apksigner 성공, 기존 QA06 임시 cert 일치 |
| JS/native | Hermes bundle3,000,916bytes/HBC magic 확인, arm64-v8a만·native17개. Play/실기기 성공을 뜻하지 않음 |
| 수신/저장 | 누적 host delta **5,882,630,992bytes / 8GiB**. root5,461,517,385bytes·별도 증거약22.5MB /10GiB 이내. Gradle 전용 수신 UNKNOWN |
| 종료/로그 | 주 graph marker 관측, Job 종료 후 자손0. 이번 stdout/stderr 직접 파일 기록·hash 보존, 첫 취소 receipt/로그 immutable |
| 검증 | REWORK gate/순서/변조/예산/종료/stream26 PASS, Groovy24 PASS, 실제 APK 독립 검증 PASS, workspace/diff PASS |
| 보존 | QA06 source464hash·첫 증거7hash·QA06 key hash/fingerprint·QA05 증거 및 keymetadata 전후 일치. 삭제0 |
| 한계 | 기기/ADB/설치/실행0, 기능 E2E·실로그인/AI/Billing/Play Integrity NOT_RUN. 공유 Windows의 OS guest/egress/FS 차단·hard quota 주장 없음 |
| 권장 후속 / 상태 | **미승인·미실행**: Galaxy Flip5에 별도 `.qa` 패키지 신규 설치, 오프라인 진입/기본 UI/저장/재실행 비파괴 QA. 기존 앱·개인 데이터 보존. 새 TASK 없음 |
| **AAB_READY / 출시** | **false / PRODUCTION_NO_GO** |
| 기존 별도 승인 | SELECTION-04 release graph **0/1**, signed Play AAB **0/1** 미소진 |
| 앱88 | `0e632c59d775e072936044d5dce247ae74fb8cc2` |
| frozen runner / 서버 | `b48b187cc959e177dea71d8363c3daacdee7bfad` / `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` |
| 금지 / HOLD | Play·Render·운영 DB·실결제·유료 AI·CI0. TASK-026/028 및 Track B HOLD |
| 결과/검증 | [REWORK RESULT](reports/RELEASE-004-QA-AUTONOMOUS-06-REWORK-RESULT.md) · [VALIDATION](reports/RELEASE-004-QA-AUTONOMOUS-06-REWORK-VALIDATION.json) · [ChatGPT PASS 검토](reports/RELEASE-004-QA-AUTONOMOUS-06-CHATGPT-PASS-REVIEW.md) |
| ChatGPT 검토 | **PASS / QA_APK_READY 범위 한정**. 구현 `b014e93d91cd65c145c8dd0b02df938d92597a26`, 증거 일치·관련 코드 리뷰. 이 세션에서 Windows APK 원본 직접 해시 재검사는 못 함. AAB_READY=false / PRODUCTION_NO_GO |

## 2026-11-07 ChatGPT QA06 최종 검토 — PASS / QA_APK_READY (현재 상태)

[ChatGPT PASS 보고서](reports/RELEASE-004-QA-AUTONOMOUS-06-CHATGPT-PASS-REVIEW.md)가 구현 `b014e93d91cd65c145c8dd0b02df938d92597a26`의 QA-only 실행기와 `verify_apk.py`, 제출된 REWORK RESULT/VALIDATION을 검토했다. 실제 QA Gradle 시도2 exit0와 주 graph marker, APK package/version88/QA 디버그 인증서/내장 Hermes/ARM64 검사 결과가 일치하므로 **QA Debug APK 생성 및 산출물 검증 TASK를 PASS**로 마감한다. APK SHA256은 `6c6a5d9689bb42dfa726dc116c58f4048dffc5ac6ed4c5bbea68416163cbc7f6`, 크기는59,689,501bytes다. 이 ChatGPT 세션은 Windows 로컬 APK 원본에 접근할 수 없어 바이너리 hash를 독립 재계산하지 않았음을 명시한다.

QA06 Gradle **2/3 사용**으로 종료, 시도3 자동 호출 없음. **QA_APK_READY=true / AAB_READY=false / PRODUCTION_NO_GO**. 별도 graph0/1·signed AAB0/1, TASK-026/028·Track B HOLD, 원본 앱88·서버·runner/기존 사용자 자료 보존. 실기기 설치/기능 E2E·Google 로그인·실 AI·실 Billing은 NOT_RUN. 다음 TASK 미발행이며 사용자 지시 전까지 다음 기기/서명/배포 단계로 진행하지 않는다.

## 보존 이력 — QA06 Codex REVIEW

## 2026-11-07 QA06 REWORK 실행 종료 — REVIEW / QA_APK_READY

첫 중단 receipt/marker hash와 정확한 상태에만 재개 예외를 적용하고 누적8GiB gate 및 취소 후 보존되는 stream 로그를 구현했다. 비Gradle26+Groovy24시험 후 같은 QA06 root/cache/key를 검증해 시도2를 한 번 실행했다. 주 앱 graph marker, JS/Hermes 및 ARM64 native build, APK packaging 모두 성공했고 실제 APK package/version/cert/bundle/ABI를 독립 검증했다.

QA06 전체2/3 사용, 시도3 미사용으로 종료한다. 이전 시도1의2,269,203,209bytes/239.9406551초를 그대로 누적했으며 전체5,882,630,992bytes/778.426189초다. 자손0, 원본/과거 증거 보존, 삭제·기기·Play/Render 접근0. AAB_READY=false/PRODUCTION_NO_GO·별도 graph0/1·signed AAB0/1·모든 HOLD 유지. 아래 승인/REWORK 절은 보존 이력이며 현재 재실행 지시가 아니다.

## 2026-11-07 ChatGPT QA06 검토 — REWORK / 사용자 수신 8GiB 상향 승인 (보존 이력)

[ChatGPT 검토 보고서](reports/RELEASE-004-QA-AUTONOMOUS-06-CHATGPT-REVIEW.md)는 기존 실행을 **수신 관측 한도에 의한 안전 중단**으로 확인한다. 첫 Gradle에서 호스트 전체 IP 수신2,269,203,209bytes(Gradle 전용 UNKNOWN), 예산2GiB 초과121,719,561bytes로 취소했으며, storage는 1,650,062,034bytes로 10GiB 한도 이내였다. 앱 QA APK/주 graph marker 모두 미확인, 첫 시도 receipt·Job 자손0·원본 증거는 보존한다.

사용자는 같은 QA 빌드를 **수신 누적 8GiB(8,589,934,592bytes)** 아래에서 **남은 시도2/3 최대2회** 이어가는 조건을 승인했다. [QA-AUTONOMOUS-06 REWORK](tasks/RELEASE-004-QA-AUTONOMOUS-06.md)는 기존 2GiB 하드코딩과 abort/failure 재개 차단을 엄격한 예외 조건으로 수정하고, 누적 첫 시도 통신/시간을 유지하고, 실패 stdout/stderr 증거 수집을 보강하라고 지시한다. 기존 1/3 기록을 0으로 초기화하지 않는다. 호출당30분·합산60분(기존239.9406551초 포함), QA root storage10GiB·유료0·안전한 종료 관문 유지.

코덱스는 이전 QA06 staging `C:/b/q06-99bc944`·Key/receipt/cache/hash를 대조한 뒤에만 재사용 가능하고, QA05 증거는 그대로 보존한다. QA-only helper와 staging patch만 수정한다. 원본 앱88/frozen runner/server, 실제 키/Firebase/DB/녹음·기기/ADB·Play/Render·실거래·유료 AI 불변. 별도 SELECTION-04 release graph0/1 및 signed Play AAB0/1 미소진, TASK-026/028·Track B HOLD, **AAB_READY=false / PRODUCTION_NO_GO**.

## 보존 이력 — QA06 최초 REVIEW

## 2026-11-07 QA-AUTONOMOUS-06 실행 결과 — REVIEW

QA05 guard 오류를 새 QA-only 구현에서 수정하고 실제 Groovy closure/model-double24개 시험을 통과했다. 새 root에 source464/public dependency28,968파일을 준비하고 신규 QA key로 assembleQaDebug1회 실행했다. Expo/앱 구성 단계까지 진행했으나 호스트 전체 수신 관측치2,269,203,209bytes에서 NETWORK_RECEIVE_GOAL에 따라 Job을 취소했다. 자손0, APK없음, main graph marker 미관측이다.

QA06은1/3회 사용했지만 누적 수신 목표를 넘겨 추가 호출을 중단했다. 실제 Gradle 전용 다운로드량을 host counter와 동일시하지 않는다. QA05 증거/키metadata 및 frozen source/runner/server 보존, 기존 graph0/1·signed AAB0/1·모든 HOLD 유지. 아래 READY는 보존 이력이며 재실행 지시가 아니다.

## 2026-11-07 사용자 승인 — QA-AUTONOMOUS-06 단일 READY

사용자는 기존 QA-STANDALONE-05의 새 guard 오류로 실패한 뒤, **GPT-6 Astra / XHigh**에게 QA APK 복구 방법을 자율적으로 찾게 하는 방식과 **신규 QA 전용 Gradle 최대 3회**를 승인했다. [QA-AUTONOMOUS-06](tasks/RELEASE-004-QA-AUTONOMOUS-06.md)만 다음 실행 대상이다. QA05의 아직 수행되지 않은 비Gradle REWORK는 이관·비활성화했으며, 실패1/1 기록/공간/임시키/증거는 보존한다. QA06 신규 Gradle **0/3**, staging·소스 패치·APK **아직 없음**.

원본 앱88·frozen signing runner·서버 후보, 기존 서명/Play·운영/DB·기기·녹음·캐시·HOLD 불변. 공유 Windows 호스트가 guest 격리나 hard quota를 제공하지 않는 잔여 위험을 인정한 **독립 QA Debug 작업**만 허용한다. 그래프 전용 승인0/1 및 정식 AAB build+sign0/1을 이 작업으로 소비하지 않는다. **AAB_READY=false / PRODUCTION_NO_GO** 유지. Gradle 실패를 포함 호출당 1회로 계산하고 3회 이후 재시도 승인 없이 금지한다. 성공하면 APK package/version/JS-Hermes/ABI/임시키 서명을 증명해 REVIEW로 보고하고 자동 출시·기기 설치 없이 종료한다.

## 2026-11-07 ChatGPT QA-STANDALONE-05 검토 / REWORK (보존 이력 / 비활성)

[ChatGPT 검토](reports/RELEASE-004-QA-STANDALONE-05-CHATGPT-REVIEW.md): 구현 `1e1da7f2e68f07b7462030c11e7095816e620006`의 **신규 QA guard에서 주 앱 Android root 여부 확인 전에 `:app`을 조회**해 Expo included build (`:expo-gradle-plugin`)에서 fail했다. 실패 원인이 일치하고 재시도하지 않은 사실은 인정하되, 앱 APK/JS/Hermes/native/서명 검증은 불가하므로 결과는 **REWORK / BLOCKED_QA_GUARD_INCLUDED_BUILD_SCOPE**다. 기존 QA Gradle1/1 사용 완료, 새 QA 빌드는 별도 사용자 명시 승인 필수.

[QA-STANDALONE-05 REWORK](tasks/RELEASE-004-QA-STANDALONE-05.md) 범위는 `qa-guard.init.gradle`의 **canonical staging Android root first** 처리, Expo/RN included-build no-app 조회, main app missing fail-closed, mixed-task/JS bundle 결함 회귀, runner main-graph accepted marker 필수 검증, 비Gradle 테스트와 REVIEW 보고다. 실패 staging `C:/b/q05-cc494fc`·키/로그/영수증 보존. Gradle/다운로드/CI/새 stage/키/기기/Play/Render/운영/유료 기능0, canonical app88·frozen runner·서버 불변. 기존 SELECTION-04 release graph0/1, signed AAB build+sign0/1 및 TASK-026/028·Track B HOLD, AAB_READY=false / PRODUCTION_NO_GO 유지.

## 2026-11-07 QA-STANDALONE-05 실행 종료 — REVIEW

별도 `.qa` 패키지/내장 JS용 staging과 임시 Debug key를 준비한 뒤 `:app:assembleQaDebug`를 한 번 호출했다. 신규 QA init guard가 `:expo-gradle-plugin` 포함 빌드에서도 `:app`을 조회한 구현 오류로 APK 생성 전에 exit1 종료했다. 추가 실행이나 실패 후 패치 적용은 하지 않았다. 관측 한도 초과/monitor 실패가 원인이 아니며 Job 종료 후 자손0을 확인했다.

static5시험과 실제 정상 도구 version probe는 통과했지만 포함 빌드 lifecycle을 검증하지 못했다. APK 신원/서명/JS/Hermes/ABI 검증은 NOT_RUN_NO_APK다. 가장 작은 다음 변경은 primary Android root에만 QA guard를 바인딩하는 수정과 포함 빌드 회귀 시험이며 새 빌드 승인이 필요하다. QA1/1 사용, 기존 graph0/1·signed AAB0/1 및 모든 HOLD 보존. 상세 명령·hash·측정 한계·정확한 오류는 RESULT를 따른다.

아래 READY/승인 대기 절은 보존 이력이며 현재 재실행 지시가 아니다.

## 2026-11-07 QA-STANDALONE-05 사용자 승인 / READY

사용자는 2026-11-07 [QA-STANDALONE-05 DRAFT](tasks/RELEASE-004-QA-STANDALONE-05-DRAFT.md)에 기재된 **공유 Windows 개발 호스트의 Gradle plugin 잔여 파일 접근 위험**과 별도 QA package/debug key/공식 공개 의존성 다운로드·JS 포함 독립 APK **빌드 최대 1회**를 명시 승인했다. 신규 [QA-STANDALONE-05 READY](tasks/RELEASE-004-QA-STANDALONE-05.md)만 Codex가 실행한다. 준비 완료 전에도 Gradle 호출0이어야 하며, 호출 실패 시 재시도 없이 REPORT REVIEW로 종료한다. 30분/2GiB 수신/10GiB 저장은 환경에서 강제 quota가 아닌 관측·중단 목표, 추가 유료 비용0.

승인 대상은 실기기 설치·업데이트, production Play AAB, release graph 실행, 운영 Firebase·비밀키, Play/Render/DB/유료 AI/결제를 포함하지 않는다. 기존 **SELECTION-04 graph0/1** 및 **정식 AAB build+sign0/1** 미소진 유지, `AAB_READY=false / PRODUCTION_NO_GO`, TASK-026/028와 Track B HOLD. APK가 나와도 앱 핵심 로그인/AI/구매 기능과 기존 설치본 업데이트는 별도 QA로 남는다.

## 2026-11-07 ChatGPT SELECTION-04 검토 / QA-STANDALONE-05 승인 대기

ChatGPT가 [SELECTION-04 RESULT](reports/RELEASE-004-LOCAL-AAB88-SELECTION-04-RESULT.md)를 검토한 판정은 **PASS(승인된 사전 중단의 타당성 한정)**이다. Windows 공유 호스트에서 별도 guest·파일/통신 차단·hard quota 입증이 없었으므로 Gradle 전에 중단한 결정은 정확했다. 이는 실제 release dependency graph 확보의 PASS나 AAB 빌드 준비 완료가 아니다. graph 0/1, signed AAB build+sign 0/1 둘 다 미소진, AAB_READY=false / PRODUCTION_NO_GO 유지.

반복 격리 사전 점검보다 사용자가 직접 검토할 수 있는 **JS bundle 내장 standalone QA Debug APK**가 출시 QA 진행에 더 도움이 된다고 판단한다. [TASK-017](reports/TASK-017-RESULT.md)의 devLocal APK는 JS가 없어 Metro 연결이 필요했고 로그인/AI/결제가 꺼져 있었다. [QA-STANDALONE-05 DRAFT](tasks/RELEASE-004-QA-STANDALONE-05-DRAFT.md)는 별도 패키지 `com.justspeak.app.qa`와 임시 Debug 키를 쓰며 기기 설치/Play/실 AAB는 배제한다. 그러나 공유 Windows 호스트에서 Gradle 플러그인의 개인파일 접근을 OS가 막아주지는 못한다. **이전 guest-only 승인보다 권한이 넓어지므로 사용자 명시 승인 전 READY/실행 불가.**

앱88·frozen runner·기존 캐시·키/Firebase·사용자 설치본/녹음·Render·DB·Play 불변, TASK-026/028·Track B HOLD. QA 후보 성공은 Play 서명 AAB/Google 로그인·AI·Billing·실기기/업데이트 검증을 대체하지 않는다. [ChatGPT 검토 보고서](reports/RELEASE-004-LOCAL-AAB88-SELECTION-04-CHATGPT-REVIEW.md).

## 2026-11-07 SELECTION-04 실행 전 중단 — REVIEW

현재 도구는 사용자 canonical workspace에 접근하는 공유 Windows 호스트다. 명령 검색상 docker/podman/nerdctl/vmrun/VBoxManage/Get-VM/WindowsSandbox는 발견되지 않았고 wsl.exe --status1회는 exit4294967295로 실패했다. 전체 설치 부재나 WSL 실패 원인을 단정하지 않는다. 검증 가능한 별도 guest/mount·OS egress·hard 누적 quota를 확보하지 못했으므로 첫 관문에서 STOP했다. 단순 폴더/환경변수 삭제나 과거 hosted 잔여 위험 예외로 대체하지 않았다.

새 Gradle/CI/다운로드/guest 부팅/source stage/서명0이다. 이번 graph0/1 및 기존 AAB0/1은 미소진, AAB_READY=false/PRODUCTION_NO_GO·모든 HOLD 유지. 실제 graph/실행오류를 만들지 않았고 새 코드·fixture도 없다. 원본·기존4파일 root/캐시/키·자료는 보존한다. 실제 OS 정책 증거를 재개 조건으로 보고하고 REVIEW 일반 push/원격SHA 확인 후 다음 TASK 없이 중단한다.

## 보존 이력 — SELECTION-04 READY 당시

## 2026-11-07 SELECTION-04 사용자 승인 / READY

사용자가 2026-11-07 [SELECTION-04 READY](tasks/RELEASE-004-LOCAL-AAB88-SELECTION-04.md)의 **실제 release dependency graph-only Gradle 최대 1회**를 별도로 승인했다. Gradle 중 network 전면 금지 정책은 이번 **비밀/사용자 파일이 없는 일회용 OS 격리 guest에서 공인 저장소 allowlist 통신만** 예외로 허용한다. 별도 guest/도구·플러그인 무결성/OS egress와 filesystem/상한(30분/2GiB/10GiB/과금0)을 실제 입증하지 못하면 Gradle 호출0/STOP. 새 CI·bundle/assemble/AAB/서명/Play·Render·개인 데이터 접근 금지. AAB 기존 승인0/1 미소진, AAB_READY=false / PRODUCTION_NO_GO, TASK-026/028·Track B HOLD.
