# RELEASE-004 Alpha87 QA — ChatGPT 검토 및 안전한 단계 분리

검토일: 2026-11-05 KST. 대상 `codex/isolated-learning-transfer @ 6e7503ac67ce700345b071072fa3daa4021e7d03`.
**판정: AAB_IDENTITY_ACCEPTED_WITH_JAR_WARNINGS / DEVICE_QA_NOT_RUN / FIRST_BOOT_NETWORK_GATE_BLOCKED / PRODUCTION_NO_GO.**

## GitHub 원격 직접 검증

- 제출 HEAD·결과보고서/CURRENT를 직접 조회했고 commit은 문서2개만 변경. 원본 Alpha87 AAB / 앱88 / runner / 서버 후보 유지.
- 실제 AAB **26,418,191 bytes** · SHA-256 `dc252905989b66a9786ed4562168fe8feda5c69b6549203d7e492d8903643a63` · upload signer 공개 인증서 SHA-256 `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0` · `com.justspeak.app 1.1.8(87)` / minSdk24 targetSdk36 / 17 ARM64 so / Hermes match. 실제 byte 검증을 Codex가 수행했다.
- `jarsigner -verify -strict` **exit4**는 자체 서명·체인 등 경고로 기록되었고 JarFile signed entries1544, unsigned warning0, digest/signature 오류0. 무경고 서명검증 PASS가 아님. ZIP의 늦은 MANIFEST entry로 인한 JarInputStream 경고는 해당 reader의 검증 동일성을 입증하지 않는다. **APK 생성의 성공/기기 호환성은 미검증**, 경고 제거 목적으로 AAB 내용을 재배열/재서명하지 않는다.
- 이번 AVD 안전관문 실패는 `NEW_AVD_FIRST_BOOT_EGRESS_BLOCK_NOT_PROVEN`, 현재 emulator36.6.11의 Wi-Fi/user-mode-NAT/대체 경로 전체 첫 부팅 전 deny-all 증거 없음. **실제 차단이 불가능하다는 판정 아님.** AVD 생성·부팅/ADB/APKS/QA 키/기능시험 모두0.
- 88 sign0/1, Gradle probe0/1, B backup/restore 각0/1 미소진. 앱88·runner·server·TASK-026/028 HOLD / NO_PLAY_PUBLISH / NO_LIVE_DEPLOY.

## 단계 분리 — 기존 사용자 범위 내 안전한 부분을 먼저 진행

**재검토:** 사용자 승인 원문은 `기존 AAB 검증한 뒤 QA 테스트 인증서 APK 생성`과 `새 AVD 안전성 입증 후 설치/테스트`를 허용. 이전 QA 지시서가 추가한 AVD 관문→APK 생성 순서는 **정적·네트워크 불필요 작업까지 멈추게 한 과도한 의존 관계**였다. 이제 **동일 RELEASE-004-ALPHA87-OFFLINE-QA 작업의 한정 후속 단계**에서 APK 정적 준비만 분리한다. 신규 task/새 owner 권한 확대가 아니다.
- 고정 AAB 동일 hash/bytes, public bundletool과 단일 runtime classpath 및 검증된 JAR signature 경고를 먼저 유지. 신규 **QA 전용 테스트 keystore**만 격리 생성(Play upload/DPAPI/과거 QA 키 미접촉), `build-apks --mode=universal` 등 신뢰 가능한 변환만 허용, 완성 APKS/추출 APK의 bytes/SHA/`apksigner verify`·새 테스트 fingerprint·manifest/ABI/SDK 확인. 알 수 없는 reader signature 오류가 나오면 즉시 STOP, 운영 AAB 변경 금지.
- APK/QA key의 격리 생성 및 검증 단계에서 **AVD 생성·부팅, ADB, 신규 Android 시스템 이미지/SDK 다운로드, 기기 설치, 오디오/UI QA, 인터넷 API/AI/결제/로그인·Render·Play 접근을 하지 않는다**. 앱·QA 환경에서 외부 네트워크 차단이 확인된 것처럼 주장하지 않는다. 산출물/비밀키 bytes/비밀 로그는 Git/채팅 금지. AAB/QA APKS 변환 중 앱 코드·네트워크 서비스는 실행하지 않는다.
- QA용 APK만 성공하면 **APK_ARTIFACT_PREPARED / DEVICE_QA_BLOCKED**로 따로 기록하고 REVIEW 중단. APK가 미생성이면 정확한 실패와 실행0 구분. 전체 Alpha87 기기 QA PASS 선언 금지.

## 신규 AVD 첫 부팅 조건은 여전히 별도 선택 필요

- **현재 사용자 승인에 명시된 첫 부팅 전 외부 통신 차단 확인 조건은 완화하지 않는다.** 인가받은 새 AVD의 활성 네트워크 backend를 실제로 제한하는 구성·검증 절차를 확보하거나, 사용자가 별도로 위험을 이해하고 **개인 계정/앱/보호파일이 전혀 없는 '빈 AVD 1회 부팅'만의 시스템 네트워크 허용**을 구체적으로 승인해야 한다. 후자를 선택하더라도 APK 설치 **전에** 신규 게스트 egress를 실제 차단·검증해야만 오프라인 앱 QA를 시작할 수 있다.
- 호스트 전역 방화벽·proxy/ACL 수정, 기존 AVD/Flip5/개인자료 접근, 실계정·실제 AI/구매/운영 서버 호출은 승인 없이 금지. 공개 이미지의 Google 기본 서비스가 부팅 시 외부 네트워크와 통신할 가능성을 숨기지 않는다. 단순 airplane mode/restrict flag만으로 광범위 egress 제한 PASS 불가.
- Gradle/policy/앱88·server/runner/source/CI 등 기존 HOLD와 출시 `NO_GO` 유지. 지금 할 일은 **이미 허용된 정적 QA APK 생성 하나**이고, 기기 QA 보안 조건 변경을 자동 승인하거나 시도하지 않는다.

**ALPHA87_AAB_IDENTITY_VERIFIED_WITH_WARNINGS / QA_APK_PREP_ONLY_NEXT / FIRST_BOOT_NETWORK_GATE_HOLD / AAB88_SIGN_0_OF_1 / GRADLE_PROBE_0_OF_1 / TRACK_B_HOLD / TASK_026_HOLD / TASK_028_HOLD / PRODUCTION_NO_GO.**
