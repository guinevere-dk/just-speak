# RELEASE-004 — 최소 비용·복구 확인 마감

2026-11-16 KST · **REVIEW / MINIMUM_PRELAUNCH_CHECKS_COMPLETE / PHONE_CUSTODY_DEFERRED**

사용자가 먼저 확인하기로 한 **현재 두 서버의 고정 AI 비용 한도 적용 범위**와 **실제 서버 백업·PC 별도 SQLite 복원**은 증거가 확보됐다. 이 두 항목 안에서 추가 기술 P0는 확인되지 않았다. 휴대폰 독립 키 보관은 후속으로 분리한다. 실제 공개 게시 및 전체 제품 QA 통과를 선언하는 보고서가 아니다.

## 이번 사용자 결정과 실행 범위

소유자는 Flip5에 화면 잠금이 없으며 복구 검증에 잠금이 필요한 이유를 물었다. 실제 PC 복원 검증과 휴대폰에 평문 복구 키를 남기는 장기 보관은 서로 다른 단계다. 이어진 “그래 그러면 마저해”는 앞서 합의한 최소 확인의 마감으로 적용했다. 휴대폰의 잠금 설정을 강요하거나 잠금 없는 공유 저장소에 실제 키를 복사하지 않는다.

- 실제 키 복사·회수 인증은 **미실행**, `PHONE_COPY_VERIFIED=false`, `INDEPENDENT_KEY_CUSTODY_VERIFIED=false`.
- 기존 `OwnerConfirmedSecureLock` guard와 합성 검증된 도구는 그대로 보존한다. 보관 재개 시 보호 방법을 확정한다.
- 이번 후속은 문서 정합성 정리만 수행했다. 새로운 서버/공급자 요청, 키 읽기·복사, 휴대폰 명령, 백업·복원 재실행, 설정 변경, 배포, 빌드, 실결제, 유료 AI, 기존 파일 삭제는 모두 **0회**다.
- Codex 상태는 REVIEW이며 ChatGPT 최종 PASS를 대신하지 않는다. 다음 TASK를 발행·시작하지 않는다.

## 1. 고정 AI 비용 통제 — 범위 확인 완료

[11월16일 운영 확인](RELEASE-004-LAUNCH-MINIMUM-20261116-RESULT.md)과 [구조화 증거](RELEASE-004-LAUNCH-MINIMUM-20261116-EVIDENCE.json)를 재사용했다. 11:39–11:40 KST에 실제 운영 키의 프로젝트 귀속을 두 방식으로 확인한 대상은 다음 두 고정 배포다.

| 대상 | 확인한 배포 SHA | 결과 |
|---|---|---|
| Account | `4e1b54c6ebf53bd7ef6f347be3e65441c829563e` | 키 목록의 유일 일치 및 inference key 응답 프로젝트 일치 |
| Gateway | `2c7e5c970cdf95a587178ed988dee1d6b2ada609` | 같은 프로젝트에 위 두 검사 일치 |

두 소스의 ASR·생성·분석 경로가 사용하는 운영 키는 같은 공급자 프로젝트에 귀속된다. 프로젝트 월 **USD20**, 조직 월 **USD15** 설정을 확인했다. 별도 서비스의 SQLite 한도를 하나의 전체 예산으로 간주하지 않는다. 조직 한도가 더 낮아 먼저 가용성에 영향을 줄 수 있으며, 다른 조직 프로젝트 사용액 전체는 확인하지 않았다.

