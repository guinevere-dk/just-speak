# RELEASE-004 — 최신 출시 관문 (2026-11-17 KST)

**REVIEW / UI_FIX_VERIFIED / LIVE_RESUME_UNCONFIRMED.** [후속 보고서](reports/RELEASE-004-ADMIN-RESUME-FEEDBACK-20261117-RESULT.md).

| 관문 | 이번 변경량 | 남은 조건 |
|---|---|---|
| L1 배포 후보 | 내부 v89·Account e070·Gateway 유지, 새 앱/서버 배포0 | UI 후보 수정은 설치본에 미포함 |
| L2 앱 실사용 | 재개 결과 안내가 화면 밖에 숨는 문제 재현·후보 수정, UI41/client11 PASS | 설치본의 실제 오류 확인 및 내부 실사용 |
| L3 결제·이용권 | 변경 없음 | 내부 테스트 구매·차감·한도 연동 |
| L4 비용 방어 | 13:05 UTC 실제 HOLD/revision2/적용 영수증 없음 확인 | 소유자 재개 결과 → 적용 한도·주기 sync; 메일 도달/OAuth 게시 상태 |
| L5 백업·복구 | 기존 실제 증거 유지 | 독립 장치 키 보관 DEFERRED 유지 |
| L6 Play 자격 | 사용자 해결 확인 유지 | 최종 공개 결정은 별도 |

최우선 P0는 재개 요청의 실제 처리 결과와 첫 한도 적용 영수증이다. 화면 개선을 비용 통제 활성화로 오인하지 않는다. 현재 기기 상단 오류 문구 확인 대기이며 정확한 거절 코드는 UNKNOWN이다. 공개 GO/게시 없음. 다음 TASK 자동 시작0.

## 직전 관문 — 아래 판정은 당시 상태로 보존
# RELEASE-004 — 최신 출시 관문 (2026-11-17 KST)

**REVIEW / DEPLOYED_HOLD / OWNER_RESUME_PENDING.** [실행 보고서](reports/RELEASE-004-MANAGED-BUDGET-STAGING-20261117-RESULT.md) · [구조화 증거](reports/RELEASE-004-MANAGED-BUDGET-STAGING-20261117-EVIDENCE.json).

| 관문 | 현재 증거 | 남은 조건 |
|---|---|---|
| L1 배포 후보 | 기존 v89 유지, Account e070 실제 Live·readiness200 | 공개 게시 결정은 별도 |
| L2 앱 실사용 | 기존 사용자 운영 화면 확인 유지 | 예정된 내부 실사용 검증 |
| L3 결제·이용권 | 월 무료3·무기한 구매 횟수권 보존, 실제 복원 사본 이행 확인 | 내부 테스트 구매·차감·자동 한도 연동 확인 |
| L4 비용 방어 | 승인 정책 저장, Gmail/Render 인증 읽기 성공, 새 runtime 공식 월 비용 USD0.015154 대사·HOLD | 앱 소유자 재개 → 최초 공급자 한도·자동 증감 영수증; 메일 도달·OAuth 게시 상태 |
| L5 백업·복구 | 최신 Account DB11·키3 암호화 백업·PC 복원·별도 사본 이행 성공, 기존 Gateway 증거 보존 | 독립 장치 키 보관 DEFERRED; 운영 원본 복원·전체 writer fence 증명 아님 |
| L6 Play 자격 | 사용자 해결 확인 유지 | 최종 공개 검토, 이번 게시 없음 |

자동 예산 후보 배포는 완료됐으나 활성화는 아직 아니다. 기존 v89의 소유자 인증 **AI 재개**가 다음 단계다. 월 AI14.99/일3/동시1·여유25% 승인, 조직15 증액0. 잘못 예상한 환경변수 API 동작으로 기존 소스 재배포1회가 발생한 사실도 보고했다. 후보 배포1회, 실제 AI·결제·Play·기기 변경·기존 자료 삭제0. TASK026/028·Track B HOLD, 다음 TASK 자동 발행0, 최종 PASS·공개 GO 선언 없음.

## 직전 관문 — 아래 판정은 당시 상태로 보존

# RELEASE-004 — 최신 출시 관문 (2026-11-17 KST)

**REVIEW / 자동 예산 운영 연결 진행 중 / 공개 검토 대기.** [후속 실행 증거](reports/RELEASE-004-MANAGED-BUDGET-PREFLIGHT-20261117-RESULT.md).

| 관문 | 현재 증거 | 남은 조건 |
|---|---|---|
| L1 배포 후보 | 기존 v89 1.1.10 내부 제공 유지 | 이번 재빌드·Play 변경 없음 |
| L2 앱 실사용 | 사용자 운영 화면 확인 유지 | 예정된 내부 실사용 검증 |
| L3 결제·이용권 | 무료 월3·무기한 구매 횟수권 정책 유지 | 예정된 내부 구매·차감·실패 검증 |
| L4 비용 방어 | 기존 고정 한도 증거 유지. 자동 예산 후보의 Linux 제어·공개 M4A 디코딩 검증 완료 | 인증·정책 연결 → HOLD 배포 → 공식 비용 대사 → 소유자 재개·자동 증감 증거 |
| L5 백업·복구 | 기존 두 서버 백업·PC 복원 유지. 보존 Account 복원본 사본의 후보 이행·재시작·구버전 거부 확인 | 최신 운영 DB 이행 완료와 구분. 독립 장치 키 보관 DEFERRED 유지 |
| L6 Play 자격 | 사용자 해결 확인 유지 | 최종 공개 결정, 이번 게시 없음 |

사용자가 자동 증감 운영 배포를 명시 승인했으므로 해당 연결을 진행한다. 가장 먼저 남은 입력은 메일 전송용 OAuth 및 예산 정책 바인딩이다. 배포 승인 재요청, 기존 guard 제거 또는 미확인 입력으로 통과 처리하지 않는다. 원본 DB·키·v89·기존 증거 보존, TASK026/028·Track B HOLD, 다음 TASK 자동 발행0.

## 직전 관문 — 아래 판정은 당시 상태로 보존

# RELEASE-004 — 최신 출시 관문 (2026-11-16 KST)

**REVIEW / MINIMUM_PRELAUNCH_CHECKS_COMPLETE / PHONE_CUSTODY_DEFERRED / PRODUCTION_REVIEW_PENDING.** [현재 근거와 범위](reports/RELEASE-004-MINIMUM-RECOVERY-CLOSURE-RESULT.md).

| 관문 | 현재 판정 | 다음 조건 |
|---|---|---|
| L1 배포 후보 | v89 1.1.10 내부 제공 확인, 소스 `0981bf78fd55dea8c6f3a46e98c14842216666aa` | 기존 동일 후보 유지 |
| L2 앱 실사용 | 운영 화면 정상 표시 사용자 확인, 전체 QA PASS 아님 | 예정된 내부 테스트 |
| L3 결제·이용권 | 내부 테스트로 이관, 실구매 E2E 완료 주장 없음 | 월 무료3·영구 구매 횟수권의 잔액/차감/실패 확인 |
| L4 비용 방어 | 고정 공급자 한도와 두 운영 키의 적용 범위 VERIFIED | 공개 직전 변경 여부 확인·초기 수동 관제. 자동 증감 후속 |
| L5 백업·복구 | Account/Gateway 실제 암호화 백업·PC 별도 SQLite 복원 VERIFIED | 독립 장치 키 보관 DEFERRED. PC 자체 고장·분실 대비 미완료 |
| L6 Play 자격 | 사용자 해결 확인 | 최종 공개 검토·게시 결정, 이번 게시 없음 |

**두 최소 확인의 추가 기술 P0 없음.** 휴대폰 잠금은 복원 검증 자체의 선행 조건이 아니며, 현재 잠금이 없는 폰으로 실제 평문 키를 복사하지 않는다. `PHONE_COPY_VERIFIED=false / INDEPENDENT_KEY_CUSTODY_VERIFIED=false`와 기존 도구 guard를 유지한다. 폰 보관을 기다리며 다음 작업을 자동 발행하지 않는다. 서비스별 관측 안정 창·SQLite 검사 범위와 공급자 집계 지연 한계는 보고서에 명시했다. 전체 앱/결제 PASS나 공개 GO 선언은 아니다. TASK026/028·Track B HOLD.

## 직전 관문 — 아래 판정은 당시 상태로 보존

# RELEASE-004 — 최신 출시 관문 (2026-11-16 KST)

**REVIEW / GATEWAY_BACKUP_AND_RESTORE_VERIFIED / PHONE_PENDING / PRODUCTION_NO_GO.** 기존 Account DB11개·키3개 실제 백업/복원에 이어 Gateway DB1개·97행·372,736bytes의 암호화 백업·PC 수신·별도 SQLite 복원도 완료했다. 추가 보존4파일·65,880bytes는 별도 암호문 인증까지 완료했으며 의미를 알 수 없는 파일은 UNKNOWN으로 보존한다.

[실제 결과](reports/RELEASE-004-GATEWAY-BACKUP-AND-PHONE-RESULT.md) · [검증 증거](reports/RELEASE-004-GATEWAY-BACKUP-AND-PHONE-EVIDENCE.json). 후보 구현 `9b7b2ad` / Linux nlink 수정 `aa32927` / 인증 도구 `43935d2`. Gateway 복원19.587초·exit0, 보존물 인증22.665초·exit0. 기존 Account 완료 영수증 유지.

L5의 현재 서버 DB 백업·SQLite 복원 증거는 두 서비스 모두 확보했다. **최우선 남은 입력은 소유자의 Flip5 화면 잠금 확인**이다. 확인 후 준비된 도구로 휴대폰 키 복사·회수 인증을 수행할 수 있다. 합성15 PASS이며 실제 휴대폰 키 읽기/쓰기0, `PHONE_COPY_VERIFIED=false`다. 잠금 확인 없이 비밀키를 공유 저장소에 복사하지 않는다. 통합 `BACKUP_READY=false / RESTORE_READY=false`는 이 남은 독립 키 회수와 검토 전까지 유지한다.

