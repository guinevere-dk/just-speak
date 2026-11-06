# RELEASE-004 — Play 서명 체인 확인 및 기존 업로드 P12 실제 서명 검증

**2026-11-06 KST · OWNER_AUTHORIZED_FOR_READ_ONLY_PREFLIGHT · GPT-6 Astra / Ultra**

## 목적

11월 10일 조건부 출시 목표를 위해 **서명 문제를 1회 결론낸다**. 이전 Documents 전체 키 탐색 `RELEASE-004-DOCUMENTS-SIGNING-KEY-AUDIT`는 **실행 전 HOLD / SUPERSEDED_FOR_NOW**. 그 지시서에 따른 전체 Documents 재귀 탐색·신규 키 후보 발굴은 이번에 하지 않는다.

기존 검증 사실:
- Flip5의 `com.justspeak.app` 설치본: `1.1.5(84)`, signer SHA256 `CF31291854BE72B363C2CA93D7E164C37FFC797EF2CF5D7294E21AD8971D115B`.
- 지정된 just-speak용 PKCS12: 대응 저장 암호파일의 CurrentUser DPAPI 해제와 P12 MAC VerifyMac=true, 인증서 SHA256 `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0`. 별도 공개 Play upload cert와 일치. **개인키 실제 사용 가능성은 미검증.**
- Google Play App Signing이면 개발자 **upload** 키와 Google 보유 **app signing** 키가 서로 다른 것이 정상일 수 있다. Flip5 업데이트 목적이라고 기기 설치본과 같은 개인키를 무작정 찾지 말 것.

## 이번에 실제 허용된 작업 (순서대로)

1. 기준 `guinevere-dk/just-speak` / `codex/isolated-learning-transfer` 최신 HEAD, AGENTS, CURRENT, [직전 P12 보고서](../reports/RELEASE-004-ALPHA87-P12-SIGNER-CHECK-RESULT.md), [Flip5 signer 보고서](../reports/RELEASE-004-ALPHA87-FLIP5-SIGNER-QA-RESULT.md)를 확인. 원본과 미커밋 작업 보존. `npm run workspace:check`는 기존 스크립트의 통상 범위만 허용. 본 작업에서 Gradle/ADB·AVD를 시작하지 않는다.
2. 이미 로그인된 소유자 Play Console에서 **읽기 전용**으로 해당 앱 패키지 `com.justspeak.app`와 Play App Signing 가입 여부, `업로드 키 인증서` SHA256, `앱 서명키 인증서` SHA256을 확인한다. 콘솔 경로는 UI에 따라 앱 무결성(App integrity)/Play app signing 또는 Protected with Play → Play Store protection → Manage Play app signing. 다른 앱·결제·세금/개인정보/계정 보안 화면을 열지 않는다. 로그인·추가 인증/UAC·권한 부여가 필요하면 UI를 대신 조작하거나 우회하지 않고 콘솔 판정만 `OWNER_READ_ONLY_CHECK_NEEDED`로 남긴다.
3. Play upload fingerprint는 기존 P12의 전체 `E7E31A…C4885E0`와 대조. Play app signing fingerprint는 Flip5의 전체 `CF3129…971D115B`와 대조. **표시된 모든 키의 용도·현재 Android 16(Flip5)에 적용되는 classical signing cert·키 업그레이드/회전 이력**을 구분하며 적절한 활성 cert가 무엇인지 모르면 `PLAY_APP_SIGNER_UNRESOLVED`로 기재. 공개 SHA256만 정제된 보고서에 기록하고 콘솔 화면 캡처·로그 전체 저장 금지. Play 설치 출처는 콘솔 cert만으로 증명됐다고 선언하지 않는다.
4. 기존 P12에서 cert/MAC 성공한 결과를 재사용하되, **그 정확히 알려진 P12와 대응 암호 파일 1쌍만** 사용해 `PrivateKeyEntry` 실제 사용 가능성을 확인한다. 다른 Documents 후보 탐색/다른 프로젝트 키/암호 파일은 읽지 않는다. 이전 검증된 CurrentUser DPAPI 경로를 동일 사용자 아래에서만 사용하되 암호를 CLI 인자, shell history, stdin/PTY, env var, 클립보드, stdout/stderr, 파일/Git/채팅/스크린샷으로 내보내지 않는다. 암호 평문은 process-local 메모리로만 제한한다.
5. 실데이터/릴리스 파일이 아닌 **새로운 임시 난수 challenge** 1건에 대해 P12의 실제 개인키로 메모리 내 서명을 만들고, 동일 인증서의 공개키로 검증한다. 사용된 알고리즘/패딩과 `PrivateKeyEntry` 소속 확인. 가능하면 비영속/ephemeral import를 사용하고 개인키 파일 export·키스토어 복제·OS 영구 키 등록 금지. 성공해야만 `UPLOAD_PRIVATE_KEY_SIGN_VERIFY_PASS`; P12 MAC/cert 확인만 성공하면 `PRIVATE_KEY_USE_UNVERIFIED`. 실패 시 비밀을 출력하지 말고 정제된 원인만 보고한다. 동일 키로 APK/AAB 서명하지 않는다.
6. 결론은 독립된 세 질문으로 제시:
   - `PLAY_UPLOAD_CERT_MATCH`: Play 등록 upload cert와 P12 cert 일치 여부
   - `PLAY_APP_SIGNER_MATCHES_FLIP5`: Play가 Android 16에 제공하는 app signing cert와 Flip5 설치본 cert 일치 여부
   - `UPLOAD_PRIVATE_KEY_SIGN_VERIFY_PASS`: 현재 로컬 P12에서 실제 서명·검증 가능 여부
   세 조건이 모두 PASS여도 `SIGNING_ROUTE_PREFLIGHT_PASS`일 뿐 **AAB_READY/PRODUCTION_GO 아님**. 일치하지 않으면 Play internal track/Flip5 in-place update를 실행하지 말 것.
