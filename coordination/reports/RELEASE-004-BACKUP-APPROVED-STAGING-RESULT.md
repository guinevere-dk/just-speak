# RELEASE-004 — 승인된 Account 백업 준비 실행 REVIEW

**REVIEW / PARTIAL / NEW_TEMP_MODE_BLOCKED.** 사용자 “승인한다 진행해라”에 따라 공개 도구 전송까지 실제 수행했다. 이전 읽기 전용 권한의 자동 승인 차단은 해소됐다. 전송 성공 후 새 임시 폴더 권한 관문에서 중단했다. 실제 DB/키 본문 접근·암호화 백업·PC 암호문 수신·복원은 모두0회다.

후속 구현: `codex/account-recovery-01` **b49e87affae59d2770e1e95709bbbbb269a79de9**. [구조화 증거](RELEASE-004-BACKUP-APPROVED-STAGING-EVIDENCE.json) · [승인 범위와 수정 실행안](../../docs/ACCOUNT_BACKUP_TRANSFER_EXECUTION.md). 이전 보고서와 도구/실패 증거는 보존했다.

## 실제 수행과 정확한 중단 원인

- 협업 원격 `e7ea434dbf9ea8bd3dfa850c2b0d33ee8aa28ea1`, 후보 원격 `ac1ff132c32d8dd6e425511c8004023b9cd018cc`를 확인했다. 정본 `npm run workspace:check` PASS. 초기 sandbox Git DNS 실패 후 허용된 네트워크 조회로 확인했으며 원격 작업 재시도가 아니다.
- Account 서비스 `srv-db9j7ndg1s2s738ts8mg`, 배포 `4e1b54c6ebf53bd7ef6f347be3e65441c829563e`, Node24.22.1, better-sqlite3 13.0.3 일치. 운영 root0700·소유자 일치·symlink 아님, available1,001,349,120bytes를 metadata로 확인했다.
- PC→Account 공개 ZIP **40,819bytes /1회 /양쪽 exit0 /27.701초** 성공. SHA256 **955a48fee10ccbe3c3d480ce203c3d079ee870fd562cb97624059d32012e6cd4**를 양쪽에서 직접 대조했다. 파일 payload 크기이며 전체 네트워크 사용량 측정은 아니다.
- Render `/tmp`가03777이어서 새 전용 `/tmp/myopic-public-kit-crFARe`가 setgid를 상속한02700으로 생성됐다. 소유자는 일치했고 ZIP0600·단일 hardlink였다. 기존 exact0700 검사가 **압축 해제 전에** 거부했다. 새 임시 폴더 생성 코드가 setgid 상속을 처리하지 못한 문제다. 데이터 노출·변조가 관측됐다는 뜻은 아니다.
- 중단 후 metadata·공개 ZIP hash·파일목록만 읽었다. 서버 폴더에는 원본 ZIP1개만 있고 추출된 실행기0, 권한 변경0, 합성 메모리 시험0, 실제 키 전달0이다. 실패 후 자동 재시도·삭제 금지 조건을 지켰다. 이번 시도에 새 자동 승인 거부는 없었다.

## 로컬에서 수정·검증한 내용

1. **새 캡처 폴더 권한:** 이 호출이 방금 만든 빈 폴더의 소유자·nofollow descriptor·identity·0700/02700 범위만 확인한 뒤 `fchmod(0700)`과 재검증. descriptor를 유지하고 캡처 직전 다시 확인한다. 준비를 키 수신 handshake 이전으로 이동했다. 기존 입력/부모/운영 경로를 chmod하는 기능은 없다. 기존 public-kit exact0700 거부는 유지한다.
2. **PC 암호문 수신 도구:** 별도 서버 영수증 SHA → ZIP → metadata → canonical DB 기준선·capture·키 봉투 inventory를 검증하고 새 private 경로에만 생성한다. 정확한 ZIP15항목·64MiB 제한, 경로 별칭·중복·압축·변조·충돌 거부. 영수증은 고정 공개 경로만 허용하고 조상 handle을 유지한다. 실제 키를 읽거나 복원을 자동 실행하지 않는다.
3. 검토에서 발견한 기준선 검증 지연·키 봉투 inventory 미결속·영수증 경로 범위 문제를 실제 실행 전에 수정했다. 독립 재검토에서 세 항목의 해소와 producer schema 호환을 확인했다.

| 검증 | 결과 |
|---|---|
| 서버 조정기 회귀 | **28 PASS /0 FAIL**, Windows에서 Linux metadata·fd 동작을 모의함 |
| PC intake 회귀 | **27 PASS /0 FAIL /1 SKIP**, 정상 입력2건의 기존 경로 충돌도 각각 거부 |
| SKIP 범위 | 합성 hardlink 생성이 Windows 환경에서 거부됨. 해당 신규 시험을 PASS로 합산하지 않음 |
| 구문·diff·민감정보 검사 | PowerShell/Python 구문·diff·공개 변경 파일 검사 PASS |
| 실제 버전 간 메모리 프로토콜 | **미실행**, 이번 file-transfer 성공과 구분 |
| 실제 복구 | **미실행**, 합성 intake 성공을 DB 복원 성공으로 판정하지 않음 |

## 다음 한 단계

수정본을 이용한 staging 재개가 필요하다. 새 전용 임시 폴더를 만든 직후 소유자·no-follow·identity를 대조하고 그 새 폴더만0700으로 정규화한 뒤, 고정된 새 toolkit을 전송·검증한다. 기존 실패 폴더/ZIP과 운영 `/tmp`·DB·키 권한은 그대로 둔다. 새 메모리 프로토콜의 가짜 키 시험을 통과해야 실제 키/DB 단계로 넘어간다.

승인된 실행안의 **“실패 후 자동 재시도·삭제는 없다”** 조건 때문에 이번 원격 실행을 종료했다. 기존 Account 백업·암호문 수신·별도 복원 승인 각1회는 **0/1**이며 취소하거나 소진하지 않았다. 요청할 추가 범위는 수정된 staging·사전검사 재개다. 원격 권한 수정이나 수정본 실행 성공을 아직 주장하지 않는다.

보존: 지정된 이번 artifact/fixture268파일 **1,030,588bytes**, 링크 순회0·삭제0. 이 저장공간 영수증 자체와 Git 소스 파일은 집계에서 제외했다. 볼륨 전후 여유 변화는 미측정이다. 서버에는 공개 ZIP40,819bytes만 새로 전송됐고 원격 폴더 metadata 사용량은 별도 미측정이다.

**BACKUP_READY=false / RESTORE_READY=false / PHONE_COPY_VERIFIED=false / PRODUCTION_NO_GO.** 고정 비용 한도 증거는 유지한다. Gateway·휴대폰 키 회수는 별도 미완료. 운영 배포/설정 변경·유료 AI·결제·Play·기기·기존 자료 삭제0. TASK026/028·Track B HOLD, 다음 TASK 자동 발행0. 최종 PASS는 검토자가 결정한다.