관측상 조용한 서비스별 사본이며 공통 원자적 시점·전체 writer fence·OS 격리·앱 전체 활성 복구를 증명하지 않는다. 보존 파일의 암호문 인증과 의미 검증도 구분한다. 이를 새 출시 전 과제로 자동 확대하지 않으며, 이미 합의한 L1/L2/L3/L6·v89 내부 후보·고정 비용 통제 범위는 유지한다. 실제 공개 게시·운영 복원·배포·유료 AI·실결제0, 기존 삭제0, TASK026/028·Track B HOLD, 다음 TASK 자동 시작0이다.

후보 보고 커밋 **7d43a0052ff36bcf9116bb37b60fbce05f023c36** 일반 push 및 원격 SHA 일치 확인.

## 직전 관문 — 원문 보존

# RELEASE-004 — 최신 출시 관문 (2026-11-16 KST)

**REVIEW / ACCOUNT_BACKUP_AND_RESTORE_VERIFIED.** R3 실패 원인인 닫힌 WAL DB의 sidecar 부재를 원본 비변경 사본 경로로 수정하고, R4에서 실제 Account DB11개·135행과 데이터 키3개의 암호화 백업·PC 수신·별도 복원을 완료했다. ZIP642,485bytes/양쪽 SHA 일치, 실제 복원98.143622초·exit0·기준선 및 완료 영수증 hash 독립 대조 성공이다.

후보 보고 **d436413e62e76d8c91972c3d2485e17c28f012ed** 일반 push·원격 일치. [결과](reports/RELEASE-004-BACKUP-EXECUTION-R3-R4-RESULT.md) · [증거](reports/RELEASE-004-BACKUP-EXECUTION-R3-R4-EVIDENCE.json) · [보관 위치와 실행안](../docs/ACCOUNT_BACKUP_TRANSFER_EXECUTION.md).

L5의 **Account 현재 DB/데이터 키 백업 및 SQLite 복원 증거는 확보**했다. `ACCOUNT_BACKUP_READY=true / ACCOUNT_RESTORE_VERIFIED=true`. 단일 서비스 관측상 조용한 창이며 모든 writer 정지·Account/Gateway 공통시점·전체 앱 복구를 증명하지 않는다. Gateway 보존 범위와 휴대폰 키 회수는 별도 미완료이므로 통합 `BACKUP_READY=false / RESTORE_READY=false / PHONE_COPY_VERIFIED=false / PRODUCTION_NO_GO`는 유지한다.

사용자 재시도 무제한 승인 범위에서 이번 실제 캡처2회(실패1·성공1), PC 수신/intake/복원 각1회. 성공 후 재실행0, 기존 파일 삭제·운영 복원·배포·유료 AI·Play·기기0. L1/L2/L3/L6, v89 내부 후보, `FIXED_CAP_SCOPE_VERIFIED=true`의 기존 증거는 유지한다. TASK026/028·Track B HOLD, 다음 TASK 자동 발행0. 최종 PASS는 검토자 판단이다.

## 직전 관문 — 원문 보존

# RELEASE-004 — 최신 출시 관문 (2026-11-16 KST)

**REVIEW / PARTIAL / CAPTURE_CHILD_FAILED / PRODUCTION_NO_GO.** R2에서 새 임시 폴더0700·공개 도구41,309bytes 전송·파일 SHA 및 실제 가짜 키 메모리 PAKE를 통과했다. 이어 실제 PC 키 전달 후 Account 캡처1회가 실패했다. 서버 오류는 `RECOVERY_BRIDGE_TRANSPORT_OR_CONSUMER`, 작업 폴더는0700·비어 있음이었다. 기존 조정기가 자식 stage/code를 버렸으므로 정확한 원인과 운영 DB/데이터 키 읽기 범위는 UNKNOWN이다. 이전 권한 차단이나 읽기0으로 분류하지 않는다.

후속 로컬 오류 계측 구현 **f7213fb3d695c44b4517713e1fc2651e95cc3844**, 후보 보고 **0199ae432f9171316eccf86cc51700ea696b1a12** 원격 일치. 고정 오류 필드/코드만 전달하고 raw stdout/stderr는 숨기며 모의38 PASS·AST/diff/공개 정보 검사 통과. 수정본 원격 재실행0. [결과](reports/RELEASE-004-BACKUP-EXECUTION-R2-RESULT.md) · [증거](reports/RELEASE-004-BACKUP-EXECUTION-R2-EVIDENCE.json) · [추가1회 재개 범위](../docs/ACCOUNT_BACKUP_TRANSFER_EXECUTION.md).

L5 실제 Account 시도 **1/1 사용**, 검증된 암호화 백업0·PC 수신0/1·복원0/1이다. 실패 후 자동 재시도 금지에 따라 종료했다. 최우선 미완료는 실제 백업 생성·PC 수신·복원 증거이며 오류 계측을 포함한 추가 캡처1회 승인이 필요하다. Gateway 보존 범위·휴대폰 키 회수는 별도 미완료, 출시 GO 아님.

L1/L2/L3/L6, v89 내부 후보 및 기존 공통 프로젝트 고정 비용 한도 증거는 유지한다. `FIXED_CAP_SCOPE_VERIFIED=true`, `BACKUP_READY=false`, `RESTORE_READY=false`, `PHONE_COPY_VERIFIED=false`. 운영 설정·배포·유료 AI·기기·기존 자료 삭제0. TASK026/028·Track B HOLD, 다음 TASK 자동 발행0.

## 직전 관문 — 원문 보존

# RELEASE-004 — 최신 출시 관문 (2026-11-16 KST)

**REVIEW / PARTIAL / NEW_TEMP_MODE_BLOCKED / PRODUCTION_NO_GO.** 명시적 Account 백업 실행 승인 후 공개 toolkit40,819bytes 전송1회·양쪽 SHA 검증에 성공했다. 새 임시 폴더가 Render `/tmp`의 setgid를 상속해02700으로 생성되어, exact0700 guard가 압축 해제 전에 중단했다. 소유자/ZIP0600/hash는 정상이며 권한 변경·자동 재시도0이다. 이전 자동 승인 거부는 해소됐고 이번 원인은 임시 폴더 생성 코드의 미처리다.

L5 후속 구현 **b49e87affae59d2770e1e95709bbbbb269a79de9**, 보고 **458334bcaf59d7de131064fcda0d719e0d04c622** 일반 push·원격 일치. [결과](reports/RELEASE-004-BACKUP-APPROVED-STAGING-RESULT.md) · [증거](reports/RELEASE-004-BACKUP-APPROVED-STAGING-EVIDENCE.json) · [실행안](../docs/ACCOUNT_BACKUP_TRANSFER_EXECUTION.md). 새 폴더만0700으로 준비해 키 수신 전에 검사하는 로컬 수정과 PC intake27 PASS/1 SKIP, 서버 회귀28 PASS를 완료했다. strict guard 완화0·원격 수정본 실행0.

실제 DB/키 본문 읽기·백업·암호문 수신·복원은0이며 승인 각0/1을 유지한다. 실행안의 실패 후 자동 재시도 금지에 따라 원격 작업을 종료했다. 남은 단계는 수정된 staging 사전검사 재개·가짜 키 프로토콜·실제 백업/수신/복원이다. Gateway/폰 회수는 별도 미완료다.

L1/L2/L3/L6과 기존 고정 비용 한도 증거는 유지한다. `FIXED_CAP_SCOPE_VERIFIED=true`, `BACKUP_READY=false`, `RESTORE_READY=false`, `PHONE_COPY_VERIFIED=false`. TASK026/028·Track B HOLD, 다음 TASK 발행0.

## 직전 관문 — 원문 보존

# RELEASE-004 — 최신 출시 관문 (2026-11-16 KST)

**REVIEW / TRANSFER_FIXTURE_VERIFIED / CAPTURE_AUTHORIZATION_BLOCKED / PARTIAL / PRODUCTION_NO_GO.** 서버→PC 비개인46byte 파일 전송1회는 성공했다. 후보 구현 **0a86a07c5ab414487d7269e4ad5d045a5e3f5c66**, 보고 **ac1ff132c32d8dd6e425511c8004023b9cd018cc** 일반 push·원격 일치. [결과](reports/RELEASE-004-BACKUP-TRANSFER-AND-CAPTURE-RESULT.md) · [증거](reports/RELEASE-004-BACKUP-TRANSFER-AND-CAPTURE-EVIDENCE.json) · [실행안](../docs/ACCOUNT_BACKUP_TRANSFER_EXECUTION.md).

L5 진전: 서버0.12.0/PC0.24.0 실제 파일 전송·SHA 일치, 현재 파일 metadata 확인, Account11DB/데이터 키3개 패키지·인증된 메모리 전달·Windows private 복원 후보 구현과 합성 검증 완료. **실제 DB/키 본문 읽기·운영 백업·복원은0**이다. Gateway의 미확정 보존 파일은 임의 제외하지 않고 HOLD한다.

공개 toolkit의 Account 새 임시 폴더 전송은 **자동 승인 검토가 기존 읽기 전용 범위를 넘는 원격 파일 생성으로 실행 전에 거부**했다. 재시도·우회0. 구체적인 Account staging·합성 메모리 시험·키 전달·암호화 백업·PC 수신·private 복원 승인 후 안전 관문을 통과해야 한다. 폰 키 회수·Gateway 보존 범위는 여전히 별도 미완료다.

L4 공통 프로젝트 고정 한도 증거와 L1/L2/L3/L6은 유지한다. `FIXED_CAP_SCOPE_VERIFIED=true`, `BACKUP_READY=false`, `RESTORE_READY=false`, `PHONE_COPY_VERIFIED=false`. 관측상 조용한 캡처를 writer fence로, private ACL을 독립 OS 격리로 표현하지 않는다. TASK026/028·Track B HOLD, 다음 TASK 자동 발행0.

## 직전 관문 — 원문 보존

# RELEASE-004 — 최신 출시 관문 (2026-11-16 KST)

**REVIEW / CLIENT_PREPARED_NO_TRANSFER / BACKUP_PENDING / PARTIAL / PRODUCTION_NO_GO.** 사용자의 명시 설치 승인으로 PC 전송 도구 설치 차단을 해소했다. 후보 보고 **090cd5f7c6956043ff89e9fecb9f2f037eebf239** 일반 push·원격 일치. [결과](reports/RELEASE-004-BACKUP-TRANSFER-CLIENT-RESULT.md) · [검증 증거](reports/RELEASE-004-BACKUP-TRANSFER-CLIENT-EVIDENCE.json).

