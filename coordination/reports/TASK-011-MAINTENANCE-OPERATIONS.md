# TASK-011 — 실행하지 않은 운영 유지보수 전제와 재개 절차

작성일: 2026-10-31 (Asia/Seoul). **PRODUCTION_GO=false / NO_GO_EXTERNAL_WRITERS**. 이 문서는 TASK-011의 로컬 합성 write-admission 검증이 운영에 보장하지 못하는 부분과, 향후 별도 명시적 지시 전에 갖춰야 할 증거를 정리한다. 실제 maintenance endpoint·버튼·환경변수·배포 명령을 제공하거나 실행하지 않는다. 운영 DB·키·고객 자료·서버·Play·Firebase·유료 AI에 접근하지 않았다.

## 현재 Live와 후보의 차이

‘현재 Live’라는 표현의 근거는 **TASK-009/010에서 보존한 과거 관찰**이다. 이번 TASK-011에서 재조회하지 않았다. [ChatGPT Render 검토](TASK-009-RENDER-REVIEW.md)는 기존 `just-speak-account-verification`의 배포 commit `4e1b54c6ebf53bd7ef6f347be3e65441c829563e`, autoDeploy off, instance1, 설정 disk1GB를 기록했다. 실제 Node 프로세스·현재 HTTP·DB·키·여유 공간을 이번에 확인한 것은 아니다. [Play 기록](TASK-009-LIVE-OBSERVATIONS.md)의 Alpha87·내부84·세 횟수권 활성·결제 계정 긴급 경고도 과거 관찰이다.

구 Live artifact에는 이번 로컬 tracker가 없으며 TASK-001~003의 신규 recovery/settlement/deletion journal 변화도 반영됐다고 볼 수 없다. TASK-010 후보와 이번 후보는 배포하지 않은 코드다. TASK-011은 `createAccountVerificationServer`에 명시적으로 주입하는 테스트 seam이며 `openAccountVerificationRuntime`·`runAccountVerification`에서 자동 활성화하지 않는다. 기존 production 기본은 유지된다. `MAINTENANCE=1`, `ready=false`, sales=0, HTTP server.close만으로 전역 동결하는 기능은 없다. 특히 sales=0 단독 조정은 기존 adaptive AI 구성 검증과 충돌할 수 있어 유지보수 절차가 될 수 없다.

## 로컬 drain을 운영 배타 lease로 사용할 수 없는 이유

로컬 tracker가 보는 것은 자신에게 등록된 같은 프로세스의 호출과 하위 Promise뿐이다. 새 요청을 막고 모든 ref가 0이어도 다음을 증명하지 못한다.

- 다른 서버 instance·worker·크론·셸/CLI·삭제 executor·SQLite 연결이 쓰지 않는다는 보장.
- RTDN push 및 재전송, 이미 공급자에 전달된 consume/ACK·AI·Firebase 작업의 외부 종결 상태.
- listener 이전 constructor migration/TTL·비밀 파일 staging을 다른 프로세스가 실행하지 않는다는 보장.
- 원본 DB 집합과 복원본/backup의 세대 동일성, 독립된 최신 구매·환불·AI·삭제 watermark.
- 실제 POSIX 권한·native 모듈·free disk 용량·WAL checkpoint 완료·키의 독립 복구 가능성.

합성 coverage 확인은 고정된 fixture의 실행 조건이며 운영 증거가 아니다. 메모리 owner/generation은 프로세스가 죽으면 사라진다. 로컬 quiescence 결과는 `AccountDeletionExecutor.exclusiveWriterLease`와 동등하지 않으며, 그 자리에 빈 assert 또는 로컬 boolean을 대입해서는 안 된다. 소유자·lease 유효성이나 writer 목록이 불명확하면 NO-GO를 유지한다.

## 별도 승인 전 증거 게이트 — 실행 안 함

