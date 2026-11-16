# RELEASE-004 — Gateway 실제 백업·복원 및 휴대폰 키 보관 준비

2026-11-16 KST · **REVIEW / GATEWAY_BACKUP_AND_RESTORE_VERIFIED / PHONE_PENDING**

Gateway의 현재 SQLite DB와 추가 보존 파일을 실제 암호화 백업해 PC로 수신했다. 별도 Windows private 폴더에서 DB 복원·무결성·기준선 대조를 통과했고, 보존 파일 4개도 복호화 인증과 해시 대조를 통과했다. 기존 Account 실제 백업·복원은 보존됐다. 휴대폰 도구는 구현·합성 검증까지 완료했으나 소유자의 화면 잠금 확인 답변이 없어 **실제 키 복사·회수는 0회**다. 최종 PASS나 공개 출시 GO를 선언하지 않는다.

[구조화 증거](RELEASE-004-GATEWAY-BACKUP-AND-PHONE-EVIDENCE.json)의 SHA256은 `378499321eabefdf5dcd75432e9c5cf3e083cae0f87a45ab9173e0f046325a68`이다. 앞선 [Account 완료 보고](RELEASE-004-BACKUP-EXECUTION-R3-R4-RESULT.md)를 다시 실행하지 않았다.

## 범위와 구현

사용자의 남은 작업 진행 지시 및 기존 성공까지 재시도 승인에 따라 Gateway 보존 범위 확인·암호화 백업·PC 별도 복원과 휴대폰 키 회수 준비를 진행했다. 기존 원본·Account 사본·실패 증거·복구 키를 보존했다. 실제 서비스 배포·운영 복원·Play·유료 AI·실결제는 수행하지 않았다.

후보 브랜치는 `codex/account-recovery-01`이다.

- `9b7b2ad747461afb74c10d83cf7e42c102d54a8e`: Gateway 현재 DB와 보존 파일 분리 암호화, 고정 서비스/런타임 실행기, PC 수신·검증 경로.
- `aa32927f765d3cdb23b7a9f796e2e23a67b67916`: 새 출력 디렉터리의 정상적인 POSIX 링크 수 증가 처리 및 회귀 시험. 원본·파일의 링크 수 검사는 유지.
- `43935d2d72337fc9a673023dd671b500c6e9faaa`: 보존 암호문 인증 및 휴대폰에서 회수한 키만 사용하는 인증 도구.

실제 Gateway는 `srv-dapr62s9v7es739l8ejg`, 배포 SHA `2c7e5c970cdf95a587178ed988dee1d6b2ada609`, Node24.21.0/better-sqlite3 13.0.3, 디스크 `/var/data` 1GB, 인스턴스1개다. 읽기 전용 Render 조회와 전용 Shell의 바인딩 검사를 대조했다. Account의 Node24.22.1을 Gateway에 잘못 적용하지 않았다. 새 설치·서비스 설정 변경은 없다.

## 데이터 분류와 실제 결과

고정 Gateway 소스의 현재 상태는 `gateway.sqlite` 하나에 있다. 기존 `deploy/gateway/backup.cjs`는 일부 데이터를 제거하는 용도이므로 이번 충실한 복원 경로에 사용하지 않았다. OpenAI·PlayIntegrity 자격증명은 DB 복원에 필요하지 않아 읽지 않았다.

| 대상 | 실제 결과 |
|---|---|
| 현재 Gateway DB | 1개, 97행, 372,736bytes. SQLite integrity/foreign-key/schema/table-count/hash 기준선 대조 성공 |
| 추가 보존물 | `owner09a.enc`344bytes 및 과거 SQLite/ WAL/SHM 3개, 총4개·65,880bytes 별도 암호화 |
| 추가 보존물 의미 | 과거3개는 역사적 백업. `owner09a.enc` 목적은 UNKNOWN 유지. 내용 해석·기존 암호문 내부 복호화·활성 복원은 하지 않음 |
| 서버→PC 암호문 | ZIP446,034bytes, 정확히10항목, SHA256 `ce6aef808178451f46c9b9e02d56e3f30255c48d26937f5c91071a33645027ef` 일치, 양쪽 exit0 |
| 독립 서버 영수증 | 파일 SHA256 `e89fc181025b904460802ed0792ebb91ece6ec2ff2f99df294d4d8ce31a84af9`를 PC intake에 고정 |
| 실제 DB 복원 | **19.5872943초, exit0**, `OFFLINE_SQLITE_RESTORE_VERIFIED`, DB1개·372,736bytes |
| 복원 완료 영수증 | `9178013505df306531e3bd34e7275d0ede2ffb6775c0fc2c1cf5381a1586a0aa`, 별도 파일 해시와 반환값 일치 |
| 보존 암호문 인증 | **22.6652792초, exit0**, 4파일·65,880bytes. 메모리에서 복호화·해시 대조 후 폐기, PC 평문 파일 생성0 |
| 기존 Account | 완료 영수증 `7f2ba0cdacdaf11283855edbc73c4d3aaf11c6f5a19a6f9ab8973dc144d7afed` 유지. 이번 재캡처·재복원0 |

