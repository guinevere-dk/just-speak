# RELEASE-001 — Alpha87 앱 비교와 최소 출시 후보

2026-11-03 KST. **단일 권장 후보: Alpha87 기능·화면을 기준으로 고지와 버전만 반영한 최소 1.1.9(88). 현재 PRODUCTION_GO=false.** 이 문서는 소스 비교와 기존 증거 검토이며, 새 앱 수정·빌드·서명·업로드 승인이나 실행 결과가 아니다.

## 1. 비교 범위와 재현 근거

기준 작업공간에서 `npm run workspace:check`를 실행해 지정 브랜치, HEAD `25ff694ea7a274913bb83ad127ddabd3dbbb1ddc`, 앱 1.1.9/88, release82Ancestor=true를 확인했다. 시작 Git 작업 트리는 깨끗했다. `AGENTS.md`, RELEASE-001 작업 지시/기준선, STATUS/IMPLEMENTATION의 관련 출시 기록 및 STORAGE_POLICY를 읽었다.

| 기준 | Git commit | Git tree | 추적 파일 수 |
| --- | --- | --- | ---: |
| Alpha87 원본 | `5a22872d21263f33bdcb90e1b5164101fa03e68b` | `e62469c99c602f9d275835b7e4778506f59336e0` | 1,447 |
| 기존 최신 앱 검토 HEAD | `60fc2a2fa0d5f570786b7815a43f206efc9de69c` | `a71aec845434b14da804b767e75fb6d25ec54108` | 1,702 |
| 이번 비교 HEAD | `25ff694ea7a274913bb83ad127ddabd3dbbb1ddc` | `9891ad630a84064f7d2f9c747b1e25d0a88eaae6` | 1,704 |

`git diff --name-only 5a22872 25ff694`는 306개다. 분류: coordination 172, tests 63, server 23, scripts 24, docs 7, deploy 5, src/config 4, Android Gradle 2, src/dev 3, app.json 1, AGENTS.md 1, .gitignore 1. 기준선의 304개는 60fc2a2까지의 비교이며 오류가 아니다. 60fc2a2→25ff694의 차이는 coordination/CURRENT.md 및 RELEASE-001 기준선·작업 문서 3개뿐이다.

다음은 `git rev-parse <commit>:<path>`로 직접 대조한 동일 blob/tree다. 현재 설치 앱을 실행해 비교했다는 뜻은 아니다.

| 경로 | 87과 25ff694에서 동일한 Git object |
| --- | --- |
| App.tsx | `a434e3be2a0368784dd000f095aa7508d31c25bb` |
| src/features | `3cee6bb84afceab8f8fe6f2a28dcedff17d8e1e5` |
| src/accounts | `2c821ae52b4b2ddee2068b56e44f686f9ae3ecfc` |
| src/commerce | `318a853c9eaab2bcaa987e2a52a1440d8deb4a8a` |
| src/data | `e51bfdf8eefaa65aa7af4b72040ec76393074665` |
| src/services | `b4742dd6a520e090492a3c6c44fe355119beda78` |
| src/domain | `d57fc483125a62b2e777e00725391fe04693df33` |
| assets | `83972c11ae2ae018ce90b33b870ca97705dd9008` |
| android/app/src/main | `5eeb6b0174865e2158affffd4b8fbda6980f6408` |
| package.json | `0a90eac75fc701125358d4c7882c917e80f361f2` |
| package-lock.json | `2cf9b7b3409e377cb1671ca71374fd2f0bf86704` |

추가 `git diff --name-only`에서 src/ai·src/ui도 변경 0이었다. 따라서 질문노트·대본·연습·녹음·로컬 DB·계정 로그인·구매 화면의 구현을 최신화해야 할 신규 기능 차이는 발견하지 않았다. 서버 23파일의 변경을 이 동일성에 포함하거나 운영 서버에 이미 반영됐다고 해석하면 안 된다.

## 2. 실제 앱 동작과 고지 차이

