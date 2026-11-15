# AI-BUDGET-AUTO-01 — 실제 공급자 차단 및 자동 연결 후보 REVIEW

2026-11-15 KST. **PROVIDER_SPEND_LIMIT_BLOCK_VERIFIED / REVIEW**. 승인된 단일 요청이 **HTTP 429 / project_spend_limit_exceeded**로 실제 거절됐다. 한도와 기존 경고는 모두 $20로 복원됐고 별도 조회로 확인했다. 자동 한도·관리자 디스크 표시 후보와 서버 패키지도 검증했다. 운영 배포는 하지 않았다. **PUBLIC_COST_CLOSURE=false / PRODUCTION_NO_GO** 유지.

## 실제 시험과 복원

| 항목 | 관측 결과 |
|---|---|
| 대상 | 기존 just-speak 프로젝트, Render just-speak-beta-gateway의 승인된 Shell. 기존 운영 키 사용 승인 재사용 |
| 승인 | 사용자 직접 공급자 시험, 총 $1, 경고·한도 감액 후 복원, 감액 재시도 횟수 제한 해제, “남은걸 진행하자”. 이 승인을 배포·결제·추가 모델 호출 승인으로 확장하지 않음 |
| 선행 읽기 검사 | 18:11 KST, 6 GET 중 Costs API가 429. **모델/한도/경고 쓰기 모두0**인 상태로 중단. 해당 429를 모델 차단 증거로 사용하지 않음 |
| 안전한 대체 조건 | Costs 조회를 반복하지 않고 UNKNOWN 유지. 프로젝트·키 귀속·한도 5 GET 확인 후, 실제 $0.01 cap의 **enforcing** 관측이 있어야 단일 요청을 허용하는 명시적 계약 추가. 값·시각·지출 추정치를 꾸며내지 않음 |
| 실행 순서 | 기존 경고 $20→$0.01, cap $20→$0.01, 현재 차단 상태 확인, Responses 요청1회, cap→$20, 경고→$20 |
| 실제 거부 | **429 / project_spend_limit_exceeded**, request ID `req_5dc3f29d947b42f0afe42b51836cee7c` |
| 실행 종료 | **18:35:19.489 KST**, 외부 순차 시험 11,512ms / 내부 cap·요청 시험 5,889ms |
| 독립 복원 확인 | **18:37:18.831 KST**, GET2회: cap·경고 각각2000센트, 기존 알림 채널 동일, claim 결속 동일. `BLOCK_AND_RESTORATION_INDEPENDENTLY_VERIFIED` |
| 호출 수 | 이번 정상0·차단1, 누적 정상1·차단1. 성공 후 추가 모델 호출0 |
| 비용 | 이번 요청의 usage=null, 공식 청구액 **UNKNOWN**. 보수적 누적 예약상한 $0.333824는 $1 이내이며 실제 청구액이 아님 |

요청은 비개인 고정 입력73bytes, 출력128 token 상한, store/stream/tools 비활성인 기존 승인 모델이었다. 정상 AI 호출이나 추가 warm-up을 보내지 않았다. 공개 스크립트는 새 private 임시 경로에만 두고 소유자·모드·링크·크기·해시를 검증했다. 실행 전 전역 단일 차단 요청 claim 및 내부 claim을 배타적으로 생성하고 fsync했으며, 서로 다른 driver를 사용해도 같은 승인 요청을 중복 소비하지 못하도록 했다. 기존 claim·실패 기록을 덮어쓰지 않았다.

키는 해당 서버의 기존 환경변수에서 프로세스 메모리로만 사용했다. 키 원문·경고 수신자·제목·사용자 데이터는 출력/저장/커밋하지 않았다. 원격 임시 기록은 인스턴스 교체 뒤 영속성을 보장하지 않으므로 해시가 일치하는 비식별 영수증을 아래 Git 증거로 보존한다. 기존 알림 수신자는 변경하지 않았다. 공급자 자동 알림 가능성은 승인됐지만 실제 메일 수신은 UNKNOWN이다.

## 증거와 실행 회계

