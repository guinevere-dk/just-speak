# TASK-002 — AI 코칭 예약 횟수 영구 보류 해소

- 작성자: ChatGPT
- 작성일: 2026-10-30 (Asia/Seoul)
- 상태: READY
- 권장 Codex 모델: **GPT-6 Astra / Ultra**
- 모델 필수 여부: 권장. 실제 선택이 다르면 보고.
- 대상 저장소/브랜치: guinevere-dk/just-speak / `codex/isolated-learning-transfer`
- 기준 시작 HEAD: TASK-001 검토 커밋 `acaa4720ecd23300234c2d827f035c65ca8d160f` (이후 CURRENT 갱신 커밋은 정상)
- 선행 작업: TASK-001 PASS (구매 알림 복구 구현만; 운영 배포 전)

## 목표
음성 전사(ASR)와 답변 생성의 AI 코칭 흐름에서 오류·타임아웃·프로세스 종료·재시작·임시 결과 만료 후 `credit_jobs.state='reserved'`가 영구적으로 남아, 무료/유료 사용 가능 횟수가 줄어드는 결함을 해결한다. **정상 생성·저장된 최종 AI 코칭만 정확히 1회 확정 차감**하고, 결과를 제공하지 못한 작업은 안전하게 종결해 예약을 해제한다. 사용자 원본 노트·녹음·대본·이미 완료된 결과는 보존한다.

## 현 코드에서 확인할 경로
- `src/server/accounts/accountAiRoutes.ts`: `allowances.reserve` 후 단계별 `results.claim/retain/recover` 및 최종 `allowances.complete`; 확인된 pre-dispatch 실패만 `releaseUndispatched`, 불명확한 provider 오류/타임아웃은 reserved 유지.
- `src/server/accounts/accountAiResults.ts`: `ai_flows`, `ai_stages` (dispatched/retained/failed), `ai_expired_stages`, 암호화 결과 TTL 정리. 결과 만료 시 결과를 폐기해도 크레딧 예약이 해제되지 않는다.
- `src/server/billing/creditPackLedger.ts`: reserved/committed/released와 purchase_ref, 결과 ID, revision, 환불 tombstone, 무료 우선 차감.
- 기존 `allowanceLedger.ts`와 구독/과거 원장의 호환 경계, `accountVerificationServer.ts` startup/periodic cleanup, 결과 복구 API 및 현재 테스트.

## 설계 및 수정 요구사항
1. **선행 코드 감사**: 실제 예약→ASR→최종 생성→결과 저장→차감 경로, 결과 복구, 예외 처리를 상태 전이 표로 분석한다. 아래 정책과 충돌하는 경우 임의로 정책을 변경하지 말고 결정 근거를 보고한다.
2. **성공 기준 불변**: 전사 단독, 네트워크 응답 단독, Provider 호출 성공 추정, UI 수신 확인 추정으로 1회 확정 차감하지 않는다. 정상 검증된 최종 AI 결과가 서버에 영속 저장된 것과 작업 ID/결과 ID를 확인하고 1회만 commit. 결과 재조회는 새 차감 없음.
3. **안전한 종료 경계**: 단순 timeout만으로 성공/실패를 단정하지 않는다. 종료·만료 시에도 *유효한 영속 최종 결과가 있는지* 확인하고, 늦게 오는 provider 응답·다른 서버 요청·재시작 복구와 경쟁해도 `committed`와 `released`가 동시에 성립하지 않도록 최종 상태(fence)를 정의한다. terminal 확정 이후 새 응답이 결과/차감을 되살리거나 재시도에서 같은 작업을 다시 upstream으로 전송해서는 안 된다.
4. **분류와 종결**:
   - provider 호출 전 실패/중단: 실제 미전송 근거가 있으면 자동 예약 해제.
   - ASR 결과만 있고 최종 생성은 미시작: 기존 재개 가능 기간은 유지하고, 기간 종료·결과 만료 뒤에는 안전하게 종결/해제.
   - 정상 최종 결과가 영속 보관되었지만 ledger commit이 중단된 경우: 재검증 후 정확히 1회 commit 복구. 이미 완료된 경우 추가 차감 0.
   - 최종 provider dispatch 후 결과가 없고 성공 여부 불명확: 짧은 타임아웃만으로 반환 금지. 충분한 유예와 영속 종료 fence를 둬 사용자가 영구 보류되지 않도록 하되, 안전하게 자동 판정할 수 없으면 **유한한 operator-review 상태와 실행 가능한 정산/해제 경로**를 마련한다. 데이터가 애매한데 자동 재호출하거나 허위 결과를 만들지 않는다.
   - 결과 TTL 경과, 환불 회수, 계정 삭제/비활성, 기존 처리 완료 작업도 적절히 구분. 환불된 구매분을 새 잔액으로 되살리는 해제/보상을 금지한다.
