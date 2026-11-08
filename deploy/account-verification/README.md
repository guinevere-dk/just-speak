# VERORY account verification artifact

Reviewable local artifact; NOT a deployed or approved cloud service. The default
Blueprint opt-in is 0 and cannot start a listener. No source secrets are included.

Build: `node scripts/buildBetaGateway.cjs --profile account-verification`.
After creation approval and immutable artifact publication, create ONLY the new
service `just-speak-account-verification`, Singapore, one 0.5c-512mb instance,
1 GB disk at /var/data, automatic deploy and previews off. Do not select an
existing service or use the LIVE gateway Blueprint.

1. Run `npm ci --omit=dev --omit=optional --ignore-scripts --no-audit --no-fund`
   then `node check.cjs` under Node 24.22.1. The check hashes every payload file
   and opens only an in-memory SQLite database. Never npm rebuild dependencies.
2. Review `.env.example`. Set the new platform service ID and HTTPS origin.
   Provision bootstrap only after explicit authorization and secure placement of
   the existing approved Play Integrity credential. No OPENAI_API_KEY is allowed.
   Bootstrap exposes health, readiness and licensed Play installation bootstrap;
   all account, purchase, RTDN and AI routes remain closed.
3. Enroll at most two approved verified Firebase identities and exactly one
   approved installation (Flip5). Persist SHA-256(JSON.stringify([issuer, uid]))
   and SHA-256(verified installation sessionId), not emails, bearer tokens,
   passwords, device serials or raw IDs. Existing LIVE install tokens cannot be
   copied to this independent gateway. Enrollment requires a separately prepared
   client and approved Firebase/Play bootstrap; neither is claimed complete.
4. With the dedicated Publisher and RTDN grants approved, configure billing-only.
   The default reader accepts only private regular single-link files. Render's
   managed Secret Files instead use root-owned read-only symlink projections.
   For this host only, set VERORY_RENDER_SECRET_STAGING_AUTHORIZED=1 and the
   exact three /var/data/verory-account-verification/secrets paths shown in
   .env.example. The adapter verifies the kernel read-only mount, root ownership,
   trusted version-directory paths, source permissions and four distinct
   principals before copying into service-owned 0700/0600 regular files. It
   never replaces an existing key, follows an arbitrary link or repairs unsafe
   existing permissions. Keep this opt-in off in bootstrap. No values are logged. Firebase auth, Integrity, Publisher and OIDC
   push identities must be distinct. Reuse the approved auth-verifier credential;
   Publisher has one explicitly approved key, push has no JSON private key.
   The subscription encryption file contains a stable random 32-byte lower-case
   hex key. Generate only after approval; preserve it across all restarts.
5. Billing mounts the approved product/base-plan only. Server Publisher reads
   are authoritative, RTDN validates Google OIDC + exact audience/email, and ACK
   retries re-query Play once per minute only for a durably delivered same order.
   No token, record, audio or credential contents may be logged. Do not run a
   purchase, activate a base plan, change testers or upload personal recordings.
6. Private data is isolated at /var/data/verory-account-verification (0700)
   with 0600 SQLite/WAL/SHM files. Never chmod/replace existing data to make a
   failing preflight pass. Host permission checks, secret identity/permission
   checks, external Publisher/OIDC and restart durability are STILL UNVERIFIED.
7. AI remains unavailable in bootstrap and billing-only. The ai-approved phase
   also requires separate explicit paid-call/data authorization, the existing
   model/prompt policy, approved live key, a DIFFERENT stable result-encryption
   key, explicit TTL <=24h and a reviewed deletion/retention procedure. A TTL
   prevents receipt reads after expiry; it is not physical deletion of SQLite,
   WAL or snapshots. Do not promote to AI until those decisions are complete.

Runtime: `umask 077 && exec node app/src/server/runAccountVerification.js`.
Health=/health, readiness=/readiness. Configuration failure starts no listener.
On shutdown drain requests before closing stores; on a readiness failure reject
account/purchase/RTDN/AI requests. Rollback stops only this new service; preserve
its disk and keys. Existing LIVE service, Play sales, phone data and backup files
are outside this artifact's deployment operation.

## 선택적 AI 신고 접수 준비 (2026-10-17)