| 단계 / 책임 | 요구 증거 | 중단·보존·재개 기준 |
| --- | --- | --- |
| 0. 범위 확정 / 서비스 소유자·릴리스 담당 | 정확한 기존 서비스·workspace·Git artifact/source·선택 phase와 모든 DB·옵션·현재 앱/API 조합. 실제 변경창/책임자/연락 경로 | 새 서비스 생성이나 다른 gateway로 대체 금지. 오래된 관찰을 최신 상태로 표시하지 않음 |
| 1. 전역 배타 제어 설계 / 운영·보안 담당 | 모든 인스턴스/별도 worker/CLI/직접 DB 접근자/자동 재시작을 포함한 외부 소유자·단조 세대·lease 검증 및 상실 시 fail-close | 단일 인스턴스 설정이나 로컬 ref0은 충분하지 않음. 신규 writer/소유자 불명/lease 상실은 즉시 승격 중단 |
| 2. 신규 작업 입장 차단 / 운영·결제·AI 담당 | 인증·bootstrap·계정/동의·GET lazy writes·admin/cost·RTDN·새 AI dispatch·재시도·모든 timer가 같은 전역 제어에 참여한다는 통합 증거 | RTDN 미처리 이벤트에 2xx를 보내지 않음. 재전송/보존 한도·대기열 소유자·장기 중단 시 재대조 절차 확보. 이미 발생한 구매를 삭제/취소하지 않음 |
| 3. 실제 in-flight 배출 / 각 provider 담당 | 외부 호출과 로컬 마지막 commit을 분리한 작업 목록. timeout/HTTP close 후 잔존 provider/service Promise와 late telemetry, consume/ACK·refund sweep·AI 결과/정산·로그인·삭제 작업 종결 확인 | timeout/abort는 종결 증거가 아님. 원장·암호화 inbox·소모 미확정·예약·영수증·불명 dispatch·삭제 journal을 보존하고 새 성공/무료 횟수를 발급하지 않음 |
| 4. reader·DB/WAL·공간 / 데이터 담당 | reader를 포함한 연결 목록, 모든 DB의 commit/정리 상태, 안전한 checkpoint·실제 여유 공간·ACL/소유자·링크 검사 | busy reader를 강제 종료하거나 WAL을 지우지 않음. 1GB 설정은 여유 공간 증거가 아님. checkpoint 실패 후 snapshot 완료 표시 금지 |
| 5. 독립 backup·키 / 보안·운영 담당 | 동일 세대 전체 파일/필요 WAL·암호화 독립 보관·동일 키 복구·접근 감사·실패 경보·보존 정책. 외부 승인 manifest/서명·최신 세대 및 결제/환불/AI/삭제 watermark | 같은 디스크 snapshot 또는 Git artifact만 있으면 NO-GO. 새 키로 오류 숨기기, key를 로그/Git로 내보내기 금지. 미완성 파일은 complete 불가 |
| 6. 격리 복원·forward migration / 데이터·독립 검토자 | 원본을 덮어쓰지 않는 실제 격리 복원. 대상 Linux Node24.22.1/동일 artifact·native·permission, 모든 DB schema/integrity/FK/복호화/owner/receipt/debt/tombstone/세대 대조 | 합성 SQLite와 Windows 성공은 목표 환경 증거를 대신하지 않음. constructor를 열기 전에 외부 fence 확보. partial generation·unknown key·공간 실패면 자동 시작 금지 |
| 7. 남은 제품·결제·법률 P0 / 계정 소유자·제품/법률 담당 | Play 결제 경고 원인/영향, 정책 실제 시행일/기존 사용자 고지·미성년 유료 구매·잔여분/법정 보존, approved Firebase/서명 ARM64 AAB·versionCode 직전 확인 | 로컬 drain으로 해소할 수 없음. 고객 금융/신원/개인자료를 Git에 제출하지 않음. 실제 삭제 승인 별도 |
| 8. 적용 및 제한적 재개 승인 / 사용자·운영 책임자 | 위 게이트를 검토한 명시적 대상/변경창/배포·재개 지시. 실제 테스트 계정/상품/예산/RTDN·환불 허용 범위와 감시 담당 | Live 표시는 E2E 성공이 아님. 라이선스 계정도 무과금 가정 금지. 실거래·유료 AI·고객 삭제를 이번 작업의 연장으로 실행하지 않음 |
| 9. 재개 뒤 검증 / 결제·AI·지원 on-call | 세대·owner 유효성, 재시도 queue/소모·환불Debt·결과정산·TTL 실패의 비식별 지표, 경보 담당과 재차 중단 기준 | 불명 처리/중복/부채·삭제 충돌이면 새 dispatch 확대 중단. 기존 증거 보존·동일 멱등키로 복구 검토 |