L5 진전: 전용 venv에 Magic-Wormhole0.24.0 설치1회 성공. 공식 wheel32개 파일별 해시·크기 확인, 오프라인 설치·의존성·버전·help 검증 통과. 시스템 Python/PATH·기존 캐시·앱/서버 코드 변경0. **실제 전송·서버 백업·복원은 아직0**이며 합성 전송/기존 서버 호환, 실제 inventory·키 결속, 암호화 백업 PC 수신·별도 복원과 폰 키 회수 증거가 남아 있다.

L4의 직전 Account/Gateway 공통 프로젝트 고정 한도 증거와 L1/L2/L3/L6은 유지한다. 설치 완료만으로 출시 판정을 변경하지 않는다. `FIXED_CAP_SCOPE_VERIFIED=true`, `BACKUP_READY=false`, `RESTORE_READY=false`, `PHONE_COPY_VERIFIED=false`. TASK026/028·Track B HOLD, 다음 TASK 발행0. 이전 설치 거부 기록은 아래 과거 이력으로 보존하며 현재 차단으로 적용하지 않는다.

## 직전 관문 — 원문 보존

# RELEASE-004 — 최신 출시 관문 (2026-11-16 KST)

**REVIEW / FIXED_CAP_SCOPE_VERIFIED / BACKUP_PENDING / PARTIAL / PRODUCTION_NO_GO.** 사용자 승인으로 공개 전 최소 범위를 고정 비용 한도와 실제 복구 증거로 좁혔다. 자동 예산 증감·관리자 v2·정기 백업 자동화·확장 관제는 출시 후로 이관한다. [결과](reports/RELEASE-004-LAUNCH-MINIMUM-20261116-RESULT.md) · [증거](reports/RELEASE-004-LAUNCH-MINIMUM-20261116-EVIDENCE.json).

| 관문 | 이번 확인 | 남은 조건 |
|---|---|---|
| L1 실제 후보 | v89(1.1.10)/내부 release55·서명 증거 유지. 재빌드0 | 내부 제공과 공개 GO 구분 |
| L2 실사용 | 사용자 운영 화면 확인 유지 | 기존 내부 시험 계획 유지, 이번 반복 기기 시험0 |
| L3 결제/이용권 | 무료 KST 월3·무기한 구매 횟수권 유지 | 소유자의 예정 내부 구매/이용권 시험 유지 |
| L4 고정 비용 방어 | **Account·Gateway 실제 키의 같은 프로젝트 귀속 VERIFIED**, 프로젝트 월 USD20/조직 USD15, 공식 공통 프로젝트 비용 USD0.0151535. GET12회·유료/설정변경0. 기존 실제429·복원 증거 재사용 | 공급자 전파·집계 지연, 조직 다른 프로젝트에 의한 가용성 영향. 수동 모니터링 유지. 자동증액·단일 권한 새 서버 배포는 현재 최소 확인의 선행조건으로 두지 않음 |
| L5 실제 백업/복구 | 독립 quiet-window22, Windows private3, 기존 crypto/restore96 PASS·Linux2 SKIP. PC 키/목적지 보존 | **실제 암호화 백업 PC 수신·복원0**. 전송 도구 설치 검토 차단, 실제 목록·키 결속·복원 및 폰 키 회수 필요. 단순 설치 승인만 남은 상태 아님 |
| L6 Play 자격 | 사용자 해결 확인 유지 | 이번 공개 게시0 |

최우선 미완료는 **최초 실제 암호화 백업의 PC 수신과 복원 증거**다. 이전 문서의 Gateway 독립 경로 존재를 곧바로 공급자 전체 한도 우회라고 해석하지 않는다. 이번 두 고정 배포의 키와 공식 endpoint 경로를 대조해 같은 한도 적용 범위를 확인했다. 새 코드/키/프로젝트 변경 이후까지 보장하지 않는다.

구현 **a9b22adea4a5b29e4551796b6ab9ba5a15c32ea1**, 후보 보고 **3d3d1ce2399b4284b2e45db48332342b52f6b316** 원격 확인. `FIXED_CAP_SCOPE_VERIFIED=true`, `BACKUP_READY=false`, `RESTORE_READY=false`, `PHONE_COPY_VERIFIED=false`. 기존 전체 자동 비용통제 설계의 운영 연결을 완료했다고 주장하지 않는다. TASK026/028·Track B HOLD, 다음 TASK 발행0. 최종 PASS는 검토자 판단이다.

## 직전 관문 — 원문 보존

# RELEASE-004 — 최신 출시 관문 (2026-11-16 KST)

**REVIEW / PC_KEY_PREPARED / PARTIAL / PRODUCTION_NO_GO.** 새 백업용 키를 PC 별도 private 파일에 실제 저장·검증했다. 구현 `dce8f74e77ac32aba5490a67a616c008a7c9d9a3`, 보고 `beb69c58ca51c885478fa3b856e4722b9adfbdee` 원격 일치. [결과](reports/RELEASE-004-PC-PHONE-KEY-PREP-RESULT.md) · [증거](reports/RELEASE-004-PC-PHONE-KEY-PREP-EVIDENCE.json).

L5 진전: 신규 키2개/JSON1개295bytes·ACL/no-follow/hardlink/재열람 검증, PS7 합성27 PASS. 기존 서비스 키/DB에는 접근하지 않았다. 보관 선택은 외부 비밀번호 관리자에서 **PC 암호문·휴대폰 키**로 정정됐으며 휴대폰 복사·회수 확인0이다. 키 준비는 실제 서버 백업·복원 성공이 아니다.

전송 도구의 프로젝트 전용 설치안과17개 합성 guard 검증은 준비됐지만 **자동 승인 검토가 기존 설치·다운로드 금지를 이유로 실행 전 거부**했다. 다운로드·설치·전송0, 우회·재시도0. 좁은 명시 승인 요청 대기이며 전체 inventory/writer fence·정비창·실제 격리 복원도 남아 있다.

**PHONE_COPY_VERIFIED=false / BACKUP_READY=false / RESTORE_READY=false / PUBLIC_COST_CLOSURE=false.** L4의 Account managed 비활성·Gateway 독립 유료 경로 문제 유지. L1/L2/L3/L6과 v89 내부 제공·사용자 예정 시험은 유지한다. 운영 변경·유료 호출·Play·기기·기존 자료 삭제0. TASK026/028·Track B HOLD, 다음 TASK 발행0.

## 직전 관문 — 원문 보존

# RELEASE-004 — 최신 출시 관문 (2026-11-16 KST)

**REVIEW / PARTIAL / PRODUCTION_NO_GO.** 운영 연결·첫 실제 복구 준비 후속 구현 `d9e6bb85fdcb9db55f23be3cf1f3bdd27f8cafde`, 후보 보고 `4d0aae4990d38af138b886809ffe7dec18cba9dc` 원격 확인. [결과](reports/RELEASE-004-OPS-RECOVERY-CONNECTION-20261116-RESULT.md) · [증거](reports/RELEASE-004-OPS-RECOVERY-CONNECTION-20261116-EVIDENCE.json).

| 관문 | 현재 증거 | 남은 조건 |
|---|---|---|
| L1 실제 후보 | 기존 v89(1.1.10)/내부 release55 및 서명 증거 보존. 이번 재빌드0 | 내부 제공과 공개 GO 구분 |
| L2 실사용 | 사용자가 v89 운영 현황 표시를 확인 | 노트·녹음/재시작·집계 등 전체 QA는 예정 내부 시험 |
| L3 결제/이용권 | 무료 KST 월3회·무기한 구매 이용권 유지 | 구매·RTDN·한도 연동 E2E 예정 내부 시험 |
| L4 비용 방어 | 같은 세션/소유자·같은 writer 운영자 구현. **실제 Account managed 비활성, Gateway 독립 live AI 설정 활성 확인** | 단일 권한·같은 프로세스 운영 명령·정책/공식 비용 대사/알림·Gateway 차단과 readiness 검증. 실제 우회 호출은 시험하지 않음 |
| L5 백업/복구 | PC 신규 private 목적지, 외부 baseline에 결속한 실제 SQLite 복원 API·cold HOLD 진입점. 관련183 PASS/2 Linux SKIP, ACL7 PASS | 키 별도 보관/회수·전체 inventory/writer fence·정비창·전송·실제 격리 복원 미완료. SSH1회 timeout. 운영 DB/키 백업·복원0 |
| L6 Play 자격 | 사용자 해결 확인 유지 | 이번 재조사·공개 게시0 |

최우선 P0는 **기존 원장을 보존한 단일 Account 비용 권한 운영 연결과 Gateway 독립 유료 경로 차단**이다. 먼저 실제 복구 가능성을 확보하고 후보를 연결한다. 단순 flag OFF는 기존 readiness에 영향을 줄 수 있으므로 미검증 설정을 즉석 적용하지 않았다.

**PUBLIC_COST_CLOSURE=false / BACKUP_READY=false / RESTORE_READY=false.** 이번 운영 설정 변경·배포·실제 DB/키 파일 읽기·유료 AI·실결제·Android/Play·기존 자료 삭제0. 환경 존재 여부만 조회. TASK026/028·Track B HOLD, 다음 TASK 발행0.

## 직전 관문 — 원문 보존

# RELEASE-004 — 최신 출시 관문 (2026-11-16 KST)

**REVIEW / PARTIAL. v89(1.1.10) 실제 서명 AAB를 검증하고08:49KST 내부테스터제공을 확인했다.** 새비용/복구서버후보의 운영배포는없다. [최종보고](reports/RELEASE-004-OVERNIGHT-20261116-RESULT.md) · [Play증거](reports/RELEASE-004-OVERNIGHT-20261116-PLAY-EVIDENCE.json).