| 영역 | Alpha87에 이미 있는 동작 / 최신과의 비교 | 출시 의미 |
| --- | --- | --- |
| 질문노트/연습/녹음 | features/data/services/domain 동일. 노트 UI와 저장·복원 구현 변경 0 | 최신 소스를 가져오는 이유로 신규 화면이나 DB migration을 추가할 필요 없음. 영구 녹음·재시작 실기기 검증은 별도 P0 |
| 판매 화면 | ProfileApp.tsx:40은 `billingModel:'credit-packs'`. creditPacks.ts:2~5의 5/15/30회, 2,900/6,900/11,900 KRW 동일. 약관은 자동결제 없음·구매분 만료 없음·무료 월3회 이월 없음·무료 우선·최종 생성/저장 시1회 차감 | 87은 구독 전용 앱이 아니다. 구매 UI는 이미 횟수권인데 상세 정책 일부가 구독 중심인 것이 문제 |
| 실제 결제 경계 | CreditPackMembershipSection.tsx:16, accountExperience.ts:159~173은 준비 상태·계정·선택 offer·약관 ticket·성인 여부 확인. PlayBillingModule.kt:88~134는 INAPP, 일반 `buy`, KRW/정확한 가격·계정 binding 재검증 | 안내 변경으로 새 상품/가격/자동결제나 구매 권한을 열 필요 없음. Store callback만으로 로컬 횟수를 지급하지 않음 |
| 구매 복원 | accountExperience.ts:154~158은 서버 재연결 후 구매 조회/검증. creditPackClient.ts:24~36은 서버 status와 Play 미소모 구매를 검증하고 세션 변경을 차단 | 소모된 구매의 남은 횟수는 계정 서버 원장에 의존. Play 목록 조회만으로 서버 백업·복구를 대체하지 못함 |
| 환불 | CreditPackMembershipSection.tsx:80~90은 안내·refundDebt·거래내역·환불 요청·구매 복원 제공. 앱의 계정 삭제는 환불 API가 아님 | 환불 처리/RTDN/재시작/중복 지급 방지는 현재 서버 및 공급자 E2E 증거가 필요 |
| 연령 | accountAge.ts의 정책 version2 동일. under16 온라인 이용 불가, 16~18세는 보호자 이용 허락의 본인 진술 필요. 구매 review와 실제 purchase는 모두 `19_plus` 확인 | 가입을 일괄 19세 이상으로 제한하지 않는다. 이용 허락 진술은 보호자 결제 승인 증거가 아님. 87 문구의 ‘새 구독’은 실제 횟수권 구매 제한을 충분히 설명하지 못함 |
| 계정 삭제 | AccountDeletionSection.tsx 동일. 로컬 노트·녹음·백업 자동 삭제 없음. 요청 접수와 completed를 구분하며 이메일 작성만으로 접수 성공을 표시하지 않음 | 실제 처리 담당/접수/잔여분·환불/보존·파기 완료 증거는 별도 필요 |

**삭제 경로의 중요한 범위:** 기본 ProfileApp 구성에는 `deletionRequestsEnabled`가 없다. accountExperience.ts:103은 해당 값이 `true`일 때만 인증된 삭제 요청 API를 허용한다. 따라서 기본 구성의 AccountDeletionSection은 이메일 요청 경로를 사용한다. API를 켠 합성 테스트의 성공을 Alpha87의 실제 API 삭제 접수 성공으로 보고하면 안 된다. 이 비교는 자동 API 활성화를 권장하지 않는다.

변경된 번들 고지는 정확히 다음 3파일이다. 변경 이력은 `0871dfa`(삭제/보존 문구 관련)와 `99b0dc8`(횟수권 AI 안내·v88)에서 확인했다.

