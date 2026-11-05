# RELEASE-004 Alpha87 — 전용 Windows 표준 로컬 QA 계정 생성 조건부 승인

**승인일:** 2026-11-05 KST.
**OWNER 상태:** `OWNER_APPROVED_CONDITIONAL_STANDARD_WINDOWS_QA_ACCOUNT`.
**모델:** GPT-6 Astra / Ultra.
**협업 기준 원격 HEAD:** `722063cda550e73d61fbe7203702d129e8dbeeb4`.

## 사용자 명시 승인

> 모델: GPT-6 Astra / Ultra
>
> RELEASE-004 Alpha87 기기 QA를 위한 별도 Windows 표준 로컬 계정 1개 생성 및 검증을 조건부 승인한다.
>
> 최신 원격 HEAD 722063cda550e73d61fbe7203702d129e8dbeeb4 및 CURRENT.md, RELEASE-004-ALPHA87-ADB-CHATGPT-REVIEW.md를 확인해.
>
> 1. QA 전용 비관리자 로컬 Windows 계정 하나만 생성해. Microsoft 계정 연결, 기존 계정 설정 변경, 기존 사용자 폴더 ACL 변경은 금지해. 관리자 권한은 계정 생성에 필요한 승인된 작업으로만 한정해.
> 2. 암호는 Windows 보안 입력 화면을 통해서만 설정하고, 채팅·Git·Codex 로그에 입력하거나 보관하지 마. 안전한 대화형 입력이 불가능하면 중단해.
> 3. 새 계정의 실제 Windows 사용자 프로필·SID·ADB 인증키 경로가 기존 사용자와 분리되어 있는지 확인해. 기존 adbkey의 내용·해시는 읽지 마. 기존 보호 폴더에 대한 접근이 OS 권한으로 거부되는지 안전하게 검증하고, 불확실하면 STOP해.
> 4. 검증된 공개 Android SDK 도구와 기존 QA APK만 격리 환경에 제공해. 원본 프로젝트·기존 사용자 DB·녹음·서명키·Firebase·DPAPI·기존 AVD를 복사하거나 공유하지 마.
> 5. 새 계정에서만 ADB 서버·신규 AVD를 사용해. 기존 기본 ADB 서버, Flip5와 다른 AVD에 접속하거나 종료하지 마. 기존 기기 자동 검색을 막을 수 없으면 ADB를 실행하지 마.
> 6. 모든 안전 관문 통과 후에만 이미 승인한 신규 빈 AVD 최초 부팅 최대 1회를 진행해. 초기 Android 시스템 통신 가능성은 기존 승인대로 허용해.
> 7. Alpha87 APK 설치 전 실효 네트워크 차단을 입증해. 실패하면 설치·실행 없이 중단해. 성공하면 기존 QA APK SHA256 5f7df0239b454f7536042ec6fdbae7a20b7a5f693013b1ad9f3de1f22d8dffdb만 설치해 오프라인 노트·녹음·재시작 보존·읽기10회·다시 말하기1회를 시험해.
> 8. APK/QA 키 재생성, 새 AAB 빌드, Play/Render 운영 작업, 실계정·실구매·유료 AI 호출 금지. QA 결과를 REVIEW로 푸시하고 SHA 확인 후 종료해.
>
> 기존 첫 부팅 승인 0/1, AAB88 서명 0/1, Gradle 진단 0/1, 트랙 B 및 TASK-026/028 HOLD 유지. 새 TASK 자동 발행 금지.

## 안전성 조건과 실행 한계

