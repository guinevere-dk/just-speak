# RELEASE-004 — 실제 전송 확인·Account 백업 연결 REVIEW

**REVIEW / TRANSFER_FIXTURE_VERIFIED / CAPTURE_AUTHORIZATION_BLOCKED / PARTIAL.** 서버→PC의 비개인 시험 파일 전송은 성공했다. 실제 백업 연결 코드와 합성 검증도 완료했다. 공개 도구를 서버의 새 임시 폴더로 전송하려는 작업은 **자동 승인 검토가 실행 전에 거부**했다. 거부 후 재시도·우회는 없다. 실제 DB·데이터 키·기존 PC 키 본문 읽기, 실제 암호화 백업·수신·복원은 모두0이다.

구현: `codex/account-recovery-01` / **0a86a07c5ab414487d7269e4ad5d045a5e3f5c66**. [구조화 증거](RELEASE-004-BACKUP-TRANSFER-AND-CAPTURE-EVIDENCE.json) · [정확한 실행안과 승인 범위](../../docs/ACCOUNT_BACKUP_TRANSFER_EXECUTION.md). 이전 설치 결과·비용 한도 증거·원본 앱/서버 후보는 보존한다.

## 실제 수행

- Account 배포 SHA `4e1b54c6ebf53bd7ef6f347be3e65441c829563e`, Node24.22.1, SQLite13.0.3, 기존 Wormhole0.12.0을 확인했다.
- 12:32:24 KST 비개인46byte 파일을 새 서버 임시 폴더에서 PC0.24.0으로 전송1회. 양쪽 exit0, 서버 ACK 확인. SHA256 **a6abae970fed4f308c4c04d681e2dc788e79d58189670080c6bf612e3cb43b0c** 일치. PC 수신4.43초, 서버 전체 대기 포함74.774초. 코드나 비밀자료를 공개 보고서에 기록하지 않는다.
- Account 현재 DB11개, root0700·DB/sidecar0600·현재 사용자 소유·링크 없음 확인. 과거 rollback/verification JSON2개와 credit-pack backup폴더는 분류해 원위치 보존 대상으로 결속했다. 데이터 키3개의 파일 metadata를 확인했으며 본문은 읽지 않았다.
- Gateway DB1개와 `backups`, 출처 미확정 `owner09a.enc`344bytes를 확인했다. 이를 임의 제외하거나 전체 백업 완료로 판정하지 않는다. Gateway 실제 캡처는 시도하지 않았다.

## 구현한 연결

1. **Account 실제 패키지 후보:** 고정 배포·경로와 DB11개, 세 데이터 키를 묶는 캡처→기준선→snapshot/key-envelope 암호화. 원본에는 쓰지 않으며 사본만 생성한다. auth/publisher 자격증명 본문은 읽지 않는다.
2. **명시적 과거 자료 보존:** Account의 정확한3항목만 opt-in으로 분리한다. 기존 strict 기본값, 알 수 없는 파일/DB 거부, Gateway 거부는 유지한다. 파일은 전후 hash/stat, 폴더는 제한된 직계 metadata를 검사하며 백업 미포함임을 영수증에 남긴다.
3. **메모리 키 전송:** 서비스·배포·세대를 확인한 PAKE hello 이후에만 키를 보내고 소비 ACK·완료를 확인한다. PC native ACL/no-follow, 고정 도구 SHA, stdin 전달, 깨끗한 환경·출력/시간 제한. 실제0.12↔0.24의 새 메시지 프로토콜은 아직 실행하지 않았다.
4. **Windows 역할별 복원:** 같은 세대에서 account/gateway 경로를 분리한다. Account 데이터 키 봉투를 복원 전후 인증하고 SQLite integrity/FK/schema/table count/hash를 대조한다. 기존 no-role 경로와 Linux 보호를 유지한다.
5. **독립 공개 실행기:** 공개 TS4개만 원문·컴파일 SHA로 고정한다. 전체 앱을 import하지 않는다. 서버/PC wrapper는 고정 실패 코드와 비민감 영수증만 출력한다.

