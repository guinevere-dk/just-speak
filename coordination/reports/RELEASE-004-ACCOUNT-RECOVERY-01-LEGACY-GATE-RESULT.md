# RELEASE-004-ACCOUNT-RECOVERY-01 — 운영 메타데이터·레거시 정비 연결 후보

상태: **REVIEW / PARTIAL / BACKUP_READY=false / RESTORE_READY=false / PRODUCTION_NO_GO**.
사용자 “다음 진행하자” 후속 범위다. PC 암호화 보관 선택을 유지하며, 고정 두 서버의 metadata-only 조회와 별도 후보의 합성 구현을 수행했다. 실제 백업·복원·운영 연결 완료는 아니다.

- 후보 브랜치: `codex/account-recovery-01` ([구현 diff](https://github.com/guinevere-dk/just-speak/commit/c45c64aab278dbc98ed7d25b6dd523bea4364e35))
- 구현: `c45c64aab278dbc98ed7d25b6dd523bea4364e35` (기준 `fe2f03f91e534281d8ca470a904e3fd4c6a77094`)
- 관측/검증 집계: [EVIDENCE](RELEASE-004-ACCOUNT-RECOVERY-01-LEGACY-GATE-EVIDENCE.json)
- 이전 준비/56시험: [PC-PREP](RELEASE-004-ACCOUNT-RECOVERY-01-PC-PREP-RESULT.md), 원문과 원시 증거 보존.

## 실제 두 서버에서 확인한 것

Render MCP로 대상·배포를 재확인하고 전용 Render Shell에서 공개 metadata 검사기만 실행했다. 정본 SHA와 production source는 아래와 같다.

| 구분 | Account | Gateway |
|---|---|---|
| 서비스 ID | srv-db9j7ndg1s2s738ts8mg | srv-dapr62s9v7es739l8ejg |
| 배포 SHA | 4e1b54c6ebf53bd7ef6f347be3e65441c829563e | 2c7e5c970cdf95a587178ed988dee1d6b2ada609 |
| product source | 6065f6f70f7ed2fc2fa522e65d90dfdcb5315044 | 2c7e5c970cdf95a587178ed988dee1d6b2ada609 |
| 인스턴스 / 디스크 | 1 / 1GB / /var/data | 1 / 1GB / /var/data |
| 알려진 DB / sidecar | 11 / 20 | 1 / 2 |
| 알려진 파일 bytes | 1,362,280 | 409,656 |
| 미분류 파일 / 디렉터리 | 2 / 2 | 1 / 1 |
| 관측 볼륨 여유 bytes | 1,001,574,400 | 1,003,405,312 |
| 검사 판정 | BLOCKED: INVENTORY_REVIEW_REQUIRED | BLOCKED: INVENTORY_REVIEW_REQUIRED |

- 두 서비스 모두 조회 시 maintenance=false, autoDeploy=off. 설정은 바꾸지 않았다.
- 합계 **34파일 / 1,771,936bytes**는 허용 이름에 맞은 파일 합계다. 미분류 항목을 제외했으므로 전체 백업 크기·전송량으로 확정하지 않는다.
- 미분류 항목은 개수만 기록했다. 이름·본문 공개, 재귀 탐색, DB open/SQL/hash/키 접근은 하지 않았다. unsafe 관측0/orphan sidecar0은 전체 안전성 보증이 아니다.
- writer 상태, 외부 writer, 스캔 중 변경, 활성 기능·schema·키 세대, 파일 집합 완전성·복구 가능성은 UNKNOWN이다.
- 고정 scanner `scripts/recovery/inspectBackupMetadata.cjs` SHA-256: `dce7f11257f316ba2702cd3a6bbc7c6b7d9a90c842c677bb7ed3f812b7bf9bb2`.
- 원격 Node 호출 **3회**, 실제 metadata scan **2회**. 최초 Account stdin 진입은 `require.main !== module`로 함수 진입 없이 끝났다. 로컬 재현 후 공개 소스 SHA 검증 loader가 export를 직접 호출하도록 변경해 Account/Gateway 각1회 확인했다. 서버에 검사 파일을 설치하지 않았다. 셸/플랫폼 자체 기록 동작까지 무쓰기라고 주장하지 않는다.
- PC 제안 backup root는 아직 없다. 초기 C 여유 31,845,294,080bytes만 관측했으며 ACL·Git/동기화 경계·키 분리 보관은 미확정이다. 실제 PC 백업 경로를 만들지 않았다.

## 실제 구현과 검증 수준

1. `legacyMaintenanceGate.ts`: 기본 HOLD, 실제 instance/source/owner capability 결속, 신규 HTTP·RTDN admission 차단, 실제 비동기 작업 계수, 영속 HOLD 포트 완료와 작업0을 함께 요구하는 drain, timeout/abort/종료/실패 시 receipt 무효화. receipt는 같은 controller의 같은 세대 객체에만 유효하고 항상 LOCAL_PROCESS_ONLY / productionApproval=false다.
2. `legacyMaintenancePatch.cjs`: 고정 product source 및 12개 파일의 SHA-256 전부 확인 후 메모리에서만 후보를 만든다. Account/Gateway의 Promise.race 실제 작업, HTTP handler, 타이머와 시작·종료 지점에 최소 hook을 넣는다. 원본 Git 소스·운영 compiled artifact를 덮어쓰지 않는다.
3. 실제 Account의 `ctx.execute(...)` Promise.race를 추출해 합성 provider/body와 실행했다. 원본의 HTTP-only 추적은 timeout 뒤 작업이 남은 채 drain 완료를 내는 문제를 재현했다. 수정본은 실제 작업·본문/후속 저장 경계가 끝나기 전까지 DRAINING을 유지한다.
4. 독립 검토에서 기존 entrypoint의 catch가 시작 실패를 흡수해 ACTIVE로 오인하는 문제와 listener 종료 후 receipt 무효화 누락을 발견했다. 합성 재현을 근거로 실패 전파·listener 준비/종료 경계를 보완하고 재검증했다. 중간 실패를 최종 PASS 집계에 중복 합산하지 않는다.
5. PC 백업 실행 계획에 이번 실제 파일 관측, 운영 연결의 한계와 다음 조건을 추가했다.

**미완료:** operator 인증/제어 transport, 실제 instance 확인 포트, durable HOLD 저장 어댑터, 초기 HOLD health listener/bootstrap, 외부 writer/미정산 작업 대사, 전체 SQLite 일관 사본과 암호화 전송·키 보관 연결. 기본 boot는 기존 listener도 보류하므로 후보를 그대로 Render에 배포하면 health를 만족하지 못할 수 있다. 런타임에 연결되지 않은 독립 후보이며 운영 배포용 완성품이 아니다. 생성된 12개 공개 소스의 parse/transpile·합성 entrypoint 검증을 전체 legacy 패키지/운영 검증으로 확대하지 않는다.

## 최종 검증

최종 **3 suites / 57 PASS / 0 FAIL**: gate29, patch25, 실제 timeout 통합3. 전체 TypeScript·생성기 구문·diff 검사 PASS. 정본에서 workspace 검사 PASS(1.1.9/88, release82Ancestor=true). 독립 검토가 지적한 시작/종료 두 결함은 수정 후 재검토에서 추가 수정 요청 없음.

```text
node node_modules/jest/bin/jest.js --runInBand --testMatch '**/tests/**/*.test.ts' --runTestsByPath tests/accounts/legacyMaintenanceGate.test.ts tests/accounts/legacyMaintenancePatch.test.ts tests/accounts/legacyMaintenanceIntegration.test.ts --json --outputFile artifacts/account-recovery-legacy-gate/final-tests.json
node node_modules/typescript/bin/tsc --noEmit
node --check scripts/recovery/legacyMaintenancePatch.cjs
npm run workspace:check  # 정본 workspace에서 실행
git diff --check
```

최종 Jest JSON SHA-256 `08f44068716c9343be3eccc47f3fb867ea201a495d7a45303d2a2be8f4027426`. 개인 로컬 경로를 포함한 원시 시험 JSON은 로컬 보존하며 Git에는 집계·해시만 기록한다. 6개 후보 파일의 민감정보 패턴 검사0건과 diff 검토를 수행했다. 전이 import의 초기화 부작용은 전체 운영 계보에서 아직 입증하지 않았다.

합성 입력과 고정 공개 Git source만 사용했다. Git blob 조회는 읽기 전용이다. 실제 결제·AI·DB·키·네트워크 provider 호출은 없었다.

## 남은 최우선 차단 및 다음 최소 범위

**실제 운영 두 서버에서 전체 writer를 안전하게 중단하고 완전한 파일 집합의 일관 사본을 만드는 운영 연결이 아직 없다.**

하나의 후속 묶음으로 (1) 미분류 파일3개/디렉터리3개의 역할만 분류할 metadata 허용 목록, (2) 초기 HOLD health/bootstrap·영속 HOLD·실제 instance/운영자 결속을 합성 검증한다. UNKNOWN을 무시하거나 기존 축약 backup.cjs로 대체하지 않는다. 운영 적용은 검토된 정확한 후보 SHA·되돌리기·정비창과 별도 DB/키 접근 범위가 확정된 후에만 진행한다.

그 다음 승인된 짧은 정비창에서 전체 drain → 일관 사본 → 서버 암호화 → PC 수신/암호문 해시 대조 → 비운영 격리 복원을 검증한다. PC 선택만으로 운영 중단·DB/키·복구를 승인받았다고 해석하지 않는다.

L5는 실제 크기 관측과 레거시 hook 검증만 진전됐다. L1/L2/L3/L4/L6 판정은 유지한다. 기존 signed v88 존재·보존, 새 빌드0. AI 자동 증감/시험 구매/앱 E2E는 사용자 예정 내부 테스트에 남긴다. 실제 백업·복원 완료일은 운영 연결과 정비창 확인 전 미정이다.

## 보호 및 자원

- 실제 metadata scan2 외 운영 DB/키 본문·계정 삭제·백업·복원·정비 전환·배포·유료AI·실결제·메일·Android·기기·Play·기존 파일 삭제 **0회**.
- app `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, server `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` 원격 SHA 불변 확인.
- 기존 미추적 첨부와 별도 pilot3파일 보존/stage 제외. 기존 원시 로그와 이전 검증 증거를 삭제하지 않았다.
- 이번 증거 디렉터리3파일 29,460bytes 보존. 볼륨 여유 수치는 관측값이며 정리 확보량이 아니다. 기존 파일 삭제0, 대규모 재귀 스캔0. 새 검증/관측/패치 manifest 원본 보존.
- TASK026/028·기존 Track B HOLD, 다음 TASK 자동 발행/실행0. REVIEW 제출하며 Codex의 최종 PASS 판정0.
