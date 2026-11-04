# RELEASE-004 / 트랙 A — 공개 의존성 격리 준비 추가 승인

- 승인일: 2026-11-04 KST.
- 승인 상태: **OWNER_APPROVED_PUBLIC_DEPENDENCY_STAGE_ONLY**.
- 대상 제품 Git SHA: **0e632c59d775e072936044d5dce247ae74fb8cc2** (`release/minimal-88-20261103`), `com.justspeak.app / 1.1.9(88)`.

## 사용자 승인 원문

> RELEASE-004 트랙 A의 공개 의존성 준비를 추가 승인한다. 앱 소스 0e632c59d775e072936044d5dce247ae74fb8cc2에 필요한 node_modules, Gradle 9.3.1, React Android, Hermes, Foojay 공개 의존성만 기존 검증된 캐시에서 격리 작업공간으로 복사하거나 공식 공개 저장소에서 고정 버전·해시 확인 후 취득하도록 허용한다. 신규 유료 리소스·비밀파일 복사·서명키 변경·원본 소스 또는 기존 캐시 삭제·빌드 정책 완화 금지. 검증 불가 시 중단. 기존 AAB 1회 서명 승인과 A/B 다른 경계는 그대로 유지한다. 준비 후 실제 AAB 실행 가능 여부를 보고하라.

## 이번 단계에서 허용

1. 앱 후보의 `package-lock.json`, `package.json`, `android/gradle/wrapper/gradle-wrapper.properties`, Android/Gradle 공개 선언과 기존 RELEASE-004-SIGNING-PREFLIGHT.md를 읽어 **정확한 공개 의존성 폐쇄 목록**과 부족분을 정의한다. 이미 승인된 87 signed 빌드 입력/캐시 증거를 교차 검증하되 실행하지 않는다.
2. Node 설치 의존성(`node_modules` 전체 중 고정 lock과 일치하는 승인 공개 패키지·전이 의존성), Gradle **9.3.1** 공식 배포본, 해당 앱의 React Android/Hermes/Foojay 및 필요한 공개 Gradle/Maven 전이 아티팩트만 대상. 기존 검증된 공개 캐시에서 **물리적으로 분리된 새 격리 작업공간**으로 복사하거나 공식 공급처에서 **고정 버전·신뢰 가능한 SHA-256/lock integrity 확인 후** 다운로드할 수 있다.
3. artifact/파일 이름이나 기존 cache 디렉터리 존재만으로 provenance·integrity PASS 선언 금지. 기존 cache의 원본 SHA/크기·공개성·소스 대응과 복사 후 SHA 일치, 저장소 URL/공식 검증 지문을 기록한다. 검증 가능하고 충돌 없는 명시 경로만 허용. 서명·개인파일·DB·음성·토큰·`.env`·사용자 파일·운영 키·빌드 결과/사용자 cache를 무작위 재귀 복사하지 않는다.
4. 다운로드는 필수 공개 입력만 공식 호스트 HTTPS에서 수행. checksum 없는 배포물, 버전 충돌, 의존성 그래프가 확장되거나 자격증명/새 결제·유료 저장소가 요구되는 경우 STOP. 가능한 경우 설치 스크립트/Gradle 빌드/네이티브 스크립트를 실행하지 않는 **순수 준비**로 마친다. 취득한 공개 입력을 정적 검증/격리 staging하는 것과 실제 빌드/서명 실행은 구분한다.
5. 후보 소스 SHA·기존 branch/working tree, original 캐시·signing/private 입력/기존 AAB/AVD/Flip5·운영 DB는 모두 불변. `git reset --hard`, `git clean`, 광범위 권한 변경, 파일 삭제·서명키 수정·Firebase 비밀 복사, Gradle 정책 해제, 임의 variant 변경 금지.

## 가장 중요한 기존 signer 경계

- RELEASE-004 preflight에 따르면 **Alpha87과 동일한 legacy signing wrapper가 `GRADLE_USER_HOME`을 사용자의 표준 home으로 강제 지정한다**. 앱 후보에서 `node_modules`가 없고 그 표준 home에는 Gradle9.3.1 배포본, React Android/Hermes/Foojay 일부가 없다. 별도 격리 폴더에 public cache를 복사해도 원래 wrapper가 그것을 읽는다는 보장은 **없다**.
- **실제 wrapper/code/policy·보호된 owner Gradle home을 수정하거나 우회하지 말 것.** 격리된 공개 입력이 원본 wrapper의 정확한 dependency resolution에 안전하게 연결되는 기존 승인 경로가 있는지 정적 분석하고, binding이 불가능하거나 새 launcher·owner home 변경이 필요하면 **AAB_READY=false / WRAPPER_BINDING_BLOCKED**로 보고하라. 준비 단계에서 무리하게 Gradle을 실행하거나 키를 열어 확인하지 않는다.
- 기존 Firebase Alpha87 파일 경로 부재·v28 candidate binding 불확실성, DPAPI/key·자식 실행 환경/출력 로그 private path 노출 위험은 **이 공개 의존성 승인만으로 해소되지 않는다**. 이번 단계에서 private 원문/해시·암호화 키를 읽지 말고 존재·이력에 기반한 미검증 항목으로 남겨라.

## 종료 판단

- `A_PUBLIC_INPUTS_STAGED_AND_VERIFIED` 또는 `A_PUBLIC_INPUTS_BLOCKED`를 각각 원본/복사 전후 SHA·공개 provenance/closure·잔여 toolchain/runtime·저장공간·원본 보호 검증으로 결정.
- **AAB_READY=true는 정확한 서명 실행기와 고정 앱 SHA에서 공개 input closure + 보호 Firebase 바인딩 + private log/child 환경 경계가 모두 검증된 경우만**. 실제 AAB 서명·Gradle 호출·키 복호화 없이 판단. 하나라도 UNKNOWN이면 AAB_READY=false와 단일 최소 blocker 목록.
- `coordination/reports/RELEASE-004-A-PUBLIC-DEPS-RESULT.md`, 공개 자료만 기록한 검사 manifest JSON, `coordination/CURRENT.md` REVIEW를 협업 브랜치에 commit/push 후 remote SHA 일치 확인. 민감 로컬 절대 경로·키/환경 원문·개인 파일 metadata는 문서에 기록하지 않는다.
- **이번 승인으로 AAB 서명·Gradle 빌드 실행을 새로 요청하지 않는다.** 기존 트랙 A의 QA AAB **최대1회 시도 승인**은 조건부로 살아 있으나 아직 시도0/소진0. 사용자 요청이 '준비 후 실행 가능 여부 보고'이므로 이번 턴에는 **준비/정적 검증까지만** 하고 결과를 보고한 뒤 멈춰라.
- RELEASE-004 트랙 B: 독립 encrypted storage/책임자/비용/writer drain/키/복원 위치 미확정이면 **BLOCKED_PRECHECK** 유지, 운영 DB/키 접근·backup/restore0. Play 최근 issue appeal/출시 NO_GO, Play 탭 재탐색 금지. TASK-026/028 HOLD. 운영 배포·고객 데이터·Play 제출·실구매/AI는 모두 금지.

**OWNER_APPROVED_PUBLIC_DEPENDENCY_STAGE_ONLY / NO_AAB_EXECUTION_THIS_STAGE / PRODUCTION_NO_GO / NO_PLAY_PUBLISH / NO_LIVE_DEPLOY / NO_REAL_PURCHASE / NO_PAID_AI / TASK-026 HOLD / TASK-028 HOLD.**
