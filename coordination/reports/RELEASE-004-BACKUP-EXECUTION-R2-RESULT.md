# RELEASE-004 — Account 백업 R2 실행 REVIEW

**REVIEW / PARTIAL / CAPTURE_CHILD_FAILED / PRODUCTION_NO_GO.** 사용자 “진행해라”에 따라 수정된 staging을 재개했다. 새 임시 폴더 권한과 공개 도구 전송, 실제 버전 간 가짜 키 메모리 전송은 통과했다. 이어 실제 PC 백업 키를 전달한 Account 캡처 **1회가 실패**했다. 자동 재시도하지 않았다. 암호문 PC 수신·실제 복원은 실행하지 못했다.

[구조화 증거](RELEASE-004-BACKUP-EXECUTION-R2-EVIDENCE.json) · [승인 범위 및 다음 실행안](../../docs/ACCOUNT_BACKUP_TRANSFER_EXECUTION.md). 이전 R1 보고·실패 폴더·ZIP·키·사용자 자료는 보존한다.

## 실제 수행

1. 협업 원격 `73784c29820394aba8f8107c6e65409c31d9ebf3`, 후보 원격 `458334bcaf59d7de131064fcda0d719e0d04c622` 확인. 정본 `npm run workspace:check` PASS. 실제 실행 입력은 구현 `b49e87affae59d2770e1e95709bbbbb269a79de9`에 결속했다.
2. 고정 Account 서비스 `srv-db9j7ndg1s2s738ts8mg`, 배포 `4e1b54c6ebf53bd7ef6f347be3e65441c829563e`, Node24.22.1/SQLite13.0.3을 확인했다. 새 폴더 `/tmp/myopic-public-kit-r2-qmmtjb_8`만 소유자·빈 상태·nofollow descriptor·identity를 검사한 후 **02700→0700**으로 정규화했다. 기존 `/tmp`, 서비스 소스, 원본 DB/키 및 R1 폴더의 권한은 변경하지 않았다.
3. 공개 ZIP **41,309bytes**, SHA256 `67d587aab5764682a07a48eff1af9804f2d410ae169996c7ee45518a9c462a3c`를 PC→Account **1회**, 양쪽 exit0으로 전송했다. PC 측 소요 **24.481초**. exact 4파일의 이름·크기·SHA·0600 및 root0700을 확인했다. 기존 공개 TS4개 source pin과 컴파일된 Node 프로그램을 재사용했다.
4. 서버 Magic-Wormhole0.12.0 ↔ PC0.24.0 **가짜 키 메모리 PAKE 시험1회 성공**. PC exit0/2.501초, 서버 `SYNTHETIC_MEMORY_BRIDGE_PASS`/exit0. 이전 파일 전송 성공과 별개의 실제 프로토콜 증거다.
5. 실제 Account 모드1회와 기존 PC private 백업 키 파일 읽기/전달1회를 실행했다. 서버는 `keysReceived:true`, `captureChildStarted:true`, `protectedReads:UNKNOWN_UNTIL_SUCCESS` 뒤 **`RECOVERY_BRIDGE_TRANSPORT_OR_CONSUMER` / exit1**로 중단했다. PC도 `MEMORY_KEY_TRANSFER_FAILED`, phase `CHILD`, exit1로 종료했다. 키 본문·pairing code·raw stderr는 보고서/Git에 기록하지 않았다.
6. 실패 후 새로운 실행 없이 한정된 파일 metadata만 확인했다. `/tmp/myopic-account-capture-exwpp_9n`은 **0700, entries=[]**였다. 이 폴더 및 실패 증거를 삭제하지 않았다. `ENCRYPTED_BACKUP_RECEIPT`가 없고 PC 암호문 수신·intake·private 복원은 **각0회**다.

## 확인 가능한 원인과 한계

이전 setgid 상속 문제와 이번 캡처 실패는 다른 문제다. 이전 권한 관문은 이번 실제 실행에서 통과했다.

기존 조정기는 Node 자식이 nonzero 또는 stderr를 반환하면 이미 비식별화된 Node STOP까지 버리고 `CAPTURE_CHILD`를 발생시켰다. PAKE 계층은 소비자 예외를 다시 일반 코드로 바꾼다. 따라서 **이번 정확한 Node stage/code는 보존되지 않았으며 사후 복원할 수 없다.** 네트워크·키·DB 손상 등 특정 원인으로 단정하지 않는다.

기존 `captureChildStarted:true`는 Popen 호출 **전** 설정되므로 실제 프로세스 생성 성공을 입증하지 못한다. 빈 폴더도 보호 파일 읽기0을 증명하지 못한다. 소스상 데이터 키 검사는 캡처 폴더 생성보다 먼저 진행될 수 있다. **운영 데이터 키/DB 본문 읽기의 실제 도달 범위는 UNKNOWN**으로 남긴다. 백업 성공이나 보호 입력 전후 불변 hash 검증 완료로 주장하지 않는다. 운영 원본에 쓰기·삭제를 요청하는 명령은 실행하지 않았다.

