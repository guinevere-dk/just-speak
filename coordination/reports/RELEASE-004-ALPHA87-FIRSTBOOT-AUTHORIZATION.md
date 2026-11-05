# RELEASE-004 Alpha87 — 신규 빈 AVD 최초 부팅 한정 예외 승인

**승인일:** 2026-11-05 KST.
**상태:** `OWNER_APPROVED_ONE_EMPTY_AVD_FIRST_BOOT_EXCEPTION`.
**권장 모델:** GPT-6 Astra / Ultra.
**대상 기준:** 협업 SHA `e96782b3d0b161a01ad9c0ce9107d79d72100635`. 원본 Alpha87 준비 APK SHA256 `5f7df0239b454f7536042ec6fdbae7a20b7a5f693013b1ad9f3de1f22d8dffdb`.

## 사용자 명시 승인

> 모델: GPT-6 Astra / Ultra
>
> RELEASE-004 Alpha87 격리 QA의 신규 AVD 최초 부팅 조건만 한정 변경 승인한다.
>
> 최신 협업 원격 HEAD e96782b3d0b161a01ad9c0ce9107d79d72100635 및 CURRENT.md, Alpha87 APK 검토보고서를 확인하라.
>
> 1. 완전히 새로운 QA 전용 AVD 1대만 생성한다. 사용자 계정, Google 로그인, 개인정보, 매일 오픽 APK, 기존 스냅샷·userdata는 포함하지 않는다. 기존 Flip5와 모든 기존 AVD, 개인 파일은 접근하거나 변경하지 않는다.
> 2. 이 빈 AVD의 최초 부팅 최대 1회에 한해 기본 Android 시스템 서비스의 외부 통신 가능성을 허용한다. 초기 부팅의 외부 네트워크 차단을 입증했다고 주장하지 마라. 부팅 이후 신규 AVD 식별자·상태와 네트워크 연결 여부를 기록한다.
> 3. 매일 오픽 APK 설치 전에 신규 AVD의 모든 관련 외부 통신 경로를 실제로 차단하고 그 효과를 검증하라. 게스트 비행기 모드·Wi-Fi 끄기만으로 완전한 차단이라고 판정하지 마라. 검증 실패 시 앱 설치·실행 없이 중단하라.
> 4. 네트워크 차단과 ARM64 실행 호환성, 전용 ADB serial이 확인된 경우에만 기존 준비된 Alpha87 QA APK(SHA256 5f7df0239b454f7536042ec6fdbae7a20b7a5f693013b1ad9f3de1f22d8dffdb)를 신규 AVD에 설치한다. APK·QA 키를 재생성하지 마라.
> 5. 기존 승인대로 오프라인 질문노트, 실제 녹음·재생, 강제종료 후 데이터 보존, 읽기10회·다시 말하기1회·중복 집계를 검증한다. 실계정·Google 로그인·실구매·유료 AI·운영 서버 호출 금지.
> 6. 호스트 전체 방화벽·프록시·ACL 변경, OS 관리자 권한 변경, 기존 기기/AVD 조작, Play 업로드·Render 배포·신규 AAB 빌드 금지. 조건 불충족 시 우회하지 말고 중단하라.
> 7. 결과를 Alpha87 QA 후속 REVIEW로 제출하고 원격 SHA 확인 후 중단하라. 88 AAB 서명 0/1, Gradle 진단 0/1, 트랙 B 및 TASK-026/028 HOLD 유지. 다음 TASK 자동 발행 금지.

## 정확한 해석과 안전 경계

