# RELEASE-004 — Account 실제 백업·PC 복원 완료

**REVIEW / ACCOUNT_BACKUP_AND_RESTORE_VERIFIED.**

2026-11-16 R3 실패 원인을 수정한 R4에서 **실제 DB11개·데이터 키3개 암호화 백업, PC 수신, 별도 복원 검증까지 성공**했다. DB 사본626,688bytes·135행, 암호문 ZIP642,485bytes이며 실제 복원은 **98.144초·exit0**으로 완료했다. 반환 영수증과 별도 `restore-complete.json` SHA도 일치한다. [공통 구조화 증거](RELEASE-004-BACKUP-EXECUTION-R3-R4-EVIDENCE.json). Codex 최종 PASS나 전체 출시 GO 판정은 아니다.

PC 암호화 백업 위치: `C:\MyOPIcBackups\server\pc-20261116t020530-451a828b\account`. 별도 복원 검증본: `C:\MyOPIcRestoreChecks\pc-20261116t020530-451a828b\account\data`. 키·DB 본문과 암호문 자체는 Git에 올리지 않았다.

## 승인과 범위

사용자는 “회수 무제한 승인. 성공할때까지 진행해”라고 명시했다. 이전 실행1회·실패 후 재시도 금지는 **같은 Account 백업 생성·PC 수신·별도 복원 검증 범위에서 해제**됐다. 횟수만으로 추가 승인을 요구하지 않는다. [최신 실행안](../../docs/ACCOUNT_BACKUP_TRANSFER_EXECUTION.md)의 최신 승인 절이 과거 R1/R2 기록보다 우선한다.

고정 Account 서비스 `srv-db9j7ndg1s2s738ts8mg`, 배포 `4e1b54c6ebf53bd7ef6f347be3e65441c829563e`, 세대 `pc-20261116t020530-451a828b`, 기존 PC 복구 키, 현재 DB11개·데이터 복호화 키3개를 유지한다. 매 시도는 새 private 요청·incoming·서버 작업 폴더를 사용하고 이전 결과와 부분 출력은 보존한다. 기존 키 재생성·원본 DB/음성 삭제·원본 쓰기·기존 ACL 완화·운영 배포·설정 변경·유료 AI·결제·Play·Gateway 작업은 이 범위에 포함하지 않는다.

## R3에서 확인한 사실

- 공개 toolkit 구현 기준은 `f7213fb3d695c44b4517713e1fc2651e95cc3844`다. ZIP **43,067bytes**, SHA256 `27ba2c60b6e4e2cf533eed50a4aa1e8818edecd50afb95256e55e794a6903358`. [생성 영수증](RELEASE-004-BACKUP-EXECUTION-R3-R4-EVIDENCE.json)과 [송신 영수증](RELEASE-004-BACKUP-EXECUTION-R3-R4-EVIDENCE.json)은 PC 송신 exit0·159.29초를 기록한다.
- [R3 공개 서버 결과](RELEASE-004-BACKUP-EXECUTION-R3-R4-EVIDENCE.json)는 `keysReceived:true`, `captureChildAttempted:true`, `captureChildStarted:true`를 기록한다. 자식 exit1, Node stage `PACKAGE`, 코드 **`QUIET_CAPTURE_WAL_SIDECARS_REQUIRED`**가 비민감 allowlist를 통해 보존됐다. [PC 결과](RELEASE-004-BACKUP-EXECUTION-R3-R4-EVIDENCE.json)는 `MEMORY_KEY_TRANSFER_FAILED`, phase `CHILD`다.
- 후속 metadata 관측에서 `subscription-sales.sqlite` **45,056bytes**에는 WAL/SHM 두 sidecar가 모두 없었고, 다른 DB10개에는 두 sidecar가 있었다. 이 관측은 파일 본문 읽기 없는 진단이다. R1의 새 임시 폴더 setgid 문제와 같은 실패로 분류하지 않는다.
- 고정 소스의 실행 순서상 해당 STOP은 초기 데이터 키3개 및 main DB11개/관측 WAL digest 루프 뒤에 발생한다. 이는 **소스에 근거한 도달 범위 추론**이며, 서버 원문 영수증의 `protectedReads:UNKNOWN_UNTIL_SUCCESS`를 성공 값으로 바꾸지 않는다. 최종 원본 불변 검사·암호화 패키지 완성·독립 수신 검증은 완료되지 않았다.
- R3의 실제 캡처 시도는 실패했다. 이 실패 자료를 실제 백업 영수증으로 사용하지 않는다. [새 요청 준비 영수증](RELEASE-004-BACKUP-EXECUTION-R3-R4-EVIDENCE.json)은 이전 요청·키·incoming을 덮어쓰지 않는 신규 경로 계약을 기록한다. pairing code·키 본문·raw stderr는 이 보고서에 넣지 않는다.

