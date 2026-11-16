# RELEASE-004 — 출시 전 고정 비용 한도·최초 복구 최소 범위

**REVIEW / FIXED_CAP_SCOPE_VERIFIED / BACKUP_PENDING / PARTIAL.** 두 운영 서버의 실제 AI 키가 기존 공급자 한도의 같은 프로젝트 범위에 있음을 확인했다. 실제 백업·복원은 아직0이다. 공개 배포 또는 최종 PASS를 결정하지 않았다.

구현: `codex/account-recovery-01` / **a9b22adea4a5b29e4551796b6ab9ba5a15c32ea1**. [구조화 증거](RELEASE-004-LAUNCH-MINIMUM-20261116-EVIDENCE.json). 최소 실행·수동 운영 지침은 후보 브랜치의 [고정 문서](https://github.com/guinevere-dk/just-speak/blob/a9b22adea4a5b29e4551796b6ab9ba5a15c32ea1/docs/LAUNCH_MINIMUM_FIXED_CAP_AND_RECOVERY.md)다.

## 승인된 범위 정정

사용자 “이거는 출시해놓고 진행해도 되는 것 아니냐”에 대해 고정 한도와 실제 복구 증거만 먼저 확보하고 자동 예산 증감·관리자 v2·정기 백업 자동화·확장 관제는 출시 후로 미루는 방안을 제시했고, “좋아. 그렇게 하자”로 진행했다. 기존 전체 단일 권한 후보 배포를 이 최소 확인의 선행조건으로 다시 요구하지 않는다. 기존 보호 장치와 후보·원장은 그대로 보존했다.

## 1. 비용 경로 — 실제 확인

11:39:48–11:40:39 KST, 승인된 Account/Gateway 전용 Render Shell에서 기존 검사기를 SHA256/길이 확인 후 메모리에서 실행했다. 공개 코드 직접 취득 시도1건은 `HELPER_FETCH`로 실행 전 중단됐다. 이후 이미 검토된 로컬 소스를 직접 전달했다. 입력 중 UI timeout은 미실행 입력을 마무리했고 실제 provider 검사를 중복 실행하지 않았다.

| 확인 | Account | Gateway |
|---|---|---|
| 배포 SHA | `4e1b54c6ebf53bd7ef6f347be3e65441c829563e` | `2c7e5c970cdf95a587178ed988dee1d6b2ada609` |
| 실제 키의 프로젝트 귀속 | key 목록 유일 일치 + `/v1/models` 응답 프로젝트 VERIFIED | 같은 프로젝트에 두 검사 VERIFIED |
| 프로젝트 월 한도 | USD20 / inactive | USD20 / inactive |
| 조직 월 한도 | USD15 / inactive | USD15 / inactive |
| 해당 프로젝트 공식 UTC 월 비용 | **USD0.0151535**, HTTP200 | 중복 조회 HTTP429, **UNKNOWN** 보존 |
| 유료 호출/설정 변경 | 0 / 0 | 0 / 0 |

총 **GET12회**, 키 본문/마스킹·키 해시/개인 데이터 출력0. 두 서비스가 같은 비용 집계를 보는 것이므로 비용을 더하지 않는다. Account 성공 조회는 해당 공통 프로젝트의 게시된 집계이며 미집계액까지 포함하는 실시간 청구 확정액은 아니다.

고정 공개 소스에서 음성 인식·답변 생성·분석은 모두 해당 `OPENAI_API_KEY`와 공식 OpenAI adapter를 사용한다. 따라서 **현재 Gateway 독립 호출 경로도 기존 공급자 한도의 범위**에 있다. 서로 다른 SQLite 예산을 합산한 전체 한도라는 주장은 하지 않는다. 새로운 코드/키/프로젝트 변경 후까지 보장하지 않는다.

11월15일 실제 `429 / project_spend_limit_exceeded`와 한도·경고 USD20 복원 증거를 재사용했다. 이번 GET만으로 새 차단 시험 성공을 주장하지 않는다. `inactive`는 이 응답에서 현재 차단 중이 아니란 상태이며 이전처럼 곧바로 hard limit 비활성이라고 결론내리지 않는다. 조직 USD15 설정이 더 낮고 다른 조직 프로젝트 사용액은 이번 조회 대상이 아니므로 가용성에 먼저 영향을 줄 수 있다. 정확히 USD15/20에서 지연 없이 중단한다는 보장은 없다.

## 2. 실제 복구를 위한 작은 후보

운영 서버 전체 교체 없이 가능한 후보를 구현했다.

1. `quietWindowSqliteCapture.ts`: 실제 서비스/SHA/DB 환경 경로·정확한 DB/sidecar 집합을 고정하고, 모든 readonly 연결을 유지하면서 SQLite backup API로 복사한다. 전체 전후 `data_version`, DB/WAL 해시/동일성·목록을 대조한다. 중간 커밋·ABA 변화·링크·경로 교체·불완전 목록·기존 출력·중단은 거부하고 부분 자료를 보존한다. 독립 검토에서 찾은 실제 Gateway DB 경로 결속 누락을 수정했다.
2. Windows private adapter/wrapper: 새 private ACL 폴더, no-follow/hardlink 경계, 키 stdin·제한 환경으로 기존 암호문 인증 및 SQLite integrity/FK/schema/count/hash 검증을 연결했다. 기존 Linux guard 유지, OS sandbox·egress 강제는 구현하지 않았으며 그렇게 보고하지 않는다.
3. Account에 기존 Magic-Wormhole **0.12.0**, SQLite 모듈 존재, 디스크 가용 **1,001,349,120bytes**를 읽기 전용 확인했다. 서버 전송/설치/DB·키 읽기는0이다. PC0.24.0 수신 후보와 버전 호환 시험은 아직이다.

**합성 후보 성공은 실제 백업 성공이 아니다.** quiet-window는 단일 서비스의 관측 결과이고 전체 writer fence·두 서비스 같은 시점·외부 정산·데이터 키 전체 보존을 증명하지 않는다. Windows private 복원도 같은 사용자·관리자를 배제하는 독립 OS 격리가 아니다. 기존 엄격한 조건이 필요한 실행에 이를 대신 사용하지 않는다.

## 3. 검증

| 범위 | 최종 결과 |
|---|---|
| 기존 공급자 GET 검사기 | 15 PASS |
| quiet-window 실제 합성 SQLite | **22 PASS** |
| 신규 Windows private 복원 | **3 PASS** |
| 기존 암호화·복원·key envelope 회귀 | **96 PASS / Linux 전용2 SKIP** |
| TypeScript / PowerShell parser2파일 / diff | PASS / 오류0 / PASS |
| 정본 `workspace:check` | PASS, `4af474c2...` / v88 / release82계보 |

격리 worktree의 workspace check exit1은 정본 경로 안내로 기록하며 PASS로 바꾸지 않는다. 첫 시험의 junction sandbox EPERM·FK fixture 누락, Node 경로 배열로 인한 child startup 실패는 원인을 수정한 뒤 최종 검증했다. 앞선 TASK의 시험 수와 합산하지 않는다. 실제 운영 데이터·보호 키는 시험 입력에 포함하지 않았다.

재현 명령: `node --test scripts/readOpenAiBudgetPreflight.test.cjs`; `node node_modules/jest/bin/jest.js --runInBand --runTestsByPath tests/accounts/quietWindowSqliteCapture.test.ts`; 동일 Jest 명령으로 `windowsPrivateRestore.test.ts`, 기존 `encryptedSnapshot.test.ts`, `encryptedSnapshotRestore.test.ts`, `recoveryKeyEnvelope.test.ts`. TypeScript는 `node node_modules/typescript/bin/tsc --noEmit`, 정본은 `npm run workspace:check`. 해당 가짜 자료의 링크 생성 시험에만 제한된 sandbox 예외를 사용했다.

종료 저장공간 점검은 이번 합성 prefix·생성 범위의 metadata만 확인했다. 남은9개 디렉터리/58파일/401,819bytes, 링크 순회0·오류0·감사 삭제0. 이전 같은 범위 실측은 없어 증가량 비교 불가다. 외부 전체 스캔·해시 재순회는 하지 않았고 필요한 합성 실패/후속 증거를 보존했다. 기존 회귀시험의 자체 가짜 fixture 정리는 운영·사용자 자료 삭제와 구분한다.

## 4. 남은 최소 순서와 제한

1. 현재 전송 차단부터 해소한다. PC 전용 Magic-Wormhole0.24.0 준비안은 공식 PyPI wheel/각 의존성 hash 검증·시스템 환경 불변·offline hash 고정 설치까지 준비됐으나 **이전 자동 승인 검토가 설치·다운로드 금지를 이유로 실행 전에 거부**했다. 이번에 우회/재시도하지 않았다. 제한된 설치 승인 후에도 비민감 합성 전송을 먼저 한다.
2. 실제 목록의 미분류 항목과 DB 경로를 확정하고, 필요한 데이터 복호화 키를 포함한 동일 세대 암호화·외부 기준선·PC 수신을 연결한다. 관측 창 변화 시 성공 처리하지 않는다. 기존 데이터와 미완료 작업은 보존한다.
3. 실제 새 폴더 복원 결과를 대조하고, 이미 만든 PC 키 파일을 폰에 별도 보관·회수 확인한다. 그때까지 `BACKUP_READY=false / RESTORE_READY=false / PHONE_COPY_VERIFIED=false`다.

따라서 **설치 승인만 받으면 이미 복구가 완료되는 상태는 아니다.** 실제 데이터 적용과 복원 증거가 남았다. 최우선 미완료 항목은 **최초 암호화 백업의 PC 수신·실제 복원**으로 좁혀졌다. 자동 증액·정기 백업 자동화는 미뤄도 현재 고정 한도 적용 확인을 무효로 만들지 않는다.

기존 PC 복구 키/목적지·앱89·서버·동결 원본·사용자 첨부·미커밋 자료 보존. 이번 운영 DB/기존 보호 키 파일/준비된 실제 PC 키 읽기0, 실제 백업/복원0, 유료 AI/실결제/Render 변경/Play/기기/삭제0. metadata와 API 키의 메모리상 GET 인증 사용만 구분해 기록한다. TASK026/028·Track B HOLD, 다음 TASK 자동 발행0.
