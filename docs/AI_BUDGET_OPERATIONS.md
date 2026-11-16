# AI 예산 자동 조정 후보 운영 절차

이 문서는 2026-11-15 사용자가 승인한 구현 계획의 운영 연결 절차다. 후보 코드는 기본 비활성이며, 이 문서 작성은 실제 배포·한도 변경·메일 발송·AI 호출 승인이 아니다. PUBLIC 출시 차단은 별도로 유지한다.

최신 상태: 앞선 실제 공급자 요청의 `429 / project_spend_limit_exceeded`와 cap·경고 $20 복원은 이미 확인했다. 아래 과거 시험 준비 기록을 반복 실행하지 않는다. 이번 자동 증감 구현은 합성 검증이며 운영 연결·Play 시험 구매 연동은 아직 별도다. 누적 $1 시험의 보수적 예약 $0.333824와 공식 청구 UNKNOWN을 보존하고 새 세션을 만들었다는 이유로 예산을 초기화하지 않는다.

## 2026-11-16 기존 공식 비용의 보수적 대사 후보

새 예산 DB 또는 복구된 DB의 추정치보다 공식 청구 누적액이 크면 계속 HOLD한다. `ManagedAiBudget.reconcileProviderBaseline`은 명시적으로 승인된 차이만 기존 `settled_totals`에 더하는 로컬 운영자 포트다. 무료·구매 횟수, 미정산 작업, 기존 비용을 지우거나 공급자 한도를 바꾸지 않는다. 당일 예산에도 보수적으로 가산하므로 과거 비용 대사가 당일 남은 예산을 소진할 수 있다.

실제 Costs reader는 캐시 갱신 시 조회 시각이 달라진다. 따라서 승인 뒤 임의로 재조회한 응답을 같은 영수증으로 취급하지 않는다. 현재 후보 runtime은 다음 두 단계를 제공한다.

1. `prepareProviderBaseline(request, actor)`: 프로젝트·소유자·DB 세대·revision에 결속한 준비 요청의 digest를 신뢰된 운영자 포트가 승인한다. runtime 자체 reader로 공식 비용을 한 번 읽고, 정확한 관측 digest·최소 누적 비용·현재 월·만료를 담은 불변 영수증을 반환한다.
2. `reconcileProviderBaseline(approval, actor, preparation)`: 그 영수증과 최종 금액에 대한 별도 정확한 승인 digest를 검사한다. 추가 Costs 조회 없이 같은 프로세스의 관측만 사용한다. HOLD·미정산0·동기화 idle·전체 월 상한을 다시 검사한 뒤 차이를 더하고 HOLD를 유지한다.

준비 유효기간은 최대5분이며 공식 관측15분·UTC 월말·요율 만료 중 더 빠른 시각을 따른다. 재시작, 새 관측, 다른 준비, revision 변경 또는 만료는 재준비를 요구한다. 실패 시 과거 비용 cache를 복원하지 않는다. 성공한 동일 승인 재전송은 중복 가산하지 않는다. 승인 callback을 넘는 동안 시각·월·요율이 바뀌는 회귀도 거부한다.

이는 공개 HTTP 관리자 endpoint가 아니다. JSON의 UID hash나 임의 함수가 실제 소유자 인증 증거를 대신하지 않으며, 운영 서비스의 trusted actor 연결과 정확한 프로젝트 reader 귀속은 아직 운영 검증 대상이다. 실제 비용 API 요청·원장 대사·서버 배포는 이번 구현 검증에서 실행하지 않았다. 이후 정상 동기화와 수동 재개에서도 기존 공급자·예산 관문을 다시 통과해야 한다.

`openAccountVerificationRuntime()`은 같은 managed writer에 결속한 비열거·읽기 전용 `budgetMaintenance` 포트를 반환한다. `getBinding()`은 현재 generation/revision·설정 project/owner·writer 시각의 UTC 월을 불변 snapshot으로 제공한다. 이어 같은 포트의 prepare/reconcile을 사용한다. 기능 비활성 시 포트는 undefined이고 종료 뒤에는 거부한다. 별도 DB writer를 열거나 공개 snapshot·HTTP route에 이 binding을 넣지 않는다. 후속 `budgetOperator`는 같은 서버 session verifier와 owner 검사를 재사용해 실제 인증 후에만 actor를 만든다. 정확한 사용 범위와 필요한 기존 토큰은 [로컬 운영 연결](AI_BUDGET_LOCAL_OPERATOR.md)을 따른다. 실제 소유자 매핑·승인된 로컬 입력 전달·운영 runtime 검증은 여전히 필요하며, 비열거 속성을 별도 인증 또는 보안 sandbox로 간주하지 않는다.

## 제품 정책

