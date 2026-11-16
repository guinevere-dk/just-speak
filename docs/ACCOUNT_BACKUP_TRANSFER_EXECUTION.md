# Account 최초 암호화 백업 실행안

## 최신 완료 — 실제 Account 백업·PC 복원 검증 성공

2026-11-16 R3에서 closed-WAL 차단을 확인·수정하고 R4에서 Account DB11개·135행과 데이터 키3개 암호화 패키지 생성, PC 수신, Windows private 복원을 완료했다. 암호문642,485bytes와 양쪽 SHA가 일치했고 실제 복원98.144초·exit0, DB11개·626,688bytes 및 별도 완료 영수증 SHA를 확인했다. [R3/R4 결과](../coordination/reports/RELEASE-004-BACKUP-EXECUTION-R3-R4-RESULT.md).

백업은 `C:\MyOPIcBackups\server\pc-20261116t020530-451a828b\account`, 복원 검증본은 `C:\MyOPIcRestoreChecks\pc-20261116t020530-451a828b\account\data`에 보존한다. 이번 캡처2회(실패1·성공1), 암호문 수신·intake·실제 복원 각1회이며 성공 후 재실행하지 않았다. 기존 키·실패 증거·원본은 보존한다. 아래 과거 중단/한도 기록은 당시 기록이며 현재 재승인 사유가 아니다.

`ACCOUNT_BACKUP_READY=true / ACCOUNT_RESTORE_VERIFIED=true`. Gateway·휴대폰 키 회수·전체 앱 운영 복원은 별도이므로 통합 출시 GO로 확대하지 않는다. 다음 TASK 자동 시작0이다.

## 최신 승인 — 성공까지 자율 재시도

2026-11-16 사용자가 **“회수 무제한 승인. 성공할때까지 진행해”**라고 명시했다. 아래 과거의 실행1회·실패 후 재시도 금지는 이번 승인으로 **Account 백업 생성·PC 수신·별도 복원 검증 범위에서 해제**됐다. 기존 키/원본 DB/서비스/배포 범위와 서버 캡처60초·서버 Node120초·키 전송180초·파일 크기 제한은 유지한다. 횟수만을 이유로 다시 승인을 요청하지 않는다.

PC 복원은 파일별 Windows ACL 검사 약85회에만 기존120초를 넘을 수 있는 실행기 결함을 사전 확인했다. 이 로컬 검증 단계는 기존 모듈이 허용하는300초 내부 제한과360초 외부 종료 제한으로 보완한다. 운영 서버 실행 시간을 늘리거나 원본 데이터 권한 검사를 생략하지 않는다.

실패 코드를 확인하고 합성 검증으로 수정 근거를 마련한 뒤 새로운 private 작업 폴더·요청을 사용해 재시도한다. 이전 시도와 부분 결과는 보존하고 원본 쓰기·삭제·권한 완화·운영 배포·유료 AI·Play·Gateway 작업으로 확대하지 않는다. 성공한 암호문과 실제 복원 증거를 확인할 때까지 승인 범위의 작업을 이어간다.

## 이전 R2 상태 — 원문 보존

2026-11-16 R2 후속. 사용자의 **“진행해라”**에 따라 수정 staging을 재개했다. 새 폴더0700과 공개 ZIP 전송·SHA, 실제 가짜 키 메모리 PAKE는 통과했다. 이어 실제 키 전달 후 Account 캡처가 실패했다. **실제 백업 시도1/1 사용**, PC 암호문 수신0/1·복원0/1이며 자동 재시도하지 않았다. [R2 결과](../coordination/reports/RELEASE-004-BACKUP-EXECUTION-R2-RESULT.md).

## 현재 중단 지점과 최소 재개 범위

