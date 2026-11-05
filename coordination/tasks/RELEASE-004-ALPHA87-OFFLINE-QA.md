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
