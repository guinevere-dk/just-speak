# RELEASE-004-ALPHA87-OFFLINE-QA — 신규 AVD 오프라인 실기능 검증

**상태: READY_CONDITIONAL / GPT-6 Astra / Ultra**. 2026-11-05 KST.

**최신 사용자 승인서:** [RELEASE-004-ALPHA87-OFFLINE-QA-AUTHORIZATION.md](../reports/RELEASE-004-ALPHA87-OFFLINE-QA-AUTHORIZATION.md). README/AGENTS·CURRENT 및 승인서가 과거 금지 문구보다 최신이지만, 승인 범위 밖 소스/OS/계정/운영 작업을 자동 허용하지 않는다.

## Codex 실행 — 순서 변경 금지

1. `codex/isolated-learning-transfer` 최신 원격 fetch/ff-only, clean, CURRENT와 승인서 확인. 앱88 SHA `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner SHA `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 SHA `8d31ca303c7ab3cc40b910c667c013d537d5f9bf`를 보호. 기존 Alpha87 서명 메타 `docs/releases/1.1.8-87.json`의 SHA/bytes/패키지/인증서/소스 기록을 다시 읽는다.
2. **AAB bytes와 신원 사전검사:** 원본 AAB는 반드시 READ-ONLY. **26,418,191 bytes / SHA256 `dc252905989b66a9786ed4562168fe8feda5c69b6549203d7e492d8903643a63` / package `com.justspeak.app` / v1.1.8 code87 / upload cert `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0`** 대조. JAR 서명 검증과 signer 실제 추출, ABI/SDK 정적 대조. 기록만으로 현재 파일 보존·내용 PASS 금지. 어긋나면 STOP/REVIEW.
3. **AVD/ADB/네트워크 사전검증:** 사용자 데이터가 전혀 없는 새 API/ABI 호환 AVD만 **신규 이름/디스크/AVD profile**에서 생성하도록 계획. 기존 AVD·Flip5·기본 Android 사용자 공간/원본 음성/노트/DB에 접촉/초기화/동기화/덮어쓰기 절대 금지. 전역 adb 명령/서버 중지 금지. 새 emulator serial로만 scope. 호스트/AVD에서 외부 API·Play/Firebase/Render/OpenAI 연결의 **실효 네트워크 차단** 증거와 ARM64 호환/입력·재생 가능성 입증. AVD를 안전하게 생성/구동하거나 네트워크를 격리할 수 없으면 생성/설치/앱 시작 전에 STOP; unsupported OS virtualization/새 시스템 설치·방화벽 전역 변경 자동 금지.
4. **기존 AAB만 사용한 APK 추출:** 검증된 public bundletool로 **QA 새 테스트 전용 인증서**(사용자 기존 upload/debug cert와 다른 새 keystore)로 격리 테스트 APK/APKS 생성 및 SHA·실제 signer/manifest 확인. 새 AAB 빌드·업로드용 키 접근 금지. 신규 AVD 한 개에만 설치. APK를 Play/실기기로 전송하지 않음. 동작 범위가 불명확하거나 signing/input 의존성이 불완전하면 STOP.
5. **앱 로컬 오프라인 시나리오:** 새 빈 AVD + 인터넷 차단에서 (a) 첫 실행/권한·UI, (b) 가짜 질문노트 생성/수정·영구 저장, (c) 실제 오디오 녹음 및 로컬 영구 위치/재생, (d) 앱 강제종료/재시작 후 노트·녹음 무결/재생, (e) 읽기 완료 10회 정확한 누적/미완료 무집계·연타/중복 방지, (f) 다시 말하기 완료 1회 별도 집계, (g) 전체 오프라인 경로 확인. 온라인 로그인/AI/결제/API가 필수면 진행하지 않고 정확한 시나리오 BLOCKED. 마이크 입력이 없으면 녹음 PASS를 만들지 않는다.
6. **보고:** 명시 QA 각 항목 PASS/FAIL/BLOCKED/NOT_RUN, 실제 AAB/APK SHA/size/signers, AVD/ADB/ARM64·네트워크 격리, 신규 QA 타깃 외의 다른 기기·AVD·사용자 자료 접촉0, 객관적 UI/파일 존재 증거, 활동 횟수·로그 민감 redaction, 미해결 문제·우선순위. 필요 없는 가짜 검사·출시 GO 금지.
7. `coordination/reports/RELEASE-004-ALPHA87-OFFLINE-QA-RESULT.md`와 CURRENT를 기존 협업 브랜치에 commit/push, remote SHA 확인, **REVIEW로 STOP**. `release/minimal-88-20261103`, `release/isolated-play-signing-20261104`, `release/account-p0-completion-20261104` source/branch 변경0. 신규 AVD/QA 증거 임의 삭제0.

