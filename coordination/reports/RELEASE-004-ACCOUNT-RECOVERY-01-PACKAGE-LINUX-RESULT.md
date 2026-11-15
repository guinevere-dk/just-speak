# RELEASE-004-ACCOUNT-RECOVERY-01 — 서버 패키지 결속·Linux 검증

**REVIEW / PARTIAL. 실제 Linux 합성 검증 성공, BACKUP_READY=false / RESTORE_READY=false.**

사용자가 Linux 검증 이유를 확인한 뒤 “좋아. 다음 진행하자”로 후속 준비·검증을 요청했다. 기존 서버 계보를 보존한 후보 패키지를 만들고 GitHub의 무료 범위에서 공개 코드만 실행했다. 운영 배포·정비·DB/키 내용·실제 백업/복원은 모두0회다.

- 구현: `codex/account-recovery-01` **88c61eef0d943239e56425fd484430baf0145bdd** — 일반 push·원격 일치.
- 공개 검사기 준비 `e9926bea235b79eb3f34491c534cf27896c9b182`, 길이/권한 보완 `9f21735d3c85c369b3e0050a4f52df0a617bcc2f`를 포함한다.
- 기본 브랜치 등록: **a397bd81f61849743ff72e07938115d2373e4249**, `.github/workflows/account-recovery-linux-hold.yml` **한 파일만** 추가. 기본 브랜치 이전 SHA `57a64b05c636222a940d8fb73232d7f834c55174`.
- 협업 기준 `cadd374c495d4db8113c2fd3ad200394fa122eba`. [직전 보고](RELEASE-004-ACCOUNT-RECOVERY-01-BOOTSTRAP-RESULT.md)와 모든 과거 증거를 보존한다.
- [이번 증거 JSON](RELEASE-004-ACCOUNT-RECOVERY-01-PACKAGE-LINUX-EVIDENCE.json).

## 실제 해결한 문제

1. 고정 Git 소스 Account `6065f6f70f7ed2fc2fa522e65d90dfdcb5315044`, Gateway `2c7e5c970cdf95a587178ed988dee1d6b2ada609`의 상대 import·패치 입력·공개 lock·helper SHA를 별도 manifest에 결속했다. 최신 서버 전체를 병합하지 않았다. gate 모듈은 하나이며 loader가 다른 gate class/instance를 거부한다. 정확한 service/source/instance와 STARTING을 검사한 뒤에만 runtime/environment를 읽는다.
2. backend를 listen하지 않으면 Account의 `listening`에 연결된 정리·구매 ACK 재시도 작업이 빠지는 문제가 있었다. 원래 시작4개/종료4개를 명시 lifecycle로 옮겼다. Gateway의 초기 purge·정기 purge도 보존한다. 재개 시 시작 작업을 중복 실행하지 않는다.
3. 원래 runnable entrypoint의 SIGTERM 처리·5초 강제 exit·직접 store.close를 후보에서 제외했다. 시작 중 front는 HOLD이고 실제 callback/자손 작업이 남으면 timeout 뒤에도 DB cleanup을 거부한다.
4. 새 front가 인증/HOLD 판단 전에 자동 `100 Continue`를 보내고 승인 요청에는 두 번 보낼 수 있는 HTTP 회귀를 발견해 수정했다. 원래 checkContinue 이벤트를 전달하고 HOLD/거부0회·승인1회, 8192-byte 헤더 제한과 timeout/연결 제한을 검증했다.
5. 실제 Linux에서 uid/mode·fsync·O_NOFOLLOW·hardlink 거부·새 boot HOLD·손상 보존·timeout 뒤 작업 계수를 확인했다. Windows 합성 시험만 있고 실제 Linux 증거가 없던 공백을 좁혔다.

## 고정 후보 패키지

커밋 후 `buildLegacyMaintenancePackage`를 최종 SHA에 대해 **helperOverrides 없이** 실행해 두 소스 패키지를 실제 로컬 파일로 보존했다. 검증 반환은 `SOURCE_PACKAGE_VERIFIED_NOT_DEPLOYED`다.

| 항목 | Account | Gateway |
|---|---:|---:|
| TS 소스 모듈 / 상대 edges | 123 / 240 | 50 / 80 |
| payload 파일 / bytes | 127 / 1,307,332 | 54 / 379,248 |
| 원본 lock에서 선택한 runtime entries / edges | 192 / 302 | 2 / 1 |
| 로컬 JSON 사본 bytes | 1,467,249 | 415,775 |

