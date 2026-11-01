# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 작업 ID | TASK-018 |
| 지시서 경로 | [tasks/TASK-018.md](tasks/TASK-018.md) |
| 권장 모델 및 추론 수준 | **GPT-6.1 Sol / High** |
| 현재 상태 | READY |
| 기준 작업 커밋 | 1b5ef13267c252d0df9146c521540fcec633f5f0 |
| 구현 커밋 | 대기 |
| 결과보고서 경로 | reports/TASK-018-RESULT.md (Codex 작성 예정) |
| ChatGPT 검토 결과 | **TASK-017 PASS — 실제 `assembleDevLocal` ARM64 디버그 개발 APK 빌드 및 패키지·버전·APK 서명 검증 한정**. 최초 절차/source SHA `297568d602abc664cb96af2fdb962c6dd2db79b5`, 보고 `c318c72ef0f1e4eeebbf82825f8c9e8e4131068d`, [최종 검토](tasks/TASK-017.md). `bundleDebug` AAB는 기존 Gradle 보호 정책으로 BLOCKED, taskGraph 원인 미진단. TASK-001~016의 PASS는 각 범위 한정. |
| 다음 작업 | TASK-018 — **debug AAB graph false-positive가 실제인지 진단하고**, 안전하게 입증되는 최소 Gradle guard 수정 시에만 **새 짧은 임시 복사본에서 `:app:bundleDebug` 실제 1회**, JS/Hermes·ABI 검증 |
| 기준 브랜치 | codex/isolated-learning-transfer |
| 갱신일 | 2026-11-01 (Asia/Seoul) |

## TASK-017 실제 성과

새 독립 `C:\opbuild\myopic-297568d6`에서 Node24.15/JDK21 runtime·17 toolchain, Gradle9.3.1, Android SDK36/NDK27.1, ARM64 개발 APK가 `assembleDevLocal` exit0으로 생성됨. 파일 `android/app/build/outputs/apk/devLocal/app-devLocal.apk`, 크기 **56,415,059 bytes**, SHA256 `c64b55bb24f6d76fbb0a59b0d3ab2a7b6c1622bd15295b3ce575747c6a543044`. 실제 `com.justspeak.app.dev` / `1.1.9.local-dev(88)`, ARM64 native library17, disposable debug 인증서, 디버그 표시 확인 (Codex가 SDK36 aapt/apksigner/ZIP 검증). **JS 번들 없음: Metro 전용 devLocal 개발판**, 실기기 실행/Google 로그인·AI/결제 E2E 증거 아님.

`:app:bundleDebug` 1회는 **`LOCAL_DEV_REQUIRES_ISOLATED_OFFLINE_APK`** (`android/app/local-fast-development.gradle:35`)로 exit1; AAB 미생성. 해당 gate는 taskGraph에 devLocal 관련 작업과 bundle/release가 같이 보일 경우 차단. 실제 mixed variant인지 불필요한 cross-variant task wiring인지는 **원인 미검증**. 기존 정책을 지우거나 bypass하면 안 된다.

후보 파일은 C: `C:\opbuild\myopic-297568d6\android\app\build\outputs\apk\devLocal\app-devLocal.apk`에 사용자 PC 로컬 보관 중이며 **GitHub/채팅 다운로드 첨부 파일로 올리지 않았다**. 실제 APK 원본을 ChatGPT가 직접 가져와 바이트 검증하거나 설치한 것이 아니라 Codex의 실행 JSON/보고서를 독립 감사했다. 기존 root/사용자 자료/Android outputs·서명 입력 보존. 이번 `TASK-017`에서 App/src/Android/기존 signing wrapper/설정 파일은 바뀌지 않았고 source+절차/report 문서만 push했다. 신규 Jest0, TypeScript/workspace Codex local PASS.

## TASK-018 안전 작업

Codex는 새 HEAD로 fetch/ff-only 후 `TASK-018.md`를 읽고 **우선 graph 진단**. `C:\opbuild\myopic-297568d6`는 TASK-017의 **실제 APK·raw log 보존 후보**로서 기존 산출물 덮어쓰기/삭제·Gradle clean 금지. 진단 결과가 *순수* `bundleDebug`에서 불필요한 `devLocal` 작업이 taskGraph에 들어가는 false-positive라고 검증되는 경우에만 `android/app/local-fast-development.gradle`에서 최소 guard 개선 + 명시적 mixed variant/Play/Billing flag 부정 회귀. 실제 보호 정책 약화 또는 TaskGraph 불명확이면 `DEBUG_AAB_BLOCKED` 보고하고 종료. 수정이 안전할 경우에만 **새 source commit의 새로운 짧은 임시 root**에서 `bundleDebug` 1회, JS/Hermes 포함 AAB/디버그 인증서·manifest/ABI 검증. AAB가 성공해도 **Play upload용 signed ARM64 internalPlayRelease AAB는 아직 생성되지 않았고** 실배포/키/Google/Firebase/RTDN·AI/실기기는 미승인.

## 출시 조건

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false.** Play용 `scripts/buildAndroidPlayBundle.ps1` Build/VerifyConfig 차단 유지. 비밀 외부 서명키/DPAPI/Firebase 입력 접근, Play upload/게시/상품·테스터 수정, Render·기기/운영 실결제·RTDN·AI/고객 데이터/개인녹음·DB 접근 금지. 개인정보 실제 시행일·기존 Alpha87 고지·미성년 구매/유료 탈퇴·법적 보존, 실제 Render 신규 코드/전체 writer fence·독립 암호화 backup·동일 키·외부 구매/삭제 watermark, 실제 Play 계정·빌드·실결제 E2E 여전히 별개 P0. SideClock 지급 알림은 사용자 확인에 따라 별개 처리.

원격 구현/보고 커밋 분리, RESULT/VALIDATION/GIT HEAD를 `CURRENT.md` REVIEW로 push 후 ChatGPT만 최종 PASS/REWORK 결정.