- R2 서버는 키 수신 후 `RECOVERY_BRIDGE_TRANSPORT_OR_CONSUMER`로 종료했다. 캡처 작업 폴더는0700·비어 있음이 metadata로 확인됐다. 정확한 자식 stage/code가 조정기에서 유실되어 실제 데이터 키/DB 읽기 범위는 **UNKNOWN**이다. 이전 임시 폴더 권한 문제로 다시 분류하지 않는다.
- 로컬 후속 수정은 검증된 고정 Node STOP 필드와 자식 실행/종료 정보를 비민감 allowlist로 보존한다. 원문 stderr/stdout·키·임의 예외는 노출하지 않는다. 이 수정의 합성 시험은 실제 캡처 성공 증거가 아니다.
- 원격 재개는 **Account 캡처 추가1회**의 구체적 승인 후에만 한다. 동일 서비스/배포·기존 키·DB11/데이터 키3을 유지하고 새 private toolkit/작업 폴더와 새 요청을 사용한다. 실패한 폴더·요청·기존 키를 덮어쓰거나 지우지 않는다. 성공할 때만 미사용 PC 수신1회·별도 복원1회를 진행한다. 한도·실패 후 중단·보존·배포 금지는 아래와 같다.
- 이번 R2에는 새 자동 승인 거부가 없다. 현재 중단 이유는 실제 캡처 실패와 사용된1회 한도다. 프로세스 원인 계측은 로컬에서 검증했으며 서버에 자동 재전송/재실행하지 않는다.

## R1 기록 — 당시 상태 보존

R1에서 사용자가 아래 실행 범위를 **“승인한다 진행해라”로 승인**했다. 공개 toolkit 전송1회는 성공했지만 새 서버 임시 폴더의 정확한 권한 검사에서 중단했다. 당시 실제 백업·키 전달·복원은0회였으며 아래 수치는 R1 시점이다.

## 승인 후 확인한 새 임시 폴더 경계

- Render `/tmp` mode는03777이고, 그 아래 `mktemp`로 만든 이번 전용 폴더는 setgid를 상속해02700이었다. 소유자 일치·ZIP0600·단일 hardlink·40,819bytes와 양쪽 SHA256은 확인했다. exact0700 guard가 압축 해제 전에 거부했다. 이를 데이터 노출이나 ZIP 변조로 해석하지 않는다.
- 원격에서 권한을 바꾸거나 자동 재시도하지 않았다. 새 폴더와 원본 ZIP을 보존한다. 준비한 캡처 코드의 같은 문제는 로컬에서 수정한다: **해당 호출이 방금 만든 빈 폴더만** 소유자·no-follow·fd/path identity를 확인한 뒤 descriptor 기반 `fchmod(0700)`과 재검증을 적용한다. 기존 입력 경로를 인수로 받아 chmod하는 기능은 만들지 않는다.
- 캡처 폴더 준비는 키 수신 handshake **이전**으로 이동한다. 코드의 `public_kit` exact0700 검사는 유지한다. staging도 새 폴더를 만든 직후 같은 경계를 적용한 다음 공개 ZIP을 받아야 한다. 기존 DB/키/서비스 소스/부모 `/tmp` 권한은 변경하지 않는다.
- 아래의 “실패 후 자동 재시도·삭제는 없다” 조건에 따라 이번 실제 실행은 종료한다. 수정본 staging·검증을 재개할 때도 실제 백업·수신·복원 각1회는 미사용 상태이며, 새 메모리 프로토콜 시험을 먼저 통과해야 한다.

아래는 승인된 실행 범위와 보존 조건이다. 서버 배포나 writer 설정을 바꾸지 않는다.

## 검토 가능한 실행 범위

