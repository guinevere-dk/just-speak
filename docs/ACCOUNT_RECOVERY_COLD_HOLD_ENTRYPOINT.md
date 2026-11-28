# 첫 백업용 업무 미기동 정비 실행기

`scripts/recovery/legacyColdHold.cjs`는 기존 maintenance package의 공개 파일 전체를 검증한 후 건강 상태 확인용 HTTP와 영속 HOLD만 시작한다. 업무 runtime, DB, Firebase/Google SDK, 비밀 환경값은 열지 않는다. `activate`는 같은 uid가 정확한 명령을 보내도 항상 거부한다. 거부 또는 무결성 이상 시 listener가 닫힐 수 있으며 자동 활성화·재개는 없다.

새 전체 비용 후보 배포를 첫 백업의 선행조건으로 삼지 않는다. 고정 Account/Gateway 원본에서 이미 준비한 `includeOperatorControl:true` maintenance package와 별도 신뢰 entrypoint만 사용한다. entrypoint 자체는 독립 검토한 커밋/해시에 결속해 외부 도구로 배치해야 한다. 미검증 패키지 내부의 실행기를 먼저 실행해 자기 자신을 신뢰하는 방식은 금지한다.

## 입력과 실제 명령

수동 실행 예시는 다음과 같다. `${...}`는 실행 전에 독립 승인 기록에서 채워 고정할 공개값이며, 현재 디렉터리에서 자동 추정하지 않는다.

```sh
node /opt/render/project/src/tools/legacyColdHold.cjs account \
  /opt/render/project/src/maintenance-package \
  "${APPROVED_ACCOUNT_ARTIFACT_SHA256}" \
  srv-db9j7ndg1s2s738ts8mg "${APPROVED_MAINTENANCE_DEPLOY_SHA}" 10000
```

Gateway는 role `gateway`, service `srv-dapr62s9v7es739l8ejg`, 해당 독립 artifact/deploy SHA를 사용한다. 실제 Render 승인 port를 지정해야 하며 CLI는 port 0 및 1024 미만을 거부한다. 입력 SHA는 원래 business source SHA가 아닌 새 정비 배포 SHA다. package에는 별도로 동결 product/baseline source가 결속돼 있다.

읽는 환경 필드는 `RENDER_SERVICE_ID`, `RENDER_INSTANCE_ID`, `RENDER_GIT_COMMIT` 세 개뿐이다. service/deploy는 외부 입력과 정확히 일치해야 한다. 새 instance ID는 platform에서 관측한 뒤 해당 프로세스에 고정한다. 이는 **관측한 instance 결속이며 업무 활성화에 대한 운영자 승인 증거가 아니다.** 영수증에도 `OBSERVED_PLATFORM_INSTANCE_ONLY`로 기록한다.

영속 정비 상태는 Account `/var/data/verory-account-maintenance-cold`, Gateway `/var/data/just-speak-maintenance-cold`에만 둔다. 기존 업무 DB 폴더와 별도이며 `hold`/`operator` 하위만 사용한다. 새 디렉터리는 0700으로 생성하고, 기존 경로는 동일 uid·0700·비링크 및 전용 파일 목록을 재검사한다. 기존 ACL/권한을 고치거나 crash lock/old socket을 삭제하지 않는다. 문제가 있으면 STOP한다. 정상 종료 시 기존 helper의 자기 소유 lock/socket 정리와 HOLD journal 보존 규칙을 사용한다.

## 백업 증거의 한계

- `/health`, `/readiness`의 200은 **정비 transport가 살아 있음**만 뜻한다. `applicationReady=false`; 모든 업무 route는 503이다.
- 새 프로세스가 업무를 시작하지 않았다는 사실만으로 **이전 프로세스의 종료, 외부 provider 정산, 모든 파일 inventory**가 입증되지는 않는다. 이 세 항목은 영수증에서 `NOT_PROVEN`이다.
- 배포 전 실제 플랫폼의 기존 instance 종료·디스크 단독 부착을 확인하고, 새 부팅 후 이전 PID/외부 writer 부재를 별도로 기록해야 한다. 오래된 AI·결제 요청은 원장과 외부 증거를 대조하며 임의 취소/정산 처리하지 않는다.
- 업무 미기동 상태에서 승인된 readonly capture를 별도 실행할 수 있는 기반이다. ciphertext/키 envelope, PC 전송·보관함, 독립 baseline, 실제 격리 SQLite 복원 검증이 준비돼야 첫 전체 백업으로 인정한다.
- 이번 구현은 합성 시험만 수행한다. 실제 서버 시작·배포·DB/키 접근은 없으며 `BACKUP_READY=false`다.

## 이번 검증

고정 helper `c5c8c3cd79c98d97d5dcebb804d680d05a3c92d5`에서 만든 Account/Gateway 공개 패키지로 **16개 합성 시험 PASS**를 확인했다. 실제 localhost listener의 health/503, 정확한 명령으로도 activation 거부, HOLD journal 보존·재시작, source/service/instance 불일치, manifest/launcher/다른 payload/추가 파일 변조, 예상 밖 상태 보존, CLI 경계, 승인 입력 변경 거부를 포함한다. TypeScript 및 CJS 구문 검사도 통과했다.

이 시험은 Windows의 명시적 synthetic mode였다. 기본 sandbox가 localhost 연결 2개를 `EACCES`로 막아 합성 경로와 loopback 한정 실행 권한으로 검증했다. 기존 Linux 성공 영수증은 보존하며, **새 CLI의 실제 Linux/Render 실행을 확인한 것으로 합산하지 않는다.**