1. **이전 첫부팅 전 전체 egress 차단 요건의 예외는 새로 만든 빈 AVD 딱 1대, 최초 부팅 최대 1회뿐.** 시스템/Google 서비스의 임의 통신 가능성은 허용된 위험이며 egress 차단 성공으로 판정하지 않는다. 이 동안 Alpha87 APK 미설치, 서명키/개인 데이터/Google 로그인/운영 앱 네트워크 사용0. **부팅이 불안정해도 자동 재시도 금지.**
2. 부팅 전 신규 QA만의 Android home/AVD directory/userdata/snapshot/temp/ADB server 포트 및 예상 emulator serial을 분리해 기존 Flip5/AVD/기타 기기 비접촉을 검증. 읽기 전용 메타데이터 충돌 확인 외 기존 사용자 자료/기기 내용 조회 금지. 기존 AVD reset/kill/overwrite, 기본 ADB 서버 kill/restart, 전역 `adb`·기본 타깃 명령 및 호스트 전체 방화벽/프록시/ACL·관리자 설정 변경 금지.
3. **첫 부팅 후 앱 설치 전에** 현재 활성 AVD 네트워크 backend별(기본 NAT/Wi-Fi/netsim/host-only/IPv4/IPv6/DNS/리다이렉션 등) guest/host 외부 도달 차단이 실제 강제됐다는 **객관적 증거** 필요. 비행기 모드/Wi-Fi off/-restrict 플래그 하나만으로 전체 경로 PASS 금지. 외부 테스트는 본인이 제어하는 무해한 테스트 endpoint/네트워크 관찰만; 운영 Play/Firebase/Render/OpenAI/실계정 접속 시험 금지. 해당 차단을 호스트 전역 설정 변경 없이 구현·증명할 수 없으면 STOP, 앱 install/start 0.
4. 신규 AVD 타깃 `adb -s` 또는 격리 ADB server+serial만 사용; 강제종료 시 대상 새 AVD 1대 외 조작 없음. ARM64 네이티브 번역 및 Hermes/SQLite/audio 실기능은 실제 설치·실행 후에만 PASS 판정. 런타임 호환성 미확정이면 INSTALL_BLOCKED로 보고.
5. APK 변환/키 발급 재실행0. 기존 QA universal APK **36,037,610bytes/SHA256 `5f7df0239b454f7536042ec6fdbae7a20b7a5f693013b1ad9f3de1f22d8dffdb`**, 신규 QA signer SHA256 `928A9A6D7B5CAB5A2CE77B3662FFE8C2DC1FCB5F79F740D0A301AA5CEF985E80`; 설치 직전 해시/서명 확인. QA 테스트 인증서는 Play upload와 구별. 온라인 계정/결제/AI/서비스 호출 금지.
6. 녹음 PASS는 실제 기기 입력/재생과 사용자 전용 테스트 자료의 파일 영속성 확인 시에만 인정. 테스트 기기에서 입력 불가·오프라인 로그인 요구·DB/노트 접근 불가 시 해당 시나리오 `BLOCKED/NOT_RUN`, fake success 금지. offline 질문노트 생성·수정, 실제 녹음/재생, 앱 강제 종료 후 노트/녹음, 10회 읽기(미완료 제외)·다시 말하기 1회·중복 카운트 확인.
7. 원본 AAB·앱88/runner/server·Play upload key·DPAPI·Firebase 보호 입력·기존 QA APK/APKS·다른 AVD/Flip5 및 사용자 DB/녹음 보존. `88 AAB sign 0/1`, `Gradle probe 0/1`, `B backup/restore each 0/1`; Track B / TASK-026/028 HOLD. Play upload/Render LIVE 변경/실결제/유료 AI/새 AAB 생성 모두 0.
8. `coordination/reports/RELEASE-004-ALPHA87-FIRSTBOOT-QA-RESULT.md`와 CURRENT REVIEW에 최초 부팅 횟수·AVD identity·실제 격리 근거·install 및 QA 항목별 PASS/FAIL/BLOCKED·앱 자료 비공개/기기 보존·모든 승인 횟수를 명시하고 일반 push/SHA 확인 후 STOP. QA AVD와 증거 임의 삭제 금지.

**FIRSTBOOT_ONE_TIME_OWNER_GO / INSTALL_CONDITIONAL_ON_VERIFIED_EGRESS_BLOCK / APK_ALREADY_PREPARED / NO_AAB88_BUILD / NO_PLAY_PUBLISH / NO_LIVE_DEPLOY / PRODUCTION_NO_GO.**