1. 고정 Account 서비스 `srv-db9j7ndg1s2s738ts8mg`, 배포 `4e1b54c6ebf53bd7ef6f347be3e65441c829563e`, Node24.22.1/SQLite13.0.3을 대조한다.
2. 공개 코드만 든 검증 ZIP을 새 `/tmp` private 폴더에 수신한다. 별도 SHA와 파일명·크기·링크를 검증하고 정확한 파일만 생성한다. 서비스 소스/설정/영속 디스크 권한을 수정하지 않는다. Docker·새 서버·설치·배포는 없다.
3. `runAccountBackupReceiver.py synthetic <manifest-sha>`와 가짜 키로 메모리 전달 호환성을 먼저 확인한다. 기존 서버0.12.0→PC0.24.0의 **46byte 파일 전송**은 이미 성공했지만 새 메모리 프로토콜의 실제 버전 간 실행은 별도다.
4. 성공 후 `account` 모드에서 기존 PC private 키 파일을 no-follow/ACL/hash 검사 wrapper로 읽고, PAKE로 인증된 세션에만 메모리로 전달한다. 서버 서비스·배포·세대가 일치하기 전에 키를 보내지 않는다. 코드·키를 Git/CLI 인수/환경/일반 로그에 넣지 않는다.
5. 현재 DB11개를 SQLite backup API로 새 private 폴더에 복사한다. 관측 창 전후 같은 연결의 data_version, 파일목록, DB/WAL hash와 identity가 일치해야 한다. 변경이 보이면 중단하고 부분 사본을 보존한다. 세 데이터 키만 읽어 암호화 봉투에 결속한다. 현재 사용자의 원본 DB·키는 쓰거나 지우지 않는다.
6. 사본의 integrity/FK/schema/table count/hash를 외부 기준선으로 고정하고, 기존 AES-256-GCM snapshot/envelope 형식으로 암호화한다. 기준선·암호문·키봉투 digest를 전송 전에 별도 기록한다. ZIP에는 암호문과 기준선 metadata만 포함한다.
7. PC의 새 세대 `C:\MyOPIcBackups\server\<generation>\account`에 수신하고, 외부 ZIP/metadata SHA·정확한 멤버·경로·용량을 검사해 새 private 폴더에만 푼다. 기존 파일과 충돌하면 중단한다.
8. `invokeWindowsPrivateRestore.ps1`를 통해 `C:\MyOPIcRestoreChecks\<generation>\account`에 복원한다. 키 봉투를 먼저 인증하고 전체 SQLite/기준선 검사를 수행한다. 운영 DB로 복원하거나 앱을 시작하지 않는다.

실행 한도: 최초 Account 백업·PC 수신·별도 복원 각1회. 입력 파일당16MiB, 합계64MiB, 관측 캡처60초, Node 자식120초, 키 전송180초, 암호문 파일 전송300초. 실패 후 자동 재시도·삭제는 없다. 파일 전송 프로토콜은 수신 전 OS 수준 전체 바이트 차단을 보장하지 않으며 검증한 송신 파일과 전후 크기·hash로 한정한다.

## 입력과 보존

현재 DB: account-ai, account-deletions, account-service, accounts, ai-reports, allowances, credit-packs, gateway, operations, subscription-sales, subscriptions의 `.sqlite`와 관측 중 sidecar.

데이터 키: Account `secrets`의 subscription/billing, ai-results, ai-reports 3개. auth-verifier/publisher 자격증명 본문은 읽지 않는다. 기존 PC 준비 키를 재생성하지 않는다.

과거 rollback/verification JSON2개와 과거 credit-pack backup폴더는 정확한 목록으로 원위치 보존하며 현재 DB 백업에 넣지 않는다. 해당 파일의 전후 hash/stat, 폴더의 제한된 직계 metadata만 검사한다. 임의 제외 규칙·와일드카드는 없다. 전체 서버 보관 자료를 모두 이전하는 작업으로 부르지 않는다.

Gateway는 `owner09a.enc`의 출처·역할이 미확정이므로 이번 실행안에서 백업하지 않는다. 기존 전체 파일 거부 규칙을 유지한다.

## 명령과 신뢰 결속

서버 공개 kit: `account-backup.cjs`, `wormholeMemoryBridge.py`, `runAccountBackupReceiver.py`, 파일별 SHA를 포함한 `toolkit-manifest.json`. builder는 현재 공개 TS4개를 원문·컴파일 SHA로 결속한다. 실행 전 현재 구현과 kit의 동일성을 다시 확인한다.

```text
timeout --kill-after=5s 600s python3 -I <검증된-새-임시-kit>/runAccountBackupReceiver.py synthetic <독립-manifest-sha256>
timeout --kill-after=5s 600s python3 -I <검증된-새-임시-kit>/runAccountBackupReceiver.py account <독립-manifest-sha256>
```