Account에는 lock에서 선택되지 않은 **optional peer3개**가 남는다: `@firebase/database-compat → @firebase/app(0.x)`, `@firebase/app-compat(0.x)`, `node-fetch → encoding(^0.1.0)`. 원본 optional 표시를 보존한 것이며 설치·실행 가능성을 독립 검증한 것은 아니다. Gateway optional missing0. 상세 archive SHA·artifactId·helper SHA는 증거 JSON에 있다.

실제 npm 아카이브 설치·native SQLite ABI·외부 패키지 초기화·패키지 전체 semantic typecheck는 이번 범위에서 미검증이다. 생성한 package의 Node 계약은 **>=24 <25**다. 아래 Linux core probe의 Node22 결과를 전체 Node24 서버 패키지 통과로 바꾸지 않는다.

## 실제 Linux 실행

[GitHub Actions run 43721827665](https://github.com/guinevere-dk/just-speak/actions/runs/43721827665) — **Success / run1 / attempt1**, dispatch1·probe1·자동재시도0. 2026-11-15 13:58:57 UTC 접수, job13:59:00~13:59:03 UTC, UI 총7초.

- Ubuntu24.04 x64, runner image `20261111.370.1`, Node **22.23.4**, 비root uid1001.
- 4개 공개 입력, 합계41,377bytes. manifest SHA-256 `50f6598ac21f42fa947923d8b6ce6a2e0c4ba2c04daae30b9606c15d978adc92`.
- HOLD/gate는 직전 `c63bee9`와 최종 구현의 동일 SHA256이다. 새 서버 runtime이나 최신 bootstrap 전체를 Linux에서 실행한 것은 아니다.
- **7 native 항목 PASS**: private modes/fsync/restart HOLD, weak directory/file modes 거부, 실제 kernel O_NOFOLLOW/symlink 거부, hardlink 거부, 부분/손상 파일 보존, 독점 owner/자동 재개 금지, timeout 뒤 실제 작업 보존.
- 실제 fsync 관측: regular file17, directory22. 검증 본체46ms. 기존 Jest의 Linux 전용2시험을 직접 실행했다는 주장은 하지 않는다.
- 실행 명령: `node --max-old-space-size=128 runLinuxHoldProbe.cjs run /tmp/just-speak-hold-probe-43721827665-1 50f6598ac21f42fa947923d8b6ce6a2e0c4ba2c04daae30b9606c15d978adc92`.
- raw job log21,873bytes, SHA256 `2e390a61a320d111b0ac5e89a446add1fd6a2eddf8c9bf641591084d06862609`. 로컬에 보존하고 공개 보고에는 정제한 receipt만 기록한다.

### 실행·비용 경계

기존 기본 브랜치 workflow4개 모두 manual-only임을 확인했다. 새 workflow도 `workflow_dispatch`, 첫 run/attempt,5분, `permissions: {}`로 한정했다. 원격 등록 후 diff가 한 파일이고 workflow SHA256 `8bdfe663420f5d213f5c4a36fc396e5e0dd89d32eec21bb8df894c99ea2cfada`가 로컬과 같은지 확인했다. branch protected=false를 확인했으며 ruleset 조회403은 Free/private 기능 제한 응답이었다. 보호 설정 변경·우회·강제 push0.

checkout·저장소 전체·사용자 secrets·GitHub API token의 명시 전달·외부 actions·npm 설치·의존성 다운로드·artifact 업로드0. 등록 파일 안의 gzip payload를 압축/해제/개별 파일 해시로 확인했다. `steps.run`17,283자로21,000 제한 이하를 시험했다. 시험 subprocess는 새 network namespace의 loopback 외 interface0/IPv4·IPv6 route0 검사 후, uid/gid를 낮추고 `env -i`, no-new-privs·capability 제거,90초/CPU60초/Node heap128MiB로 실행했다. 호스트 방화벽·운영 ACL은 바꾸지 않았다.

이는 GitHub VM 전체의 filesystem 접근 통제나 완전한 적대적 코드 sandbox가 아니다. 고정된 검토 코드만 썼으며 Node/core filesystem의 성공을 Render의 실제 디스크·전원 장애 복구 증명으로 해석하지 않는다. 시험 프로그램 외 GitHub runner 자체의 네트워크 bytes/전체 VM 디스크 사용량은 UNKNOWN이다.

실행 전과 직전에 Actions 포함 사용액 **$0.49/$12**, 추가 사용 예산 **$0·Usage blocked**, storage0GB/0.5GB를 화면에서 확인했다. 종료 후에도 billable **$0**, 사용액 표시는 $0.49였다(집계 지연 가능). Linux 표준 요율 $0.006/분 기준 1분 올림 추산$0.006이며 실제 청구와 구분한다. 비용·예산 설정 변경0. [공식 요율](https://docs.github.com/en/billing/reference/actions-runner-pricing), [포함 사용량 원칙](https://docs.github.com/en/actions/concepts/billing-and-usage).

## 로컬 검증

**4 suites /65 PASS /0 FAIL /0 SKIP**, Linux7개와 별도 집계한다.

| 파일 | PASS |
|---|---:|
| legacyMaintenancePackage.test.ts |17|
| legacyMaintenanceBootstrap.test.ts |25|
| linuxHoldProbe.test.ts |14|
| linuxHoldWorkflow.test.ts |9|

```text
node node_modules/jest/bin/jest.js --runInBand --testMatch '**/tests/**/*.test.ts' --runTestsByPath tests/accounts/legacyMaintenancePackage.test.ts tests/accounts/legacyMaintenanceBootstrap.test.ts tests/accounts/linuxHoldProbe.test.ts tests/accounts/linuxHoldWorkflow.test.ts --json --outputFile artifacts/recovery-package-linux-20261115/final-tests.json
node node_modules/typescript/bin/tsc --noEmit
node --check scripts/recovery/legacyMaintenancePackage.cjs
npm run workspace:check
git diff --check
```

TypeScript·구문·diff·정본 workspace(1.1.9/88, release82Ancestor=true) 통과. 후보 폴더에서 workspace 명령은 의도된 canonical 경로 guard로 exit1이었고 정본에서 다시 확인했다. 최초 root localhost 실행은 sandbox EACCES로16실패/23통과였으며 결과를 보존했다. 동일 합성 loopback에 한정한 권한 실행에서39통과, HTTP 보완 후 최종65통과다. 최초 generator 압축 방식은 길이 제한 회귀1실패였고 plaintext JSON gzip으로 수정한 후 통과했다. CI 실패/재시도는 없다. 최종 테스트 JSON SHA256 `a90cbca0c2f312370a70a7f2e89afeef9ed20cee75489332edbfc0232a5721f6`.

## 남은 최우선 차단과 다음 최소 범위

**최우선은 Node24·실제 runtime 의존성을 포함한 두 서버 후보의 합성 실행 검증과 운영자/instance 제어 연결이다.** 이번에 source package·동일 gate·핵심 Linux 파일 경계를 확보했으나 아직 그대로 운영 배포할 수 없다. 이때 실제 SQLite 사본/가짜 키·가짜 provider만 사용하고 운영 데이터를 가져오지 않는 최소 smoke 검증을 준비한다.

실제 백업 승인안에는 전체 파일 집합(직전 미분류3파일/2폴더와 보호 secrets), PC 정확한 수신 경로/ACL, PC와 별개인 복호화 키 보관, 책임자·정비창·실패/재개 기준이 여전히 필요하다. 이를 확인하기 전 운영 DB/키 접근·배포·정비 전환·복사/전송·복원은 실행하지 않는다. 동작 미확인 구형 backup.cjs나 운영 서버 자체를 시험 환경으로 쓰는 우회는 없다.

L5만 진전, L1/L2/L3/L4/L6과 사용자 예정 AI/구매 내부 테스트는 유지한다. signed v88 보존·새 Android 빌드0. `PRODUCTION_NO_GO`, TASK026/028·Track B HOLD. 다음 TASK 발행0. 실제 백업 완료일은 운영/키 보관 조건 확정 전 미정이다.

## 보존·저장공간

동결 app0e632c59 / runnerb48b187c / server8d31ca30 원격 SHA 불변. 기존 첨부9개·정본 pilot3파일·과거 보고/실패증거 보존. 이번 Render 호출·운영 metadata scan·운영 DB/키 내용·운영 삭제·정비·배포·실제 백업/복원·AI·결제·Play·기기0.

이번 명시 증거/공개 패키지 fixture10디렉터리의 측정 합계4,501,765 logical bytes. 이 값은 측정 파일 자체 생성 전이며 전체 프로젝트 사용량/고유 할당량이 아니다. 측정 대상 외 tiny localhost fixture는 별도 보존, 전체 재귀/전수해시 반복0. 보호 증거이므로 기존 파일 삭제/캐시 정리0. GitHub VM 임시 filesystem은 서비스의 일회용 수명에 따르며 raw job log와 정제 결과는 로컬 보존했다.
