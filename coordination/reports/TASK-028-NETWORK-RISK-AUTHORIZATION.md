# TASK-028 추가 승인 — 단발 HTTPS Redirect 및 잔여 Egress 위험 수용

- 일시: 2026-11-02 (Asia/Seoul)
- 승인상태: **OWNER_APPROVED_ONE_SHOT_STANDARD_HTTPS_EGRESS_RISK**
- 사용자 응답: ChatGPT가 TASK-028의 **비밀 없는 Linux Debug CI 단 한 번**에 한해, 공개 의존성 원천에서 시작한 HTTPS 다운로드의 최종 redirect 호스트 강제 제한 불가능성과 일반 hosted runner의 잔여 외부 통신·private 앱 소스 노출 가능성을 명시적으로 설명하고 위험 수용 여부를 물었고, 사용자가 **“승인한다”**고 답함.
- 기존 조건부 CI 승인서: [TASK-028-AUTHORIZATION](TASK-028-AUTHORIZATION.md). 이 문서는 기존 실행 횟수·소스·비용·자산 권한을 **변경하지 않고 네트워크 위험 수용만 추가**한다.

## 정확한 추가 허용 범위

1. GitHub-hosted 표준 Linux ubuntu-24.04의 승인된 **수동 Debug job 최대1회**에서 고정된 공개 npm/Gradle/Maven/SDK 의존성을 표준 HTTPS 방식으로 다운로드할 수 있다. npm ci/Gradle/sdkmanager 등의 자동 HTTP redirect **최종 호스트를 도구별 강제 allowlist로 제한할 수 없다는 위험** 및 plugin/build scripts/외부 코드가 인터넷 연결을 이용할 수 있다는 잔여 위험을 수용한다.
2. 입력은 원래 승인된 immutable source 859b9c3e84fd6a8897b5c440f212b876206637fb 및 심사된 **344 public-allowed paths / 343 Git blobs**와 승인 npm lock 및 공개 Android/Gradle 빌드 입력에만 한정한다. 비공개 GitHub repo의 이 일부 코드가 hosted runner에 전송되고, 제3자 의존성 코드의 런타임 접근·외부 유출 가능성을 완전히 없앨 수 없음을 인지한다.
3. 이 수용은 네트워크 강제 통제가 성공했다는 증명이 아니다. **ONE_SHOT_STANDARD_HTTPS_EGRESS_RISK_ACCEPTED**를 보안 리스크 수용 상태로 기록하되 **NETWORK_EGRESS_ENFORCEMENT=NOT_IMPLEMENTED** 등 통제 미구현 상태도 별개로 표시한다. 기존 TRANSPORT_ENFORCEMENT_IMPLEMENTED=False를 무조건 True로 바꿔서 실제 네트워크 봉쇄가 생긴 것처럼 주장하면 안 된다.
4. 시작 저장소 URL/도메인·HTTPS 원칙, npm lock SHA512 integrity, Gradle9.3.1 ZIP SHA256 검증, Gradle 공개 dependency 저장소 명시, Android NDK/CMake 정확한 버전, Git 소스/blob/lock SHA, token lifetime·최소 권한, 비밀 정보 차단, 수동 단발 한도를 모두 유지한다. HTTP로 명시적 downgrade하거나 불명의 private registry·계정 credential 또는 임의 설치를 도입하는 변경은 여전히 금지한다. redirect/의존성 공급망·plugin egress를 완전히 차단할 수 없다는 사실은 남긴다.

## 기존 승인의 불변 제한

- 기본 브랜치 p1-ai-quality-spike의 최소 workflow 등록 및 공개 INPUTS 파일 외 변경 불허. source/lock/기능/Gradle/Release guard 수정·전체 브랜치 병합 금지.
- 수동 workflow_dispatch **최대1회**, 단일 ubuntu-24.04 job **최대60분**, Gradle :app:bundleDebug **최대1회**, 재시도·다른 runner·자동 fallback 금지.
- 추가 청구액 **$0 필수**: 실제 dispatch 직전 GitHub Actions compute 포함 credit·저장공간 및 초과 청구 차단을 읽기 전용 확인. 불명확하면 NO_DISPATCH. 과금 설정·요금제 변경 불허.
- token 권한 contents:read만, checkout credential persist off, 실 Play/Firebase/개인 keys·repo/environment secrets·PAT/SSH·OIDC 사용 금지. 표준 GitHub token은 취득 단계에서만 최소 사용하고 build 환경에 명시 전달 금지. GitHub Actions 제공 token의 존재 자체를 완전히 제거했다고 과장 금지.
- disposable Debug key 최대1개, Debug AAB/정제 검증 JSON·로그만 총100MiB 이하 private artifact 최대1회, 보존1일. 로그인/결제/AI/운영/Release 서명/Play 업로드, 사용자 녹음·DB·다른 프로젝트 비밀 접근 금지.
- TASK-026 Windows native 추가 재시도/C:\b ACL 및 로컬 공개 복사, 기존 artifact 삭제/정리/force push 모두 미승인. SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH 유지.

## 실행의 선행조건

- 기존 TASK-028의 독립 GO 절차(immutable inputs, input allowlist, action 전체 SHA, static YAML/Bash/Python 검증, 기본 브랜치 이력, 돈/공간 검사, signed Debug만, 최소 artifact)는 그대로 적용.
- 네트워크 항목에서만 '강제 redirect-host 차단 구현' 대신 **명시적 위험 수용 + 공개 원천 HTTPS·무결성 검증 + 비밀/토큰 분리**를 인정한다. 미해결된 다른 차단 조건은 새 승인 없이 우회하지 않는다.
- Codex는 같은 TASK-028 REWORK의 새 보안 정책을 구현·검증한 뒤 조건이 충족될 때만 workflow 등록/dispatch. 이전 초안의 redirect hard-block을 단순 플래그 토글로만 해제하지 않으며, 검증 변경 내용/잔여위험/실제 횟수와 SOURCE SHA 및 비용 증거를 보고한다.

추가 승인은 **네트워크 위험 범위 한 가지에 대한 명시적 승낙**이며, CI가 안전하거나 성공한다고 보증하지 않는다.