[11월15일 실제 차단 영수증](https://github.com/guinevere-dk/just-speak/blob/9aefc82cdcd5164ce95a063ba96e70eea723e5c9/coordination/reports/RELEASE-004-AI-BUDGET-AUTO-01-PROVIDER-BLOCK-RECEIPT.json)은 `429 / project_spend_limit_exceeded`, 차단 요청 1회, 프로젝트 한도·경고 USD20 복원을 기록한다. 이 시험을 반복하지 않았다. 현재 `enforcement.status=inactive`만으로 한도 기능 OFF라 판정하지 않는다. 공급자 집계·반영 지연 중 초과 가능성이 있어 정확한 금액에서 순간 차단한다고 보증하지 않는다.

공식 프로젝트 월 집계 **USD0.0151535**는 위 관측 시점의 게시된 비용이다. 실시간 최종 청구액은 아니다. Gateway에서 같은 비용을 중복 조회한 HTTP429는 UNKNOWN으로 보존하고 Account 조회 성공값과 더하지 않는다.

**가입·구매에 따른 자동 증감은 운영 배포 완료로 판정하지 않는다.** 현재 출시 전 최소 구조는 기존 고정 공급자 한도와 수동 관제다. 자동 증감·관리자 v2·정기 백업 자동화는 합의된 후속 범위다. 공개 직전 배포·키·프로젝트가 바뀌었다면 해당 범위만 재확인한다.

## 2. 실제 백업·PC 복원 — 두 서비스 완료

세대: `pc-20261116t020530-451a828b`. 아래 수치는 이미 완료된 실행 영수증이며 이번 문서 작업에서 재실행한 결과가 아니다.

| 항목 | Account | Gateway |
|---|---|---|
| DB | 11개 · 135행 · 626,688bytes | 1개 · 97행 · 372,736bytes |
| 키·추가 보존 | 데이터 복호화 키 3개 봉투 | 추가 보존 4파일 · 65,880bytes |
| 암호문 ZIP | 642,485bytes | 446,034bytes |
| 실제 별도 복원 | 98.143622초 · exit0 | 19.5872943초 · exit0 |
| 완료 영수증 SHA256 | `7f2ba0cdacdaf11283855edbc73c4d3aaf11c6f5a19a6f9ab8973dc144d7afed` | `9178013505df306531e3bd34e7275d0ede2ffb6775c0fc2c1cf5381a1586a0aa` |

증거: [Account 결과](RELEASE-004-BACKUP-EXECUTION-R3-R4-RESULT.md) · [Account 영수증](RELEASE-004-BACKUP-EXECUTION-R3-R4-EVIDENCE.json) · [Gateway 결과](RELEASE-004-GATEWAY-BACKUP-AND-PHONE-RESULT.md) · [Gateway 영수증](RELEASE-004-GATEWAY-BACKUP-AND-PHONE-EVIDENCE.json).

Gateway 추가 보존물 4개는 22.6652792초·exit0으로 암호문 인증·복호화 해시 대조를 완료했다. 이는 과거 DB의 활성 복원이나 `owner09a.enc` 내부 의미 확인이 아니다. 목적 UNKNOWN인 항목도 원본과 함께 보존했다.

PC 위치는 다음과 같다. 키·DB 본문과 암호문 자체는 Git에 넣지 않는다.

- 백업: `C:\MyOPIcBackups\server\pc-20261116t020530-451a828b\account` 및 같은 세대의 `gateway`.
- 복원 검증본: `C:\MyOPIcRestoreChecks\pc-20261116t020530-451a828b\account\data` 및 같은 세대의 `gateway\data`.
- 복구 키: `C:\MyOPIcRecoveryKeys\pc-20261116t020530-451a828b\recovery-keys.json`. private ACL로 제한된 평문 비밀 파일이며 파일 자체 암호화를 주장하지 않는다.

**남는 보관 위험:** 백업·키가 같은 PC에 있으므로 PC 자체 고장·분실에 대비한 독립 보관은 아직 없다. PC의 별도 폴더는 별도 물리 장치가 아니다. 독립 키 보관은 후속이며 현재 최소 복원 검증을 미완료로 되돌리는 조건으로 사용하지 않는다.

**복원 검증의 범위:** 서비스별 관측상 안정 창의 사본이다. 전체 writer fence, 두 서비스의 동일 원자 시점, OS sandbox/네트워크 차단, 운영에 되돌린 앱 전체 활성 복구, 모든 외부 인증정보 복구를 입증하지 않는다. 운영 DB는 이 검증 사본으로 덮어쓰지 않았다.

## 3. 현재 L1–L6와 다음 순서

| 관문 | 현재 근거·상태 | 남는 일 |
|---|---|---|
| L1 배포 후보 | **내부 테스트 제공 확인**. v89 1.1.10, 소스 `0981bf78fd55dea8c6f3a46e98c14842216666aa`. [Play 증거](RELEASE-004-OVERNIGHT-20261116-PLAY-EVIDENCE.json) | 동일 내부 테스트 후보를 유지. 새 빌드 필요성 없음 |
| L2 앱 실사용 | 사용자가 운영 현황 화면 정상 표시를 확인. 전체 노트·녹음·재시작·연습 집계 QA 통과를 대신하지 않음 | 예정된 내부 테스트에서 확인 |
| L3 결제·이용권 | 사용자 내부 테스트로 이관. 정책은 KST 월 무료3회와 기한 없는 구매 횟수권 | 구매·사용·중복/실패 시 차감과 잔액 보존 확인. 자동 한도 연동 실운영 완료로 혼동하지 않음 |
| L4 비용 방어 | **고정 한도 적용 범위 VERIFIED**. 실제 차단 영수증 + 현재 두 배포의 프로젝트 귀속 | 초기 수동 관제, 공개 직전 변경 여부 확인. 자동 증감은 후속 |
| L5 백업·복구 | **서버→PC 암호화 백업 및 별도 SQLite 복원 VERIFIED** | 휴대폰/별도 장치 보관 DEFERRED. 정기 백업 자동화 후속 |
| L6 Play 자격 | 사용자 해결 확인. 이번 재조사·게시 없음 | 최종 공개 게시 여부 검토·결정 |

현재 v89 AAB는 26,437,077bytes, SHA256 `b93fc58012b3825d6d02196092e37973078269395c054a8f49bedc383c5d9b19`이며 내부 release55 제공 기록을 재사용했다. 이전 v88·실패 증거·원본 키·사용자 자료를 보존한다.

**최소 두 확인의 추가 기술 P0: 없음.** 다음 순서는 예정된 내부 실사용·결제 확인 결과를 검토하고 공개 여부를 결정하는 것이다. 폰 잠금 확인을 계속 기다리거나 새 복구 개발 TASK를 자동 시작하지 않는다. `PRODUCTION_REVIEW_PENDING`은 공개 승인/게시 완료나 L2·L3 PASS를 뜻하지 않는다. TASK026/028 및 Track B는 HOLD다.

과거 보고서의 `PHONE_PENDING`, 통합 `BACKUP_READY=false / RESTORE_READY=false / PRODUCTION_NO_GO`는 그 시점의 범위와 대기 상태로 보존했다. 현재 판정은 `FIXED_CAP_SCOPE_VERIFIED=true`, `SERVER_PC_BACKUP_VERIFIED=true`, `SQLITE_RESTORE_VERIFIED=true`, `PHONE_COPY_VERIFIED=false`, `INDEPENDENT_KEY_CUSTODY_VERIFIED=false`로 분리한다. 과거 증거 파일을 수정해 성공으로 바꾸지 않았다.

## 검증 및 제출

- 문서만 변경. 기존 실제 영수증·관련 회귀 결과를 대조했으며 테스트를 새로 실행한 것처럼 합산하지 않았다.
- 정본 `npm run workspace:check`: PASS, 기준 `a658518b44d790372e454805774d91d862a928eb`. 정본 협업 소스 v88과 별도 내부 v89 후보를 구분한다.
- 변경 문서 링크·증거 수치·diff·민감정보 검사 및 독립 문서 검토를 완료한 뒤 명시한 문서만 커밋한다. 코드/보호 파일 변경0, Git 제외 첨부와 다른 미커밋 파일 보존.
- 저장공간 정책: 이번 새 Markdown 및 변경 문서만 점검한다. 대규모 재귀 스캔·기존 파일 삭제0. 백업/복원/키/실패 증거는 보존 대상이다.
- 후보 `codex/account-recovery-01`와 정본 `codex/isolated-learning-transfer`에 각각 일반 push 후 원격 SHA를 대조한다. 상태 REVIEW, 최종 PASS는 검토자에게 남긴다.