보관 세대는 `pc-20261116t020530-451a828b`다.

- PC 암호화 백업: `C:\MyOPIcBackups\server\pc-20261116t020530-451a828b\gateway` (`snapshot` 및 `supplemental`). Account는 같은 세대의 `account`에 유지.
- Gateway 복원 검증 DB: `C:\MyOPIcRestoreChecks\pc-20261116t020530-451a828b\gateway\data`.
- 기존 키: `C:\MyOPIcRecoveryKeys\pc-20261116t020530-451a828b\recovery-keys.json`. 원문·키 해시는 공개하지 않으며 재생성하지 않음.

세부 metadata/capture/baseline/snapshot/supplemental digest는 구조화 증거에 수록했다. 암호문 밖의 영수증과 기준선을 고정하고, exact 파일 목록·크기·무결성을 확인한 후 새 역할 폴더만 생성했다.

## 실패와 수정 증거

실제 Gateway 시도1은 `GATEWAY_PACKAGE_STAGING_CHANGED`로 중단됐다. 새 작업 root의 링크 수는5, `gateway` 디렉터리는4였다. Linux에서 하위 디렉터리 생성으로 정상 증가한 `nlink`를 기존 동일성 함수가 변경으로 오인했다. Windows 합성 환경에서는 같은 증가가 없어 최초 시험에서 드러나지 않았다.

POSIX 링크 수 증가를 모델링한 active-WAL/closed-WAL 회귀2개가 수정 전 동일 오류로 실패했다. 새로 만든 출력 디렉터리에 한해 dev/ino/mode/uid/gid 동일성과 정확한 자식 목록을 검사하도록 수정했다. 원본 디렉터리·모든 파일의 nlink/metadata/hash 검사는 유지하고, 원본 nlink 변화 거부 시험도 추가했다. 시도2에서 실제 패키지 생성·수신·복원 성공 후 중단했다. 첫 실패 사본·암호문·요청·incoming은 삭제하거나 재사용하지 않았다.

가짜 키 서버 PAKE 시험1회는 서버 `SYNTHETIC_MEMORY_BRIDGE_PASS`로 확인됐다. PC의 임시 시험 코드가 실제 프로토콜 `KEYS_CONSUMED_ACKNOWLEDGED` 대신 존재하지 않는 상태 문자열을 기대해 사후 assertion은 exit1이었다. 이를 숨기거나 동일 시험을 재실행하지 않았다. 실제 시도2에서는 정식 PC wrapper의 `KEYS_CONSUMED_ACKNOWLEDGED`와 서버 완료·암호문 수신을 모두 확인했다.

## 검증

| 검증 | 결과 |
|---|---|
| 기존 quiet-window / Account 패키지 | 48 / 11 PASS |
| Gateway 패키지 | 최초17개 통과. POSIX 회귀3개 추가 후19 PASS/1 filtered; filtered hardlink 시험은 앞선 권한 있는 실행에서 통과 |
| 공개 런타임 빌더 | 9 PASS, TypeScript noEmit PASS |
| Account/Gateway Python 조정기 | 76 PASS |
| Python 암호문 수신 경계 | 17 PASS |
| PowerShell 수신 | 7 PASS, 기존 파일 충돌·잘못된 역할·해시·출력 상한 거부 |
| Gateway 요청 / intake | 23 checks / 42 cases PASS, 기존 Account 자료 보존 |
| 보존물 인증 | 실제 암호화 합성5 PASS, 멈춘 stdin deadline1 PASS |
| 휴대폰 도구 | 모의 ADB + 실제 AES-GCM15 PASS. 실제 Android 복사 성공의 증거는 아님 |
| 공개 파일 실제 전송 시험 | Gateway 파일명49bytes, 양쪽 exit0·해시 일치, 실제 키·DB 없음 |
| 정본 workspace | `npm run workspace:check` PASS, c68a6ff 기준 v88 및 release82 계보 확인 |
| diff·공개 적합성 | 검사 통과, 비밀값·사용자 개인 절대경로 신규 커밋 없음 |

