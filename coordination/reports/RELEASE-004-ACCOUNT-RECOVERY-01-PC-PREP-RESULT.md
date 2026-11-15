# RELEASE-004-ACCOUNT-RECOVERY-01 — PC 암호화 백업 준비 후속 결과

상태: **REVIEW / 준비 도구 합성 검증 완료 / 실제 백업·복원 미실행**. 사용자 “다음 진행하자”와 “이 PC에 암호화 보관부터” 선택에 따라 기존 작업을 이어갔다. 새 TASK를 발행하지 않았다. 이전 [계정 복구 결과](RELEASE-004-ACCOUNT-RECOVERY-01-RESULT.md)는 보존한다.

구현 후보: `codex/account-recovery-01`, **fe2f03f91e534281d8ca470a904e3fd4c6a77094**, 기반 `f54977d0076ba059792cbf94b36f328b566dff2f`. [실행 계획](https://github.com/guinevere-dk/just-speak/blob/fe2f03f91e534281d8ca470a904e3fd4c6a77094/docs/ACCOUNT_RECOVERY_PC_BACKUP_PLAN.md) · [구조화 증거](RELEASE-004-ACCOUNT-RECOVERY-01-PC-PREP-EVIDENCE.json).

## 실제 진전

- 이미 일관성이 확인된 standalone 사본을 보존하는 오프라인 암호화 모듈을 구현했다. 명시한 정확한 파일 집합·크기·SHA를 확인하고 AES-256-GCM, 파일별 임의 nonce, 세대·소스·파일에 결속한 인증 데이터를 사용한다. manifest도 암호화하며 완료 영수증을 마지막에 기록한다. 수신 검증은 별도로 신뢰한 영수증 SHA가 필요하고 복호화한 바이트를 해시/폐기한다. 평문 복원·라이브 DB 캡처·키 보관·전송 기능은 없다.
- 기존 목적지는 재사용/덮어쓰기하지 않는다. 잘못된 키·변조·누락·잘림·추가 파일·혼합 세대·하드링크·junction을 거부하고 실패 출력은 보존한다. 최대 64파일, 파일당 1GiB, 전체 4GiB다. 파일 수·암호문 길이는 외형에서 관측 가능하다. OS ACL과 경쟁 없는 staging은 운영 어댑터의 별도 조건이다.
- 고정 두 서비스의 root 메타데이터 검사기를 준비했다. 서비스 ID/Linux/예상 저장 경로가 맞아야 하며 비재귀 128항목 제한으로 목록·lstat·볼륨 여유만 읽는다. 알려진 SQLite 이름만 출력하고 알 수 없는 항목은 개수만 남긴다. DB·키 본문·해시·환경 전체·SQL·네트워크·수정 기능은 없다. root/조상 교체 감지 시 결과를 폐기한다. 파일 집합 완전성·writer·복구 가능성은 항상 UNKNOWN이다. **이 검사기를 운영에서 실행한 횟수는 0**이다.
- 기존 `backup.cjs`가 gateway DB 하나의 평가/quality 자료를 삭제·축약한다는 사실을 운영 코드로 확인했다. 전체 보존 백업에 재사용하지 않는다. 새 합성 SQLite 시험은 해당 세 테이블을 포함한 파일 바이트 전체가 보존됨을 확인한다.

변경 파일 5개: `scripts/recovery/encryptedSnapshot.ts`, `scripts/recovery/inspectBackupMetadata.cjs`, `tests/accounts/encryptedSnapshot.test.ts`, `tests/accounts/backupMetadata.test.ts`, `docs/ACCOUNT_RECOVERY_PC_BACKUP_PLAN.md`. 앱 기능·서버 runtime·배포 패키지는 변경하지 않았다.

## 운영 메타데이터 확인

2026-11-15 Render 연결의 `list_services`, `list_deploys`로 확인했다. 사용자 승인된 기존 workspace의 서비스/배포 메타데이터만 조회했다. raw log·DB·환경값·키는 요청하지 않았다.

| 서비스 | 실제 최신 live SHA | 인스턴스 / 디스크 | 확인 결과 |
|---|---|---|---|
| [Account](https://dashboard.render.com/web/srv-db9j7ndg1s2s738ts8mg) | `4e1b54c6ebf53bd7ef6f347be3e65441c829563e` | 1 / 1GB, `/var/data` | autoDeploy off, maintenance false, `/readiness` |
| [Gateway](https://dashboard.render.com/web/srv-dapr62s9v7es739l8ejg) | `2c7e5c970cdf95a587178ed988dee1d6b2ada609` | 1 / 1GB, `/var/data` | autoDeploy off, maintenance false, `/readiness` |

Account 배포 완료는 2026-10-26T23:39:15Z, Gateway는 2026-11-15T03:13:17Z다. 이 날짜는 이번 작업의 배포 실행이 아니다. workspace 목록에 서비스 두 개만 반환됐으나 외부 writer가 없다는 증거는 아니다. 실제 DB bytes·활성/잔존 저장소·feature flag·키 세대·pending 작업·삭제 이력은 UNKNOWN이다. 1GB는 할당량이며 사용량이 아니다.

Render 정비 모드는 공개 요청을 차단하면서 서비스와 SSH는 유지하고 private 접근을 허용한다. 따라서 타이머·진행 중 AI/결제 중단 증거로 쓸 수 없다. 디스크는 실행 중인 소유 서비스 인스턴스에서만 접근한다. suspend/kill/SIGSTOP나 별도 임시 shell을 전체 drain의 대안으로 승인하지 않았다. [Maintenance Mode](https://render.com/docs/maintenance-mode), [Persistent Disks](https://render.com/docs/disks), [SSH](https://render.com/docs/ssh).

## 검증

최종 관련 **2 suites / 56 PASS / 0 FAIL**: 메타데이터 16, 암호화 40. 독립 코드 검토로 발견한 디렉터리 목록 무제한 읽기와 경로 교체 감지를 보완한 후 재검증했다. 초기 sandbox의 합성 junction 생성은 EPERM이었으며, 실제 파일 접근 범위를 넓히지 않고 테스트 소유 임시 폴더만 사용한 실행에서 통과했다. 최초 실패 결과도 보존한다.

```text
node node_modules/jest/bin/jest.js --runInBand --testMatch '**/tests/**/*.test.ts' --runTestsByPath tests/accounts/backupMetadata.test.ts tests/accounts/encryptedSnapshot.test.ts --json --outputFile artifacts/account-recovery-pc-prep/prep-tests-final.json
node node_modules/typescript/bin/tsc --noEmit
node --check scripts/recovery/inspectBackupMetadata.cjs
npm run workspace:check
git diff --check
```

TypeScript·구문·diff·정본 workspace 검사 PASS(1.1.9/88, release82Ancestor true). 최종 Jest 원본 SHA-256 `6f3310fde76871084d499f7ec4fc8b3056265fae1efa0fc625b6796893562e46`. 시험 원본의 로컬 절대 경로는 Git에 올리지 않고 수치·해시만 공개했다. 5개 후보 파일의 민감정보 패턴 검사 0건과 실제 diff 검토를 수행했다.

## 남은 단 하나의 최우선 차단

**실제 운영 두 서버의 전체 writer를 멈추고 일관된 사본을 확보하는 연결이 없다.** 후보 로컬 tracker를 운영 배포나 외부 작업 종료 증거로 대체하지 않는다. PC 선택은 저장 장소의 방향만 확정했고, 정확한 경로/ACL·PC와 분리된 키 보관·정비창·실제 사용량은 미확정이다.

실행 계획의 첫 범위는 검토된 검사기로 두 고정 root의 파일 메타데이터만 수집해 실제 크기와 저장소 집합을 확인하는 것이다. 다음으로 실제 운영 계보에 맞는 최소 writer gate를 검증한 뒤, 별도 승인한 짧은 정비창에서 전체 사본 암호화→PC 전송/영수증 대조→비운영 격리 복원 순으로 진행한다. 키·DB·정비 전환을 포함한 실행은 아직 승인/실행하지 않았다. 환경/경로 불일치를 탐색이나 전체 env 출력으로 우회하지 않는다.

`BACKUP_READY=false`, `RESTORE_READY=false`, `PRODUCTION_NO_GO`. AI 구매/예산 연동은 사용자가 정한 내부 테스트에 남긴다. 기존 서명 v88 보존, L1/L2/L3/L4/L6 판정 변경 없음. L5는 PC 목적지 선택·운영 SHA/디스크 확인·준비 도구 검증이 진전됐지만 실제 복구 관문은 미해제다.

## 보존 및 자원

- 운영 DB/키 내용 조회, 운영 shell, 실제 계정 삭제·백업·복원, 정비 전환·배포·실결제·유료 AI·메일·기기·빌드·Play 작업 모두 **0회**.
- 동결 app `0e632c59...`, runner `b48b187c...`, server `8d31ca30...` 전체 SHA 일치. 기존 미추적 첨부파일 및 정본의 별도 pilot 관련 3개 미추적 파일 보존·stage 제외.
- 이번 로컬 증거 디렉터리 4파일 **38,181bytes**, C 여유 관측 **31,854,182,400bytes**. 이는 정리 확보량이 아니다. 시험 temp 전체 사용량은 UNKNOWN. 기존 파일 삭제0, 암호화 시험 자체 생성 fixture의 검증된 경계 정리만 수행했다. 새 실패/검증 결과는 보존한다.
- TASK-026/028 및 기존 Track B 자동 재개0. 실제 운영 실행이나 다음 TASK 발행 없이 REVIEW로 제출한다.
