# RELEASE-004 — 자동 예산 후보 배포·기준선 대사 완료, 소유자 재개 대기

- 상태: **REVIEW / CANDIDATE_LIVE / BASELINE_RECONCILED / PENDING_OWNER_RESUME**.
- 관측 기준: **2026-11-17 05:52:23.959 UTC**. 후보는 LIVE이며 비용 기준선 대사 후 **HOLD**다. 자동 예산 가동·가입/구매 연동의 운영 검증이나 공개 출시 GO를 선언하지 않는다.
- 사용자의 운영 배포 승인과 초기 금액 선택 **“권장 초기값으로 진행”**을 적용한 후속 기록이다. [구조화 증거](RELEASE-004-MANAGED-BUDGET-STAGING-20261117-EVIDENCE.json)에 공개 영수증의 경로·바이트·SHA와 관측 출처를 기록한다.

`artifacts/**` 링크는 Git에 추적하지 않는 로컬 보존 자료다. Git으로 공유하는 구조화 EVIDENCE에는 해당 자료의 요약·상대 경로·바이트·SHA를 기록한다.

## 소스와 실제 배포

복구 도구 구현 커밋 `4899be0a6b94f9d24372d218bd8382228c1ea9fc`의 일반 push 및 원격 SHA 일치를 확인했다. 이번 보고서의 문서 커밋은 별도다. **운영 실행 소스**는 `6c3a100f5460327df8eea21f5003dc516e63fe90`, **컴파일 산출물 Git 커밋**은 `e070fde59ba363937a70cf569260d6bdb8c0f016`, manifest SHA256은 `322c1a7a43ec380010a7f5478d5e20269d62f510a149ae96f3058ed0a8457177`이다.

| 관측 | 결과 |
|---|---|
| MCP 환경변수 갱신 `replace=false`의 예상 밖 자동 배포 | 구 소스 `4e1b54c6ebf53bd7ef6f347be3e65441c829563e` 재배포 **1회**, `dep-dbtu9b3l550s739cjuf0`, 05:22:52 생성 → 05:23:42 LIVE. 같은 구 스키마 코드였다. |
| 후보 MCP 배포 요청 | 도구가 `InternalError`를 반환했고 뒤이은 목록에서 새 배포가 관측되지 않았다. 앱 실행 실패로 분류하지 않으며 서버 측 작업이 확실히 0이었다고도 단정하지 않는다. |
| 후보 Dashboard 수동 배포 | 확인된 후보 배포 **1회**, `dep-dbtukvpsrm7s73e3frrg`, 산출물 `e070fde...`, **LIVE**. 생성 05:47:43.736614, 시작 05:47:43.709443, 완료 05:48:28.173246 UTC, 경과 **44.464초**. |
| 공개 readiness | 05:49:16.3620009 UTC에 HTTP 200, `{"status":"ready"}`. runtime check는 Node 24.22.1 / 실행 소스 `6c3a100...`을 표시했다. |