검토 중 발견한 snapshot 폴더 중복 생성, 키 파싱·합성 경로 범위, 자식 출력 사후 제한, manifest 링크/크기 경계를 실제 실행 전에 수정하고 검증했다.

## 검증

| 범위 | 최종 결과 |
|---|---|
| quiet-window + Account 패키지 | 2 suites /49 PASS /0 FAIL |
| Windows private 복원 | 5 PASS |
| 기존 키 봉투 회귀 | 25 PASS /Linux 전용1 SKIP |
| Python 메모리 브리지 | 26 PASS |
| Python 서버 조정기 | 19 PASS |
| PC PowerShell 키 전달 | 15 assertion PASS /가짜 자식7회 |
| 공개 builder VM 거부 경계 | 4 PASS /파일 호출·runtime import0 |
| TypeScript·PowerShell 구문·diff | PASS |
| 정본 workspace | `649b548022201bef6fbf306eb9e51e65e429af78`에서 PASS |

모든 키/DB 코드 시험은 합성 자료다. 기존 시험 재실행을 추가 성공 수로 합산하지 않는다. 초기 Windows testMatch의0선택과 junction EPERM은 보존하고, 실제 최종 시험 실행·통과와 구분했다. 실제 네트워크 검증은 위46byte 파일 전송1회뿐이다.

## 구체적인 중단과 다음 실행

전송하려던 공개 ZIP은 **40,819bytes**, SHA256 **955a48fee10ccbe3c3d480ce203c3d079ee870fd562cb97624059d32012e6cd4**다. manifest SHA256 **1b5740ad9dcaad06e3686a1fb8164f217e9157767d18eaf9b6d857ab8cfdbc76**, Node program SHA256 **98dea6740e22e687fe0947908e56e6e16942b76745858d40b45ce40824b0a692**. 도구는 로컬에 보존돼 있고 서버로 전송되지 않았다.

자동 승인 검토의 이유는 “비밀 없는 도구여도 Render Account에 파일을 만들므로 기존 읽기 전용 권한을 초과한다. 명시적인 write/staging 승인이 필요하다”였다. 별도 경로나 Shell 입력으로 동일 작업을 우회하지 않았다. 설치 승인은 이미 해결됐으며 다시 요구하지 않는다.

다음 한 번의 승인 범위는 **Account 새 임시 폴더의 공개 도구 staging·합성 프로토콜 시험 → 기존 PC 키의 인증된 서버 메모리 전달 → 현재 DB11개/데이터 키3개 읽기·새 암호화 사본 → PC 수신·별도 private 복원 각1회**다. 정확한 명령·출력 위치·한도·중단 규칙은 실행안에 기록했다. 승인 후에도 합성 프로토콜·입력 동일성·권한 검증이 실패하면 실제 읽기 전에 중단한다.

계획된 캡처는 단일 서비스 관측상 안정 창이며 writer fence·두 서비스 공통시점이 아니다. 과거 자료/인증 자격증명의 전체 외부 보관, 모든 암호화 DB행의 앱 수준 복호화, Gateway와 폰 키 회수 증거는 별도다. Windows private ACL 복원은 OS sandbox/egress 강제 격리로 표현하지 않는다. PAKE 릴레이의 WS를 TLS로 주장하지 않는다.

저장공간은 새로 만든 지정 toolkit/fixture 영역만 측정해 **627파일 /3,538,828bytes**, 링크 순회·삭제0이다. OS temp 합성 fixture는 이 수치에 포함되지 않고 볼륨 변화는 측정하지 않았다. 결과·실패 증거·설치 도구·기존 자료는 보존했다.

**BACKUP_READY=false / RESTORE_READY=false / PRODUCTION_NO_GO.** 실제 운영 배포·설정 변경·유료 AI·결제·Play·기존 자료 삭제0. TASK026/028·Track B HOLD, 다음 TASK 자동 발행0. 최종 PASS는 검토자가 결정한다.
