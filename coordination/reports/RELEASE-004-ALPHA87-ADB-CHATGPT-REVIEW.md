# RELEASE-004 Alpha87 FIRSTBOOT — ChatGPT REVIEW / Windows ADB 인증키 경계

기준일: 2026-11-05 KST; 입력 보고서 커밋 `3b97acffb0e9491c4926ed2cfe9321943610a9b5`.
**판정: REVIEW_ACCEPTED_AS_BLOCKED / WINDOWS_ADB_AUTH_HOME_ISOLATION_UNPROVEN / FIRSTBOOT_0_OF_1 / DEVICE_QA_NOT_RUN / PRODUCTION_NO_GO.**

## 근거

- 제출 remote HEAD 3b97ac... 직접 확인. 이전 `0c18b60d9d3acc14000eca8b0ffeb64c1c4c950f` 승인에 따른 첫부팅 가능 위험은 **이미 수용됐으며** 과거 egress-first 요구를 재부과한 실패가 아님.
- 현재 공개 Android platform-tools36.0.0 `adb.exe` 크기 6,641,760B·SHA256 `1e1c2280b90b3f01ad84cd8df4858b1b1995012814f3ca8893bcc3ba3848edec` 정적 검사만. 기존 `.android`/adbkey·기기·AVD 본문 조회0, ADB server/AVD 생성/최초부팅0, APK 설치/기능 QA0.
- AOSP 현재 공개 클라이언트: `adb_auth_init()`이 사용자 기본 `adbkey`를 먼저 로드하고 `ADB_VENDOR_KEYS`는 추가 키를 로드한다. Windows의 `adb_get_homedir_path()`가 `SHGetFolderPathW(CSIDL_PROFILE)` 프로필 기반. 공개 코드와 설치된 platform-tools36.0.0 완전한 byte-to-source 대응 증명은 아님. 원인/위험 판단은 타당. https://android.googlesource.com/platform/packages/modules/adb/+/HEAD/client/auth.cpp , https://android.googlesource.com/platform/packages/modules/adb/+/refs/heads/main/adb_utils.cpp
- ADB 포트 `-P`/`ADB_VENDOR_KEYS`/`ANDROID_SDK_HOME` 환경변수만으로 **실행 계정의 기본 Windows 인증키 접근을 차단했다는 증거가 아님**. 키/파일을 건드리지 않고도 인증키를 읽을 우려가 남아 있으므로 이전 중단은 옳다.

## 실무 판단 및 구체적 해소 경로 — 별도 owner GO 없이는 실행 금지

**동일 프로필에서 환경변수만 바꿔 ADB를 반복 실행하는 접근 중단.** Windows QA 실행 계정을 분리하는 것이 더 직접적이고 검증 가능한 해결책:

1. **기존의 별도 Windows 표준(non-admin) 로컬 계정이 있다면 해당 계정만 검토**, 없으면 새 **QA 전용 로컬 표준 계정 1개**만 생성. 관리자 UAC/계정 생성은 기존 사용자 승인 범위 밖이며 *별도 명시 OWNER 승인* 필요. Microsoft 계정 연결/클라우드 동기화·기본 관리자 권한 부여 금지. 비밀번호는 Windows secure UI에서 사용자가 입력하도록 하고 채팅/Git/Codex stdout/보고서에 복사 금지.
2. 새로운 Windows logon token과 별도 `CSIDL_PROFILE` 경로 및 해당 계정의 새 `.android/adbkey`가 실제 QA-only인지 입증. **기존 Windows 사용자 계정의 private 폴더/adbkey의 기존 ACL을 바꾸지 않는다.** 기존 키 내용/해시/개인 절대 경로 읽기 금지. 대상 protected 경로 접근이 OS에서 거부되는지 **권한 체크/접근 거부 코드만** 취득(키 본문은 열지 않음). 접근 거부가 증명되지 않으면 STOP.
3. 기존 Google/Play/Firebase/Render/OpenAI 자격증명·프로젝트 원본·기존 캐시/기기/AVD/사용자 자료는 QA 계정에 **전달하거나 마운트하지 않는다**. 이미 SHA 검증된 QA APK 1개와 필요한 공개 Android emulator/SDK 이미지/도구만 정확한 hash를 재확인하여 분리된 QA 계정으로 제공할 것. 대규모 설치·다운로드/신규 유료 자원/호스트 전역 설정·방화벽/ACL 변경은 별도 승인 없이 불허.
4. 별도 계정의 ADB 서버만 비기본 포트·명시 serial/고유 AVD 위치로 시작하고, 설치 전 대상 AVD가 **유일**한 QA target인지 검증. ADB의 USB/mDNS 자동검색을 막는 공개 지원 설정·작동 검증이 없다면 그 자체로 STOP. 기존 adb server(`5037`) 중지·기존 USB/Flip5 enumerate/기존 기기 제어·전역 `adb kill-server` 금지.
5. 새로운 AVD 최초 빈 부팅 0/1 한정 승인은 **그대로 미소진**. 새 계정/인증키/기기 target 완전 분리 검증 뒤에만 이전 승인 범위 내 신규 빈 AVD 최대1회 첫 부팅 허용. 부팅 시 기본 시스템 network 가능성은 승인대로 인정. **앱 설치 전에** 외부 네트워크 egress 차단을 실증. 증명 불가면 설치0·앱실행0 STOP. APK/QA key 재생성0; 해시 `5f7df0239b454f7536042ec6fdbae7a20b7a5f693013b1ad9f3de1f22d8dffdb` 기존 산출물만 사용.
6. 통신 차단을 증명한 새 QA AVD에서만 테스트용 노트·실제 녹음/재생·강제종료 후 영속·읽기10회·다시 말하기1회·중복 방지. 계정로그인/실구매/유료AI/운영 API 금지. 단계별 PASS/FAIL/BLOCKED/NOT_RUN과 실제 호출/소진 횟수 구분.

## 사용자의 승인 선택 전 현재 경계

- **이번 검토 자체는 신규 로컬 Windows 계정 생성·Windows 관리자 변경·AVD 생성·ADB 서버/USB 조회·앱 설치/실행을 승인하지 않음.** 향후 사용자가 'QA용 표준 Windows 로컬 계정 생성 1회 및 해당 계정에서만 ADB/AVD 테스트' 범위를 명시 승인하면 기존 FULL QA 조건을 재개할 수 있다. OS/계정 관리가 번거로우면 이 PC의 AVD QA를 HOLD하고 별도 깨끗한 테스트 PC를 사용해야 한다.
- Alpha87 QA APK 준비·서명 검증은 완료되어 재작업 금지. 앱88, runner, server 불변. **Firstboot 0/1, 88 AAB sign0/1, Gradle probe0/1, B backup/restore 각0/1**. B/TASK-026/028 HOLD. 정책 P/E DRAFT/null, Play account issue/appeal unresolved. 출시 GO 아님.

**REVIEW_ACCEPTED / NEXT_OPTION_STANDARD_WINDOWS_QA_USER_OWNER_APPROVAL / NO_WINDOWS_ACCOUNT_CREATION_YET / NO_ADB_OR_AVD / DEVICE_QA_BLOCKED / PRODUCTION_NO_GO.**
