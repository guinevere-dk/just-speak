# RELEASE-004-PUBLIC-CAPACITY-20 — RESULT

- **REVIEW / BLOCKED / PINNED_QA_RECORDING_ROUTE_MISMATCH**.
- 기준 SHA `9dbb400cd10b6e300f061a5bbbb8e575975d4433`, 2026-11-11 KST. 시작 clean, 이전 `65446a66517e71e25710810561409a05da94e38b`에서 fetch/ahead0·behind3/ff-only 동기화.
- [CAP20 지시서](../tasks/RELEASE-004-PUBLIC-CAPACITY-20.md)의 **Flip5 QA 승인은 인정하고 실제 기기 identity 검문까지 수행**했다. CAP19의 AVD 격리 문제로 돌아가지 않았다.
- 권장 GPT-6 Astra / High; 실제 모델·추론 강도의 독립 attestation 미제공. 하위 에이전트0.
- **Flip5 SM-F731N / Android16 확인, QA APK 서명·내용 PASS, QA 패키지 미설치. 설치0·실행0·A1 0/1·A2 0/1·추출0.**
- [정규화 검증 영수증](RELEASE-004-PUBLIC-CAPACITY-20-VALIDATION.json). ChatGPT 검토 대기.

## 1. 새로 확인한 핵심 차단 원인

고정된 QA06 APK는 정상이며 독립 패키지로 식별된다. 그러나 CAP20 §0.5가 요구하는 **UI → AccountVaultModule → vault-recording M4A** 연결은 그 APK의 무계정 진입 조건과 맞지 않는다.

| 근거 | 실제 확인 |
| --- | --- |
| APK BuildConfig DEX static values | VERORY_QA_STANDALONE=true. account AI/billing/verification/internal-canary/local-fast/metadata/transfer 플래그 false |
| APK resource table 실제 값 | verory_account_vault_enabled=false, verory_google_auth_enabled=false, verory_account_canary_enabled=false, verory_internal_play_account_canary_enabled=false |
| [contracts.ts](../../src/accounts/contracts.ts) | ACCOUNT_VAULT_ENABLED=false |
| [AppBuildInfoModule.kt](../../android/app/src/main/java/com/justspeak/app/AppBuildInfoModule.kt) / [accountDevelopment.ts](../../src/config/accountDevelopment.ts) | native vault flag는 해당 bool resource를 사용한다. DEBUG 자체만으로 vaultEnabled=true가 되지 않음 |
| [AppMain.tsx](../../AppMain.tsx) | 두 vault opt-in이 false이면 AccountAppBoundary 대신 vault 없는 AppContent. database도 createVaultDatabase가 아닌 getDatabase 경로 |
| [useRecordingDraft.ts](../../src/ui/useRecordingDraft.ts), [learningAccess.ts](../../src/accounts/learningAccess.ts) | DB에 VaultSession이 있어야 createScopedRecordingPort. 없으면 AudioService 선택 |
| [audioService.ts](../../src/services/audioService.ts) | fallback은 expo-audio의 AudioModule.AudioRecorder와 DOCUMENT_RECORDING_OPTIONS. AccountVaultModule 직접 호출 경로와 다름 |
| [nativeVaultRecording.ts](../../src/accounts/nativeVaultRecording.ts) / [AccountVaultModule.kt](../../android/app/src/main/java/com/justspeak/app/AccountVaultModule.kt) | 승인서의 owner-bound start/pause/resume/stop·fsync·files/Audio/vault-recording-UUID.m4a 계약은 이 scoped 경로에 속함 |

소스 연결은 정적 판단이다. 실제 앱을 실행해 관측한 것으로 쓰지 않는다. 관련 소스는 앱88 동결 SHA와 diff0을 확인했고 QA06 공개 source-manifest의 8개 파일 blob/내용 hash도 대조했다. 현재 APK/embedded Hermes SHA는 이전 QA06 검증값과 일치한다. 이것이 독립 재현 빌드 증명은 아니지만, **명시된 경로로 녹음된다고 보장할 근거가 없고 반대의 구체적 소스·바이너리 증거가 있다.**

QA_STANDALONE=true나 embedded Hermes만으로 무계정 vault session을 제공한다고 가정하지 않았다. AccountVault 클래스가 APK에 포함됐을 수 있다는 사실도 UI 연결의 증명이 아니다. 따라서 APK 설치·녹음 전에 STOP했다. 임의 native bridge 호출, flag 변경, 새 빌드/재서명, 다른 녹음 앱 대체는 하지 않았다. 기존 fallback도 실제 Android 녹음일 수 있지만 **이번 승인된 경로와 파일 추출 계약을 자동 대체할 수 없다.**

