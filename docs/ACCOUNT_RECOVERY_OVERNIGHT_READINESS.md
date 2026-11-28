# 운영 복구 후보 연결 현황 — 2026-11-16

상태: **REVIEW / PARTIAL**. 이 문서는 bootstrap·패키지·운영자 제어 후보의 실제 구현과 남은 연결을 기록한다. 운영 배포·정비 전환·운영 DB/키 읽기·백업·복원은 실행하지 않았다. `BACKUP_READY=false`, `RESTORE_READY=false`를 유지한다.

## 구현 완료

| 경계 | 구현과 확인한 동작 |
|---|---|
| 영속 HOLD와 bootstrap | 재시작은 항상 새 boot ID의 HOLD다. 공개 health listener에서 업무를 받지 않으며, 명시적 승인을 통과한 뒤에만 원본 runtime·환경·DB를 지연 초기화한다. 같은 gate가 request와 background await를 계수한다. |
| 실제 작업 종료 | drain은 fsync HOLD, 현재 인스턴스, 실제 작업0을 확인한 뒤 receipt를 발행한다. timeout·오류·listener 종료는 admission/receipt를 닫되 실제 작업이 남으면 runtime/store를 닫지 않는다. 작업 종료 후 명시적 close가 필요하다. |
| 원본 lifecycle | Account 시작4/종료4 callback을 명시적 lifecycle로 보존하고, resume에서 중복 시작하지 않는다. 원본 runnable entrypoint와 signal handler는 패키지에서 제외한다. backend는 listen하지 않고 동일 프로세스의 검토된 request/checkContinue listener를 사용한다. |
| 로컬 운영자 제어 | `legacyOperatorControl.ts`: Linux의 기존 전용0700 폴더, 같은 uid,0600 UNIX socket/descriptor로 status·activate·drain·resume를 제공한다. 공개 HTTP 제어 endpoint와 원격 identity 추정은 없다. source/artifact/service/instance/boot, 순번, 서버 내부 receipt를 대조한다. |
| timeout·재전송 | 제어 명령 timeout 뒤에도 실제 operation이 끝나기 전에는 다음 변경 명령을 받지 않는다. 잘못된·만료된·복사된 receipt, 재전송, 부팅/인스턴스 불일치는 거부한다. 기존 socket이나 실패 lock을 자동 삭제·재사용하지 않는다. |
| 독립 패키지 검사 | `legacyMaintenanceLauncher.ts`: 외부 신뢰 도구가 별도 승인된 artifact ID로 manifest와 **모든 파일 SHA**, 정확한 파일/디렉터리 집합, symlink/hardlink를 검사한다. 검증되지 않은 패키지 자신의 verifier를 먼저 실행하지 않는다. |
| 패키지 실행 연결 | `includeOperatorControl:true`를 명시해야 새 두 helper가 포함된다. 검증한 byte snapshot만 CommonJS로 로드하고 하나의 module cache/gate를 유지한다. 검증기는 임의 JS/native 코드를 가두는 sandbox가 아니다. |
| 실제 instance 연결 계약 | 현재 승인 deployment SHA와 실제 `RENDER_SERVICE_ID`, `RENDER_INSTANCE_ID`, `RENDER_GIT_COMMIT`, process PID를 대조한다. 동결 product source SHA, 과거 baseline SHA, 현재 deployment SHA, artifact ID를 분리한다. 해당 env가 없거나 다르면 시작/활성화를 거부한다. |
| 활성화 승인 | activate와 resume 각각에 현재 identity·deployment·PID, 독립 dependency evidence SHA,60초 이내 유효기간을 가진 명시적 승인 포트가 필요하다. `linux-private`는 synthetic runtime/identity port와 미커밋 helper override를 거부한다. |

같은 OS uid는 **해당 uid의 로컬 프로세스 권한**이다. 별도 사람 신원 인증 또는 Render 운영자 권한까지 검증했다고 해석하지 않는다. native dependency를 여는 포트와 활성화 승인 포트는 별도 검토 대상으로 남는다.

