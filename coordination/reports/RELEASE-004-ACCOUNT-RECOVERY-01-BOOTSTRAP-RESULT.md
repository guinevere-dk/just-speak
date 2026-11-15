# RELEASE-004-ACCOUNT-RECOVERY-01 — 영속 HOLD·시작 health 후속

**REVIEW / PARTIAL / BACKUP_READY=false / RESTORE_READY=false / PRODUCTION_NO_GO**.
사용자 “좋아 다음 진행하자”에 따라 직전 준비 범위를 이어갔다. 실제 운영 배포·정비 전환·DB/키 본문·백업/복원은 실행하지 않았다.

- 후보: `codex/account-recovery-01`, 구현 `c63bee9c939fc23dddfec6bc6c09def443073023`, 기준 `c45c64aab278dbc98ed7d25b6dd523bea4364e35`.
- 협업 기준: `1c73a20e4755f081e57004deccb5552df05a9062`.
- [검증/관측 증거](RELEASE-004-ACCOUNT-RECOVERY-01-BOOTSTRAP-EVIDENCE.json) · [직전57시험/metadata 보고](RELEASE-004-ACCOUNT-RECOVERY-01-LEGACY-GATE-RESULT.md). 이전 기록은 보존한다.

## 실제 진전

| 항목 | 이전 | 이번 |
|---|---|---|
| HOLD 저장 | 주입 포트만 있음 | 전용 폴더의 독점 lock·append-only journal·실제 fsync, 손상/부분 쓰기/교체/재시작 시험 |
| 시작 HOLD health | 원래 listener도 보류됨 | 별도 실제 Node front listener가 runtime import 전에 HOLD health 제공 |
| 원래 요청 연결 | 미연결 | 포트를 열지 않은 원래 Node Server의 request event를 같은 프로세스에서 전달하는 adapter, 프록시/추가 backend 소켓 없음 |
| 재시작 | 메모리 controller만 새 HOLD | 실제 journal 닫기/재열기 후 새 bootId/HOLD, 이전 승인·receipt 거부 |
| 종료 중 미완료 작업 | cleanup 연결 위험 | 실제 작업이 남으면 runtime/DB 정리도 거부. 완료 뒤 명시적 close만 허용 |
| 미분류 항목 | 3파일/3폴더 | 공개 소스와 실제 metadata로 Account secrets 폴더1개를 보호 컨테이너로 분류. 나머지3파일/2폴더 보존 |

변경 파일은 `scripts/recovery/legacyHoldStore.ts`, `legacyMaintenanceBootstrap.ts`, 기존 `inspectBackupMetadata.cjs`, 대응 시험3개, `docs/ACCOUNT_RECOVERY_BOOTSTRAP_PLAN.md`, `ACCOUNT_RECOVERY_PC_BACKUP_PLAN.md`다. 기존 gate/patch 원본과 frozen app/runner/server 브랜치는 변경하지 않았다.

운영자 capability·service/source/instance/bootId가 일치하고 journal이 유효할 때만 명시적 activate가 가능하다. 모든 부팅은 HOLD이며 ACTIVE를 디스크에서 복원하지 않는다. 공개 control endpoint나 비밀 환경 조회는 없다. 해시 journal은 서명된 운영 승인/DB 복구 head가 아니며 같은 프로세스의 receipt로 외부 writer·결제/AI 정산을 증명하지 않는다.

## 실제 Render 관측

