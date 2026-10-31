# TASK-008 — 인증 필요 화면의 격리 devLocal 합성 미리보기 및 Android 실제 픽셀 QA

- 작성자: ChatGPT
- 작성일: 2026-10-31 (Asia/Seoul)
- 상태: **PASS (devLocal 합성 네이티브 QA 한정)**
- 권장 Codex 모델: **GPT-6 Astra / High**. 비생산 UI 확인 중심. 구매/인증 보안 경계의 실제 소스 구조를 바꿔야 하면 임의 진행하지 않고 Ultra 필요 근거를 보고.
- 저장소/브랜치: `guinevere-dk/just-speak` / `codex/isolated-learning-transfer`.
- 기준: TASK-007 ChatGPT 로컬 PASS 검토 커밋 `14656537928f6b5dd62398b2d60fdabbc50d8407` (이후 CURRENT READY 갱신 커밋은 정상).
- 정책: **PRODUCTION_GO=false**. 이번 작업은 가짜 로그인, Play 테스트 결제, 운영 서버, 실제 인증정보, 공개 APK/AAB를 구현/실행하는 작업이 아니다.

## 목표·비교 근거
TASK-007에서 비밀 Firebase 입력 없이 `devLocal` Android Debug APK (`com.justspeak.app.dev`, 1.1.9.local-dev(88), x86_64)를 합성 새 Android36 에뮬레이터에서 생성하고 개인정보·AI 안내 320/360/600dp·글자180%를 확인했다. 그러나 실제로 계정 인증이 필요한 `CreditPackMembershipSection`의 5/15/30회 가격 선택, 무료/구매/예약 잔액, 결제 불가·미성년·환불 부채, `AccountDeletionSection`의 상세·요청/취소, 계정 연령·AI 전송 확인 화면은 **INACCESSIBLE_NO_AUTH/NOT_VISUALLY_VERIFIED**였다.

이번 작업은 **이 화면들의 레이아웃과 조작을 실제 Android 네이티브에서, 영구적인 계정/권한/Play 구매 없이** 시험하기 위한 *devLocal UI-only synthetic presentation*을 구축한다. 88의 실제 Play 사용자 인증·결제 동작을 증명했다고 주장하지 않는다. TASK-007 실제 AVD/기존 QA 앱과 개인 휴대폰의 데이터를 보존한다.