**한계:** Alpha87 QA는 앱88 AAB/signing/Play/결제/서버 P0 GO를 의미하지 않는다. 운영 Google 계정·고지 P/E null·트랙 B는 별도 문제. 88 AAB 승인0/1, 공개 Gradle probe 승인0/1, B backup/restore 0/1 유지. TASK-026/028 HOLD. 추가 TASK 자동 발행 금지.

**READY_CONDITIONAL / QA_SCOPE_ALPHA87_NEW_AVD_ONLY / NO_AAB88_BUILD / NO_PLAY_PUBLISH / NO_LIVE_DEPLOY / NO_REAL_PURCHASE / NO_PAID_AI / PRODUCTION_NO_GO.**

## 2026-11-05 ChatGPT 승인 해석 — 단계 분리, APK 정적 준비만 우선 실행

**최신 이 섹션 우선 / `APK_PREP_ONLY_READY` / 모델 GPT-6 Astra / Ultra.** 이전 RESULT `6e7503ac67ce700345b071072fa3daa4021e7d03`는 원본 AAB 실측 bytes/hash/upload signer/manifest PASS(서명 경고 보존), `NEW_AVD_FIRST_BOOT_EGRESS_BLOCK_NOT_PROVEN`에서 기기 QA STOP. **기존 사용자 승인 원문에는 검증된 AAB에서 테스트용 APK 생성 권한이 이미 있음.** 사전검사와 APK 추출은 독립 가능한 작업이므로, 이전 지시의 AVD network→APK 순서를 이 최소 범위로 해제하고 AVD 설치·실행은 계속 STOP.

### Codex 즉시 수행 범위

1. 최신 협업 remote CURRENT, 기존 87 승인서, [87 결과](../reports/RELEASE-004-ALPHA87-OFFLINE-QA-RESULT.md), [이번 review](../reports/RELEASE-004-ALPHA87-QA-CHATGPT-REVIEW.md)를 읽고 ff-only/clean. 기존 Alpha87 원본 AAB **26,418,191 bytes / SHA256 dc252905989b66a9786ed4562168fe8feda5c69b6549203d7e492d8903643a63 / signer E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0**의 읽기 전용 대조 재확인. 엄격 JAR exit4·streaming 경고는 누락하지 말고, 강제로 AAB를 재배열하거나 기존 signing 키로 다시 서명하지 않는다.
2. 이미 검증된 기존 bundletool 1.18.1 및 열람 가능한 공개 의존성만 재사용. 원본 AAB로부터 신규 격리 출력 폴더에만 `build-apks` **universal 테스트용** APKS/추출 APK. 신규 일회용 **QA 전용 테스트 keystore/cert**만 QA 영역에 생성, 외부로 복사·출력 금지. 실제 upload/디버그/기존 QA signer·DPAPI·Firebase 비밀 입력은 어떤 형태로도 읽거나 사용하지 않는다.
3. 공개 build tool/apksigner의 출처·버전·파일 해시를 확인. APKS 내 apk가 실제 추출됐는지, APK bytes/SHA256, `apksigner verify` 서명 인증서와 release upload 인증서 **차이**, Android package/version/minSdk/targetSdk, ARM64/Hermes 포함/manifest를 별도로 검증. Bundletool 변환 실패나 signature reader/지원되지 않은 SDK 동작이 있으면 재시도·정책 약화 없이 STOP 후 report.
4. **이번 단계에서는 새 AVD 생성/부팅0, ADB 호출0, Flip5/기존 AVD 조회·변경0, APK 설치0, 앱 실행0, 마이크·노트·10회 읽기 시험0.** 임의 OS·방화벽·proxy·네트워크 정책 변경, 외부 API·Play/Render·실결제·유료 AI/Google 로그인·신규 AAB 빌드·Gradle 실행 금지. 네트워크 차단이 해결되었다고 주장 금지.
5. `coordination/reports/RELEASE-004-ALPHA87-APK-PREP-RESULT.md`와 CURRENT REVIEW만 일반 commit/push/remote SHA 일치 확인하고 종료. 로컬 QA keystore/APKS/raw 로그/Git 제외 폴더의 contents·개인 절대경로를 저장소/채팅에 노출하지 않는다. `APK_ARTIFACT_PREPARED`와 `DEVICE_QA_BLOCKED`를 분리 보고. **다음 AVD 첫부팅 위험 범위 변경은 사용자 별도 승인 없으면 실행 금지.**

