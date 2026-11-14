# RELEASE-004-AI-BUDGET-AUTO-01 — REVIEW

- 일자: 2026-11-15 KST
- 판정: **후보 구현·오프라인 검증 완료 / 운영 연결 미검증 / PUBLIC_COST_CLOSURE=false / PRODUCTION_NO_GO**.
- 구현 브랜치: `codex/ai-budget-auto-01`
- 구현 SHA: **`39c197abc9b399f69cb9fe96c0010791b2a33437`**
- 작업 시작 협업 SHA: `6701b6240bc4cbefa48707926b240ba3538489b8`
- [코드](https://github.com/guinevere-dk/just-speak/commit/39c197abc9b399f69cb9fe96c0010791b2a33437) · [변경 파일·검증 집계](RELEASE-004-AI-BUDGET-AUTO-01-EVIDENCE.json) · [운영 연결 절차](https://github.com/guinevere-dk/just-speak/blob/39c197abc9b399f69cb9fe96c0010791b2a33437/docs/AI_BUDGET_OPERATIONS.md)

## 직접 승인과 범위

사용자는 v88 빌드 완료 뒤 AI 비용 통제와 개발자 공간을 우선 구현하도록 요청했다. 이어 녹음 180초는 UI 자동 중단 기준이며 실제 파일이 약간 초과해도 자르지 말라고 지정했고, 최종 계획에 대해 **“Implement the proposed plan.”**이라고 승인했다. 이 보고서의 ID는 해당 직접 승인 작업을 식별하기 위한 것이다. 새로운 다음 TASK/READY 지시서를 발행한 것이 아니다.

승인된 계획: UI 180초/서버 185초 원본 허용, KST 월초 무료3회, 영구 5·15·30회권 보존, 월 무료 200,000원에 여유25% 포함, 서버 비용 원장과 공급자 프로젝트 한도 동기화, 지원 계정 UID에 한정한 조회·정지·정책 변경·재개, 앱/메일 경보, Render/DB 읽기 전용 모니터링. 서버 후보를 먼저 만들고 관리자 UI는 후속 앱 버전에 반영한다.

실제 배포·한도 설정·메일 발송·유료 AI·결제·Android 빌드는 실행하지 않았다. Play 자격은 사용자 해결 확인 사항으로 받아들이며 재조사하지 않았다. v88 실사용·결제 E2E는 사용자가 예정한 내부 테스트로 이관했다.

## 구현한 결과

| 항목 | 후보 동작 및 검증 |
|---|---|
| 공통 비용 권한 | ASR·최종 생성이 같은 SQLite writer에서 외부 전송 직전 비용을 확보. 중복 요청, 미정산 실패, 재시작·복원 HOLD, 단일 writer fencing, 일/월/동시성 검사. managed 모드의 독립 Gateway live 및 설치 토큰만의 AI 우회 거절 |
| 자동 예산 | 무료 잔여·예약과 실제 구매 잔여 처리 비용으로 계산. 25% 여유 포함. 이미 비용 확보한 진행 단계는 살아 있는 동일 예약만 확인해 중복 확보를 제외. 매출과 비용 부채를 혼동하지 않음 |
| 시험 구매 | Play 검증 응답으로 real/test 출처를 보존. 과거 미분류는 unknown 유지. test/unknown은 실제 구매 자동 증액에서 제외. 시험 한도는 무료200,000원 내부의 고정 부분이며 기본 연결 예시는0. 미확인 유료 요청은 실행 전에 거절하고 무료 사용자는 별도로 유지 |
| 무료 월초 전환 | 명시적으로 선택한 v2→v3 이행만 실행 가능. 다음 KST 월초부터3회. 기존 잔여는 원래 만료까지 bridge로 보존. 이전 예약·revision·유료 잔액·환불 부채·삭제 원천 증거 유지 |
| 녹음 | UI180초 자동 종료, AAC 실제 전체 디코딩≤185초 허용. 원본 해시 바인딩. 길이·디코딩·오염 입력 거절은 AI/이용권 차감 전. 원본을 자르거나 다시 인코딩하지 않음 |
| 입력 계수 | 공식 input_tokens endpoint의 최종 전체 prompt/schema 계수,32,768입력/1,200출력 상한. 고정 프로젝트·URL·시간·본문 상한, 무재시도. 검증 증거 객체를 위조·복사해 통과할 수 없음 |
| 요금 상한 | ASR는185초 전체를 확보. Terra 입력은 cache-write1.25배 가능성을 추가 확보하고 cache-hit 할인은 선반영하지 않음. 단가/환율 만료 시 호출 차단과 경보를 유지하면서 관리 화면은 계속 읽을 수 있음 |
| 공급자 연동 | 조직 cap GET만, 지정 프로젝트 GET→필요 시 POST→GET enforcing/정확 금액 확인. 동기화 충돌·만료·권한/응답 실패는 HOLD. 늦은 응답이 새 정지 결정을 덮어쓰지 않음 |
| 관리자 공간 | 서버에 바인딩한 단일 Firebase UID만 v2 조회·변경. 재인증5분·revision·changeId·현재 권한 확인. 화면 활성/열림 중 조회, 로그아웃 시 비움. 추정·공식 비용, UTC/KST 기간, 예약 포함 관계 구분 |
| 경보/인프라 | Gmail send-only·지원 주소 고정·정해진 코드만 전송하도록 구현. 실제 발송0. Render 지정 service/disk/Postgres 공식 GET·명시 요금표·신선도 검사. SQLite 디스크와 별도 DB 이중 계산 방지. 자동 확장·변경 없음 |

변경은51개 파일이다. 정확한 목록은 증거 JSON의 `changedFiles`에 기록했다. 앱 기능/서버 후보를 담은 별도 브랜치이며 동결 app88/runner/server ref를 변경하지 않았다.

## 검증 결과와 실패 이력

| 검사 | 실제 결과 |
|---|---|
| `npm run workspace:check` | PASS, 기준 작업 폴더·v1.1.9(88)·82 계보 확인 |
| `npm run typecheck` | PASS |
| 최종 변경 관련23개 테스트 파일 | **파일별 최신 결과546 PASS /0FAIL /0SKIP**. 아래 재실행을 덮어 숨기지 않고 집계 JSON에 각각 보존 |
| 비용/진단/UI 최종6파일 별도 시험 |82 PASS |
| 개발 중 확장 회귀 |206파일 중202 PASS/3FAIL/1SKIP,3,058 PASS/9FAIL/1SKIP. 9실패 중 원인과 후속 처리는 아래 설명 |
| Gateway 패키지 |175파일, `b62af77f2ed83d6b1da21958e99b33fae0d123361b965c7c7b11d7356bce6a4a`, 해시/인메모리 SQLite 검사 PASS |
| Account 패키지 |176파일, `02fbc04f222b0b7be426b7bd1eb8d1906459341e5ce0a99eabb03cd913783a61`, 해시/인메모리 SQLite 검사 PASS |
| 패키지 실행 환경 |로컬 Node24.15.0, 두 manifest 모두 구현 SHA에 바인딩. Linux/운영 Node 및 비밀 연결 실증은 아님 |
| 공개 합성 음원 FFmpeg |기존 고정 실행 파일로 실제 디코딩 성공. 48kHz,13,312 frame,0.277333초. 원본 해시 보존. 실제 사용자 음성/기기 사용0 |
| diff/민감정보 |`git diff --check` PASS. 변경·신규 파일 원문 검사에서 새 개인 절대경로·키 원문 없음. 기존 packager의 경로 차단 정규식은 값 유출이 아닌 기존 검사 코드로 확인 |

확장 회귀의 `accountCostAuthority` 1개는 기존180초 기대값을185초로 수정해 통과했다. 관리자 UI1개는 작업 중 문구 변경과 테스트 캐시 시점이 달랐고 최종 실행에서 통과했다. **`learningTransferBackupOnly` 7개는 기존 하니스가 제거된 로컬 Gradle 캐시의 org.json JAR에 직접 의존하여 javac 단계에서 실행 불가**였다. 무관한 다운로드·캐시 복원·테스트 완화는 하지 않았고 전체 테스트 통과로 기록하지 않는다.

최종23파일 실행에서 처음에는 cache-write 요금 추가 전의1,201micro를 기대하던 gateway 시험1개가 실패했다. 입력1 token에 대한 보수적 반올림 후1,202micro가 맞음을 확인하고 테스트 기대값을 수정했다. 해당 파일3개 전부 재실행 PASS, 그 밖의545개 결과와 합쳐 파일별 최종546개가 통과했다. 합산 중복은 없다.

로컬 HTTP가 차단된 기본 실행 환경에서 발생한 EACCES는 허용된 로컬 테스트 환경으로 실행하여 해결했다. 공급자들은 모두 가짜 응답이었다. raw Jest JSON은 절대경로/스택이 포함될 수 있어 로컬에 보존하고 Git에는 상대경로·집계·원본 해시만 제출한다.

## 남은 운영 확인과 출시 관문

최우선 P0 하나는 **전용 OpenAI 프로젝트·관리자 UID·기존 유료 원장·서버 영속 저장을 실제 운영 권한에 연결하고 중단/복구까지 확인하는 것**이다. 이 후보의 합성 통과를 실제 운영 적용으로 오인하면 안 된다.

- 지원 이메일과 서버 UID의 실제 매핑, admin/inference 키 프로젝트 귀속·권한, 상위 조직 cap·공유 앱·청구 잔액: UNKNOWN. 조직 cap 조회는 남은 비용 여력의 증명이 아니다.
- 과거 구매 중 출처 필드가 없는 것은 unknown이며 원본을 추정해 바꾸지 않았다. 이 잔액을 managed 유료 경로에서 쓰기 전에 검증된 출처 보완 절차가 필요하다. 새로운 테스트 결제의 shadow/고정 시험 예산과 구분한다.
- 현재 Render 서비스/디스크/배포 및 실제 FFmpeg Linux 파일·요금표·Gmail OAuth 연결: UNKNOWN. CPU·오류율은 이 최소 collector에서 수집하지 않아 null이다. 클라우드 실제 사용량·실청구 비용을 합성 값으로 대체하지 않는다.
- 운영 전체 백업에 새 예산 DB와 v3 무료 window를 포함하고 writer 중단·독립 복원·외부 청구 대사를 확인해야 한다. 재시작 HOLD 시험은 운영 복원 승인이 아니다.
- 같은 UTC 월의 적용 한도 최고값은 이미 사용/예약한 비용을 보존하기 위해 즉시 낮추지 않는다. 다음 UTC 월에 잔여 권리로 재계산한다. 무조건 즉시 증감한다고 주장하지 않는다.
- 현재 배포 예시는 OFF. PUBLIC live guard를 제거하지 않았다. 실제 연결/배포와 제한된 AI·메일·결제 시험은 별도 승인 단계다. v88 내부 테스트는 기존 AAB로, 관리자 화면은 다음 앱 버전으로 진행한다.

L1 AAB 보존, L2/L3 내부 테스트 이관, L4 후보 구현 REVIEW·운영미검증, L5 운영 연결/복구 미검증, L6 사용자 Play 자격 해결 확인으로 상태표를 갱신했다. 재출시 날짜나 공개 GO를 추정하지 않는다.

## 보존·실행 횟수

- app88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` 불변.
- 기존 AAB26,418,882bytes / `80b534b4d660add400126467368bd3aeb502eafbcab3a4f8debcc3412d0e7742` 일치.
- 실제 유료AI0, 메일0, 실결제0, Play/Render/Firebase 운영 변경0, 운영 DB/개인 녹음 접근0, Android 빌드/서명/기기 작업0, 기존자료 삭제0.
- 이번 생성 자료는 소스·시험·컴파일 패키지와 검증 결과다. 임시 합성 fixture 자체 정리 외 기존 캐시나 실패 증거를 정리하지 않았다.
- TASK026/028·Track B HOLD. 자동 다음 TASK0. Codex 최종 PASS 처리0.

## 근거와 다음 최소 단계

공급자 동작은 [OpenAI hard spend limit 문서](https://developers.openai.com/api/docs/guides/spend-limits), [Terra 요금](https://developers.openai.com/api/docs/models/gpt-5.6-terra), [ASR 요금](https://developers.openai.com/api/docs/models/gpt-transcribe)을 대조했다. 공급자 집계/적용 지연은 남으며 단가 자체를 운영 계정의 실청구라고 표현하지 않는다.

다음 최소 단계는 위 운영 연결 절차의 입력을 하나의 검토 가능한 승인 묶음으로 확인한 뒤 비운영 환경에서 적용·중단·복구를 검증하는 것이다. 이 보고 후 자동 실행하지 않는다. 코드 후보와 보고서를 일반 push하고 협업/후보 원격 SHA를 각각 대조한 뒤 중단한다.