## 강제 격리 규칙
1. `index.local.ts` → `src/dev/LocalDevelopmentApp.tsx` 경로의 기존 `__DEV__`, `AppBuildInfo.isDebugBuild`, `localFastDevelopmentEnabled` 세 가지 native gate를 **그대로 유지**, 미리보기 열기는 현재 `allowed && session` 이후 명시적 로컬 버튼에서만. 기존 `src/dev/LearningAccountPreview.tsx`의 합성 프리뷰 구조를 참고한다. **production `index.ts` 및 release/internalPlayRelease/실제 인증·AI·구매 분기에 preview import, build flag, 라우트가 없어야 함**을 소스/실제 빌드 구문 테스트로 증명.
2. 전용 미리보기는 `src/dev/...` 내 새 UI-only fixture (필요 최소 파일)와 기존 **진짜 React Native 화면 컴포넌트**를 재사용한다. 별도 브라우저 HTML 근사/이미지 목업을 실제 Android 화면이라고 제출하지 말 것. 기존 `CreditPackMembershipSection`, `AccountDeletionSection`, `LoginAgeDialog`, `AiDataDisclosureNotice`의 실제 렌더링을 우선한다. 불가능한 부분은 별도 `NOT_VISUALLY_VERIFIED` 표시하고 왜인지 설명.
3. fixture에 실계정/프로필/이메일/UID/구매 토큰/offer token/서비스 URL/Firebase 객체/OpenAI API 키·원본 녹음·실제 SQLite 계정 레코드 금지. **QA SYNTHETIC / 실제 계정·잔액·결제 아님**을 화면 상단과 주요 유료 시트에 명확히 표시하고, 예시 값은 고정 synthetic data만. 표면에 `qa@example.invalid` 같은 명시적 테스트 값 이외 실제 사용자의 사적 식별자를 넣지 않기.
4. 모든 결제 시도, Play/환불·지원 외부 링크, Firebase 로그인·연령 등록, AI dispatch, 실제 delete request, 백업/실자료 삭제, 원격 API/Metro 외 네트워크는 **비활성**. 단순 fake auth session/ID token/cookie를 발급하거나 실제 `AccountExperience` 인증을 우회하는 기능을 금지. 기존 UI의 `AccountExperienceHandle`를 쓰더라도 완전한 dev-only sealed presentation stub만 가능하며 `connect/loadBilling/reviewCreditPurchase/purchaseCreditPack/requestDeletion/restore/refresh` 등은 **호출 시 fail-closed**; 어떤 대체 네트워크 stub도 실제 지불·삭제·동의 접수를 성공 처리하지 않기. 해당 메서드가 자동 호출된다면 no-op 성공이 아니라 작동하지 않는 이유를 화면에 기록하고 테스트로 보장. `Linking.openURL`이 호출되지 않게 하며 가짜 성공 영수증/삭제 완료 토스트도 금지.
5. `LocalDevelopmentApp`의 기존 guest 데이터, vault, 기록·Audio·로그인 화면 미리보기 동작은 그대로. 진입 시 자동 fixture load/DB write 금지. preview 해제·Back/앱 재시작 후 합성 상태가 실제 계정/구매 데이터로 남지 않아야 한다. `com.justspeak.app`·Play 서명/Google Play Console/Render 설정·법정 보존기간 등 생산 설정 변경 금지.
6. 테스트 전후 새 AVD의 네트워크는 외부 통신 차단, Metro만 localhost:8097 가능. 기존 `Task007Isolated`, `JustSpeakQa07D` 또는 다른 개인 기기를 덮어쓰거나 `adb install -r`/uninstall/clear/snapshot 초기화하지 않는다. 신규 고유 디버그 AVD에서만 `adb install` 최초 설치. AVD 생성·실행이 불가능하면 실제 시각 검증을 성공이라 주장하지 말 것.

## 합성 상태/실제 화면 검증 항목
아래 값은 **테스트 예시이며 실제 잔액/구매/서비스 상태가 아니다**. 가능하면 UI가 이미 사용하는 프로퍼티/상태를 통과시켜 `CreditPackMembershipSection` 같은 실제 컴포넌트가 상태를 직접 렌더링하도록 한다.
- **S1 무료/유료 잔액**: 무료 3·구매 15·예약 2·총 remaining/available 각각 의미 분리, 마지막 갱신일 및 가격카드 5/15/30, ₩2,900/₩6,900/₩11,900. 구매 가능 상태를 실제 활성으로 표시하지 않고 금액은 로컬 가상 카탈로그 기준임을 표시.
- **S2 처리 중/장애**: `reserved`, 구매 pending, 새로고침/연결 실패 및 재시도 안내. 오류 동안 잔액을 0으로 표시하지 말 것. 네트워크 retry 실제 실행 없음.
- **S3 환불 부채/이용 안내**: 예시 `refundDebt>0`, 자동 결제 없음/만료 없음/무료 우선/최종 결과 시 1회/결제 후 환불 확인 등의 문구. 외부 구매 내역/환불 URI 열기 금지.
- **S4 청소년**: 만 16~18세 이용 허락 진술은 보호자 결제 동의가 아니며 새 유료 구매 제한, 만 16세 미만 가입·온라인 이용 불가, 만 19세 이상은 정책상 성인이라는 안내. 실제 연령/보호자 정보를 등록하지 않음.
- **S5 계정 삭제 상세**: 번들 `AccountDeletionSection`의 요청 접수≠완료, 노트/녹음·외부 백업 보존, 남은 구매 횟수/환불 경로, 문의처·상세 펼침/닫힘. 실제 POST/email/삭제와 completed 응답 금지.
- **S6 AI 처리 안내**: `AiDataDisclosureNotice`에서 reviewOnly 화면 및 진짜 confirm/cancel 버튼이 표시되는 스크롤 경계의 시각 상태(가능하면 버튼은 disabled로 테스트)와 버튼 동작만 검증. `AI_DATA_DISCLOSURE_VERSION=5`, 실제 acknowledgement 저장/AI dispatch를 하지 말 것.

