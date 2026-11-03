# RELEASE-002 — 최소88 앱 고지 수정 및 오프라인 검증

2026-11-03 KST. **SOURCE_DRAFT 검토 가능 / SIGNED_PLAY_AAB=false / PRODUCTION_GO=false.** 실제 고지 3파일을 수정했고 TypeScript와 집중 17묶음 166검사를 통과했다. 개인정보 개정안의 실제 공개일·시행일을 만들어내지 않았다. 해당 날짜와 공지 책임자의 확정, 앱/웹의 실제 공개 증거는 출시 전 남은 조건이다.

## 1. 입력과 수정 경계

- 작업 기준 폴더의 `npm run workspace:check` 통과: `codex/isolated-learning-transfer`, 시작 HEAD `ced1dd4bb1cc214576b620d03d0c466f44213c4c`, 1.1.9/88, release82Ancestor=true.
- 앱 격리 브랜치 `release/minimal-88-20261103`, 작업 시작 HEAD `b3acfa1880a4ec2a3344031cb05dca24cdbf7f8f`, 부모 Alpha87 `5a22872d21263f33bdcb90e1b5164101fa03e68b`.
- 시작 HEAD와 Alpha87의 제품 차이는 `app.json`, `android/app/build.gradle`, `src/config/appVersion.ts`, `src/config/privacyPolicy.ts`, `src/config/accountDeletion.ts`, `src/config/aiDataDisclosure.ts` **정확히 6파일**. 이번 추가 제품 변경은 그중 고지 3파일 안에 한정했다.
- 테스트는 기존 `tests/security/aiDataDisclosure.test.ts`의 v4/구독 제목 기대값 2곳을 이미 승인된 v5/결제 제목으로 교정하고, `tests/security/release88Disclosure.test.ts`에 3검사를 추가했다. 구형 테스트를 제외하거나 제품 동작 검사를 약화하지 않았다.
- App.tsx, features/accounts/commerce/data/services/domain/ai/ui, assets, Android main, package.json/lock, upload signing Gradle 및 두 공개 서명 정책을 Git tree/blob으로 대조해 Alpha87과 동일함을 확인했다. 미커밋 제품 변경도 3고지 외에는 없다.

| 제품 파일 | Alpha87 blob | 검증한 후보 working blob |
| --- | --- | --- |
| app.json | `72a0c8d595d42860f15c24673d361ac21448c8ce` | `b9d210d61e45ba261dbbec8c27b6e01eb9b717f2` |
| android/app/build.gradle | `cc34244c0522163c9c0c5c8e2e78519e295050f5` | `e0d3ba788ead6337c6572f19b0f287ad9047a996` |
| src/config/appVersion.ts | `b29d074ae1c1af8b9ef81e947da216f1a4c118cc` | `8e89040e9bff0646c2c9a3fa71b516f4d0f7e274` |
| src/config/privacyPolicy.ts | `94f0f7243fdd657a3cd67a6606f8e6bc28bed4b3` | `7369af0e675de5346624032cd2db635128573e25` |
| src/config/accountDeletion.ts | `4cd7c8c6af6074b6efe4fd8e323a6ec81f2ec487` | `db92a14f6c8b7885f16c10a1878991c243a2325e` |
| src/config/aiDataDisclosure.ts | `5168a2ad6274104d1c7bc74ca7ab692038c3cf22` | `57572fafd3cf6b2ca451c671c0ce2e296de61364` |

커밋·push와 최종 원격 SHA 확인은 주 담당자가 수행하고 RELEASE-002-RESULT에 기록한다. 이 하위 작업은 커밋·push를 실행하지 않았다.

## 2. 실제 코드 수정과 날짜 판단

`PRIVACY_POLICY_DATE='2026-10-19'`를 새 횟수권 고지의 시행일로 계속 표시하던 부분을 수정했다.

| 구분 | 코드 값 / 근거 |
| --- | --- |
| 종전 방침에 표시된 시행일 | `PRIVACY_POLICY_PREVIOUS_EFFECTIVE_DATE='2026-10-19'` |
| 종전 방침의 확인된 공개 이력 | STATUS:391 및 IMPLEMENTATION:313의 2026-10-19 21:46 KST `/privacy-policy` 200·검토 HTML 일치 기록. 보관된 기록에서 확인한 공개 시점이며, 이번 개정안의 공개 증거가 아니다. |
| 이번 개정안 작성일 | `PRIVACY_POLICY_DRAFT_DATE='2026-11-03'`. 소스 작업일만 나타낸다. |
| 이번 개정안 실제 공개일 | `PRIVACY_POLICY_PUBLISHED_DATE=null`. 실제 게시하지 않았다. |
| 이번 개정안 시행일 | `PRIVACY_POLICY_EFFECTIVE_DATE=null`. `PRIVACY_POLICY_DATE` 표시는 `미정 (개정안)`이다. |

