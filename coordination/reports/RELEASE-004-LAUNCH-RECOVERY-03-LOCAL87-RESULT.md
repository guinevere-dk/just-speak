# RECOVERY-03 — Alpha87 로컬 방식의 v88 서명 AAB 1회 결과

2026-11-14 UTC/KST. **REVIEW / PARTIAL / AAB 미생성.** Windows에서 Alpha87의 `internalPlayRelease`와 기존 기능 설정으로 실제 Gradle 1회를 실행했다. React Native·Expo Gradle 플러그인 컴파일 뒤 `transform-api` 오프라인 캐시 참조 오류로 종료했다. **직접 원인은 이번 준비 과정에서 파일을 분리하고 저장소별 캐시 참조를 남긴 Codex의 준비 변경이다.** 동결 앱88의 기능 변경을 원인으로 판단하지 않는다.

`AAB_READY=false / PRODUCTION_NO_GO / PUBLIC_COST_CLOSURE=false`. L1~L5 BLOCKED, L6 UNKNOWN, 관문 해제0/6. 사용자 승인 **서명 AAB 시도1/1 소진**, 실제 AAB0, 자동 빌드 재시도0. TASK-026/028·Track B·RECOVERY-02 a3 HOLD.

## 승인·구현과 실제 구성

- 사용자: “87버전과 똑같게 빌드하자” 및 **“기존 입력으로 서명 AAB 1회 진행”**. [한정 승인 기록](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-AUTHORIZATION.json). Play 업로드·기기 설치·운영 변경 승인 없음.
- 시작 협업 SHA `f8200aa35595c3d9d7ea88dc5dc7d13b646697c1`, fetch 결과 로컬/원격0/0.
- 준비·검증 코드 `7cc7a80` → 실행 전 예약 변수 수정 `558e737` → 회귀시험 문구 수정 및 **실제 실행 SHA `1e3493bfda74575699f707eaf69a5f29c47f2a20`**. [실행 코드 결속](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-EVIDENCE/launch-implementation.json).
- 동결 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, 원래 runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` 보존.
- 새 로컬 사본 `<LOCAL87>`만 사용. 사용자 환경에 존재하는 Windows x64·JDK21/17·Node24.15.0·SDK36·NDK27.1.12297006·CMake3.22.1, 검증된 Gradle9.3.1을 사용했다. Alpha87의 당시 JDK/Node/CMake 정확한 버전은 UNKNOWN이므로 도구 전체의 바이트 동일성을 주장하지 않는다.
- 앱 소스389파일은 동결 Git 바이트 그대로다. Alpha87과 동일한 동결 wrapper를 가져와 Git 없는 사본의 마지막 `sourceRevision` 조회만 검증된 소스 SHA로 바꿨다. 기존 wrapper·서명 정책·인증서는 수정하지 않았다.

실제 wrapper의 Gradle 명령은 아래와 같다. 비밀값은 인자가 아니라 wrapper의 프로세스 메모리/환경에서만 처리하며 원문은 기록하지 않았다.

```text
gradlew.bat -p <LOCAL87>/source/android :app:bundleInternalPlayRelease
  --offline --no-daemon --no-configuration-cache --console=plain
  -PveroryInternalPlayAccountCanary=true
  -PveroryInternalPlayVersionCode=88
  -PveroryFirebaseConfigFile=<승인된 기존 클라이언트 설정>
  -PveroryInternalPlayTransferWorkspace=true
  -PveroryInternalPlayAccountVerificationClient=true
  -PveroryInternalPlayAccountAiVerification=true
  -PveroryInternalPlayAccountBilling=true
  -PveroryNativeBuildStagingDirectory=<LOCAL87>/native
  -PreactNativeArchitectures=arm64-v8a
