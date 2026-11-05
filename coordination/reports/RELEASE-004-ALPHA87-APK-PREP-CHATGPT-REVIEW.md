# RELEASE-004 Alpha87 QA APK — ChatGPT 검토 및 다음 선택

검토일: 2026-11-05 KST. 기준 협업 원격 `4e6ec3a7dde5d1fc951068407c19fe19813009f8`.
**판정: APK_ARTIFACT_PREPARED_ACCEPTED / DEVICE_QA_BLOCKED / AAB_READY=false / PRODUCTION_NO_GO.**

## 확인

- 실제 기존 AAB `26,418,191B`, SHA-256 `dc252905989b66a9786ed4562168fe8feda5c69b6549203d7e492d8903643a63` 재확인. JAR strict exit4·자체 서명/체인/streaming 경고 기록 보존; 무경고 JAR PASS 아님.
- 기존 공개 bundletool1.18.1로 QA용 `--mode=universal` APKS **1회** 변환 성공. `alpha87-qa.apks` **36,037,912B**, SHA256 `dffa688d4e4030faa73f49b5ccd8ff8817bebc663d1033b7ded491d39b223517`; `alpha87-qa-universal.apk` **36,037,610B**, SHA256 `5f7df0239b454f7536042ec6fdbae7a20b7a5f693013b1ad9f3de1f22d8dffdb`.
- 신규 QA-only certificate SHA256 `928A9A6D7B5CAB5A2CE77B3662FFE8C2DC1FCB5F79F740D0A301AA5CEF985E80`는 Play upload signer와 다름; `apksigner` v2/v3 PASS, 1 signer, 디버그 false, package `com.justspeak.app` 1.1.8(87), 17 ARM64 so와 Hermes AAB 원본 일치. QA 키와 APKS/APK는 로컬 Git 제외 작업영역에 유지하고 채팅/Git에 비밀·개인 절대 경로를 옮기지 않음.
- 결과 파서가 `sdkVersion` 대신 `minSdkVersion`을 요구하던 오류는 성공한 원시 도구 출력을 재해석하여 해결. **변환/서명/검증 명령 재실행은 없었음**. 원본 AAB/앱88/runner/server/cache 변동 없음.
- 새 AVD/ADB/설치/앱 시작/녹음/노트/재시작/10회 읽기/다시 말하기 QA **0회**. 기존 **NEW_AVD_FIRST_BOOT_EGRESS_BLOCK_NOT_PROVEN** 그대로; QA 기기 PASS 아님.
- 앱88 signed-AAB 승인 **0/1**, public Gradle probe **0/1**, B backup/restore 각 **0/1** 미소진; TASK-026/028 및 운영 배포/Play 공개 HOLD.

## 실행 순서 결정

**(A) 현재 사용자 승인으로 가능한 조치**: APK 생성 완료. 같은 산출물 재생성·Gradle/CI 재진단·반복 AVD egress 사전검사는 피한다. APK는 오프라인 QA 사전 준비 증거일 뿐 Play 유통/서명 완료 인증 아님.
**(B) 다음 보안·일정 선택**: 현행 사용자 조건은 '신규 AVD의 첫 부팅 이전부터 전체 egress 차단 입증'을 요구한다. Android Emulator36.6.11 user-mode NAT·Wi-Fi·netsim 등 활성 backend의 완전한 차단 실증이 없어서 기존 조건으로 신규 부팅 시도 금지. Android Emulator 36.5+ 네트워크 모델 변화도 초기 이전 버전 격리 추정 재사용을 금지한다(공식: https://developer.android.com/studio/run/emulator-networking-interconnect).
**(C) 제안할 가장 좁은 변경 — 아직 미승인**: **사용자 데이터/앱/계정/비밀 파일이 전혀 없는 새 AVD 하나의 최초 1회 부팅**만 임시 기본 통신 가능성을 명시적으로 수용. 시스템/Google 서비스가 최초 부팅 중 외부 접속할 수 있음을 인정한다. 이 때 Alpha87 APK 미설치, Google 로그인·구매·Firebase/Render/OpenAI 서비스 접속 및 데이터 입력0, 다른 AVD/Flip5 접촉0. 새 AVD의 고유 Android home/AVD data path·ADB serial/서버 분리 증명 없으면 부팅 STOP. 부팅 뒤에는 앱 설치 **전에** 테스트 앱이 외부 API로 나갈 수 없도록 실효 네트워크 차단을 증명해야 하며, 단순 airplane-mode 토글만으로 전면 차단 PASS 주장하지 않는다. 차단 미입증이면 앱 설치/실행 STOP. 사용자 별도 승인 없이는 이 1회 첫 부팅도 수행 금지.
**(D) 차단 방식 검증 한계**: 기본 Emulator 설정 또는 QEMU restrict 옵션은 Android36.6의 모든 backend/네트워크 경로를 자동 차단하는 보장 아님. 새 시스템 방화벽/ACL/proxy 정책·관리자 권한 변경·다른 emulator 영향은 이번 승인 없음. 자체 SDK/system image 다운로드나 외부 유료 자원도 승인 없음.

**최신 경계:** Alpha87 QA만. 앱88 소스0e632c59d775e072936044d5dce247ae74fb8cc2, runner b48b187cc959e177dea71d8363c3daacdee7bfad, server 8d31ca303c7ab3cc40b910c667c013d537d5f9bf 불변. Play계정 11/29 경고/appeal pending, P/E DRAFT/null·서버B 미검증으로 Production NO_GO.

**REVIEW_ACCEPTED_APK_PREP / APK_NOT_INSTALLED / FIRST_BOOT_EXCEPTION_OWNER_GO_REQUIRED / NO_AAB88_BUILD / NO_LIVE_DEPLOY / NO_PLAY_PUBLISH / NO_REAL_PURCHASE / NO_PAID_AI / TASK_026_028_HOLD.**