## 실패·재시작 결정표

| 사건 | 정확한 판정 | 보존 및 재개 조건 |
| --- | --- | --- |
| drain timeout/abort 또는 provider Promise 잔존 | 로컬 완료 아님. 신규 admission을 자동 재개하거나 ref를 0으로 초기화하지 않음 | 마지막 원인·구조적 count/세대·원장·inbox·영수증을 보존. 잔존 작업 종료와 새 검토 없이 quiesced/backup success 금지 |
| 중복 drain/resume, stale owner·세대·다른 인스턴스 lease | 요청 거절, 기존 lease를 임의 교체하지 않음 | 실제 소유자와 프로세스 수명 재대조. 앱/외부 권한을 로컬 lease에서 추론하지 않음 |
| 서버 close/error/crash/restart | 메모리 drain 결과 무효. HTTP가 닫힌 사실은 external drain 아님 | 모든 in-flight/외부 처리 상태를 원장과 제공자에서 재대조해야 함. 현재 런타임의5s 강제 종료를 전체 drain 성공으로 기록 금지 |
| 첫 DB migration 성공 후 다음 schema/key/공간 오류 | 부분 세대, 완전 동결·복원 가능 상태 승인 금지 | 원본/실패본 전체 DB·WAL·동일 key·성공/실패 단계를 보존. 구형 binary 자동 재시작 차단; schema version pragma를 낮추지 않음 |
| 일부 DB만 과거 snapshot, 새 구매/환불 후 오래된 정상 hash | NO-GO_MIXED_GENERATION 또는 최신 외부 증거 부족 | DB 하나를 바꿔 끼우지 않음. 최신 외부 구매/환불/삭제 세대와 전체 집합을 대조한 forward-fix/격리 복원만 검토 |
| 삭제 완료24h journal/fence 만료 | journal 부재는 삭제 이력 부재 아님 | 영속 purchase tombstone·법정 자료·독립 삭제 watermark 확인. 과거 계정·구매를 되살리는 복원 금지 |
| 외부 worker·direct store timer·logger callback 발견 | UNKNOWN_WRITER_NO_GO / NO_GO_EXTERNAL_WRITERS | 실제 동결 대상 목록에 추가하고 별도 구현·시험. synthetic-verified 또는 로컬 QUIESCED로 예외 승인하지 않음 |
| snapshot 도중 프로세스 종료 / complete marker 없음 | incomplete 산출물, 복원 입력 불가 | TASK-004의 합성 중단 시험을 운영 복구 성공으로 해석하지 않음. 실제 독립 보관의 completeness·서명·키 확인 필요 |

## forward-fix 원칙

새로운 recovery/AI/deletion/subscription schema가 commit된 뒤 구형 binary를 자동 재시작하거나 개별 DB를 과거 것으로 대체하지 않는다. `credit v1→v2`, `AI v1/v2→v3`, `deletion v1→v2`, `subscription v1→v2`를 거꾸로 낮추는 경로는 없다. 오류 회피를 위한 원장 초기화·tombstone 삭제·새 키 발급·기존 거래 환급/재지급은 허용하지 않는다.

새 writer 입장 차단과 전역 배출 증거를 먼저 확보하고, 현재 자료와 부분 실패본을 보존하며, 최신 외부 watermark와 동일 키를 대조한다. 그 뒤 호환되는 forward-fix 또는 검증된 전체 집합의 격리 복원 계획을 독립 검토하고 별도 승인 아래 제한적으로 재개한다. 실제 실행 도구와 외부 lease/backup adapter가 아직 없으므로 현재 문서는 운영 실행 가능한 유지보수 기능의 존재를 주장하지 않는다.

구현·테스트 범위와 숫자는 [TASK-011 결과](TASK-011-RESULT.md), [writer inventory](TASK-011-WRITER-INVENTORY.md), `TASK-011-TESTS.json`을 따른다. 최종 PASS/REWORK는 ChatGPT가 결정하며 운영 GO는 별도 승인·증거가 필요하다.