- 화면 녹음 제한은 180초 자동 종료다. 서버는 완전한 AAC 디코딩 결과가 **185초 이하**인 원본 M4A를 그대로 사용한다. 자르기·재인코딩·사용자 원본 삭제는 하지 않는다. 실제 디코딩이 실패하거나 185초를 넘으면 AI 전송과 이용권 예약 전에 거절한다.
- 무료 3회는 **한국 시간 매월 1일 00:00**에 갱신한다. 첫 전환 시 다음 월초를 명시한다. 기존 무료 잔여분은 기존 만료일까지 한 번 보존하며, 새 월의 3회와 일시적으로 겹칠 수 있다. 이후 월간 무료분은 이월하지 않는다.
- 검증된 5·15·30회권은 만료시키지 않는다. 기존 유료 잔액, 예약, 환불 부채, 작업 ID, 결과 복구와 삭제 증거를 보존한다. 월총33 구독을 판매 활성화하지 않는다.
- 무료를 우선 소비한다. 무료 예산이 부족하다는 이유로 자동으로 유료 이용권을 차감하지 않는다.

## 돈의 단위와 계산

서버 내부 값은 정수 USD micro($1=1,000,000)다. 환율은 `fxKrwPerUsdMicros`이며 1 USD당 KRW를 1,000,000배한 정수다. 단가와 환율에는 유효기간이 필요하다. 기간 종료·손상·미설정 때 이전 값을 추정해 계속하지 않는다.

무료 예산 **월 200,000원**, 여유분 **25%**는 기존 제안값일 뿐 운영 승인 금액이 아니다. `totalMonthlyBudgetKrw`는 무료·실구매·시험을 모두 포함한 월 AI 지출 상한으로 반드시 별도 명시한다. 무료 예산은 전체 상한 이하이며 자동 기본값으로 운영을 활성화하지 않는다. 실제 금액은 조직 한도와 기존 청구액까지 대조한 뒤 확정한다. 기본 요청 상한은 전체 입력 32,768 token, 출력 1,200 token, 디코딩 음성 185초다. 가격은 실행 시 승인된 공식 단가를 별도로 바인딩한다.

`한 작업 최대비용 = ceil(185초 × ASR 분당단가 / 60) + ceil(32768 × 입력단가 × 1.25 / 1M) + ceil(1200 × 출력단가 / 1M)`

짧은 음성도 비용은 185초 상한으로 보수적으로 예약한다. Terra 입력에는 공식 cache-write 1.25배 가능성을 포함하며 cache-hit 할인은 선반영하지 않는다. 여유분 25%는 이 요청 상한 위에 별도로 적용한다.

- 가입자 수는 Firebase 전체 사용자 수를 추측하지 않고 서버 이용권 원장의 등록 계정과 실제 사용 가능한 잔액을 사용한다. AI 실행은 기존 계정·참여·권한 검사를 모두 통과해야 한다.
- 실제 구매로 확인된 잔여 이용권의 처리 비용을 확보한다. 매출액을 AI 지출 권한으로 간주하지 않는다.
- 이미 확보한 진행 중 작업의 단계 비용은 해당 예약이 동일 pool로 살아 있는 경우에만 남은 작업 비용에서 차감한다. 완료·실패 시 기록한 비용 상한 자체를 지우거나 환급하지 않는다.
- OpenAI UTC 월과 무료 횟수 KST 월은 다르다. 같은 UTC 월의 최고 한도를 고정하던 규칙을 제거했다. 현재 비용과 실제 잔여 권리에 따라 같은 달에도 증감한다. 필요액은 당월 보수적 비용·이월 미정산 비용 + (처리 가능한 무료 잔여 비용 + 실제 구매 잔여 비용 + 활성 시험 잔여 비용) × 여유율이다. 이미 기록한 진행 중 비용은 중복 가산하지 않는다. 적용 목표는 이 필요액을 센트 단위로 올림하되 전체 월 상한을 센트 단위로 내린 값 이하로 제한한다.
- 전체 상한이 부족하면 부족액을 표시하고 무료·시험 요청부터 제한한다. 실제 구매 권리는 삭제·만료시키지 않는다. 전체 상한까지 소진되면 새로운 유료 AI도 대기하며 전송하지 않은 이용권은 돌려놓는다. 이미 사용한 비용보다 낮은 전체 상한은 거절한다.
- 자동 감액에는 현재 UTC 월의 신선한 공식 비용 조회가 필요하다. 조회 실패·429·오래된 응답이면 이전 적용 한도를 유지하며, 새 전체 상한보다 그 값이 높다면 HOLD한다. 새 프로세스는 디스크의 비용 캐시만으로 감액하거나 재개하지 않는다. 공식 비용이 내부 보수적 집계보다 크면 미대사 상태로 차단한다. 이 확인은 공급자 집계 지연을 제거하지 않는다.
- 일 지출 상한과 동시 요청 수는 별도 명시 정책이다. 새 무료 이용 계정은 첫 사용 기준 한 시간 최대 20개로 제한한다. 기존 계정 재호출과 검증된 유료 권리에는 이 신규 무료 속도 제한을 적용하지 않는다. 모든 호출에는 공통 비용 상한이 적용된다.
- 서버 추정 비용은 실제 청구액이 아니다. 성공도 예약한 최대 비용을 보수적으로 유지하며, 실패·타임아웃은 비용 불확실 상태와 HOLD로 남긴다. 공식 비용 조회값과 화면에서 구분한다.

## 테스트 구매와 과거 구매

