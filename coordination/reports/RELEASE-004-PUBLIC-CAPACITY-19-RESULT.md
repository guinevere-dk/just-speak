# RELEASE-004-PUBLIC-CAPACITY-19 — RESULT

- **REVIEW / BLOCKED / PREBOOT_OS_ISOLATION_NOT_PROVEN**.
- 실행 기준: `620cb2501f594f964656ca072ad5dd34b0e9ee21`, 2026-11-11 KST. 이전 제출 `d1e5f0b10538737222c67316a2d73f8abfbd761f`에서 clean/fetch 후 ahead0·behind4를 확인하고 ff-only 동기화했다.
- [지시서](../tasks/RELEASE-004-PUBLIC-CAPACITY-19.md)와 [CAP18 검토](RELEASE-004-PUBLIC-CAPACITY-18-CHATGPT-REVIEW.md)를 적용했다. **빈 QA AVD에서 비개인 A1/A2 생성 승인은 인정했다. 승인 부족을 이유로 중단한 것이 아니다.**
- 권장 GPT-6 Astra / High. 실제 모델·추론 수준의 독립 실행 attestation은 노출되지 않아 권장값을 실행 증명으로 표시하지 않는다. 하위 에이전트 사용0.
- **AVD 생성0·부팅0·ADB 실행0·앱 설치0·A1 0/1·A2 0/1.** 실제 Android 파일 확보0개. provider/billing/운영 호환성 NOT_PROVEN.
- [비식별 정적 검증 영수증](RELEASE-004-PUBLIC-CAPACITY-19-VALIDATION.json). ChatGPT 최종 검토 대기.

## 1. 정확한 중단 지점과 근거

지시서 §0.3은 **AVD 실행 전에 호스트 수준 차단의 실효성을 입증**하고 부팅 후 guest에서 외부/내부망/host 접근 실패를 검문하도록 요구한다. 이번 호스트 읽기 전용 관측으로는 그 사전조건이 충족되지 않았다. 따라서 guest probe를 하기 위해 먼저 부팅하지 않았다.

| 현재 읽기 전용 관측 | 실제 결과 | 판정의 한계 |
| --- | --- | --- |
| ActiveStore 방화벽 프로필 | Domain/Private/Public 모두 Enabled=True, 기본 Inbound=Block / Outbound=Allow | 방화벽이 켜졌다는 사실은 AVD egress 격리와 다름 |
| 활성 Outbound Block 규칙 중 Any 또는 Android 실행파일에 해당하는 application filter | 3개, 모두 Program=Any. 각 규칙의 RemoteAddress는 Any가 아닌 특정 범위. protocol은 UDP/TCP/Any이며 TCP 규칙은 RemotePort도 제한 | 이 세 규칙으로 신규 emulator/qemu/netsim의 모든 IPv4/IPv6/DNS·LAN·host 경로 차단을 증명하지 못함. 다른 보안 제품/정책이 전혀 없다고 주장하지 않음 |
| 관련 프로세스 이름별 수만 관측 | adb 1개; emulator/qemu 대상 프로세스는 관측0 | 기존 ADB의 타깃·포트·인수·연결 기기는 조회하지 않음. 기존 기기가 연결됐다고 단정하지 않으며 전용 새 서버/기기 비접촉 경계도 미입증 |
| 기존 표준 QA 계정 이력 | [이전 결과](RELEASE-004-ALPHA87-WINDOWS-QA-RESULT.md)는 사용자 직접 계정 설정 완료 미확인 / ACCOUNT_SETUP_NOT_RUN | 과거 상태를 현재 계정 부재로 단정하지 않음. 이번 계정 목록·프로필·인증키·기존 AVD 조회0 |
| 실제 격리 경계 | 신규 task-owned 실행 토큰/OS 경계, loopback-only ADB, 호스트 마이크/USB/클립보드/공유 폴더 차단 증거 없음 | 환경변수·새 포트·비행기 모드만으로 대체하지 않음. 관련 정책 변경0 |

방화벽 주소/규칙명/사용자 경로·SID·프로세스 인수를 공개하지 않고 범위 여부만 기록했다. 최초 표시용 범위 검사에서 PowerShell scalar/array 인덱싱의 차이를 발견해 정규화한 집합 검사로 다시 읽었다. **VALIDATION에는 교정된 최종 boolean만 사용**했다. 변경/패킷 전송/우회 시험이 아니다.

**단일 최우선 차단 원인은 새 AVD를 시작하기 전 OS 수준 격리 증거가 없다는 점이다.** 기존 ADB를 종료하거나 전역 방화벽/ACL을 변경해 이를 우회하지 않았다. 이전 Alpha87 첫 부팅 중 통신 예외는 이번 CAP19의 더 엄격한 사전 차단 조건을 해제하는 권한으로 재사용하지 않았다.