앱 방침 첫 항목에 위 날짜와 변경 요약을 표시했다. 공개 HTML의 기존 DATE import는 유지되어 동일한 `미정 (개정안)`을 렌더링한다. 새 날짜를 소급 적용하거나 11월10일 목표일을 시행일로 간주하지 않는다. **이 초안 표시 상태는 출시 완료가 아니며 날짜 확정 전 서명/공개 입력으로 사용하지 않는다.**

개인정보 및 삭제 고지의 자동결제 없음은 **현재 판매하는 횟수권**에 한정했다. 3고지 모두 안내 개정만으로 과거 구독 계약·잔여기간이 변경되거나 종료되지 않는다고 명시했다. 가입/이용 16세 이상, 16~18세 보호자 이용 허락의 본인 진술, 미성년 신규 구매 제한, 요청 접수와 삭제 완료의 구분은 유지했다. 구독 데이터를 삭제하거나 횟수권으로 임의 변환하는 코드는 추가하지 않았다.

AI 안내 버전은 후보의 5를 유지했다. 이미 공개하지 않은 v5 후보 내 설명 보강으로, 새 v6이나 전역 동의 초기화를 만들지 않았다. v4 계정은 다음 AI 요청의 기존 확인 경로를 거친다. 설정 열람·취소·다른 계정의 저장된 확인은 해당 계정의 전송을 허용하지 않는다.

최종 보완에서는 AI 고지의 앱 서버 보관 문구를 서버 v3 정산 기록과 맞췄다. 1시간 후 정리하는 것은 **복구용 결과 본문·결과 식별자·해시**이며, 중복 요청·중복 차감 방지와 정산 검증에 필요한 **최소 결과 식별자·검증 해시**는 별도 정산 기록에 보관한다고 구분했다. 서버 `accountAiResults.ts`의 TTL stage 정리와 `ai_settlements`의 검증된 성공 영수증 메타데이터 보존을 읽어 대조했다. 새로운 수집 목적·본문 보존기간을 추가한 것이 아니며, 별도 기록의 보존 근거·기간은 기존 개인정보처리방침 안내를 따른다. 앱·서버의 최종 AI 고지 blob은 위 표와 같고 바이트가 일치한다.

### 공개/통지안과 남은 담당자 결정

**ONE CLEAR OWNER ACTION:** 운영자(DK Soft)가 공개일 P·시행일 E와 공지 담당/채널을 확정하고, 종전 방침을 보존한 상태에서 앱과 공개 웹에 같은 변경 요약을 제공한 증거를 남긴다. 이후 P/E를 상수와 날짜 회귀 테스트에 반영해 다시 동결한다. 서버 후보의 3개 config 파일에도 위 동일 blob의 내용을 반영했으며 공개 페이지를 실제 배포하는 것은 별도 승인 단위다.

검토용 공지 문안:

> 개인정보처리방침 개정 안내 — 공개일 [P], 시행일 [E]. 무료 월 3회와 일회성 5·15·30회권의 구매·소모·환불 정보, 미성년 신규 횟수권 구매 제한, 계정 삭제 시 남은 구매분과 과거 구독의 별도 처리 안내를 명확히 합니다. 이번 안내 개정만으로 과거 구독의 계약·잔여기간을 변경하거나 종료하지 않습니다. 변경된 AI 처리 안내는 다음 AI 요청 전에 확인할 수 있으며, 열람만으로 동의하거나 AI 요청을 전송하지 않습니다. 자세한 변경 내용과 이전 방침은 개인정보처리방침에서 확인해 주세요. 문의: support.dksoft@gmail.com.

P/E·이전 방침 연결·실제 게시 여부가 확정되기 전 위 문안을 공개 완료로 취급하지 않는다. 앱의 기존 AI 확인은 AI 전송 전 확인 경로이며, 모든 사용자에게 개정 공지를 발송한 증거나 국외 이전 동의 적법성 판단을 대신하지 않는다. 별도 이메일·푸시를 전송하지 않았고 신규 공지 UI도 구현하지 않았다.