## R4 공개 입력과 closed-WAL 수정

수정 커밋은 **`3e259c80269aebd2459ee82280853810824a587d`** (`fix(recovery): capture closed WAL databases without source sidecars`)다.

WAL 헤더이면서 두 sidecar가 모두 없는 DB는 원본을 SQLite로 열지 않는다. no-follow byte reader로 새 private sibling 폴더에 독점 생성한 사본을 복사하고, 원본/사본의 크기·hash·identity를 대조한 후 **검증된 사본만** journal mode를 정규화해 연다. sidecar가 한쪽만 있는 상태, 입력/파일목록/디렉터리 관측 변화, 사본 변조는 계속 거부한다. 새 plaintext staging과 실패 사본은 보존하며 그 존재만으로 완료를 판정하지 않는다.

캡처 영수증의 `observedVersions.readerProvenance`는 `SOURCE_CONNECTION`과 `VERIFIED_PRIVATE_COPY`를 구분한다. 사본의 `data_version`을 원본 커밋 관측으로 표현하지 않는다. PC intake도 정확한 필드와 두 enum만 허용한다. 이 capture metadata는 복원 요청에 복사되지 않으므로 기존 복원 baseline 계약은 유지된다.

| R4 공개 입력 | 확인값 |
|---|---|
| 공개 ZIP | **44,725bytes** |
| ZIP SHA256 | `49b7b18e665eff13cef89ce47bdbf60d28c3c865a20db2349ce3f4062ac6feb8` |
| Manifest SHA256 | `7d985166313b5d06704c0ba77f08e6a2ef8f3df843f6a0a52440d53fca2188ee` |
| Node 프로그램 | 48,712bytes / `1905aeeb06de0458dd8866f6a9ae78985c07f24b89e14ca600cf9f154658bee2` |
| 공개 프로그램 runtime 계약 | Node24.22.1 / SQLite13.0.3 / TypeScript6.0.3 / 앱 runtime import0 / stdin 최대4,096bytes / 서버 외부 deadline120초 |
| PC toolkit 송신 | `PUBLIC_TOOLKIT_SENT`, exit0, **43.886초** |

근거: [R4 생성 영수증](RELEASE-004-BACKUP-EXECUTION-R3-R4-EVIDENCE.json), [공개 빌드 manifest](RELEASE-004-BACKUP-EXECUTION-R3-R4-EVIDENCE.json), [toolkit 송신 영수증](RELEASE-004-BACKUP-EXECUTION-R3-R4-EVIDENCE.json). 위 송신은 **공개 도구 전송**이며 실제 DB 암호문 수신 영수증이 아니다.

## 완료한 로컬 검증과 PC 보완

