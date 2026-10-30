# TASK-006 결과보고서

- 상태: **REVIEW — 문구/로컬 번들 검토 대기, native·서명·시각 QA 게이트 미완료**.
- **PRODUCTION_GO=false**, P0 정책 게이트 OPEN.
- 작성일: 2026-10-31 (Asia/Seoul).
- 기준 SHA: `8ee2d33917dea67407ccf2e1282c006d62f3e140`.
- 구현 SHA: **`99b0dc8b6b9c7e3066240760d3b36167cd9d56ca`**.
- 브랜치: codex/isolated-learning-transfer.
- 권장 GPT-6 Astra / High. 실제 모델/추론 수준은 독립 확인하지 못했으며 적용했다고 단정하지 않는다. 하위 에이전트 사용 없음.

## 실제 변경과 새 버전의 이유

Alpha86/87과 최신 Git 소스를 비교해 개인정보 Modal·삭제 상세 안내가 서버 remote 페이지 외에도 **앱 자체 번들에 포함**됨을 확인했다. 따라서 서버만 바꾸면 구 앱 안내는 그대로다. 그 밖에 최신 소스의 AI 처리 안내에도 구독 중심 표현이 남아 있었다.

`aiDataDisclosure.ts`의 제목을 계정·결제 정보로 바꾸고, 일회성 횟수권 구매/소모/환불과 과거 구독 확인을 구분했다. 16~18세의 새 유료 횟수권 제한과 보호자 이용 허락 본인 진술≠보호자 결제 승인을 명시했다. 안내 버전4→5로 기존 exact-version gate가 새 확인을 저장하게 했으며 저장 범위·계정 구분·취소/Back·품질 개선 동의 경계는 유지했다. 기존 inline feedback 동작을 유지하므로 새 자동 팝업이 항상 나온다는 뜻은 아니다.

app.json, appVersion.ts, build.gradle을 **1.1.9(88)**로 맞췄다. 이는 로컬 후보 소스 번호이고 Play의 현재 최대 버전이나 업로드 가능성을 확인한 것이 아니다. 87의 소스/출시 기록은 그대로다.

실제 구현 파일 7개:

- `src/config/aiDataDisclosure.ts`
- `app.json`, `src/config/appVersion.ts`, `android/app/build.gradle`
- `tests/security/aiDataDisclosure.test.ts`, `tests/security/inlineDisclosureUi.test.ts`, `tests/responsiveUi.test.ts`

개인정보 방침 날짜 **2026-10-19** 및 본문, 법정 보존 기간, 연령 정책, 상품 ID/가격/약관 버전, AI 모델/prompt, 결제/정산/삭제 서버 코드는 변경하지 않았다. 시행일을 승인하거나 소급 확정하지 않았다. 상세 비교·표시 경로·동시/순차 제공 위험은 [COPY-MATRIX](TASK-006-COPY-MATRIX.md)에 있다.

## Android 검증: 생성된 것과 생성되지 않은 것

**AAB 없음 / APK 없음 / signing NOT-EXECUTED / Play 업로드 없음.** `docs/releases/1.1.9-88-candidate.json`을 생성하지 않았다. 아래 파일은 native 설치 후보가 아니다.

| 산출물 | 실제 결과 |
| --- | --- |
| production Android JS | Expo export:embed 성공, 923 modules, 3 assets, 2,493,840 bytes |
| JS SHA256 | `a8a895261e6829c5c2b6eb68ce68bcc48e282aced288795882ff4875551ad66a` |
| Hermes bytecode | 설치된 로컬 hermesc 변환 exit0, 3,531,125 bytes |
| HBC SHA256 | `ffe0321046b6f4196026d02586dfe7385cdefa1406559f5d6ba80c18381f2f45` |
| 포함 근거 | 정책/버전/화면11개 source-map 내용이 현재 파일 및 최종 구현 Git blob과 정규화 후 일치. 생성 JS에서도 수정 문구/버전을 확인 |

[BUNDLE.json](TASK-006-BUNDLE.json)에 최종 구현 SHA, source-map/hash, Alpha86/87/현재 파일별 hash와 미검증 경계를 기록했다. 로컬 파일·로그는 Git 제외 `artifacts/task-006-bundle-b5bbbbba4ced46a09622f0be15351a37`에 있다. JS 번들은 구현 커밋 직전에 생성하고 최종 커밋의 해당11개 파일과 다시 대조했다. HBC는 컴파일만 했고 기기 실행 증거가 아니다. 공개용 native 인증/결제 플래그가 활성화된 최종 앱을 검사한 것으로 해석하지 않는다.

실행 명령은 dotenv/telemetry를 끄고 EXPO_OFFLINE=1 상태의 `node node_modules/expo/bin/cli export:embed --platform android --dev false --entry-file index.ts --max-workers 2 --bundle-output <새 고유 경로> --sourcemap-output <새 경로> --assets-dest <새 경로>` 및 기존 `hermesc.exe -emit-binary -out <새 HBC> <위 JS>`다. 다운로드·reset-cache·기존 출력 삭제를 하지 않았다.

### 네이티브 검증 실패와 서명 미실행 근거

기존 Gradle9.3.1·JDK·로컬 캐시로 `:app:compileDebugKotlin --offline --no-daemon --no-configuration-cache`를 시도했다. init script로 project buildDirectory 및 project cache를 고유 작업 경로에 분리했다. 첫 시도는 초기화 script 상대 경로 오류, 두 번째는 settings 단계 autolinking metadata와 변경된 buildDirectory 경로 차이였다. 절대 경로와 생성 metadata의 새 목적지 복사로 보완해 세 번째 실행에서는 56개 작업이 실행됐지만 **generateVeroryFirebaseClientResources: FIREBASE_CLIENT_CONFIG_INVALID**로 실패했다. Kotlin 완료/네이티브 빌드 성공으로 집계하지 않는다. 마지막 로그는 `artifacts/task-006-native-668da7fc387b4240a4f278a7462cfdd3/gradle.log`다.

