# 비용 기준선의 로컬 운영 연결

Account 후보의 비열거 `runtime.budgetOperator`는 같은 서버가 만든 `AccountSessionService.authenticate`와 `AdminMonitor.isOwner`를 사용한다. 새 HTTP route, 관리자 UI, 인증 키, 별도 예산 DB를 만들지 않는다. managed 기능이 꺼지면 undefined이며 runtime/서버 종료 뒤에는 거부한다. 비열거 속성은 외부 인증이나 OS 격리를 대신하지 않는다.

기존 `runAccountVerification()` entrypoint는 runtime 객체를 함수 내부에 보관한다. 따라서 별도 Render Shell 프로세스에서 이 포트를 바로 호출할 수 없다. 같은 실제 runtime 객체를 소유한 검토된 launcher/로컬 전달 경로가 필요하며, 호출을 위해 두 번째 runtime이나 DB writer를 여는 방식은 허용하지 않는다. 이번 변경은 이 전달 경로나 socket을 만들지 않는다.

실제 호출에는 다음 기존 인증 입력 세 개가 모두 필요하다. 입력은 승인된 로컬 메모리 경로로만 제공하며 명령행, 보고서, 로그, Git에 넣지 않는다.

- 해당 설치에 유효한 기존 `Authorization: Bearer …`
- 그 설치와 소유자에 결속한 기존 서버 account session token
- 같은 소유자의 Firebase ID token. 실제 `auth_time`이 5분 이내이며 서버의 기존 SDK 검증·폐기 확인을 통과해야 한다.

API/admin key나 이메일 문자열은 이 인증을 대체하지 않는다. 로컬 실행기는 토큰을 자동 추출하거나 로그인 세션을 새로 생성하지 않는다. 실제 소유자 UID와 설정 hash의 대응, 토큰을 안전하게 전달할 운영자 절차는 운영 연결 때 별도로 확인해야 한다.

준비 절차는 `getBinding()` → 현재 generation/revision/project/owner를 담은 준비 요청 작성 → 그 정확한 요청의 `managedBaselinePrepareDigest` 확인 → `prepare(request, credentials, confirmedSha256, signal?)` 순서다. 준비는 기존 runtime Costs reader만 사용한다. 최종 금액과 관측 영수증을 검토한 뒤 `managedBaselineApprovalDigest`를 별도로 확인하고 `reconcile(approval, preparation, credentials, confirmedSha256, signal?)`을 호출한다. 준비와 대사는 각각 설치·서버 세션·Firebase를 새로 검증하고 소유자 권한을 확인한다. 확인 digest는 검토한 내용에 대한 동의 표현이며 전자서명이나 독립 인증 수단이 아니다.

기존 writer의 프로젝트·월·generation·revision·관측 신선도·미정산·전체 월 상한·멱등성 검사는 그대로 적용된다. 대사는 기존 비용을 줄이거나 이용권을 변경하지 않고 HOLD를 유지한다. `resume`, 공급자 한도 변경, 자동 활성화 기능은 이 로컬 포트에 없다.

최대 10초를 넘으면 반환을 중단하고 actor를 무효화한다. 인증이나 Costs 읽기가 늦게 끝나도 후속 쓰기는 거부하며, 실제 await가 종료될 때까지 다음 명령을 BUSY로 막는다. 이 timeout은 원격 읽기를 강제로 종료했다는 증거가 아니다. 서버 종료 시에도 같은 actor 경계를 닫는다.

향후 복구 제어와 함께 연결할 때는 HTTP 밖에서 실행되는 이 인증·Costs 작업 전체를 writer fence가 추적해야 한다. 응답 timeout만으로 작업이 끝났다고 계산해서는 안 된다. 현재 로컬 BUSY/close 검증은 이 외부 quiescence 연결이나 전체 운영 writer 중단 증거를 대신하지 않는다.

## 실제 연결 전 남는 증거

순수 설정 검사와 합성 operator 시험은 운영 준비 완료 판정이 아니다. 다음 항목을 기존 입력을 보존하면서 확인해야 한다.

| 항목 | 필요한 입력 또는 확인 |
| --- | --- |
| 소유자 | 서버가 검증한 지원 계정 issuer/UID hash 한 개와 기존 admin identities 일치 |
| managed 정책 | 승인된 전체월·무료월·일 한도, 동시성, 여유율, 유효 요율·환율, 기존 DB와 호환되는 KST cutover, 시험 예산, FFmpeg 경로/SHA |
| 기반시설 | 실제 service/disk/Postgres 목록·유효 요금표와 Render read-only token |
| 경보 | Gmail send-only OAuth와 실제 수신 확인 |
| 공급자 | inference/admin key와 project의 실제 귀속·권한·공유 앱 확인. 값 존재만으로 PASS 불가 |
| Linux runtime | 검토된 Linux FFmpeg의 출처·버전·해시·공유 라이브러리 및 동일 adapter의 비개인 M4A 디코딩·185초 경계·원본 보존 |
| DB·복구 | 단일 writer·Gateway 우회 차단, 암호화 백업, 복제본의 권리·비용·미정산 보존 이행과 복원 후 HOLD |

이번 코드·시험에서는 실제 운영 환경, 키, 사용자 DB, 외부 공급자, 운영 설정 또는 배포에 접근하지 않았다. 토큰 제공 절차나 운영자 shell 연결이 자동 완성됐다고 주장하지 않는다.