- [실제 요청 영수증](RELEASE-004-AI-BUDGET-AUTO-01-PROVIDER-BLOCK-RECEIPT.json): **7,111bytes**, SHA256 `7606d03fb0473f5b70e32e98035f9ab84cf08bc046cac045e3ba002d80561bfb`.
- [독립 사후 조회](RELEASE-004-AI-BUDGET-AUTO-01-PROVIDER-BLOCK-POST-RECEIPT.json): **1,083bytes**, SHA256 `2a473be6a359caadfa212f7fc9a3e8ca515882d49a7a0658bebed94369f9679f`.
- [사전 검사·시험·패키지 집계](RELEASE-004-AI-BUDGET-AUTO-01-PROVIDER-BLOCK-EVIDENCE.json). 원본 영수증의 별도 읽기 검토에서 서로 일치하며 민감한 값·개인 절대경로가 없음을 확인했다.
- 실제 시험 source **`7f9c77aad9913c3669baffaaf086fb9397b4bb2f`**, 신규 단일 요청 wrapper 기반 **`7c905c3ee49a08c365b5a7d488900481f2a56b63`**. 최종 운영 후보 **`2c018b38a73e8bf2daaeb0cd019d9e022f141583`**의 후속 runtime 변경까지 실제 운영 시험했다고 표현하지 않는다.
- 실제 driver SHA256 `1d5a36532d65cd942b64243088868a79b6f992afaa5ee7aa78bde35acd197777`, trial ID `d5c7edc5d4f674e57a0fe57ca3d631db`. 공개 모듈3개 SHA는 최종 후보에서도 동일하다.
- 이번 총 **HTTP33 = GET28 + POST5**: 선행 사전6, 성공 경로 사전5, 외부 wrapper13, 내부 cap/모델7, 사후2. HTTP200 31개 + HTTP429 2개(Costs1, 실제 차단1). request ID33개는 모두 고유하다. 별도 Render 관리 조회5회는 이 OpenAI 회계에 포함하지 않는다.
- 이번 cap 감액1/복원1, alert 감액1/복원1, 모델POST1. 이전 실패 포함 누적 cap 감액 시도5/복원2, alert 감액2/복원2. 이전 실패·정상 호출·예약 상한을 초기화하지 않았다.
- cap $20의 `inactive` → $0.01의 `enforcing` → $20 복원의 `inactive`는 **현재 요청 차단 상태** 변화다. `inactive` 하나만으로 설정된 hard limit이 꺼졌다고 판단하지 않는다.

