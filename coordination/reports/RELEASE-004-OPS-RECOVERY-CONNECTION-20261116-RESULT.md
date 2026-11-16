# RELEASE-004 — 운영 연결·실제 복구 준비 후속 결과

- 날짜: 2026-11-16 KST
- 상태: **REVIEW / PARTIAL / PRODUCTION_NO_GO**. Codex 최종 PASS 아님.
- 직접 지시: “좋아. 운영연결이랑 실제 복구증거를 진행하자”. PC 암호문 보관·기존 비밀번호 관리자에 별도 키 보관 선택을 유지한다.
- 구현: `codex/account-recovery-01` / **d9e6bb85fdcb9db55f23be3cf1f3bdd27f8cafde**.
- [구조화 증거](RELEASE-004-OPS-RECOVERY-CONNECTION-20261116-EVIDENCE.json) · [고정 구현](https://github.com/guinevere-dk/just-speak/commit/d9e6bb85fdcb9db55f23be3cf1f3bdd27f8cafde) · [실행안](https://github.com/guinevere-dk/just-speak/blob/d9e6bb85fdcb9db55f23be3cf1f3bdd27f8cafde/docs/OPERATIONS_RECOVERY_CONNECTION.md).

## 1. 실제 확인 결과와 최우선 P0

**Account의 managed budget은 아직 비활성이고, Gateway는 독립 유료 호출이 가능한 설정이다.** 기존 앱89의 운영 현황 표시 및 공급자 한도 시험 성공은 전체 운영 비용 권한의 연결 완료를 의미하지 않는다. 이번에는 실제 OpenAI 요청을 보내지 않았으므로 비용 우회가 실제 발생했다고 주장하지 않는다.

| 관측 대상 | 직접 확인 | 판정 |
|---|---|---|
| Account | SHA `4e1b54c6ebf53bd7ef6f347be3e65441c829563e`, Node24.22.1, ai-approved/credit-packs/operations 활성, managed 비활성 | 운영 v1 표시 정상과 managed 자동 제어 미연결 분리 |
| Account 설정 | inference/admin/project/admin-identity 입력 존재. owner identity, managed 정책, infrastructure, Render read-only token, Gmail OAuth 입력 없음 | 존재 여부만 확인. 키 값·내용·권한 검증 아님 |
| Gateway | SHA `2c7e5c970cdf95a587178ed988dee1d6b2ada609`, Node24.21.0, live mode/live authorization/inference key 존재, managed 비활성 | **독립 유료 경로 차단 증거 부재, 출시 P0** |
| 두 서비스 | 각1 instance·1GB disk·`/var/data`, autoDeploy off, build 명령의 현재 SHA pin 확인 | 운영 변경 없이 조회 |
| FFmpeg | 기존 `/usr/bin/ffmpeg`, 5.1.9-0+deb12u1, 293,288bytes, version exit0 | 최초 관측. 공식 독립 해시/공유 라이브러리/동일 adapter 디코딩 미검증 |

Account 관측 00:22:33 UTC, FFmpeg 00:24:13 UTC, Gateway 00:41:26 UTC. FFmpeg SHA256은 `0dafc1360bb07743f76abeb1e4ae16b0aaa1331e9041a0e8d6a8524111dc0cbb`다. 원본 파일을 설치·교체·삭제하지 않았다.

최우선 P0는 **기존 금전·비용 원장을 보존한 단일 Account 예산 권한 연결과 Gateway의 독립 유료 경로 차단**이다. Gateway flag만 끄면 원본 `/readiness`에도 영향을 줄 수 있어 설정을 즉석에서 변경하지 않았다. mock 전환으로 가짜 AI 결과를 제공하지 않는다.

## 2. 실제 구현한 최소 연결 코드

17개 파일을 구현 커밋에 명시적으로 포함했다. 기존 frozen 앱·runner·서버 원본과 사용자 미커밋 자료는 보존했다.

| 개선 | 구현 및 검증 경계 |
|---|---|
| 같은 Account runtime의 비용 운영자 | 실제 세션 인증·소유자·최근 인증을 재검증하고 같은 writer에 정확한 준비/대사 digest를 전달. 임의 actor 객체로 우회 불가. timeout 후에도 실제 인증/Costs 작업이 끝날 때까지 BUSY 유지 |
| 비민감 보존 목록 상세 | 고정 서비스/SHA/root 안에서 metadata만 읽는 선택형 상세 검사. 미분류 이름 대신 일회용 opaque ID, 크기·타입·권한 등을 반환. 내용/재귀/해시·보호 secrets 진입 없음 |
| 실제 SQLite 격리 복원 API | 외부 신뢰 baseline 및 receipt digest, 전체 GCM·파일 hash 검증 후 새 출력에 복호화. 실제 SQLite integrity/FK/schema/table counts 대조. 기존 출력 덮어쓰기·앱 runtime 실행 없음 |
| 복원 실패 경계 | 쓰기/fsync/close/후검사 실패 시 완료 marker가 남을 수 있음을 명시. 성공 반환과 반환 digest의 독립 보존이 모두 필요. marker만으로 복원 PASS 불가 |
| 최초 백업용 cold HOLD 진입점 | 기존 운영 소스 기반 패키지의 외부 artifact/deploy/service/instance 결속. business runtime·DB·키를 열지 않고 모든 업무 요청503. health200은 정비 제어 생존만 뜻하며 applicationReady=false |
| PC 신규 목적지 | private ACL과 원자적 create-exclusive. 기존 디렉터리 재사용/ACL 변경 거부. 비민감 probe만으로 쓰기·해시 검증 |

운영자 API의 같은 프로세스 명령 전달과 전체 writer fence 연결은 아직 필요하다. 별도 Shell에서 두 번째 Account runtime/DB writer를 열지 않는다. cold HOLD도 이전 프로세스 종료·외부 writer·미정산 상태를 스스로 입증하지 않는다. 복원의 Linux 권한 검사는 OS 격리 자체가 아니고 Windows synthetic 모드는 실제 운영 데이터에 사용할 수 없다.

## 3. 이번에 실제 준비한 PC 위치

`C:\MyOPIcBackups\server`를 신규 생성했다. 현재 사용자·SYSTEM·Administrators만 허용하는 보호 DACL을 읽기 전용으로 재확인했다. 새 디렉터리2개, 비민감44bytes probe1개이며 **암호문/DB/키 수신0, 키 생성0, 기존 ACL 변경0**이다.

probe SHA256: `0e2f9a680fe63a062cc52b2b26b7d7c288cc8f655ca7201e8b315664637132d5`.

최초 실제 생성은 CreateDirectory의 기존 경로 재사용 가능성을 보완하기 전 코드였다. 검토 후 최종 구현은 Win32 원자적 create-exclusive로 수정하고 이미 생성된 실제 폴더는 재생성·변경하지 않은 채 ACL만 재검증했다. 합성 race/기존 경로 거부 시험을 추가했다. 동시 경합이 실제 발생했다는 증거는 없다. 같은 사용자/관리자 접근 차단이나 타사 동기화 제외를 입증한 것은 아니다.

기존 SSH로 BatchMode·StrictHostKeyChecking·8초 제한의 연결을1회 시도했으나 port22 timeout이었다. 호스트 신뢰·키 등록·다른 포트 우회·전송0이다. 전용 Render Shell의 비밀값을 출력하지 않는 조회는 성공했다. 최초 다중 행 붙여넣기는 Shell의 줄바꿈 처리 때문에 Node 실행 전에 실패했고 안전하게 인용한 단일 행으로 조회했다.

## 4. 검증 결과

| 검증 | 결과 |
|---|---|
| 최종 관련 회귀 | **9 suites / 183 PASS / 0 FAIL / Linux 전용2 SKIP**, 28.053초 |
| 추가 runtime/config 회귀 | 6 suites / 111 PASS / 0 FAIL. 위 최종 시험과 일부 중복, 합산하지 않음 |
| Windows private ACL | **7 assertions PASS**, 실제 생성 위치의 최종 읽기 전용 ACL 검증 PASS |
| TypeScript·CJS 구문·diff | PASS |
| 정본 `npm run workspace:check` | PASS, 정본 HEAD `a7c9202c9032e6a523708ef6e3e35448ebc81fd7`, 1.1.9(88). 격리 후보의 경로 guard 실패와 구분 |
| 명시적17파일 민감정보 패턴 검사 | 키/개인 절대경로 패턴 불검출. secret 값 미출력 |

최종 Jest 원본 `artifacts/ops-connect-20261116/final-r2-tests.json`의 SHA256은 `a9f8be7abb9f4bb17e22534695c757fab143bf2e7b74fe5acf31fe1cb77b13a9`다. 로컬 원본은 보존하고 개인 경로가 포함될 수 있는 raw JSON을 Git에 추가하지 않았다. 구조화 공개 집계에 수치·해시를 기록했다. 이전/중간 실패·시험은 삭제하지 않았다.

구현 SHA에 결속한 패키지 검증:

| 패키지 | artifact SHA256 | 결과 |
|---|---|---|
| Account 후보 | `2ac384dc53129dd6bfb25cbe8ecccac62d4dc914f12915f5935b2d6eaca6852a` | 181파일, Windows Node24.15.0 `artifact_runtime_ok`. 실제 운영 전체 AI runtime 검증 아님 |
| cold Account | `7a3ce6ba2e178c6b084d65c9e48f42a7d7b0011cc6a3aafc7851e3fb1db9b8e7` | 129파일/1,346,622bytes, 메모리 소스 패키지 검증, 파일 생성0 |
| cold Gateway | `55f81d274ab38e49f7753adf0932a4990bdaf80012dc035b2c1967508aadd38f` | 56파일/418,538bytes, 메모리 소스 패키지 검증, 파일 생성0 |

cold 패키지는 native dependencies 미검증·미배포다. 새 cold 진입점의 실제 Linux 실행도 이번0회다. 기존 Linux CI 성공을 이번 코드의 운영 실행 성공으로 확장하지 않는다.

## 5. 실제 복구 증거가 아직 없는 이유와 다음 실행 순서

**실제 운영 백업0회 / 실제 운영 사본 복원0회**다. 지금 확인한 것은 실제 운영 설정, PC 목적지, 후보 코드 및 합성 SQLite 복원이다. 승인만 남은 상태로 보고하지 않는다.

1. 선택한 비밀번호 관리자 **제품명**과 이 PC 외의 복구 가능 경로를 확인한다. 제품명만 질문했으며 비밀 원문은 요청하지 않았다. 실제 키 생성·별도 보관·회수 검증과 PC 동기화 제외를 확정해야 한다.
2. 신규 cold 진입점의 Linux/native 조건·고정 artifact·배포/되돌리기·정비창을 완성한다. 최신 서버 전체를 먼저 배포하여 백업 전에 운영 DB를 이행하지 않는다.
3. 기존 미분류3파일/2폴더와 보호 secrets의 보존 용도를 확정하고 전체 writer를 정지·대조한다. 이번 상세 metadata helper는 운영에서 실행하지 않았다. unknown을 임의 제외하지 않는다.
4. 인증된 암호문 전송을 연결한다. 현재 SSH timeout이므로 같은 실패를 반복하지 않고 기존 연결 조건 또는 Render가 문서화한 전송 방식을 검토한다. 도구 설치·공개 다운로드 서버 개설은 아직 없다.
5. 실제 readonly SQLite 사본·독립 기준선·암호화 백업을 만들어 PC로 수신하고 새 비운영 격리 환경에서 실제 복원한다. 금전·AI·삭제 보존 및 후보 이행을 대조하며 원본은 쓰지 않는다.
6. 복구 증거 확보 후 같은 Account runtime의 운영 명령/전체 fence, owner·정책·단가·월 총상한·공식 비용 대사·알림을 연결하고 Gateway 독립 유료 호출을 차단한다. 월20만원/25%는 이전 제안이며 임의 승인값으로 적용하지 않는다.

## 6. 보존 및 출시 판정

이번 Render 배포/운영 설정 변경·운영 DB 읽기·보호 키 파일 본문 읽기·실제 백업/복원·유료 AI·결제·Android 빌드·Play 변경·신규 CI·기존 파일 삭제는 모두0이다. 환경 입력은 존재 여부를 확인했으나 비밀값은 출력·저장하지 않았다. 새 로컬 패키지·시험 증거는 보존했다.

동결 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` 불변을 대조했다. v89 내부 제공 및 사용자 확인은 유지한다. 실기기/결제 E2E는 예정 내부 시험, Play 자격은 사용자 해결 확인을 유지한다.

**PUBLIC_COST_CLOSURE=false / BACKUP_READY=false / RESTORE_READY=false / PRODUCTION_NO_GO.** TASK026/028 및 Track B HOLD 유지, 다음 TASK 자동 발행0. 검토자는 구조화 증거와 고정 구현을 기준으로 실제 운영 미실행 경계를 확인한다.
