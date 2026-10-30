# TASK-007 결과보고서

- 상태: **REVIEW — ChatGPT 검토 대기**. Codex 자체 PASS 없음.
- **PRODUCTION_GO=false**. Play AAB·운영 출시·실계정/결제/삭제 승인 없음.
- 작성일: 2026-10-31 (Asia/Seoul).
- 시작 SHA: `97af9d7055fedcb0e048070034f6797e77b8a9f6`.
- 구현 SHA: **`36ded1994dea47b446fcaf50da53fb3b830865f7`**.
- 브랜치: `codex/isolated-learning-transfer`.
- 권장 모델: GPT-6 Astra / High. 실제 모델·추론 수준을 독립 확인하거나 세션에서 전환하지 않았으므로 해당 모델을 사용했다고 단정하지 않는다. 하위 에이전트 사용 없음.

## 실제 변경

**비밀 Firebase 입력 없이 인증이 닫힌 devLocal APK를 빌드하고 새 Android 에뮬레이터에서 실제 안내 화면을 검증했다.** 기존 QA AVD·개인 기기를 사용하지 않았다.

TASK-006의 Firebase 오류는 입력 부재가 아니라 **생성 출력이 허용된 android/build 밖에 있었기 때문**이다. 입력 없는 debug/OFF XML 생성은 원래 지원됐다. 지난 보고서의 입력 부족 설명을 이번 재현으로 정정하며 Firebase 검증 함수는 완화하지 않았다.

구현 파일 5개:

- `scripts/androidIsolatedQa.cjs`: offline devLocal 리소스/APK 빌드, 환경·인자·현재 autolinking cache 프리플라이트, 고유 출력과 로그.
- `scripts/androidIsolatedQa.init.gradle`: 프로젝트/포함 빌드/CMake 출력 격리, devLocal·인증 OFF 경계와 암묵적 외부 입력 차단.
- `android/app/local-fast-development.gradle`: verification/AI/billing native flag 명시 OFF, 관련 true·비정상 flag 거부.
- `tests/accounts/androidIsolatedQa.test.ts`: 환경/CLI/stale cache/출력 경로/무입력 OFF/auth·release 우회 거부의 합성 검사10개.
- `.gitignore`: 생성 Android Kotlin 캐시 제외. 기존 캐시는 삭제하지 않음.

긴 CMake 경로의 Windows Ninja 오류는 작업 전용 짧은 staging으로 해결했다. 앱 UI·정책 본문·시행일·가격·상품·버전·서버 API·AI 모델·보존 규칙·Play/Firebase/signing 정책은 변경하지 않았다. 기존 Play wrapper는 실행·수정하지 않았다. 1.1.9(88)를 유지했다.

## 네이티브 및 화면 결과

명령·실패 원인·출력 격리·권한·화면별 상세는 [NATIVE-QA](TASK-007-NATIVE-QA.md), APK/로그/캡처 SHA256은 [NATIVE-EVIDENCE](TASK-007-NATIVE-EVIDENCE.json)에 있다.

| 항목 | 실제 결과 |
| --- | --- |
| Gradle | 무입력 Firebase 비활성 리소스 및 assembleDevLocal offline 성공 |
| APK | com.justspeak.app.dev / devLocal / 1.1.9.local-dev(88) / debuggable / x86_64 |
| bytes / SHA256 | 56,073,720 / `36b4dd663df8bc3655c53b334e6ade8b4408e1c5749b82d122715c1d718a53eb` |
| 서명 | APK v2 Android Debug 검증. Play 서명 검증 아님 |
| 인증·구매 | native flags OFF, APK auth/vault/google bool=false. Firebase app/API/Web client string 리소스 없음 |
| 기기 | 새 Task007Isolated / emulator-5574 / Android36 google_apis x86_64. 최초 설치만 수행 |
| 실제 UI | 320/360/600dp, font_scale1.8. 개인정보26장+AI30장=본문56장 전체 이미지 검토. 결제 안내3폭, 닫기·Back·마지막 문장/버튼 확인 |
| 종료 | 1080×1920 / density420 / font1.0 복원 재조회. Wi-Fi/data OFF 유지. 이번 AVD·Metro만 종료, 자료 보존 |

