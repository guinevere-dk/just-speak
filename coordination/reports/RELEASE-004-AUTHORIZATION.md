# RELEASE-004 사용자 승인 — 두 트랙 조건부 실행

- 승인 일시: **2026-11-04 (Asia/Seoul)**.
- 상태: **OWNER_APPROVED_RELEASE004_A_B_CONDITIONAL**.
- 사용자가 다음 범위를 명시적으로 승인함:

> RELEASE-004 트랙 A와 B를 조건부 승인한다. 최소88 QA용 서명 AAB 최대1회, 기존 사용자 데이터 보존형 격리 QA를 허용한다. 독립 외부 보관 위치·책임자·비용·writer 중단·키 보호 조건이 확인된 경우에만 운영 DB/키 세대 암호화 백업 최대1회와 격리 복원 리허설 최대1회를 허용한다. 조건 불충족 시 해당 작업 중단. Play 업로드·공개, Render 운영 배포, 실구매·유료 AI, 운영 데이터 삭제·복원은 승인하지 않는다.

## 트랙 A — 최소88 QA 서명 및 격리 시험

- 기준 source **release/minimal-88-20261103 @ 0e632c59d775e072936044d5dce247ae74fb8cc2**. 범위 제한된 QA용 **기존 업로드 인증서로 서명된 AAB 생성 시도 최대1회**. 실패/중단도 1회 소진, 자동 재시도 금지. 명시적 별도 승인 없는 다른 source/variant/키 전환·비밀파일 복사/정책 완화 금지.
- 대상: Android **com.justspeak.app 1.1.9(88)**, AAB bundle/JS/Hermes/ARM64 검증, 변경된 고지 DRAFT/null 상태는 QA 전용으로 표기. 기존 Alpha87 검증 업로드 인증서 공개 SHA-256 **E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0**와 새 후보 signer 일치 검증. Play 앱서명 인증서와 **upload signer는 다를 수 있으므로 혼동 금지**.
- QA 빌드는 **검증된 기존 로컬 signing 경로**만 사용. 필요한 업로드키/DPAPI/Firebase Android 설정은 사용자 로컬 보호 위치에서 일회성 최소 권한으로만 읽기 허용하며 값·암호·토큰·키파일·개인 경로를 Git/채팅/로그/임의 클라우드로 전송 금지. 키·설정의 위치/접근 권한·무변경 여부 검증 불가 시 STOP. 승인된 공개 의존성이 없거나 기존 경로 실패 시 신규 Linux CI/TASK-026·028로 fallback 금지.
- QA 설치는 **사용자 기존 앱/DB/녹음/노트가 없는 새로운 AVD 또는 검증된 완전 격리 QA 프로필**만. 기존 Flip5의 com.justspeak.app 설치본을 덮어쓰거나 재서명/재설치/삭제/초기화 금지. AAB는 설치용 APK와 다르므로 필요한 QA APK/splits는 별도의 안전한 툴 변환·테스트 인증서로 생성하고, 원래 AAB 서명·Play upload 인증서와 동일하다고 주장하지 말 것. 변환 도구/새 패키지/추가 QA 기기 설정이 기존 승인 범위에서 안전하게 불가능하면 신규 기기 실행 STOP.
- QA 핵심: 최초 진입, 권한/녹음 저장, 재시작·강제 종료 후 재생/노트 DB, 10회 읽기·다시 말하기 상태, 로그인 계정 전환의 로컬 데이터 격리, 백업/복원(합성 사용자 데이터만), Android16/Flip5 화면/대형 글자 중 기기 훼손 없이 가능한 범위. 유료 AI·실구매·운영 고객 데이터·Play 트랙 업로드 금지.
- 현재 개인정보 고지 공개/시행일 **P/E가 null**인 88은 **QA-only candidate**. Play Alpha/내부/프로덕션 업로드, 공개 및 배포용 최종 서명 증거로 유용하다고 주장하지 않는다. 최종 P/E 확정 후 재빌드가 필요할 수 있고 **이 승인에 추가 AAB 빌드 횟수는 포함되지 않음**.

## 트랙 B — 운영 독립 백업 + 격리 복원, 모든 선행조건 필요