## 2. 공개 SDK 입력 확인 — 실행하지 않음

기존 공개 SDK의 아래 정확한 파일만 metadata/해시를 읽었다. SDK 부모 전체, 기존 AVD·캐시·사용자 저장소를 재귀 탐색하지 않았다.

| 공개 SDK 상대 입력 | 확인 |
| --- | --- |
| emulator/source.properties | 103bytes; revision36.6.11, Pkg.UserSrc=false |
| emulator/package.xml | 18,389bytes; SHA256은 VALIDATION |
| emulator/emulator.exe | 1,532,568bytes; SHA256 `7f101ca769c15e8b6311801c1487f28583ce643fa87d19a9e0da4cc230be7653`; **실행0** |
| platform-tools/source.properties | 38bytes; revision36.0.0, Pkg.UserSrc=false |
| system-images/android-36/google_apis/x86_64/source.properties | 356bytes; API36/x86_64/google_apis/revision7 |
| 해당 image/package.xml | 19,302bytes; SHA256은 VALIDATION |

6개 leaf의 reparse 속성은 false였지만 부모 전체/하드링크·소유권 검증을 완료했다는 뜻은 아니다. 이 해시는 **현재 로컬 관측값**이며 공식 배포 archive checksum과 독립 대조된 공급망 PASS가 아니다. image payload 전체 hash·기존 QA APK signer 재검증·ARM64 번역 실행은 사전 격리 관문에서 중단되어 NOT_REACHED다. SDK가 존재한다는 사실만으로 도구 실행 권한·무결성·빈 환경을 보증하지 않는다.

[이전 FIRSTBOOT 결과](RELEASE-004-ALPHA87-FIRSTBOOT-QA-RESULT.md)의 Windows 기본 ADB 인증키 분리 미입증도 보존했다. 같은 사용자 프로필에서 환경변수만 바꾼 ADB를 시험하지 않았다. 공개 도구 재다운로드/설치/복사0.

## 3. 제품 경로·획득 방법 판단

[AccountVaultModule.kt](../../android/app/src/main/java/com/justspeak/app/AccountVaultModule.kt)의 설정은 MIC, MPEG_4, AAC, 44100Hz, mono, 128000bps다. pause/resume은 monotonic elapsed 누적을 사용하고 종료 시 recorder stop/release와 descriptor fsync를 수행한다. [nativeVaultRecording.ts](../../src/accounts/nativeVaultRecording.ts)의 owner/URI/size/timer 처리도 유지했다. **host MIC를 켜도 된다는 의미가 아니다.** 안전한 guest 전용 수학적 tone/null 입력의 실제 라우팅은 미입증이므로 녹음하지 않았다.

| 선택지 | 현재 결과 |
| --- | --- |
| 기존 제품 QA APK의 native method 직접 호출 | NOT_REACHED. [QA06 기록](RELEASE-004-QA-AUTONOMOUS-06-REWORK-RESULT.md)의 독립 APK 성공은 역사적 증거이며 이번 APK 검증·설치·실행으로 재집계하지 않음 |
| 동등 MediaRecorder harness | NOT_RUN. 이미 검증된 격리 실행 환경을 확보하지 못했으므로 새 harness 빌드도 0/1 |
| FFmpeg 합성·CAP16 fixture 대체 | 사용하지 않음. 기존 fixture 이름 목록만 확인했으며 파일 바이트 읽기/복제/변환/디코딩0 |
| 증거 등급 | **NONE**. PRODUCT_NATIVE_CAPTURE / ANDROID_MEDIARECORDER_EQUIVALENT_ONLY 어느 쪽도 부여하지 않음 |

## 4. A1/A2 결과와 파서 경계

| 항목 | A1 연속1~3초 | A2 pause/resume 활성합1~3초 |
| --- | --- | --- |
| 캡처 시도 | 0/1 | 0/1 |
| 실제 원본·저장 위치 | NOT_CREATED | NOT_CREATED |
| bytes·SHA256 | N/A | N/A |
| Android/API·encoder 실제 관측 | NOT_RUN | NOT_RUN |
| UI/native elapsed·pause/stop/fsync | NOT_RUN | NOT_RUN |
| box/track/metadata/edit-list/stts | NOT_RUN | NOT_RUN |
| AAC frame bound·독립 PCM decode | NOT_RUN | NOT_RUN |
| inspectM4aContainer ACCEPT/REJECT | NOT_RUN | NOT_RUN |
| 공급자 usage/청구액 | NOT_TESTED | NOT_TESTED |

