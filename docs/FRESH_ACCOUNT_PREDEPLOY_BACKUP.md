# Account 배포 직전 새 백업 준비·실행 결과 — 2026-11-17

**현재: 새 키 준비·Account 캡처·PC 수신/intake·private restore·복원 사본 이행 완료.** 아래 호출 계약과 준비 영수증은 실행 전 준비 당시 기록이다. 당시의 “실제 실행 0” 상태는 과거 증거로 보존하며, 이후 실제 결과는 마지막 절과 [공개 요약](../artifacts/account-predeploy-fresh-20261117-43635591/actual-backup-and-migration-summary-20261117.json)에 구분했다. 캡처 원본은 운영 Account `4e1b54c6ebf53bd7ef6f347be3e65441c829563e`, 이행 후보는 변경 없는 `e070fde59ba363937a70cf569260d6bdb8c0f016`다. Gateway는 이번 새 캡처 대상이 아니다.

이번 고유 세대는 **`pc-predeploy-20261117-43635591`**다. 실행 전 공개 준비물은 [public-build-plan.json](../artifacts/account-predeploy-fresh-20261117-43635591/public-build-plan.json), [public-kit-receipt.json](../artifacts/account-predeploy-fresh-20261117-43635591/public-kit-receipt.json), [실행 준비·검증 증거](../artifacts/account-predeploy-fresh-20261117-43635591/readiness.json)다. 준비만으로 보호 경로가 비었다고 주장하지 않았으며 실제 실행 때 경로·ACL·목적지 충돌 검사를 수행했다.

## 전체 호출 경로

| 순서 / 모듈 | 실제 호출 인자와 결속 |
|---|---|
| 1. `preparePcRecoveryKeys.ps1` | `-Generation pc-predeploy-20261117-43635591 -AllowExistingPrivateRoot`. 기존 private root를 잠그고 ACL·identity를 검증한 뒤 새 세대만 CreateExclusive/CreateNew. 기존 키 세대와 ACL은 변경하지 않음 |
| 2. `runAccountBackupReceiver.py` | 검증한 Linux kit에서 `python3 -I -B runAccountBackupReceiver.py account 3e7cf988c51ab2b9421cb521d47b6fc8b965cbb25f18e8ab8f85dc760e64b95f pc-predeploy-20261117-43635591`. 같은 기존 캡처/암호화 코어 사용, Node24.22.1·better-sqlite3 13.0.3 결속. **Node 캡처 child 제한은 120초**, 이번 실제 **coordinator 전체 외부 감독 제한은 600초**로 구분. 키 전달 대기와 암호문 전송을 포함한 전체 제한을 child 제한과 혼동하지 않음 |
| 3. `prepareAccountTransferAttempt.ps1` → `invokeMemoryKeyTransfer.ps1` | 같은 PowerShell 프로세스의 일시 변수로 `-PairCode $pairCode -Generation $generation -AttemptId $new32Hex -ExecutionMode windows-private`; 반환된 `requestFile/requestSha256`을 transfer의 `-RequestFile/-TrustedRequestSha256`에 전달. 실제 code·키를 새 프로세스 argv/환경·로그에 넣지 않음 |
| 4. `receiveAccountCiphertext.ps1` | `-Role account -Generation $generation -PreparationFile $preparationFile -ExpectedBytes $serverArchiveBytes -ExpectedSha256 $serverArchiveSha -ExecutionMode windows-private`. 예상 bytes/SHA는 독립 서버 영수증에서 취득. Python 파일 전용 수신기의 정확한 archive 이름·크기·SHA·출력 상한은 그대로 유지 |
| 5. `receiveAccountPackage.ps1` | `-Generation $generation -ArchiveFile $preparedArchiveFile -ReceiptFile $receiptFile -TrustedReceiptFileSha256 $independentReceiptSha -ExecutionMode windows-private`. 새 세대·DB11·키3·strict metadata·ZIP 구성 검증 후 새 목적지만 생성 |
| 6. `invokeWindowsPrivateRestore.ps1` | intake가 반환한 `-RequestFile $requestFile -TrustedRequestSha256 $requestSha -ExecutionMode windows-private`. 기존 generic restore를 그대로 사용해 envelope/snapshot 인증·SQLite 검증·완료 영수증 생성. 앱 시작하지 않음 |

변경된 production 모듈은 키 준비·전송 요청 준비·Python coordinator·암호문 수신 wrapper·PC intake 다섯 개다. 여섯 번째 변경 모듈 `createSyntheticAccountIntake.py`는 새 세대 회귀용 합성 fixture만 만든다. 전송 암호·SQLite 캡처·snapshot 암호화·private restore 코어는 재구현하지 않았다.

