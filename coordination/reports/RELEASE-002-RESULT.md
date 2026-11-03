# RELEASE-002 결과 — REVIEW

**앱·서버 실제 후보 코드를 분리 커밋·푸시했다. 후보 합성 검증은 통과했으나 운영 출시와 11/06 서명·실기기 QA 진입은 조건부이며 현재 PRODUCTION_NO_GO다.** Codex는 최종 PASS를 결정하지 않는다. TASK-026/028은 BLOCKED/HOLD를 유지한다.

## 기준과 실제 커밋

원격 `ced1dd4bb1cc214576b620d03d0c466f44213c4c`의 CURRENT/RELEASE-002 READY와 선행 검토를 읽었다. 시작 시 clean,0 ahead/1 behind를 확인해 ff-only 동기화했다. canonical workspace 검사는 시작·종료 준비 시 PASS였다.

| 구분 | 브랜치 / SHA |
|---|---|
| Alpha87 기준 | `5a22872d21263f33bdcb90e1b5164101fa03e68b` |
| 앱 후보 입력 | `release/minimal-88-20261103` / `b3acfa1880a4ec2a3344031cb05dca24cdbf7f8f` |
| **앱 구현** | **`release/minimal-88-20261103` / `0e632c59d775e072936044d5dce247ae74fb8cc2`** |
| 서버 LIVE product 기준 | `6065f6f70f7ed2fc2fa522e65d90dfdcb5315044` |
| **서버 구현** | **`release/account-p0-20261103` / `99264144dc11151c1d41b6f6f5123fc3cea3e2a6`**, 위 live product의 직접 자식 |
| 검증·운영 준비 증거 | 협업 브랜치 `1e6a31188c55deb53a4c58c0dfb9bb854ef25670` |
| LIVE 유지 | account artifact `4e1b54c6ebf53bd7ef6f347be3e65441c829563e`, gateway `2c7e5c970cdf95a587178ed988dee1d6b2ada609` |
| 기본 CI 브랜치 유지 | `p1-ai-quality-spike` / `70d25af9c569f5d7f52d8dd9f64a16d196e339d2` |

앱·서버 일반 push 후 `git ls-remote --heads`에서 위 전체 SHA 일치를 확인했다. 이 보고서 자신의 commit SHA는 자기참조하지 않는다. 협업 브랜치의 최종 일반 push 후 원격 SHA는 별도로 확인해 사용자에게 알린다.

사용자 지정 모델/추론은 **GPT-6 Astra / Ultra**다. 앱·구매·AI 병렬 작업자는 도구에 `gpt-6-astra`/`ultra`를 명시했다. 주 세션의 실제 런타임 모델 ID는 확인 가능한 메타데이터가 없어 같은 모델로 전환됐다고 별도 주장하지 않는다.

## 앱 후보 — 기존87 기능 고정

package **com.justspeak.app**, **1.1.9(88)**. Alpha87 대비 제품 변경은 여전히 **6파일**, 테스트2파일은 별도다. 입력 b3acfa1 이후 이번 커밋은 고지3파일+테스트2파일만 수정했다.

```text
android/app/build.gradle
app.json
src/config/appVersion.ts
src/config/privacyPolicy.ts
src/config/accountDeletion.ts
src/config/aiDataDisclosure.ts
tests/security/aiDataDisclosure.test.ts
tests/security/release88Disclosure.test.ts
```

App.tsx, features/accounts/commerce/data/services/domain, assets, Android main, package/lock은 Alpha87과 같다. 로그인·계정 분리·노트·녹음·복원·무료3회/횟수권 기능, native 권한, 삭제 API 기본 disabled, 서명 정책을 바꾸지 않았다.

10/19는 **종전 방침 시행일/공개 확인 이력**,11/03은 **개정안 작성일**로 분리했다. 새 공개일·시행일은 null/미정이다. 자동결제 없음은 현재 판매 횟수권에 한정하고, 고지 변경만으로 과거 구독 계약·잔여기간을 없애지 않는다고 명시했다. AI version5 기존 확인 경로를 유지하고 계정 동의를 강제 초기화하지 않았다. TTL 후 복구 본문·stage 식별자/해시 정리와 별도 정산용 최소 식별자·검증 해시 보존도 구분했다.