[실제 후보 배포](https://dashboard.render.com/web/srv-db9j7ndg1s2s738ts8mg/deploys/dep-dbtukvpsrm7s73e3frrg)의 LIVE·readiness를 확인했으며 [LIVE 화면](../../artifacts/managed-budget-policy-draft-20261117/candidate-live-render.png)을 보존한다. 앞선 [설정 저장 영수증](../../artifacts/managed-budget-policy-draft-20261117/render-settings-saved-observation.json)의 `candidateDeployed=false`는 **05:42:57 저장 시점**의 이력이다. Gateway 소스는 `2c7e5c970cdf95a587178ed988dee1d6b2ada609`로 유지하며 이번 Gateway 신규 배포를 주장하지 않는다.

## 승인된 금액과 설정 결속

[승인 기록](../../artifacts/managed-budget-policy-draft-20261117/policy-approval-20261117.json)은 보존된 v2 초안의 금액 선택을 확정한다. [승인 설정](../../artifacts/managed-budget-policy-draft-20261117/approved-config.json)은 금액을 바꾸지 않고 실제 조회한 기존 `capLinkedAlertId`만 추가했다. SHA256은 `8a198304cc65442aabffd5354c7cfd3563e8d75f7af3c3c00ee79777a2a11168`이며 [순수 parser 검증](../../artifacts/managed-budget-policy-draft-20261117/approved-config-parser-result.json)이 통과했다. 과거 미승인 KRW 200,000 제안은 채택하지 않았다.

| 항목 | 승인값 및 계산된 상한 |
|---|---|
| 월 AI 총예산 | KRW 20,023 → 센트 단위 상한 **USD 14.99**, 기존 조직 USD 15 이내 |
| 총예산 안의 무료 배정 | KRW 13,348 → USD 9.999447; 25% 여유 적용 전 요청비 예약 한도 USD 7.999557 |
| 총예산 안의 새 시험 배정 | KRW 667 → USD 0.499672; 여유 적용 전 요청비 예약 한도 USD 0.399737 |
| 일 상한·동시성 | USD 3 / 동시 1건 |
| 비용 여유 | 25% (`safetyBufferBps=2500`) |
| 요금표 만료 | **2026-12-17 00:00 UTC / 09:00 KST**, 자동 연장 없음; 만료 시 HOLD |

환율은 ECB **2026-11-16** EUR 기준 USD·KRW 공시를 교차 계산한 값이며 정책에는 KRW/USD micros `1334873797`을 고정했다. 거래 환율이나 11월 17일 공시라고 하지 않는다. 기존 시험 예약액 **USD 0.333824**를 보존하고 새 시험 배정과 합한 **USD 0.833496**은 기존 USD 1 안이다. 새 장부·세션·달이 과거 승인 사용량을 지우지 않으며, 조직 USD 15는 남은 잔액 보증이 아니다. [계산·모의 검증 영수증](../../artifacts/managed-budget-policy-draft-20261117/pure-parser-result-v2.json)

05:00:14.242 UTC의 공급자 읽기 조회 4회는 조직 cap 1,500센트, 프로젝트 cap 2,000센트, 둘 다 `inactive`, 정확히 하나인 2,000센트 email alert를 확인했다. 쓰기는 0회였고 명시된 수신자 수는 0이었다. 이는 한도 강제나 알림 배달의 증거가 아니다. 05:01:41.520 UTC에는 기존 Firebase 인증의 이메일 조회 결과와 기존 유일 admin identity hash 일치가 운영 담당자에게서 확인됐다. UID·hash·인증 비밀값은 공개 기록에 포함하지 않는다. 이 조회는 **앱 소유자의 최근 로그인**을 대신하지 않는다.

Render 인프라 모델은 확인된 두 `0.5c-512mb` 인스턴스 및 각 1GB 디스크의 **USD 14.50/월 기본 추정**이다. AI 예산과 별도이며 실제 청구서·트래픽·빌드·workspace·세금·Firebase 등 전체 운영비를 뜻하지 않는다. `additionalMonthly=0`은 추가비용 미모델링, Postgres 빈 목록은 해당 SQLite 앱 구성 범위다. 계정 전체 비용/자원 부재를 확인한 것은 아니다. [인프라 초안](../../artifacts/managed-budget-policy-draft-20261117/managed-infrastructure.proposed.json)을 보존한다.

## 자격증명 실제 읽기 검증

사용자는 전용 Gmail OAuth client 생성과 토큰 저장을 완료했다고 응답했고 Dashboard에서 `VERORY_BUDGET_GMAIL_OAUTH_JSON` 이름을 확인했다. Render 토큰의 잘못된 이름 `RENDER_READONLY__API_TOKEN`은 **이름만** `RENDER_READONLY_API_TOKEN`으로 Save only 수정했다. 이 UI 작업의 비밀값 표시·복사·수정은 0회다. 후속 probe는 저장된 실제 자격증명을 **메모리에서 사용**했으므로 전체 작업의 자격증명 접근이 0이었다고 확대하지 않는다.

[실제 영수증](../../artifacts/managed-budget-policy-draft-20261117/actual-credential-probe-result.json)은 **05:45:16.761 UTC**, 당시 구 Account 서비스·소스 결속 아래 `SCOPED_CREDENTIAL_READS_VERIFIED` PASS를 기록했다. Google refresh 성공, tokeninfo의 정확한 `gmail.send` scope 및 OAuth client audience 일치, Render의 지정 서비스 2개·디스크 2개 GET 성공과 구성 일치를 확인했다. probe 범위의 자원 쓰기·메일 발송·DB 접근·production runtime 시작은 0이다. 후보 LIVE 후 모든 요청을 다시 수행했다는 뜻은 아니다.

최초 stdin 시도에서는 결과를 관측하지 못했다. 로컬 재현에서 `require.main === module`이 false였고 이후 명시 호출 launcher로 실제 PASS를 얻었다. 최초 시도를 성공으로 세거나 실제 외부 호출이 반드시 0이었다고 단정하지 않는다. token/본문·Render 인증값·원문 응답은 출력하지 않았다.

**Gmail 발신 주소, 메일 발송·배달, OAuth 게시 상태, refresh token 장기 유효성 및 Render metrics는 미검증**이다. 게시 상태는 **UNKNOWN**이며 외부 Testing 상태의 만료 가능성을 별도 확인해야 한다. 사용 방법은 [자격증명 인계](https://github.com/guinevere-dk/just-speak/blob/codex/managed-budget-live-20261117/docs/MANAGED_BUDGET_CREDENTIAL_HANDOFF.md), 설정 범위는 [설정 검사표](https://github.com/guinevere-dk/just-speak/blob/codex/managed-budget-live-20261117/docs/MANAGED_BUDGET_CONFIG_CHECKLIST.md)에 둔다.

## 배포 직전 새 Account 백업·PC 복원·사본 이행

세대 `pc-predeploy-20261117-43635591`의 [독립 공개 요약](../../artifacts/account-predeploy-fresh-20261117-43635591/actual-backup-and-migration-summary-20261117.json)이 원본 영수증 10개를 각각 경로·바이트·SHA로 결속한다. 구 Account 소스 `4e1b54c...` 자료를 새로 캡처했으며 과거 복원본 검증으로 대신하지 않았다.

| 실제 작업 | 결과 |
|---|---|
| 새 복구 키 준비 | 2개, ACL·readback·단일 hardlink 확인. 기존 세대/출력 보존. |
| 공개 도구 전송 | 1회 성공, 45,001바이트, 118.306초, exit 0. 실제 DB 암호문 전송 크기와 구분한다. |
| Account 캡처·PC intake | 각 성공 영수증 1개, DB 11 / 데이터 키 3 / 평문 626,688바이트 / 행 130. 암호문 ZIP **642,503바이트**. |
| 새 private SQLite 복원 | 1회, `OFFLINE_SQLITE_RESTORE_VERIFIED`, 11파일·키 3개 인증. **99,783ms**는 운영 담당자의 프로세스 시간 관측이며 복원 JSON 자체의 필드는 아니다. |
| 복원본의 새 private 사본 이행 | 1회, exit 0, **63,707ms**. 원본 11파일 잠금·불변 확인, 권리/구매·pending·영수증 보존, 동일 시각 TTL 비교, restart·구버전 rollback 거부 검증. |

사본의 schema version은 `credit-packs 1→3`, `account-ai 2→3`, `account-deletions 1→3`, `subscriptions 1→2`이며 나머지 7파일은 불변이다. **이 사본 이행 프로세스**의 앱 시작·네트워크 호출·새 managed-budget DB 생성은 0이다. 이후 실제 운영 후보 시작/기준선 쓰기까지 0이라고 주장하지 않는다. 사본 검증과 운영 readiness는 별개 증거이며 운영 DB 전체 행·스키마를 배포 후 다시 대조한 결과는 없다.

quiet-window는 관측 기반이고 모든 writer fence나 OS 네트워크 격리를 입증하지 않는다. 새 세대 키의 off-PC/폰 보관은 미검증이며 기존 세대·복구 증거·키·DB·출력을 보존했다. 구버전 코드만 되돌려 이행된 DB를 여는 방식은 거부된다. 문제 발생 시 새 거래를 보존하는 전진 수정 또는 별도로 검토한 복구 절차를 사용하며, 보존 백업을 적용해 이후 거래를 잃는 방식으로 자동 rollback하지 않는다.

## 같은 runtime 기준선 대사와 남은 재개

[실제 기준선 영수증](../../artifacts/managed-budget-baseline-operator-20261117-43635591/actual-baseline-result.json)은 **05:52:23.959 UTC**에 `BASELINE_RECONCILED`를 기록한다. 검토한 exact approval digest `f201e891ad3c84f03b38aeced92336e49df6e9a8ff1701cd2a784ee376417c42`에 대해 **15,154 USD micros = USD 0.015154**를 추가했고 월 기준선도 15,154 micros다. 상태는 **HOLD**로 유지됐다.

실제 로컬 UDS 요청은 독립 status 1 + workflow status 2 + prepare 1 + reconcile 1 = **5회**다. 공식 비용 reader의 freshness 검사는 내부에서 통과했지만 캐시 가능성을 포함해 실제 Costs HTTP 횟수는 계측하지 않았다. `Costs HTTP 1회`라고 쓰지 않는다. 이 경로는 배포 운영자의 baseline 전용 권한이며 cap 변경·소유자 인증 대체·AI 재개 권한을 추가하지 않는다. 기준선 영수증 범위에서 **project cap writes 0 / owner resume 0 / AI calls 0**이다.

현재 **소유자의 기존 v89 앱 재개 대기**다. 앱을 완전히 다시 열어 새 capability를 읽고 `설정 → 운영현황 → AI 재개`에서 최근 Firebase 인증을 거치는 기존 경로를 사용한다. v89는 이 UI/API 계약을 포함하므로 이 경로만을 위한 앱 재빌드가 필요하다는 근거는 없다. 실제 재개 응답·RUNNING/armed·가입/구매에 따른 자동 증감·알림 영수증을 확인하기 전에는 운영 자동 연동 검증 완료로 바꾸지 않는다.

## 검증 집계와 보존

- 복구 구현 커밋의 [사전 검증](../../artifacts/account-predeploy-fresh-20261117-43635591/readiness.json)은 receiver 43 + key preparation 37 + transfer preparation 32 + ciphertext receiver 12 + intake 34 = **158 PASS / 환경 SKIP 1 / FAIL 0**이다. 제외 1건은 환경의 hardlink 생성 거부이며 통과로 계산하지 않는다. 아래 사본 이행 28개와 별도다.
- 정식 canonical workspace의 기존 커밋 `b256`에서 `workspace:check` **PASS**, 앱 1.1.9 / versionCode 88을 확인했다. 후보 worktree의 같은 명령은 정식 workspace로 이동하라는 경로 guard 결과였으며 canonical PASS와 혼동하지 않는다. 전체 저장소 테스트를 다시 실행하지 않았다.

- 새 복원본 이행 도구의 기존 합성 검증 **Node 9 + PowerShell 19 = 28개**는 참조하며 이번 문서 작업에서 재실행하거나 직전 합계에 다시 더하지 않았다.
- 자격증명 probe 원본 **12개**, 명시 launcher 추가 harness **1개(2실행 방식)**, owner 값·명령 형식 **4개(2형태)**는 각각 범위를 구분한다. 순수 인프라 모의 **6회 전송**은 6개 테스트로 바꾸지 않는다.
- baseline client의 기존 모의 **11개**와 이번 실제 UDS **5요청**도 구분한다. prior Linux native 28개, FFmpeg/이전 복원본 검증은 [직전 보고서](RELEASE-004-MANAGED-BUDGET-PREFLIGHT-20261117-RESULT.md)에 보존하며 새 합계로 재사용하지 않는다.
- 초안·승인·중간 영수증은 관측 시점의 원문 그대로 남긴다. 후속 관측을 과거 파일에 덮어쓰지 않는다. 비밀값·개인 로컬 경로·UID·실제 DB 행은 공개 보고서에 싣지 않는다.

[보관 범위 점검](../../artifacts/managed-budget-policy-draft-20261117/storage-metadata-20261117-5679d2e5817a.json)은 지정 5개 디렉터리의 78파일·431,221바이트를 확인하고 C등급 증거로 보존했다. 삭제는 0이며 전체 workspace나 범위 밖 합성 fixture 용량을 집계한 값이 아니다.

잔여 확인은 **소유자 재개 및 실제 자동 연동 검증**, **Gmail 게시 상태와 알림 전달 검증**이다. 폰 키 보관은 기존 DEFERRED 범위를 유지한다. 본 기록은 REVIEW이며 전체 제품 PASS·공개 출시 GO 또는 무관한 HOLD 해제를 뜻하지 않는다.
