# RELEASE-004-ACCOUNT-RECOVERY-01 — Node24 실제 런타임·PC 실행안

**2026-11-16 KST / REVIEW / PARTIAL. 합성 런타임 검증 성공, BACKUP_READY=false / RESTORE_READY=false / PRODUCTION_NO_GO 유지.**

사용자 “다음 진행해라”의 후속 범위로 고정 Account/Gateway 소스에 실제 공개 의존성과 Linux native SQLite를 연결했다. 실제 운영 서버·DB·키를 시험 입력으로 사용하지 않았다. 사용자는 암호문은 이 PC, 복호화 키는 기존 비밀번호 관리자에 별도 보관하는 방식을 선택했다. 실제 키 생성·보관·백업 실행은 0회다.

- 실행 코드: `codex/account-recovery-01` **40ee0bb22ad94eedf7493196a018027250fc0c42**. 앞선 구현 ed55b60·외부 통신 계수 보완 a21dea1 포함.
- 최종 후보 문서: **753e4bf80ebe4db99e2e0b5e23b48afb050e6bee**. 40ee0bb 위 PC 실행안 한 파일만 성공 결과 반영. 실행 코드 차이 없음.
- 고정 helper: **88c61eef0d943239e56425fd484430baf0145bdd**. 원본 Account `6065f6f70f7ed2fc2fa522e65d90dfdcb5315044`, Gateway `2c7e5c970cdf95a587178ed988dee1d6b2ada609` 유지.
- 협업 기준: `77ab088be2216fb3b42cb8ca3ce594350eb22698`. [직전 패키지·Linux core 보고](RELEASE-004-ACCOUNT-RECOVERY-01-PACKAGE-LINUX-RESULT.md)와 이전 모든 실패/성공 증거 보존.
- [이번 검증 집계](RELEASE-004-ACCOUNT-RECOVERY-01-NODE24-RUNTIME-EVIDENCE.json).

## 구현과 수정

10파일을 후보에 추가했다. 동결 소스·의존성 버전을 변경하지 않았다.

| 파일 | 목적 |
|---|---|
| `scripts/recovery/legacyRuntimeSmoke.cjs` | 실제 고정 factory/SDK/SQLite를 합성 환경에서 실행하고 HOLD·drain·재시작·원본 해시 확인 |
| `scripts/recovery/prepareLegacyRuntimeCi.cjs` | 정확한 Git SHA에서 공개 소스6파일 추출, 개인 경로·자격증명 패턴 및 runtime lock 검증 |
| `scripts/recovery/verifyLegacyNativeArchive.cjs` | 원래 lock SRI와 npm cache 아카이브·실제로 설치된 Linux native 바이트 대조 |
| `scripts/recovery/runLegacyRuntimeLinux.sh` | 별도 mount/network/PID namespace, private tmpfs·chroot·비root 실행, 안전한 JSON 수집 |
| `scripts/recovery/buildLegacyRuntimeWorkflow.cjs` | 고정 도구/커밋·수동 실행 번호·비용 확인에 결속한 workflow 생성 |
| `tests/accounts/legacyRuntimeSmoke.test.ts` | 실제 합성 SDK·SQLite·모듈 경계·외부 호출 거부 회귀 |
| `tests/accounts/legacyRuntimeCiPreparation.test.ts` | 출처·lock·민감 입력·Git 객체·심볼릭 링크 경계 회귀 |
| `tests/accounts/legacyRuntimeWorkflow.test.ts` | 수동 번호·권한·고정 SHA·격리/출력 경계 회귀 |
| `tests/accounts/legacyNativeArchive.test.ts` | 변조 아카이브·다른 native 바이트 거부 |
| `docs/ACCOUNT_RECOVERY_PC_EXECUTION_PLAN.md` | PC 목적지·별도 키 보관·전체 목록·정비/전송 실행안과 미구현 포트 구분 |

원래 Account billing-only도 초기 환불 sweep에서 Google 인증 토큰/voided 구매 조회를 시도한다. 이를 예외를 삼키는 성공으로 처리하지 않고, 토큰1회·정확한 voided GET1회만 명시적인 가짜 공급자로 연결했다. 원래 request parsing과 lifecycle은 유지한다. 다른 DNS/socket/fetch 시도는 거부·계수하고, 의도한 외부 socket 부정 검사1회보다 많으면 실패한다.

