# VERORY 내부 테스트 실행 기록 — 2026-10-11

현재 단계: v24 후보 빌드 전. 게시 완료 기록은 후속 검증 후 갱신한다.

- 작업 브랜치: codex/ai-cost-telemetry; 시작 HEAD: 5b37cfeda3af80ac582aeacd565f9e72a470e526.
- Play Console의 현재 내부 트랙: 23 (1.0.0-beta.5-play.11), 내부 테스터에게 제공됨.
- 전체 업로드 App Bundle 최대 versionCode: 23. 새 후보: 24 / 1.0.0-beta.5-play.12.
- 기존 v23 AAB는 업로드하지 않음. 기존 upload certificate 및 package com.justspeak.app 유지.
- 짧은 로컬 native staging 절차: 환경변수 ORG_GRADLE_PROJECT_veroryNativeBuildStagingDirectory=C:\Temp\v24telemetry 설정 뒤 scripts/buildAndroidPlayBundle.ps1 실행. 기존 dpapi 서명 wrapper는 비밀값을 출력하지 않으며 AAB JAR 서명과 기존 SHA-256 정책을 확인한다. EAS/유료 클라우드 빌드 없음.
- Gateway는 별도 서비스. 기록상 대상 just-speak-beta-gateway / srv-dapr62s9v7es739l8ejg / Singapore / 단일 instance / 기존 /var/data/just-speak/gateway.sqlite. 현재 운영 대상·mode·deployed revision·repo/build procedure는 인증된 콘솔에서 확인하지 못했다. 이 상태에서 임의 deploy하지 않는다.
- 운영 데이터 연결과 반복 점검 경계: [모니터 실행 기록](VERORY_AI_CALL_MONITOR_2026-10-11.md).
- 최종 타입 PASS. 관련 12 suite / 113 tests PASS.
- 허용 범위 전체 회귀: 초기 실행 84 suite / 861 PASS / 4 기존 실패 / 2 skip / native infrastructure failure 0. 최종 버전 변경 뒤 전체 재실행 결과를 갱신한다.
- 기존 실패 4개는 저장된 baseline의 이름·정규화 assertion 원인과 모두 일치: feedbackRevealPolish09E의 320/411/840 layout 문자열 3개 및 undefined의 reference document 부재 1개. 제외 6 suite: stage1Runner, targetedRetestPrep, qwenRetest, localApiEnv, durableAudioExport, stage2Runner. 기본 인증파일·과거 개인 오디오 접근 때문에 제외; 유료 네트워크 테스트를 실행하지 않는다.
- Expo install --check PASS (offline 검사의 신뢰도 경고 포함). expo-doctor 20/21; non-CNG native/app.json 동기화 경고 1개. prebuild나 보안/환경 변경으로 경고를 숨기지 않음.