전체 캡처85개에는 초기 연결 오류·로딩·개발 메뉴 등 진단 캡처도 포함한다. 85개 모두 정책 화면 통과로 집계하지 않는다. 확인한 본문에서 가로 잘림·말줄임·겹침을 발견하지 않았다. 좁은 폭의 버튼은 여러 줄로 늘어 읽을 수 있었다. 자동결제 없음, 미성년 새 횟수권 제한, 보호자 이용 허락≠결제 승인, 접수≠삭제 완료를 실제 안내에서 확인했다.

**전용 구매 가격표·인증 잔액·AccountDeletionSection/삭제 요청·가입 연령 입력·AI 요청 동의 확인/취소는 INACCESSIBLE_NO_AUTH 또는 NOT_VISUALLY_VERIFIED**다. 게스트 구매 버튼은 비활성이며 계정 메뉴에는 로컬 자료 안내만 있다. 로그인·계정 미리보기나 가짜 인증으로 우회하지 않았다. 읽기 전용 Modal의 닫기/Back을 실제 AI 전송 동의·삭제 실행 검증으로 확대하지 않는다.

## 테스트와 실패 이력

- `npm run workspace:check`: PASS, 정규 폴더·브랜치·release82 계보·1.1.9(88).
- `npx tsc --noEmit`: PASS. 최종 변경 테스트 뒤 재실행 성공.
- 관련 Android 격리/Firebase/로컬 개발/서명/Play wrapper5파일: 초기63 PASS. 이후 CLI 거부3개 추가 후 새 검사 파일 최종10 PASS. 전체에 중복 가산하지 않음.
- 최종 분할 Jest: **254 고유 파일, 253 PASS / 온라인 전용 파일1 SKIP; 2,898 tests PASS / 0 FAIL / 온라인2 SKIP; 누락0**.
- `node --check scripts/androidIsolatedQa.cjs`, `git diff --check`: PASS.

전체 분할 실행은 한 번에 성공하지 않았다. batch002/031은 Windows exit3221226505·JSON 없음으로 해당24파일을 개별 재실행했다. batch019의 serverSnapshot 한 테스트는5000ms timeout과 합성 임시 폴더 정리 EPERM이 발생했다. 소스/timeout을 변경하지 않고 파일을 단독 재실행해31 PASS를 확인했다. 새 검사 파일은 초기7개 결과를 최종10개로 교체했다.

[TESTS.json](TASK-007-TESTS.json)에 원래46회 시도·실패 이력·로그 SHA, 두 최종 교체 JSON SHA, 파일별 최종 집계를 기록했다. 원본 full-summary는2,894 PASS/1 FAIL로 보존했으며 교체 후2,898 PASS다. 의존성 변경 없이 Expo Doctor/온라인 설치는 이번에 미실행했고 과거 진단을 새 통과로 기록하지 않는다.

## 남은 조건

APK는 Metro의 index.local.ts를 실행하는 테스트 전용 .dev 앱이며 standalone 출시 앱이 아니다. CMake 고정 safe-area codegen 참조는 이번 생성본14개와 hash가 모두 일치했지만 의존성 변경 후 다시 검증해야 한다. autolinking cache가 없거나 오래된 환경은 도구가 자동 갱신 없이 중단한다.

**Play versionCode88 충돌 확인, 법률 시행일·기존 사용자 고지 승인, Firebase 안전 입력 공급, 승인된 Play signing/출력 보존, 실제 release flags, ARM64/개인 기기·라이선스 결제/RTDN·실제 AI·운영 복구/법정 유료 삭제는 별도 게이트**다. Play candidate JSON을 만들지 않았다. 운영 서비스·실제 DB/계정·Play·유료 API에 접근하지 않았다.

보고 파일은 RESULT, NATIVE-QA, NATIVE-EVIDENCE.json, TESTS.json이다. CURRENT를 REVIEW로 전달하며 최종 PASS/REWORK는 ChatGPT가 결정한다.
