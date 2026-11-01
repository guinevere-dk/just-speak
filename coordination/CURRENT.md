# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 작업 ID | TASK-018 |
| 지시서 경로 | [tasks/TASK-018.md](tasks/TASK-018.md) |
| 권장 모델 및 추론 수준 | **GPT-6.1 Sol / High** |
| 현재 상태 | REVIEW |
| 기준 작업 커밋 | 1b5ef13267c252d0df9146c521540fcec633f5f0 |
| 구현 커밋 | `e091cb37019d3e8c5d5eed670aff44e1c74cbd28` |
| 결과보고서 경로 | [reports/TASK-018-RESULT.md](reports/TASK-018-RESULT.md) |
| ChatGPT 검토 결과 | **TASK-017 PASS — 실제 `assembleDevLocal` ARM64 디버그 개발 APK 빌드 및 패키지·버전·APK 서명 검증 한정**. 최초 절차/source SHA `297568d602abc664cb96af2fdb962c6dd2db79b5`, 보고 `c318c72ef0f1e4eeebbf82825f8c9e8e4131068d`, [최종 검토](tasks/TASK-017.md). `bundleDebug` AAB는 기존 Gradle 보호 정책으로 BLOCKED, taskGraph 원인 미진단. TASK-001~016의 PASS는 각 범위 한정. |
| 다음 작업 | TASK-018 ChatGPT 검토 대기. TASK-019 미시작 |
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

## TASK-018 제출 — REVIEW / DEBUG_AAB_SMOKE_PASS

실제 순수 bundleDebug graph의 devLocal 관련 task는 preDevLocalBuild 하나였으며 configureCMakeDebug[arm64-v8a]가 연결했다. 실제 DevLocal compile/package/assemble/bundle은 없었다. 정확한 단일 bundleDebug + 해당 공유 pre-build만 있는 경우의 좁은 예외를 local-fast-development.gradle 한 곳에 추가했고 mixed/Play/release·민감 flag/Firebase 차단은 유지했다. [진단](reports/TASK-018-GRAPH-DIAGNOSIS.md)에 실제 chain과36개 Groovy 조건을 기록했다. 최종4파일22 Jest PASS,TypeScript/workspace PASS. 36조건은22에 포함된 local probe1개의 조건 수로 별도 가산하지 않는다.

새 `C:\opbuild\myopic-e091cb37`에서 source e091cb37019d3e8c5d5eed670aff44e1c74cbd28의 실제 Debug AAB 생성: **28,239,394 bytes**, SHA256 **39e43b5c4d7bab84bc200482a026902d0ea52362c5bbdc457619b2363ba0e15a**. 실제 binary manifest com.justspeak.app/1.1.9(88)/debuggable=true를 bundletool로 decode. ARM64 .so17개, JS2,999,456 bytes·Hermes magic c61fbc03c103191f, disposable Debug 서명 jarsigner 검증 통과. 첫 offline 인자 실수로 bootstrap 실패 후 단일 환경 인자 재시도가 성공(8m30s,189tasks)했음을 숨기지 않는다.

이전 TASK-017 APK의 hash/bytes/mtime와 원 raw build log hash는 보존됐다. 그러나 초기 --dry-run 진단이 이전 후보의 generated problems-report.html을 갱신한 부수 변경은 있었다. 전체 cache/HTML 사전 hash가 없어 이전 root 전체 불변은 주장하지 않으며, 이후 이전 후보에서 Gradle을 더 실행하지 않았다. [RESULT](reports/TASK-018-RESULT.md), [VALIDATION](reports/TASK-018-VALIDATION.json)에 범위를 명시했다. 새 후보5.22GiB·여유29.29GiB, 원본 선택8파일 hash/mtime 보존, 원본 제품 변경은 허용된 guard뿐이다.

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false.** Debug packaging 성공은 실제 Play internalPlayRelease·Firebase/업로드 키·기기/E2E·운영 승인과 별개다. AAB/새 debug 키/raw log는 로컬 후보에 보존, Git 바이너리 업로드·기기 설치·실거래/AI/운영 변경0. 최종 PASS/REWORK 및 후속 작업은 ChatGPT가 결정한다.