**APKS_PREP_ONLY_READY / AVD_FIRST_BOOT_NETWORK_BLOCKED / DEVICE_QA_NOT_RUN / AAB88_SIGN_0_OF_1 / GRADLE_PROBE_0_OF_1 / TRACK_B_HOLD / TASK_026_028_HOLD / PRODUCTION_NO_GO.**

## 2026-11-05 최신 사용자 승인 — 새 빈 AVD 최초 부팅 1회 예외 / 이후 앱 QA 조건부

**최신 이 섹션 우선:** [사용자 한정 승인 원문과 경계](../reports/RELEASE-004-ALPHA87-FIRSTBOOT-AUTHORIZATION.md). **READY_CONDITIONAL / GPT-6 Astra / Ultra**. 기존 `APK_PREP_ONLY_READY`는 이미 완료됐다. **동일 APK/QA 키를 재생성하지 않는다.** 새 브랜치·TASK 생성/기존 OS·호스트 설정 확대 권한을 추정하지 않는다.

### Codex 실행 순서

1. 최신 `codex/isolated-learning-transfer` 협업 remote·CURRENT/보고서/한정 승인서 확인, ff-only clean. 신규 AVD를 실제 생성할 OS와 Android image/host ARM64 번역·디스크 여유·유일 이름/isolated `ANDROID_AVD_HOME`·`ANDROID_SDK_HOME`·ADB endpoint·예상 serial을 확인. 기존 Flip5, 다른 AVD, 사용자 자료 접근·수정·삭제0. 전역 ADB kill/restart 금지. 고유 분리/지원이 불가하거나 관리자·OS 전역 변경 필요하면 생성 전 STOP.
2. **신규 빈 AVD 하나만 생성**, 계정/개인 데이터/앱87/기존 userdata/snapshot 없이 **최초 부팅 최대1회**. 첫 부팅 중 시스템 기본 네트워크 연결 가능성은 이번 한정 승인으로 수용하지만, 인터넷 차단 성공으로 간주하지 않는다. 부팅 이후 새 AVD 고유 identity/상태·네트워크 관측 기록. 부팅 실패 시 자동 재시도·다른 기존 AVD로 대체 금지.
3. **기존 Alpha87 APK 설치 전** 신규 AVD의 활성 backend(NAT/Wi-Fi/netsim/host-access, IPv4/IPv6/DNS 등) 외부 통신이 전부 차단됐음을 실제 실행 환경에서 입증. 비행기모드, Wi-Fi 끄기, `restrict=on` 중 하나만으로 전체 PASS 금지. 전체 호스트 방화벽·proxy·ACL·관리자 권한 변경 금지; 무해한 전용 테스트 endpoint에서만 관측하고 Play/Firebase/Render/OpenAI/개인서비스 요청0. 실효 차단을 증명할 수 없으면 **APK 설치/실행0으로 STOP**.
4. 위 gate 통과 후에만 이전 검증된 QA `alpha87-qa-universal.apk`의 bytes **36,037,610**·SHA256 **5f7df0239b454f7536042ec6fdbae7a20b7a5f693013b1ad9f3de1f22d8dffdb**·QA signer SHA256 **928A9A6D7B5CAB5A2CE77B3662FFE8C2DC1FCB5F79F740D0A301AA5CEF985E80** 재대조, ARM64 호환 점검 후 신규 serial 지정 ADB에서만 설치. 기존 Play upload key/DPAPI/Firebase 보호파일 열람0. 과거 AAB JAR strict 경고 보존. APK/APKS/QA 키 재생성 금지.
5. 설치 및 네트워크 격리 검증된 새 AVD에서만 오프라인 UI·테스트용 질문노트 생성/수정, 실제 마이크 녹음/파일 영속·재생, 강제종료 후 복구, 완료된 읽기 10회(미완료 제외), 다시 말하기 1회 및 중복 방지. 입력 장치/로그인이 없으면 사실대로 BLOCKED/NOT_RUN, fake PASS 금지. 실계정/Google 로그인/실구매/유료 AI·운영 API 호출 금지.
6. 이번 단계는 `coordination/reports/RELEASE-004-ALPHA87-FIRSTBOOT-QA-RESULT.md`, CURRENT REVIEW만 협업 브랜치에 일반 push. remote SHA·실제 AVD 생성/부팅 횟수·네트워크 증거·설치/기능별 판정·기존 자료/기기 무변경 범위·승인 미소진 상태 보고 후 STOP. 개인정보/QA keystore/원시 로그는 Git에 올리지 않는다. 새 AVD·QA 증거 임의 삭제·다음 TASK 발행 금지.