| 관문 | 이번진전 | 남은조건 |
|---|---|---|
| L1 실제후보 |앱0981bf78/v89/1.1.10,ARM64/Hermes/전체payload서명검증,내부release55제공. 기존v88release54보존 |내부제공과공개GO구분. R2wrapper후검사실패·독립실물검증성공을분리보존 |
| L2 실사용 |소유자의예정내부테스트로이관유지,새v89시험순서작성 |기존앱/자료보존형노트·녹음/재생·재시작·집계실기기QA. 이번기기실행0 |
| L3 결제/이용권 |KST월무료3·무기한구매횟수권유지,합성중복/실패경계검증 |내부시험구매·RTDN·한도연동E2E는소유자예정시험 |
| L4 비용방어 |기존비용대사2단계/같은runtime유지관리/순수설정사전검사,서버219후속시험. 이전실제429/한도복원증거보존 |공식비용/owner/project·현재단가·단일권한/GatewayOFF·영속HOLD/수동재개 실제연결미검증 |
| L5 백업/복구 |같은uid제어/readonlySQLitebackup/키봉투·합성사본대조,실제LinuxCI성공. 두서버최종패키지검증 |전체운영보존목록/writerfence·독립키보관·PC ACL/인증전송·실제격리복원미완료. 승인만남은상태아님 |
| L6 Play자격 |사용자해결확인유지. 내부트랙만변경 |Production공개승인·실행0 |

최우선P0 하나는 **기존운영비용·금전원장을보존한 단일 Account 비용권한의 안전한 운영연결**이다. 구현후보 **db20ed488b2ad497291daaa45e3ebd51b307b2c2**, 앱 **0981bf78fd55dea8c6f3a46e98c14842216666aa**, 후보보고 **0db14aeddfea1468bbfba4d8fdf5a790fb7cfa25**. 새서버미배포이므로내부v89의새관리자v2운영기능도아직연결완료가아니다.

**PUBLIC_COST_CLOSURE=false / BACKUP_READY=false / RESTORE_READY=false / PRODUCTION_NO_GO**. 실제키/DB백업복원·운영배포·유료AI·실결제·Production·추가삭제0. TASK026/028·Track B HOLD,다음TASK발행0.

## 직전 관문 — 원문 보존

# RELEASE-004 — 최신 출시 관문 (2026-11-16 KST)

**Node24 실제 합성 runtime REVIEW / PARTIAL.** 실행 코드40ee0bb, PC 실행안 포함 최종 후보753e4bf. 로컬56 PASS·실제 Linux Account13/Gateway11항목 및 SQLite9파일 integrity 통과. 첫 CI 실패를 보존하고 검사기 수정 후 수동 두 번째 실행 성공. [보고](reports/RELEASE-004-ACCOUNT-RECOVERY-01-NODE24-RUNTIME-RESULT.md) · [증거](reports/RELEASE-004-ACCOUNT-RECOVERY-01-NODE24-RUNTIME-EVIDENCE.json).

L5의 Node24/native 합성 검증 공백을 좁혔다. **다음 P0는 운영자/instance에 결속한 백업 연결 어댑터**이며 전체 보존 목록·writer/SQLite 사본·메모리 키 봉투/안전한 PC 전송 helper가 미완료다. 사용자 PC/기존 비밀번호 관리자 선택은 확정됐지만 실제 키 생성·보관·정비·백업·복원0이다. 승인만 남은 상태로 보지 않는다.

BACKUP_READY=false / RESTORE_READY=false / PRODUCTION_NO_GO. Account billing-only/Gateway mock 성공을 AI-approved·실제 provider·운영 복구 성공으로 확대하지 않는다. L1/L2/L3/L4/L6 유지, AI/구매 E2E는 예정 내부 테스트. TASK026/028·Track B HOLD, 다음 TASK 시작0.

## 직전 검증 — 원문 보존

# RELEASE-004 — 최신 출시 관문 (2026-11-15 KST)

**고정 서버 패키지·실제 Linux 검증 REVIEW / PARTIAL:** 후보 88c61eef0d943239e56425fd484430baf0145bdd. Windows65 PASS·Linux native7 PASS. [보고](reports/RELEASE-004-ACCOUNT-RECOVERY-01-PACKAGE-LINUX-RESULT.md) · [증거](reports/RELEASE-004-ACCOUNT-RECOVERY-01-PACKAGE-LINUX-EVIDENCE.json).

L5: Account/Gateway 고정 소스·동일 gate 패키지, 원래 시작/정지·HTTP 경계를 검증했다. 실제 Linux 공개 core probe1회 성공(run43721827665). 운영 서버/DB/키/백업/복원0. **다음 P0는 Node24 실제 runtime/native 의존성과 운영자/instance 제어 연결**이며 그대로 배포하지 않는다.

BACKUP_READY=false / RESTORE_READY=false / PRODUCTION_NO_GO. 기존 signed v88 보존·새 빌드0, L1/L2/L3/L4/L6 변경 없음. AI/구매 E2E는 사용자 예정 내부 테스트. 실제복구 완료일은 운영 연결·정비창·PC/키 보관 확정 전 미정. TASK026/028·Track B HOLD. [직전bootstrap 보고](reports/RELEASE-004-ACCOUNT-RECOVERY-01-BOOTSTRAP-RESULT.md)와 과거 증거 보존.

## 직전 후보 검증 — 보존

**REVIEW / PUBLIC_COST_CLOSURE=false / PRODUCTION_NO_GO**. 서버 탈퇴·복구 후보 f54977d를 별도 브랜치에 구현했다. 29 suites / 563시험 및 서버2패키지 검증 완료. 실제 운영 작업0.

| 관문 | 이번 확인 | 남은 조건 |
|---|---|---|
| L1 배포 후보 | 기존 서명 v88 보존, 재빌드0 | 후속 관리자 UI/서버 후보는 실제 출시본과 구분 |
| L2 동일 v88 실사용 | 사용자 예정 내부 테스트 | 이번 범위 제외 |
| L3 결제·이용권 E2E | 기존 무료3·영구 이용권 및 부채/정산 보호 유지 | 내부 테스트의 실제 구매·한도 연동 검증 |
| L4 AI 비용 방어 | 탈퇴 후에도 일/월/시험 비용·가입 속도 집계 보존, 복원 후 HOLD 합성 검증 | 기존 초기 비용 대사·운영 단일 권한·실제 한도/알림 연결 미검증 유지 |
| L5 탈퇴·백업/복구 | 정확한 운영자 승인, 13종 DB, 최신 head/키·구매/환불/삭제/AI 지출 경계, timeout 뒤 drain 차단 검증 | 독립 목적지·책임자·비용·키 보호·전 writer 중단, legacy-unknown 삭제 이력과 구독 계약 보존 어댑터 검증 필요. 실제 복구0 |
| L6 Play 출시 자격 | 사용자 해결 확인 | 재조사·게시0 |

이번 작업의 우선 운영 차단: **독립 백업과 최신 금전/삭제/AI 지출 기준을 보증할 운영 연결 부재**. 현재 성공 결과도 COMPATIBLE_HOLD이며 운영 재개 권한이 아니다. [결과](reports/RELEASE-004-ACCOUNT-RECOVERY-01-RESULT.md) · [증거](reports/RELEASE-004-ACCOUNT-RECOVERY-01-EVIDENCE.json). 기존 AI 자동 연동은 내부 테스트로 이관한 상태를 유지한다.

기존 사용자 자료·서명·키·원장과 실제 공급자 시험 증거 보존. TASK026/028·Track B HOLD, 다음 TASK 자동 시작0.

## 직전 관문 기록 — 원문 보존

# RELEASE-004 — 최신 출시 관문 (2026-11-15 KST)

**REVIEW / PUBLIC_COST_CLOSURE=false / PRODUCTION_NO_GO**. 자동 증감·월 전체 상한·소유자 소액 시험 세션·관리자 후보를 구현했다. 파일별 최신 594시험과 서버2패키지 검증 완료. 실제 운영 배포/한도 변경/AI 호출은 이번0회다.

| 관문 | 현재 확인 | 남은 조건 |
|---|---|---|
| L1 배포 후보 | 기존 서명 v88 유지, 재빌드0 | 새 관리자 UI는 후보 코드이며 기존 v88 AAB에 포함되지 않음 |
| L2 동일 v88 실사용 | 사용자 예정 내부 테스트로 이관 | 이번 검증 제외, 통과로 간주하지 않음 |
| L3 결제·이용권 E2E | KST 무료3·영구 이용권·구매 출처·소유자 시험 구매 예산의 합성 검증 | 실제 Play 시험 구매→운영 한도 증감은 미실행 |
| L4 AI 비용 방어 | 이전 실제 공급자429 차단/복원 증거 유지. 자동 증감·전체 상한·안전 감액 후보 594 PASS | 초기 지출 대사·실제 월 총액/조직 할당·신선한 Costs 확인 필요. 실제 청구 UNKNOWN |
| L5 운영 연결/복구 | 구현0681246에 결속한 서버 패키지2개 runtime_ok, 운영 미배포 | Account 단일writer·Gateway 유료호출OFF·owner UID·Linux FFmpeg·mount/백업·초기 대사·필요 시 v1 이행·uncertain 복구 검증 |
| L6 Play 출시 자격 | 사용자 해결 확인 | 재조사 없음. 게시 승인과는 별개 |

현재 최우선 P0 하나: **기존 운영 지출/원장 기준선을 보존한 단일 Account 예산 권한 활성화**. 초기 비용 이행/대사 어댑터는 아직 미구현이며, 공식 비용이 새 장부보다 크면 현 후보는 HOLD한다. 기존 지출/시험 예산을 0으로 초기화하지 않는다. 실제 공급자 차단 시험은 이미 완료되어 반복하지 않는다.

후보 `06812467453a7daef1fe216b90c82ff152d3bcb3` 일반 push 및 원격 SHA 일치. [최신 보고](reports/RELEASE-004-AI-BUDGET-AUTO-01-AUTOSCALING-RESULT.md) · [증거](reports/RELEASE-004-AI-BUDGET-AUTO-01-AUTOSCALING-EVIDENCE.json) · [이전 실제 차단/복원](reports/RELEASE-004-AI-BUDGET-AUTO-01-PROVIDER-BLOCK-AND-INTEGRATION-RESULT.md).

기존 정상1/차단1, $1 중 보수예약$0.333824 및 실제 청구UNKNOWN 보존. 운영 활성화·메일·Play·실구매·추가 유료 AI는 구체적인 검토 범위 없이 시작하지 않는다. TASK026/028·Track B HOLD, 다음 TASK 자동 발행 없음.

## 직전 관문 기록 — 원문 보존

# RELEASE-004 — 최신 출시 관문 (2026-11-15 KST)

