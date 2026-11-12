# RELEASE-004-LAUNCH-RECOVERY-02 — RESULT

**출시상태: NO-GO / 11월 11일 납기 초과**

**REVIEW / 실행 전 중단.** 승인된 Phase A의 사전 인벤토리를 확인했다. Gradle이 구성 단계에서 실행할 **플러그인 바이트를 검증된 배포본과 연결할 증거가 부족**해 호출 전에 중단했다. Gradle **0/1**, graph 수집 **0/1**, AAB 빌드·서명 **0/1**. [승인 지시서](../tasks/RELEASE-004-LAUNCH-RECOVERY-02.md)

2026-11-12 KST. 로컬 `e35c1b9335679eea55a611e7beffda0bbf199767` clean 확인 후 fetch, ahead0/behind7, ff-only로 `589a63fd4301f0ab4d346764f09099bc20621026`에 동기화했다. `npm run workspace:check` exit0, 1.1.9(88)와 release82 계보 확인. 모델 GPT-6.1 Sol, 요청 High 적용 여부는 독립 확인 불가.

## Phase A 실행 전 인벤토리

| 입력 | 확인 결과와 적용 범위 |
| --- | --- |
| 기준 | 원격 앱 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad` 일치. 대상 `com.justspeak.app` 1.1.9(88), internalPlayRelease, ARM64/Hermes |
| 공유 호스트 | 이번 승인에 공유 Windows의 파일·네트워크 잔여 위험이 포함된다. 별도 짧은 root 후보 `C:/b/lr02-589a63f`는 미존재, `C:/b` reparse=false. C: 여유 최종 관측 24,989,589,504bytes로 실행 전 8GiB 기준 충족. root 생성 및 하위 항목 검사는 미도달 |
| Gradle 9.3.1 | 기존 binary ZIP 137,037,885bytes, SHA-256 `b266d5ff6b90eada6dc3b20cb090e3731302e553a27c5d3e4df1f0d76beaff06`. 고정 앱의 wrapper JAR 46,175bytes, SHA-256 `b3a875ddc1f044746e1b1a55f645584505f4a10438c1afea9f15e92a7c42ec13`. 두 값 모두 [공식 Gradle 배포 체크섬](https://gradle.org/release-checksums/) 일치 |
| Node/JDK | 기존 설치 메타데이터 Node 24.15.0, Eclipse Adoptium JDK 21.0.11 및 17.0.19 확인. 배포 archive와 설치 tree의 완전한 무결성 결속은 미검증. 실행 없이 메타데이터만 확인 |
| Android 도구 | QA06의 지정 SDK 위치에서 API36 rev2, build-tools36.0.0, NDK27.1.12297006 메타데이터와 CMake 3.22.1 디렉터리 확인. CMake 실제 선택·패키지 해시·JNI 호환은 미검증. 최초 셸의 기본 SDK 위치에서 메타데이터를 찾지 못해 QA06의 명시 위치로 대조했다 |
| Node 설정 코드 | 앱 lock Git blob SHA-256 `d9a7cb89994d393af1c22658a085881f1473d3aa5c35416b1813799d106fb9ce`. 공식 npm URL/SHA-512 SRI가 있는 RN Gradle plugin 0.86.3, Expo autolinking 57.0.13, Expo 57.0.23의 QA06 설치 버전 확인. 설치된 package.json 버전 일치로 실행 파일 전체 해시를 보증할 수 없다 |
| 기존 cache 재사용 | QA06의 Gradle 홈 존재만 확인. cache를 복제하거나 재귀 탐색하지 않았다. Gradle ZIP과 기존 RN archive의 검증 기록은 재사용 후보이며 QA06 Debug 성공이나 공개 입력 4개 검증을 전체 release 입력 검증으로 확대하지 않았다. [QA06](RELEASE-004-QA-AUTONOMOUS-06-REWORK-RESULT.md) · [UNBLOCK-03](RELEASE-004-LOCAL-AAB88-UNBLOCK-03-RESULT.md) |

### 호출 전 중단 근거

고정 앱 `android/settings.gradle`은 `node require.resolve`로 RN/Expo 패키지 위치를 찾고 RN 및 Expo의 Gradle 플러그인을 included build로 가져온다. 앱 task guard에 도달하기 전에 설정 코드와 공개 플러그인이 실행될 수 있다. `expo-modules-autolinking@57.0.13`의 lock SRI는 확인했지만 기존 설치 tree를 검증한 해당 archive 증거는 확보하지 못했다. AGP·Kotlin·Foojay 등 Gradle 플러그인에도 독립적으로 검증된 Maven 실행 입력 목록이 없다.

앱과 runner의 고정 Git tree 및 QA06의 정확한 외부 검증 파일 경로에서 `android/gradle/verification-metadata.xml`이 확인되지 않았다. HG04 관측 자료는 133개 좌표·209개 artifact이며 `trusted=false`, `actualRepositoryOriginProven=false`다. 이 파일을 검증 기준으로 채택하지 않았다. Gradle ZIP/Wrapper 검증은 실행될 Maven 플러그인 검증과 별개다. 출처가 확인된 실행 입력을 먼저 결속해야 하며, 전체 **선택 결과** 검증은 graph 수집 뒤에 수행한다. 이 중단은 과거 guest 요구를 되살리거나 미수집 그래프를 선행조건으로 삼은 것이 아니다. [고정 graph guard와 검증 요구](../../scripts/hosted_graph/README.md) · [HG04 근거](RELEASE-004-HOSTED-GRAPH-04-RESULT.md) · [Gradle 의존성 검증 설명](https://docs.gradle.org/current/userguide/dependency_verification.html)

### 확인한 graph 경로

기존 단일 task 후보는 `:app:veroryPublicClosureProbe`, 대상은 `internalPlayReleaseRuntimeClasspath`다. 공개 사본의 두 정확한 variant guard 예외는 해당 task만 허용한다. init script는 main build의 다른 task를 거부하고 `ResolutionResult`에서 component/edge/constraint/variant/unresolved를 읽는다. 별도 included build의 plugin 구성·컴파일은 그 전에 발생할 수 있다. 사본 생성, 패치 적용, task 시작·종료 및 자손/로그 계측은 미실행이다. [probe 계약](../../scripts/hosted_graph02/README-probe.md)

| 정적 입력 | Git blob 바이트 | SHA-256 |
| --- | ---: | --- |
| 앱88 `android/settings.gradle` | 1,266 | `f9f11ccf33de131b8451dc5de8be3b1336e83db488327d7f96edf7a57d0f97d1` |
| 앱88 `android/build.gradle` | 556 | `bdb916d3fe7085c9e9f3bb45bd5eacb97f5d2c5a2b2af965642f7d904739ca68` |
| 협업 `probe.init.gradle` | 9,940 | `830944c0e0895ea11da58383197986d2941d7580ba000b1621049f428873c2e7` |
| 협업 `guard_patch.py` | 3,830 | `2ec5b28f70f73515573dd29a9c36b2999d385ebf740309185c0da0c390e442d0` |
| HG04 `verification-observations.json` | 68,236 | `ad62f23cac58a6741becea7c1191f3b456655b3f209df01fc9550da52d3588a6` |

**결과는 `SELECTION_UNVERIFIED / BLOCKED`.** actual graph·receipt·exit code 없음. component/variant/constraint/edge/unresolved 수 UNKNOWN, runtime closure 검증 NOT_RUN. 입력 사본 및 실행 산출물 0파일/0bytes, 공개 의존성 payload 다운로드 0bytes, Gradle 경과0초. 호스트 수신량은 실행 계측 미시작이므로 미측정이다. Git과 공개 공식 문서 조회를 별도로 수행했다. 30분·호스트 수신 8GiB·신규 root 10GiB는 실행 시 관측 후 중단할 기준이며 OS 강제 한도가 아니다. 유료 자원·재시도 0회.

## 다음 작업 제안 한 건

**플러그인 부트스트랩 입력 검증**을 다음 작업으로 제안한다. Gradle 호출과 분리해, 고정 lock의 Expo autolinking 및 실행 npm 입력을 공식 배포 archive의 SRI와 일치시키고 설치 tree를 대조한다. HG04의 공개 관측 목록은 조사 후보로 활용한다. 실제 실행될 plugin marker·구현 JAR·전이 입력은 공식 저장소 배포 증거와 독립적으로 대조해 좌표·크기·SHA-256을 고정한다. 고정 도구를 포함한 검토 manifest와 외부 Gradle 검증 정책을 후보 실행 경로에 결속하고, 누락·예상 밖 실행 입력은 차단한다. 신뢰 기준을 확보할 수 없는 항목은 파일 단위로 보고한다. 이후 이 증거와 graph-only 경로의 자손 종료·로그·호스트 수신·시간·저장량 계측이 갖춰졌을 때 미소진 Phase A를 재검토할 수 있다.

**Phase B 승인안은 대기 상태다.** 실제 선택 결과와 전체 공개 closure, 동결 runner의 `REVIEWED_OFFLINE_CLOSURE` schema와 별도 digest가 먼저다. 소유자가 Play code88 수용 여부 및 Firebase 앱·패키지·공개 인증서 연결을 확인한다. 실행 입력은 기존 검증 Gradle ZIP 137,037,885bytes, 고정 Node/JDK/SDK·NDK/CMake 및 검증 manifest의 공개 파일이다. QA06의 최종 root 5,461,517,385bytes와 성공 launcher 538.5초는 Debug 비교치다. release 입력 총량·소요는 미산정이며 Phase A의 30분/10GiB를 Phase B의 승인 한도로 전용하지 않는다. 실제 closure 합계·디스크 여유·오프라인 dry 검토로 예상치를 산출한 후, 독립 오프라인 staging과 child-only 비밀 주입·자손 종료 조건에 한해 서명 AAB 최대 1회를 별도 요청할 수 있다. 현재 Phase B 실행 승인을 요청할 근거는 없다.

## 출시 현황과 제출

- L1 BLOCKED→BLOCKED, L2 BLOCKED→BLOCKED, L3 BLOCKED→BLOCKED, L4 BLOCKED→BLOCKED, L5 BLOCKED→BLOCKED, L6 UNKNOWN→UNKNOWN. **변화 0/6.** L1 서명된 Internal 앱88 후보가 최우선이다. [출시 현황표](../RELEASE-004-LAUNCH-GATES.md)
- 내부 테스트 배포 가능일 미산정. 검증된 실행 입력, 그래프, 서명 AAB, Play Internal 수용 및 테스터·안전 설정 승인이 필요하다. 공개 출시 가능일도 미산정이며 L1~L6 실증과 외부 심사에 의존한다.
- 앱/runner/server/08 원격 기준과 기존 자료 보존. AAB/Play·기기/AI/결제·Firebase/Render/DB 접근·변경 0회. P12/DPAPI·사용자 데이터 열람0, cache/신규 root/삭제0. TASK-026/028·Track B HOLD.
- `PRODUCTION_NO_GO / AAB_READY=false / PUBLIC_COST_CLOSURE=false / 기능 OFF`. 구현 및 새 테스트 변경0, 문서 3개와 정적 diff·링크·민감정보·원격 SHA 검증 후 REVIEW 제출. 다음 READY는 ChatGPT 검토 대기.
