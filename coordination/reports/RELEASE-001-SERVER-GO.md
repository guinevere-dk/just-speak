# RELEASE-001 — live 서버·API 계약·운영 출시 게이트

- 작성: 2026-11-03 KST, Codex. 상태 **REVIEW / PRODUCTION NO_GO — 공개 readiness PASS, 핵심 거래·AI·삭제·복구 P0 미완료**.
- 지시서: [RELEASE-001](../tasks/RELEASE-001.md). 기준선: [BASELINE](RELEASE-001-BASELINE-20261103.md).
- 감사 작업 HEAD: `25ff694ea7a274913bb83ad127ddabd3dbbb1ddc`, `codex/isolated-learning-transfer`, 앱 1.1.9(88). `npm run workspace:check` PASS.
- 근거를 **이번 live 읽기**, **Git 정적 분석**, **과거 기록**, **UNKNOWN**으로 구분한다. 현재 고객 상태나 운영 장애 발생 여부를 코드만으로 추정하지 않는다.
- 원시 로그·운영 DB·고객 녹음·키·환경변수 값·Firebase/Publisher 인증 API 조회 0. 배포·설정 변경·실구매·환불·유료 AI·서명·CI·빌드·다운로드·삭제 0. 이 문서의 정적 감사 담당자는 테스트를 실행하지 않았다. RELEASE-001 전체 합성 테스트 결과는 RESULT 보고서에서 별도 집계한다.

## 1. 이번 Render 읽기와 공개 readiness

아래 원격 관측은 주 작업자의 연결된 Render 읽기 및 공개 GET 결과를 전달받아 반영했다. 서비스 메타데이터 조회에서 원래 서비스/배포 SHA가 유지되고, 자동배포 OFF, preview OFF, `/readiness` health-check 경로, 인스턴스 1개·영속 disk 1GB임을 확인했다. 설정은 변경하지 않았다.

| 항목 | account-verification | beta-gateway |
|---|---|---|
| 서비스 ID | `srv-db9j7ndg1s2s738ts8mg` | `srv-dapr62s9v7es739l8ejg` |
| live 배포 ID | `dep-dbfu8uh42hec73d11e2g` | `dep-db6bvdajnfac73d753o0` |
| live commit | `4e1b54c6ebf53bd7ef6f347be3e65441c829563e` | `2c7e5c970cdf95a587178ed988dee1d6b2ada609` |
| 공개 GET 시각 UTC | 2026-11-03 13:16:22.860Z | 2026-11-03 13:16:23.372Z |
| `/readiness` 결과 | HTTP 200, `{"status":"ready"}` | HTTP 200, `{"status":"ready"}` |
| CPU 반환 범위 | 0.000367–0.000435 | 0.000263–0.000269 |
| 메모리 반환 범위(bytes) | 96,198,660–96,718,850 | 67,457,020–67,723,260 |
| memory limit 반환값(bytes) | 536,870,900 | 536,870,900 |
| instance count | 1 | 1 |

메트릭 요청 구간은 2026-11-03 12:00–13:10Z, resolution 600초, CPU/메모리/instance 8표본이다. HTTP 반환 series에는 200/404 label이 있으나 **반환값은 모두 0**이고 마지막 표본은 account 12:40Z, gateway 12:50Z였다. 이를 정상 API 성공 건수, 전체 HTTP 요청량, 오류율 0%, 결제·AI 성공 증거로 바꾸지 않는다. 최신 전체 오류율·원인·알림 전달 상태는 UNKNOWN이다.