**REVIEW / PUBLIC_COST_CLOSURE=false / PRODUCTION_NO_GO**. **실제 모델 요청1회가 429/project_spend_limit_exceeded로 거부됐다.** cap·경고를 $20로 복원하고 18:37:18 KST 독립 조회에서 금액/채널 동일성을 확인했다. 자동 한도와 관리자 디스크 후보·357시험·서버2패키지 검증 완료. 실제 운영 코드 배포는 없다.

| 관문 | 현재 확인 | 이번 범위/다음 조건 |
|---|---|---|
| L1 배포 후보 | 기존 v88 서명 AAB 해시·크기 불변 | 재빌드하지 않음. 기존 후보 유지 |
| L2 동일 v88 실사용 | 사용자 예정 내부 테스트로 이관, 이번 검증 제외 | 통과로 간주하지 않음. 이번 비용 통제 선행 범위의 차단 항목에서 제외 |
| L3 결제·이용권 E2E | 사용자 예정 내부 테스트로 이관 | 후보에서 KST 무료3·영구 이용권/시험 출처/예산 연결 합성 검증. 실제 구매·RTDN 실증과 구분 |
| L4 AI 비용 방어 | **실제 공급자429 차단·복원 확인 / REVIEW, 전체 비용 통제 미완료** | 이번 정상0/차단1, cap·경고각$20 복원. 설정 한도와 현재 blocking 상태 분리·경고 순서·불확실 쓰기 HOLD 후보 검증. Costs UNKNOWN, 조직$15와 프로젝트$20 대사 필요. [최신 보고](reports/RELEASE-004-AI-BUDGET-AUTO-01-PROVIDER-BLOCK-AND-INTEGRATION-RESULT.md) |
| L5 운영 연결/복구 | **후보·357시험·서버2패키지 검증, 실제 운영 연결 미완료** | Render 현재SHA/각1instance/1GB디스크연결/자동배포off 확인. 실제 mount·전체 단일writer·Gateway 유료호출OFF·owner UID·FFmpeg·백업복구·알림은 미검증. Account build SHA pin과 패키지 커밋 결속 필요. 실제 배포 없음 |
| L6 Play 출시 자격 | **사용자 해결 확인** | 이번 범위에서 재조사하지 않음. Play 게시 실행 승인과는 별개 |

현재 최우선 P0 하나: **후보의 운영 Account 연결 및 Gateway의 독립 유료 호출 OFF 미검증**. 공급자429 차단 시험은 완료됐으며 반복하지 않는다. 단일 예산 권한·영속 저장·HOLD/복구의 실제 증거를 갖춘 뒤 구체적인 배포/되돌리기 범위를 검토한다. 운영 변경 승인 없이 배포하지 않는다.

최신 후보 `2c018b38a73e8bf2daaeb0cd019d9e022f141583` 원격 일치. [실제429 영수증](reports/RELEASE-004-AI-BUDGET-AUTO-01-PROVIDER-BLOCK-RECEIPT.json), [독립 복원](reports/RELEASE-004-AI-BUDGET-AUTO-01-PROVIDER-BLOCK-POST-RECEIPT.json), [이전 설정 시험](reports/RELEASE-004-AI-BUDGET-AUTO-01-CAP-REDUCTION-SUCCESS-RESULT.md) 및 실패 보고를 보존한다. 실제 시험 source7f9c77a와 후속 runtime 후보2c018b3의 검증 계층을 분리한다. 최종357개에 이전/중간 시험을 중복 합산하지 않는다. 공급자 차단 성공을 앱 이용권·운영 복구·전체 출시 PASS로 오인하지 않는다. 전체 출시 관문 해제0, 공개 GO 미확정. TASK026/028·Track B HOLD, 다음 TASK 자동 발행 없음.

---

## 2026-11-14 이전 관문 기록 — 원문 보존

# RELEASE-004 — 출시 관문 단일 상태표

- **상태: RECOVERY-03 REVIEW / v88 서명 AAB 생성·검증 완료.** L1 실물 확보, ChatGPT 최종 검토 대기. 최초 공개 출시일 **2026-11-11 — MISSED**.
- 전체 **PRODUCTION_NO_GO / PUBLIC_COST_CLOSURE=false / 기능 OFF 방침**. 실물 영수증의 `AAB_READY=false`는 별도 출시/기기/업로드 관문 미해제이며 AAB 미생성 판정이 아니다.
- 대상은 한국 출시명 마이 오픽(My OPIc). **동결 앱88의 현재 안내는 무료 월3회 + 일회성 5·15·30회권**이다. 과거 `monthly-33` 12,900원·총33 메타데이터도 남아 있어 현재 출시 계약과 혼동하지 않는다. 실제 판매 상품·운영 profile·고지는 L3에서 대조해야 한다.
- 최신 실제 성공 실행 `c154095f08244b4a859c42ba6e177a4fbcc8ba03`, [최종 AAB 결과](reports/RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-CONTINUATION-RESULT.md) · [이전 추가3회](reports/RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-R3-R5-RESULT.md) · [CURRENT](CURRENT.md). 성공 후 재빌드0.

## 필수 출시 관문