필수 외부 Firebase 클라이언트 입력을 이번 실행에 제공하지 않았다. 승인 범위 밖 입력 탐색·읽기나 가짜 설정 삽입으로 우회하지 않았다. 기존 signed wrapper는 Console 확인 버전/외부 입력을 요구하고 로그·AAB 목적지가 고정돼 있어 기존 출력 보존과 88 확인 조건을 충족한 실행을 하지 않았다. wrapper/서명 정책/키를 바꾸지 않았고 외부 서명키·암호를 읽거나 복사하지 않았다.

package `com.justspeak.app`, 권한/서명 정책/아키텍처 설정 파일은 소스 diff에서 유지됐다. **실제 후보 certificate fingerprint/package/arm64/권한 재검증은 NOT-EXECUTED**다. 원본 키 hash 불변 검증을 했다고 주장하지 않는다(키 자체 미접근). 기존 APK/AAB나 개인 DB/녹음 경로에 출력하지 않았고 Gradle 생성 캐시/메타데이터와 고유 검증 출력만 사용했다. 기기 연결·설치·재설치·삭제 없음.

## 테스트 결과와 증거 수준

| 검사 | 결과 |
| --- | --- |
| workspace:check | 지정 폴더/브랜치·release82 계보 및 1.1.9(88) 일치 |
| TypeScript | `npx tsc --noEmit` exit0 |
| 전체 최종 중복 제거 | **253파일, 252 suites 통과/온라인1 제외, 2,888 통과/0 실패/온라인2 제외/누락0** |
| 새 검사 | 안내 문구/진술 구분1개, 320/360/600dp·180% primitive 구조3개. 총4개는 전체 수치에 포함 |
| 정책/동작 회귀 | 구매 금액/잔액·처리중·미성년 차단, 계정/키/삭제 접수, 안내 저장/취소/Back, 원본 학습/녹음 보존 및 TASK-001~004 합성 회귀 포함 |
| Expo local check | EXPO_OFFLINE=1 EXPO_NO_DOTENV=1 EXPO_NO_TELEMETRY=1의 expo install --check exit0, offline 정확성 제한 안내와 up-to-date |
| Expo Doctor | 로컬 설치 없음, 온라인 설치/실행하지 않음. 과거19/21·패치3개 권고는 87 당시 기록이며 이번 결과 아님 |
| diff 범위/공백 | 통과. 서버/개인정보 날짜/보존정책/Android manifest/서명정책 diff 없음 |

전체 Jest는 최대12파일씩 독립 프로세스·4096MB로 실행했다. batch011이 **Windows3221226505**로 JSON 없이 종료되어 해당12파일을 개별 재실행해 모두 검증했다. batch029의 inlineDisclosureUi 모의 저장소가 안내 버전4를 고정해1개 실패했다. 현재 버전을 참조하도록 수정한 뒤 `final-inline.json`의 단독1개 통과로 **이전 결과를 대체**했다. 초기 focused 검사에서도 VERSION=4 기대값을5로 갱신했으며 해당 파일은 이후 전체 실행에서 통과했다. 제품 gate를 느슨하게 바꾸지 않았다.

원본 34회+마지막 inline 재검증1회, 총35개 전체/복구 실행을 [TESTS.json](TASK-006-TESTS.json)에 기록했다. batch029의 실패·batch011 종료를 숨기지 않고 파일별 최종 결과를 한 번만 계산했다. 단일 전체 프로세스 성공을 주장하지 않으며 2,888개를 이전 TASK-005의2,884개와 합산하지 않는다. 원본 로그/JSON은 `artifacts/task-006-full`에 보존한다.

UI 증거는 Jest 컴포넌트 함수와 합성 React Native host 수준이다. 320/360/600dp·180%에서 stack·ScrollView·label 줄수 제한 없음은 확인했지만 **실제 폰트 잘림·스크롤 거리·터치·Android Back·기기 screenshot은 미검증**이다. 익명 실기기 스냅샷을 만들었다고 주장하지 않는다.

## 다음 P0 및 미실행 게이트

1. 법률/운영 승인자가 개정 시행일·고지 방식·기존 사용자 확인 정책을 확정해야 한다. PRIVACY_POLICY_DATE는 임의 변경하지 않았다.
2. 별도 승인된 최신 Play 버전/Alpha 확인 후88 충돌 여부를 결정한다. 현재88 업로드 가능성을 보증하지 않는다.
3. 외부 입력과 기존 출력 보존 조건이 충족된 로컬 native/signing 빌드, 실제 서명/package/arm64/권한 및 320/360/600dp·180% 화면 검증이 필요하다.
4. 새 앱과 서버 remote 문구를 함께 검토해야 한다. 서버 실제 배포 여부 미확인; 앱 버전 증가만으로 불일치가 운영에서 해소됐다고 주장하지 않는다.
5. 실제 유료 삭제 외부 증거·법률/잔여분/환불 처리·작업자 배출, 독립 복구와 현장 결제/RTDN/AI 검증은 TASK-005의 NO-GO를 유지한다.

허용된 로컬 소스/번들/검증을 REVIEW로 전달하며 위 native·서명·정책 게이트는 미완료로 남긴다. 최종 PASS/REWORK 및 다음 작업은 ChatGPT가 결정한다. 실제 운영 배포·공개·결제·삭제를 승인하거나 실행하지 않았다.