| 파일 | 87 → 최신 | 최종 고지 검토 상태 |
| --- | --- | --- |
| src/config/privacyPolicy.ts | 구독 토큰/상태 중심 → 무료3회·일회성5/15/30·구매/소모/환불·과거 구독 구분. 미성년 새 유료 횟수권 제한 및 삭제 신청≠자동 환불/잔여분 처리 명시 | 본문은 제품 동작에 더 부합. `PRIVACY_POLICY_DATE='2026-10-19'`는 그대로여서 실제 개정 시행일·기존 사용자 통지 방식 미확정 |
| src/config/accountDeletion.ts | 다음 갱신을 원치 않으면 구독 취소 → 자동결제 없음, 남은 횟수·환불 확인, 과거 구독은 별도 취소/환불 | 87 삭제 화면의 횟수권 요약과 구독 중심 상세 설명 사이 모순 해소 후보 |
| src/config/aiDataDisclosure.ts | 계정·구독 → 계정·결제, 구매/소모/환불·과거 구독 구분. 16~18세 새 횟수권 제한. 안내 version4→5 | 기존 계정별 exact-version gate가 version4를 최신 확인으로 재사용하지 않음. 설정에서 열람하는 것만으로 동의/AI 전송하지 않음 |

PrivacyPolicyNotice.tsx:6~12, AiDataDisclosure.tsx:6~19, AccountDeletionSection.tsx:61~62는 이 상수를 **앱 번들에서 직접 표시**한다. 원격 HTML을 바꿔도 87의 설치 번들 문구는 바뀌지 않는다. 반대로 앱만 바꿔도 서버의 `/privacy-policy`, `/account-deletion` 내용과 운영 처리능력이 자동으로 바뀌지 않는다. 국외처리·보관기간을 법적으로 확정하거나 신규 동의 절차가 적법하다고 판정한 보고서가 아니다.

RELEASE-001 주 담당자의 당일 공개 페이지 읽기에서도 개인정보/삭제 안내에 구독·다음 갱신·미성년 새 구독 문구가 남아 있음이 확인됐다. **최소88 앱만 제공해도 이 원격 문구 불일치는 남는다.** 구체 관찰 시각/응답은 [SERVER-GO](RELEASE-001-SERVER-GO.md)와 종합 결과를 따른다. 이 사실을 최신 서버23파일 전체 배포 필요성으로 확대하지 않고, 공개 고지의 최소 교정 범위·시행일·앱과의 제공 순서를 별도 검토한다.

## 3. 판매 정책 근거와 단일 후보 결정

[TASK-009 현장 관찰](TASK-009-LIVE-OBSERVATIONS.md)은 2026-10-31 Play 직접 읽기에서 세 일회성 상품의 KRW 2,900/6,900/11,900, 활성 `buy`, 한국 판매, 거래 수량1 및 `monthly-33` 신규 판매 비활성을 기록했다. 이는 과거 관찰이며 이번 앱 분석 담당자가 현재 Play를 새로 읽은 결과가 아니다. [판매 전환 기록](../../docs/CREDIT_PACK_SALES_ROLLOUT_2026-10-25.md)은 일회성 판매 전환과 과거 만료 구독의 잔여분을 새 구매분으로 지급하지 않는 기존 정책을 설명한다. 고객별 구독·잔액·거래 내역은 이번에 조회하지 않았다.

**당일 직접 관찰(2026-11-03 KST, 22:24 집계; 개별 클릭 시각 미측정):** Play 상품 목록과 상세에서 `verory_coaching_5/15/30` 각각 활성 `buy`·대한민국 판매·2,900/6,900/11,900원을 확인했다. 설명은 무료3회 우선/정상 생성 결과1회 차감/자동결제 없음/사용 전 유지였다. `verory_monthly_33` 목록은 활성 기본 요금제0개, 상세 `monthly-33`은 비활성이었다. 실제 결제나 기존 고객 잔액을 확인한 결과는 아니다. 최종 상품별 관찰은 아래 PLAY-GATES 보고서를 따른다.

당일 Play의 최신 값은 [RELEASE-001-PLAY-GATES](RELEASE-001-PLAY-GATES.md)의 시각이 있는 관찰을 우선한다. 월 무료3회는 앱/서버 정책이며 Play 상품 설정만으로 현재 지급 성공을 확인할 수 없다. 구독 요금제 비활성은 기존 고객 계약·잔액·환불이 모두 종료됐다는 증거가 아니다.

