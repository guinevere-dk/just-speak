# TASK-018 결과보고서

**REVIEW — DEBUG_AAB_SMOKE_PASS.** 실제 graph에서 오탐을 확인해 최소 guard 예외를 추가했고, 새 source의 새 임시 복사본에서 실제 Debug AAB를 만들었다. 최종 TASK PASS/REWORK와 출시 GO는 ChatGPT 판단이다.

- 구현·집중 시험·진단 커밋 / 빌드 source: **`e091cb37019d3e8c5d5eed670aff44e1c74cbd28`**.
- READY 기준: `59b7d7f`, 지시서 `1b5ef13267c252d0df9146c521540fcec633f5f0`.
- 브랜치 codex/isolated-learning-transfer, 2026-11-01(KST).
- 모델 GPT-6.1 Sol. High 추론 수준의 실행 식별자는 별도 검증하지 않았다. 하위 에이전트 미사용.

## 실제 AAB 결과

| 검증 항목 | 실제 결과 |
| --- | --- |
| 새 root | `C:\opbuild\myopic-e091cb37` — 이전 APK 후보를 source로 재사용하지 않음 |
| 실제 Gradle task | `:app:bundleDebug`, 최종 **exit0 / 8m30s / 189 tasks 실행** |
| 파일 | `android/app/build/outputs/bundle/debug/app-debug.aab` |
| 크기 | **28,239,394 bytes** |
| SHA256 | **`39e43b5c4d7bab84bc200482a026902d0ea52362c5bbdc457619b2363ba0e15a`** |
| binary manifest | **com.justspeak.app / 1.1.9 / 88 / debuggable=true** — AAB 자체를 bundletool1.18.1로 decode |
| JS | `base/assets/index.android.bundle`, **2,999,456 bytes** |
| Hermes | 실제 첫8 bytes **`c61fbc03c103191f`**, Hermes magic 일치 |
| ABI | **arm64-v8a**, AAB base/lib의 native .so17개 |
| 서명 | 후보 내부 새 disposable Android Debug 키. jarsigner `jar verified`·Android Debug 인증서 확인 |
| flags | 생성 Debug BuildConfig의 auth/AI/billing/transfer/localFastDev 모두 false; 실제 계정/기기 E2E는 미실행 |

manifest decode는 새 Gradle cache가 선언 의존성으로 받은 bundletool jar와 그 runtime jars를 사용했다. 별도 SDK/npm/tool 다운로드나 device 명령은 없었다. ZIP의 native/JS 내용과 jarsigner 결과를 별도로 대조했다. 앱을 설치·실행한 검증은 아니다. **SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false**다.

## graph 원인과 최소 코드 변경

원래 요청은 bundleDebug 하나였고, 실제 graph의 devLocal 관련 task는 **preDevLocalBuild 하나**였다. 최소 chain은 `bundleDebug → signDebugBundle → packageDebugBundle → buildDebugPreBundle → stripDebugDebugSymbols → mergeDebugNativeLibs → buildCMakeDebug[arm64-v8a] → configureCMakeDebug[arm64-v8a] → preDevLocalBuild`다. 실제 DevLocal compile/package/assemble/bundle은 포함되지 않았다.

따라서 기존 gate가 공유 Debug CMake pre-build를 혼합 패키징으로 오판했다. `local-fast-development.gradle` 한 곳에서 **정확한 단일 bundleDebug 요청 + devLocal 관련 task가 preDevLocalBuild뿐 + release 없음**인 경우만 예외로 인정했다. 민감 flag/Firebase 검사와 실제 mixed request·devLocal packaging·Play/release 차단은 유지했다. 별도 launcher hook이나 Gradle plugin rewrite는 없다. [GRAPH-DIAGNOSIS](TASK-018-GRAPH-DIAGNOSIS.md)를 따른다.

생산 Groovy closure 자체를 합성 graph에서 실행한36조건이 기대대로 동작했다. 신규 local probe는 승인된 Gradle/JDK 경로를 명시했을 때 실행하며 일반 환경에 도구가 없으면 skip이다. 이번 실행에서는 실제 수행했고, 기존 localDevelopment6·wrapper AST5·signing10과 합쳐 **4개 고유 Jest 파일22 PASS/0 FAIL/0 SKIP**다. 36조건은1개 Jest에 포함된 수이며 더해58개로 쓰지 않는다. 최초 probe를 도구 경로 명시 방식으로 바꾼 뒤 해당1개만 재실행해 채택했다. 최종 TypeScript/workspace/diff 검사도 통과했다. 과거 TASK-017/016 검사 수는 더하지 않는다.