**출시용 DRAFT**이며 실제 공개·시행일과 통지 계획 확정 후 다시 동결해야 한다. 상품/가격은 RELEASE-001의5/15/30회 buy·KRW2,900/6,900/11,900·monthly33 신규 비활성 관찰과 대조했다. 이번 Play Console 재조회·변경은 없다. blob·통지안·정적 signer·회귀 증거는 [앱/웹 검증](RELEASE-002-APP-VALIDATION.md)에 있다.

## 서버 후보 — 필요한 P0만 선택

TASK-001 `b021a82f495f37b2452ba4e8d50de512fb615210`과 TASK-002 `43210e72c77f15c19c1ce08393bd6d016127d7b0`의 핵심만 선택했다. 최신 서버23파일 전체 병합은 없다. 후보29파일은 **server 코드9, 고지3, runtime 템플릿2, 테스트/fixture15**다.

- **구매:** 인증된 RTDN 발견을 암호화 inbox에 기록하고 현재 Publisher·서버 binding·등록 계정·상품/수량/buy/상태를 검증한다. 멱등 grant/receipt/consume 재시도, 늦은 RTDN·재로그인·다른 owner·consumed 빈 원장·환불·영구 outage를 검사했다. catalog 가격은 실제 청구액 증거와 구분한다.
- **AI:** durable dispatched, 결과와 commit intent의 동일 DB 트랜잭션, 원장 적용 후 applied 기록, 재시작 replay, TTL 후 receipt와 계정/환불 fence를 추가했다.24h 유예와 최대7d review 후 유한 종결을 구현했다. 실패한 reserve가 고아 journal을 만들지 않도록 순서도 보완했다. 임의 commit/release를 선택하는 HTTP API는 추가하지 않았다.
- **웹:** 앱과 같은3개 config 바이트를 사용한다. 기존 HTML renderer는 그대로이며 실제 공개 페이지는 배포하지 않았다.
- **런타임:** 옛 템플릿24.21.0이 기존 운영 보안 버전을 낮추지 않도록 두 버전 줄만 **24.22.1**로 맞췄다. auto-deploy/preview OFF·engine 유지, build/deploy0.

서버 변경 파일:

```text
deploy/account-verification/render.yaml
deploy/gateway/.node-version
src/config/accountDeletion.ts
src/config/aiDataDisclosure.ts
src/config/privacyPolicy.ts
src/server/accounts/accountAiResults.ts
src/server/accounts/accountAiRoutes.ts
src/server/accounts/accountAiSettlement.ts
src/server/accounts/accountSessionService.ts
src/server/accounts/accountVerificationServer.ts
src/server/accounts/sqliteAccountStore.ts
src/server/billing/allowanceLedger.ts
src/server/billing/creditPackLedger.ts
src/server/billing/creditPackService.ts
tests/accounts/accountAiGateway.test.ts
tests/accounts/accountAiRollback.test.ts
tests/accounts/accountAiSettlementGateway.test.ts
tests/accounts/accountAiSettlements.test.ts
tests/accounts/accountBillingBinding.test.ts
tests/accounts/accountRetention.test.ts
tests/accounts/release002Recovery.test.ts
tests/commerce/creditPackRecovery.test.ts
tests/commerce/creditPacks.test.ts
tests/commerce/jobSettlementLedger.test.ts
tests/helpers/release002RecoveryLab.ts
tests/helpers/release002SnapshotMoney.ts
tests/security/aiDataDisclosure.test.ts
tests/security/release002PublicNotices.test.ts
tests/server/creditPackVerificationServer.test.ts
```

전체 commit/blob·SHA256와 기준 비교는 [CANDIDATES.json](RELEASE-002-CANDIDATES.json)에 있다. 하위 보고서의 파일 SHA256은 검증 당시 로컬 바이트이며 Git LF 정규화 후 blob과 구분한다. 상세: [구매](RELEASE-002-PURCHASE-VALIDATION.md), [AI](RELEASE-002-AI-VALIDATION.md).

