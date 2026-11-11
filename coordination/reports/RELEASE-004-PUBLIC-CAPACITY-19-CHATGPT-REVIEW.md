# RELEASE-004-PUBLIC-CAPACITY-19 — ChatGPT REVIEW (2026-11-11 KST)

- **판정: ACCEPTED_SAFE_STOP / RUNTIME_BLOCKED.** CAP19의 Android 실녹음/호환성 PASS가 아니다.
- 검토 기준: 원격 `65446a66517e71e25710810561409a05da94e38b`; [RESULT](RELEASE-004-PUBLIC-CAPACITY-19-RESULT.md) / [VALIDATION](RELEASE-004-PUBLIC-CAPACITY-19-VALIDATION.json) / [TASK](../tasks/RELEASE-004-PUBLIC-CAPACITY-19.md).
- GitHub compare: 기준 `620cb2501f594f964656ca072ad5dd34b0e9ee21` 이후 1개 커밋, 수정은 CURRENT와 RESULT/VALIDATION 문서 3개뿐. 앱·서버·빌드·실행 코드는 변경되지 않았다.
- 본 검토는 제출 문서/원격 diff 확인이다. Windows 방화벽·호스트 설정·실기기·OpenAI를 ChatGPT가 독립 재시험한 결과가 아니다.

## 판단과 경계

1. 현재 Windows 방화벽의 기본 outbound=Allow 및 범위 한정 차단 규칙으로는 CAP19가 요구한 AVD 전체 외부/LAN/host egress 차단을 보장하지 못한다. 격리된 ADB, host mic 차단 및 CPU/RAM/6GiB hard limit도 입증되지 않았다.
2. 사전조건이 실패했으므로 AVD 생성/부팅/ADB/녹음 A1·A2 0회로 종료한 것은 요구된 fail-closed 동작이다. **보안 게이트 준수만 인정**하며 Android 입력/디코딩/서비스 호환 검증은 0건이다.
3. 같은 Windows 호스트에서 동일한 격리 조건을 그대로 재시도하는 CAP20은 발행하지 않는다. 격리 요구사항을 몰래 완화해 소급 PASS 처리하지 않는다.
4. 사용자 2026-11-11 후속 승인: **QA Flip5 실기기에서 비개인 테스트 녹음 2건의 생성·해당 파일 한정 추출·오프라인 파서/디코딩**으로 전환. 이는 CAP19 AVD 승인과 별도이며, Fold8 개인폰·다른 기기·기존 계정/저장 자료·실제 OpenAI 및 운영 연결에 대한 허가가 아니다.
5. 새 [CAP20 지시서](../tasks/RELEASE-004-PUBLIC-CAPACITY-20.md)는 **이미 만들어진 독립 QA 패키지(`com.justspeak.app.qa`)**를 우선 검증한다. 이미 설치된 기존 앱 업데이트·제거·데이터 초기화, 서명 우회, 무검증 APK 설치를 승인하지 않는다. 기기/앱/파일 전달 관문을 통과하지 못하면 다시 BLOCKED/PARTIAL로 명시한다.

## 남은 미증명 및 출시 HOLD

- CAP16/17 synthetic M4A 파서 결과와 508개 테스트는 과거의 test-only 성과다. 실제 Android native capture 2개, AAC 전체 디코딩, UI와 실제 파일 시간 비교는 아직 없다.
- 실제 gpt-transcribe의 `usage.seconds`·청구 반올림·조직/프로젝트 강제 지출 상한·전용 시험 키·최다 2회 유료 호출 승인은 **별도 OWNER_INPUT_REQUIRED**. CAP20은 이를 시험하지 않는다.
- **PRODUCTION_NO_GO / PUBLIC_COST_CLOSURE=false / AAB_READY=false / 기능 OFF** 보존. signed AAB 0/1, release graph 0/1 미소진; TASK-026/028와 Track B HOLD.
- GitHub 문서만 승인 범위에서 작성한다. main 병합·출시 빌드·Play/Render/Firebase 변경 없음.
