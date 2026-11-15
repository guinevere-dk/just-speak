# AI 예산 자동 조정 후보 운영 절차

이 문서는 2026-11-15 사용자가 승인한 구현 계획의 운영 연결 절차다. 후보 코드는 기본 비활성이며, 이 문서 작성은 실제 배포·한도 변경·메일 발송·AI 호출 승인이 아니다. PUBLIC 출시 차단은 별도로 유지한다.

## 제품 정책

- 화면 녹음 제한은 180초 자동 종료다. 서버는 완전한 AAC 디코딩 결과가 **185초 이하**인 원본 M4A를 그대로 사용한다. 자르기·재인코딩·사용자 원본 삭제는 하지 않는다. 실제 디코딩이 실패하거나 185초를 넘으면 AI 전송과 이용권 예약 전에 거절한다.
- 무료 3회는 **한국 시간 매월 1일 00:00**에 갱신한다. 첫 전환 시 다음 월초를 명시한다. 기존 무료 잔여분은 기존 만료일까지 한 번 보존하며, 새 월의 3회와 일시적으로 겹칠 수 있다. 이후 월간 무료분은 이월하지 않는다.
- 검증된 5·15·30회권은 만료시키지 않는다. 기존 유료 잔액, 예약, 환불 부채, 작업 ID, 결과 복구와 삭제 증거를 보존한다. 월총33 구독을 판매 활성화하지 않는다.
- 무료를 우선 소비한다. 무료 예산이 부족하다는 이유로 자동으로 유료 이용권을 차감하지 않는다.

## 돈의 단위와 계산

서버 내부 값은 정수 USD micro($1=1,000,000)다. 환율은 `fxKrwPerUsdMicros`이며 1 USD당 KRW를 1,000,000배한 정수다. 단가와 환율에는 유효기간이 필요하다. 기간 종료·손상·미설정 때 이전 값을 추정해 계속하지 않는다.

초기 무료 한도는 **월 200,000원**, 여유분 **25% 포함**으로 제안된 값을 사용한다. 운영 JSON에 명시해야 하며 자동 기본값으로 운영을 활성화하지 않는다. 기본 요청 상한은 전체 입력 32,768 token, 출력 1,200 token, 디코딩 음성 185초다. 가격은 실행 시 승인된 공식 단가를 별도로 바인딩한다.

`한 작업 최대비용 = ceil(185초 × ASR 분당단가 / 60) + ceil(32768 × 입력단가 × 1.25 / 1M) + ceil(1200 × 출력단가 / 1M)`

짧은 음성도 비용은 185초 상한으로 보수적으로 예약한다. Terra 입력에는 공식 cache-write 1.25배 가능성을 포함하며 cache-hit 할인은 선반영하지 않는다. 여유분 25%는 이 요청 상한 위에 별도로 적용한다.

- 가입자 수는 Firebase 전체 사용자 수를 추측하지 않고 서버 이용권 원장의 등록 계정과 실제 사용 가능한 잔액을 사용한다. AI 실행은 기존 계정·참여·권한 검사를 모두 통과해야 한다.
- 실제 구매로 확인된 잔여 이용권의 처리 비용을 확보한다. 매출액을 AI 지출 권한으로 간주하지 않는다.
- 이미 확보한 진행 중 작업의 단계 비용은 해당 예약이 동일 pool로 살아 있는 경우에만 남은 작업 비용에서 차감한다. 완료·실패 시 기록한 비용 상한 자체를 지우거나 환급하지 않는다.
- OpenAI UTC 월과 무료 횟수 KST 월은 다르다. 자동 동기화는 같은 UTC 월에 적용한 최고 한도를 유지하고 다음 UTC 월에 잔여 권리로 재계산한다. 관리자가 무료 예산 또는 안전 여유를 명시적으로 낮추면 같은 달에도 한도를 재계산한다. 새 한도에는 당월 사용·예약 비용과 남은 실제 구매 권리에 필요한 예산이 포함된다. 적용은 공급자 재조회로 확인하며 AI 재개는 별도 조작이다.
- 일 지출 상한과 동시 요청 수는 별도 명시 정책이다. 새 무료 이용 계정은 첫 사용 기준 한 시간 최대 20개로 제한한다. 기존 계정 재호출과 검증된 유료 권리에는 이 신규 무료 속도 제한을 적용하지 않는다. 모든 호출에는 공통 비용 상한이 적용된다.
- 서버 추정 비용은 실제 청구액이 아니다. 성공도 예약한 최대 비용을 보수적으로 유지하며, 실패·타임아웃은 비용 불확실 상태와 HOLD로 남긴다. 공식 비용 조회값과 화면에서 구분한다.

## 테스트 구매와 과거 구매

새 구매의 `purchaseOrigin`은 Play의 검증 응답에서만 `real` 또는 `test`로 기록한다. 클라이언트 필드는 사용하지 않는다. 이전 계약에 출처가 없으면 `unknown`으로 보존한다.

테스트 구매로 실제 구매 예산을 자동 증액하지 않는다. `trialMonthlyBudgetKrw`는 무료 월 한도 안에 포함된 고정 시험 예산이며 기본 예시는 0이다. 시험 예산을 정했다면 무료 사용자 처리 예산과 합한 총액이 200,000원을 넘지 않도록 나눈다. 기존 출처 미확인 구매는 원장을 덮어쓰지 않고 재검증 절차가 필요하다. 실제 지급 횟수와 예산에 반영 가능한 잔액은 서로 다른 값이다.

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
- 변경: 무료 예산·여유율, 즉시 AI 중단, 수동 재개. 5분 이내 재인증, 현재 계정 권한 재검사, revision 비교와 중복 changeId 방어가 필요하다.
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

`VERORY_MANAGED_AI_BUDGET_JSON`: `policy`(freeMonthlyBudgetKrw, safetyBufferBps, dailyLimitMicros, maxConcurrent), `tariff`(validFromMs, validUntilMs, fxKrwPerUsdMicros, inputMicrosPerMillion, outputMicrosPerMillion, asrMicrosPerMinute), `cutoverAtMs`, `trialMonthlyBudgetKrw`, `ffmpeg`(executablePath, executableSha256).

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