AI 결과 신고는 품질 연구/UX 분석과 별개인 사용자 요청이다. 기본값은 비활성이고 실제 서비스·권한·키·설정을 생성하지 않는다. 준비된 별도 검증 서버에서만 VERORY_AI_REPORTS_ENABLED=1, 별도 VERORY_AI_REPORT_KEY_FILE, 명시 보관기간 VERORY_AI_REPORT_TTL_MS(1~90일 상당 밀리초, 상한7776000000)를 설정할 수 있다. AI 실행/구독을 자동 활성화하지 않는다. 키 경로/내용은 기존 인증·구독·결과 키와 분리하고 배포 전에 국외 처리·신고 고지와 실제 보관/정기 정리·운영자 검토·지원/백업 범위를 확정한다.

프로필 서비스 구성의 aiReportsEnabled도 명시적으로 켜야 한다. 승인된 전용 검증 앱은 정확한 전용 서버 origin과 native verification 플래그가 모두 맞을 때 신고만 켤 수 있다. 기존 LIVE/debug/다른 origin의 연결 검증에서는 차단하며 AI 실행·결제·삭제 요청 제한은 유지한다. 앱은 사용자가 선택한 사유와 별도로 포함을 선택한 표시 결과 발췌(최대2000자)만 인증된 POST /api/v1/account/ai-report로 보낸다. 기본 첨부는 빈 문자열이며 녹음·입력 원문/프로필을 자동 전송하지 않는다. 서버202와 일치하는 접수증을 확인해야 접수됨이다. 결과 발췌도 개인정보를 포함할 수 있으며 신고 자료를 완전한 익명 정보로 간주하지 않는다.

Render managed Secret File은 verory-ai-reports.hex를 사용하고 VERORY_AI_REPORT_KEY_FILE=/var/data/verory-account-verification/secrets/verory-ai-reports.hex로 설정한다. 기존 opt-in adapter가 읽기 전용 projection, 소유권·권한, 별도 키 내용과 기존 파일 일치를 검증해 안전하게 배치한다. 기존 키를 교체하거나 누락된 키를 자동 생성하지 않는다.

별도 ai-reports.sqlite schema1에 AES-256-GCM으로 본문을 보존하고 계정 참조/중복 요청 키를 HMAC 처리한다. 인증된 계정당 하루10건/보관100건 한도이며 재시도는 같은 요청을 사용한다. 수신 문장은 사용자 제출 자료이며 모델/서버 원본의 진위 증명이 아니다. 검토 담당은 앱 내부에서 받은 receiptId 또는 명시적 운영자 capability인 listForReview/readForReview를 통해 확인하고 후속 조치한다. 외부 공개 inbox/관리 HTTP API는 없다. 접수와 검토/조치 완료를 구분한다.

계정 삭제 executor에는 같은 reports 저장소를 전달해야 한다. 외부 보관/민원·분쟁으로 별도 보존할 최소 기록을 확인한 뒤 삭제를 실행하며, 새 저장소만으로 기존 유료 계정 삭제 제한을 해제하지 않는다. 운영자는 타이머/서버 재시작 정리, WAL/백업/지원 시스템 삭제와 검토 업무를 실제 검증해야 한다. 신고를 제3자 AI나 메일에 자동 전달하지 않는다.


## Explicit one-workflow AI verification preparation (2026-10-18)

No deployed activation is implied. The ai-approved phase now supports the same strictly validated Render staging adapter, with a separate stable managed Secret File verory-ai-results.hex and exact private VERORY_AI_RESULT_KEY_FILE=/var/data/verory-account-verification/secrets/verory-ai-results.hex. Existing authentication, Publisher, subscription and report files must remain byte-identical; result/subscription/report encryption keys must all differ. Existing private keys are never replaced, permission-repaired or auto-generated.

Require explicit paid-call approval and secure operator entry of the existing OPENAI_API_KEY. Set VERORY_AI_RESULT_TTL_MS=3600000 for this test. Set VERORY_ACCOUNT_AI_EXECUTION_UNTIL_MS to an absolute epoch deadline no more than one hour ahead. Expiry denies new transcription/generation while keeping authenticated result recovery, account reads and reporting available. Live safety limits cannot exceed one ASR and one LLM per token/day, two provider dispatch attempts globally/day. Existing model and prompt policy remain unchanged. Missing API/key/retention/approval/deadline fails closed. The separate signed native AccountAiVerification opt-in permits only an authenticated bound account at the exact dedicated HTTPS origin; ordinary builds, installation-only access, existing LIVE, billing checkout and deletion remain closed.

Only POST /api/v1/account/ai-result is added for authenticated account-owned receipt recovery in ai-approved; bootstrap/billing-only keep it closed. It reuses the existing account session/Firebase/install/workflow checks and never starts a provider call. Do not treat synthetic integration tests as actual phone/provider verification. API-key entry and separate result-key provisioning remain pending until explicitly completed.