## 후속 로컬 수정과 검증

실제 재실행 없이 조정기의 오류 관측 경계를 수정했다. 정확히 허용한 Node STOP stage/code/상태만 전달하고 원문 stdout/stderr·임의 예외 문자열은 노출하지 않는다. 프로세스 실행 시도와 생성 성공, timeout·출력 상한·수신 오류를 구분한다. 비밀값을 섞은 모의 자식으로 오류 전파와 거부를 시험했다.

후속 구현: `codex/account-recovery-01` **f7213fb3d695c44b4517713e1fc2651e95cc3844**. 수정 파일은 `scripts/recovery/runAccountBackupReceiver.py`와 `scripts/recovery/test_runAccountBackupReceiver.py`다. 이 로컬 수정은 **이번 실제 백업 실패 원인의 수정 완료 또는 운영 검증 성공을 뜻하지 않는다.** 서버의 R2 도구는 그대로 보존하며 새 코드는 배포/재실행하지 않았다.

| 검증 | 이번 결과 |
|---|---|
| 조정기 회귀 | **38 PASS /0 FAIL /0 SKIP**, 0.059초. 모의 자식·PAKE peer·Linux 파일 경계 및 실제 bridge 오류 비식별화 함수 |
| 실행 명령 | 기존 검증 venv의 `python.exe -I -B scripts/recovery/test_runAccountBackupReceiver.py` |
| 구문 | 두 Python 파일 `ast.parse` PASS, 실제 백업 모듈 실행0 |
| 정본 workspace | `npm run workspace:check` PASS, 협업 기준 `73784c2`, v1.1.9(88)·release82 계보 |
| 공개 정보·diff | 대상5파일 키 토큰/개인 사용자 경로 검사 및 `git diff --check` PASS. pairing code·키 본문·raw runtime 출력 Git 포함0 |
| 독립 검토 | 오류 계측 및 보고 수치의 차단 문제 없음. 실제 운영 시험을 대신하지 않음 |

스트림 close 자체의 예외는 더 일반적인 실패 코드로 남을 수 있다. 원문 로그를 노출해 진단 정확도를 높이지 않는다. 기존 intake27 PASS/1 SKIP는 이전 검증으로 보존하며 이번38개에 합산하거나 재실행했다고 주장하지 않는다.

## 실행 횟수와 다음 한 단계

| 항목 | 이번 실행 |
|---|---:|
| 새 공개 toolkit 전송 | 1회 성공 |
| 실제 버전 간 가짜 키 PAKE | 1회 성공 |
| 실제 PC 키 읽기·서버 메모리 전달 | 1회, 서버 수신 확인 |
| 실제 Account 캡처/백업 시도 | **1/1 사용, 실패** |
| 검증된 암호화 백업 완성 | 0 |
| PC 암호문 수신 / private 복원 | 0/1 / 0/1 |
| 실패 후 실제 자동 재시도 | 0 |
| 배포·운영 설정·유료 AI·결제·Play·기기·기존 자료 삭제 | 0 |

실행안의 **“최초 Account 백업·PC 수신·별도 복원 각1회”**, **“실패 후 자동 재시도·삭제는 없다”** 조건에 따라 실제 Account 시도는 소진됐다. 다음 최소 범위는 **새로운 검증 도구로 한정된 Account 캡처 추가1회**다. 기존 키·고정 서비스/배포·DB11/데이터 키3 범위는 동일하게 유지하고, 새 private 폴더와 새 요청만 사용하며 기존 실패 자료를 덮어쓰지 않는다. 실패하면 안전한 stage/code를 남기고 즉시 중단한다. 성공할 때만 아직 미사용인 PC 수신1회·private 복원1회를 이어간다. 추가 실행은 이번에 수행하지 않았다.

실제 사용자 데이터·키는 PAKE 인증 세션의 Account 메모리와 기존 승인된 경로에만 사용한다. WS 릴레이를 TLS라고 표현하지 않으며 릴레이 연결 metadata 노출 가능성은 유지한다. 전송 파일 크기는 전체 네트워크 사용량과 다르다. 실제 캡처 소요 시간·증분 비용·볼륨 여유 변화는 미측정이며 무료/0bytes로 단정하지 않는다.

저장공간: 이번 R2 artifact 직계12파일 **58,073bytes**를 metadata로 집계했다(storage 영수증 자체 제외). 전체 재귀 스캔·정리·삭제0. 실패 서버 root/ZIP·private PC 요청·키·빈 incoming은 보존한다.

**BACKUP_READY=false / RESTORE_READY=false / PHONE_COPY_VERIFIED=false.** 현재 최우선 미완료는 실제 백업 생성·PC 수신·복원 증거다. 기존 공통 프로젝트 고정 비용 한도 증거와 L1/L2/L3/L6, v89 내부 후보는 유지한다. Gateway 보존 범위와 휴대폰 키 회수는 별도 미완료. TASK026/028·Track B HOLD, 다음 TASK 자동 발행0, 최종 PASS는 검토자가 결정한다.