1. **비관리자 QA 계정 딱 1개**: 새로운 QA 전용 표준 로컬 계정 1개만 생성한다. 기존 계정을 QA용으로 재활용하지 않는다. 새 계정 생성은 기존 사용자 세션에서 필요한 최소 관리자 UAC/승인만; 도메인/회사·Microsoft 계정 연동/Windows Hello 연계/기존 계정 정책·기존 ACL 변경 금지. 실제 생성에는 Windows 대화형 관리자 승인/입력이 필요하므로 자동화 불가 시 `INTERACTIVE_USER_ACTION_NEEDED`로 정지한다.
2. **자격증명 비노출:** password는 Windows의 실제 안전한 대화형 UI에서만 사용자 직접 입력. Codex가 임의 암호를 생성해 코드/환경/명령행/로그에 주입하거나 screen scraping·readback·계정 비밀번호 초기화, 자격증명 전달 금지. 안전한 UI 경로가 없으면 계정 생성 **0회**로 STOP.
3. **기존 사용자 보호 구역 비접근:** QA 표준 토큰(SID 및 groups)과 실제 OS profile directory의 분리, 기본 ADB `.android/adbkey` 경로 분리 증거 확보. 기존 프로필의 보호파일 본문/이름 목록/해시·키/DPAPI/Firebase/고객DB/녹음 열람 금지. OS 접근 거부 확인은 보호 파일을 열거나 내용을 읽지 않는 최소 권한검사 결과/거부 코드만 기록하고, 불분명하면 STOP. 기존 private 폴더/사용자 홈·기기 인증키 ACL **절대 변경 금지**.
4. **격리 ADB 검증:** Windows의 ADB 기본 키 저장 위치는 로그인 프로필 기준이므로, `ADB_VENDOR_KEYS`나 포트 변경만으로 통과했다고 주장하지 않는다. QA 계정에서의 adb.exe(고정 SHA)와 독립 사용자 토큰/프로필을 실제 대조. ADB server 비기본 loopback endpoint/명시 serial/USB·mDNS·emulator 자동검색 제한이 **현재 설치된 바이너리에서 확실히 강제**되는지 확인. 기존 포트5037/서버·Flip5/기존 AVD를 건드릴 위험이 있으면 ADB 실행 전 STOP.
5. **QA 파일 반입:** 기존 QA APK 1개와 필요한 공개 서명 검증/Android SDK·emulator 도구만 SHA·크기/버전 확인 후 QA 프로필에 *독립 물리 사본*으로 전달할 수 있다. 원본 Git repo, 원본 cache/키 파일·DPAPI·Google 인증/token·Firebase 보호정보·사용자 AVD userdata를 QA 계정과 공유/마운트/하드링크하지 않는다. 신규 SDK 이미지 다운로드·관리자/시스템 방화벽 변경 등 자동 확대 금지.
6. **첫 부팅·앱 실행은 별개의 관문:** 새 QA 유일 AVD 생성 사전 안전 통과 시 **최초 부팅 최대1회** (기본 Android 시스템 인터넷 가능성 허용). 아직 부팅0/1. 앱 APK 설치 **전** 현재 에뮬레이터 모든 관련 NAT/Wi-Fi/netsim/IPv4/IPv6/DNS/host 경로의 외부 egress 차단을 실제 검증; 게스트 Wi-Fi/offline 단일 설정만으로 전체 PASS 금지. 미입증이면 설치/실행0으로 STOP. 첫 부팅이 실패해도 자동 재시도 금지.
7. **오프라인 앱 QA:** 기존 `alpha87-qa-universal.apk`, 36,037,610B SHA256 `5f7df0239b454f7536042ec6fdbae7a20b7a5f693013b1ad9f3de1f22d8dffdb`; 신규 QA signer SHA256 `928A9A6D7B5CAB5A2CE77B3662FFE8C2DC1FCB5F79F740D0A301AA5CEF985E80`. **APK/APKS/QA 키 재생성0**. 안전한 격리 새 AVD에만 설치. 노트·진짜 마이크 녹음/재생·재시작 뒤 영속·10회 읽기/다시 말하기1회/중복계수 확인. 로그인이 필요하거나 입력장치가 없으면 `BLOCKED/NOT_RUN` 판정, 가짜 성공 금지.
8. **예외 없는 HOLD:** 기존 앱88 SHA `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` 불변. 88 AAB 서명0/1, Gradle probe0/1, B backup/restore 각0/1 미소진. TASK-026/028 HOLD, Play/Render/실계정/유료AI/구매/운영DB 접근 금지. 위험 확대·추가 계정·Windows 기능 활성화 금지.

## 결과 제출

`coordination/reports/RELEASE-004-ALPHA87-WINDOWS-QA-RESULT.md` 및 `coordination/CURRENT.md`로 제출한다. 계정 생성 성공 여부, 대화형 안전입력 필요성, QA SID·profile의 **비식별/최소** 식별 증거, 보호 영역 접근 거부 **결과 코드만**, ADB/AVD/네트워크 각 게이트, 첫 부팅 횟수·앱설치/오프라인 시나리오 PASS/FAIL/BLOCKED/NOT_RUN, 기존 소스·기기 보존, 승인 횟수, 정확한 remote SHA를 기록한다. **Windows 암호·사용자 SID/기본 홈 전체 경로·private 파일명/경로/개인정보·QA keystore/log 원본은 절대 Git/채팅에 보존하지 않는다.** 일반 push 후 REVIEW/STOP. 새 TASK 자동 발행0.

**STANDARD_QA_ACCOUNT_OWNER_GO / INTERACTIVE_SECURE_PASSWORD_REQUIRED / ZERO_PERMISSION_WEAKENING / FIRSTBOOT_0_OF_1 / 88_SIGN_0_OF_1 / GRADLE_PROBE_0_OF_1 / TRACK_B_HOLD / TASK_026_HOLD / TASK_028_HOLD / PRODUCTION_NO_GO.**