새 구매의 `purchaseOrigin`은 Play의 검증 응답에서만 `real` 또는 `test`로 기록한다. 클라이언트 필드는 사용하지 않는다. 이전 계약에 출처가 없으면 `unknown`으로 보존한다.

테스트 구매를 실제 판매 수익이나 실제 구매 liability로 분류하지 않는다. `trialMonthlyBudgetKrw`는 전체 월 상한 안의 별도 소액 시험 한도이며 기본 예시는 0이다. 소유자가 최근 재인증 후 세션 금액과 1~60분 기간을 지정해야 활성화된다. 서버에서 확인한 소유자 account ID의 검증된 테스트 구매만 반영하며 클라이언트 account ID는 받지 않는다. 세션 한도·당월 시험 잔액·전체 월 상한을 모두 적용한다. 반복 세션을 열어도 같은 달 이미 사용한 시험 비용은 초기화하지 않는다.

활성 시험 구매는 일반 자동 동기화와 **동일한 직렬 처리 경로**에서 공급자 실제 한도에 반영하도록 구현했다. 시험 종료·만료에는 그 시점의 실제 구매·무료 권리·비용으로 재계산한다. 과거 저장값을 그대로 덮어쓰지 않는다. 종료·만료 뒤 테스트 이용권은 그대로 보존하지만 추가 시험 AI는 허용하지 않는다. 과거 출처 미확인 구매는 재검증 전 자동 증액에 포함하지 않는다. 이 코드 검증과 실제 Play 시험 구매·공급자 API 실행은 별도다.

## 하나의 비용 권한

계정 서버의 ASR와 최종 대본 생성은 같은 `managed-ai-budget.sqlite` writer를 사용한다. 유료 외부 전송 직전에 인증·참여·원장 예약·입력 해시·예산 예약을 재검사한다. 기존 결과 복구에는 새 AI 호출이나 비용 예약이 필요 없다. managed 설정에서 독립 Gateway의 live 실행과 계정 경로 밖 AI 우회는 거절한다.

- 디코더 실행 파일은 절대 경로와 SHA256으로 고정하고 호출 전후 확인한다. 자식 환경은 비어 있으며 file/pipe 프로토콜만 사용한다. 새 임시 사본만 삭제한다.
- 토큰 계수는 OpenAI 공식 input-token endpoint에 실제 최종 요청의 전체 system/input/schema를 전달한다. API key·project·고정 URL·응답 크기·시간 제한을 검사하고 리디렉션/재시도를 허용하지 않는다.
- 공급자 프로젝트 한도 API는 조직 한도를 **조회만** 하고, 지정 프로젝트 한도만 비교·갱신·재조회한다. 상위 조직의 남은 청구 여력을 증명하는 API로 오인하지 않는다. 공급자 적용 지연이나 다른 앱의 조직 비용은 서버 단독으로 제거할 수 없다.
- API 실패·권한 부족·응답 불일치·정책 충돌이면 적용됐다고 표시하지 않는다. 서버는 HOLD를 유지한다.
- 시작·재시작·복원 시 항상 HOLD다. 자동으로 재개하지 않는다. 미정산 요청이 남으면 관리자 재개도 거부한다. 오래된 DB의 외부 청구 상태 대사는 운영자가 수행해야 한다.

## 관리자 공간

노출 대상은 `support.dksoft@gmail.com` 소유자의 **서버에서 검증해 고정한 Firebase UID hash 하나**다. 앱의 이메일 문자열 비교로 권한을 부여하지 않는다. 실제 UID 매핑은 아직 운영에서 확인하지 않았으므로 설정 전까지 관리자 연결 완료로 판정하지 않는다.

- 조회: 무료/구매 횟수, 예약 횟수, 비용 추정, 원화 환산, 필요 한도와 적용 한도, 공식 비용 조회 상태, 서버/DB 비용 신선도, 경보.
- 변경: 전체 월 상한·무료 예산·여유율, 소액 시험 시작/종료, 즉시 AI 중단, 수동 재개. 5분 이내 재인증, 현재 계정 권한 재검사, revision 비교와 중복 changeId 방어가 필요하다. 정책 변경은 안전 동기화 후에도 별도 재개가 필요하다. 구형 응답에 전체 상한이 없으면 UNKNOWN으로 표시하고 새 변경을 비활성화한다.
- 화면은 열려 있고 앱이 활성 상태일 때만 주기 조회한다. 로그아웃 때 운영 정보를 비운다.
- 비용/LIMIT은 UTC 월, 이용 횟수는 KST 월, 미정산은 전체 기간이다. 예약 추정은 총 추정에 포함된 부분이므로 다시 더하지 않는다.
- 키·UID·구매 token·음성·입력 문장·공급자 응답 원문은 운영 DTO나 경보에 넣지 않는다.

## 알림과 Render/DB

메일은 Gmail `gmail.send` 권한만 사용하며 수신자는 위 지원 주소로 고정한다. 서버가 생성한 허용 경보 코드와 발생 시각만 보낸다. 알림 원장은 중복 생성을 막지만 Gmail 전송 자체의 exactly-once를 보장하지 않는다. 실패·시간 초과는 실패 상태로 남기고 자동 재발송하지 않는다. 앱 경보는 메일 성공과 독립적으로 남는다.

