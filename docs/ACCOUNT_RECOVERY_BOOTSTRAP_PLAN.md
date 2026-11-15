# 레거시 서버 정비 연결 — 영속 HOLD·시작 health 후보

상태: REVIEW / PARTIAL. 실제 서버 배포·정비·DB/키 본문·백업/복원은 미실행이다. 기존 서버를 그대로 재배포하는 실행서가 아니다.

## 최신 후속 — 고정 소스 패키지와 실제 Linux 시험

2026-11-15 사용자 후속 승인으로 아래 준비를 진행했다. 이후 절의 77 PASS / Linux 2 SKIPPED는 직전 Windows 실행 기록이며 소급 변경하지 않는다.

- `legacyMaintenancePackage.cjs`는 고정 Account/Gateway Git blob의 상대 import, 패치 입력, 동일 gate/helper, 공개 npm lock 항목을 하나의 별도 소스 패키지 manifest로 결속한다. 원본 runnable entrypoint, signal handler, 5초 강제 종료 경로는 포함하지 않는다. 실제 npm/native 설치·전체 원본 runtime 실행은 별도 검증 대상이다.
- Account의 원래 `listening`에 연결된 4개 시작/4개 종료 callback을 별도 활성화/종료 lifecycle로 옮긴다. backend listen 없이 원래 정리·재시도 동작을 보존하고, 같은 gate로 추적한다. 시작 중 전면 업무 접수는 HOLD이며 timeout 뒤 실제 작업이 남으면 DB를 닫지 않는다. 재개는 시작 hook을 반복하지 않는다.
- 전면 listener도 원래 `checkContinue` 이벤트를 전달한다. HOLD/인증 거부 시 자동100 응답을 보내지 않고 승인 요청에서만 정확히 한 번 보낸다. 8192-byte 헤더 상한과 원래보다 느슨하지 않은 timeout/연결 제한을 유지한다. 최종 Windows 4 suites / 65 PASS / 0 FAIL, TypeScript·구문·diff 검사 통과.
- `runLinuxHoldProbe.cjs`의 공개 4파일 패키지를 GitHub 일회용 Ubuntu 24.04/x64에서 **1회** 실행했다. [실제 실행](https://github.com/guinevere-dk/just-speak/actions/runs/43721827665): Node 22.23.4, 비root uid1001, 7 native 항목 PASS, 파일 fsync17/디렉터리 fsync22, 검증 본체46ms, 전체 run7초. 기존 두 Jest Linux 시험 자체를 실행한 것으로 바꾸어 기록하지 않는다.
- native 범위는 실제 HOLD/gate 모듈의 uid/mode, fsync, 새 boot HOLD, weak mode·symlink·hardlink·손상 거부, timeout 후 실제 작업 보존이다. 최신 서버 패키지 전체의 Linux runtime 시험이나 Render 영속 디스크/전원 장애 복구 증명이 아니다.
- workflow는 수동 첫 run/첫 attempt만 허용, timeout5분, `permissions: {}`, checkout·사용자 secrets·npm·외부 actions·의존성 다운로드 없음. 시험 subprocess는 새 network namespace와 빈 환경, 권한 재상승 차단 아래서 실행했다. GitHub VM 전체의 filesystem 격리나 무전력 손실 내구성은 주장하지 않는다.
- 실행 직전 무료 사용액 $0.49/$12와 추가 Actions 예산 $0 Usage blocked, 실행 후 billable $0를 관측했다. 집계 지연 가능성을 기록하며 예산·계정 설정을 변경하지 않았다.

실제 백업 전에는 native 의존성을 포함한 정확한 서버 패키지 검증, 실제 instance/operator 제어 진입점, 전체 보존 파일 목록, PC 수신 ACL·독립 키 보관·정비창을 확정해야 한다. 운영 DB/키 접근·배포·정비·백업/복원0, `BACKUP_READY=false / RESTORE_READY=false` 유지.

## 이번에 연결한 경계

1. `openLegacyHoldStore`는 이미 존재하는 전용 폴더에 독점 `writer.lock`과 append-only `hold-journal.jsonl`을 만든다. 기존 파일을 truncate하거나 실패 lock을 자동 제거하지 않는다. 첫 BOOT도 HOLD이며 이전 ACTIVE를 저장하거나 복원하는 기능은 없다.
2. journal은 service/source/instance/boot UUID와 sequence/generation에 결속한다. fsync 완료 후만 drain 포트가 성공한다. 제한은 256 records / 256KiB / record 1KiB다. 초과·손상·부분 쓰기·경로 교체·중복 소유자는 차단한다. 해시 연결은 우발적 변경/손상 감지이며 외부 공격자에 대한 서명 인증이나 DB 복구 head가 아니다.
3. `createLegacyMaintenanceBootstrap`의 별도 Node HTTP front는 legacy import·DB 초기화 없이 HOLD health를 제공한다. `/health`, `/readiness`는 applicationReady=false이고 업무 요청은503이다. Render는 HTTP 2xx/3xx를 health 성공으로 취급하므로 이 응답을 업무/복구 준비 완료로 해석하면 안 된다. [Render health 문서](https://render.com/docs/health-checks).
4. 운영자 capability, 정확한 service/source/instance/bootId 및 journal 확인을 통과한 명시적 activate에서만 `loadRuntime`을 호출한다. 공개 HTTP activate/drain endpoint, 환경의 ACTIVE flag, 자동 재개는 없다. 런타임 import를 지연시키는 계약 자체는 검증했으나 운영 패키지의 모든 전이 import를 이번에 실행한 것은 아니다.
5. `adaptUnlistenedLegacyServer`는 원래 Node Server의 request listener를 보존하고 같은 프로세스에서 request 이벤트만 전달한다. 원래 Server는 listen하지 않으며 새 backend 소켓·HTTP 프록시는 없다. request listener 교체 또는 예상 밖 listen은 차단한다. 원래 patched helper가 bootstrap과 **동일 gate 객체**를 사용해야 실제 비동기 작업 전체가 계수된다.
6. drain은 신규 작업을 동기적으로 차단하고, fsync HOLD + 실제 작업0 + 현재 인스턴스 확인이 모두 통과한 경우에만 로컬 receipt를 준다. receipt는 전체 DB 집합·외부 결제/AI 정산 완료의 증명이 아니다.
7. 종료·오류·잘못된 재개는 admission과 receipt를 무효화한다. 실제 작업이 남으면 DB/runtime cleanup도 `RUNTIME_WORK_PENDING`으로 거부하고 `WAITING_FOR_WORK`로 보존한다. 실제 작업이 끝난 뒤 명시적 close만 정리한다. 프로세스 강제 종료를 안전한 drain으로 간주하지 않는다.

## 실제 파일 범위 관측 — 2026-11-15

고정 배포 SHA에 결속된 분류 scanner SHA-256은 `48a89dd9fbd7a69a9f2850a74f10b56c1733b5ecb50ff3d3a2428027508e0880`이다. Node 호출/metadata 검사 각2회, 원격 파일 설치·DB/키 본문 조회0.

| 대상 | 알려진 파일 | 미분류 regular files | 미분류 폴더 | 확인된 보호 폴더 |
|---|---|---|---|---|
| Account | 31개 / 1,362,280bytes | 2개 / 합계4,546bytes | 1개 | secrets 1개, 내부 미조회 |
| Gateway | 3개 / 409,656bytes | 1개 / 344bytes | 1개 | 추가 분류 없음 |

공개 소스 `6065f6f:src/server/accounts/accountVerificationSecrets.ts`의 정확한 `secrets` literal과 배포본 `4e1b54c`의 대응 JS만 근거로 보호 폴더를 분류했다. 배포/백업/토큰/보고서 도구의 다른 경로는 사용자 지정이므로 이름을 추정하지 않았다. unknown 이름·내용·해시는 노출하지 않고 개수와 regular-file 합계만 기록했다. 모두 보존하며 양쪽 `INVENTORY_REVIEW_REQUIRED` 유지. 디렉터리 내부 bytes·전체 집합·writer·복구는 UNKNOWN이다.

## 검증과 미검증의 구분

- Windows 최종4 suites: 77 PASS / 0 FAIL / Linux 전용2 SKIPPED. 실제 파일 journal과 실제 localhost HTTP를 사용하는 합성 시험이다. 비밀·운영 DB·원격 provider는 사용하지 않는다.
- 재시작 후 다른 bootId/HOLD, stale 승인/receipt, fsync 실패·부분 쓰기·경합·손상, timeout 뒤 늦은 작업, listener 종료 아래 cleanup 금지를 확인했다.
- `linux-private`는 uid/0700 directory/0600 files, O_NOFOLLOW 및 directory fsync를 요구한다. Windows synthetic 모드의 통과로 이 native Linux 경계를 PASS 처리하지 않는다.
- 기존 WSL 배포판 목록은 비어 있었다. 설치·다운로드·새 CI/VM/유료 자원 생성0. Linux 전용2건은 준비했으나 실제 실행0이다.

공개 코드만 있는 이미 승인된 Linux 검사 환경에서 실행할 동일 검증 명령:

```text
node node_modules/jest/bin/jest.js --runInBand --testMatch '**/tests/**/*.test.ts' --runTestsByPath tests/accounts/backupMetadata.test.ts tests/accounts/backupMetadataClassification.test.ts tests/accounts/legacyHoldStore.test.ts tests/accounts/legacyMaintenanceBootstrap.test.ts --json --outputFile <NEW_EVIDENCE_DIRECTORY>/linux-tests.json
```

새 증거 디렉터리를 먼저 준비하고 실제 운영 경로나 비밀 환경을 전달하지 않는다. 패키지 설치·새 환경 생성 승인이 이 명령에 포함되는 것은 아니다. Linux에서는 위2시험이 실행돼야 하며 skip 또는 fsync/owner 확인 실패를 통과로 처리하지 않는다.

## 운영 적용 전에 완성할 정확한 묶음

**검토된 레거시 launcher·패키지 결속 + Linux 합성 검증**이 다음 최소 코드/검증 묶음이다.

- Account base product `6065f6f70f7ed2fc2fa522e65d90dfdcb5315044` / 배포 `4e1b54c6ebf53bd7ef6f347be3e65441c829563e`, Gateway base `2c7e5c970cdf95a587178ed988dee1d6b2ada609`를 유지한다. 최신 서버 전체를 병합하지 않는다.
- 검토된 패치12파일, gate/bootstrap/HOLD 모듈, 원본 transitive inputs를 별도 manifest로 결속한다. 같은 gate module을 한 번만 설치하고 Account runtime factory/Gateway 초기화의 정확한 지연 loader를 만들어 합성 검증한다. 현재 front/adapter 검증만으로 이 패키징이 끝났다고 주장하지 않는다.
- 실제 instance 식별 포트는 고정 service/deploy/package SHA와 Render instance ID를 대조해야 한다. fixture의 상수 반환으로 대체하지 않는다. Render의 제공 변수는 [공식 문서](https://render.com/docs/environment-variables)를 따른다.
- owner capability를 만드는 검토된 운영자 진입점을 정한다. 이번 코드는 in-process capability만 제공하며 원격 operator 인증/제어를 연결하지 않았다. 공개 제어 endpoint·임의 환경변수로 대체하지 않는다.
- 실패/crash lock은 남긴다. 원 소유자 종료·외부 writer·원장 상태 검토 없이 stale PID 추정으로 삭제하거나 새로운 journal로 우회하지 않는다.

그 다음에만 미분류 항목의 정확한 보존 목록, PC 목적지/ACL·별도 복호화 키 보관·책임자, 정비창/복구 기준을 포함한 **하나의 실제 실행 승인안**을 확정한다. DB/키 접근·정비 전환·배포·전체 사본·전송·격리 복원은 그 실행안 승인 전에는 하지 않는다. 현재 `BACKUP_READY=false / RESTORE_READY=false / PRODUCTION_NO_GO`. TASK026/028·Track B HOLD 유지.