| 범위 | 확인 상태 |
|---|---|
| closed-WAL 수정 회귀 | **58개 서로 다른 테스트 PASS**. 최초57 PASS와 sandbox junction EPERM1건을 구분하고, 해당1건만 승인된 범위에서 재실행해 PASS. 필터된46건을 성공수에 더하지 않음. TypeScript 검사 PASS |
| 공개 builder | stdin guard4건과 source pin 불일치 거부 PASS. fsCalls0/runtimeModuleLoads0/serverRuns0인 모의 경계 검증 |
| 재시도 준비 helper / 기존 키 전달 wrapper | **23 checks /15 checks PASS**. 실제 pairing code는 Read-Host 이후 같은 프로세스의 메모리 변수로만 전달; 실제 code를 외부 프로세스 argv로 넘기지 않음 |
| intake `readerProvenance` 회귀 | **31 PASS /1 SKIP**. 새 필드·enum 수용과 누락/알 수 없는 값/잘못된 타입 거부. SKIP은 합성 hardlink 생성이 환경에서 거부된1건 |
| Windows private 복원 | **5/5 PASS**, 전체187.811초. 합성 DB11개·키3개와 별도 Gateway 경로를 포함한 역할 검사는153.386초; 복원 파일과 완료 영수증 SHA 일치 |
| 복원 stdout/stderr·drain 경계 | **6/6 PASS**. 상한값 성공/초과 거부 및 열린 파이프 대기 종료/EOF 완료 |
| 새 암호문 수신 guard | Python mock8 +PowerShell mock5 = **13 PASS**. 핀 고정된 실제0.24 CLI로 공개49bytes 전송 **2 PASS**; 최신 sender/receiver exit0·4.860초. 앞선 sender 기동 권한 실패2건은 보존하고 성공수에 포함하지 않음. 개인 자료/운영 서비스 접근 없는 시험 |
| 런타임 사전 확인 | PC Node24.15.0, PowerShell7.6.9, TypeScript6.0.3, better-sqlite3 13.0.3. native `prebuilds/win32-x64.node` 로드 성공; 이 사전 확인에서는 DB를 열지 않음 |

Windows 복원은 파일별 ACL 검사를 생략하지 않고 시간 한도를 보완했다. 합성 디렉터리 ACL helper 3회는 각각1,680/1,289/1,309ms였고, Account DB11 경로는 약85회 helper 호출이 필요하다. 기존 PC 내부90초/외부120초 제한은 충분하지 않을 수 있었다. **PC 복원 내부 협조적 검사300초**, **Node 시작부터 출력 drain까지360초**, 종료 필요 시 최대5초 wait로 수정했다. stdout4,096자·stderr1,024자 상한을 스트리밍 중 적용하고 원문 오류를 노출하지 않는다. 서버 캡처60초·서버 Node120초·키 전달180초는 변경하지 않았다.

[복원 시간·합성 검증 증거](RELEASE-004-BACKUP-EXECUTION-R3-R4-EVIDENCE.json)의 `tests.windowsRestore`에 원본을 포함했다. 원본 로컬 `windows-restore-timeout-validation.json` SHA256은 `485b29c32c9faaf55107085751220bfa240c6b26158bbdc7903cac5a916640aa`이며 공통 증거 파일 자체의 SHA가 아니다. 초기 Jest 기본 선택의0건은 PASS가 아니며 명시적 `**/windowsPrivateRestore.test.ts` 선택으로 실행한 최종5건만 위 수치에 반영했다.

PC 구현 커밋은 **`71dfd270117cf09a56680220e04fe97f1bc453e8`**이다. wrapper SHA256 `9b16c89d8171b8380e5774a56067d84351ba7b487ec0c013461c531900a78ba6`, intake SHA256 `731960a0b2ee7aa83189770e9bd39f7965c446cddb1aa0dbb59c55cd037671c8`의 검증본으로 실제 실행했다. TypeScript 및 diff 검사가 통과했다.

실제 공개 CLI 합성 시험 재현 도구는 **`fecd4eddc0918e8a3cbffe855dcb49d5b5ec39c8`**에 별도 보존했다. 정본 `npm run workspace:check`는 협업 HEAD `1cf7f68a99a216a2e61cd2beeb508935c9b538ba`, v1.1.9(88), release82 계보에서 PASS다. 기존 사용자 미추적 파일은 포함하거나 수정하지 않았다. 공통 증거 파일 SHA256은 **`cf5103f20b676e2561174a201d317401d97f2bc8ee9153124a58773359167878`**이며 독립 검토에서 실제 공개 영수증11개와 일치·민감정보 없음이 확인됐다.

새 암호문 수신기는 일반 Wormhole CLI의 기존 대상 삭제/덮어쓰기 동작을 사용하지 않는다. 정확한 파일 offer·예상 크기/SHA, exclusive 임시 파일, 쓰기 전 byte 상한, 최종 hash 및 Windows no-clobber rename을 적용하며 text/directory offer를 거부한다. 코드는 stdin으로만 전달하고 CLI 출력은 제한 내에서 폐기한다. 설치된 수신 모듈은 import 전 경로·regular/nlink·크기·SHA를 검사하고 import 후 재검사한다. 이 설명은 구현 경계이며 **실제 R4 수신 성공 증거가 아니다**.