Render는 지정한 service·disk·Postgres ID의 공식 GET API만 읽는다. 서비스 plan/인스턴스 설정, 연결 디스크, 별도 Postgres 유무와 만료일 있는 요금표를 대조한다. 확인하지 못한 추가 자원·가격·HA 구성은 UNKNOWN으로 처리한다. SQLite는 연결 디스크 비용이며 별도 DB 인스턴스 요금으로 다시 더하지 않는다. 자동 증설·디스크 축소·설정 변경 API는 없다. CPU와 오류율은 이 최소 수집기에서 실측하지 않아 null이다.

## 운영 연결 전 한 번에 준비할 항목

1. 검토된 후보 커밋과 기존 v88 AAB를 각각 고정한다. 운영 DB·키 백업과 단일 writer 중단/복구 절차를 확인한다. 이 단계에서 기존 v88을 재빌드하지 않는다.
2. 소유자 UID 바인딩, 전용 OpenAI 프로젝트와 inference/admin 키 귀속·권한, 상위 조직 한도·공유 앱, 기존 원장 구매 출처를 확인한다. 실제 키는 Git이나 클라이언트에 넣지 않는다.
3. 공식 FFmpeg 실행 파일과 해시, 유효한 ASR/Terra 요금·환율, 일 한도·동시성, 다음 KST 월초 전환 시각, 시험 예산을 확정한다. 기존 free window와 예약을 보존한 백업 복제본으로 이행을 검증한다.
4. Render 자원 ID와 요금표, read-only token, 발신자의 Gmail send-only OAuth를 서버 비밀 설정에 준비한다. 예상 한도와 동기화 범위·초기 메일 수를 검토한다.
5. 승인된 비운영 환경에서 서버 패키지를 실행한다. 시작 HOLD, 조회, 공급자 적용/조회, 관리자 중단/재개, 백업 복원 후 HOLD, 메일 수신을 확인한다. 그 뒤 별도 승인한 내부 결제·AI 시험으로 실제 청구와 원장 증가·감소를 대조한다.
6. PUBLIC 차단 해제와 운영 배포는 위 증거 검토 뒤 별도 범위다. 현재 코드만으로 PUBLIC GO를 선언하지 않는다. 새 관리자 UI는 후속 앱 버전에 포함하며 기존 v88 파일을 변경하지 않는다.

## 설정 형식과 오프라인 확인

`VERORY_MANAGED_AI_BUDGET_ENABLED=0`이 배포 예시의 기본이다. 1로 바꾸기 전 아래 JSON과 비밀 바인딩을 모두 준비한다. 실행 예제가 아니라 필드 명세다.

`VERORY_MANAGED_AI_BUDGET_JSON`: `policy`(totalMonthlyBudgetKrw, freeMonthlyBudgetKrw, safetyBufferBps, dailyLimitMicros, maxConcurrent), `tariff`(validFromMs, validUntilMs, fxKrwPerUsdMicros, inputMicrosPerMillion, outputMicrosPerMillion, asrMicrosPerMinute), `cutoverAtMs`, `trialMonthlyBudgetKrw`, `ffmpeg`(executablePath, executableSha256), 선택 `capLinkedAlertId`. 기존 JSON에 전체 상한이 없으면 시작을 거절한다.

현재 managed 예산 DB는 schema 3이며 동기화 영속 기록·시험 세션·삭제 관련 집계를 보존한다. schema 1은 **MANAGED_BUDGET_MIGRATION_REQUIRED**로 쓰기 전에 거절하고 원본을 보존한다. 정확한 schema 2 구조는 기존 코드의 삭제 집계 테이블 추가 이행으로 schema 3이 된다. 이번 공식 비용 대사는 별도 schema 이행을 추가하지 않는다. 실제 기존 DB 연결 전에는 암호화 백업 복제본에서 비용·미정산·감사 기록 보존과 해당 이행을 검증해야 한다. DB 삭제·빈 DB 교체로 우회하지 않는다. 기존 구매 원장과 managed 예산 DB는 다른 저장소다.

`VERORY_MANAGED_INFRASTRUCTURE_JSON`: `serviceIds`, `postgresIds`, `disks`(id, serviceId), `tariff`(observedAtMs, expiresAtMs, servicePlans, postgresPlans, diskMicrosPerGbMonth, postgresDiskMicrosPerGbMonth, additionalMonthlyMicros).

서버 비밀 바인딩: 기존 inference key, 별도 admin key/project ID, Render read-only token, Gmail clientId/clientSecret/refreshToken/scope. 값은 저장소 예시에 쓰지 않는다. 검증·시작 시 필요한 경로만 기존 비밀 정책에 따라 읽는다.

오프라인 검증 명령: `npm run workspace:check`, `npm run typecheck`, 관련 Jest 묶음, `npm run gateway:build` 및 account-verification 패키징. 의존성 설치·Android 빌드·클라우드 실행을 포함하지 않는다.