`$generation`은 위 고정 세대다. `$preparationFile`은 workspace 상대 경로 `artifacts/account-intake-ready-pc-predeploy-20261117-43635591/actual-transfer-preparation.json`, `$receiptFile`은 같은 폴더의 **`public-server-receipt.json`**이다. root가 관측한 공개 응답만 각각 CreateNew로 저장한다. 클라이언트가 주장한 SHA로 독립 서버 영수증을 대체하지 않는다. 각 변수는 직전 검증된 결과에서 받아야 하며 예시 숫자나 이전 세대 영수증을 넣지 않는다.

서버 ZIP은 45,001 bytes, SHA-256 `ea69442946f32997a455ccd77146ca99c6ce20296af3b1c67e9deb38c1f2ea1b`이다. 준비 당시에는 압축 내부 네 파일과 manifest만 검증했고 원격 전송은 0회였다. 이후 실제 1회 전송을 118.306초에 완료했으며 새 private 서버 디렉터리에서 manifest/file hash·0700/0600을 확인했다. working-tree 바이트 해시와 Git의 줄바꿈 정규화된 blob 해시를 혼동하지 않는다.

## 이전 세대와 새 이행 증거

완료된 `pc-20261116t020530-451a828b`와 기존 출력·키·증거는 옮기거나 삭제하지 않는다. 인자가 없으면 기존 세대 기본값과 목적지 충돌 거부가 유지된다. 새 키가 별도 생성되므로 이전 휴대전화 키 사본이 새 키를 포함한다고 주장하지 않는다. 새 키의 별도 보존 상태는 실제 준비 영수증으로 따로 기록한다.

준비 당시 새 캡처 후 이행 상태는 **`PENDING_NEW_PACKAGE_AND_RESTORE_RECEIPTS`**였으며 이 과거 기록은 보존한다. old-generation migration wrapper/child의 검토 해시 `d8d1361e2193795f5334e6817e4f317d1682a8a89905d0644ec659206c0c1b66` / `7fab845d6087304041137fa23304896b992b4ed5c8653564d27766a8e7d093a2`도 그대로 유지했다. 이후 새 독립 package·restore 완료 영수증을 확보한 뒤에만 별도 정적 실행 묶음에 새 generation, 공개 receipt 경로/SHA, metadata SHA, completion SHA, bytes를 고정했다. old4e·candidatee070·source6c·artifact322c 결속과 정확한 치환 diff를 검증했으며 런타임의 임의 pin 우회 옵션은 추가하지 않았다.

Nov16 사본의 실제 이행 PASS를 새 자료의 이행 성공으로 대체하지 않는다. 이번 새 캡처/복원은 현재 시점의 복구 지점을 위한 것으로, 기존 quiet-window의 `allWriterFenceProven:false`를 유지한다. 전체 writer fence·OS 격리·운영 배포 성공을 주장하지 않는다. 관련 합성 fixture·실패 출력은 보존하고 기존 자료 삭제는 하지 않는다.

## 실제 완료 결과

[새 독립 서버 영수증](../artifacts/account-intake-ready-pc-predeploy-20261117-43635591/public-server-receipt.json)은 DB11·키3·626,688 bytes·130 rows, 암호문 ZIP642,503 bytes를 결속한다. PC intake와 99.783초의 private restore가 성공했으며 [복원 결과](../artifacts/account-intake-ready-pc-predeploy-20261117-43635591/actual-restore-result.json)의 완료 영수증 SHA는 `8d3afe089cee6cf82e02accceb73e9140b7acada1d03343139da67cbc0e7a5f8`다.

[새 정적 kit 검증](../artifacts/account-migration-fresh-20261117-43635591/validation-ready.json)에서 Node9·PowerShell19의 distinct 28개가 모두 통과한 뒤 [실제 사본 이행](../artifacts/account-migration-fresh-20261117-43635591/actual-migration-result.json)이 exit0·63.707초로 완료됐다. 복원 원본11파일을 잠근 채 두 새 사본에서 `credit-packs 1→3`, `account-ai 2→3`, `account-deletions 1→3`, `subscriptions 1→2`를 검증했다. 기존 권리·구매·pending/receipt·나머지7파일·원본 불변, 재시작 및 old binary rollback 거부를 확인했다. 이 사본 이행의 앱 시작·네트워크·새 managed-budget DB 생성은 0이며 운영 DB 이행 완료를 뜻하지 않는다.

단계별 원본 파일 SHA·실행 횟수·시간과 예상 밖 기존 source4e 재배포 1회는 [공개 구조화 요약](../artifacts/account-predeploy-fresh-20261117-43635591/actual-backup-and-migration-summary-20261117.json)에 남겼다. 기존 세대·키·증거는 보존했다. 새 키의 휴대전화 사본 검증은 이 묶음에서 확인되지 않았다.
