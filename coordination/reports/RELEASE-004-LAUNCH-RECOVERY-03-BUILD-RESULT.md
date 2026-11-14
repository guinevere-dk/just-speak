# RELEASE-004-LAUNCH-RECOVERY-03 — 후속 비서명 빌드 REVIEW

**결과: PARTIAL / UNSIGNED_AAB_BLOCKED. 실제 Gradle 1회 실행, AAB 0개.**

사용자의 “좋아. 빌드해”에 따라 앞서 제안한 유한 후속 실행을 진행했다. [직접 승인 기록](RELEASE-004-LAUNCH-RECOVERY-03-BUILD-AUTHORIZATION.json)은 Codex의 승인 근거 기록이며 ChatGPT PASS가 아니다. 기존 보고서·영수증·사용자 자료는 보존했다.

## 실제 결과와 원인

- [CI run4](https://github.com/guinevere-dk/just-speak/actions/runs/43574954411), attempt1, 전체2분45초. 준비22초 성공, 실행2분18초 실패. 이번 세션 dispatch1회, npm1회 성공, Gradle **1/2 사용·24.095초·exit1**. 엄격 재빌드0, 실제 release graph0, AAB0.
- 공개 CA 경로를 보완한 뒤 **JDK17·21 모두 정상 인증서/호스트명 검증으로 공식 Foojay marker HTTPS200·715bytes·고정 SHA256을 확인했다.** 공개 CA120개/개인키0, 원본 CA 변경0. 이전 Java truststore 접근 문제는 현재 경로에서 해소됐고, 이전 R3 실패의 내부 예외까지 소급 확정하지 않는다.
- 새 실패는 `com.facebook.react.settings` 구성 중 `:shared`의 projectDirectory가 없거나 쓰기 불가라는 오류다. 공개 패키지에는 해당 디렉터리가 있고, 실행기가 모든 원본 디렉터리를0555로 만들었다. **Gradle9의 프로젝트 폴더 쓰기 요구와 제가 만든 입력 보호 설정의 충돌**이다. 앱 기능 컴파일 이전에 중단됐으며 앱88 기능 변경이 원인이라는 증거는 없다.
- 실행 종료 후 source389개와 npm28,853개 해시 불변, 자손 프로세스0. 실제 키·Firebase 보호 설정·DB·녹음·기기·운영 접근0.

## 구현과 검증

| 구분 | SHA / 결과 |
|---|---|
| 실제 실행 구현 | `d79199ae2c25a4ebe4d4dc3a32cd6e888edcfe28` |
| 실제 workflow 등록 | `f2edcb6f6b1f671b331592b8607d4c29bbd8079e`; 기본 브랜치 변경은 기존 진단/빌드 workflow 한 파일만 |
| 실행 전 회귀 | 198 PASS /0 FAIL/0 제외,107.896초 |
| 실패 후 권한 수정 | `12358450273c6206f5eae01c779ff85d6121c1c0` |
| 수정 후 회귀 | **206 PASS /0 FAIL/0 제외**,20.142초; workspace/diff 검사 PASS |
| 수정 후 실제 Linux 빌드·폴더 사전검사 | **0회. 합성 시험 통과를 실제 재빌드 성공으로 보고하지 않는다.** |

실행 전에는 fresh runner의 인증서 전용 공개 CA 사본을 SHA로 결속해 readonly mount하고 Java21을 실행 JVM, Java17/21을 명시적 toolchain으로 사용했다. 공식 ZIP은 최대700MiB 메모리에서 크기·checksum을 확인하고 추출해952,938,976bytes 압축파일 중복 저장을 만들지 않았다. 기존 파일 삭제는 없다.

실패 후에는 React Native·Expo를 포함해 `build.gradle(.kts)` 또는 `settings.gradle(.kts)`가 있는 정확한 공개 프로젝트 폴더만 root 소유01777로 바꿨다. 기존 입력 파일은 root 소유0444/0555, 상위 폴더는 보호된다. Sticky 권한이 원본 파일 교체·삭제를 막으면서 Gradle의 폴더 쓰기 검사를 만족하게 한다. 실행 UID에서 폴더 쓰기 가능·소스 쓰기 불가를 확인하는 사전검사를 Gradle 호출 횟수 증가 전에 추가했다. 전체 원본 SHA 대조도 유지한다. 이 수정은 별도 커밋이며 이미 종료된 run4가 수정본을 검증했다고 주장하지 않는다.

## 자원·횟수 회계

| 항목 | 관측 |
|---|---|
| 이번 세션 시간 | 08:01UTC 시작, 승인60분; 실제 CI08:15~08:18, 나머지는 준비·수정·시험·보고. 최종 관측은 별도 evidence |
| 이번 Gradle | **1/2 사용,1회 잔여**. 기존 세션1회와 별도 기록 |
| 수신 | 실행 영수증4,539,116,559bytes. 이전 시간대 로컬 트래픽과512MiB 여유를 보수적으로 포함한 사전 charge1,987,559,416bytes 포함. 새 원격 charge2,551,557,143bytes |
| 저장 | 관측 최고3,634,573,158bytes·942개 준비 표본. **절대 순간 최대치/완전한 누적 상한 증명은 아님** |
| 실행 볼륨 여유 | 시작14,570,237,952bytes → 종료10,788,806,656bytes |
| 비용 | 실행 전후 청구$0. 포함 사용량 표시$0.37→$0.39/$12. 예산$0·초과 청구 차단 유지, 설정 변경0. 반영 지연/반올림 가능 |
| 승인 보존 | 기존 RECOVERY02 a3 0/1, signed AAB0/1 미소진. TASK026/028/TrackB HOLD |

[정확한 영수증](RELEASE-004-LAUNCH-RECOVERY-03-BUILD-EVIDENCE/execution-receipt.json), [소스 대조](RELEASE-004-LAUNCH-RECOVERY-03-BUILD-EVIDENCE/source-integrity.json), [회계](RELEASE-004-LAUNCH-RECOVERY-03-BUILD-EVIDENCE/run-accounting.json), [파일별 해시](RELEASE-004-LAUNCH-RECOVERY-03-BUILD-EVIDENCE/evidence-manifest.json).

## 재실행하지 않은 정확한 이유

**현재 최우선 실행 차단은 `STORAGE_CARRYOVER_UNPROVEN`이다.** 실행 VM이 종료됐고 실제 저장량의 순간 최대치가 보존되지 않아 다음 VM과의 누적 저장 상한을 검증 완료로 표시할 수 없다. 관측3.63GB를 절대 상한이라고 바꾸거나 이전 사용량을0으로 리셋하지 않았다. 남은1회를 비용이나 권한 부족으로 잘못 보고하지 않는다.

현재 실행기는 관측→공식 원문/체크섬 대조→새 엄격 빌드의 두 단계다. **두 번이 Gradle 자체의 필수 조건은 아니다.** 기존821pin만 사용하는 strict-only 한 번도 기술적으로 가능하지만, 전체 의존성 포함 여부는 미검증이고 새 VM 저장 회계 문제를 해결하지 못한다. run4 결과에는 cache/실제 그래프/새 verification policy가 없으므로 보존되지 않은 캐시를 복원했다고 주장할 수 없다.

최소 후속 선택지 하나: **수정 커밋1235845와 폴더 사전검사를 사용해, 이전 사용량/미확정을 그대로 보존하는 별도 유한 비서명 빌드 세션1건**을 승인받는다. 제안 범위는 Gradle최대2회·각20분·전체60분·물리수신8GiB·새 저장10GiB·추가 청구$0, 시작여유12GiB/실행중8GiB+128MiB 유지다. 공개 의존성 관측과 공식 검증 후 엄격 재빌드, AAB가 생성되면 package/version/Hermes/ARM64/서명 부재를 검증한다. **이 문서는 해당 추가 실행을 승인하거나 시작하지 않는다.** 잔여1회를 새 세션 권한과 혼용하지 않는다.

## 출시 관문과 한계

L1~L5 BLOCKED, L6 UNKNOWN, 해제0/6. `AAB_READY=false / PRODUCTION_NO_GO` 유지. Android native/CMake 실행까지 도달하지 않아 해당 문제 해결도 주장하지 않는다.

공식 CA/체크섬 확인은 모든 플러그인의 안전성 보증이 아니다. 실제 host/private 차단과 공개HTTPS/DNS 허용을 구분하며 전체 목적지 allowlist·kernel 저장quota를 구현했다고 주장하지 않는다. 현재 비서명 default Release 경로는 기능flag10개OFF이므로 성공해도 Internal Play 기능 동등성·실기기·구독·AI 비용 관문을 대신하지 않는다.

동결 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` 불변. 키·비밀번호·DPAPI·Firebase 보호 입력 변경/읽기0, Play/Render/실거래/유료AI/기기 조작0, 기존 자료 삭제0. 실패 자료·공식 evidence는 저장공간 정리 대상에서 제외해 보존했다. 다음 TASK 자동 시작0.