모든 시나리오에 대해 320/360/600dp, Android font_scale 1.8에서 실제 dp 기록, Text clipping/ellipsis/겹침·가격 숫자 줄바꿈, 마지막 문장/CTA 도달, modal scroll/Back/닫기, 팝업 열기·닫기 후 화면 복귀를 검증. 같은 화면/상태를 실제로 렌더링할 수 없는 경우 `NOT_VISUALLY_VERIFIED`를 사용. **모의 상태 화면은 진짜 결제/인증 성공 E2E가 아님**을 화면 및 보고서에서 반복 구분.

## 구현·검증·스크린샷 증거
1. 최소 구현 범위: `src/dev/*` 및 `src/dev/LocalDevelopmentApp.tsx`, 테스트 파일 `tests/accounts/*` 또는 `tests/ui/*`, 필요 시 기존 `scripts/androidIsolatedQa.cjs` 호출만. 실제 계정/결제/정산 서버·네이티브 Play/서명/Google SDK 소스 수정 금지. 공통 UI 코드 수정이 필요하면 검증/이유를 보고하고 production API·business action에 영향 없는 순수 layout 변경만 허용. 모든 새 파일/테스트 실 Git 구현 커밋.
2. 확인해야 할 자동 부정 검사: devLocal native gate OFF에서 preview가 렌더링되지 않음, production entry에서 preview 의존성 없음, fake offer/토큰/네트워크/실제 결제·삭제/Linking 호출 없음, 버튼을 연타·뒤로가기·재진입/앱 재시작해도 서버/SQLite 계정/음성 사용 0, 테스트 완료 후 원본 DEV 노트/녹음 불변. Jest에서 API/Play SDK/Linking을 spy로 거절하도록 하고, Play용 앱/정식 로그인 경로와 장치 데이터에 영향을 주지 않는지 확인.
3. `npm run workspace:check`, `npx tsc --noEmit`, 관련 Jest/Android 격리/구매 UI/삭제 UI/연령/AI 안내, 가능하면 전체 분할 Jest (TASK-007 254파일/2,898 PASS가 기준이며 중복 가산 금지). `assembleDevLocal --offline`은 안전한 기존 격리 wrapper로 재사용, 원본 outputs/AVD 건드리지 않기. Gradle/SDK·Metro 설정에 변경이 필요하면 원인 및 범위를 보고하고 무단 외부 다운로드 금지.
4. `coordination/reports/TASK-008-VISUAL-QA.md`에 시나리오×폭×글자 배율의 진짜 네이티브 결과와 터치/Back·미검증 항목·실제 호출 0 근거, APK SHA/bytes, 새 AVD 종류/serial, 화면 복원/종료·개인 자료 보호를 기록. 전체 PNG는 Git 제외 고유 `artifacts/task-008-visual-*/`에 보관하고 파일별 해시·바이트·실제 화면 경로를 `coordination/reports/TASK-008-EVIDENCE.json`에 기록.
5. 이전 TASK-007에선 실제 PNG가 Git 제외여서 ChatGPT가 픽셀을 직접 확인할 수 없었다. 이번에는 **비식별 테스트 전용 화면 중 대표 4~6장**을 합성 표시만 남도록 검수/필요 시 연락처 등 공개 개인정보도 마스킹해, 사용자/결제 토큰·녹음/이메일/실계정 정보가 전혀 없는 **작고 명확히 승인된 실제 Android 캡처**로만 `coordination/reports/evidence/TASK-008/`에 함께 커밋할 수 있다. 업로드 전 그림이 실계정 화면이나 민감한 정보인지 확인할 수 없으면 **PNG를 Git에 올리지 말고 로컬 해시+미검증 범위로만 보고**. UI 사진을 다시 합성/재그려 실제 캡처로 위장 금지.
6. 실제 화면이 아닌 테스트 host·정적 source-map·HTML·에뮬레이터 초기 오류 캡처를 실제 검수 성공으로 합산하지 않는다. 모든 검증이 끝난 후 새 AVD 표시 속성 및 네트워크 차단 상태를 확인, 이번 작업의 프로세스/ADB reverse만 종료하고 QA 데이터는 보존한다.
7. `coordination/reports/TASK-008-RESULT.md`에 구현 SHA, 테스트/실화면 증거, 남은 실제 로그인/Play 가격·실결제/RTDN/AI·법률·Firebase/ARM64/AAB/운영 NO-GO와 더 이상의 로컬 프리뷰가 대체할 수 없는 **사람/운영 승인 목록**을 별도로 정리. 완료 시 `PRODUCTION_GO=false`.