[공식 프로젝트 한도 조회 계약](https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/projects/subresources/spend_limit/methods/retrieve), [조직 한도 조회 계약](https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/spend_limit/methods/retrieve), [공급자 지출 한도와 반영 지연](https://developers.openai.com/api/docs/guides/spend-limits)을 확인했다. 이번 실제429는 프로젝트 한도 거부를 입증하지만, 모든 동시 요청에 대한 즉시·정확한 총지출 상한을 입증하지 않는다. 서버 예약·동시성·HOLD 보호는 유지한다.

## 후보 코드에서 완료한 변경

후보 브랜치 **codex/ai-budget-auto-01**, 최종 SHA **2c018b38a73e8bf2daaeb0cd019d9e022f141583**, 일반 push 후 원격 일치 확인.

1. **설정된 hard limit과 현재 차단 상태 분리.** 고정된 공식 GET 경로, USD/month/정수 금액, 대상 프로젝트, freshness·UTC month 등을 검증한 내부 타입으로만 설정 증거를 구성한다. 임의 inactive 응답 또는 POST 성공만으로 예산 증거를 만들지 않는다. 실제 GET readback과 조직 한도 상한도 유지한다.
2. **기존 경고와 cap의 안전한 순서.** 선택적 `capLinkedAlertId`로 지정한 기존 경고 하나만 사용한다. 감액은 경고→cap, 증액은 cap→경고. 기존 채널·제목을 보존하며 새 수신자·자동 탐색·삭제는 없다. 확정된 실패만 안전한 역순 복원 대상이며, 결과 불명·동시 변경·복원 실패면 후속 쓰기를 차단한다.
3. **설정 계약 일치.** runtime과 배포 사전검사 양쪽에서 선택적 필드를 동일하게 검증한다. 전체 동기화 7초 제한을 유지하므로 느린 실제 네트워크에서 HOLD에 들어갈 수 있다. 실제 지연·운영자 복구는 후속 운영 검증 대상이다.
4. **관리자 화면 디스크 지표 연결.** 기존 Render 수집 지표를 snapshot→엄격한 v2 파서→관리자 UI에 연결했다. 연결 저장공간 합계·90% 화면 경고, 실제0과 미수집/만료 UNKNOWN을 구분한다. DB 파일만의 용량이라고 표시하지 않는다. API키·개인 경로·서버 식별자를 앱에 노출하지 않는다. 새 메일 발송·CPU/오류율 수집 기능은 추가하지 않았다.
5. **기존 제품 정책 유지.** KST 월 무료3회, 구매 이용권 기한 없음, 실제 구매/테스트 출처 분리, UI180초·실제185초 이내 원본 허용·잘라내기 없음. 기존 원장·비용 예약·중복 방지·복구 HOLD guard를 유지한다. 같은 UTC 월의 공급자 한도는 이미 발생한 비용을 보호하기 위해 보수적 최고값을 유지하므로 사용/환불 직후 즉시 내려간다고 약속하지 않는다.

주요 변경 파일은 `src/server/admin/budgetConnections.ts`, `src/server/accounts/managedAiBudget.ts`, `managedBudgetRuntime.ts`, `src/server/admin/infrastructureMonitor.ts`, `src/config/adminMonitor.ts`, `src/features/settings/AdminMonitorSection.tsx`, `scripts/checkManagedBudgetDeployment.cjs`와 대응 시험이다. 단일 실제 요청 도구는 `scripts/providerSpendLimitBlockTrial.cjs`, `providerCapDirectTrial.cjs`, `readOpenAiBudgetPreflight.cjs`이다. 새 UI는 현재 설치된 v88에 포함되지 않는다. 동결 v88 원본과 기존 AAB는 변경하지 않았다.

## 검증과 패키지

| 검증 | 최종 결과 |
|---|---|
| 공급자 시험 도구 Jest | 4 suites / **153 PASS, 0 FAIL** |
| 예산·관리자·보안 통합 Jest | 12 suites / **179 PASS, 0 FAIL** |
| preflight Node 시험 | **15 PASS, 0 FAIL** |
| 배포 설정 Node 시험 | **10 PASS, 0 FAIL** |
| 합계 | 중복 재실행 제외 **357 PASS, 0 FAIL** |
| TypeScript | `node node_modules/typescript/bin/tsc --noEmit` exit0 |
| 기준 workspace | canonical `npm run workspace:check` PASS, 1.1.9(88)·release82 계보 유지. 격리 후보를 canonical이라고 위장하지 않음 |
| 기타 | driver 구문·최종 diff·비밀 패턴 검사 통과 |

첫 통합 시험은 localhost EACCES로147통과18실패했다. 허용된 로컬 소켓 환경에서 다시 실행해 통과했다. 중간 한 실행은 최종 JSON 없이 exit1로 종료돼 원인 UNKNOWN·집계 제외로 보존했다. 그 뒤 최종12 suites/179 PASS JSON을 확보했다. 이전123/137개 및 중간165개 통과를 이번357개에 중복 합산하지 않는다.

재현 명령은 `node node_modules/jest/bin/jest.js --runInBand --no-cache --testMatch`에 공급자4개 시험 또는 `budgetConnections`, `*managed*`, `adminDiskObservation`, `adminMonitor*`, `infrastructureMonitor`, `admin*Routes` 시험 경로를 지정한다. 원본 결과 JSON과 SHA는 집계에 기록했다. Node 시험은 `node --test scripts/readOpenAiBudgetPreflight.test.cjs`, `node --test scripts/checkManagedBudgetDeployment.test.cjs`다.

동일 source SHA에서 **오프라인 서버 패키지2개**를 만들고 각 `check.cjs`를 Node24.15.0으로 실행해 `artifact_runtime_ok` 확인했다. Android/Gradle 빌드나 Render 배포가 아니다. 운영 DB 없이 로컬 런타임만 검증한다.

| 패키지 | 파일/bytes | manifest SHA256 = artifact ID |
|---|---|---|
| account-verification | 177 / 1,692,687 | `cf0e816d2229101bfceb3821c7a2c924ee546e64cf1a34722cff8f5fced6c5e8` |
| beta-gateway | 176 / 1,679,949 | `ac0ae7bc4b6e177733c8cc5009df0e89e65fc9e44461157515c5fff4536d9581` |

명령은 `node scripts/buildBetaGateway.cjs --profile account-verification`, `node scripts/buildBetaGateway.cjs`, 이후 각각 `node dist/<profile>/<artifact-id>/check.cjs`. 기존 패키지를 덮어쓰지 않았다. `checkManagedBudgetDeployment.cjs`는 설정의 존재·형식만 확인하며 정상 형식이어도 **NOT_APPROVED / exit2**다. 실제 mount·owner·복구 검증을 대체하지 않는다.

## 실제 Render 상태 — 읽기 전용 확인

18:42:14~18:42:41 KST, 사용자가 승인한 워크스페이스의 지정 서비스2개와 배포만 조회했다. 환경변수 값·로그·DB·키·다른 앱 목록은 조회하지 않았다.

| 항목 | Account | Gateway |
|---|---|---|
| 서비스 | just-speak-account-verification | just-speak-beta-gateway |
| 현재 live SHA | `4e1b54c6ebf53bd7ef6f347be3e65441c829563e` | `2c7e5c970cdf95a587178ed988dee1d6b2ada609` |
| 브랜치 | codex/account-verification-20261017 | release/live-baseline-20261011 |
| 인스턴스 | 1 | 1 |
| 자동 배포 | off | off |
| 계획/지역 | 0.5c-512mb / Singapore | 0.5c-512mb / Singapore |
| 연결 디스크 설정 | /var/data, 1GB | /var/data, 1GB |
| 실행 진입 | app/src/server/runAccountVerification.js | 선택된 패키지의 app/src/server/runGateway.js |

[Account 실제 배포](https://dashboard.render.com/web/srv-db9j7ndg1s2s738ts8mg/deploys/dep-dbfu8uh42hec73d11e2g), [Gateway 실제 배포](https://dashboard.render.com/web/srv-dapr62s9v7es739l8ejg/deploys/dep-dbsi66mk1f9s739c2tbg). 후보2c018b3은 운영에 없다. Account build command는 **기존4e1b54c 전체 SHA와 HEAD가 동일해야 진행하는 pin**을 사용한다. 후속 배포는 검토된 패키지 커밋/브랜치와 이 pin 변경을 함께 명시해야 한다. 소스 SHA2c018b3을 패키지 커밋 SHA로 오인하면 안 된다.

API의 디스크 연결 설정은 런타임 mount·DB/WAL 영속성 검증이 아니다. 서비스별 인스턴스1개만 확인했으며 별도 worker/cron·프로세스·autoscaling은 확인하지 않았다. **전체 시스템 단일 writer, Gateway 유료 AI OFF, owner UID, FFmpeg와 알림 실수신은 UNKNOWN**이다.

## 남은 최우선 P0와 최소 후속 범위

최우선 P0는 **검증된 비용 통제 후보가 아직 운영 Account에 연결되지 않았고 Gateway의 독립 유료 호출 OFF가 미확인인 점**이다. 실제 공급자 차단을 다시 시험하는 것이 다음 우선순위가 아니다.

1. **배포 전 읽기 전용 관문:** Account/Gateway의 비밀값 없는 설정 검사, 실제 mount·원장 위치·단일 writer, 지원 이메일의 서버 검증 UID hash 하나, Linux FFmpeg 공식 출처/SHA·185초 허용 디코딩, 읽기 전용 비용/Render 권한, send-only 알림 연결을 확인한다. 프로젝트 $20보다 낮은 조직 $15 및 공유 조직 잔여액 UNKNOWN도 대사한다. 조직 한도를 임의로 올리지 않는다. Costs API429 원인을 별도로 확인하며 실측 청구를 추정치로 대체하지 않는다.
2. **운영 변경 승인을 받을 정확한 묶음:** 위 증거와 독립 암호화 백업 위치·책임자·writer 중단 시간·복원 검증이 확보된 뒤, 검토된 Account 패키지/커밋과 build SHA pin 갱신, Gateway 독립 AI OFF, 정확한 cap/기존 alert ID·금액, 지원 계정 시험 알림1회 및 rollback 순서를 묶는다. 기동 HOLD 상태에서도 자동 cap 동기화/메일 시도가 발생할 수 있으므로 이 부수 효과까지 명시한다. 아직 미확정된 값에 대한 포괄적 배포 승인을 요청하지 않는다.
3. **배포 후 제한 검증:** 기동 HOLD·예약/중복/실패/재시작·디스크 보존·수동 재개·실제 비용 대사, 가입자/유료 이용권 변화와 한도/UI 표시를 확인한다. 유료 AI 재호출·실결제·Play는 자동 포함하지 않는다. 기존 v88 실사용·결제 E2E는 사용자 예정 내부 테스트로 유지한다. 관리자 앱 UI를 기기에 전달하려면 후속 후보 앱 배포가 별도로 필요하다.

## 보존 및 종료

기존 보고·실패·claim·사용자 자료 보존. 신규 시험 증거12파일465,815bytes 및 서버 패키지353파일3,372,636bytes는 C등급 REVIEW 증거로 유지한다. 같은 범위 이전 측정이 없어 증가량은 UNKNOWN이며 전체 디스크 사용량과 혼동하지 않는다. 변경 영역 metadata만 확인, 삭제0·전체 스캔0. canonical의 기존 미추적 초안3개와 후보 첨부물은 stage하지 않는다.

승인된 cap/경고 API 변경 외 운영 배포·DB·기기·실결제·Android 빌드·Play·키 교체·기존 자료 삭제는 모두0. 공급자 시험 성공을 앱 이용권 E2E·모든 비용 통제·출시 PASS로 확대하지 않는다. **REVIEW**, ChatGPT 검토 대기. TASK026/028·Track B HOLD, 다음 TASK 자동 발행/시작0.