5. **재시작/경합 및 DB 무결성**: 여러 SQLite 저장소(`account-ai.sqlite`, `credit-packs.sqlite`, 필요 시 `allowances.sqlite`) 사이에서 원자성이 없음을 명시적으로 다루고, 중간 단계에서 크래시해도 반복 실행으로 결론이 나오는 영속 보정 저널/멱등 상태 머신을 설계한다. 기존 v1/v2 사용 기록·보유 횟수·환불 tombstone을 보존하며 필요한 경우 검증 가능한 점진적 schema migration을 사용한다.
6. **운영 적합성**: 서버 startup 및 bounded periodic 정리와 연결하고, 기존 AI 호출·ASR 비용/일일 한도·응답 암호화 키·TTL 정책을 함부로 변경하지 않는다. 안전한 자동 정리가 불가능한 건은 이유/나이/상태를 **비식별 메타데이터**로 관리·조회할 수 있게 하고 실제 승인된 운영자가 해결할 수 있는 최소 절차를 문서화한다. 단순 관리자 DB 수동 수정에 의존하지 않는다.
7. **앱 동작**: 장기 보류 건이 끝나면 기존 복구/잔액 조회에서 `pending`이 영구 표시되지 않고 `failed/released` 또는 이미 확정된 결과로 귀결되어야 한다. 오류가 사용자 녹음/로컬 draft를 지우지 않아야 한다. 전체 UI 리디자인은 하지 않는다.

## 불변 금지 범위
실제 Play 구매·환불·판매 설정·상품 가격/권한 변경, Render 배포·환경변수, 유료 OpenAI 호출, 운영 DB/키/개인 녹음 조회·조작, 앱/Play 게시, 클라우드 유료 자원, 파괴적 Git 및 force push 금지. TASK-001 신규 구매 복구를 무효화하거나 구독 모드로 롤백 금지. 원본 학습 DB/로컬 녹음 임의 초기화 금지. 정책상 보류를 무조건 0초/1시간 경과만으로 전액 환급하는 구현 금지.

## 필수 테스트(합성만)
- 실제 임시 SQLite를 사용한 **예약 전 실패, 예약 후/dispatch 전 크래시, ASR만 성공, 최종 결과 영속 저장 직후 크래시, commit 직후 크래시, 장시간 알 수 없는 dispatched 상태**.
- 결과 TTL 직전/직후, 정상 result recovery 및 만료, 자동/운영자 종결, startup/periodic 재실행, 각 단계 DB 닫기/재개방, 두 연결/두 동시 요청 경쟁.
- 늦게 도착한 provider 결과 vs release, commit vs release, 동일 job_id 중복 요청, 기존 committed 차감 불변, 종결 후 재전송 금지.
- 무료 월3회·월 경계, 구매분 5/15/30회·무료 우선 사용, 같은 계정 재로그인, 다른 계정 격리, 환불 tombstone/부채, 비활성 계정, legacy allowance 호환.
- 실패·타임아웃·재시작·환불·계정 삭제 동안 원본 녹음/대본/기존 피드백 변경 0건.
- `npm run workspace:check`, `npx tsc --noEmit`, 직접 영향 Jest 묶음과 서버 통합 합성 검사. 전체 테스트는 가능하면 분할 배치로 수행하고 최종 결과 수집. 이전 TASK-001 단일 Jest 전체 실행의 Windows 오류 `-1073740791`가 다시 발생하면 재현 범위·프로세스 로그와 대체 검증을 구분한다.
- 실제 AI/OpenAI, 실제 사용자, 결제 및 운영 서버 검증은 수행하지 않은 것으로 표시.

