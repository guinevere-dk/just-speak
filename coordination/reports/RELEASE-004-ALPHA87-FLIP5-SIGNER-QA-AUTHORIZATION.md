# RELEASE-004 Alpha87 — Flip5 동일 서명 데이터 보존 QA 한정 변경 승인

**일자:** 2026-11-06 KST  
**상태:** OWNER_GO_CONDITIONAL / REPLACES_WINDOWS_QA_ACCOUNT_AS_ACTIVE_PATH  
**대상:** Galaxy Z Flip5 (SM-F731N), `com.justspeak.app`, 기존 Alpha87 QA 입력  
**실행 모델:** GPT-6 Astra / Ultra

## 사용자 최신 지시

> 좋아. Document 폴더에서 인증서 찾고 동일하게 맞춰서 QA 진행해라

바로 앞 대화에서 사용자는 기존 Windows 계정과 신규 AVD 대신 **이미 연결한 Flip5에서 직접 또는 Codex가 조작하는 테스트**를 요청했고, 같은 서명키를 이용한 데이터 보존 업데이트 방법을 선택했다. 이 문서는 그 최신 범위만 기록한다.

## 정확한 승인 해석

1. **적극 사용 승인:** 이 PC의 기존 Windows 사용자 세션에서 **Flip5 한 대**의 읽기 전용 설치본 신원/서명/버전 확인, 프로젝트 관련 Documents 폴더의 기존 서명키 후보 *공개 인증서 지문* 대조. 일치하는 키의 정당한 사용과 데이터 보존형 오프라인 QA를 조건부 허용. Flip5 물리 조작은 사용자 또는 대상 고정 ADB로 할 수 있다.
2. **이전 경로 보류:** 신규 Windows 표준 QA 계정 생성, 새 AVD 생성/첫 부팅은 이번 작업에서 실행하지 않는다. 기존 Windows QA 보고서는 역사적 증거로 보존. 이전의 Flip5 비접촉·기존 프로필 ADB 키 비사용 조건은 **이 Flip5 한정 테스트에 대해서만** 대체한다. ADB가 현 로그인 프로필의 기본 인증키를 로드할 가능성은 사용자가 선택한 기존 PC-기기 연결의 정상 동작으로 인정하되, 키 본문을 읽거나 다른 기기에 접속할 권한은 아니다.
3. **조건부 서명:** 현재 Flip5 설치본의 실제 APK 서명 SHA-256과 사용 가능한 **기존 개인키의 인증서 SHA-256이 정확히 같을 때만** 서명 가능한 QA 후보를 준비한다. 인증서 파일만으로 서명할 수 없고, Play 업로드 키가 Play 배포용 *앱 서명키*와 같다고 가정하지 않는다. 키 소유권·매칭·실제 서명 가능성·패키지와 versionCode를 실증한다. 불일치, 키 부재, 암호 안전 입력 불가 시 설치 전 STOP.
4. **최우선 보존:** Flip5의 기존 `com.justspeak.app`, 노트·음성·로컬 DB와 그 외 앱/파일을 삭제·초기화·덮어쓰기 금지. `adb uninstall`, `pm clear`, downgrade, 기존 사용자 데이터 복사/업로드 금지. Android의 정상 업데이트 조건뿐 아니라 앱 코드의 migration 위험도 점검하며, 기존 데이터의 복구 가능성을 입증 못하면 **기존 앱 업데이트 실행 금지**; 읽기 전용 검사 및 기존 설치본 수동 QA까지만 보고한다.
5. **비밀 보호:** Documents 내 범위를 *just-speak 연관 서명 후보 및 프로젝트 Android debug keystore*로 한정. SideClock/다른 프로젝트 키·암호, Play/Firebase/DPAPI 보호 입력 광역 검색 금지. private key/암호·암호파일 내용/원시 경로·기기 serial·노트·녹음 원본을 Git·채팅·로그에 노출/복사하지 않는다. 암호는 사용자만 안전한 로컬 입력 경로로 제공하고, 자동 추측·비밀번호 파일 무차별 복호화 금지.
6. **실기능 범위:** 조건 충족 후에만 기존 앱의 오프라인 질문노트·실녹음/재생·종료 후 저장·읽기10회·다시 말하기1회·중복 카운트. 실계정 로그인·Play/Render/Firebase/OpenAI 실제 API·유료 AI·구매 호출 금지. 오프라인 차단 상태가 입증되지 않으면 앱 QA 호출 전 STOP.
7. **출시 경계:** Alpha87 검증은 최소88 릴리스 AAB/서명/운영 시스템 GO가 아니다. 앱88, runner, server 원본 불변. AAB88 서명0/1, 공개 Gradle 진단0/1, B backup/restore 각0/1 미소진, TASK-026/028 및 트랙 B HOLD, Play 업로드·Render 배포·PRODUCTION NO-GO 유지.

이 승인 기록 자체는 Flip5 접근·인증서 조회·새 APK 서명·설치·QA 수행이 아니다. 모든 단계는 [실행 지시서](../tasks/RELEASE-004-ALPHA87-FLIP5-SIGNER-QA.md)와 후속 객관적 결과로만 판정한다.