MCP로 두 서비스의 현재 live 배포·각1instance/1GB disk/autoDeploy off를 대조했다. 전용 Render Shell에서 scanner 공개 소스 SHA를 확인한 뒤 각1회 metadata-only 검사했다. 공식 `RENDER_GIT_COMMIT`과 service/root binding도 검사했다. [Render 제공 변수](https://render.com/docs/environment-variables).

| 역할 / 고정 배포 | 알려진 파일 | 미분류 파일 / bytes | 미분류 폴더 | 추가 보호 분류 |
|---|---:|---:|---:|---|
| Account / 4e1b54c6ebf53bd7ef6f347be3e65441c829563e | 31 / 1,362,280bytes | 2 / 4,546 | 1 | secrets 폴더1, 내부 미조회 |
| Gateway / 2c7e5c970cdf95a587178ed988dee1d6b2ada609 | 3 / 409,656bytes | 1 / 344 | 1 | 없음 |

- 알려진34파일 합계1,771,936bytes는 이전과 같다. 미분류 regular files3개의 합계4,890bytes를 추가로 관측했으나 폴더 내부·전체 세대 크기는 UNKNOWN이다.
- 양쪽 **BLOCKED / INVENTORY_REVIEW_REQUIRED**. unknown 이름·내용·해시를 노출하지 않고 폴더를 재귀 탐색하지 않았다. 보호 폴더 내부 키 존재/세대/복구 가능성은 확인하지 않았다.
- Account source `6065f6f:src/server/accounts/accountVerificationSecrets.ts:5–11,84` 및 배포 `4e1b54c`의 대응 JS가 `secrets`의 정확한 이름 근거다. Gateway와 나머지 항목은 고정 공개 코드에서 추가 근거가 없으므로 용도를 추정하지 않았다.
- scanner SHA-256 `48a89dd9fbd7a69a9f2850a74f10b56c1733b5ecb50ff3d3a2428027508e0880`, 6,952bytes. 이번 원격 Node/metadata 호출 각각 **2회**, 프로그램 파일 설치0. 이전 turn의3호출/2scan과 중복 합산하지 않는다.
- 볼륨 여유: Account1,001,574,400bytes, Gateway1,003,405,312bytes. 측정값이며 정리 확보량이 아니다. writer·스캔 중 변경·파일 집합 완전성은 UNKNOWN 유지.

## 검증

**최종4 suites / 77 PASS / 0 FAIL / 2 SKIPPED**.

| 시험 | PASS | SKIP |
|---|---:|---:|
| 기존 metadata 경계 | 16 | 0 |
| 추가 보호 분류 | 7 | 0 |
| 영속 HOLD | 29 | 2 (Linux native) |
| bootstrap/실제 localhost·재시작 | 25 | 0 |

```text
node node_modules/jest/bin/jest.js --runInBand --testMatch '**/tests/**/*.test.ts' --runTestsByPath tests/accounts/backupMetadata.test.ts tests/accounts/backupMetadataClassification.test.ts tests/accounts/legacyHoldStore.test.ts tests/accounts/legacyMaintenanceBootstrap.test.ts --json --outputFile artifacts/account-recovery-bootstrap/final-tests.json
node node_modules/typescript/bin/tsc --noEmit
node --check scripts/recovery/inspectBackupMetadata.cjs
npm run workspace:check   # 정본에서 실행
git diff --check
```

TypeScript·구문·정본 workspace(1.1.9/88, release82Ancestor=true)·diff 검사 통과. 최종 JSON SHA-256 `c076a5cebbf913d39dee178a0269e82f29f380e9f87cca4548c7ad5290b68690`. 개인 로컬 경로가 있는 원본은 로컬에 보존하고 Git에는 집계·해시만 기록한다.

독립 검토와 root 검토에서 (1) 잘못된 재개 후 receipt가 남는 경계, (2) 손상 HOLD 감지 뒤 ACTIVE가 남는 경계, (3) 잠금 교체 뒤 정리 경합, (4) HTTP timeout 후 실제 작업 아래에서 runtime/DB를 닫는 문제를 수정했다. 마지막3개 cleanup 회귀는 독립 재실행에서도 통과했다. 중간 실행을 최종77개에 중복 합산하지 않는다.

처음 metadata23개 assertion은 통과했으나 새 결과 디렉터리 부재로 JSON 저장이 ENOENT였다. 전용 증거 디렉터리를 만든 뒤 완전한 결과를 보존했다. 제한 환경의 합성 junction/localhost 접근 거부는 해당 fixture/loopback에 한정한 실행에서 해소했다. WSL 목록 조회는 제한 환경에서 E_ACCESSDENIED였고 읽기 전용 재확인 결과 배포판0개다. 설치·다운로드·새 VM/CI 없이 **Linux 권한/owner/O_NOFOLLOW/directory fsync의 native2시험은 SKIPPED로 유지**했다.

## 미완료와 다음 최소 묶음

**최우선은 정확한 운영 계보의 launcher/패키지를 이 bootstrap에 결속하고 Linux native 경계를 검증하는 것이다.** generic adapter 시험은 실제 legacy package 전체의 검증이 아니다. 같은 gate/helper 객체 결속, 지연 import의 전체 전이 경계, 실제 instance 확인·운영자 제어 진입점은 아직 운영 연결되지 않았다.

다음은 기존 고정 두 source에만 한정한 loader/manifest와 공개 입력 Linux 합성 검증이다. 이미 준비한 native2시험을 실행하고 skip을 제거해야 한다. 새로운 CI·유료 자원·운영 서버를 임의로 이 시험에 사용하지 않는다. 실제 배포는 이 후보의 승인 범위가 아니다.

이후 미분류 항목의 정확한 보존 목록, PC 목적지/ACL, PC와 분리된 복호화 키 보관, 정비창·실패 연락·복구 기준을 확정해 실제 실행안 하나로 검토한다. 운영자가 종료를 확인하지 않은 lock 삭제나 기존 축약 backup.cjs 사용으로 우회하지 않는다. 실제 DB/키 접근·정비·전체 암호화 사본·PC 전송·격리 복원은 미승인/미실행 유지.

L5의 준비 코드와 파일 분류만 진전됐다. L1/L2/L3/L4/L6 및 사용자 예정 내부 테스트는 유지한다. 기존 signed v88 보존/새 빌드0, 실제 복구 완료 일정은 정비/키 보관 조건 확정 전 미정이다.

## 보존·자원

- 실제 DB/키 본문·계정 삭제·백업/복원·정비 전환·운영 배포·유료AI·실결제·Play·Android·기기·기존파일삭제0.
- candidate 첨부와 정본의 별도 pilot3파일, 이전 모든 보고서/증거 보존. fixture 정상 종료의 자기 소유 writer.lock 해제만 수행하며 실패 lock/journal은 보존한다.
- 한정 증거/fixture9디렉터리 측정 합계 **1,554,781 logical bytes**. hardlink entries를 포함하므로 고유 점유량/확보량이 아니다. link3개를 순회하지 않았고 기존 자료 정리0. 이전 정본 전체 재귀/전수 해시 반복0.
- 동결 app0e632c59 / runnerb48b187c / server8d31ca30 보존. TASK026/028·Track B HOLD, 다음 TASK 자동 발행0. 최종 PASS는 ChatGPT 검토 대상이다.