## 완료 판정
(1) 정상 최종 결과 1회 차감, (2) 결과 없는 예약은 증거 기반으로 최종 release 또는 유한한 review→실행 가능한 종결 상태, (3) 늦은 응답/중복/재시작에서 이중차감·이중환급·재전송 0, (4) 기존 구매 원장·녹음/노트 보존, (5) 검증 가능한 코드·테스트·문서가 모두 충족되어야 한다. 전 단계 안전한 자동화가 불가능하면 **임의 release하지 말고 BLOCKED와 정확한 해결 조건**을 보고한다. 단순 timeout 해제만 구현하고 PASS를 주장하지 않는다.

## 보고 및 Git 규약
`coordination/PROTOCOL.md` 준수. 앱/서버 구현은 필요한 범위에서만 변경. `coordination/reports/TASK-002-RESULT.md`에 상태 전이·실패 판단 원칙·schema 변화·테스트 명령/건수/실패 원인·전체 구현 SHA·미검증 운영 절차·남은 위험을 기록한다. 구현을 먼저 커밋 후 보고서와 `coordination/CURRENT.md`를 REVIEW로 별도 커밋, 일반 push, 원격 SHA 확인. PASS는 ChatGPT만 선언한다. 실제 운영 배포는 이번 작업에서 수행하지 않는다.

## ChatGPT 검토 및 REWORK
미검토. Codex 완료 보고 이후 실제 커밋 diff와 결과를 다시 검토한다.


## ChatGPT 최종 검토 — 2026-10-30

- **판정: PASS (로컬 소스/합성 통합·분할 회귀 검사 범위)**. 공개 출시나 운영 배포 승인이 아님.
- 검토 구현: `43210e72c77f15c19c1ce08393bd6d016127d7b0`, 결과 보고: `b3362fc`.
- 코드 확인: `account-ai.sqlite` v1/v2→v3 추가형 스키마, 결과와 commit intent의 단일 DB transaction, 결과 DB decision→credit/legacy 원장 terminal settle→applied의 중단 후 반복 수렴, 24시간 이상 불확실 요청을 무기한 보류하지 않는 release fence, 기존 성공 영수증 보존, 경합/재전송 후 새 dispatch 차단, startup/60초 작업, 비식별 진단 및 승인 operator CLI.
- 검사 근거: TypeScript PASS; 분할 결과 JSON의 246개 고유 파일에서 245개 PASS+온라인 전용 1개(3 PASS·2 SKIP), 합계 **2,734 PASS / 0 FAIL / 온라인 2 SKIP** 교차 계산. Windows 비정상 종료한 12개 묶음의 각 파일은 개별 실행 PASS. 단일 프로세스 전체 실행은 성공하지 않았다는 구분을 유지한다.
- 남는 운영/정책 게이트: 실제 AI/Google Play/Render 미검증, 24시간 불확실 dispatch 및 7일 review 종료 정책을 배포 전 최종 검토, v3 원장/암호화 키/백업 및 롤백, CLI의 운영 배포 패키징·실행 권한 확인, 오래된 작업 메트릭/경고 검증. 이 완료 판정은 자동 현금 환불이나 외부 provider의 실제 성공·실패 판정이 아님.
- 향후 작업: TASK-003 유료 구매 이력 계정의 법정 보존자료 분리 및 개인정보 삭제. TASK-002 운영 배포·DB 마이그레이션은 별도 출시 단계 전까지 금지.