```powershell
pwsh -NoProfile -NonInteractive -File scripts/recovery/invokeMemoryKeyTransfer.ps1 `
  -RequestFile <private-transfer-request-account.json> -TrustedRequestSha256 <독립-request-sha256> -ExecutionMode windows-private
pwsh -NoProfile -NonInteractive -File scripts/recovery/invokeWindowsPrivateRestore.ps1 `
  -RequestFile <검토된-복원요청.json> -TrustedRequestSha256 <독립-request-sha256> -ExecutionMode windows-private
```

키 전달 요청은 private 키 폴더의 `transfer-request-account.json`에만 새로 만든다. `version,generation,role,serviceId,sourceSha,code,pythonSha256,senderSha256,bridgeSha256`를 포함한다. 실제 pairing code는 만료되는 비공개 입력으로 취급한다. wrapper의 도구 hash는 검토자가 별도 고정하며 입력 파일에서 임의 새 실행기를 지정할 수 없다.

PC 암호문은 우선 백업 root 아래의 **새 private incoming 폴더**로 받는다. 서버가 전송 전에 출력한 `ENCRYPTED_BACKUP_RECEIPT`는 저장소의 정확한 `artifacts/account-intake-ready-20261116/public-server-receipt.json` 위치에 새로 기록한다. 이 공개 영수증의 독립 SHA를 고정하고 다음 검사에 전달한다. 기존 파일을 덮어쓰거나 key 파일을 영수증으로 지정할 수 없다.

```powershell
pwsh -NoProfile -NonInteractive -File scripts/recovery/receiveAccountPackage.ps1 `
  -ArchiveFile <새-private-incoming/account-backup.zip> `
  -ReceiptFile <위-정확한-public-server-receipt.json-절대경로> `
  -TrustedReceiptFileSha256 <독립-영수증-sha256> -ExecutionMode windows-private
```

검사기는 exact ZIP15항목·총64MiB, 영수증/암호문/metadata의 hash, 기준선의 canonical digest, DB/테이블 목록과 수치, 키 봉투의 inventory·세대 결속을 **새 출력 생성과 키 읽기 전에** 검사한다. 성공 시 생성된 `requestFile`과 `requestSha256`만 위 복원 wrapper에 전달한다. 이 수신 단계 자체는 키를 읽거나 복원을 실행하지 않는다.

## 해석 한계와 남은 조건

- 캡처 성공은 단일 서비스의 관측상 조용한 창이다. writer 강제정지·두 서버 공통 시점·외부 결제 정산 완료를 뜻하지 않는다.
- 키 봉투 인증은 세 키의 복구 가능한 보존이다. 앱의 모든 암호화 DB행 복호화 및 전체 앱 복구 시험과 구분한다.
- Windows 복원은 private ACL 기반 별도 파일 검증이다. 독립 OS sandbox나 OS egress 강제 차단은 아니다. 기존 Linux guard를 바꾸지 않는다.
- Wormhole은 PAKE 암호화 세션이다. 기본 WS 릴레이를 TLS라고 설명하지 않는다. 릴레이가 연결 metadata를 볼 수 있다. [Render 공식 파일 전송 안내](https://render.com/docs/disks#transferring-files).
- 휴대폰 키 보관·회수, Gateway 보존 범위, 정기 자동화는 별도다. 이번 백업 하나로 모든 출시 관문을 PASS 처리하지 않는다.

## 이전 승인 요청 — 이번 사용자 승인으로 해소

이전 자동 승인 검토가 공개 kit 전송을 기존 Render 읽기 전용 범위 밖의 원격 파일 생성으로 거부해 다음 범위를 요청했고, 이번 사용자가 승인했다. 이 과거 거부를 재차 승인 대기 사유로 적용하지 않는다:

> Account 서버의 새 임시 폴더에 검증된 공개 검사 도구를 전송·실행하고, 현재 DB11개와 데이터 복호화 키3개를 읽어 새 암호화 사본을 만들며, 기존 PC 키를 인증된 암호화 세션의 서버 메모리에만 전달하고, 암호문을 이 PC에 수신·별도 복원하는 각1회 작업을 승인한다. 운영 소스·설정·원본 DB/키·Play/Render 배포·유료 AI·기존 자료 삭제는 제외한다.