**FIRSTBOOT_OWNER_APPROVED_ONE_AVD_ONE_BOOT / INSTALL_AFTER_EGRESS_PROOF_ONLY / 88_SIGN_0_OF_1 / GRADLE_PROBE_0_OF_1 / TRACK_B_HOLD / TASK_026_HOLD / TASK_028_HOLD / PRODUCTION_NO_GO.**

## 2026-11-05 최신 사용자 GO — Windows 표준 QA 전용 계정 1개 (ADB 인증키 격리)

**최신 이 섹션 우선 / `QA_STANDARD_ACCOUNT_OWNER_GO_CONDITIONAL` / 권장 모델 GPT-6 Astra / Ultra.** [신규 승인 전문 및 안전 경계](../reports/RELEASE-004-ALPHA87-WINDOWS-QA-ACCOUNT-AUTHORIZATION.md), [이전 ADB 차단 검토](../reports/RELEASE-004-ALPHA87-ADB-CHATGPT-REVIEW.md). 단순 env/`ADB_VENDOR_KEYS`·다른 서버 포트로 기존 `adbkey` 격리를 가정했던 작업은 재시도하지 않는다.

### 실행 순서 — 실제 PC 담당 Codex

1. 협업 `CURRENT.md`와 최신 3개 문서, 고정 APP88/runner/server SHA, 기존 QA APK byte/hash와 ADB 기본 사용자 프로필 조사 결과를 확인. clean ff-only, 기존 사용자 계정·Flip5·기존 AVD/서버/자료 무접근. QA 표준(non-admin) *신규 로컬 Windows 계정1개* 생성에 필요한 대화형 관리자 승인과 OS 보안 암호 입력 가능 여부부터 검증.
2. 사용자만 Windows의 **대화형 보안 UI**에서 계정 암호를 직접 입력·설정. Codex가 Password를 CLI 파라미터/PowerShell SecureString 코드/스크립트/stdin/env/Git/log로 받거나 자동 생성해서 저장 금지. 대화형 계정 생성/관리자 UAC 권한 경계를 만족하지 못하면 계정 생성 **0회**, `INTERACTIVE_USER_ACTION_NEEDED`로 STOP. 실제 사용자에게 PC UAC/Windows 암호 입력을 맡기되 비밀을 채팅에 요구하지 않는다.
3. 새 비관리자 계정의 실제 SID/token, Windows `CSIDL_PROFILE` 기반 기본 ADB key 경로/QA 프로필 파일 격리, 기존 사용자 비밀 폴더 접근 **DENIED**를 파일 내용/해시/목록을 열지 않고 권한 결과 코드로 확인. 기존 계정/ACL/group membership·개인 키/DPAPI/Firebase/원본 소스/캐시 절대 변경 금지. ACL 거부 검증이 불명확하면 ADB/AVD 시작 전 STOP.
4. 신규 QA 계정 전용으로 공개 Android SDK emulator/system image/toolchain과 **이미 생성된** Alpha87 QA APK 1개만 해시/패키지/인증서 재검증 후 독립 물리 복사. QA APK **36,037,610B** SHA256 **5f7df0239b454f7536042ec6fdbae7a20b7a5f693013b1ad9f3de1f22d8dffdb** signer SHA256 **928A9A6D7B5CAB5A2CE77B3662FFE8C2DC1FCB5F79F740D0A301AA5CEF985E80**. QA 키/APKS·운영 비밀 복사 금지, APK 재빌드/재서명 금지. 계정 분리와 QA 기기 설치가 무관한 Windows 업데이트/기능·방화벽 변경 금지.
5. QA 계정 인증키/새 ADB endpoint·explicit emulator serial, USB/mDNS/기존 emulator 자동 탐색을 **지원된 설정과 실제 분리 증거**로 보장하기 전에는 ADB 서버 시작 금지. 기존 5037 서버·USB Flip5·다른 AVD를 enumerate/kill/reboot/install하지 마. 자동 탐색 차단이 입증되지 않으면 STOP.
6. 안전 검사 후 **딱 신규 빈 AVD1대 생성, 최초 부팅 최대1회**. Google 로그인/계정·개인자료·매일 오픽 APK 없이 부팅하고 기본 Android 시스템 통신 가능성을 기존 승인대로 인정; 부팅0/1은 성공적으로 시도할 때만 소진, 실패시 재시도0. 새 AVD identity·serial을 기록. 부팅 완료 후 **APK 설치 전에** NAT/Wi-Fi/netsim/host·IPv4/IPv6/DNS 등 실효 네트워크 차단 증명. 비행기모드만으로 성공 처리하지 않고 실패 시 앱 설치/실행0 STOP.
7. 위 gate 성공 시 새 QA AVD에 준비된 기존 APK만 설치, 노트 생성/수정·마이크 실녹음/재생·강제종료 후 보존, 10회 읽기, 다시 말하기1회·중복 집계 오프라인 QA. 온라인 계정/실서비스 필수라면 BLOCKED/NOT_RUN; 가짜 성공 금지.
8. `coordination/reports/RELEASE-004-ALPHA87-WINDOWS-QA-RESULT.md`와 CURRENT REVIEW만 일반 push/remote SHA 일치 확인 후 STOP. 생성 계정 정보는 **비식별화된 상태/권한 확인 결과만** 기록하고 자격증명·SID 원문·홈 전체 경로·QA key·원시 emulator/ADB 로그/실데이터를 Git에 올리지 않는다. 생성한 새 계정/AVD/QA 증거 임의 삭제 금지.

**조건/잔여:** 새 Windows 계정 생성은 사용자 명시 승인에 포함, 그러나 Windows 대화형 입력·관리자 승인 불가 시 STOP. 현재 AVD 첫부팅 **0/1**, 앱88 AAB signing **0/1**, Gradle probe **0/1**, 트랙B backup/restore **0/1**. 원본 APP88/runner/server·기존 QA APK/키·Flip5·모든 기존 AVD 변경 금지. TASK-026/028 HOLD, Play/Render/실구매/유료AI/실계정 호출 금지. `PRODUCTION_NO_GO`.