[inspectM4aContainer](../../src/server/accounts/m4aContainer.ts)는 test-only 제한 구조 검사이며 AAC 완전 decoder가 아니다. 실제 새 입력 없이 기존 CAP16의 구조/PCM 결과를 Android 검증으로 대신하지 않았다. 새 Android 파일에 대한 합법 edit-list 수용 여부도 UNKNOWN이며 파서·원본 변경0이다. CAP17 508 PASS는 과거 결과로만 유지한다.

## 5. 자원·정지·보존

실행 전 검토한 신규 root 후보는 **`<WORKSPACE>/artifacts/capacity19-android-qa-20261111`**다. 실제 생성하지 않았고 새 AVD 이름/serial/endpoint도 할당하지 않았다.

- 승인 상한: root/AVD 증가 총6GiB, 실행30분, A1/A2 각1회. 실행시간 상한·CPU/RAM·전체 저장량을 강제할 검증된 실행기가 없으므로 실행 가능한 자원 제한으로 주장하지 않는다.
- 재개 시 필요한 설계: 별도 OS 경계 안 CPU/RAM 및 전체 신규 데이터 quota 설정 증거, 시작 전 기준 bytes/여유, monotonic30분 종료, 자손 종료·정확한 생성 목록 보존. 디스크 polling만으로 6GiB hard quota를 보증하지 않는다.
- C: 여유 단일 관측 **17,569,206,272bytes** (2026-11-11T03:36:01Z 부근). 공간 부족이 현재 주된 중단 원인은 아니다. 이 관측은 AVD 최대 증가·자원 격리의 보증도 아니다.
- **QA payload/AVD 데이터 증가0bytes, 새 AVD/SDK 사본/fixture/PCM/raw log0, 삭제0bytes.** 실제 VM/캡처 실행시간0. 문서와 Git 객체 증가량은 QA payload와 구분한다.
- 공식 RESULT/VALIDATION/CURRENT는 C등급 보존. 기존 cache/실패 증거/QA APK/키/사용자 데이터는 이번 작업에서 읽기 허용된 공개 입력 외에 조사·복사·수정·삭제하지 않았다.
- 문서 크기는 VALIDATION에 기록한다. 볼륨 전후 감소를 이 TASK의 실사용량/확보량으로 환산하지 않는다. 기존 폴더 전수 스캔·광역 정리0.

## 6. 가장 작은 후속 조치 하나

**빈 QA 전용 OS 환경의 준비와 경계 검증을 먼저 한 번 완료해야 한다.** 기존 개인 프로필/AVD/기기와 분리된 환경에, 검증된 공개 SDK·image·QA APK만 놓고, 전용 loopback ADB 외 외부/내부망/host 서비스 egress 차단, USB·host mic/camera/clipboard/shared-folder 차단, 6GiB/CPU/RAM/30분 제한을 제공하는 환경 준비 작업이다. 이때 정책 적용 주체와 정확한 변경 범위를 별도로 확정해야 하며 현재 PC 전체 방화벽을 변경하는 것으로 대체하지 않는다.

사용자의 **A1/A2 생성 승인을 다시 요청하는 것이 아니다.** 이미 승인된 캡처를 실행할 기술적 전제의 준비가 필요한 것이다. 별도 Windows 표준 계정 하나만으로 네트워크/마이크 격리가 입증됐다고 처리할 수 없다. 준비 후에도 부팅 전 정책 검사와 부팅 직후 비개인 guest probe를 통과해야 녹음에 진입한다. 이번 작업에서 다음 TASK를 발행하거나 환경 설치를 시작하지 않았다.

## 7. 제출 검증·HOLD

- `npm run workspace:check` exit0: canonical 협업 브랜치,1.1.9/code88,release82Ancestor=true.
- 정적 source hash/보존 ref·문서 링크·민감정보 패턴·diff 검사: VALIDATION 참조.
- 코드 변경0. 파서·TypeScript·unit 테스트0: 새 파일이 없고 실행 전 STOP했으므로 기존 mock 반복으로 신규 Android 검증 수치를 만들지 않음.
- 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` ref 보존. 08 후보 불변.
- 실제 OpenAI/ASR/Terra/계수·키/P12/DPAPI·운영 DB/Firebase/Play/Render·실구매·Android 앱/정식 AAB 빌드·서명·배포0. 기존 ADB 종료/연결 조회0, 보호 설정/방화벽/ACL 변경0.
- 기능 OFF, **PRODUCTION_NO_GO / PUBLIC_COST_CLOSURE=false / AAB_READY=false**. signed AAB0/1·release graph0/1 미소진, TASK-026/028·Track B HOLD. 전용 OpenAI 프로젝트/cap/실 호출 승인은 여전히 OWNER_INPUT_REQUIRED.
- 문서만 REVIEW로 일반 push하고 원격 SHA를 대조한 뒤 종료. CAP20/main 병합·다음 TASK 자동 시작 없음.