공식 근거는 2026-11-03 읽기 기준 [개인정보 보호법 제30조](https://law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1020398435)의 변경 방침 공개 및 계약과의 관계, [Google Play 계정 삭제 FAQ](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en-EN)의 삭제 요청 경로·별도 단계·보존 안내 요구를 확인했다. 이 검토만으로 임의의 7일/30일 공지 기간이나 처리 완료 기한을 정하지 않았다.

## 3. 검증 결과

주 담당자가 준비한 [오프라인 검증 harness](RELEASE-002-VALIDATE.cjs)를 사용했다. 후보 소스를 대상으로 이미 설치된 패키지를 읽기만 하며 설치·다운로드·정션·네이티브 빌드가 없다. 환경값을 제거하고 `.env` 읽기를 차단하며 테스트는 로컬 HTTP 외 실제 fetch를 차단한다. 테스트별 주입된 합성 fetch/Play/provider만 사용했다.

- TypeScript: **654파일, diagnostics 0, exit 0**. 증거 [APP-TYPECHECK.log](RELEASE-002-APP-TYPECHECK.log).
- Jest: **17묶음/166 PASS, 0 FAIL, 0 SKIP**, 53.926초, exit 0. 증거 [APP-TESTS.log](RELEASE-002-APP-TESTS.log).
- `git diff --check`: 통과.
- 별도 담당자가 실행한 creditPacks 31검사는 이 166건에 포함하지 않았다. 전체 suite PASS를 주장하지 않는다. lock과 설치 패키지를 바꾸지 않아 Expo 설치/Doctor를 다시 실행하지 않았다.

| 집중 묶음 | 검사 수 | 검증 대상 |
| --- | ---: | --- |
| release88Disclosure | 3 | 앱/웹 미공개 날짜, 현재 상품/과거 구독 구분, v4→5의 명시적 재확인과 다른 계정/로컬 메타데이터 보존 |
| aiDataDisclosure | 25 | 정확한 현재 버전, 실패 시 전송 차단, 취소/중복/저장 확인, 열람 무동의, SQLite 재개방 |
| accountDisclosureScope | 8 | 계정별 확인 분리, 계정 변경·지연 응답 차단 |
| privacyControlsUi / privacyPolicyRoute | 6 / 1 | 설정 열람 무동의, 오프라인 공개 HTML·인증 경계 |
| accountAgePolicy / accountAgeUi | 11 / 7 | 미성년 이용 허락과 신규 구매 제한 |
| creditPackUi / creditPackExperience | 13 / 4 | 준비된 구매 조건·가격, 서버 잔액, 복원/스토어 장애 경계 |
| accountDeletionClient / accountDeletionUi | 3 / 11 | 기본 disabled API, 메일 요청 경로, 요청/완료 구분, 기기 자료 보존 |
| accountRecovery / localVault | 16 / 17 | 로그인·계정 전환·복구 및 로컬 DB/녹음 경계 |
| restoredSavedFeedback / recordingDraft / nativeVaultRecordingRealScope | 9 / 21 / 1 | 복원된 녹음·피드백, 녹음 초안·영구 저장 및 합성 실제 파일 범위 |
| androidSigning | 10 | 공개 정책과 합성 signer 입력 검증; 실제 키·APK/AAB 검증은 아님 |

재현 형식: `node RELEASE-002-VALIDATE.cjs <승인된 앱 후보> <기존 설치 node_modules> typecheck` 및 같은 인자 뒤 `test <위 테스트들의 tests/...test.ts 경로>`. 모든 실제 경로와 실행 출력은 로컬 실행 기록에 있다.

## 4. 상품·서명 경계와 남은 실제 QA

- 소스 package `com.justspeak.app`, versionName **1.1.9**, versionCode **88**이 app.json/Gradle/config에서 일치한다.
- 앱 카탈로그는 `verory_coaching_5/15/30`, KRW **2,900/6,900/11,900**. 무료 월3회·무료 우선·이월 없음·일회성 자동결제 없음·구매분 사용 전 유지 안내를 검사했다. Play 활성 `buy`와 monthly-33 신규 비활성은 **RELEASE-001 당시 직접 관찰**을 참조한다. RELEASE-002에서는 Console을 재조회하지 않았으므로 이 보고서는 현재 원격 상태의 새 확인 결과가 아니다.
- 서명 정책은 Alpha87과 동일. 공개 upload SHA256 `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0`와 앱서명 SHA256 `CF31291854BE72B363C2CA93D7E164C37FFC797EF2CF5D7294E21AD8971D115B`를 구분한다. Gradle의 기존 외부 키·자격·인증서·configuration cache/debug log 가드를 정적으로 읽었다. 실제 키·개인 설정·AAB를 열지 않았다.
- 이 합성 결과는 Flip5 실제 로그인/전환·녹음 후 앱 재시작·재생·질문노트 및 10회/다시 말하기 완료 집계, 실제 백업 복원·Play purchase/RTDN·AI 결과 차감을 대신하지 않는다. 승인을 받은 실서명 산출물과 실기기 QA는 별도 GO가 필요하다.
- 계정 삭제 API default disabled를 유지했다. 유료 계정 삭제·환불·외부 제공자 및 백업 파기는 서버 SOP와 실제 담당자의 처리 증거가 필요하다. 메일 앱 열기를 접수 완료로 간주하지 않는다.

## 5. 서버 공개 웹 후보 동기화 및 검증

주 담당자의 추가 요청으로 `release/account-p0-20261103` 서버 후보에서 고지 3개 파일에 기존 미커밋 변경이 없음을 먼저 확인한 후 앱 후보의 정확한 바이트를 복사했다. 위 표의 개인정보/계정 삭제/AI 고지 working blob 3개가 앱과 서버에서 모두 일치한다. 서버의 다른 담당자 파일은 수정하지 않았다.

기존 `src/server/accounts/privacyPolicyPage.ts`와 `accountDeletionPage.ts`는 config를 직접 import하므로 렌더러 코드는 변경하지 않았다. 실제 LIVE HTML을 바꾸거나 게시하지 않았다. 기존 `tests/security/aiDataDisclosure.test.ts`의 제목·버전 기대값만 앱과 동일하게 교정하고, `tests/security/release002PublicNotices.test.ts`를 새로 추가했다.

서버 후보 별도 **3묶음/28 PASS, 0 FAIL, 0 SKIP**, 10.261초, exit 0. `aiDataDisclosure` 25건, `privacyPolicyRoute` 1건, 신규 `release002PublicNotices` 2건이다. 공개 방침의 미공개 날짜·현재 횟수권/과거 구독 구분, 삭제 페이지의 메일 접수/완료 구분·기기 자료 보존·별도 구독 취소/환불 경로·기존 구독 관리 링크를 검사했다. 증거 [SERVER-WEB-TESTS.log](RELEASE-002-SERVER-WEB-TESTS.log). 동일 이름 26건이 앱 후보에서도 실행됐으므로 앱166건과 서버28건을 독립 기능194건으로 합산하지 않는다. 서버 전체 TypeScript 및 구매/AI/복구 검증은 해당 담당자의 최종 결과를 따른다.

최종 보관 문구 보완 후에는 기존 `aiDataDisclosure`의 복구 고지 검사에 복구용 자료 삭제/최소 정산 식별자·해시 보존/별도 근거·기간을 확인하는 assertion 4개를 보강했다. 필요한 묶음만 다시 실행하여 **앱 2묶음/28 PASS(37.112초)** 및 **서버 2묶음/27 PASS(37.055초)**, 모두 0 FAIL/0 SKIP·exit 0을 확인했다. 각각 AI 고지와 앱 최소88 고지, AI 고지와 서버 공개 고지 검사다. [앱 최종 보관 고지 증거](RELEASE-002-APP-RETENTION-NOTICE-TESTS.log), [서버 최종 보관 고지 증거](RELEASE-002-SERVER-RETENTION-NOTICE-TESTS.log). 기존 검사의 재실행이므로 새로운 독립 검사 수로 합산하지 않는다. 이번 후속 변경은 문자열과 관련 기대값뿐이고 제품 6파일 경계를 유지했다.

## 6. 실행 및 보존

앱 제품 수정3/테스트 수정1·추가1, 서버 config 동기화3/테스트 수정1·추가1, 본 보고서와 검증 로그5개를 만들었다. 보고서·테스트 증거는 C등급으로 보존한다. 후보 체크아웃·공유 의존성은 삭제하지 않았다. 합성 테스트는 기존 fixture의 임시 DB/오디오만 사용하며 테스트 자체의 정상 teardown을 수행한다. 기존 사용자 자료·운영 데이터·공식 산출물 삭제는 0이다.

최초 종료 metadata: 로그3개 68/3,817/937bytes, 새 앱/서버 테스트 5,409/3,037bytes로 합계 13,268bytes였다. 후속 보완의 새 로그2개는 724/732bytes(합계 1,456bytes)이며 이 보고서 크기는 최종 저장 후 metadata로 별도 확인한다. 기존 수정 파일과 격리 체크아웃 전체의 직전 동일 범위 실측은 없어 전체 용량 증감은 비교하지 않았다. 이번 변경 범위에 새 node_modules·대용량 캐시·빌드 산출물은 없으며 삭제 제안 대상도 없다.

서명0 / 네이티브·릴리스 빌드0 / CI0 / 설치·다운로드0 / Play 변경0 / 운영 배포0 / 실제 구매·환불0 / 유료 AI0 / 운영 DB·키 접근0 / commit·push0. TASK-026/028 HOLD 유지. 이 하위 작업의 새 파일 metadata와 용량은 종료 시 기록하며 전체 작업공간 반복 재귀 조사·재해시·정리를 실행하지 않는다.