```

새 작업 프로필의 Gradle 설정으로 설치된 JDK17/21만 사용하고 자동 JDK/SDK 다운로드를 금지했다. 원래 캐시를 공유하지 않고 공개 module 캐시를 물리 복사했다. 기본 브랜치·CI workflow 변경과 신규 CI 실행은0이다.

## 완료된 검증

| 항목 | 실제 결과와 한계 |
|---|---|
| 공개 소스/Node 복사 | 소스389·Node28,968파일 물리 복사와 SHA 일치. 빌드 전후 원래 입력 바이트와 동결 ref 일치 |
| Release AAR | React Android/Hermes 두 파일249,391,278bytes 확보. 공식 metadata·sidecar·실제 bytes 대조. React의 정확한 공식 mirror redirect를 기록. 기존 검증 파일을 다시 내려받지 않음 |
| Maven 입력 | 1,323파일/1,321고유 artifact/662,017,783bytes. 기존 검토 pin 일치493파일, 추가830artifact 공식 원문·공개 체크섬 대조. 기존821pin·3대안 보존, 실제 적용 정책1,651checksum. 독립 publisher 서명 검증은 아님 |
| 검사기 수정 | Gradle SHA1 경로의 선행0 생략, 이미 승인된 중복 POM, 인증된 `.module`의 동일 GAV 파일명 대응, GNU checksum 형식 처리. 경로 이탈·다른 바이트·미승인 중복·충돌 alias는 거부 |
| npm 실행 도구 | 빌드 hook 298패키지 위치의 실제8,058파일 공식 SRI/멤버와 일치. `stream-buffers/coverage/**` 13개는 복사 정책이 제외한 비실행 보고서이며 raw archive completeness는 FAIL로 보존. 전체28,968파일 중18,000개에 독립 archive 근거가 있고10,968개는 이 archive 검토 범위 밖. 전체 runtime closure PASS로 주장하지 않음 |
| npm 캐시 손상 | 기존 config-plugins 압축 캐시는 손상됐지만 현재 설치된275파일은 공식 archive와 정확히 일치. 기존 캐시를 보존하고 설치 파일 변경0. npm 추가 취득11,655,292bytes 중CLI1,304,030bytes는 기존 증거를 늦게 확인한 중복 다운로드였음을 명시 |
| Firebase | 원본 JSON 해시는 과거 임시 파일과 다름. 실제 앱에 반영되는6개 값은 기존 Alpha87 AAB 및 보존된 생성 리소스와 모두 일치. 사용하지 않는 JSON/OAuth 필드 전체 동일성은 미입증 |
| native 도구 | JDK21/17·Node·CMake·Ninja·Clang·AAPT2·Hermes 버전 명령8/8 exit0. 전체 native 앱 컴파일 성공 증거는 아님 |
| 시험 | 전체 합성 회귀258 PASS. 예약 변수 수정 뒤 집중2 PASS. 후속 정책 후보의 순수 검증3 PASS. workspace:check·구문·diff 검사 통과 |

근거: [Maven 검증](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-EVIDENCE/cache-verification.json), [파일별 공식 출처](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-EVIDENCE/cache-provenance.json), [실제 정책](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-EVIDENCE/verification-metadata.xml), [npm](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-EVIDENCE/npm-executable-inputs.json), [Firebase 비교](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-EVIDENCE/firebase-resource-equivalence.json), [도구](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-EVIDENCE/native-tool-probe.json), [시험](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-EVIDENCE/tests.json).

## 실제 실행과 단일 차단 원인

첫 launcher 진입은 예약 변수 `$HOME`에 대입하려다 **자식/Gradle/서명 입력 접근 전** 종료했다. 실행 표식이 없음을 확인해 수정했다. 보존된 첫 기록은 지우지 않았다. 수정 후 실제 wrapper1회·Gradle1회가 실행됐다. 원시 감독 영수증은 실패 시 Gradle 횟수를 null로 남기므로 그대로 보존하고, 단일 native 호출 코드와 해당 Gradle 로그로 [실제 횟수1을 별도 판정](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-EVIDENCE/build-assessment.json)했다.

- 실제 실행 시작 `2026-11-14T11:12:19Z`, 종료 `11:14:15Z`; 감독115.951초, Gradle 로그 `BUILD FAILED in 1m 38s`, exit1.
- React Native와 Expo Gradle 플러그인의 Kotlin/classes/JAR 단계 진행. 이후 `react-native-safe-area-context`의 buildscript classpath에서 `transform-api-2.0.0-deprecated-use-gradle-api.jar`를 찾지 못했다.
- Maven Central 파일을 검증 정책 미등록으로 새 캐시의 보존 격리 위치로 옮겼지만 `module-artifact.bin`과 `resource-at-url.bin`은 그 원래 위치를 가리켰다. Google Maven의 다른 바이트 변형이 남아 있어도 저장소별 오프라인 참조를 대체하지 못했다.
- AAB·Release runtime 전체 그래프·앱 native 빌드 결과는 확보하지 못했다. 서명된 산출물0, 실제 Play/기기 QA0.

## 검토 가능한 최소 보정안 — 아직 적용하지 않음

실패 후 두 공식 저장소의 원문과 SHA1을12요청/2,873bytes로 대조했다. 두 JAR은 모두261bytes, manifest만 있고 실행 클래스가 없으며 ZIP 시간만 다르다. Central SHA256 `e8b4151a…face9a`와 Google `4de4a3d0…25740`을 의미상 같다고 합쳐 처리하지 않고 각각 검증했다.

**최우선 후속은 한 건이다:** [공식 근거와 후보](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-EVIDENCE/transform-api-cause.md)를 검토한 뒤, 보존된 Central 파일을 정확한 기존 참조 위치에 복원하고 해당 공식 SHA 한 개만 허용하는 후보 정책으로 **새로 승인된 서명 빌드1회**를 수행한다. 원본 앱 수정, 캐시 바이너리 편집, 무결성 검사 비활성화, 새 서버는 이 보정에 필요하지 않다. 이후 앱 빌드가 반드시 성공한다는 보장은 하지 않는다.

- 적용된 실패 당시 정책: `31e43f092629148284b4dbf48ee2e13953bc8b9f9489eedbd744f4654d2a64bd`.
- 미적용 후보: `4d6f7314381b6394cacef7807b06a9647d9f0dcdbe0b4c26ba0a791175c35e10`. 기존1,651checksum 전부 보존 + 정확히1개 대안. Artifact/component 수 불변, 별도 검토가 가능한 [후보 XML](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-EVIDENCE/transform-api-candidate-verification.xml).
- 현재 후보 적용0·파일 복원0·Gradle 재호출0. 기존 1회 실행 표식을 우회하거나 횟수를 초기화하지 않았다. 다음 실행은 새 명시 승인이 필요하며 이전 로그·영수증을 덮어쓰지 않는 별도 실행 기록을 사용해야 한다.

## 자원·비밀 입력·보존

[감독 영수증](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-EVIDENCE/launch-receipt.json): 종료 자손0, P12·대응 DPAPI·Firebase 원본3개 변경 없음. 원문·개인 절대경로는 공개 보고에 포함하지 않았고 raw log/로컬 binding은 Git 제외 영역에 보존했다. 기존 인증서 탐색이나 개인키 challenge를 반복하지 않았다.

- 빌드 시작 전 누적 물리 수신 상한572,053,048bytes, 실행 중2,887,109bytes, 실행 종료 합계574,940,157bytes. 호스트 전체 관측으로 다른 프로그램 트래픽을 포함하며 프로세스 전용 계측이 아니다. 후속 검증까지 측정된 호스트 수신은595,356,514bytes, 종료 여유51,040,583,680bytes다. 초기 fetch 등 측정 기준점 이전의 정확한 수신량은 기록되지 않았으며 완전한 전체 회계로 주장하지 않는다. 보수적10:10UTC 기준 활동 차감76.597분과 상세 관측은 [자원 종료 기록](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-EVIDENCE/resource-final.json)에 별도 기록한다.
- 새 root 저장 표본 최고2,399,385,549bytes, 실행 시작 여유51,738,832,896bytes, 종료51,039,166,464bytes. 전체 절대 peak를 OS quota로 증명한 것은 아니다. 정상 Windows Job으로 자손 종료를 관리했으며 OS 보안 격리·완전 네트워크 차단이라고 주장하지 않는다.
- 논리 종료 저장량: 새 root40,957파일/2,399,380,263bytes, 새 공개 증거71파일/270,221,360bytes. 실패 작업공간·격리 보존3파일·공식 증거는 보존 대상이다. 기존자료삭제0·별도정리명령0, 기존 캐시 변경0, 기존 입력 복원/덮어쓰기0, 클라우드/유료 자원 활성화0·비용0원.
- [입력 전](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-EVIDENCE/input-before.json)·[입력 후](RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-EVIDENCE/input-after.json): 소스389·Node28,968파일 변화0, 동결 app/runner/server ref 변화0.

자체 PASS 처리와 다음 TASK 발행은 하지 않는다. 이 보고·후보를 REVIEW로 일반 push하고 원격 SHA를 대조한 뒤 중단한다.