7. 결과 `coordination/reports/RELEASE-004-PLAY-SIGNING-ROUTE-PREFLIGHT-RESULT.md`에 Play 접속 경로/앱 identity 확인, 지문 2개 대조, 개인키 challenge 결과, 읽기/서명/기기·Play 변경 횟수(0 포함), 남은 blocker 및 다음 **단일 실행 단계**를 간결히 작성. `coordination/CURRENT.md`와 보고서만 stage/commit/push, remote SHA 대조 후 REVIEW로 중단. 입력한 암호·파일 경로/alias/SID/키 바이트/임시 서명 결과는 Git 및 대화로 공개하지 않는다.

## 이후 실행 경로 (이번에는 실행하지 않음)

두 공개 cert 매칭 및 P12 challenge PASS면 다음 요청에서 **정식 v88 AAB 생성/서명**, 그다음 별도 승인 후 **Google Play 내부 테스트 트랙을 통한 Flip5 기존 데이터 보존 업데이트**를 검토한다. 새로 만든 QA 전용 cert로 서명한 v87 APK를 Flip5의 기존 `com.justspeak.app` 위에 덮어쓰지 않는다. 기존 앱을 uninstall/pm clear 하지 않는다.

현재 앱88 `release/minimal-88-20261103 @ 0e632c59d775e072936044d5dce247ae74fb8cc2`; runner `release/isolated-play-signing-20261104 @ b48b187cc959e177dea71d8363c3daacdee7bfad`; server `release/account-p0-completion-20261104 @ 8d31ca303c7ab3cc40b910c667c013d537d5f9bf` 불변. AAB88 서명0/1·public Gradle probe0/1·Track B backup/restore0/1 미소진, TASK-026/028 HOLD. `AAB_READY=false`, `PRODUCTION_NO_GO` 유지.

**금지:** Play 업로드/트랙·키 변경·키 reset·등록 수정/출시, Google/Firebase/Render 설정 변경, 결제, ADB/AVD/Flip5 조작, 앱 빌드·서명·설치, 개인키 반출, Windows 계정/UAC/ACL 변경.