공개 endpoint: [account readiness](https://just-speak-account-verification.onrender.com/readiness), [gateway readiness](https://just-speak-beta-gateway.onrender.com/readiness). 소스상 provider·결제 호출을 만들지 않는 경로임을 먼저 확인했다. `6065f6f:src/server/gatewayServer.ts:77–78,103` 및 `2c7e5c9:src/server/gatewayServer.ts:43–44,63`은 구성·key 존재 여부·store readiness를 확인한다. `betaStore.ts`의 account source 61–67행/gateway source 60–66행은 DB open과 세 테이블의 `SELECT 1 ... LIMIT 1`만 확인하며 내용·개인정보를 반환하지 않는다.

**readiness PASS의 한계:** account/credit/result 저장소 전체 무결성, Firebase revocation 권한, Publisher·RTDN, 실제 모델 가용성/비용, 고객 구매·AI 결과, 독립 백업·복원을 검사하지 않는다. `/health`는 더 약한 liveness 응답이다. account wrapper는 정확한 `/readiness`만 공개하며 `/api/v1/readiness` alias는 허용 목록에 없다. Render의 일반 배포 및 health-check 의미는 [Deploys](https://render.com/docs/deploys), [Health checks](https://render.com/docs/health-checks)를 참고하되 이 문서의 운영 성공 판단은 위 실제 관측 범위에 한정한다.

## 2. 앱·서버 소스 계보와 정적 API 계약

account live `4e1b54c6`는 제품 소스 트리가 아니라 `app/src/**.js`를 담은 컴파일 산출물이다. 그 `artifact.json:4` 및 [Node 보안 배포 기록](../../docs/releases/node-security-20261027.json)의 deploymentCommit/sourceRevision은 **제품 소스 `6065f6f70f7ed2fc2fa522e65d90dfdcb5315044`**에 연결한다. 해당 기록은 runtimePayloadChanged=false다. 배포 commit과 현재 `src/server`를 직접 비교하여 모든 파일이 새로 추가되었다고 해석하면 안 된다.

- Alpha87 `5a22872d21263f33bdcb90e1b5164101fa03e68b`와 `6065f6f`의 `src/server` diff는 0.
- `6065f6f`→현재 HEAD `src/server`는 **23파일, +1,316/-110줄**. 최신 RTDN 복구·AI 정산·삭제 증거·maintenance 개선은 live 적용 증거가 없다.
- Alpha87→현재의 `serverAccountClient.ts`, `accountCommerceClient.ts`, `gatewayTransport.ts`, `accountExperience.ts`는 변경 없음.
- gateway live `2c7e5c9`는 일반 제품 소스 트리이며, account 서버의 계정/결제 API 대체 대상으로 취급하지 않는다.

| 호출 범위 | Alpha87 계약 | live 근거·판단 |
|---|---|---|
| 계정 접속 | `serverAccountClient.ts:95–160` challenge/session/status/logout | `4e1b54c6:app/src/server/accounts/accountVerificationServer.js:17–18` 경로·메서드 존재. 실제 인증 UNKNOWN |
| 서비스·연령 | `accountCommerceClient.ts:60–62` status/consent/age | `6065f6f:src/server/accounts/accountRoutes.ts:63–77` 형식 일치 |
| 결제 | `accountCommerceClient.ts:44,57,64–74` status/verify/receipts/allowance | live compiled `accountBillingRoutes.js:11,75–90` 존재. credit-packs 응답 및 구독 분기 구별 |
| AI | transcribe/generate-answer/ai-result와 account-session/Firebase/workflow 헤더 | live compiled `accountVerificationServer.js:85–90`은 `answer_generation`만 허용. analyze-practice·계정 access까지 모두 지원한다고 확대하지 않음 |
| 삭제 접수 | `accountCommerceClient.ts:51–54` POST `{confirmed:true}` | live `accountRoutes.ts:70–72` 202 `{request}`. 접수와 삭제 완료는 별개 |

앱의 공개 origin은 `src/config/accountVerificationClient.ts:2`의 account-verification, 구형 beta origin은 `src/config/gateway.ts:4`다. `gatewayTransport.ts:27`은 계정 origin을 우선한다. 핵심 계약의 명백한 경로/응답 불일치는 확인되지 않았지만 **정적 호환을 실제 거래 E2E PASS로 표시하지 않는다**.

## 3. 확인된 live P0 공백

### P0-S1. 앱 verify 전 종료된 구매의 서버 복구

live `6065f6f:src/server/billing/creditPackService.ts:56–62`는 일회성 RTDN 후 Publisher를 읽지만 `CANCELLED` 회수만 수행한다. `PURCHASED`를 지급하는 경로가 없다. 72–80행의 주기 작업도 이미 원장에 지급된 `pendingConsumptions()`만 재시도한다(`creditPackLedger.ts:83`). **결제 완료 후 앱 verify 전에 종료하고 다시 열지 않으면, RTDN만으로 신규 지급·consume을 복구하지 못하는 경로**가 존재한다. 현재 고객에게 발생했는지는 UNKNOWN이다.

최신 TASK-001 후보는 `creditPackService.ts:64–108`, `creditPackLedger.ts:92`, `accountVerificationServer.ts:60`에서 암호화 발견 inbox→서버 소유 binding 확인→멱등 지급→consume 재시도를 추가했다. 앱87/최소88 AAB만 바꾸어서는 live 공백이 해결되지 않는다. [TASK-001 결과](TASK-001-RESULT.md)의 운영 게이트와 credit DB v2 호환 rollback을 함께 검토해야 한다.

기존 live 방어도 구분한다. `creditPackService.ts:11–20`은 Publisher binding/상품/수량1/buy 옵션 등을 검사하고 35–40행은 회수 구매 재지급 및 consumed 구매의 빈 DB 재구성을 거절한다. `creditPackLedger.ts:15–17`은 구매 PK/job PK/result UNIQUE, 71–76행은 atomic grant, 95행은 멱등 complete다. 이는 실제 구매 성공 확인은 아니다.

### P0-S2. AI 예약 영구 보류·결과 TTL 정산 경계

live `accountAiResults.ts:74–79`는 provider 호출 전에 `dispatched`를 영속화하여 중복 실행을 막는다. `accountAiRoutes.ts:85,117–119`는 불명확 timeout/provider 오류의 예약을 유지한다. `accountAiResults.ts:43–47`의 TTL 정리는 retained payload/result ID/hash를 제거하지만 dispatched의 유한 정산은 없다.

live `accountAiRoutes.ts:109–113`의 result retain과 allowance complete는 다른 DB 작업이다. retain 후 complete 전 중단하고 TTL이 지나면 미정산 성공 증거도 없어질 수 있다. 최신 [TASK-002 결과](TASK-002-RESULT.md)·[운영 절차](TASK-002-OPERATIONS.md)는 journal, startup/60초 재조정, 24시간 불명확 작업·7일 review 종료를 구현했지만 **live 미적용**이다. 현재 미정산 건수는 UNKNOWN. source 후보·기한 정책·DB v3 전환·호환 rollback을 따로 검토한다.

### P0-S3. 유료 계정 삭제의 실제 이행

live `accountRoutes.ts:72`는 요청 접수다. `accountDeletionExecutor.ts:19–21`은 operator-only/HTTP worker 미연결이고 33행은 유료/구독 기록이 있으면 `ACCOUNT_DELETION_RETENTION_REVIEW_REQUIRED`로 거절한다. live 및 현재 runtime에는 삭제 실행기를 자동 mount한 증거가 없다.

최신 [TASK-003 결과](TASK-003-RESULT.md)는 법정 이관·증거·외부 확인 capability를 추가했으나 실제 운영 worker/외부 삭제 증거를 제공하지 않는다. 계정별 중복 접수 방지는 `accountDeletionRequests.ts:9,33–38`, 완료 metadata 24시간 TTL은 52–53행에 있다. **접수 성공·공개 이메일 링크·합성 삭제 PASS를 운영 삭제 완료로 표시하지 않는다.** 유료 잔액/환불·법정 보존·Firebase/제공자·백업까지 실제 이행 담당/절차/완료 증거가 P0다.

### P0-S4. 독립 백업·복원 검증

[횟수권 활성화 기록](../../docs/releases/credit-packs-sales-20261025.json):25의 10개 DB backupIntegrity=ok는 당시 일회성 기록이다. [Node 배포 기록](../../docs/releases/node-security-20261027.json):90–91은 freshProductionDatabaseBackupCreated=false 및 과거 backup 증거 경로를 기록한다. 최신 독립 보관·키 복구·격리 restore drill은 UNKNOWN이다.

live에 포함된 `deploy/gateway/backup.cjs:8–19`는 특정 단일 gateway schema만 확인하고 34–39행은 evaluation/quality 본문을 제거한다. 전체 account/credit/result/삭제 집합의 동등 복원 도구가 아니다. [TASK-004 데이터 목록](TASK-004-DATA-INVENTORY.md):22–28 및 [운영 절차](TASK-004-OPERATIONS.md):3,7–10,28,59는 합성 시험과 실제 운영 복구를 분리한다. 같은 1GB disk 안 snapshot만으로 볼륨 소실 대비를 증명할 수 없다.

필요 증거: 실제 전체 DB·키 의존성/보존 목록, 동일 세대 manifest와 독립 보관, writer 배출·fence, 별도 키 복구, 격리 restore와 실제 복호화, 이후 Play/환불/삭제 시점 대조. 개별 DB의 과거 파일 복사 또는 구버전 바이너리 재배포를 안전한 rollback으로 간주하지 않는다.

## 4. 공개 개인정보·삭제 페이지와 최소88의 한계

Play 선언 URL은 [개인정보처리방침](https://just-speak-account-verification.onrender.com/privacy-policy), [계정 삭제](https://just-speak-account-verification.onrender.com/account-deletion)다. **live commit의 compiled HTML 생성 소스 정적 확인에 더해, 주 작업자가 2026-11-03 KST(22:24 관찰 집계) Chrome에서 두 실제 공개 페이지를 읽었다.** 두 페이지 모두 앱 이름과 안내를 정상 표시했고 아래 구독 중심 문구가 현재도 남아 있었다. 개인정보·사업자 연락처 원문은 공개 보고서에 복제하지 않았다. 이메일 링크를 실행하거나 삭제 요청을 전송하지 않았다.

- `4e1b54c6:app/src/server/accounts/privacyPolicyPage.js:7`은 같은 배포에 포함된 `app/src/config/privacyPolicy.js`로 HTML을 만든다. 그 11/13/15/16행은 구독 검증, Render 구독 확인, 미성년 새 구독 제한, 계정 삭제와 구독 취소·환불을 설명한다.
- `app/src/config/accountDeletion.js:12`는 다음 갱신을 원하지 않으면 Play에서 취소하라고 설명한다. `accountDeletionPage.js:7`은 Google Play 구독 관리 링크도 항상 표시한다.
- 최신 `src/config/privacyPolicy.ts:8,12–13`, `accountDeletion.ts:9`는 현재 월 무료3회/일회성5·15·30회권/자동결제 없음, 소모·환불, 미성년 새 유료 구매 제한, 잔여 횟수 처리와 과거 구독을 구분한다.
- [2026-10-25 판매 기록](../../docs/releases/credit-packs-sales-20261025.json)은 일회성 상품 ACTIVE, 월33 상품 INACTIVE와 credit-packs 판매를 기록한다. 현재 상품 상태는 Play 보고서의 새 관측과 대조한다. 소스·과거 판매 근거만으로 Google 정책 위반이나 법적 위반을 확정하지 않는다.

**최소88 앱 안내 변경만으로 서버가 제공하는 두 공개 페이지는 바뀌지 않는다.** 상품과 공개 고지의 정합성을 맞추려면 live 기반의 최소 웹 문구 후보를 별도로 준비·검토하고 명시 승인 후 서버에 반영해야 한다. 웹 문구 반영을 이유로 최신 서버23파일 전체 배포를 자동 승인하지 않는다. 최신 소스의 시행일은 여전히 2026-10-19이므로 실제 고지 변경의 효력일·안내 방식도 후보 확정 시 검토 대상이다.

보관 고지는 결과1시간·신고최대90일·완료 요청24시간·법정 기록5년/3년/6개월과 실제 이관·파기 확인을 말한다. live `accountAiResults.ts:25–27`과 `accountVerificationConfig.ts:57`은 결과 TTL을 명시 설정받되 최대24시간까지 허용하고, 신고 constructor는 최대90일까지 허용한다. 따라서 소스만으로 **현재 1시간 설정**을 확인할 수 없다. 실제 TTL·독립 백업/제공자 정리·법정 이관 실행은 UNKNOWN이다. 구체 법률 적용이나 외부 제공사 보관정책의 최신 적합성은 이번 소스 감사에서 확정하지 않았다.

## 5. 인증·환불·AI 가용성·알림의 범위

| 영역 | 정적으로 존재하는 방어 | 이번 운영 판단 |
|---|---|---|
| Firebase 인증 | `6065f6f:firebaseTokenVerifier.ts:88,92–104` SDK verifyIdToken(raw,true), issuer/audience/provider/expiry/emailVerified. `accountSessionService.ts:51–65,75–105` install/session/identity 재검증 | 실제 Google 로그인·revocation·계정 전환 UNKNOWN |
| RTDN | `billingLifecycle.ts:12–43,95–116` exact subscription/package와 OIDC audience/email 확인, 성공204/실패503 | 현재 push 전달·재전송·권한·종단 성공 UNKNOWN |
| 환불 | `creditPackService.ts:59,64–71` 최근30일 Voided Purchases 확인. `creditPackLedger.ts:62–70,86` 부채·tombstone·미완료 예약 해제 | 실제 환불 수신·반영·잔액 일치 UNKNOWN |
| AI 모델 | live source/current `src/config/aiModels.ts:2`의 정확한 문자열은 `gpt-transcribe`, `gpt-5.6-terra` | 소스 준거일 뿐 실제 API availability·품질·quota·가격 확인 아님 |
| dispatch 비용 제한 | `adaptiveAiLimits.ts:10–21` 무료48 stage/day, 유료계정수×132 pool, 계정 무료6/유료66, 12/min. `betaStore.ts:193–224`, gateway concurrency 제한 | 금액 기준 hard cap 또는 외부 조직 비용 상한 PASS 아님 |
| 장애/알림 | 재시도·정리 실패에 allowlisted metadata 이벤트 존재 | 로그 수집·실패 알림 전달·담당자 대응·자동 복구 완료 UNKNOWN |
| 보안/개인정보 | 계정별 소유권·암호화·최소 오류 응답·원문 로그 제한 코드 | 실제 raw log·DB·key를 읽지 않았으므로 운영 누출 없음의 포괄 증명 아님 |

Play Data safety의 수집/공유 표시는 처리 위탁 예외와 실제 계약·행태에 따라 구분된다. OpenAI/Render/Firebase를 쓴다는 사실만으로 no-sharing 선언을 거짓이라고 판정하지 않는다. 공개 고지·전송 자료·처리 목적과 Play 선언의 사실 대조를 P0로 남긴다.

## 6. P0 GO 표 및 다음 승인 대상

| 게이트 | 상태 | 필요한 다음 증거/결정 |
|---|---|---|
| 두 live SHA·readiness | **PASS(제한적)** | 위 실제 시각/범위 유지. 운영 핵심 E2E를 대체하지 않음 |
| Alpha87 핵심 API 형식 | **STATIC MATCH** | 인증된 실제 앱 로그인·AI·잔여·구매 복구 범위 승인 후 확인 |
| 앱 종료 구매 RTDN 복구 | **NO_GO / live gap** | TASK-001 최소 후보·설정/권한·migration·rollback 검토 |
| AI 미완료 예약 정산 | **NO_GO / live gap** | TASK-002 최소 후보·유한 정산 정책·migration·복구 검토 |
| 상품·앱·공개 웹 고지 일치 | **NO_GO / 정합성 미완료** | Play 현재 상품 대조, 최소88와 별도 웹 문구 후보 |
| 유료 계정 삭제/보존 이행 | **NOT_VERIFIED / live executor 제한** | 실제 담당/절차·잔액/법정 이관·외부 삭제 완료 증거 |
| 독립 백업·복원 | **NOT_VERIFIED** | 전체 세대·키·외부 결제/삭제 watermark·격리 restore drill |
| 실제 인증/AI/구매/환불 성공 | **UNKNOWN** | 승인된 시나리오 및 비용/개인자료 범위를 먼저 확정 |
| 실패 알림/운영 대응 | **UNKNOWN** | 수신 대상·경보·복구 대응 증거 |

권고는 **STATIC_COMPATIBLE_WITH_KNOWN_SERVER_GAPS / PRODUCTION NO_GO_PENDING_P0**다. 87 direct promotion 또는 최소88 결정만으로 서버 게이트는 통과하지 않는다. 다음 단계는 live 기반의 제한된 서버 후보와 공개 문구 변경을 review 가능한 범위로 정의하고, 신규 schema·백업·키·rollback·운영 검증 계획을 함께 승인받는 것이다. 이번 보고서는 배포나 운영 API 실행 권한을 만들지 않는다.

**NO_PLAY_PUBLISH / NO_RELEASE_SIGNING / NO_LIVE_DEPLOY / NO_REAL_PURCHASE / TASK-026 HOLD / TASK-028 HOLD.**

## 저장공간 종료 점검

이 정적 감사에서 새 생성한 것은 이 C등급 공식 보고서뿐이다. 별도 checkout·빌드·캐시·테스트 임시 자료 생성 0, 삭제 0. 파일 bytes는 주 작업자 최종 문서 정리 시 기록한다. 직전 동일 파일 실측은 없어 비교 불가다. 기존 증거·DB·키·APK·복구 자료를 조사/정리 대상으로 확장하지 않았다. [STORAGE_POLICY](../../docs/STORAGE_POLICY.md)의 추가 삭제 금지 상태를 유지한다.