## 금지
Play `com.justspeak.app` signed AAB/업로드/Alpha 상태 변경, Render/Firebase/Cloudflare/OpenAI 실제 서비스 변경, 고객/테스터 실제 신원·OTP·로컬 녹음/DB 사용·삭제/백업 이동, 실제 결제·환불/유료 AI/Google SDK 로그인, 계정 탈퇴·이메일 발송, 외부 리소스 설치/Cloud 빌드, 비밀키 조회, 기존 AVD·Android outputs 지우기, 파괴적 Git/force push. production code에서 인증/결제/연령 제한을 완화해서 preview를 여는 행위 금지.

## 협업 절차
`coordination/PROTOCOL.md` 준수. 최신 HEAD `fetch` 및 ff-only 동기화 → 지정 TASK-008만 구현/테스트 → 코드 커밋 → 결과/증거 문서와 `coordination/CURRENT.md`를 **REVIEW**로 별도 커밋·일반 push → 원격 SHA 확인. Codex는 PASS를 선언하지 않는다. 실제 시각 테스트 불가능 또는 추가 보안 변경 필요 시 최소 안전한 부분만 완료하고 해당 범위를 `BLOCKED`/미실행으로 보고.

## ChatGPT 검토
미검토. 다음 완료 보고 뒤 변경된 생산 진입경계·실제 로컬 native 캡처·테스트·데이터 비변경을 엄격히 대조하고 PASS/REWORK 결정. 그다음 단계부터 실제 Play AAB와 운영/법률 증거는 **별도 사용자 승인·현장 실행 게이트**로 전환해야 하며 합성 UI만으로 이를 대신하지 않는다.


## ChatGPT 최종 검토 — 2026-10-31