## 고정 배포 동작 보존

운영 읽기 전용 관측은 Account `4e1b54c6ebf53bd7ef6f347be3e65441c829563e`, Gateway `2c7e5c970cdf95a587178ed988dee1d6b2ada609`, 각각 instance1이다. 이번 후보 작성으로 변경하지 않았다. 최신 관측은 [진행 보고](../coordination/reports/RELEASE-004-OVERNIGHT-20261116-PROGRESS.md)와 함께 검토한다.

Account product source는 `6065f6f70f7ed2fc2fa522e65d90dfdcb5315044`로 유지한다. 과거 배포의 “30-day refund sweep” 수정 유실 여부를 실제 Git blob과 배포 JS로 확인했다.

- 원본120파일 중51은 원시 SHA가 일치하고69는 기존 manifest의 CRLF 표현 SHA가 일치했다. 본문 차이·누락은0이다. Git blob의 LF SHA와 기존 manifest의 CRLF SHA를 같은 raw hash로 표기하지 않는다.
- maintenance 변경9파일을 제외한111 compiled JS는 배포본과 LF 정규화 후 byte가 동일하다.
- `playPublisher.listVoidedPurchases`는 변경9파일 안에서도 배포본과 AST가 완전히 같다. 정확히30일인 구간에서 `startTime`을 생략하는 수정이 유지된다. 정규화한 메서드 SHA256: `74a2069ca1195d6a053a89ce397a076687d8442fbde3203f42b3650fc9fd839b`.
- 이를 자동 회귀에 넣었다. 최신 서버 전체 병합·원본 소스 수정·Play API 호출은 하지 않았다.

## 검증 결과와 한계

연결 경계 로컬 실행: 최초 **3 suites / 53 PASS / 0 FAIL / 1 SKIP** 뒤, 승인 만료 회귀 1건을 추가한 launcher **18 PASS**를 확인했다. 확대 복구 검증은 **16 suites / 320 PASS / 0 FAIL / 5 SKIP**이며 추가 만료 회귀 직전 실행이다. 서로 겹치는 집계를 합산하지 않는다. TypeScript `--noEmit` 및 `git diff --check` 통과.

```text
node node_modules/jest/bin/jest.js --runInBand --silent --testMatch '**/tests/accounts/legacyMaintenanceLauncher.test.ts' '**/tests/accounts/legacyOperatorControl.test.ts' '**/tests/accounts/legacyMaintenancePackage.test.ts'
node node_modules/typescript/bin/tsc --noEmit
git diff --check
```

새 launcher 시험은 실제 공개 패키지 파일·HOLD journal·localhost HTTP와 **합성 runtime**을 사용한다. 기존 패키지 및 보호 자료를 지우지 않았다. 새 패키지의 실제 Firebase/Google/native runtime을 실행했다는 뜻은 아니다. Windows의 Linux 전용5시험 SKIP는 그대로 보존한다. 별도 신규 Linux CI run43772997188에서 Node24.15.0, 실제 UNIX socket0600·같은 uid·재시작 HOLD·변조 거부·SQLite backup API·합성 키 봉투/암호문 대조를 검증했다. Account는 cold-HOLD만, Gateway는 원래 mock runtime만 실행했다. 이를 전체 AI-approved Account runtime 또는 운영 복구의 합격으로 확대하지 않는다. [실제 Linux 증거](../coordination/reports/RELEASE-004-OVERNIGHT-20261116-LINUX-EVIDENCE.json).

검증 항목은 잘못된 artifact ID·파일 변조/추가/누락·hardlink/junction, 위조된 검증 handle, 잘못된 실제 instance, cold HOLD와 runtime import0, 승인 거부/만료, 활성화·drain·resume, 실행 중 파일/instance 교체, 실제 pending work 아래 store/lock 보존, 실제 모드의 synthetic port 거부다.