## 실제 R4 캡처·PC 수신·intake 성공

R4 신규 요청 준비 후 PC 메모리 전송 결과는 `KEYS_CONSUMED_ACKNOWLEDGED`이며 Account 서비스·배포·세대가 일치한다. 실제 키는 CLI 인수/환경에 넣지 않았고 raw 출력은 노출하지 않았다. 서버의 독립 `ENCRYPTED_BACKUP_RECEIPT`는 다음 완성 패키지를 기록한다. 실행 담당자는 서버 Shell의 **`ACCOUNT_CIPHERTEXT_SENT`, exit0**를 직접 확인하고 CUA를 종료했다.

| 실제 패키지 | 독립 영수증 값 |
|---|---|
| DB / 행 / 데이터 키 | **11 /135 /3** |
| 사본 plaintext 합계 / ZIP | **626,688bytes /642,485bytes** |
| ZIP SHA256 | `aa16cad0e862fc9ffd945749e4aac28d98f08dc4b4b1d4e2d1e220db2c307470` |
| metadata SHA256 | `0b93653d086d631613a635c5a568c15867ef466f1c4d5a5e691a0b685852704f` |
| capture receipt SHA256 | `649d02a0865b5f26cf6eec7532f0479239ab8a7e5cc5f27c2c34fdecd133ffaa` |
| baseline SHA256 | `95c8017419f0e2435ff71ddb9aa19d213fc6af780522de0b8979dd13a18f77fb` |
| snapshot receipt SHA256 | `b7175eb9da70c4d43cc5e98b6a4ceebc5df925a64ce25ea0919bc58537daf680` |
| key-envelope SHA256 | `031559237c72f427aa51ca2e509b74c2ed60f6ca36b036e3e71f59f883bc2c1d` |

독립 공개 서버 영수증 파일의 SHA256은 `bc6aebdb9715f560bb3f2366891b90607bbe87ceee7e449beb47957cc09e63d7`이다. 원본 식별자는 `artifacts/account-intake-ready-20261116/public-server-receipt.json`이며 안전한 사본은 [공통 증거](RELEASE-004-BACKUP-EXECUTION-R3-R4-EVIDENCE.json)에 보존한다.

PC 수신 후 intake가 exact15 ZIP항목과 독립 hash·기준선·inventory·세대·키 descriptor를 검사해 `ACCOUNT_CIPHERTEXT_RECEIVED_HASH_VERIFIED`를 반환했다. ZIP SHA는 서버 영수증과 일치한다. 생성된 복원 요청 SHA256은 **`170689c0c50f4c010add94e0b780fc1aaf909c89dde89ac9bf85639b46520265`**다. intake 영수증의 `restoreExecuted:false`, `keysRead:false`, `applicationStarted:false`를 유지하며 수신 검사를 복원 완료로 표현하지 않는다.

원본 공개 결과 식별자는 `artifacts/recovery-live-account-r4-20261116/actual-transfer-preparation.json`, `actual-memory-transfer-result.json`, `actual-intake-result.json`이다. 개인 사용자명 경로나 pairing code·키 본문은 이 공개 보고서에 옮기지 않는다. 위에 명시한 사용자 승인 백업/복원 위치는 보관 안내용이다.

## 실제 R4 완료 상태

| 관문 | 결과 | 실제 증거 |
|---|---|---|
| R4 서버 toolkit 검증·실제 시작 | **성공** | 고정 배포·공개 kit 결속과 실제 캡처 산출물 확인 |
| R4 실제 키 메모리 전달 | **성공** | `KEYS_CONSUMED_ACKNOWLEDGED`; Account 서비스·배포·세대 binding 일치 |
| R4 Account 암호화 패키지 완성 | **성공** | 독립 서버 영수증: DB11/키3,626,688bytes·135행, ZIP642,485bytes 및 위 digest |
| PC 암호문 수신 | **성공** | 실행 담당자 확인 및 후속 intake의 ZIP SHA 일치; 서버 송신 완료 exit0 직접 관측 |
| PC intake | **성공** | `ACCOUNT_CIPHERTEXT_RECEIVED_HASH_VERIFIED`; 독립 영수증·exact15멤버·기준선 결속 및 새 요청 SHA |
| 실제 Windows private 복원 | **성공** | exit0·98.143622초·stderr 없음·`OFFLINE_SQLITE_RESTORE_VERIFIED`, fileCount11/keyCount3/keyEnvelopeAuthenticated=true, source/baseline/626,688bytes 일치 |
| 복원 완료 영수증 | **성공** | private `restore-complete.json` SHA=`7f2ba0cdacdaf11283855edbc73c4d3aaf11c6f5a19a6f9ab8973dc144d7afed`, 반환 receiptSha256와 일치. `data` 직계 DB11개 합계626,688bytes도 metadata로 대조 |
| 실제 원본 보존 관측 | **성공** | DB/WAL 전후 hash 불변, SOURCE_CONNECTION10개 및 VERIFIED_PRIVATE_COPY1개. SHM reader mark의 byte 불변은 주장하지 않음 |