- **판정: PASS (격리 devLocal UI-only 합성 프리뷰 및 실제 Android 표시 검증에 한함)**. `PRODUCTION_GO=false` 유지. 실제 인증·Play 판매/환불·RTDN·AI 사용·동의 저장·계정 탈퇴·운영 데이터 및 Play signed AAB 승인이 아님.
- 검토 구현 커밋: `9416a7809fe5370992db8a230a980eb6c395de39`. 보고 커밋: `ac731cccecbb9d6480a1da1c440c6b96220e6569`.
- **코드 경계**: 기존 `LocalDevelopmentApp`의 `__DEV__` + native isDebugBuild + localFastDevelopmentEnabled + guest session + 명시적 버튼 뒤에서만 동적 dev-only preview 로딩. `index.local.ts` 경로와 `src/dev/SyntheticAccountPreview.tsx`·`syntheticPresentation.ts`에만 새 UI 분기. production `index.ts` 진입점/import graph, 계정/결제/AI/서버·네이티브 production flags는 무변경. 기본 syntheticExperience의 offers=[], purchaseReady=false, remote principal/token 없음; connect/loadBilling/reviewCreditPurchase/purchaseCreditPack/requestDeletion/restore/refresh 호출은 `QA_SYNTHETIC_ACTION_BLOCKED`. `sealSyntheticTree`가 외부 링크·POST·결제/AI 확인·연령 저장 등 onPress를 disabled/blocked로 치환하고 렌더된 실제 컴포넌트의 일부 읽기·닫기만 허용. 테스트에서 재사용/연타/포착된 핸들러/닫기·재진입·미리보기 시작 gate를 검증. 이 봉인 방식은 dev-only React element tree와 현 컴포넌트 shape에 한정하므로 UI event 변경 시 재검토.
- **Android 근거**: 신규 `Task008Isolated` API36 x86_64 AVD에 `com.justspeak.app.dev` / `1.1.9.local-dev(88)` debug APK 최초 설치. APK 56,073,720 bytes, SHA256 `7cc2df4b670493ce71fad64b6cd04bc532c32cf2aa40602a7004ca8c226ee0c5`; native Firebase/auth/billing/AI flags 모두 OFF. Metro 로컬 번들 해시는 별도 증거. 320/360/600dp·fontScale1.8의 10개 상태×3폭/30 조합 시각검사, 게스트 SQLite 및 합성 음원 재시작 전후 해시 불변, 기존 AVD/개인 기기·Play 자료 미접근은 결과와 NATIVE/VISUAL QA 문서의 **검증 보고**를 대조.
- **독립 시각 확인**: `coordination/reports/evidence/TASK-008/`의 실제 네이티브 PNG 6장을 GitHub에서 base64 이미지로 불러 시각 검토. 합성 라벨, 5/15/30 가격 2,900/6,900/11,900원, 불명 잔액 `—`/오류, 환불 부채4, 연령/보호자 안내, 계정 삭제 요청 안내 및 버튼 차단, AI 확인 비활성 상태를 확인. 6장 이외 원본은 로컬 Git 제외 hash 목록으로만 확인했으므로 300여 장을 독립 픽셀 재검수했다고 주장하지 않음. 긴 스크롤 전체 본문/Back·터치 경계는 Codex의 기록·UIAutomator 근거로 한정.
- **검증 증거**: `TASK-008-TESTS.json`의 고유 256파일 합계 **2,924 PASS / 0 FAIL / 온라인 전용 2 SKIP**, 파일별 집계 일치; 기존 TASK-007 2,898과 더하지 않음. Windows 3221226505로 실패한 12-file 묶음은 파일별 재검증 완료. 초기 synthetic 테스트 harness와 임시 파일 권한 문제는 보완/재실행으로 치환. 최종 focused 8파일 74 PASS. TypeScript/workspace/Gradle/실화면 스크립트의 성공은 Codex 보고 및 메타데이터에 근거하며 ChatGPT가 사용자 로컬 PC에서 재실행한 것은 아님.
- **아직 P0**: 진짜 로그인·라이선스테스트 Play 가격/구매·RTDN/환불·AI·동의 영속·계정 삭제/법적 보존·독립 백업/복원·운영 분산 fence, ARM64 Play signed AAB·Firebase 클라이언트·실기기, 개인정보 방침 개정 시행일/고지 승인, 현재 Play alpha/versionCode88 현장 확인 및 Render 현재 버전. 합성 UI는 실제 E2E의 대체가 아님.
- **다음 TASK-009**: 오프라인 결과만 더 쌓지 말고, 안전한 **Play/Render 읽기 전용 현황·증거 갭 확인 + 법률/서명/복구 승인 패키지**로 전환. 실거래·개인정보/비밀값/DB·배포·빌드·판매 변경은 사용자 별도 명시 승인이 없으면 절대 실행하지 않는다.