첫 실제 Linux 실행은 Firebase SDK 초기화에서 `LEGACY_SMOKE_MODULE_NOT_LOCKED`로 실패했다. `lru-memoizer`/`jwks-rsa` 아래 이미 lock에 있는 lru-cache11.5.3의 `dist/commonjs/package.json`은 모듈 방식 선언용인데, 검사기가 별도 설치 패키지로 오인했다. 가장 깊은 감사된 패키지 root에 귀속하도록 수정하고, 미승인 중첩 `node_modules`·대소문자 우회·symlink/realpath 탈출 거부는 유지했다. 의존성 추가·해시 신뢰 완화 없이 실제 Firebase 합성 인증서 초기화/정리 회귀를 통과했다.

## 실제 Linux 실행 결과

| 구분 | 첫 실행 | 수정 후 실행 |
|---|---|---|
| Run | [43726098201](https://github.com/guinevere-dk/just-speak/actions/runs/43726098201) | [43727215159](https://github.com/guinevere-dk/just-speak/actions/runs/43727215159) |
| 수동 번호/attempt | 1 / 1 | 2 / 1 |
| workflow SHA | 2ec12db2549df2d7dfe1b79271905ba5263714ee | 58098685e0e4899632bfa7d5ba485d1b03c65575 |
| 후보 SHA | a21dea13fd6f217661debe51190fd033c8a5029f | 40ee0bb22ad94eedf7493196a018027250fc0c42 |
| UTC 접수 | 2026-11-15 14:45:35 | 2026-11-15 14:58:06 |
| UI 총 시간 | 20초 | 27초, job23초 |
| 결과 | SDK 초기화 검사기 오류로 실패 | **SYNTHETIC_SMOKE_PASS / exit0** |

이번 Node24 수동 CI2회, 자동 재실행0. 직전 Node22 Linux core7항목/run43721827665와 별도다. 실패 로그·이전 준비물은 보존했다. 최종 runtime 영수증 SHA256: `2e8d131a2c1ae2975daeea93724a296ad2bd09143798a7550d8a8ba52110d164`.

Ubuntu24.04 x64 이미지 `20261111.127.1`, **Node24.15.0 / ABI137 / SQLite3.53.4**, 비root에서 실행했다.

| 실제 합성 확인 | Account | Gateway |
|---|---:|---:|
| phase | billing-only, 판매 비활성 | mock |
| 통과 항목 | 13 | 11 |
| 실제 로드한 공개 앱 모듈 | 124 | 51 |
| lock 버전/해석 대조 entries | 192 | 2 |
| 종료 후 integrity=ok SQLite | 8 | 1 |
| 보존된 합성 시험 row | 1 | 1 |

공통: cold HOLD 상태에서 환경/DB import 없음, 잘못된 owner 거부, 실제 factory·단일 front listener·health/readiness·인증 거부, 실제 SQLite 쓰기, 작업이 남은 동안 drain 대기와 신규 admission 차단, writer0 이후 fsync/close, resume 시 타이머 중복 없음, 재시작 HOLD 및 구형 receipt 거부. Account는 실제 Firebase SDK의 **합성 RSA 인증서 initialize/getAuth/delete**도 실행했다. 실제 Firebase 인증·Play 거래·AI-approved factory는 검증하지 않았다.

합성 SQLite9개는 빈 테스트 세대 안에서 생성한 것이다. 운영13종 복구 전체 또는 실제 구매/삭제/AI 장부 대사 완료를 뜻하지 않는다. 가짜 Google 토큰1/voided 응답1, 실제 provider 호출0. 네트워크 계수는 의도한 부정 socket1만 거부, 외부 전송0이다.

## 공개 입력·native 무결성

- 최종 준비물6파일 **2,044,108bytes**, manifest SHA256 `82b4d8a72475f05e1dbfa89c1985a493f98eebc27f7202da5f170c05bae57ef5`. 같은 커밋의 로컬 준비물과 실제 Linux 출력 일치.
- Account artifact `ddf3ed8ce417de12a4f5ec50a6fa506ff1fb842d15d19b663f69a16d331372f4`, Gateway `7003bd4daea8b80efcd188dade1da0e29988e5e60ab9d80b457d58cbf2c81b8c`를 실행기에 고정했다.
- 공식 Node 배포본 SHA256 `472655581fb851559730c48763e0c9d3bc25975c59d518003fc0849d3e4ba0f6`를 [공식 SHASUMS](https://nodejs.org/download/release/v24.15.0/SHASUMS256.txt)와 대조했다. TypeScript6.0.3도 고정 SRI로 검사했다.
- `npm ci --ignore-scripts --omit=dev --no-audit --no-fund --fetch-retries=0`, 공개 registry와 빈 npmrc만 사용. 192패키지 설치, 원래 lock 불변. 설치 script/native compile0.
- better-sqlite3 **13.0.3** 아카이브11,402,131bytes, SHA256 `77e0513dc1a469fb3bceec4c7fb5ad3f403109787eda05be047ec17fd56868cb`. 기존 lock SHA512 검증 및 포함된 Linux native와 설치본 바이트 일치.
- native **2,226,168bytes**, SHA256 `6fd4292c6c5f352436cd85c9e1cb286978efa43c20ae350973f83414ced9991d`. 실제 로드한 dependency 파일227개 해시를 로컬 원시 영수증에 보존했다.

npm의 기존 lock SRI 검사와 native 아카이브 추가 대조를 구분한다. 모든 의존성의 독립 출처를 새로 감사했다고 주장하지 않는다. optional peer3개는 원본 표시대로 남고 이번 실행 경로에서 요구되지 않았다. 모든 가능한 앱 경로·패키지 전체 semantic typecheck의 증명은 아니다.

## 격리·출력 경계

기본 브랜치에는 `.github/workflows/account-recovery-node24-runtime.yml` 한 파일만 추가/수정했다. 최종 파일 SHA256 `be4304bdbeeba5e87a271037cfba9fc04fed2882e5821e85ff1d88356cd47610`. 두 변경 모두 부모 SHA·단일 파일 diff·원격 바이트 일치 확인. branch protected=false를 읽었으며 정책/예산 변경·보호 우회0.

수동 workflow_dispatch와 정확한 run번호/attempt1, job10분, `contents: read`, `persist-credentials: false`, checkout action 고정 SHA를 사용한다. 준비 단계는 저장소 checkout과 읽기 토큰을 사용한다. **runtime chroot에는 저장소·.git·사용자 홈·토큰·운영 비밀을 전달하지 않는다.** 이전 core probe의 checkout0/token0과 혼동하지 않는다.

실행 단계는 새 mount/network/PID namespace와 256MiB tmpfs chroot, 공개 입력/의존성 readonly, private700/600 합성 DB·RSA·별도 데이터키를 사용한다. loopback 외 interface0·IPv4/IPv6 route0 검사, env-i·비root·no-new-privs·capability 제거, timeout180초/CPU120초/파일64MiB/Node heap512MiB를 적용했다. 자손은 새 PID namespace 종료에 결속했다. 호스트 방화벽·ACL·기존 데이터 변경0.

합성 평문은 일회용 tmpfs에 생성되며 실제 운영 입력이 아니다. 호스트 수집기는 O_NOFOLLOW·regular/nlink/uid/크기 제한·JSON/비밀 패턴 검사를 거친 결과만 읽는다. raw DB·키 또는 원본 저장소를 결과로 업로드하지 않는다. Actions artifact upload0, 비민감 JSON 영수증은 로그로 보존한다.

GitHub 준비 VM 자체와 설치 단계 네트워크를 완전히 통제했다고 주장하지 않는다. 고정 검토 코드에 대한 격리이며 임의 적대 코드 실행 서비스가 아니다. checkout action의 Node20 deprecation/Node24 강제 전환 경고1개를 보존한다. 실제 서버 Node 버전·파일 권한·연결 상태를 여기서 검증한 것은 아니다.

## 로컬 검증·비용·저장공간

최종 **4 suites /56 PASS /0 FAIL /0 SKIP**: smoke16, preparation27, workflow9, native archive4. 초기50개와 통신 계수 보완51개를 최종56개에 합산하지 않았다. TypeScript·JS 구문·diff 통과. `npm run workspace:check`는 후보에서 의도된 canonical 경로 guard exit1, 정본에서 **1.1.9/88/release82Ancestor=true PASS**다.

```text
node node_modules/jest/bin/jest.js --runInBand --testMatch '**/tests/**/*.test.ts' --runTestsByPath tests/accounts/legacyRuntimeSmoke.test.ts tests/accounts/legacyRuntimeCiPreparation.test.ts tests/accounts/legacyRuntimeWorkflow.test.ts tests/accounts/legacyNativeArchive.test.ts --json --outputFile artifacts/recovery-node24-runtime-20261115/final-tests-sdk-scope.json
node node_modules/typescript/bin/tsc --noEmit
npm run workspace:check
git diff --check
```

최종 Jest JSON SHA256 `d7ced615dc3775250a8b3f7521b2666e856109c7b3533e509bc161ff8ceddc9f`. Linux 실제 결과24항목과 별도 집계한다. 로컬 성공은 Windows Account 플랫폼 보호를 해제한 결과가 아니다. Windows 경계 검증과 Gateway 합성 실행, Linux 실제 Account 실행을 구분했다.

실행 전 Actions 포함 사용액 $0.49/$12, 두 번째 직전 $0.50/$12, 추가 예산 **$0·Usage blocked**를 확인했다. 종료 후 표시도 $0.50/$12·billable **$0**, 저장0GB/0.5GB다. 집계 지연 가능성이 있어 최종 청구 확정으로 표현하지 않는다. 설정 변경0, 유료 자원 신규 활성화0.

각 실행 Node archive31,164,460bytes·compiler4,515,854bytes, native가 포함된 npm archive11,402,131bytes를 확인했다. 이는 전체 네트워크 bytes가 아니며 **전체 수신량 UNKNOWN**이다. R2 설치104,163,787bytes·npm-cache24,024,045bytes·준비2,044,108bytes. work post-install1GiB guard를 통과했으나 VM 전체 디스크 hard quota/peak를 측정한 것은 아니다.

로컬은 이번 생성 목록에 해당하는14디렉터리만 metadata 측정: 219파일 **36,278,856 logical bytes**, 링크3개 비순회. 같은 범위의 직전 측정 없어 증가량 비교 불가. 전체 workspace 스캔·대규모 재해시0. 후속 증거/합성 입력으로 보존하며 기존 파일 삭제0bytes, 정리 확보량0. DB·키·공식 보고·이전 실패 자료·첨부9개·정본 pilot3파일 보존.

## PC 실행안과 남은 단 하나의 우선 작업

[PC 실행안](https://github.com/guinevere-dk/just-speak/blob/753e4bf80ebe4db99e2e0b5e23b48afb050e6bee/docs/ACCOUNT_RECOVERY_PC_EXECUTION_PLAN.md)에 새 목적지 `C:\MyOPIcBackups\server\<generation>`를 제안했다. 2026-11-15 23:18:47 KST NTFS·부모 reparse 없음·폴더 미존재·여유22,514,970,624bytes를 읽기 전용 확인했다. 기본 부모 ACL은 private로 볼 수 없어 신규 경로에만 별도 ACL 준비가 필요하다. 생성/ACL 변경0. 제3자 동기화는 UNKNOWN이다.

기존 비밀번호 관리자 별도 보관은 사용자 선택 완료, 같은 선택을 다시 요구하지 않는다. 실제 보관함 항목·소유자 복구 확인과 안전한 키 전달은 아직 없다. 키 생성/전송/보관함 저장0.

**최우선 후속 하나는 운영자·instance에 결속한 백업 연결 어댑터 완성이다.** 합성 runtime 관문은 좁아졌지만 다음 실구현·증거가 남는다.

1. 실제 service/deploy/artifact/instance·운영자 권한을 확인하는 제어 진입점. 공개 HTTP 관리자 경로를 임의 추가하지 않는다.
2. 전체 보존 목록과 전 writer 중단을 연결한 SQLite 일관 사본 포트. 알려진34파일+미분류3파일의1,776,826bytes는 내부 미확인2폴더·보호 secrets를 제외한 부분 수치다.
3. 메모리 key envelope·안전한 비밀 전달·인증된 PC 수신 helper. 기존 `encryptedSnapshot.ts`는 이미 일관된 사본 암호화 함수이므로 수집/전송 완료로 오인하지 않는다.
4. 위 연결의 합성 검증 후 정확한 최종 SHA·전체 범위·신규 경로/ACL·키 보관·정비창·되돌리기·전송 상한을 한 번의 구체적인 실행 승인안으로 확정한다. 현재 제안30분/512MiB/PC1GiB는 사용자 승인 한도가 아니다.

따라서 **승인만 남은 상태가 아니다.** 실제 운영 DB/키를 읽어 공백을 우회하거나 정비/배포를 시작하지 않았다. 실제 백업·격리 복원·서비스 재개 성공은 미증명이다.

운영 metadata/DB/키 접근·정비·배포·실제 백업/복원·AI/결제·Android/기기/Play·기존파일 삭제 모두 이번0. 앱0e632c59/runnerb48b187c/서버8d31ca30 동결 ref를 보존했다. L5의 비운영 검증만 진전, L1/L2/L3/L4/L6과 AI/구매 내부 테스트 예정 유지. TASK026/028·Track B HOLD, Codex 최종 PASS 처리0·다음 TASK 시작0.