**ACCOUNT_BACKUP_READY=true / ACCOUNT_RESTORE_VERIFIED=true**로 한정한다. Gateway·휴대폰 키 회수·전체 앱 복원은 포함하지 않았으므로 통합 `BACKUP_READY=false / RESTORE_READY=false / PHONE_COPY_VERIFIED=false / PRODUCTION_NO_GO`는 유지한다. 완료 영수증의 `independentFreshnessVerified=false`·`productionApproval=false`를 보존하며 운영 DB에 이 사본을 적용하지 않았다.

이번 실제 Account 캡처는 **2회(R3 실패, R4 성공)**, PC 키 메모리 전달2회, 암호문 수신1회, intake1회, 실제 별도 복원1회다. R2까지 포함한 실제 캡처 누적은3회(실패2·성공1). 공개 toolkit 전송2회와 공개49byte CLI 시험2회는 이 실제 DB 횟수에 합산하지 않는다. 성공 후 재실행0이다.

실제 전체 서버 캡처 구간의 정확한 소요·전체 네트워크 사용량·증분 청구액은 측정하지 않았다. 공개 toolkit 송신159.290/43.886초, PC intake1.608초, 복원98.144초만 관측값으로 기록한다. 파일 크기를 전체 네트워크 사용량으로 간주하지 않는다. 새로운 유료 자원·배포·유료 AI 실행0이다.

## 보존과 해석 한계

R1/R2/R3/R4 toolkit·실패 작업 폴더·private 요청·incoming·캡처/closed-WAL 사본·암호문·키·DB·검증 증거를 보존한다. 기존 파일 삭제0·전체 재귀 스캔0이다. 로컬 복원 검증의 새 cache 및 합성 fixture4영역은 metadata 기준 **72파일/827,167bytes**이며 보존했다. 추가 저장 집계는 공통 증거의 지정된 신규 영역만 대상으로 한다. C드라이브 여유는 수신 후19,997,491,200bytes→복원 후19,995,004,928bytes이며 동시 작업이 있어 차이 전부를 이번 작업 사용량으로 귀속하지 않는다.

최종 metadata 검사의 최초 경로를 역할 root로 지정해 DB 개수가0으로 나왔으나, 실제 레이아웃인 `data` 하위에서11개·총 bytes와 완료 영수증을 대조했다. 이 조회 수정은 실제 복원 재실행이나 파일 수정이 아니다. timeout/output 합성 검증은 OS가 강제한 전체 프로세스 트리 격리 증거가 아니며 동기 stdin 쓰기까지 강제 종료가 입증됐다고 주장하지 않는다.

캡처는 단일 서비스 관측상 조용한 창이며 모든 writer 강제정지나 Account/Gateway 공통시점을 입증하지 않는다. 과거 rollback/verification JSON2개·credit-pack backup폴더, auth/publisher 자격증명 전체 외부 보관은 범위 밖이다. 키 봉투 인증은 보존된 세 키의 인증이며 모든 암호화 DB행의 앱 수준 복호화·앱 전체 복구를 대신하지 않는다. Windows private ACL은 OS sandbox/egress 강제 차단이 아니다. PAKE 세션의 WS 릴레이를 TLS로 표현하지 않는다. 휴대폰 키 회수·Gateway 보존 범위·정기 자동화는 별도 미완료다. 기존 출시 관문·TASK026/028·Track B HOLD 및 유료 자원 금지 조건은 유지한다.