## 실제 실행과 한 차례 환경 재시도

새 고정 SHA에서 공개 Git source472파일과 canonical의 일반 공개 dependency28,943파일을 선택 복사했고, 패키지가 선언한 expo-sqlite Maven 배포25파일을 별도 명시적으로 보완했다. 공개 signing-policy JSON2개·dev 합성 음원도 처음부터 포함했다. 원본 source/installed dependency를 변경하거나 이전 clone의 source/cache를 공유하지 않았다.

새 후보의 **첫 invocation에는 일회성 실행기 변환 실수로 --offline이 남아** Foojay plugin cache를 찾지 못했다(exit1,39초). 이를 source/guard 오류로 감추지 않는다. 해당 인자만 바로잡고 동일 root/고정 source/새 debug 키에서 **단일 환경 오류 재시도**를 했다. 따라서 명령 호출은2회이며, 최종 실제 AAB 패키징 성공은 재시도1회다. 추가 native 재시도나 variant 전환은 없다.

표준 Gradle9.3.1, 기존 JDK21 runtime/17 toolchain,SDK36/NDK27.1,ARM64를 사용했다. child allowlist 환경과 후보 내부 Gradle user home/TEMP/TMP/USERPROFILE/Android user home/npm/Metro cache를 지정했다. SDK/JDK 자동 설치를 끄고 부족한 공개 Gradle/Maven 입력만 새 cache에 재취득했다. 최종 후보 **5,600,970,079 bytes(약5.22GiB)**, 관찰 C: 여유 **31,447,908,352 bytes(약29.29GiB)**로10GiB/8GiB 경계 내였다. OS 전체 write sandbox를 입증한 것은 아니다.

## 이전 후보 보존의 범위와 부수 변경

이전 TASK-017 APK의 SHA256 `c64b55bb24f6d76fbb0a59b0d3ab2a7b6c1622bd15295b3ce575747c6a543044`,56,415,059 bytes,mtime `2026-11-01T02:20:52.4911862Z`가 진단 전/후/최종 모두 동일하다. TASK-017 기존 raw build 로그 hash도 그대로다.

**다만 이전 후보 전체가 불변인 것은 아니다.** 초기 offline `--dry-run` 진단이 Gradle cache에 접근하고 기존 `android/build/reports/problems/problems-report.html`을 진단 시각에 갱신했다. 해당 HTML/cache 전체의 사전 hash를 확보하지 못했다. APK/원 raw log는 보존했으나 생성 HTML까지 완전 보존했다고 주장하지 않는다. 이 부수 변경을 확인한 뒤 이전 후보의 추가 Gradle 실행을 중단했고 자동 복원/삭제하지 않았다. 새 빌드는 새 root에만 수행하고 problems-report 생성도 껐다.

원본 선택8개 source/정책 hash·mtime는 새 복사 전후/빌드 후 같았다. 원본 실행 코드 diff는 허용된 local-fast-development.gradle뿐이고 앱/서버/가격/개인정보/Play 서명/Firebase 정책은 바꾸지 않았다. 기존 ee29 후보·기기/고객 DB·녹음·실 키/DPAPI/Firebase/SideClock에는 접근하지 않았다.

## 인계

[VALIDATION](TASK-018-VALIDATION.json)에 graph의 실제 task/edge, 명령·시간·exit, raw log hash, 선택 source 전후, 이전 APK와 보존 한계, AAB/manifest/JS/Hermes/native/서명·공간 증거를 기록했다. raw 로그·AAB·disposable 키는 로컬 새 root에 보존하며 Git에 넣지 않았다. 도구/개별 JVM 검증 helper는 ignored artifacts에 있다. 검사 과정의 ASCII XML만으로 추정한 것이 아니라 실제 AAB manifest를 decode했다.

이번 결과는 **키/Firebase 없이 표준 Debug JS/native/Hermes 패키징이 실제로 가능함**을 입증했다. 실제 Play internalPlayRelease를 열려면 Firebase/Play upload 키 사용·버전88 최신 확인·출시 서명 검증의 별도 명시 승인이 필요하다. 개인정보 시행일/기존87 고지·미성년 구매/유료 탈퇴/보존, 실구매/환불/RTDN/AI, Render 신규 code/Linux runtime·전역 writer fence/독립 backup/동일 키/구매·삭제 watermark는 별도 조건이다. **실기기/실계정/거래/운영 변경0**, TASK-019 미시작. ChatGPT 최종 검토를 기다린다.