## 2. 실제 Flip5·ADB 검문

| 항목 | 결과 |
| --- | --- |
| 기존 ADB 서버 | 기존 loopback5037 리스너1개 확인. host:version 읽기 1회 성공, OKAY/0029. 서버 종료·재시작·인증키/설정 변경0 |
| adb.exe | SHA256 `1e1c2280b90b3f01ad84cd8df4858b1b1995012814f3ca8893bcc3ba3848edec`, 기존 검증값 일치 |
| 최소 adb devices | **1회**, target 정확히1개·state=device. serial은 출력 보고서/Git에 저장하지 않음 |
| serial-scoped 모델·OS | 같은 target에 getprop ro.product.model 1회=SM-F731N, ro.build.version.release 1회=16 |
| QA 설치 상태 | 같은 target의 pm path com.justspeak.app.qa 1회: stdout/stderr 비어 있음, exit1 → 미설치. 다른 패키지 목록·제품 앱 조회0 |
| 기기 명령 합계 | adb CLI4회(devices1/model1/OS1/QA package presence1). 다른 serial 명령0, 앱 데이터/run-as0 |
| privacy/오프라인 상태 | 사용자에게 비행기 모드·Wi-Fi/Bluetooth OFF·조용한 감독 환경 확인을 요청했으나 제출 시 확인 응답 미수신. VERIFIED로 처리하지 않음 |
| 사용자 설정·복구 | 에이전트 설정 변경0·화면 캡처0. 사용자 직접 변경 여부 UNKNOWN; 변경했다면 복구는 사용자 담당 |

최초 메모리 내 도구 접근에서 homeDir 미제공과 JS binding 오류가 있었고, 제한 실행 환경의 loopback 접근은 EACCES였다. 기기 명령이나 설정 변경은 발생하지 않았다. 이후 명시적 권한 도구로 읽기 전용 기존 서버/기기 검문을 수행했다. 자동 승인 검토의 거부를 우회한 것이 아니다. **adb devices는 실제 총1회**다.

사용자 환경 확인과 독립적으로 §1의 코드 경로 불일치가 확정돼 종료했다. 사용자에게 추가 설정이 지금은 필요 없다고 알렸다. 감독 확인을 추정하거나 잠깐 녹음해 개인정보 유무를 판별하지 않았다.

## 3. 기존 APK 실제 재검증

대상은 지시서에 명시된 기존 QA06 APK **정확히 한 파일**이다. 파일 검색으로 대체 APK를 고르거나 키를 열지 않았다.

| 항목 | 실제 결과 |
| --- | --- |
| 크기 / SHA256 | **59,689,501bytes** / `6c6a5d9689bb42dfa726dc116c58f4048dffc5ac6ed4c5bbea68416163cbc7f6` |
| package / version | com.justspeak.app.qa / 88 / 1.1.9.qa |
| debug | aapt application-debuggable 확인 |
| apksigner verify | exit0; **v2=true**, v1/v3/v3.1/v4=false. 무검증 scheme까지 PASS로 표시하지 않음 |
| 실제 APK signer SHA256 | `2643e2b373b40097790ff6a184d172ef3db5ad56b40ef18e0518711db4f84116`, 승인값 일치 |
| ABI | arm64-v8a만 |
| Hermes | embedded bundle3,000,916bytes, magic c61fbc03c103191f, SHA256 `c5875462f0af7895138e6ba15536a62c0514b0dcfa2b3f5239ab61c60cbb1440` |
| offline/QA 플래그 | APK classes DEX의 BuildConfig static encoded values 및 resource table을 직접 파싱. 생성된 Java 소스만으로 대체하지 않음 |
| 공급자/오프라인 실행 | NOT_RUN. 위 플래그는 실제 네트워크 미호출의 런타임 증명과 구분 |

기존 SDK36.0.0 aapt/apksigner.jar와 기존 JDK21.0.11.10으로 로컬 파일만 검사했다. 실행 도구 SHA는 VALIDATION에 남겼다. apksigner 명령은 verify/print-certs이며 keytool·keystore/P12·비밀번호·DPAPI 접근0이다. 이전 verify_apk.py는 키 export를 포함하므로 읽기만 하고 실행하지 않았다.