**최소88을 권장한다.** 근거는 (1) 87 소스의 실제 상품 UI가 이미 횟수권이고, (2) 당일 직접 Play 확인도 같은 일회성 상품이며, (3) 87의 번들 고지에 구매 종류·미성년 결제·삭제 후 잔여분 안내 차이가 존재하기 때문이다. 기존87 그대로 승격은 이번의 권장 후보가 아니다. 현재 상품이 바뀌었다면 87로 자동 전환하지 않고 고지·상품 일치 검토를 다시 한다. 현재 후보 추천은 정책·운영·실기기 P0 통과를 조건으로 하며 출시 GO가 아니다.

## 4. RELEASE_FREEZE_SOURCE와 최소 파일 목록

`RELEASE_FREEZE_SOURCE`의 제안 정의: **Alpha87 commit `5a22872d21263f33bdcb90e1b5164101fa03e68b`의 사용자 기능·화면·네이티브 구현·의존성 + 아래 6파일의 검토된 차이.** 현재 전체 `25ff694`를 그대로 앱/서버 릴리스 입력으로 승인한다는 뜻이 아니다. 이 합성 후보는 아직 만들지 않았으므로 새 candidate commit/tree SHA·AAB는 **없다**. 실제 구현 승인 후 별도 커밋으로 동결·diff 검토해야 한다.

| 최소 수정 파일 | 허용할 내용 |
| --- | --- |
| app.json | version 1.1.9, Android versionCode88; package 기존 `com.justspeak.app` 유지 |
| android/app/build.gradle | versionName1.1.9/versionCode88 두 값만 |
| src/config/appVersion.ts | APP_VERSION1.1.9/ANDROID_VERSION_CODE88 |
| src/config/privacyPolicy.ts | 현재 횟수권/미성년/삭제 고지 차이 및 최종 승인된 시행일·통지 문안. 날짜를 자동 소급/확정하지 않음 |
| src/config/accountDeletion.ts | 현재 일회성 구매·남은 횟수·환불/과거 구독 구분 |
| src/config/aiDataDisclosure.ts | 현재 구매정보·미성년 제한·안내version5 |

현재 25ff694의 3고지 blob은 privacyPolicy `882e6de406d8f6a4ba02a97749d5b8a956b9fcf8`, accountDeletion `93675b218d50fe55ef76a488ea72143a85682879`, aiDataDisclosure `28986f05b5b4ea5b718da197ec62be79cf587cb4`다. 이는 비교용 원문 고정값이며 시행일 등이 승인 후 바뀌면 다시 동결해야 한다.

`android/app/local-fast-development.gradle`의 최신 차이는 devLocal 인증/AI/결제 flag OFF, 허용 flag 검사 강화, `bundleDebug`의 공유 `preDevLocalBuild` 예외다. 사용자 화면·결제 기능 변경은 아니다. 87의 기존 서명 경로가 성공한 이력이 있고 이번에는 새 Gradle graph를 실행하지 않았으므로 **최소 제품 patch의 필수 7번째 파일로는 지정하지 않는다**. 향후 승인된 빌드 계획에서 이 guard가 꼭 필요함이 입증되면 별도 검토 후 추가한다. TASK-026/028·CI R3를 재개하는 근거로 사용하지 않는다.

최신 src/server 23파일·dev preview 3파일·격리 CI/빌드 도구 전체는 위 앱 수정 목록에 넣지 않는다. 기존 학습 DB/오디오 migration이나 새 UI도 추가하지 않는다. 서버 P0 수정은 [SERVER-GO](RELEASE-001-SERVER-GO.md)에서 실제 live 소스 기준으로 별도 판단한다.

## 5. Alpha87의 재사용 가능한 출시 근거와 한계

[공식 87 출시 기록](../../docs/releases/1.1.8-87.json)의 값:

- source: `5a22872d21263f33bdcb90e1b5164101fa03e68b`; package `com.justspeak.app`; versionName1.1.8/versionCode87.
- AAB 26,418,191bytes, SHA256 `dc252905989b66a9786ed4562168fe8feda5c69b6549203d7e492d8903643a63`.
- upload certificate SHA256 `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0`.
- 동결469파일, compiled source246개 일치, ARM64, 기존 권한/아이콘25개 동일, privateArtifactsBundled0. focused8묶음97검사 및 TypeScript PASS.
- 전체 테스트2회는 최종 집계 없이 종료: **full suite PASS 아님**. Expo Doctor19/21. 실제 구매·유료 AI·실기기 시각 QA·설치/개인데이터 변경 없음.

