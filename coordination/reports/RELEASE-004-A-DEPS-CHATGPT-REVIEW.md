# RELEASE-004-A 공개 의존성 준비 — ChatGPT 검토

- 검토 시점: 2026-11-05 KST.
- 대상 협업 SHA: `809ff552bfca6997494dafe159b032a1169817ff`.
- 제품 source SHA: `0e632c59d775e072936044d5dce247ae74fb8cc2` (1.1.9/88).
- 격리 서명 실행기 후보: `7c97e82c1f1623a3f141a647ab0c8f903c2b6c55` (실 빌드 미실행).

**판정: 승인된 공개 의존성 준비의 검증된 부분은 수용 / AAB_READY=false / SIGNING_ATTEMPT_USED=0/1 / PRODUCTION_NO_GO.**

## 사용자 요청 충족 여부

사용자는 고정88에 필요한 공개 Node/Gradle9.3.1/React Android/Hermes/Foojay 의존성만 원본 삭제·비밀 접근·소스 변경 없이 공식 해시 검증/격리 준비하고, 그 뒤 AAB 실행 가능 여부만 보고하라고 승인했다. 승인 후 별도 세션에서 실행된 기존 GitHub 기록을 검토했으며 **이번 ChatGPT 검토에서 새 다운로드/복사/빌드 시도는 0**이다. 같은 cache 준비를 반복할 근거 없음.

- 최초 공개 입력 준비 [RELEASE-004-A-PUBLIC-DEPS-RESULT](RELEASE-004-A-PUBLIC-DEPS-RESULT.md): Gradle 9.3.1 검증본, React Native0.86.3의 독립 staging **3,911파일 / 308,572,701bytes**, 원본 및 복사 해시 검증. AAB 불가 판단은 실제 빌드 실패가 아니라 선행조건 검사 결과.
- 후속 [RELEASE-004-A-FOLLOWUP-RESULT](RELEASE-004-A-FOLLOWUP-RESULT.md): 기존3,911개 SHA 재검증0 mismatch, 검증된 RN archive에서 누락 **980파일/4,623,420bytes** 추가 확보. 공개 입력 두 격리 위치 합계 **4,891파일/313,196,121bytes**, 별도 BOM POM 1개. 서로 다른 staging 경로의 bytes 합계로, 단일 실행 가능한 Node root/Maven cache의 완결성이 아니다.
- lock의 unresolved peer30개는 optional=true라 검사기에서 설치 필수로 강제하면 안 됨. 검사기는 Hermes `com.facebook.react:hermes-android:0.86.3`를 요구하지만 RN/Gradle 정적 예상 `com.facebook.hermes:hermes-android:250829098.0.17`과 불일치. Foojay marker 공식 checksum 404로 현재 아티팩트/전이 검증 미완료. 공식 공급처 증거 없이는 무검증 fetch/대체 mirror 금지.
- 코드 후보 runner의 PS5 89/89·PS7 90/90 합성 회귀 통과는 실제 Gradle/서명 가능성을 입증하지 않음. 후속 자손 프로세스 모의 timeout에서 **부모 Kill 후 child가 살아 있고 합성 비밀 환경값 보유**함을 재현. 보안상 실제 보호 입력을 주입하는 빌드 금지.
- 현재 실제 Firebase Android 입력의 최신 연결/project/OAuth/signer binding, native/toolchain/전체 Node+Maven closure, 폐쇄된 자식 환경 및 로그·파일 경계가 검증되지 않음. 변경 없는 앱88 소스가 빌드 가능한지 확인하려면 이 부분을 추가로 닫아야 한다.

## 단일 결론과 경계

**AAB_READY=false.** 현재 조건에서 기존 일회성 QA signed AAB build를 시도하지 않는다. 사용자 승인1회는 **0회 사용**, 격리 QA·Play 업로드·서버 배포·운영 데이터 접근 0회.
현재 [RELEASE-004-A-FOLLOWUP-MINIMUM-AUTHORIZATION-DRAFT](RELEASE-004-A-FOLLOWUP-MINIMUM-AUTHORIZATION-DRAFT.md)는 **NOT_APPROVED**. 새 Windows native/Job helper, 그에 따른 source patch·보호 Firebase read·공개 Gradle resolution·실 Gradle/서명은 이번 공개 의존성 승인에 포함되지 않는다. 별도 범위를 사용자가 실제 승인하면 그 승인 항목만 실행한다. 과도한 추가 감사·전체 CI/TASK026·028 재개 금지.
**출시 실무 우선순위:** 자손 프로세스 종료/비밀 보호 1건 → 실제 공개 Node/Maven closure + 올바른 Hermes/optional 검사 1건 → Firebase 현재 binding 및 native/log preflight 1건. SOURCE_FREEZE88 및 트랙 B 조건부 HOLD 유지.

**PUBLIC_DEPS_PARTIAL_PASS / AAB_READY=false / NO_SIGNING_ATTEMPT / PRODUCTION_NO_GO / NO_PLAY_PUBLISH / NO_LIVE_DEPLOY / TASK-026 HOLD / TASK-028 HOLD.**