| ID | 이전 → 현재 | 최신 관련 증거일·SHA와 확인 계층 | 실사용 차단 | 해제 조건·재검증·승인 주체 |
| --- | --- | --- | --- | --- |
| L1 배포 후보·서명 AAB | BLOCKED → **REVIEW — 서명 실물 검증 완료** | 11/14 R8 실제 구현 `c154095f08244b4a859c42ba6e177a4fbcc8ba03`, **BUILD SUCCESSFUL 111초**, 1.1.9(88)/ARM64/Hermes/1543 payload 서명 및 인증서 일치. [결과](reports/RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-CONTINUATION-RESULT.md) | AAB 생성 차단 해소. 산출물SHA `80b534b4d660add400126467368bd3aeb502eafbcab3a4f8debcc3412d0e7742`, 26,418,882bytes. wrapper 후처리 exit1과 strict 인증서 경고는 원본 보존하고 독립 검증으로 구분 | ChatGPT가 동일 AAB·경고·입력보존 증거 검토 후 L1 최종 판정. Play 내부 테스트 업로드/실기기QA는 사용자 별도 승인. 기존 서명/STRICT 보호 유지·추가 빌드 불필요 |
| L2 핵심 앱 E2E | BLOCKED → **BLOCKED** | 11/11 `7db57e17317f0076b4de8ee8c60cfddd0294d9cb`, 11/12 기준 커밋에 ChatGPT 검토. 기기 신원·Debug APK 서명/내용만 확인, 설치·녹음0. 소스에서 QA06 vault 비활성·expo-audio 확인. [CAP20 결과](reports/RELEASE-004-PUBLIC-CAPACITY-20-RESULT.md) · [검토](reports/RELEASE-004-PUBLIC-CAPACITY-20-CHATGPT-REVIEW.md) | Google 로그인→vault→질문→M4A 저장·재실행→ASR→생성·분석/오류 복구의 동일 후보 실증 부재. 분석은 후보 계정 경로에서도 거부 | L1의 signed Internal Play 설치본 하나를 선택. 사용자 승인된 테스터·데이터·기기에서 새 녹음·재생·저장, 제한 AI·복구를 실측. AI 검증은 L4/L5의 통제 확인과 별도 승인 이후 진행 |
| L3 무료·구독·권리 | BLOCKED → **BLOCKED** | 11/14 동결 앱88 직접 대조: 무료3·일회성5/15/30 안내/카탈로그, 과거 monthly-33 메타데이터 공존. CAP17 보존 보고도 비구독5/15/30·monthly-33 INACTIVE. [카탈로그](https://github.com/guinevere-dk/just-speak/blob/0e632c59d775e072936044d5dce247ae74fb8cc2/src/commerce/billing/creditPacks.ts) · [운영 과거 확인](reports/RELEASE-004-PUBLIC-OPS-VERIFY-09-RESULT.md) · [서버 후보](reports/RELEASE-003-RESULT.md) | 현재 Play 활성 상태·실제 billing profile UNKNOWN. 구매 확인·예약/차감·복원·환불·RTDN 미실측. 88 개인정보 고지 시행일은 미정(개정안). 유료 권리와 기존 회수·삭제 기록 보존 필요 | 실제 상품·앱 고지·운영 서버 기준을 먼저 일치시키고 시행일/공개 페이지 확인. 소유자가 트랙·테스터·기존 원장 보존 절차 확인 후 별도 승인된 구매/복원/취소·환불/중복 이벤트에서 지급·차감·ACK·RTDN 대사 검증 |
| L4 AI 비용·한도·중단 | BLOCKED → **BLOCKED** | 11/11 CAP17 `3a4c0dd55d0b093682b424aafc5de1b85d2756b8` test-only, CAP18 `d1e5f0b10538737222c67316a2d73f8abfbd761f` 실험 사전검토. 11/08 운영 확인 당시 공유 조직 강제 월 $15, just-speak 프로젝트 한도 없음. [CAP17](reports/RELEASE-004-PUBLIC-CAPACITY-17-RESULT.md) · [CAP18](reports/RELEASE-004-PUBLIC-CAPACITY-18-RESULT.md) · [운영 확인](reports/RELEASE-004-PUBLIC-OPS-VERIFY-09-RESULT.md) | 모든 live 진입점 비용 예약·기동 HOLD·긴급 OFF·복구·경보 미실증. 현재 프로젝트 cap·키 귀속·공급자 usage/실청구 UNKNOWN | 소유자가 전용 시험 프로젝트/키 귀속·강제 한도와 수신 책임자 확인. 사용자 별도 승인 후 비개인 SHA 고정 2파일로 ASR 최대 2회·재시도0, usage/집계/청구 대조. Terra 계수·생성, 운영 적용과 장애 시험은 별도 범위 |
| L5 운영 연결·롤백 | BLOCKED → **BLOCKED** | 11/08 운영 보고 `7ebd789be6f57b39229faf68d3f7707e8c0d7cb1`의 Render 두 배포 관측과 11/04 Track B 실행 전 STOP. Git 후보와 실배포 분리. [운영 확인](reports/RELEASE-004-PUBLIC-OPS-VERIFY-09-RESULT.md) · [Track B](reports/RELEASE-004-RESULT.md) | 현재 배포·Firebase·flag UNKNOWN. 독립 백업/격리 복원, 비용 중단·롤백·알림 실수신 및 운영 책임 미증명 | 소유자가 두 서비스 SHA·비밀 제외 설정/권한·책임자·예비금·독립 저장 위치 확인. 사용자 별도 승인 후 호환 복원과 writer 중단, 알림 수신, 제한 배포·되돌리기에서 권리/비용 원장 보존 검증 |
| L6 Play 정책·심사 | UNKNOWN → **UNKNOWN** | 11/03 `c2b15ca0b3b8aa4c0026ec6ac445f40f2b65e3b8` 과거 Play 관측, 11/04 R2 `9989b475865155a6f77f9d1d7abcc5a6c1d74668` 재확인 불가, 11/06 인증서만 후속 확인. 11/12 공식 일반 정책 확인. [Play 관측](reports/RELEASE-001-PLAY-GATES.md) · [R2](reports/RELEASE-004-PLAY-FOLLOWUP-R2.md) | 계정 경고·이의 결과, Internal/Production 자격, 최신 listing·Data safety·삭제 이행, 심사 결과는 OWNER_VERIFICATION_REQUIRED | 소유자가 Console에서 현재 경고/트랙/버전/필수 선언과 실제 데이터 처리 일치 확인. 필요 시 심사 제출·공개는 사용자 승인. [개인 계정 테스트 요건](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en) · [계정 삭제](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en) · [Data safety](https://support.google.com/googleplay/android-developer/answer/10787469) |

**변화량:** **L1의 서명 AAB 부재 해소 → REVIEW**, 최종 PASS는 ChatGPT가 판정한다. 사용자 횟수·수신 상한 해제 후 R6/R7/R8 실제3회, 이전 포함로컬8회·신규 서명 AAB1개. STRICT 1670→1714pin, 최종341회귀 PASS·source389/Node28,968 불변. L2~L5 BLOCKED/L6 UNKNOWN·PRODUCTION_NO_GO, TASK026/028/TrackB HOLD. 성공 후 빌드/Play업로드/설치/운영 변경/다음TASK 발행0.

## 보존 이력 — 2026-11-14 RECOVERY-03 최초 세션 REVIEW

- 수동 CI 준비3회 중 R1/R2는 Gradle0. R3에서 npm1회 성공·Gradle1회 실패. 공식 도구 이동/정상 Linux 대소문자 파일 오거부를 수리했고 비밀 없는 container 경계를 실제 canary로 확인했다.
- VM별 저장량만 계산하는 결함을 발견해 취소 요청·보완했다. R3 종료 표본4,586,222,563bytes, 세 VM 종료 표본합계5,856,080,275bytes는 전체 누적 peak 증거가 아니다. 회계 불확실성을 숨기거나 새 VM에서 호출 횟수를 초기화하지 않는다.
- 원본·서명·운영·기기 불변, 추가 청구$0 관측. 사후 보완은 합성 검증만이며 실제 재실행0. 결과보고의 최소 후속 묶음은 제안이고 아직 승인·착수하지 않았다.

## 2026-11-14 a3 사전검사 REVIEW — 실행 조건 미충족

- [상세 결과](reports/RELEASE-004-LAUNCH-RECOVERY-02-A3-PREFLIGHT-RESULT.md): 알려진3개 포함 공식9파일·7좌표 검증. 기존812pin/대안3개 유지→821pin 후보. 실행정책 교체0·Gradle0·서명0.
- 기존 공식POM310/module61개 추적에서 초기71좌표 후보 중5개 검증,66후보 및48상속/속성 선언은 미해결. 실제 release graph의 unresolved 수가 아니며, 모든 후보를 필수 JAR로 간주하지 않는다.
- 조건부 승인상 인벤토리 불확실 시 STOP이므로 a3 마지막1회 보존. 누적150분과 원래 baseline 그대로, 상세 최종관측은 보고서 참조. 후속 metadata 완결 및 필요한 시간 증액만 제안하며 미승인이다.
- 460관련시험 PASS, 기존정책·a1/a2증거·동결참조 보존. L1~L5 BLOCKED/L6 UNKNOWN, AAB_READY=false/NO_GO. 다음 TASK 시작0.

## 2026-11-14 A2 검토·사용자 조건부 a3 승인 — 현재 유효

- [a2 결과](reports/RELEASE-004-LAUNCH-RECOVERY-02-A2-RESULT.md)·[ChatGPT A2 검토](reports/RELEASE-004-LAUNCH-RECOVERY-02-A2-CHATGPT-REVIEW-20261114.md) 기준: 기존POM오거부 해결, 435관련시험 PASS, 실제 a2 1회/strict 안전중단. graph0·signedAAB0·관문0/6.
- 사용자 **`조건부 통합 승인`**: Kotlin serialization-compiler-plugin-embeddable2.1.20 JAR/POM과 gson-parent2.8.9 POM **3개를 cache 관측값만으로 신뢰하지 않고 공식 배포 원문·해시/출처 검증**, 공개 bootstrap/포함 plugin의 추가 missing 가능성을 **a3 전에 정적 전이 조사**, 각 정확한 파일/GAV별 독립 확인 가능한 pin만 최소 증분. 기존812pin의 교체/삭제·Gradle `--write-verification-metadata` 결과 자동신뢰·전면 verification 완화 금지. 사전조사 미완료면 실행하지 않는다.
- 예산: 기존 전체작업시간**110분48.296초**(2026-11-14 13:11:42 KST 최종관측)를 승계한 누적한도 **150분(+30)**, a3 **단1회/Gradle 자체≤20분**. 추가 batch 2/3 소진·PhaseA1/1, a4/새 재시도 미승인. 기존 hostRX8GiB, 새root10GiB, 비용0원, C:여유 시작12GiB/실행중8GiB+128MiB 보호선 불변. 예산/공식 무결성/안전 경계 미충족 시 즉시 STOP.
- **파일삭제·캐시교체·키/P12/DPAPI·사용자자료·운영DB/Firebase/Render·유료AI·Play·실결제·실기기/서명AAB 미승인.** 공유OS의 하드 격리/강제 egress 미증명, publisher PGP 미검증 위험은 남는다. a3 이후 새 missing 발생해도 자동 해시 등록/재호출 금지. L1~L5 BLOCKED, L6 UNKNOWN, AAB_READY=false, PRODUCTION_NO_GO 유지.

## 2026-11-14 ChatGPT RECOVERY-02 검토 및 RECOVERY-03 방향 전환 — 현재 유효

- [RECOVERY-02 A3 REVIEW](reports/RELEASE-004-LAUNCH-RECOVERY-02-A3-PREFLIGHT-RESULT.md)는 공개9파일·821pin후보·460테스트를 인정하되 실제 그래프0/AAB0, 정적 후보66좌표/상속48선언의 **실제 Gradle 선택 requiredness 미증명**. [ChatGPT 검토](reports/RELEASE-004-LAUNCH-RECOVERY-02-A3-CHATGPT-REVIEW.md): **PARTIAL_ACCEPTED / NO_GO**, 누적240분(+90분) 제안 미승인. 02 graph a3 0/1, 종전 150분 회계·원본 증거는 고정/HOLD.
- 사용자 선택: **격리 경로 전환** 뒤, **앱88의 실제 Release AAB가 목적이고 환경 선택은 Codex 자율**인 결과 중심 지시로 재확인. [RECOVERY-03 READY](tasks/RELEASE-004-LAUNCH-RECOVERY-03.md) / GPT-6 Astra Ultra. 안전한 실제 Gradle 선택 결과·필요 공식 무결성을 사용해 비서명 Release AAB 후보를 우선 확보한다. 무제한 소스 실행·캐시 자동신뢰·기존 pin 완화/삭제는 금지.
- **독립된 새 작업 경계:** 공개·무비밀·검증된 격리/신뢰 경로에서 Gradle 총2회·각20분 이하, 활동120분/hostRX8GiB/root10GiB/비용0원, 시작 볼륨 여유12GiB·실행중8GiB+128MiB. 이전 a3 호출/시간은 새 작업으로 전용하지 않는다. 사용자 원본·키/P12/DPAPI·녹음·운영 DB·기존 cache 보존, signed AAB0/1 자동사용 및 Play·운영·실기기·실과금·유료AI·삭제 미승인. 서명/배포는 별도 사용자 승인.
- **AAB_READY=false / PRODUCTION_NO_GO**, L1~L5 BLOCKED, L6 UNKNOWN, 해제0/6. 정상 비서명 AAB만 획득하면 `UNSIGNED_AAB_CANDIDATE`이지 Play-ready/GO가 아니다.

## 2026-11-12 이전 ChatGPT 검토·Phase A READY 승인 기록 (새 실행 증거0)

- [LAUNCH-RECOVERY-01 검토](reports/RELEASE-004-LAUNCH-RECOVERY-01-CHATGPT-REVIEW.md): **PASS / DOCUMENTED_CRITICAL_PATH_ONLY**. 기존 6개 관문 상태 **변화 0/6**. L1~L5 BLOCKED, L6 UNKNOWN 유지.
- [LAUNCH-RECOVERY-02](tasks/RELEASE-004-LAUNCH-RECOVERY-02.md): **READY / USER_APPROVED_PHASE_A_GRAPH_ONLY**. 2026-11-12 사용자 “승인한다”로 공유 Windows의 잔여 파일·네트워크 접근 위험을 명시 수용했다. 관측형 시간30분·호스트 수신8GiB·새 root10GiB, 비용0·재시도0으로 비서명 real release graph 최대1회만 허용한다. 실행 증거는 아직0이다. 기존 signed AAB0/1·graph0/1은 READY 전까지 미소진이다. 실제 AAB build+sign, Play Internal 업로드는 별도 승인.
- L1은 기술 선행순서상 최우선이지만 L6의 현재 Play 계정·트랙 자격과 정책상 테스트/심사는 **달력상 critical path일 수 있다**. Play Console 현재 상태를 소유자가 별도로 확인할 때까지 공개일 미산정. 구형 계정 경고 이력으로 현재 경고 유무를 추정하지 않는다.
- 위험 경계: QA06 공유 호스트 Debug 실행의 선례는 release graph OS 격리·강제 한도·서명 승인 증명이 아니다. 앱88 원본/runner/키/DB/Firebase/사용자 자료 보존, 기능 OFF.

## 2026-11-12 Phase A REVIEW — 실행 전 중단

- L1 **BLOCKED → BLOCKED**. 고정 Gradle 9.3.1 ZIP 및 wrapper SHA-256은 공식 값과 일치한다. 구성 단계의 Expo 및 Gradle 플러그인 실행 바이트의 출처·무결성 검증이 충족되지 않았다. Gradle/graph **0/1**, AAB 빌드·서명 **0/1**. [Phase A 결과](reports/RELEASE-004-LAUNCH-RECOVERY-02-RESULT.md)
- L2~L5 BLOCKED, L6 UNKNOWN. 전체 변화 **0/6**, 새 runtime 증거0. 내부 테스트·공개 출시 날짜 미산정.
- 최우선은 L1의 서명된 Internal Play 앱88 후보다. 다음 제안은 Gradle과 분리한 부트스트랩 입력 검증이다. 실제 선택 그래프와 전체 closure 확인 후에 Phase B 승인을 검토한다.

## 2026-11-12 이전 ChatGPT REWORK 기록 — bootstrap plugin provenance 우선

- [ChatGPT REVIEW](reports/RELEASE-004-LAUNCH-RECOVERY-02-CHATGPT-REVIEW.md)에서 Phase A 안전 중단은 수용하고 **L1 증거 진전 없음을 확인**했다. 근거 원격 SHA `6bfdbcdd593460d33d3eb9f4d9d95a913b7bc1b4`. Gradle 배포 ZIP/wrapper 해시 PASS는 RN/Expo·Maven bootstrap 전체 코드 신뢰 PASS가 아니다.
- [당시 LAUNCH-RECOVERY-02 task의 §6 (보존 버전)](https://github.com/guinevere-dk/just-speak/blob/a5ddade5c82f81fdcf305e8b8a8418c047ca0eaf/coordination/tasks/RELEASE-004-LAUNCH-RECOVERY-02.md)을 **REWORK / BOOTSTRAP_PROVENANCE_ONLY_FIRST**로 개정했다. npm 설치 바이트와 lock SRI/tarball, Maven 실제 실행 플러그인 전이 좌표·공식 출처/해시를 파일별로 결속한다. 검증된 plugin manifest/Gradle verification metadata는 승인된 일회용 공개 복사본에만 생성한다. 누락 시 파일별 unresolved + STOP; 막연한 전면 감사 반복 금지.
- **기존 2026-11-12 사용자 승인 Phase A 그대로**: 공유 Windows 잔여 위험 명시, 실제 release graph 최대1회, Gradle 실행30분/호스트 IP 수신 8GiB/새 root 10GiB/사전 C: 8GiB/0원/재시도0. 전제 검증 실패면 Gradle **0/1 유지**, 검사 통과 시만 기존 1회 가능. AAB 빌드·서명 **0/1 미소진·이번 REWORK에서 실행 금지**, Play/AI/운영 실측 작업 승인 없음.
- **L1~L5 BLOCKED / L6 UNKNOWN / 변화량0/6 / PRODUCTION_NO_GO**. L1 서명된 Internal Play 후보 미확보, L2·L3 E2E 미검증, L4·L5 실제 통제 미실증, L6 현 Play Console 계정/심사 상태 미조회. 내부테스트·공개일 재산정 불가. L6는 기술 P0 순서와 별개로 달력 병목 가능성이 크며 소유자 확인 필요.

## 2026-11-13 사용자 결정 — 한 문장 목표 / Codex 자율 실행

- [최신 RECOVERY-02 한 문장 지시서](tasks/RELEASE-004-LAUNCH-RECOVERY-02.md): **GPT-6 Astra / Ultra 권장**, 최종 목적은 L1~L6을 검증 가능한 출시 GO 관문까지 진전시키는 것이다. 조사·설계·구현·비파괴 검증·일반 재시도와 순서 선택은 코덱스 자율로 맡긴다. 실제 GO를 검증 전에 선언하지 않는다.
- 진행 중 사소한 수단 선택마다 REVIEW로 돌려보내지 않는다. 실제 완료 또는 안전하게 가능한 작업을 모두 마친 핵심 차단/신규 승인 필요 시에만 보고한다. [PROTOCOL](PROTOCOL.md)의 자율 실행 원칙을 따른다.
- **이번 문서 갱신은 새로운 실행 승인 아님.** 공유 Windows Phase A release graph **0/1 미사용(최대 한 번)**·기존 30분/8GiB/10GiB/8GiB 여유/0원/재시도0 조건 유지. AAB build+sign **0/1 미사용**, 이번 문서로 서명·Play 업로드·실결제·실 AI·운영 변경 가능해지지 않는다.
- **L1~L5 BLOCKED / L6 UNKNOWN / 변화 0/6 / PRODUCTION_NO_GO**. 서명된 앱88 Internal 후보가 여전히 없어 내부 테스트·공개 출시 날짜는 미산정이다. 실제 진행 증거가 생기기 전에는 상태를 격상하지 않는다.

## 2026-11-13 실제 실행 REVIEW — 입력 검증 진전, graph 미확보

- **L1 BLOCKED→BLOCKED**, 나머지 L2~L5 BLOCKED/L6 UNKNOWN, 해제0/6. npm259위치/248archive/14,937파일, 공식 도구 및 유한 Maven805정책을 새 공개 사본에 결속했다.
- Gradle9.3.1 graph 전용 **1/1 사용**, 감독42.191초, exit1, 자손0. `org.jetbrains.kotlin:kotlin-util-klib-metadata:2.1.20` JAR checksum이 정책에 없어서 strict 거부. 변조/hash mismatch 아님. probe 진입0, component/edge/variant UNKNOWN.
- 누락1개는 사후 공식 출처·SHA1 대조 및 별도806정책 후보로 보완한다. 실행된805정책·원본·실패 증거는 보존. 미래 미등록 의존성이 없다는 보장은 없고 재실행0이다.
- 신규 root최종4,102,749,437bytes, 종료 보수적 호스트수신3,393,361,477bytes, 실행 중 여유 최저16,085,770,240bytes. 관측 한도 준수, OS 강제격리/egress 통제 주장 없음.
- 운영 연결은 Render 인증 handshake 자료0, Play 승인 전용 Chrome 제공자 사용 불가로 DOM0. 현재 운영/정책 상태를 과거 자료로 PASS 처리하지 않았다.
- 최우선 P0는 여전히 **L1 서명된 Internal 앱88 후보 부재**다. 당시 추가 graph 승인이 필요했으며 아래의 **2026-11-13 추가 0/3 승인 기록**이 최신 권한이다. AAB0/1·서명/Play/기기/실AI·결제·운영 변경 금지와 TASK-026/028·TrackB HOLD 유지.
- [최신 RESULT](reports/RELEASE-004-LAUNCH-RECOVERY-02-RESULT.md) · [실제 영수증](reports/RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/graph-launch-receipt.json) · [검토 증거 색인](reports/RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/review-evidence-index.json). 내부테스트/공개 날짜는 graph·closure·서명 후보와 실제 E2E/Play 외부 관문이 남아 아직 산정 불가.

## 2026-11-13 ChatGPT 검토 — PARTIAL_ACCEPTED / OWNER_APPROVAL_REQUIRED

- [ChatGPT REVIEW](reports/RELEASE-004-LAUNCH-RECOVERY-02-CHATGPT-REVIEW-20261113.md)는 코드·정적검증 진전을 인정하지만 **실제 graph 미확보, 관문 해제0/6**으로 판정한다. 제출 SHA `ffbd5aab7783b627b50cecc735b05f37cc1571c6`. 401 PASS는 Codex 보고이며 독립 재실행하지 않았다.
- 공식 HTTPS와 같은 출처 SHA1로 보완한 Kotlin JAR의 **독립 publisher 서명은 미검증**이며 추가 정책 v4는 미실행이다. checksum mismatch와 구별되는 **missing entry**를 보완하였어도 다음 미등록 입력이 없다는 보장은 없다.
- **검토 당시 Gradle graph 1/1 소진, AAB build+sign 0/1 미소진, 실제 graph0.** 아래 사용자 승인 기록 이전에는 추가 Gradle 실행0을 요구했고 최대3회 묶음 승인을 권고했다. 이 검토 자체는 승인이 아니었다.
- INTERNAL_TEST_READY=false, AAB_READY=false, L1~L5 BLOCKED/L6 UNKNOWN. 서명 후보·실기기/Play/AI/운영 검증 모두 별도 관문이다.

## 2026-11-13 사용자 추가 승인 — 비서명 release graph 진단 최대3회

- 사용자가 **`최대 3회 승인`**을 명시 선택했다. 이전 Phase A graph **1/1 소진은 그대로**, 새 추가 승인 **0/3(미사용)**이며 각 Gradle 시작에서 실패해도 1회 계수한다. 범위는 기존 앱88/runner·공개 검증 사본에서 **release dependency graph-only** 진단에 한정한다. 코덱스는 검증된 체크섬 누락의 개별 보완 및 제한 내 안전한 재호출 순서를 자율 결정한다.
- 사용자는 **공유 Windows 환경의 잔여 파일/네트워크 접근 위험**, 강제 OS 격리·egress 보장 부재, Kotlin JAR의 공식 HTTPS bytes/SHA-256 및 same-origin SHA1 대조는 있으나 **독립 PGP publisher 서명은 미검증**인 점을 인지·수용했다. 이는 임의 dependency 자동 신뢰나 모든 플러그인 검증 완료 선언이 아니다. strict 검증 유지, 출처 불명/실제 checksum 불일치면 추가 실행을 중단한다.
- 새 승인분 **3회 합산** 관측 상한: **wall time 총60분**, 개별 기존 30분, **호스트 IP 수신 총8GiB**, **승인 후 신규 진단 저장 총10GiB**, **C: 여유 지속8GiB 이상**, **실비0원**. 모니터링 실패/상한 초과/범위 외 접근 시 즉시 중단·REVIEW. 앱88 원본·runner·기존 cache·키·Firebase·DB·사용자 자료 보존. **AAB 빌드·서명0/1은 미소진·자동 사용 금지**, Play 업로드/배포·실거래·유료 AI·운영 변경·Track B·TASK-026/028 승인 아님.
- 상태는 여전히 **L1~L5 BLOCKED, L6 UNKNOWN / 관문 해제0/6 / AAB_READY=false / PRODUCTION_NO_GO**. 권한 변경은 기술적 PASS나 출시 일정 확정을 뜻하지 않는다.

## 2026-11-13 추가3회 작업 REVIEW — 공간 미달, Gradle0/3

- 공개 입력39,031개 및809artifact 정책 검증, 누적3회 실행기와 조기 공간 guard 구현, 최종422 PASS. 실제 graph/closure PASS 아님.
- 시작 전 검사 중 C: 여유7,558,717,440bytes로 최소8GiB 미달. 정확한 자체 사전검사 PS만 종료; 시작 표식·cache/temp/output0, 새Gradle0/3 유지. 이전 Phase A1/1과 별개.
- 새공개 도구만 NTFS압축했지만 이후 호스트 공간 하락 원인은 특정하지 못했다. 기존 자료·실패 증거·cache 삭제0. [중단 근거](reports/RELEASE-004-LAUNCH-RECOVERY-02-GRAPH3-EVIDENCE/preflight-space-stop.json).
- 다음 조건은 소유자의 안정적인 C: 여유 확보다(최소8GiB+128MiB, 권장12GiB). 추가3회 호출은 남아 있고 신규 횟수 승인 요청은 없다. 준비~최종 확인33분51.929초를 차감하고 새60분을 부여하지 않는다. 같은 작업 재개 전 시간 차감 결속·입력/원격/공간 재검증 필요.
- L1~L5 BLOCKED/L6 UNKNOWN, AAB_READY=false/PRODUCTION_NO_GO. 서명/Play/기기/AI·결제·운영·TASK026/028/TrackB는 자동 재개하지 않는다. 내부테스트·공개일 미산정.

## 매 지시서/REVIEW에 적용할 추적 규칙

1. 먼저 이 파일·[CURRENT](CURRENT.md)·최신 결과보고서·실제 원격 SHA를 대조한다. 날짜만 새로 쓰고 근거 없는 PASS로 격상하지 않는다.
2. **각 관문별 이전→현재 상태, 신규 증거 링크·SHA, 미완료, 현재 단일 최우선 P0, 다음 행동/승인 주체**를 기록한다. 시험이 없었다면 변화없음/NOT_RUN 명시.
3. **목표 중심 단일 REWORK/READY**는 출시 관문을 직접 진전시키도록 한다. 임의 CAPACITY 번호·단계별 REVIEW 왕복을 늘리지 않는다. 동일한 실패를 무검증 반복하지 않되 승인된 범위 안의 진단·수정·일반 재시도는 Codex가 자율 결정한다.
4. 지시서는 **결과 중심 한 문장 + 권장 모델/추론 수준**으로 간략화하고, 공통 [자율 실행 규약](PROTOCOL.md)·기존 사용자 승인의 위험/실사용 비용/데이터/배포 경계는 별도로 유지한다. Codex는 REVIEW까지만, ChatGPT가 최종 PASS/REWORK/GO 결정.
5. **누적 차단 3건 우선순위:** (1) 출시에 쓸 signed AAB 부재, (2) 실제 사용 흐름/Play 권리 E2E 부재, (3) 비용·운영 kill switch의 실환경 미증명. 이 순서는 다음 task의 읽기 전용 증거로 재정렬할 수 있으나 이유를 기록한다.
6. 사용자에게 보고할 때 첫 줄에 `출시상태: NO-GO / INTERNAL_TEST_READY / PUBLIC_GO` 중 하나를 쓰고, **원래 11/11 납기 초과**를 GO까지 보존한다.
7. 새 납기는 **필수 관문별 소요/외부 심사 의존을 근거로 제시**한다. 근거 없는 다음날 배포 약속과 실제 Play 심사 승인 시각 확약을 금지.
8. 현재 signed AAB0/1 미소진·Phase A graph1/1 소진·추가 graph2/3 소진. a2 한정 승인은 사용했고 **a3는 조건 미충족 HOLD**, 기존 조건부 승인 잔여1회다. 사전검사 완결 및 정확한 증분정책 검증이 필요하며 시간 증액은 별도 승인 사항이다. 원래 시간/수신baseline과 모든예산차감 보존. 실제AI·Play구매/배포·Firebase/Render/운영DB변경·삭제는별도승인.

## 이전 근거

- [CAPACITY-20 결과](reports/RELEASE-004-PUBLIC-CAPACITY-20-RESULT.md) · [ChatGPT 검토](reports/RELEASE-004-PUBLIC-CAPACITY-20-CHATGPT-REVIEW.md)
- [CAPACITY-18 사전검토](reports/RELEASE-004-PUBLIC-CAPACITY-18-RESULT.md)
- [CAPACITY-13 선예약 후보](reports/RELEASE-004-PUBLIC-CAPACITY-13-RESULT.md)
- [QA06 Debug APK 결과](reports/RELEASE-004-QA-AUTONOMOUS-06-REWORK-RESULT.md)
- [SELECTION-04 AAB release graph 차단](reports/RELEASE-004-LOCAL-AAB88-SELECTION-04-RESULT.md)

## 이번 문서 승인 범위

이 상태표는 **문서 기반 출시 위험 추적**이다. AAB·Release/Play·실 OpenAI/결제·운영·사용자 데이터 접근을 개시하지 않는다.


## 2026-11-14 정리 후 재개 REVIEW

승인된 QA RAM1개2.5GiB 정리로 공간 관문을 해소하고 새 Gradle1/3을 실행했다. strict verification이 Kotlin serialization1.9.24 플러그인 POM의 실제 SHA256 불일치를 차단했다. task 진입/graph0, mismatch 이후 pin수정/재호출0. 자손0,425개 회귀PASS. 실제 입력/실행은 진전했으나 **L1~L5 BLOCKED, L6 UNKNOWN, 관문 해제0/6**과 AAB_READY=false/PRODUCTION_NO_GO 유지. 단일 최우선 P0는 L1의 실제 release graph/서명 Internal88 부재다. 해당 POM1좌표의 공식 배포 바이트·의미 비교와 별도 정책 검토 및 시간예산 재산정이 최소 후속 경계다. AAB/서명0/1, 기기/Play/Render/AI/결제0, 모든 HOLD 유지. [RESULT](reports/RELEASE-004-LAUNCH-RECOVERY-02-RESULT.md) · [실제 실패 증거](reports/RELEASE-004-LAUNCH-RECOVERY-02-RESUME-EVIDENCE/checksum-mismatch.json). 출시일은 actual graph/closure·서명·E2E·운영/Play 관문이 남아 미산정.

## 2026-11-14 공식 POM 원인·예산 검토 REVIEW

공식 두 POM과 과거expected/actual가 각각 byte 일치하고 직접의존성도 같다. 사전Portal우선과 실제포함빌드Central우선의 불일치가 확인됐다. 정확한POM1개의 검토된두SHA 허용을 권고하지만 이번신뢰적용0·Gradle0이다. 시간은과거누적과이번준비를승계하는총120분,a2한회최대20분,Cfree12GiB진입을제안하며미승인이다. network8GiB/root10GiB/비용0·AAB0/1·모든HOLD와관문상태유지. [상세검토](reports/RELEASE-004-LAUNCH-RECOVERY-02-POM-REVIEW-20261114.md).

## 보존 이력 — 2026-11-14 a2 사용자 조건부 통합 승인 (소진, 최신 a3 조건과 구분)

- [공식 POM 비교](reports/RELEASE-004-LAUNCH-RECOVERY-02-POM-REVIEW-20261114.md)에서 Portal 707bytes SHA256 `e15425b74ed3c48d6aee0f21deef4c4399e96d5e25677bf155954d3816116482`, Central 1509bytes SHA256 `b24f5df79d10a8df52b0c7fc2766ec4907ab8c3cefe2b95082c95f3f870a0327`는 동일한 정확한 marker POM의 같은 선언·다른 설명 메타데이터임을 확인했다. 배포자 PGP와 실제 HTTP/TLS origin 독립증명은 여전히 없다. 검토 범위 외 JAR/POM은 동일하게 strict 검증한다.
- 사용자는 공유 Windows의 잔여 파일·네트워크 접근/OS hard isolation 부재 및 독립 배포자 서명 미검증을 알고 **`조건부 통합 승인`**을 선택했다. 정확한 POM **한 건**의 기존 hash를 유지한 `also-trust` 하나만 신규 허용(실제 정책 적용은 아직0), 전체 원본 pin의 교체·삭제/자동 신뢰는 금지. [ChatGPT 검토·승인 기록](reports/RELEASE-004-LAUNCH-RECOVERY-02-POM-CHATGPT-REVIEW-20261114.md).
- 추가 3회 중 이전 a1 **1/3 소진**, **a2 1회만 승인(Gradle 자체 최대20분)**, a3HOLD. 원래 물리호스트/준비 baseline부터 **모든 이전 시간·POM 검토 및 이후 준비·검증·실행을 차감하는 누적 wall time 120분**으로 확대(+60분). 누적 host RX8GiB, 새 batch root10GiB, 비용0원 불변. **진입 전 C:여유≥12GiB, 실행 중≥8GiB+128MiB**. 09:50 당시 C:여유 약8.54GiB라 실행조건 미달; 공간을 먼저 검증하되 **파일 삭제/정리 권한 없음**, 미달 시 Gradle 전에 중단한다. 원본 runner/앱/cache/실패증거/키·데이터 보존. 별도 승인 바인딩·회귀 검증 필수.
- **L1~L5 BLOCKED, L6 UNKNOWN / 해제0/6 / AAB_READY=false / PRODUCTION_NO_GO.** 서명/AAB/Play/기기/실과금/Render/Firebase·운영 DB/TASK-026/028·Track B HOLD. 새 승인 자체가 출시 PASS나 AAB 사용 권한은 아니다.

## 2026-11-14 a2 실행 REVIEW

정확한 POM 대안 적용과435회귀시험을 완료하고 승인된a2를한번 실행했다. 기존POM오거부를넘어 포함플러그인컴파일까지진전했으나 공개입력3개미등록으로strict중단했다. 실제Release graph없음, exit1/자손0. 누적추가2/3·a3HOLD, AAB0/1·운영/Play/기기/유료기능0. [a2결과](reports/RELEASE-004-LAUNCH-RECOVERY-02-A2-RESULT.md). 이전표와같이L1~L5 BLOCKED/L6 UNKNOWN, 관문해제0/6. graph/closure·서명후보·E2E·운영/Play관문이남아 출시일미산정.