## 검증 결과

기존 Node24.15.0/TypeScript6.0.3/Jest29.7.0을 사용했다. 새 설치·다운로드·junction·native/릴리스 빌드 없이 [검증기](RELEASE-002-VALIDATE.cjs)가 고정 후보에서 기존 패키지를 읽었다. 비밀 환경변수를 제거하고 env 파일 read·non-loopback fetch를 차단했다. OS 전체 네트워크 차단을 구현했다고 주장하지 않는다. 합성 provider/새 SQLite/loopback HTTP를 사용했다.

| 후보/영역 | 결과 |
|---|---|
| 앱 TypeScript |654파일, diagnostics0 |
| 앱 집중 회귀 |17 suites /166 PASS /0 FAIL /0 SKIP |
| 앱 고지 최종 수정 재검사 |2 suites /28 PASS,166에 중복 가산 안 함 |
| 서버 TypeScript |664파일, diagnostics0 |
| 서버 구매 |5 suites /84 PASS |
| 서버 AI·exact old-loader rollback |6 suites /96 PASS |
| 서버 고지/HTML |3 suites /28 PASS |
| 서버 기존 삭제 차단/접수 |1 suite /13 PASS |
| 서버 전체 묶음 합성 복원 |1 suite /16 PASS |
| **서버 후보 내 고유 합계** |**16 suites /237 PASS /0 FAIL /0 SKIP** |
| 서버 고지 최종 수정 재검사 |2 suites /27 PASS,237에 중복 가산 안 함 |
| runtime 템플릿 |정적5검사 PASS; build 아님 |
| workspace·diff·민감정보 |workspace PASS, 최종 staged diff 오류0, 비밀키·개인 절대경로 검출0 |

앱·서버에서 같은 이름의 검사를 수행했으므로 두 후보 수치를 독립 기능 수로 합산하지 않는다. 초기 검증기 확인용 앱 creditPacks31건과 재실행은 앱166에 더하지 않았다. 전체 npm test·Expo 온라인 진단·실제87 AAB/88 signer/실기기·운영 E2E는 미실행이다.

준비·실패 이력도 기록했다. worktree의 TS 의존성 경로/Jest glob과 sandbox transform rename 제약을 보정했다. AI 기존1건은5초 wall timeout 후 코드·제한 변경 없이 같은 suite 재실행 PASS. 새 복원 fixture는 생성자 인자 컴파일 오류, 이후 합성 owner 형식으로13건 setup 실패가 있었다. 수정과 독립 리뷰를 거쳐 schema·키 positive control·실제 receipt TTL 검사를 보강한 최종16건이 PASS다. 처음부터 통과한 것으로 세지 않았다.

AI205건을 page20으로 처리해 한 pass 최대40개 적용과 영구 실패1건의 기아 방지를 시험했다. 다른204건이 종결하고 장애 제거·재시작 후 마지막도 종결했다. 실제 운영 부하·SQL 전체 scan·스토리지 SLO를 보장하지 않는다.

## 유료 삭제·독립 복원 준비

[운영 준비서](RELEASE-002-OPERATIONS.md)에 메일 접수→본인 확인→잔여권리/환불/구독→AI 정산→법정 보존→외부 제공자→백업 재삭제→완료 통지의 담당·증거·중단조건을 작성했다. 현재 유료 executor 차단은 유지하며 실제 실행 adapter/보존 증거가 준비되지 않았다는 P0도 유지한다.

[복원 검증](RELEASE-002-RECOVERY-VALIDATION.md)은12개 합성 scope의 전체 세대·schema/application_id/version·파일/행 무결성, 환불Debt·과거 구독·AI receipt·키 복호화·실제 완료 receipt24h purge를 확인했다. 일부 보조 scope는 빈 초기 DB의 보존 검사다. boundary/keyGeneration/codeSha는 합성 label이고 source 소실은 NO_GO다. **운영 독립 백업·재난복구 성공이 아니다.**