## 실제 연결 API

1. 검토한 커밋으로 `buildLegacyMaintenancePackage({repoRoot, role, recoveryRevision, includeOperatorControl:true})`를 만든다. 원본은 Git blob만 사용한다. 작업 중 helper override를 포함한 패키지는 실제 모드에서 사용할 수 없다.
2. 외부 신뢰 도구의 `verifyLegacyPackageDirectory({directory, expectedArtifactId})`로 전체 패키지를 검증한다. `expectedArtifactId`를 같은 미검증 폴더에서 읽어 신뢰 기준으로 사용하지 않는다.
3. 검증 handle을 **같은 외부 신뢰 모듈 인스턴스**의 `launchLegacyMaintenance`에 전달한다. 복제한 handle이나 패키지 내부의 다른 verifier/launcher로 교체하지 않는다. 필수 포트는 `approvedInstance`, 정확한 Render `environmentContract`, 전용 `holdDirectory`/`operatorDirectory`, `front`, `authorizeActivation`, `loadPublicDependency`, `readRuntimeEnvironment`다. 상태 폴더와 패키지는 서로 포함 관계가 없어야 한다.
4. 시작 결과는 HOLD다. 같은 uid의 명시적 운영자 명령만 activate한다. 승인 포트는 `{approved:true,purpose:'operator-approved-runtime',identity,deploymentSha,processId,dependencyEvidenceSha256,expiresAtMs}`를 반환해야 한다. 정확한 실제 identity와 만료를 재검사한 후에만 원본 runtime을 연다.
5. 백업 전 drain receipt를 얻더라도 그것만으로 모든 DB/외부 정산이 일관된 백업이라고 판정하지 않는다. snapshot·보존 목록·writer 확인과 결속해야 한다.

이 문서는 실행 명령이나 운영 배포 승인이 아니다. 실제 launcher를 자동 실행하는 CLI/배포 설정은 추가하지 않았다.

## 남은 최소 연결

1. **남은 Linux/실제 연결 검증**: 새 Git-bound artifact의 제어·snapshot·암호화 합성 CI는 완료했다. 전체 AI-approved Account runtime, 실제 FFmpeg, 운영 Render identity env 계약과 dependency closure 결속은 아직 확인해야 한다. 이전 mock 또는 cold-HOLD 결과를 소급 적용하지 않는다. 누락 값을 추정해 활성화하지 않는다.
2. **운영 승인/의존성 포트 연결**: 검증된 실제 dependency closure와 현재 instance 승인 기록을 연결한다. 임의64자 문자열을 evidence로 간주하거나 이전 artifact의 합격을 재사용하지 않는다.
3. **백업 묶음 연결**: 전체 보존 파일·writer·정비창·PC 수신 ACL·별도 복호화 키 보관·책임자를 결속한다. `sqliteSnapshotCapture.ts`, `recoveryKeyEnvelope.ts`와 `syntheticPcBackupDrill.ts`의 실제 합성 SQLite→암호화→독립 사본 대조는 구현됐고 drill 10시험이 통과했다. 운영 보관함·인증된 외부 전송 연결은 구현/검증되지 않았다. 실제 root의 secrets/미분류 항목은 정확한 목록 검사에서 거부하며 예외로 누락시키지 않는다.
4. 위 증거를 모은 뒤 실제 배포/정비/DB·키 접근/전송·격리 복원 범위의 검토를 받는다. 기존 운영 자료와 실패 증거는 계속 보존한다.

독립 읽기 검토에서 승인 검사 후 최종 identity 확인의 비동기 경계를 넘으며 승인이 만료될 수 있는 결함을 발견했다. 마지막 확인 뒤 만료를 재검사하고, 이때 runtime·환경·dependency 로드가 모두 0인 회귀를 추가했다. 이 수정은 운영자 권한 또는 실제 Linux 배포 검증을 대신하지 않는다.
