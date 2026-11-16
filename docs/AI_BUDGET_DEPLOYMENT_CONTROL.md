# 자동 예산 운영 배포의 비용 기준선 연결

2026-11-17. 사용자는 기존 가입·구매 기반 자동 예산 후보의 운영 서버 배포를 승인했다. 배포 승인은 비어 있는 운영 설정을 기본값으로 채우거나 기존 비용·구매 잔액을 초기화하는 권한이 아니다.

## 현재 운영과 준비된 후보

- Account: `srv-db9j7ndg1s2s738ts8mg`, 운영 SHA `4e1b54c6ebf53bd7ef6f347be3e65441c829563e`.
- Gateway: `srv-dapr62s9v7es739l8ejg`, 운영 SHA `2c7e5c970cdf95a587178ed988dee1d6b2ada609`.
- 자동 예산 writer는 Account에만 연결한다. Gateway의 독립 유료 호출 차단은 별도 운영 확인 항목이다.
- 원래 앱 v89와 기존 키·DB·복구 증거는 보존한다. 이번 준비에서 앱 빌드나 Play 변경은 없다.

## 기준선 전용 로컬 제어

`VERORY_BUDGET_DEPLOYMENT_CONTROL_ENABLED=1`은 managed 기능이 이미 올바르게 구성된 Linux Account 패키지에서만 허용한다. 기본값은 비활성이다. 이 설정 자체가 예산 재개 승인이 되지 않는다.

entrypoint는 보호 입력을 열기 전에 공개 artifact manifest와 Render service/instance/commit 식별자를 검사한다. 새 `/tmp/myopic-budget-*` 디렉터리(0700)에 descriptor와 UNIX socket(0600)을 생성한다. 기존 파일은 덮어쓰거나 권한을 변경하지 않는다.

권한은 **같은 OS UID로 접속하는 배포 운영자**다. Firebase 앱 소유자 인증이나 독립 OS 격리로 표시하지 않는다. 기존 앱 소유자 인증과 HTTP 정책·재개 API는 유지한다. 이 socket에는 재개·프로젝트 한도 변경·사용자 이용권 수정 명령이 없다.

동일 runtime의 `budgetMaintenance`를 사용하며 새 DB writer를 열지 않는다. 지원 명령은 다음 세 개뿐이다.

1. `status`: 현재 boot/service/instance/source/artifact와 예산 generation/revision을 확인한다.
2. `prepare`: 현재 공식 비용을 읽어 기존 예산 비용 이상인 기준선, 만료 시각, 승인 객체와 SHA256을 돌려준다. 이 단계에서는 기준선을 쓰지 않는다.
3. `reconcile`: 운영자가 검토한 **동일 승인 객체와 digest**만 소비한다. generation/revision/sequence/만료가 바뀌면 거부한다. 기존 비용은 감소시키지 않으며 결과는 HOLD다.

출력에 실제 UID·키·인증 토큰을 추가하지 않는다. 운영 보고에는 금액·영수증 digest·판정만 남긴다. 전체 socket 응답의 내부 관리자 결속값을 Git이나 일반 로그로 복사하지 않는다.

시간 초과는 성공이 아니다. 실제 비동기 작업이 끝날 때까지 BUSY와 추적을 유지하고, 만료/종료된 actor의 늦은 쓰기를 차단한다. 이 추적은 해당 로컬 기준선 경로에 한정되며 전체 HTTP writer나 다른 프로세스의 동시 중단을 입증하지 않는다. 동시 변경은 기존 generation/revision 검사로 거부한다.

기준선 대사 후에도 별도 소유자 재개가 필요하다. 앱의 운영 화면 표시 성공을 자동 증감 활성화로 간주하지 않는다.

## 배포 및 활성화 순서

1. [기존 설정 사전검사](AI_BUDGET_CONFIG_PREFLIGHT.md)와 [운영 연결 계약](AI_BUDGET_OPERATIONS.md)의 실제 설정·권한·영속 디스크·FFmpeg·Gateway 경계를 검증한다.
2. 현재 운영 DB의 새 일관된 백업을 보존하고, 별도 복원본에서 원장 이행을 검증한다. 합성 이행 시험은 이를 대체하지 않는다.
3. 최종 소스 커밋에서 `node scripts/buildBetaGateway.cjs --profile account-verification`으로 패키지를 생성한다. `artifact.json`의 소스/파일 해시와 `node check.cjs`를 확인한다.
4. 기존 Account artifact 커밋을 부모로 하는 별도 배포 브랜치에 **서버 패키지만** 등록한다. Render의 SHA 고정 build 명령·branch·기존 start 명령을 대조한다. 자동 배포는 계속 OFF, 기존 disk/plan/서비스는 유지한다.
5. 전체 설정이 검증된 경우에만 배포한다. 새 runtime은 HOLD로 시작한다. 정확한 deploy ID의 live 및 readiness를 확인한다.
6. 새 프로세스의 descriptor를 사용해 `status → prepare → 검토한 exact digest reconcile`을 수행한다. 공식 비용 조회 실패·오래된 응답·불명확한 쓰기에는 재개하지 않는다.
7. 소유자 재개 및 최초 한도 동기화를 확인한다. 가입·구매·소비 변화와 적용 영수증을 확인하고, 시험 구매는 별도 제한된 trial을 사용한다. 조직 상한을 자동으로 높이지 않는다.

첫 월간 무료 전환은 현재 계획상 `2026-12-01 00:00 KST`다. 이미 전환한 DB에서는 저장된 전환값을 재사용한다. 기존 잔여·예약·환불 부채와 출처 UNKNOWN을 보존한다.

새 schema로 이행한 운영 DB에 구버전 바이너리를 그대로 재배포하는 것은 복구 방법이 아니다. 새 거래를 보존하는 전진 수정 또는 검토된 복구 절차가 필요하다. 과거 백업으로 현재 DB를 덮어쓰지 않는다.

## 검증 범위

Windows 합성 제어·HTTP·비용·원장 회귀와 별도 패키징 검사는 실행 결과보고서를 따른다. 실제 Linux socket fixture는 준비된 공개 probe와 실제 실행 영수증을 구분한다. 공개 binary의 존재 또는 최초 해시 관측만으로 출처·디코딩 검증을 PASS 처리하지 않는다.