## 공식 계약 근거

- [OpenAI 지출 한도와 적용 지연](https://developers.openai.com/api/docs/guides/spend-limits)
- [프로젝트 한도 API](https://developers.openai.com/api/reference/typescript/resources/admin/subresources/organization/subresources/projects/subresources/spend_limit)
- [공식 입력 토큰 계수](https://developers.openai.com/api/docs/guides/counting-tokens)
- [Terra 요금과 cache-write 상한](https://developers.openai.com/api/docs/models/gpt-5.6-terra), [Transcribe 분당 요금](https://developers.openai.com/api/docs/models/gpt-transcribe)
- [Gmail 전송 API](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/send)
- [Render service 조회](https://api-docs.render.com/reference/retrieve-service), [disk 조회](https://api-docs.render.com/reference/retrieve-disk)

API 존재·후보 합성 테스트와 실제 계정 권한·운영 설정 확인은 구분한다.

## 2026-11-15 과거 차단 시험 준비 기록 — 후속 성공 증거로 갱신됨

Render Shell에서 실제 Gateway 키의 프로젝트 귀속은 API 키 마스킹 정보의 유일 일치와, 프로젝트 헤더를 보내지 않은 `GET /v1/models` 응답의 프로젝트 헤더로 확인했다. 키 원문은 출력·저장하지 않았다. 프로젝트 한도 $20, 조직 한도 $15의 API 관측 상태는 모두 `inactive`다. 이 문자열을 비활성 설정 또는 실제 차단 성공으로 단정하지 않는다.

최초 당월 비용 조회는 HTTP 200과 $0 집계를 반환했지만, 05:52:47 UTC의 엄격한 후속 조회는 HTTP 429였다. 최신 비용은 UNKNOWN이며 이 429는 모델 호출이 아니라 비용 조회 응답이다. 자동 재시도, 한도 감액, 유료 요청을 실행하지 않았다.

`scripts/projectCapBlockTrial.cjs`는 실행 어댑터를 주입하는 시험기이며 단독 실행 명령이나 실제 앱 연결이 아니다. 신선한 공식 비용 1센트 이상, 검증된 앱 경로·시험 계정 권리·비개인 입력 증거가 있어야 감액한다. 앱 요청은 최대 1회, 정확한 `429 / project_spend_limit_exceeded`와 $20 원복 재조회가 모두 확인돼야 시험 성공이다. 원격 쓰기의 결과가 불확실하면 복구를 시도하더라도 성공 처리하지 않는다. 읽기 어댑터의 `project_id`는 검증된 고정 요청 URL에 바인딩한 값이어야 하며 다른 프로젝트 응답에 임의로 붙여서는 안 된다.

실제 시험 재개 순서는 비용 조회 정상화 → 로그인된 앱 잔여 횟수·경로 확인 → 집계가 1센트 미만이면 승인된 정상 요청 최대 1회 → 집계 반영 확인 → 1센트 감액·차단 요청 최대 1회·원복이다. 정상 요청 뒤에도 집계가 부족하면 비용을 소진하려고 반복하지 않는다. 이 절차는 실제 배포·공개 출시를 승인하지 않는다.

## 배포 패키지 사전검토와 읽기 전용 점검

현재 구현의 연결 대상은 `runAccountVerification`이다. 독립 `runGateway`에 admin key만 넣어도 이 예산 writer가 생기는 것은 아니다. 검토된 계정 서버 후보 패키지를 사용하고, 기존 Gateway의 유료 호출 가능 경로는 별도로 차단됐다는 운영 증거가 필요하다. 기존 Blueprint는 `bootstrap`/`mock` 예시이므로 그대로 적용하면 비용 통제 기능이 활성화되지 않는다. Blueprint 동기화나 새 서비스 생성은 이 점검에 포함하지 않는다.

| 항목 | 코드가 요구하는 연결 | 운영 증거 |
| --- | --- | --- |
| 실행 서비스 | `VERORY_VERIFICATION_PHASE=ai-approved`, `VERORY_BILLING_MODEL=credit-packs`, `VERORY_ACCOUNT_VERIFICATION_AUTHORIZED=1`; `RENDER_SERVICE_ID`와 `VERORY_VERIFICATION_TARGET_SERVICE_ID` 일치 | 실제 Account 배포 SHA·시작 명령 확인 필요 |
| 예산 활성화 | `VERORY_MANAGED_AI_BUDGET_ENABLED=1`, `VERORY_OPERATIONS_ENABLED=1`, 두 managed JSON | 기본값 비활성. 활성화 전 전체 runtime 설정 검증 필요 |
| 저장소 | 고정 `/var/data/verory-account-verification`; 예산 파일 `managed-ai-budget.sqlite`, 원장 `credit-packs.sqlite`, 운영 기록 `operations.sqlite` | `/var/data` 실제 영속 디스크 mount, 단일 인스턴스·worker 확인 필요 |
| OpenAI | `OPENAI_API_KEY`, **`OPENAI_COSTS_ADMIN_KEY`**, `OPENAI_COSTS_PROJECT_ID` | 세 값의 같은 운영 프로젝트 귀속·권한과 다른 앱 공유 여부 확인 필요. `COST` 단수 오타는 지원하지 않음 |
| 관리자 | `VERORY_OPERATIONS_OWNER_IDENTITY_SHA256`; `VERORY_OPERATIONS_ADMIN_IDENTITIES_SHA256_JSON`은 동일 hash 하나 | 지원 계정의 실제 서버 검증 UID 매핑 확인 필요 |
| 인프라 비용 | `RENDER_READONLY_API_TOKEN`, `VERORY_MANAGED_INFRASTRUCTURE_JSON` | 실제 Account/Gateway·디스크·DB 전체 목록과 유효 요금표 대조 필요 |
| 메일 | `VERORY_BUDGET_GMAIL_OAUTH_JSON`의 `clientId`, `clientSecret`, `refreshToken`, `scope` | scope는 `https://www.googleapis.com/auth/gmail.send`만 허용. 실제 수신 확인은 별도 |
| 기존 암호화·인증 | `GOOGLE_APPLICATION_CREDENTIALS`, `VERORY_PLAY_PUBLISHER_CREDENTIALS_FILE`, `VERORY_SUBSCRIPTION_KEY_FILE`, `VERORY_AI_RESULT_KEY_FILE`; reports 사용 시 `VERORY_AI_REPORT_KEY_FILE` | 기존 파일·키를 보존하며 값/본문을 로그·Git·앱에 넣지 않음 |

기존 `ai-approved` 실행에 필요한 auth·Play Integrity·RTDN·시간 제한 설정도 계속 적용된다. 위 표는 이를 대체하는 전체 환경 파일이 아니다. 비밀 설정을 `printenv`, `env`, `cat`으로 출력하지 않는다.

`node scripts/checkManagedBudgetDeployment.cjs`는 현재 프로세스의 환경값에서 **설정 연결의 존재·형식만** 읽고 고정된 점검 코드와 VERIFIED/FAILED/UNKNOWN을 출력한다. 인수 없는 이 모드는 파일·DB·네트워크·자식 프로세스에 접근하지 않으며 비밀값·경로·project ID·UID hash를 출력하지 않는다. 후보 서버를 시작하거나 공급자 한도를 바꾸지 않는다. 현재 Account 후보 패키지는 이 도구와 실제 runtime의 순수 parser를 함께 포함한다. 검토된 패키지 루트의 `node checkManagedBudgetDeployment.cjs --validate-runtime-config`는 고정 공개 JS 모듈을 읽어 같은 초기 설정 계약도 검사한다([정확한 범위](AI_BUDGET_CONFIG_PREFLIGHT.md)). 두 모드 모두 실제 권한, 영속성, 디코딩, DB 이행을 대신하지 않으며 `deployment=NOT_APPROVED` 및 exit 2를 유지한다.

합성 검증은 `node --test scripts/checkManagedBudgetDeployment.test.cjs`로 실행한다. 테스트는 실제 키나 DB를 사용하지 않는다.

## Linux FFmpeg 연결 조건

Windows에서 검증한 실행 파일을 Linux Render의 디코더 증거로 사용할 수 없다. 현재 서버 패키징은 FFmpeg를 자동 설치하거나 다운로드하지 않는다. 별도 검토된 **Linux x64 FFmpeg 바이너리**의 배포 출처·버전·SHA256과 포함 라이선스를 고정하고 실행 환경에서 해시·아키텍처·실행 권한을 확인해야 한다. SHA는 최초 다운로드에서 계산한 값만으로 독립 검증됐다고 표시하지 않는다.

- 후보 패키지 내 공개 도구 경로는 `/opt/render/project/src/tools/ffmpeg/ffmpeg`를 사용한다. 기존 시스템 바이너리를 별도 검증한 경우 `/usr/bin/ffmpeg` 또는 `/usr/local/bin/ffmpeg`도 읽기 전용 사전점검 대상으로 인정한다. 실제 runtime은 명시적 절대 경로와 SHA에 바인딩된다. 이 세 경로 외 배치는 별도 검토하며 원본을 자동 이동하거나 덮어쓰지 않는다.
- 파일은 symlink와 링크 경로가 없는 일반 실행 파일이어야 한다. 실행 파일의 정규 경로와 실제 경로가 동일해야 하며 최대 256 MiB다. 공유 라이브러리 의존성이 있으면 설치된 Linux 이미지에서 해당 버전·출처와 로딩을 추가 검증한다. 바이너리 hash만으로 동적 라이브러리까지 검증됐다고 주장하지 않는다.
- runtime의 자식 환경은 `{}`다. `PATH`·`LD_LIBRARY_PATH`나 애플리케이션 비밀값 상속 없이 실행할 수 있어야 한다. 신뢰된 바이너리를 준비해 **비개인 합성 M4A**로 같은 adapter를 시험하고 AAC 디코딩, 180초를 약간 넘는 원본 보존, 185초 경계 거부, 잘못된 컨테이너, timeout·과다 stderr를 검증한다.
- 입력 프로토콜은 `file,pipe`, demuxer는 `mov`, 출력은 PCM s16le WAV다. 자르기·길이 강제 제한·resample 옵션을 넣지 않는다. 디코딩 samples로 길이를 확인한 후 원본 M4A 그대로 AI에 전송한다. 최대 15초, 단일 native 실행, stdout 실시간 계수·stderr 16 KiB 경계를 유지한다.
- 임시 원본 사본은 새 private 디렉터리에만 만들며 완료/실패 때 해당 사본만 정리한다. 실제 사용자 원본·과거 증거·DB를 정리하지 않는다.

이 Linux 합성 실행 증거와 package SHA가 없으면 `FFMPEG_LINUX_SHA_AND_DECODE_VERIFIED=UNKNOWN`이며 배포 준비 완료가 아니다.

## 소유자 확인·기존 잔액 이행·복원 관문

소유자 hash는 **서버가 검증한** Firebase identity에서 `SHA256(JSON.stringify([issuer, subject]))`로 생성한다. issuer는 `https://securetoken.google.com/verory`, subject는 해당 계정의 UID다. `support.dksoft@gmail.com` 이메일과 UID가 같은 계정에 대응함을 권한 있는 읽기 전용 확인으로 입증하고 hash 하나만 설정한다. 이메일 문자열을 hash하거나 앱 입력 UID를 신뢰하지 않는다. 결과에는 `OWNER_MAPPING_VERIFIED` 여부만 남기고 원문 UID·토큰·자격증명을 남기지 않는다.

원장 이행은 **기존 백업의 격리 복원본**에서 먼저 검증한다. 첫 `kst-calendar-v1` 전환은 실행 시점의 다음 KST 월초여야 한다. 이미 이행된 DB는 저장된 `cutoverAtMs`와 동일한 값을 재사용한다. 매 재시작마다 다음 달로 바꾸면 정책 불일치로 중단된다. `VERORY_CREDIT_PACK_EXPIRED_LEGACY_MIGRATION`은 기존 이행 이력을 검토하기 전 임의로 켜지 않는다. 구매 출처 `unknown`을 `real`로 재분류하거나 과거 사용·예약·환불 부채를 초기화하지 않는다.

검증 전후에는 계정 수, 무료 사용 가능/예약, real/test/unknown별 구매 잔여/예약, 환불 부채, 완료·미정산 job 수, 구매 재지급 방지·삭제 기록 보존을 집계로 대조한다. 계정별 개인정보나 purchase token을 보고하지 않는다. 테스트 구매는 시험 예산과 가정상 한도 계산만 검증하며 실제 구매 liability를 높이지 않는다.

기존 `deploy/gateway/backup.cjs`는 한 개 Gateway DB의 백업 도구다. **Account 전체·managed 예산 백업의 증거가 아니다.** 다음 묶음의 동일 시점 복구를 입증하기 전에는 후보를 운영 원장에 연결하지 않는다.

1. 대상 Account/Gateway의 모든 writer·예산 sync·예약 실행을 중단하고 미정산 상태를 기록한다. 활성 DB의 `.sqlite` 파일만 복사하거나 WAL을 빠뜨리는 방식은 금지한다. 대상 root의 실제 저장소 목록을 사전 확인한다.
2. 계정/참여/무료·유료 원장, 구독/결제/환불, AI 결과·정산, 삭제·복구/재지급 방지, `managed-ai-budget.sqlite`, `operations.sqlite`, Gateway store를 일관된 시점으로 암호화 백업한다. 활성화한 선택 저장소도 목록에 포함한다. 기존 암호화 키와 복호화 가능성은 별도 보안 보관 절차로 보존하고 평문 키를 백업 manifest나 Git에 넣지 않는다.
3. 승인된 독립 보관 위치·책임자·접근권한·복원 유효성을 확인하고 SHA/파일 수/시점·writer 정지 영수증만 공개 보고한다. 실제 DB/키 접근 또는 복사 승인이 없다면 실행하지 않고 UNKNOWN으로 남긴다.
4. 외부 호출 차단된 격리 환경에 복원한다. 스키마·무결성·원장 집계·중복 요청·이전 결과 복구를 검사하며 실결제/AI를 호출하지 않는다. 새 빈 DB를 만들어 성공한 것으로 대신하지 않는다.
5. 복원/재시작 후 예산은 반드시 HOLD이며, 외부 청구 조회와 현재 원장을 대조하기 전 수동 재개도 하지 않는다. 오래된 백업이 공급자에 이미 청구된 비용을 없애지 않는다. 불명확한 요청은 재호출하거나 예약을 임의 해제하지 않는다.

## 공급자 소액 차단 시험과 후보 배포 순서

프로젝트 한도 `20.00 → 20.01 → 20.00 USD` 왕복 성공은 설정 API 시험이다. 실제 AI 요청 거부를 증명하지 않는다. `inactive` 등의 공급자 enforcement 상태는 현재 공식 계약에 따라 표시하고, 이 문자열만으로 사용자 대시보드의 hard-limit 설정을 추정하지 않는다.

2026-11-15 읽기 전용 Render Shell 확인에서는 프로젝트 한도 **2,000 cents**, 조직 한도 **1,500 cents**가 각각 HTTP 200/`inactive`로 반환됐고, 해당 프로젝트 UTC 월 비용은 **0 USD, has_more=false**였다. 이는 조회 당시의 공급자 비용 집계이며 미반영 실시간 청구까지 0임을 입증하지 않는다. Gateway에는 inference key가 존재했지만 `OPENAI_COSTS_PROJECT_ID`가 없고 managed 기능이 비활성이었다. 후속 GET에서는 프로젝트 API key metadata의 마스킹 값과 inference key가 유일하게 일치했고, project 요청 header 없이 호출한 `/v1/models` 응답의 `openai-project`도 예상 프로젝트와 일치했다. 키 원문·마스킹 문자열·사용자명은 보고하지 않았다. 이 관찰은 설정 변경이나 모델 실행을 포함하지 않는다.

이를 재현할 도구는 `node scripts/readOpenAiBudgetPreflight.cjs --service '<승인된 서비스 ID>' --project '<예상 프로젝트 ID>'`다. 실제 조회 승인이 있는 Render Shell에서만 실행한다. import 때 네트워크를 호출하지 않으며, 명시한 service ID와 현재 `RENDER_SERVICE_ID`, 존재하는 project 환경값의 일치를 먼저 검사한다. 키는 환경에서 메모리로만 사용한다. 프로젝트/프로젝트 한도/조직 한도/UTC 월 비용/마스킹 key metadata/`models`의 **6 GET**을 각각 한 번 호출하며, origin 고정·응답 1 MiB·요청 8초·리디렉션/재시도 없음 경계를 적용한다. 비용 bucket/results나 USD/project 필드가 없거나 틀리고, 결과가 페이지 분할됐으면 0으로 간주하지 않고 UNKNOWN을 출력한다. 모든 요청은 GET이며 `/models`는 inference 실행이 아니다. 출력은 고정 상태·HTTP·request ID·건수·금액뿐이고, `hardLimitBlockingProven=false`를 유지한다. 도구의 합성 시험은 `node --test scripts/readOpenAiBudgetPreflight.test.cjs`다.

조직 설정 15 USD가 프로젝트 설정 20 USD보다 작으므로, 자동 예산 정책과 상위 조직 한도는 운영자가 함께 검토해야 한다. 조직 한도는 공유 프로젝트의 총비용에도 관계되므로 한 앱에서 남은 여력을 보장하지 못한다. 후보 코드가 조직 한도를 자동으로 올리거나 완화해서는 안 된다. 현재 조직 한도 내에서 정책을 축소할지, 소유자가 별도로 조직 한도를 변경할지 명시적으로 결정한 뒤 운영 활성화한다. 이 선택은 단순 조회나 프로젝트 왕복 시험 성공으로 대체하지 않는다.

후보는 시작·재시작 시 HOLD이며 자동 동기화도 비활성이다. 소유자의 명시적 재개가 성공한 뒤에만 60초 주기가 동작한다. 정책/시험/동기화는 하나의 직렬 경로를 사용한다. 긴급 중단은 공급자 요청 종료를 기다리지 않고 새 AI를 먼저 차단한다. 쓰기 결과가 불명확하면 영속 동기화 상태를 `uncertain`으로 남기고 자동 재시도하지 않는다. 외부 Console 한도가 마지막 적용 영수증과 달라지면 덮어쓰지 않는다. 복구는 실제 공급자·원장 대사 후 별도 검토해야 한다.

시험 영수증에는 프로젝트 일치, 원래 한도·hard-limit 설정, 임시 한도, 요청 시각·HTTP·허용된 오류 코드, 신규 사용자 이용권 차감 여부, 최종 원복 재조회만 남긴다. 원문 provider 응답·녹음·토큰을 저장하지 않는다. 첫 요청이 정상 처리될 수 있는 적용 지연을 고려하고 승인된 호출·비용·시간 범위를 넘는 반복 시험은 하지 않는다. 요청 거부 후 서버 원장에서 이용권 이중 차감·재전송·복구 중 추가 AI 호출이 없는지도 별도로 확인해야 한다.

최소 다음 순서는 **검토된 Account 패키지/Linux 디코더·필수 설정 준비 → 격리 복원 이행·초기 비용 대사 → 배포 승인 검토 → 시작 HOLD 확인·수동 재개 → 내부 앱/Play 시험 구매와 별도 소액 예산에서 실제 한도 증감 검증**이다. 실제 공급자 차단·원복 시험은 완료되어 반복하지 않는다. 초기 공식 비용이 새 managed DB의 보수적 집계보다 크면 현 후보는 재개를 거부한다. 위 2026-11-16 절의 두 단계 대사 포트는 구현·합성 검증됐지만 실제 소유자 인증·운영 승인 연결과 원장 대사는 미완료다. 비용을 0으로 가정하거나 DB를 지워 우회해서는 안 된다. 실제 배포·개인정보 DB 접근·메일 발송·기기 설치는 각각 기존 승인 범위 안에서만 실행한다. 이 문서는 새로운 유료 서비스·자동 배포·Play 공개를 승인하지 않는다.