이는 **기록에 있는 과거 검증**이다. 이번에 AAB를 열거나 다시 해시하지 않았고 인증서/manifest를 재검증하지 않았다. 서명 키·Firebase 설정도 읽지 않았다. 87 JSON의 10-26 07:54 ‘검토 중’은 당시 값이며, 10-31 직접 관찰 및 RELEASE-001 당일 Play 조회의 ‘87 테스터 제공’과 시간 순서상 모순되지 않는다.

최소88은 별도 산출물이므로 승인된 빌드에서 동일 upload certificate, 실제 package/versionCode88, ARM64/권한/번들 포함 파일·고지version5를 다시 확인해야 한다. 기존97 PASS나 TASK-018 Debug AAB는 새 Play 서명88의 검증을 대신하지 않는다. 버전88 충돌도 업로드 직전에 다시 확인해야 한다.

## 6. 남은 P0와 검증 구분

| P0 | 현재 결론 | 종료에 필요한 증거 |
| --- | --- | --- |
| 상품·고지·시행일 | 최소88 필요. 정책 개정일/기존 사용자 통지 미확정 | 당일 실제 판매상품·서버 정책과 최종 3고지 일치, 시행일·고지 책임자 확정, 앱/공개 페이지 제공 순서 |
| 계정/연령/녹음/DB | 비교 대상 소스 동일. 이번 분석에서 테스트·기기 조작 안 함 | RELEASE-001 집중 합성 결과 + 기존 사용자 데이터를 보존하는 Flip5 실제 로그인/전환·녹음 후 재시작·노트/중복집계 QA |
| 구매/무료3/AI/환불·복원 | 클라이언트 경계는 정적 확인. 현재 서버/Play E2E 미확인 | 승인된 계정/예산 범위에서 지급·최종 결과 차감·중복/취소/실패 복구·계정 전환·restore·환불/RTDN 확인 |
| 삭제 | 기본 앱은 이메일 접수 경로. 접수≠실행/완료 | 지원 채널 수신/응답 책임자, 삭제 요청 상태 추적, 잔여 구매분/과거 계약·보존/파기 절차와 증거. API·executor 활성화는 별도 검토 |
| 서버/복구 | 최신 앱 branch와 live server가 다름 | 실제 live 계약/운영 능력, 독립 백업·복원 및 실패 복구. 메트릭/health200만으로 해결되지 않음 |
| 서명/배포 | 새88 서명 산출물 없음 | 승인된 소스 고정·실제 signer/manifest 검증·Play 계정 정상/프로덕션/정책/사전 검토 결과 |

이번 분석 담당자가 실행한 검증은 workspace 경로/계보 검사와 읽기 전용 Git·텍스트 비교다. 단위/통합 테스트는 별도 담당 결과를 따르며 이 문서에서 새 PASS를 만들어내지 않는다. 기능/고지/서버 위험과 관계없는 DEX 최적화·광범위 폴더블 UI·신규 CI는 이 최소 후보의 필수 변경으로 추가하지 않는다.

## 7. 실행·보존 기록

앱/서버 코드 수정0, 빌드0, CI0, 다운로드0, 서명0, Play 변경0, 실거래/환불/AI0, 운영 API/DB 접근0, 삭제0, commit/push0. 이번 하위 작업의 신규 산출물은 이 보고서1개뿐이다. `coordination/reports` 공식 증거로 C등급 보존한다. 임시 격리 공간·새 캐시를 만들지 않았고 기존 산출물/보호 입력을 재귀 해시·삭제하지 않았다. 작업 종료 시 이 파일의 metadata만 확인하며 작업공간 전체 용량 증감은 별도 담당 종료 기록을 따른다.

**NO_PLAY_PUBLISH / NO_RELEASE_SIGNING / NO_LIVE_DEPLOY / NO_REAL_PURCHASE / TASK-026 HOLD / TASK-028 HOLD.**
