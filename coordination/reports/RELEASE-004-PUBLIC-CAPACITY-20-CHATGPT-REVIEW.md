# RELEASE-004-PUBLIC-CAPACITY-20 — ChatGPT REVIEW (2026-11-12 KST)

- **판정: ACCEPTED_SAFE_STOP / PINNED_QA_RECORDING_ROUTE_MISMATCH.** 제품 녹음/Android AAC/서버 호환성 PASS가 아니다.
- 기준 원격 SHA: `7db57e17317f0076b4de8ee8c60cfddd0294d9cb`; [RESULT](RELEASE-004-PUBLIC-CAPACITY-20-RESULT.md), [VALIDATION](RELEASE-004-PUBLIC-CAPACITY-20-VALIDATION.json), [TASK](../tasks/RELEASE-004-PUBLIC-CAPACITY-20.md).
- GitHub diff 확인: 전 단계 `9dbb400cd10b6e300f061a5bbbb8e575975d4433` 대비 CURRENT+RESULT+VALIDATION 문서3개 변경, 앱/서버/빌드 코드 변경0. 이번 ChatGPT 검토는 제출 문서·기존 소스 확인이며 Windows/APK/ADB 실실행을 재현하지 않았다.

## 판정 근거

1. Codex 보고: 단일 Flip5 `SM-F731N`/Android16을 기존 ADB에서 최소 read-only 확인. QA APK `com.justspeak.app.qa` code88의 고정 SHA/서명/Hermes 검증 PASS. QA package 미설치, 설치·녹음·파일 추출0회.
2. 고정 QA APK는 `verory_account_vault_enabled=false`, `verory_google_auth_enabled=false`, JS `ACCOUNT_VAULT_ENABLED=false`. 일반 UI의 실제 경로는 `AudioService`/`expo-audio`이며 CAP20이 요구한 `AccountVaultModule` 전용 경로와 다르다. 코드·바이너리 근거로 구분했지만 실제 앱 실행 관측은 아니다.
3. **CAP20 지시서 설계 오류:** 이미 vault-disabled로 고정된 QA APK를 지정하면서 vault-native 출력을 필수라고 썼다. 이것을 앱 자체의 회귀 또는 검증 성공으로 오판하지 않는다. 범위 외 플래그 변경·빌드·브리지 우회 없이 중단한 판단은 옳다.
4. 사용자 오프라인/조용한 녹음 환경 확인 응답도 미수신이므로 privacy gate를 PASS로 취급할 수 없다. 과거 CAP17 508개 test-only PASS를 실제 Android 원본 검증으로 재계산하지 않는다.

## 출시 우선순위 전환

사용자는 2026-11-11 출시 목표가 지났음을 확인했고, **새 지시서 작성 전 매번 출시 상태 점검**을 요청했다. 이에 따라 CAP21 임의 발행을 중단하고 [LAUNCH-GATES](../RELEASE-004-LAUNCH-GATES.md)와 [LAUNCH-RECOVERY-01](../tasks/RELEASE-004-LAUNCH-RECOVERY-01.md)에 출시 차단 전수 점검과 단일 우선순위 결정을 맡긴다.

- 현재 **PRODUCTION_NO_GO / AAB_READY=false / PUBLIC_COST_CLOSURE=false / 기능 OFF**, signed AAB 0/1·release graph0/1 미소진, TASK-026/028·Track B HOLD.
- CAP20의 Flip5 QA 한정 승인을 다른 APK 빌드·앱 설치·실 AI/결제/운영 배포 권한으로 확대하지 않는다.
