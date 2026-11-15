# 서버 백업을 이 PC에 암호화 보관하기 위한 실행 계획

상태: 후속 메타데이터 확인·정비 연결 후보 / REVIEW. 사용자는 독립 목적지로 **이 PC에 암호화 보관부터** 선택했다.
후속 “다음 진행하자”에 따라 고정 두 root의 비재귀 메타데이터 조회를 수행했다(아래 8절). DB·키 내용 조회, 정비 모드, 배포, 백업·복원은 실행하지 않았다. 아래 이전 계획의 UNKNOWN은 8절의 관측 범위만 갱신한다.
연결 문서: [운영 연결 절차](ACCOUNT_RECOVERY_OPERATOR_RUNBOOK.md), [기존 Track B](../coordination/reports/RELEASE-004-TRACK-B.md).

## 1. 확인된 기준과 아직 모르는 사실

2026-11-15 읽기 전용 서비스 메타데이터 기준이다. `live`는 배포 상태이며 DB·복구 정상 판정이 아니다.

| 역할 | 서비스 | 현재 배포 SHA | live 일자 | 인스턴스 / 영속 디스크 |
|---|---|---|---|---|
| Account | `srv-db9j7ndg1s2s738ts8mg` | `4e1b54c6ebf53bd7ef6f347be3e65441c829563e` | 2026-10-26 | 1 / 1 GB, `/var/data` |
| Gateway | `srv-dapr62s9v7es739l8ejg` | `2c7e5c970cdf95a587178ed988dee1d6b2ada609` | 2026-11-15 | 1 / 1 GB, `/var/data` |

- Account `4e1b54c:artifact.json`의 product source는 `6065f6f70f7ed2fc2fa522e65d90dfdcb5315044`다.
- Account의 운영 compiled runtime은 `4e1b54c:app/src/server/accounts/accountVerificationRuntime.js`다. 기본 저장소와 설정별 선택 저장소를 연다.
- 후보 inventory의 기본 범위는 gateway/accounts/account-deletions/account-service/allowances/subscriptions, 선택 범위는 credit-packs/subscription-sales/account-ai/ai-reports/operations/managed-ai-budget, 별도 보존 범위는 legal-records다. 후보 목록을 실제 운영 파일 목록으로 간주하지 않는다.
- 운영의 활성 기능, 정확한 DB 경로·파일 수·bytes·schema·key generation, 과거 보존 DB, 외부 writer, 미정산 작업, 삭제 이력의 완전성은 **UNKNOWN**이다.
- `f54977d`의 복구 inventory·정비 추적·관리 예산 코드는 위 두 운영 SHA에 배포됐다는 증거가 없다.
- 기존 `4e1b54c:backup.cjs`와 `2c7e5c9:deploy/gateway/backup.cjs`는 gateway SQLite 한 개의 사본에서 평가 행·quality case를 삭제하고 prepared feedback 본문을 비운다. **전체 보존 백업에는 사용하지 않는다.**

## 2. Render에서 가능한 경로와 불가능한 가정

권장 경로는 **실행 중인 소유 인스턴스를 유지하면서 앱의 모든 writer를 정비 어댑터로 막고, 그 인스턴스에서 일관된 사본을 암호화해 PC로 전송**하는 것이다. 어댑터 검증·별도 운영 승인 전에는 실행하지 않는다.