초기 합성 실행의 TypeScript helper narrowing 오류는 수정했다. sandbox의 hardlink/junction 생성 EPERM은 해당 시험을 허용된 환경에서 실행해 통과했다. 휴대폰 helper의 최초 fixture ACL 문제와 보존물 인증 helper의 단일 JSON 출력 문제도 수정 후 검증했다. 테스트 원시 로그·fixture는 로컬 보존한다.

## 휴대폰 남은 단계

Flip5의 파일 기반 암호화 `encrypted/file`, 사용자0은 확인했다. 이것만으로 PIN·패턴·비밀번호 설정을 증명하지 않는다. 소유자에게 잠금 여부를 물었으며 답변 전에는 실제 키를 복사하지 않았다. 비밀번호 원문은 필요하지 않다.

소유자가 잠금 설정을 확인하면 같은 승인 범위에서 다음 도구를 실행할 준비가 됐다.

```powershell
pwsh -NoProfile -File scripts/recovery/copyAndVerifyPhoneRecoveryKeys.ps1 -ExecutionMode windows-private -OwnerConfirmedSecureLock
```

기존 고정 ADB/Flip5만 사용하고 새 전용 폴더에 독점 생성한다. 키는 stdin/stdout의 제한된 메모리 경로로만 전달하며 argv·환경·원문 로그에 넣지 않는다. 원래 버퍼를 지운 뒤 휴대폰에서 회수한 바이트만 별도 자식에 전달해 Account DB11개 암호문과 데이터 키3개 봉투를 인증한다. 이 도구는 실제 DB 복원을 반복하지 않으므로 기존 PC 복원 증거와 구분한다. Gateway의 실제 인증은 이번 PC 키 경로로 완료했으며 휴대폰 키로 Gateway를 인증했다고 주장하지 않는다.

휴대폰 목적지는 파일 기반 암호화된 사용자 공유 저장소다. 앱 전용 격리 공간이 아니며 잠금 해제 후 권한 있는 ADB/전체파일 접근 앱이 읽을 수 있다. 재부팅 후 최초 잠금 해제 전 보호와 화면 재잠금 시 보호를 동일하다고 설명하지 않는다. 단순 파일 복사만으로 전체 앱 복구를 통과 처리하지 않는다.

## 보존·출시 판단

이번 실제 Gateway 캡처2회(실패1·성공1), 키 전달 시도2회, 암호문 수신1회, intake1회, DB 복원1회, 추가 보존 암호문 인증1회다. 실제 휴대폰 키 읽기·복사·회수0회. 새 공개 toolkit 전송2회는 실제 캡처 횟수와 분리한다. 기존 Account·앱·서비스 원본·키·실패 증거 삭제0, 유료 AI·실결제·운영 배포/복원·Play 작업0이다.

신규 공개 증거3영역만 metadata로 측정해28파일·195,121bytes(storage 영수증 자체 제외)로 기록했다. 전체 태스크 저장량으로 확대하지 않는다. 새 PC 암호문과 private 복원·합성 fixture는 보존 대상이며 정리하지 않았다. C볼륨 여유는 복원 후19,889,872,896bytes, 후속 기록 때19,891,941,376bytes다. 동시 작업 영향을 포함하므로 차이를 정리 확보량이나 이번 작업 순사용량으로 계산하지 않는다. 정확한 전체 네트워크 bytes·증분 청구액은 미측정이며 공개 ZIP 전송 시간36.750/35.132초와 파일 크기만 실측이다.

`ACCOUNT_BACKUP_READY=true`, `ACCOUNT_RESTORE_VERIFIED=true`, `GATEWAY_BACKUP_READY=true`, `GATEWAY_RESTORE_VERIFIED=true`, `GATEWAY_SUPPLEMENTAL_AUTHENTICATED=true`로 한정한다. **PHONE_COPY_VERIFIED=false / 통합 BACKUP_READY=false / RESTORE_READY=false / PRODUCTION_NO_GO**는 휴대폰 독립 키 회수와 검토 전까지 유지한다. 최우선 남은 입력은 소유자의 화면 잠금 확인 한 가지다.

두 서비스의 사본은 각각 관측상 조용한 창에서 얻었으며 공통 원자적 시점·전체 writer 강제 중단을 증명하지 않는다. private ACL은 OS sandbox가 아니며 PAKE 릴레이를 TLS라고 표현하지 않는다. 보존물의 의미·전체 앱 복원·모든 공급자 자격증명 백업은 이번 성공 범위 밖이다. 이미 축소 합의한 고정 비용 범위와 v89 내부 후보를 유지하고 새 출시 조건이나 다음 TASK를 자동 발행하지 않는다. TASK026/028·Track B HOLD, ChatGPT 검토 대기다.