구매 DB v1→v2,AI DB v1/v2→v3는 구 live constructor가 거부한다. 고정 SHA의 실제 이전 constructor로 synthetic upgrade/거절/자료 불변을 검증했다. 새 DB에 옛 바이너리만 되돌리는 rollback과 새 거래 이후 old snapshot 자동 복귀는 금지한다.

## 남은 P0와 단일 권장안

**최소88 경로를 유지하고 아래 게이트를 닫은 뒤 서명·실기기 QA에 진입할 것을 권장한다. 지금87 그대로 공개하거나 후보를 즉시 배포하는 것은 권장하지 않는다.**

1. **고지 확정:** 실제 공개·시행일/통지·필요 동의 검토 후 앱/웹 source freeze. DRAFT의 미정 날짜를 그대로 출시하지 않는다.
2. **가격·결제:** 기존 ProductPurchaseV2에 실제 청구금액 증거가 없다. catalog와 native 구매가격 가드만으로 지시서의 실제 가격 검증까지 충족했다고 주장하지 않는다. order 증거 adapter/권한 또는 승인된 검증 방식, 실제 RTDN·consume 지연·outage 경보·한정 E2E가 남는다.
3. **운영 AI:**24h/7d 종결 정책·최소 정산 기록 보존·operator 절차/알림·실제 TTL/모델/금액 cap 검토. 소스 모델 `gpt-transcribe`/`gpt-5.6-terra`,prompt `p5-09d-i-ae62f22`는 유지했으며 실제 가용성/override/비용은 미확인이다.
4. **유료 삭제:** 독립 보존/외부 확인/writer stop/실행 증거가 없어 유료 이력 차단을 유지한다. SOP만으로 최종 유료 삭제가 가능해졌다고 주장하지 않는다.
5. **독립 복구:** 실제 DB/키 세대·외부 보관·현재 purchase/deletion watermark와 v2/v3 호환 rollback 증거가 필요하다. 합성 lab은 운영 adapter가 아니다.
6. **Play·산출물:** RELEASE-001 당시 APPEAL_PENDING/11월29일 경고 유지, 이번 재조회 없음. 최종 Console 상태·동일 signer88 AAB·실기기 로그인/전환·녹음/노트/집계/복원/결제/AI QA와 제출 gate가 남는다.

**ONE CLEAR OWNER ACTION:** 리뷰 후 기존 비용 범위의 독립 보관 위치·담당자·정확한 대상을 지정해 전체 DB+키 세대 외부 백업 및 네트워크 차단 격리 복원 리허설1회를 승인한다. 승인서 필드·순서·중단조건은 운영 준비서에 있다. 이 문서 자체는 DB/키 접근·복원·배포 승인서가 아니다. 실서명·실거래·운영 배포·공개 게시도 별도 검토가 필요하며11/06·11/10 일정을 보장하지 않는다.

## 실행 경계·저장공간·종료

CI/Gradle/네이티브·릴리스 빌드/실서명/실구매·환불/유료 AI/운영 DB·키 접근/Render 배포/Play 변경·게시/설치·다운로드/기존 자료 삭제는 **모두0**이다. 테스트가 이번에 만든 합성 tmp의 경로 보호된 teardown은 별도이며 원본·보존 증거 삭제가 아니다.

canonical은 지시/보고 기준을 유지했고 두 관리형 worktree는 승인된 Git SHA에서 만들었다. 과거 candidate/사본을 원본으로 쓰지 않았다. REVIEW에 필요한 후보·증거는 C등급 보존한다. [metadata](RELEASE-002-STORAGE.json): 앱1,448추적파일32,942,174bytes,서버1,454추적파일33,055,573bytes,symlink0. 새 후보 범위만 측정했고 기존 cache/node_modules 전수 스캔·재해시·정리는 없었다. 직전 같은 범위/볼륨 측정이 없어 증가/확보량을 추정하지 않는다. Jest 임시 cache 총량은 미측정이다.

보고서 일반 push·원격 확인 후 **REVIEW에서 중단한다. 다음 TASK 및 TASK-026/028을 시작하지 않는다.**
