# RELEASE-004-A-UNBLOCK — ChatGPT 최종 코드 검토

검토일: **2026-11-05 KST**. 검토 협업 SHA `fa6d05bd2c21a1026fb79b1c01dacad12be37b50`, runner 구현 SHA `b48b187cc959e177dea71d8363c3daacdee7bfad`.

**CODE_PATCH_PASS (tested synthetic scope) / AAB_READY=false / REAL_SIGNING_NO_GO.**

- GitHub 원격 compare에서 기존 runner `7c97e82c1f1623a3f141a647ab0c8f903c2b6c55` → 새 runner `b48b187cc959e177dea71d8363c3daacdee7bfad`는 1 commit, 정확히 **6파일**(Job C# helper·PowerShell preflight·회귀 fixture/test), 기존 앱88 대비 허용 8개 실행기/테스트 파일 외 제품 코드 수정 없음.
- 코드상 `CreateProcessW` 생성 시 `PROC_THREAD_ATTRIBUTE_JOB_LIST` 및 suspended 생성, 소속 확인 후 resume, 비상속 `KILL_ON_JOB_CLOSE` Job·표준 입출력 handle allowlist·bounded 종료를 사용한다. 직접 child Kill만 하던 구 경로에 비해 실제 개선. 사용자 비밀·실제 Gradle 없이 가짜 Gradle→Java→자손의 timeout/출력상한/강제종료·기타 시나리오에서 잔존 자손0을 보고.
- 보고 결과 **257 합성 테스트 실행 PASS / 0 fail**은 Job PS5 19+PS7 19, 보강 handle PS5/PS7 각1, signing/wrapper PS5 108+PS7 109. 서로 다른 제품 기능 257개 또는 실 AAB·Firebase·Gradle 동작 증거로 해석 금지.
- Node optional peer(`peerDependenciesMeta.optional`) 부재만 허용하고 필수·설치 패키지의 버전/lock hash 검증을 유지. Hermes 예상 정적 coordinate `com.facebook.hermes:hermes-android:250829098.0.17`, Foojay marker1.0.0, RN0.86.3/Node engine 정합성 교정. **Maven 실제 resolved variant**는 미검증.
- 기존 검증된 4,891개/313,196,121 bytes와 BOM POM1개를 보존; @react-native/gradle-plugin 0.86.3 공식 npm archive 1개를 추가 SRI 검증. Node lock 876개 위치·2,089개 edge 분석은 합성/정적이며 **실행 가능한 단일 Node+Maven closure 및 source-bound reviewed manifest 없음**.
- 최종 source 수정은 비밀 파일/키/앱 코드 수정이 없었으며 sign0, Gradle0, device QA0. 기존 승인된 signed QA AAB 1회는 **0/1 미소진**. Android private Firebase binding, AAB native/tool/log 쓰기 경계, Render 독립 백업과 계정 이의제기 완료 등 운영 GO 근거도 없음.

## 다음 단일 조치

**[RELEASE-004-A-CLOSURE](../tasks/RELEASE-004-A-CLOSURE.md)**: 같은 runner SHA에 결합된 **완전한 공식 공개 의존성 manifest와 하나의 실행 가능한 격리 입력 트리**를 마련한다. 기존 공개 자산은 재사용; 부족 파일만 공식 공급처와 lock SRI/SHA로 확인. Gradle configuration·real native/서명 실행, 보호 Firebase read는 이 단계에 포함하지 않음. 정적 resolver만으로 전이 graph/variant를 확정할 수 없다면 필요한 **공개 전용 Gradle resolution의 정확한 제한 실행 계약**을 제출한 뒤 STOP; 보이지 않는 동적 variant를 임의 PASS 처리하지 않는다.

**RELEASE-004 A/B 조건부 승인 및 TASK-026/028 HOLD 유지, PROD_NO_GO.**
