# RELEASE-004-A-CLOSURE — ChatGPT REVIEW / 공개 Gradle 그래프 확보 방식 결정

2026-11-05 KST. 검토 대상 `codex/isolated-learning-transfer @ 70f9e1cb4e114f8c98bb239a8a561c8607788137`. **REVIEW_ACCEPTED_AS_BLOCKED / NO_REAL_GRADLE_GO / AAB_READY=false.**

## 제출 검증

- 앱 `release/minimal-88-20261103 @ 0e632c59d775e072936044d5dce247ae74fb8cc2` 및 runner `release/isolated-play-signing-20261104 @ b48b187cc959e177dea71d8363c3daacdee7bfad` 원격 확인. 제품 소스/runner 변경0.
- [RESULT](RELEASE-004-A-CLOSURE-RESULT.md)의 `BLOCKED_CLOSURE_PLAN_NOT_EXECUTABLE` JSON은 완료된 공개 의존성 manifest가 아니며, `files/node/maven/mavenRoots`가 비어 있다. **874 Node locations / 763 unique archive 미검증 영수증**, 실 구동 시 바로 763개 다운로드해야 한다는 뜻은 아님. 과거 Gradle9.3.1/RN 공개 staging 보존.
- 기존 runner의 엄격한 위치 계약은 Winx64 비호환 optional11개도 설치 요구하며, Maven POM parser는 BOM dependencyManagement constraints와 실제 runtime dependencies, POM parent 및 .module selected variants를 잘못 구분. **공식 공개 파일을 모두 다운로드해도 현재 검사기는 성립하지 않음.**
- 제시된 `:app:veroryPublicClosureProbe`는 **실제 Gradle configuration을 실행**하며 init script/settings/plugin/included-build/Node autolinking 코드가 실행 가능. 공개용 복사본의 출시 guard를 예외 처리하는 소스 변경과 강제 실 행위는 현재 사용자 승인 범위 밖. 앱88 원본의 `internal-play-canary.gradle`은 release 플래그5개를 위한 internalPlayRelease task 요구; 일반 의존성 report는 그 guard와 충돌.

## 잘못된 접근 중단

1. **추가 763개 archive를 무조건 선취득/복제하는 작업 중단.** 필수 Node runtime/OS-CPU 선택, 실제 Gradle resolved graph가 정해져야 보수적 증빙이 가능. `AAB_READY`를 파일 개수로 산정하지 않는다.
2. **단일 원격 서명 runner의 manifest validator를 모든 Gradle Maven resolver와 동등하게 재구현하는 것을 중단.** Maven BOM/parent/module selected variant는 검증된 Gradle 그래프 결과에 맞춘 정확한 allowlist/lock metadata로 비교. 테스트만 늘리는 작업 금지.
3. **`gradle dependencies`, `--dry-run`, `init.gradle`은 모두 실행이므로 READ-ONLY 승인으로 우회 금지.** Gradle 9.3.1 엄격 검증은 `gradle/verification-metadata.xml`의 신뢰 가능한 checksum/PGP 검증을 요구하고, 새로 다운로드한 파일의 hash를 그 자리에서 기록한 것만으로 공급자 진위를 증명하지 않는다. 공식 가이드: https://docs.gradle.org/current/userguide/dependency_verification.html, https://docs.gradle.org/current/userguide/init_scripts.html.

## 최선의 다음 경로 — 승인 전 계획만

**하나의 PUBLIC_ONLY_GRADLE_PROBE를 권장하나, 이번 turn에서 실행/자동 task 발행은 허가하지 않음.**
- 기존 앱·runner의 정확한 커밋을 기준으로 공개 tracked source만 복사한 **일회용 OS 격리 환경**(독립 계정/VM/컨테이너 중 검증된 것). 기존 사용자의 키/DPAPI/Firebase·개인 홈/운영 DB·원본 캐시/AVD와 파일 공유·드라이브 마운트 금지. 단순 Job Object는 자손 수명 관리이지 파일/네트워크 격리가 아니다.
- 복사본 `internal-play-canary.gradle`의 **정확한 진단 task 예외 1개만** 검토 및 기록. 제품/원본 앱/서명 정책 변경0. 빌드 파일/scripts가 실행할 수 있으므로 안전 검토된 public dependency checksum/PGP와 plugin 바이트·JDK/SDK 등 출처를 먼저 고정하고, 알 수 없는 플러그인 실행 시 STOP.
- 외부 실행 제약을 실제 강제하는 게이트: 허용 도메인·경로/redirect, 요청/다운로드 총량/디스크 상한·타임아웃, OS 파일/프로세스 접근범위, Gradle/Node/Java 자식 로그의 민감정보 비노출, 생성된 .module/POM의 provenance/sha, 모든 데몬 정리 확인. 적용 증거 없으면 **NOT_RUNNABLE**.
- 준비된 `:app:veroryPublicClosureProbe` 진단은 **정확한 release runtime 그래프 1회**만 수집. application AAR/JAR/artifact compile/actual package/signing은 수행하지 않음. 결과는 selected variant/constraints, 소스/runner/lock SHA, unresolved 항목과 고정 실패 코드, public manifest 후보로만 사용. **그래프 관찰 성공 != PUBLIC_CLOSURE_PASS != AAB_READY**.
- 실 OS 격리·네트워크·파일 접근/검증 메타데이터 구축이 불가능하면 진단을 실행하지 말고 최소 owner decision을 요청. 관련 추가 권한 없이 전체 CI/서명 TASK-026/028 재개·원본 정책 우회 금지.

## 출시 전략 현실 점검

- 11/10 출시 목표는 남아 있으나 11/05 현재 AAB88 빌드0·QA0, Play 개발자 계정 11/04 삭제 경고·appeal 제출, live server independent backup/restore 및 구매/AI/계정삭제 E2E 미완료. **11/10 게시 보장은 근거 없음**.
- 병행 가치가 있는 별도 작업: 기존 서명 Alpha87 AAB의 **기존 증거만으로** 로그인·오프라인 노트/녹음의 새 격리 기기 QA 범위를 승인하면 앱 실제 동작 근거를 먼저 쌓을 수 있음. **현재 최소88 QA 승인에서 87 산출물 설치를 자동 허용하지 않음**; 기존 저장/설치 자료 보호와 별도 승인 필요.
- 개인정보 방침 P/E null DRAFT인 최소88은 공개 게시용 확정품이 아니며 Play 업로드·프로덕션 게시 금지. 구 Alpha87 직접 승격도 새 상품 안내 불일치·서버 P0 때문에 권장하지 않음.

**CODE_ISSUE_IS_DYNAMIC_GRAPH_AND_VALIDATOR / RECOMMEND_PUBLIC_ONLY_GRADLE_PROBE_AFTER_NEW_APPROVAL / CURRENT_AAB_READY=false / SIGNED_AAB_ATTEMPT=0/1 / TRACK_B_HOLD / TASK_026_028_HOLD / PRODUCTION_NO_GO.**