- Maintenance Mode는 공개 요청을 503으로 돌려보내지만 서비스·SSH는 계속 실행되고 private network 접근도 남는다. 타이머·내부 요청·이미 시작한 작업의 종료 증거가 아니다. [공식 Maintenance Mode](https://render.com/docs/maintenance-mode)
- 영속 디스크는 소유 서비스의 실행 인스턴스에서만 접근할 수 있다. 다른 서비스·one-off job·build/pre-deploy 단계에 붙여 읽는 계획을 세우지 않는다. [공식 Persistent Disks](https://render.com/docs/disks)
- SSH는 실행 인스턴스에 연결하며 재시작·재배포 시 연결이 종료된다. `suspend`, `kill`, `SIGSTOP`이나 임시 shell로 디스크 접근과 전체 drain을 해결했다고 판정하지 않는다. [공식 SSH](https://render.com/docs/ssh)
- 기존 graceful shutdown은 HTTP close와 5초 종료 제한이다. provider 호출·RTDN 재시도·타이머 전체의 완료를 보장하지 않는다.
- maintenance만 켠 뒤 원본 `.sqlite` 파일을 복사하거나, 서로 다른 시점의 DB 사본을 합쳐 전체 세대로 제출하지 않는다.

## 3. PC 목적지와 키 보호 계약

| 항목 | 제안 및 현재 상태 |
|---|---|
| PC 수신 위치 | `C:\MyOPIcBackups\server\<generation>\` 제안. Git/worktree/자동 동기화 밖인지, 실제 경로·드라이브·ACL·여유 공간·reparse 여부는 UNKNOWN. 아직 생성하지 않았다. |
| 수신 내용 | 암호화된 DB 세대와 암호화된 상세 manifest. 기존 데이터 암호화 키의 별도 봉투는 정확한 key family·세대를 지정한 후속 승인 대상이다. API 키·Firebase/Play 자격증명·전체 환경을 일괄 내보내지 않는다. |
| 백업 복호화 키 | 백업 파일과 다른 실패 지점에 소유자가 보관. 별도 암호 관리 보관함 또는 오프라인 매체를 확정해야 한다. 이 PC에만 있는 키로 복구 가능성을 주장하지 않는다. |
| 암호화 수단 | `scripts/recovery/encryptedSnapshot.ts`는 이미 준비된 독립 사본을 메모리의 32-byte 키로 AES-256-GCM 암호화한다. 파일별 임의 nonce와 인증, 암호화 manifest 및 독립 보관할 완료 영수증 SHA를 사용한다. 검증은 복호화 후 해시/폐기하며 평문을 저장하지 않는다. 실제 DB/키 수집·복원·전송 CLI는 없다. 운영 키 전달/보관 계약은 미확정이며 키·암호를 인자/로그/Git에 기록하지 않는다. |
| 책임/비용 | 소유자 보관 선택만 확인됨. 실행자·검토자·대체자, 전송량·실제 추가 비용, 정비창과 보존 수는 UNKNOWN. 새 유료 자원은 만들지 않는다. |
| 한계 | Render 장애와 PC 보관은 분리되지만 PC 고장·분실에 대한 두 번째 사본은 아직 없다. 초기 1세대 보관을 정기 백업·재해 복구 완료로 표시하지 않는다. |

상세 manifest와 기존 서비스 복호화 키도 보호 대상이다. PC에는 평문 DB/키를 내려받지 않는다. 원격 임시 사본·부분 전송은 별도 승인 없는 자동 삭제를 하지 않는다.

## 4. 정확한 metadata-only 사전검사 순서

아래는 승인 범위를 구분하는 절차다. 8절에 기록한 한정 메타데이터만 실행했고 나머지 운영 단계는 미실행이다. DB를 열거나 SQL·해시·복호화로 내용을 읽는 것은 metadata-only가 아니다.

1. 승인 기록·두 서비스 ID·deploy SHA·instance·disk ID/mount를 대조한다. SHA 변경이나 진행 중 배포가 있으면 중단한다.
2. PC 제안 경로의 정규 절대 경로, Git/동기화 포함 여부, 각 부모의 링크/reparse, 현재 계정 접근 범위, 볼륨 여유 공간만 확인한다. 만들거나 ACL을 변경하지 않는다.
3. 기존 SSH 사용 가능 여부와 대상 인스턴스를 확인한다. 자격증명 본문·환경변수·전체 process command line을 출력하지 않는다. 새로운 키 등록/서비스 변경은 하지 않는다.
4. `scripts/recovery/inspectBackupMetadata.cjs` 후보의 고정 서비스 식별과 예상 root/환경 경로 일치 검사를 먼저 통과해야 한다. Account source 기준 `/var/data/verory-account-verification`, Gateway example `/var/data/just-speak`이며 실제 운영 설정 일치는 UNKNOWN이다. 불일치 시 다른 경로를 찾아 우회하지 않는다.
5. 승인된 root에서 `readdir`/`lstat`/`statfs` 성격의 비재귀 메타데이터만 수집한다(최대 128항목). 허용된 파일의 종류·수·bytes와 공간만 확인하고, DB/키 본문·해시·스키마·키 세대는 읽지 않는다. 링크/hardlink/nested/unexpected 항목은 STOP, 알 수 없는 항목명은 출력하지 않고 개수만 남긴다. root/조상 식별자가 바뀌면 `PATH_CHANGED`로 결과를 폐기하지만 OS 수준의 모든 경합 차단이나 파일 집합 일관성은 증명하지 않는다. 홈·로그·녹음을 탐색하지 않는다.
6. 허용된 배포 메타데이터와 코드로 writer 역할을 열거한다. 동작 중 작업 수·키 존재·feature flag를 메타데이터만으로 입증할 수 없으면 UNKNOWN으로 둔다. env 전체 조회를 대안으로 사용하지 않는다.
7. 실제 크기로 원격 사본·암호화 산출물·PC 수신에 필요한 공간/전송 예산을 계산한다. 파일 크기가 변하면 확정 수치로 쓰지 않는다. 1 GB 디스크 용량을 DB 실제 크기로 쓰지 않는다.
8. 공개 보고에는 허용된 역할별 수량·bytes·검사 상태만 남긴다. 이 단계는 root 메타데이터 확인이며 키 세대의 존재·복호화 가능성 검증이 아니다. 사전검사만으로 BACKUP_READY/RESTORE_READY를 선언하지 않는다.

## 5. 전체 writer를 멈추기 위한 최소 어댑터 범위

현재는 이 조건을 입증할 운영 연결이 없으므로 **BACKUP_EXECUTION_BLOCKED**다. 전체 후보 서버를 배포하거나 분산 서비스/새 DB를 추가할 필요부터 만들지 않는다.

- 두 고정 운영 계보에서 작은 별도 후보로 구현한다. 기존 동결 원본·DB 스키마·결제/삭제 정책은 바꾸지 않는다.
- 하나의 정비 제어가 public/private HTTP와 RTDN 신규 접수, Gateway 독립 AI, 구매 확인 재시도, 만료/정리 타이머, AI 후속 저장을 모두 추적한다. 현재 없는 managed-budget 작업을 있다고 가정하지 않는다.
- 정비 진입 후 신규 작업을 거부하고 실제 비동기 작업의 완료까지 센다. HTTP timeout/abort만으로 in-flight를 0으로 바꾸지 않는다. 외부 결제·AI의 pending/unknown은 별도 대사 없이는 안전 완료로 승격하지 않는다.
- 두 서비스 모두 drain 완료 전에는 전체 세대 복사를 시작하지 않는다. 실패·시간 초과·인스턴스 교체·외부 writer 미확인 시 lease를 발급하지 않는다. 서비스는 SSH/health에 필요한 최소 동작만 유지한다.
- 정비 상태의 보존·재시작 시 HOLD, 예기치 않은 재시작 탐지, owner에 의한 명시적 재개가 필요하다. 임의 재시작/자동 resume으로 백업 중 쓰기를 다시 허용하지 않는다.
- 검토된 SQLite backup API로 모든 활성/보존 DB를 복사하고 사본 integrity/FK/schema·세대 대조를 수행한다. 원본 checkpoint/정리·마이그레이션이나 기존 축약 backup을 실행하지 않는다.
- 개인정보 없는 정비 영수증은 source/instance/세대, 차단된 writer 목록, in-flight, lease 상태, 사본 검증 결과를 담는다. 코드상 counter만으로 외부 writer가 없다고 보증하지 않는다.
- 합성 시험은 내부 요청/RTDN/timer, HTTP timeout 뒤 늦은 저장, drain timeout, 인스턴스 변경, 중간 실패, 누락 DB, 암호화·전송 실패에서 완료 manifest가 나오지 않는지 검증한다.

## 6. 별도 승인 후의 1세대 실행표

| 순서 | 실행 | 통과/중단 기준 |
|---|---|---|
| 1 | 위 사전검사와 검토된 어댑터/암호화 도구/별도 키 보관 영수증을 재대조 | UNKNOWN이면 DB·키 접근 전 중단 |
| 2 | 승인한 정비창에 두 서비스 maintenance 및 앱 writer gate 진입 | private 경로 포함, 전체 drain/외부 작업 상태 증명 실패면 복사 안 함 |
| 3 | 승인한 실제 DB·키 세대 확인, 전체 일관 사본 1세대 생성 | 미정산/삭제 최신 기준 불명확이면 복구 승인 불가. 빈 DB나 임의 watermark로 보정 금지 |
| 4 | 사본을 검증하고 서버에서 암호화, 인증된 전송으로 PC 수신 | 평문 DB/키의 PC 전송 금지. 원격·PC 암호문 bytes/SHA-256 일치 필요 |
| 5 | 완결 manifest를 마지막으로 기록하고 owner에 결과 전달 | 부분 산출물은 보존, 실패를 완료로 승격하지 않음 |
| 6 | 별도 승인한 격리 복원으로 복호화·schema/금전/삭제/AI 기준 대조 | 실제 복원 시험 전에는 보관 성공과 복구 검증을 분리 |
| 7 | 최신 비용/결제/삭제 대사와 writer 상태를 검토해 명시적으로 재개 | AI HOLD 자동 해제 금지. 실패 시 운영 영향과 현재 상태 보고 |

`legacy-unknown` 삭제 이력을 과거 백업으로 채워 완전하다고 만들지 않는다. 암호화 보존에 성공하더라도 `RESTORE_NOT_VERIFIED`를 유지할 수 있으며 기존 엄격한 복구 계획기의 거부를 우회하지 않는다.

## 7. 최소 추가 승인서 초안

현재 확정되지 않은 값은 실제 실행 승인 전에 채운다. 이 문서 자체는 승인이 아니다.

> **1차 승인 범위:** 검토된 `inspectBackupMetadata.cjs`의 고정 서비스/예상 root/환경 경로 일치 관문을 통과한 두 root의 비재귀 메타데이터 조회만. 허용 파일별 bytes·파일 수·볼륨 공간을 확인한다. DB/키 본문·해시·키 세대 조회, unknown 경로 탐색, 배포·정비 전환·백업 실행·신규 자원은 제외한다.
>
> **후속 실행 승인:** 검증된 후보 SHA `[미정]`, PC 정확한 Git 밖 경로 `[미정]`, 별도 키 보관 책임자·위치와 영수증 `[미정]`, 실행자/검토자 `[미정]`, 정비창/최대 중단 시간 `[미정]`, 전송·공간·비용 상한 `[미정]`, 실패 연락·재개 기준 `[미정]`을 확정한 뒤 운영 연결과 암호화 백업 1세대를 별도로 승인한다. 복원 대상·네트워크·키 접근은 별도 지정한다.

위 한정 metadata-only 조회의 후속 결과는 아래와 같다. 실제 백업 전에 PC 수신 경로·별도 키 보관 방법과 전체 writer 중단 연결을 확정한다. 앱 빌드·설치·Play/Render 배포, 실제 결제/AI, 사용자 자료 삭제, TASK-026/028 및 Track B 자동 재개는 없다.

## 8. 후속 실제 관측과 구현 범위 — 2026-11-15

두 서비스의 배포 SHA·1인스턴스·디스크·maintenance=false·autoDeploy=off를 재확인하고, 전용 Render Shell에서 검토된 `inspectBackupMetadata.cjs`의 SHA-256 `dce7f11257f316ba2702cd3a6bbc7c6b7d9a90c842c677bb7ed3f812b7bf9bb2`를 검증한 공개 코드만 실행했다. 인증정보·전체 환경·DB 본문을 출력하지 않았다.

| 관측 | Account | Gateway |
|---|---:|---:|
| 허용 목록에 맞은 DB / sidecar | 11 / 20 | 1 / 2 |
| 해당 파일 합계 bytes | 1,362,280 | 409,656 |
| 미분류 파일 / 디렉터리 | 2 / 2 | 1 / 1 |
| 관측 볼륨 여유 bytes | 1,001,574,400 | 1,003,405,312 |
| 검사 결과 | BLOCKED / INVENTORY_REVIEW_REQUIRED | BLOCKED / INVENTORY_REVIEW_REQUIRED |

34개 알려진 파일의 합계 1,771,936bytes는 전체 백업 크기가 아니다. 미분류 항목은 이름·내용을 공개하거나 재귀 탐색하지 않았다. 양쪽 모두 관측 unsafe entry 0, orphan sidecar 0이나 스캔 중 데이터 변경 여부·외부 writer·집합 완전성·복구 가능성은 UNKNOWN이다. 메타데이터 통과를 주장하지 않는다.

원격 Node 호출은 3회다. 최초 Account stdin 진입은 `require.main === module`이 false여서 검사 함수가 실행되지 않았다. 이후 공개 소스 해시를 확인하고 export를 직접 호출하는 loader로 Account/Gateway 각 1회, 총 2회 실제 metadata 검사했다. 서버 파일에 스크립트를 설치하거나 DB·키를 읽지 않았다. PC 제안 폴더는 아직 없고 초기 C 볼륨 여유는 31,845,294,080bytes였다. ACL·독립 키 보관은 미확정이다.

`scripts/recovery/legacyMaintenanceGate.ts`와 `legacyMaintenancePatch.cjs`는 실제 운영의 두 고정 product source에만 적용 가능한 **메모리 내 후보**다. HTTP/RTDN admission, timer, HTTP timeout 이후 남은 실제 Promise, 시작·종료 경계를 합성 검증한다. 원본 소스나 배포 산출물을 수정하지 않는다. source/file hash가 하나라도 다르면 패치를 거부한다.

**배포 가능한 완제품은 아니다.** 실제 인스턴스 신원과 운영자 인증, durable HOLD 저장 포트, 초기 HOLD 전용 health listener/bootstrap, 외부 writer 확인, 전체 사본·암호화 전송 연결은 아직 없다. 기본 boot HOLD는 원래 listener 시작도 보류하므로 이 후보를 그대로 배포하면 Render health를 충족하지 못할 수 있다. 전이 import의 초기화 부작용까지 운영 원본 전체에서 입증하지 않았다. 로컬 process receipt는 전체 DB 세대나 외부 결제·AI 정산 완료의 증명이 아니다.

다음 최소 묶음은 미분류 항목을 내용 조회 없이 분류할 좁은 metadata 허용 목록을 검토하고, 실제 운영 계보용 bootstrap·영속 HOLD·인스턴스/운영자 결속을 합성 검증하는 것이다. 이 연결과 파일 집합을 확인한 후에만 DB/키 접근·정비창·암호화 백업 실행안을 확정한다. `BACKUP_READY=false`, `RESTORE_READY=false`, 운영 변경0을 유지한다.

## 9. 후속 영속 HOLD·시작 health 후보 — 2026-11-15

위8절 다음 준비 범위를 진행했다. Account `secrets` 폴더는 공개 소스 근거로 보호 컨테이너임을 확인했으며 내부는 읽지 않았다. 미분류는 Account2파일/1폴더(regular-file합계4,546bytes), Gateway1파일/1폴더(344bytes)로 남았다. 알려진34파일 bytes는 이전과 같고 전체 백업 범위는 여전히 미확정이다.

실제 fsync journal과 부팅 HOLD health listener/지연 runtime adapter를 구현하고 77시험 PASS, Linux 전용2 SKIPPED로 검증했다. 재시작은 새 bootId/HOLD이며 수동 승인 없이는 runtime import도 하지 않는다. timeout 뒤 실제 작업이 남으면 종료 시 DB cleanup도 거부한다. 운영자 진입점·정확한 legacy launcher/package·Linux native 검증은 아직 필요하다. [현재 연결 계약과 다음 실행 조건](ACCOUNT_RECOVERY_BOOTSTRAP_PLAN.md)을 따른다. 이전8절 기록은 그 시점의 한계로 보존하고 운영 적용 완료로 소급 변경하지 않는다.