resource dump 첫 읽기는 호스트 기본 cp949 디코딩 오류가 났다. aapt를 bytes로 받아 UTF-8로 처리해 동일 공개 bool 값을 재검증했다. static dump2회(첫 결과 처리 실패 포함)이며 설치/녹음 재시도가 아니다. 원시 APK dump·전체 리소스·환경값은 파일/Git에 저장하지 않았다.

## 4. A1/A2·검증 상태

| 항목 | A1 | A2 |
| --- | --- | --- |
| 허용 / 실제 시도 | 최대1 / 0 | 최대1 / 0 |
| 연속 / pause-resume | NOT_RUN | NOT_RUN |
| 활성시간 / pause시간 / UI·native timer | NOT_RUN | NOT_RUN |
| 원본 M4A·bytes·SHA | NOT_CREATED | NOT_CREATED |
| ftyp/moov/mdat·AAC-LC·edit-list·sample tables | NOT_RUN | NOT_RUN |
| PCM 완전 디코딩·sample count | NOT_PROVEN | NOT_PROVEN |
| inspectM4aContainer | NOT_RUN | NOT_RUN |
| provider usage / billing | NOT_TESTED | NOT_TESTED |

[CAP16 도구 기록](../../tests/fixtures/capacity16/README.md)과 receipt의 공개 메타데이터만 참고했다. 기존 M4A 바이트 읽기/디코딩·새 FFmpeg 실행0. CAP17 508 PASS를 새 검증으로 계산하지 않았다. 새로운 파일이 없으므로 서버 호환성 PASS/FAIL도 판정하지 않는다. **PRODUCT_NATIVE_CAPTURE_READY_FOR_REVIEW 아님.**

## 5. 다음 최소 결정

**기존 검증 APK의 실제 expo-audio 녹음 경로를 다음 QA 대상으로 허용할지, 지시서의 AccountVault 한정 조건을 유지할지 결정해야 한다.** 불필요한 새 빌드를 줄이려면 먼저 전자의 정확한 encoder 설정·새 파일 위치·원본 식별/추출 경계를 정적으로 확인한 뒤 범위를 한정하는 방식을 권고한다. 단, 이를 AccountVault 경로 검증으로 표기해서는 안 된다.

AccountVault 경로 자체가 필수라면 별도 QA 전용 무계정 vault 진입의 최소 코드·합성 검증·신규 QA 빌드 승인이 필요하다. CAP20에는 새 빌드/소스 변경/bridge 우회 권한이 없어 구현하지 않았다. 두 선택을 현재 승인으로 간주하지 않으며 다음 TASK도 발행하지 않았다.

## 6. 보존·저장량·종료

- QA 패키지는 미설치 상태 그대로. **설치/업데이트/삭제/clear/실행/권한 변경0**. 실제 제품 앱과 그 DB/녹음/계정 열람0.
- 새 로컬 M4A/PCM/스크린샷/raw log/QA 작업 root0. 신규 payload **0bytes/50MiB**, 캡처0·실행시간0. 30분 기기 캡처 작업은 시작하지 않음. 문서·Git 객체 증가와 구분한다.
- 종료 시 C: 여유 단일 관측 17,463,009,280bytes. 시작 대비 볼륨 증감은 미측정이며 이 작업의 확보량으로 주장하지 않는다.
- 신규 파일은 공식 RESULT/VALIDATION뿐이며 CURRENT만 갱신. C등급 증거 보존, 삭제0. 기존 cache/AVD/08/키/앱88/runner/server 수정0. 기존 QA APK는 전후 SHA 일치.
- workspace check exit0: canonical/1.1.9/code88/release82Ancestor=true. source/manifest hash·동결 ref·링크·민감정보 패턴·diff 검문은 VALIDATION. 코드 변경0이므로 unit/TS 테스트0.
- 실제 OpenAI/ASR/Terra/계수·운영 API/DB/Firebase/Play/Render·실결제·새 Gradle/Android/AAB·서명·배포0.
- 기능 OFF, **PRODUCTION_NO_GO / PUBLIC_COST_CLOSURE=false / AAB_READY=false**, signed AAB0/1·release graph0/1 미소진. TASK-026/028·Track B HOLD. 실제 provider 프로젝트/cap/키/최대2회 호출 승인은 별도 대기.
- REVIEW 일반 push·원격 SHA 확인 후 중단. CAP21/main 병합·출시 작업 없음.