- 대상 정확한 서비스: LIVE account-verification compiled **4e1b54c6ebf53bd7ef6f347be3e65441c829563e**, 실제 LIVE product source **6065f6f70f7ed2fc2fa522e65d90dfdcb5315044**, gateway LIVE **2c7e5c970cdf95a587178ed988dee1d6b2ada609**. 신규 서버 후보 8d31ca303c7ab3cc40b910c667c013d537d5f9bf는 이 작업에서 배포 금지.
- 사용자가 승인한 것은 **외부 독립 보관 위치·책임자/복원 검토자·사용 비용·writer fence/drain·암호화 및 키 세대 분리**가 사전에 구체적인 증거로 확인된 경우에만 **현재 운영 전체 DB/관련 키 세대의 무손실 암호화 백업 최대1회**와 **운영 원본과 네트워크가 분리된 QA 리허설 위치에서 격리 복원 최대1회**. 재시도나 범위 변경 시 추가 승인.
- 독립 위치/책임자/비용 정보는 이번 사용자 메시지에 특정되지 않았다. **Codex가 임의 Google Drive/Render 같은 디스크/개인 클라우드/새 유료 저장소를 지정·생성하거나 실키를 그쪽으로 전송하는 것은 미승인**. 기존 Live 1GB Render disk 내부 사본은 독립 보관 아님. 해당 항목이 UNKNOWN이면 **트랙 B는 읽기 전용 사전검사까지만, 운영 DB·키 직접 접근/복사 전 STOP**.
- 사전 조건에 반드시 전체 실제 DB/AI/billing/refund/RTDN/삭제/구독/예산 관련 scope, SQLite WAL/SHM를 포함한 일관된 세대, key-generation ID 및 독립 키보관, 백업 retention 및 접근권한, writer HTTP/RTDN/timer/provider/다른 프로세스 차단과 drain, 부하/디스크/네트워크 전송과 추가 비용≤기존 승인 범위, 전체 manifest/해시와 purchase/refund/deletion watermark, AAB/서버 코드 불변을 포함.
- 비밀키 자체를 모델/채팅/코드 도구로 출력하지 않고, 승인된 운영자 지정 보호 경로에서 검증된 절차로만 사용. 개인/고객 DB·키를 GitHub, ChatGPT, 공개 로그나 검증되지 않은 외부 서비스를 통해 이동 금지. Git 코드에 실제 데이터/키/계좌/메일/고객 식별자를 기록하지 않는다.
- 원본 운영 DB에는 **restore/migration/rollback/overwrite/delete 절대 금지**. 격리 복원의 읽기 검증만 허용. 일시 writer fence가 사용자 서비스를 실제 중단/오류로 만들 위험이 확인되면 사전 계획과 승인된 영향 범위가 명확하지 않은 상태에서 B 실행 금지.
- 진행 실패 시 운영 원본 변동 여부를 다시 읽기 전용 증거로 기록하고 즉시 중단. 임의 추가 백업·격리 복원·DB 변경·리소스 구매 금지.

## 이전 보호 유지 / 보고

- 실제 Play Console 업로드·출시·정책/계정/상품/결제수단 수정, Render 배포/재시작/운영 환경변수·실거래·환불·AI 유료 호출, 실제 고객 삭제, 기존 자료 정리·삭제, 계정 비밀/GitHub 작업유출 **모두 별도 명시 승인 없이는 금지**.
- TASK-026 Windows native / TASK-028 Linux CI 계속 **BLOCKED/HOLD**. 기존 Play 서명 경로에 문제가 있더라도 task 재개·임의 우회 금지.
- **트랙별 독립 상태와 횟수 보고:** A signed-AAB attempt/result·SHA/인증서/설치 대상/데이터 보존; B 선행조건 증거/backup1/isolated restore1·source generation·hash/watermarks·운영 영향·비용, STOP 이유. RUNNING/NOT_RUN/PASS/BLOCKED를 분리하고, 실제 Play/운영 GO를 과장하지 않는다.
- RELEASE-004 기존 지시서와 본 승인서를 재확인한 뒤 결과/사전검사 보고서와 CURRENT REVIEW를 일반 커밋으로 푸시하고 원격 SHA를 대조해 중단. 다음 코드 TASK/실서명 추가횟수/실운영 배포 자동 발행 금지.

**OWNER_APPROVED_CONDITIONAL_ONLY / NO_PLAY_PUBLISH / NO_LIVE_DEPLOY / NO_REAL_PURCHASE / NO_PAID_AI / PRODUCTION_NO_GO / TASK-026 HOLD / TASK-028 HOLD.**
