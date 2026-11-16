# Account 최초 암호화 백업 실행안

2026-11-16. 현재 상태는 **로컬 구현·합성 검증 완료 / 실제 서버 도구 전송 승인 대기**다. 이 문서 자체는 실행 승인이 아니다. 기존 앱/서버 배포나 writer 설정을 바꾸지 않는다.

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

## 해석 한계와 남은 조건

- 캡처 성공은 단일 서비스의 관측상 조용한 창이다. writer 강제정지·두 서버 공통 시점·외부 결제 정산 완료를 뜻하지 않는다.
- 키 봉투 인증은 세 키의 복구 가능한 보존이다. 앱의 모든 암호화 DB행 복호화 및 전체 앱 복구 시험과 구분한다.
- Windows 복원은 private ACL 기반 별도 파일 검증이다. 독립 OS sandbox나 OS egress 강제 차단은 아니다. 기존 Linux guard를 바꾸지 않는다.
- Wormhole은 PAKE 암호화 세션이다. 기본 WS 릴레이를 TLS라고 설명하지 않는다. 릴레이가 연결 metadata를 볼 수 있다. [Render 공식 파일 전송 안내](https://render.com/docs/disks#transferring-files).
- 휴대폰 키 보관·회수, Gateway 보존 범위, 정기 자동화는 별도다. 이번 백업 하나로 모든 출시 관문을 PASS 처리하지 않는다.

## 필요한 명시 승인

자동 승인 검토가 공개 kit 전송을 기존 Render 읽기 전용 범위 밖의 원격 파일 생성으로 거부했다. 도구 설치 승인을 원격 쓰기 승인으로 확대하지 않고 중단했다. 다음을 한 묶음으로 승인받은 뒤 진행한다:

> Account 서버의 새 임시 폴더에 검증된 공개 검사 도구를 전송·실행하고, 현재 DB11개와 데이터 복호화 키3개를 읽어 새 암호화 사본을 만들며, 기존 PC 키를 인증된 암호화 세션의 서버 메모리에만 전달하고, 암호문을 이 PC에 수신·별도 복원하는 각1회 작업을 승인한다. 운영 소스·설정·원본 DB/키·Play/Render 배포·유료 AI·기존 자료 삭제는 제외한다.
