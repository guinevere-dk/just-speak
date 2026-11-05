# RELEASE-004-ALPHA87-OFFLINE-QA 결과

2026-11-05 KST · **REVIEW / ARTIFACT_IDENTITY_CONFIRMED_WITH_SIGNATURE_WARNINGS / QA_BLOCKED_BEFORE_AVD**

## 실행 기준과 결론

요청된 원격 `a2f3182371df8ef4c306077fc3cb0e3f1403b930`를 확인하고 깨끗한 협업 브랜치를 ff-only 동기화했다. [현재 지시서](../tasks/RELEASE-004-ALPHA87-OFFLINE-QA.md)와 [조건부 승인서](RELEASE-004-ALPHA87-OFFLINE-QA-AUTHORIZATION.md)의 순서대로 기존 Alpha87 AAB 직접 검사 후 신규 AVD 사전 관문을 검토했다. 지정 모델/추론은 GPT-6 Astra / Ultra이며 독립 정적 검토를 병행했다.

**중단 원인: `NEW_AVD_FIRST_BOOT_EGRESS_BLOCK_NOT_PROVEN`. 새 AVD의 첫 부팅부터 적용되는 실효 외부 통신 차단을 설치된 emulator의 활성 네트워크 경로 전체에 대해 입증하지 못했다.** AVD 생성·부팅 전에 중단했고, 뒤 단계인 QA 키·APK 생성, ADB·설치·기능 시험도 실행하지 않았다. “격리가 불가능하다”거나 “ARM64가 지원되지 않는다”는 판정이 아니다.

이 결과는 **현재 Alpha87 QA**에 관한 것이다. 검토 완료된 `e32109ac` Gradle 사전검사 및 그 보고서는 재실행·재제출하지 않았다. 새로운 코드 TASK나 CI를 시작하지 않았다.

## 원본 AAB 직접 검증

읽기 전용 입력: `artifacts/notes-header-release-20261026/Maeil_OPIc_v87_notes_header.aab`. [87 배포 기록](../../docs/releases/1.1.8-87.json)과 실제 바이트를 대조했다. 원본 복사·수정·재서명은 0이다.

| 항목 | 이번 실측 / 판정 |
|---|---|
| 파일 크기 | **26,418,191 bytes — 일치** |
| SHA256 | **`dc252905989b66a9786ed4562168fe8feda5c69b6549203d7e492d8903643a63` — 전후 일치** |
| AAB에서 추출한 인증서 | **1개**, SHA256 **`E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0` — 승인된 upload fingerprint 일치** |
| JAR 서명 | 기존 Temurin21.0.11 `jarsigner -verify -strict -verbose -certs` 1회. **exit4**, `jar verified, with signer errors.`; 아래 경고 구분 참조 |
| 서명 확인 범위 | JarFile signed 상태 1,544개(1,543 `sm`, 1 `s`), unsigned-entry 경고0, signature/digest 실패 메시지0, signature block1개 |
| ZIP 추가 대조 | 중복 entry 이름0, symlink entry0. `META-INF/MANIFEST.MF`의 0-based 순서1,545 — streaming reader가 요구하는 앞 위치가 아님 |
| 실제 manifest | **`com.justspeak.app / 1.1.8 / code87 / minSdk24 / targetSdk36 / debuggable=false`** |
| ABI / JS | `.so` 17개 모두 **arm64-v8a**; Hermes magic **`c61fbc03c103191f`** |
| manifest 원본 SHA256 | `946bdff167007178a1b6d0dccbbb4fc2ecd60ea97223ee0291e86155da0b2c5c` |
| manifest decode 결과 SHA256 | `7221b1c79ee12c891a0a0bb2f856de213f8af21e05d3727aea8678fdc126a3f6` |
| 소스 이력 | 과거 배포 메타의 소스 `5a22872d21263f33bdcb90e1b5164101fa03e68b`와 연결된 AAB 해시를 확인한 것. 재빌드에 의한 소스 재현성 검증은 아님 |

`keytool -printcert -rfc -jarfile`은 AAB의 **공개 인증서만** 읽었고 exit0이었다. 기존 Play upload key·DPAPI·개발/QA keystore를 열거나 재사용하지 않았다. 이 upload 인증서를 Play app-signing 인증서와 동일하다고 주장하지 않는다.

### JAR 경고의 정확한 의미

- strict exit4에 해당하는 관찰은 **자체 서명 인증서와 신뢰 체인 미검증** 두 범주다. 핀으로 고정된 인증서 및 JarFile 서명 확인은 성립하지만, `-strict` 무경고 PASS가 아니다. Oracle는 서명 검증 실패(exit1)와 strict 경고 코드4를 구분한다. [JDK21 jarsigner](https://docs.oracle.com/en/java/javase/21/docs/specs/man/jarsigner.html)
- 추가로 timestamp 없음, 서명으로 보호되지 않는 POSIX 속성, JarFile/JarInputStream 읽기 차이 경고가 있었다. streaming 경고는 manifest 누락 안내1개와 signed 상태 차이1,544개다. 직접 확인한 ZIP 순서가 streaming 서명 검증의 요구 순서와 다르다. 모든 reader에서 검증된다는 주장은 하지 않는다. [JarInputStream 계약](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/jar/JarInputStream.html)
- 인증서 만료일 출력은 2054-02-12. 이번 확인은 원본 AAB의 바이트·핀 인증서·JarFile 무결성 확인이며, 경고 제거를 위해 파일 순서를 바꾸거나 재서명하지 않았다.

### 공개 manifest 검사 도구

기존 TASK-018 공개 캐시의 **bundletool1.18.1**, 13,356,668bytes, SHA256 `a73341a7945abcb0e6b8971c7b1b2801bd765006447ca0d2437a4260d572ceac`를 재사용했다. 전체 캐시를 실행 classpath로 넣지 않고 아래 **13개 JAR만** 지정했다. 각 파일의 SHA256을 기록하고 cache SHA1 주소 및 공식 HTTPS 저장소 SHA1과 대조했으며, 실행 직전 SHA256도 재확인했다. Google Maven 2개·Maven Central 11개 모두 일치했다. SHA1 보조 체크섬 대조를 공식 SHA256/PGP 검증으로 부풀리지 않는다.

`bundletool:1.18.1`, `aapt2-proto:8.12.0-13700139`, `guava:33.3.1-jre`, `failureaccess:1.0.2`, `protobuf-java:3.25.5`, `protobuf-java-util:3.25.5`, `gson:2.11.0`, `dagger:2.28.3`, `javax.inject:1`, `jose4j:0.9.5`, `slf4j-api:1.7.30`, `auto-value-annotations:1.6.2`, `error_prone_annotations:2.30.0`.

Maven Central SHA256 보조 파일의 첫 조회11건은 HTTP 오류로 미검증이었다. 실패 기록을 보존하고 공식 SHA1 보조 파일로 대조했다. JAR/SDK/image 다운로드·설치·복사는0이다. 네트워크 읽기는 공개 문서와 공식 체크섬 메타데이터에 한정했으며 운영 API 호출은 하지 않았다. 정확한 GAV·공식 URL·파일별 SHA256은 로컬 `bundletool-runtime-official-sha1.json`에 보존했다.

빈 task 전용 home/temp와 허용 환경변수만 준 Java에서 `BundleToolMain dump manifest --bundle=<ALPHA87_AAB> --module=base` **1회, exit0**. 앱 코드 실행·Gradle·`build-apks`·서명·ADB 호출은 포함하지 않는다. 원본 SDK/JDK/cache 변경은 없다. APK 생성 기능은 아직 실행하지 않았으므로 이 manifest 조회 성공을 APK 변환 성공으로 간주하지 않는다. [bundletool 문서](https://developer.android.com/tools/bundletool)

## 신규 AVD 사전 관문

SDK의 공개 파일만 현재 읽었다. 기존 AVD의 이름·목록·프로필·snapshot·userdata·DB·녹음, 기존 Flip5와 다른 기기는 조회하지 않았다.

| 관문 | 현재 증거 / 판정 |
|---|---|
| 설치 도구 | Emulator36.6.11, Platform-tools36.0.0, command-line tools20.0 및 Build Tools36.0.0 aapt2/apksigner 존재. AVD manager 실행0 |
| API/ABI 정적 후보 | host X64; 기존 API36 google_apis/x86_64 revision7/extension17. 공개 build.prop에 `x86_64,arm64-v8a`, `libndk_translation.so`, `ro.dalvik.vm.isa.arm64=x86_64` 선언. minSdk24 충족 가능 후보이며 실제 ARM64/Hermes/SQLite/audio 실행은 **NOT_RUN** |
| 설치된 emulator 옵션 확인 | 신규 빈 help 전용 Android home으로 `emulator -help-all` **1회 exit0**. AVD 이름 인자 없음, 부팅 없음, 기존 Android home/AVD 열람 없음 |
| 첫 부팅 네트워크 차단 | **BLOCKED**. 기본 Wi-Fi의 user-mode NAT와 radio/Wi-Fi 별도 옵션이 확인됐으나, 실제 활성 backend 전체·host-origin egress의 차단 강제 및 무전송 증거는 없음 |
| 새 AVD 생성·프로세스·ADB serial | **NOT_CREATED / NOT_ASSIGNED**. 명시 serial 없는 기기 명령이나 기본 ADB 서버 접근0. 전용 endpoint·USB/mDNS 차단의 실제 검증은 **NOT_RUN** |
| 마이크·재생·영속 저장 | **NOT_RUN**. 공개 이미지 선언으로 실제 녹음·재생을 PASS 처리하지 않음 |

현재 `-help-all`에서 `-no-ethernet`은 Android TV + VirtioWifi 전용이고 다른 경우 no-op이라고 명시한다. `-http-proxy`는 TCP proxy이며 DNS/비행기 모드/속도 제한 설정만으로 모든 경로 차단을 증명할 수 없다. Android 문서도 Ethernet의 인터넷·host 접근을 명시한다. [Emulator networking](https://developer.android.com/studio/run/emulator-networking)

`-wifi-user-mode-options restrict=on` 및 `-network-user-mode-options restrict=on`은 검토한 **미실행 후보**다. QEMU restrict는 해당 guest backend의 IP 경로를 제한하며 명시 forwarding은 예외다. [QEMU network options](https://www.qemu.org/docs/master/system/qemu-manpage.html#network-options) AOSP 개발 브랜치에는 옵션 미수용 시 기본 backend로 가는 경로와 WiFiPacketStream/netsim 대체 경로가 있어 두 인자만으로 해당 경로까지 차단됐다고 단정할 수 없다. 이 개발 브랜치 소스를 설치된36.6.11과 일치한다고 검증한 것은 아니다. [AOSP main.cpp](https://android.googlesource.com/platform/external/qemu/+/emu-master-dev/android-qemu2-glue/main.cpp), [virtio-wifi.cpp](https://android.googlesource.com/platform/external/qemu/+/emu-master-dev/android-qemu2-glue/emulation/virtio-wifi.cpp), [WifiService.cpp](https://android.googlesource.com/platform/external/qemu/+/emu-master-dev/android-qemu2-glue/emulation/WifiService.cpp)

따라서 네트워크가 열린 채 부팅한 뒤 guest 설정을 바꾸는 시험, host 전체 방화벽·proxy·ACL/OS 설치 변경, 다른 AVD·기기 경로로의 우회는 하지 않았다. 실서비스로 요청을 보내 차단을 시험하지도 않았다. **재개에 필요한 것은 현재 emulator build·활성 backend에 바인딩된 첫 부팅 전 차단 구성과 그 검증 방법**이다. 같은 Alpha87 QA 승인을 반복해 달라는 요청이나 새 TASK 발행은 아니다.

## 요청한 기능별 결과

| 시나리오 | 결과 | 이유 |
|---|---|---|
| 첫 실행·권한·오프라인 UI | NOT_RUN | AVD 사전 네트워크 관문 BLOCKED |
| 가짜 질문노트 생성·수정·영구 저장 | NOT_RUN | 설치·앱 실행0 |
| 실제 마이크 녹음·영구 파일·재생 | NOT_RUN | 녹음·재생0; 무음/fixture로 대체하지 않음 |
| 강제종료·재시작 후 노트/녹음 보존 | NOT_RUN | 사용자/QA DB·녹음 생성0 |
| 읽기 완료10회·미완료 무집계 | NOT_RUN | 완료0/10 |
| 다시 말하기1회 | NOT_RUN | 완료0/1 |
| 연타·중복 집계 방지 | NOT_RUN | 해당 UI 동작0 |

QA 전용 새 인증서/keystore **0**, APK/APKS 생성 **0**, 설치 **0**, AVD 생성/부팅 **0**, ADB 호출 **0**, QA 캡처 **0**이다. APK SHA/size/signer는 **NOT_CREATED**이며 기존 AAB 값으로 대신하지 않는다. 기존 사용자 자료·기기에 대한 검사 자체를 하지 않았으므로 “기기 내부 전후 해시 대조 완료”를 주장하지 않는다.

## 증거·저장공간·제출

로컬 증거 root는 `artifacts/release004-alpha87-offline-qa-20261105`다. 원시 서명 로그·공개 인증서 본문·manifest·도구 실행 보조 스크립트는 Git 제외 상태로 보존한다. 업로드할 파일은 이 보고서와 CURRENT뿐이다.

| 로컬 증거 | SHA256 |
|---|---|
| `aab-verification.json` | `4bb97da61df6b00d4ff161de60fc8c62ae12be67cf80270b8fb10667b395a708` |
| `signature-warning-analysis.json` | `1ac43b58cefcde0c61ee088274628860eef4113784aaf5e5df2570f4297c1f98` |
| `manifest-verification.json` | `c4d5cc7a280d7ce06549dc29c2be5caac3dcc98f70f803a9ba6f94ed27d1cc63` |
| `bundletool-runtime-official-sha1.json` | `16610a05a0fd95cb6c288b39783a46b186c1f62936d949827a45635e67391f11` |
| `sdk-public-metadata.json` | `e8d1eab7a0c03140f30badd905bbc600cd24caba826bc5e27049e6efd5aab5b3` |
| `emulator-help.stdout.log` | `91d10f14477232abee40343951aaf67ed29c461a3ff6b723b178ecf39fab0bfb` |
| `jarsigner.stdout.log` | `a36e9c84f96b97c12f19b801300cac15a50e40a0ace115710da67d9fb5cb2bb2` |

새 증거는 **19파일 / 1,060,598 logical bytes**, reparse0이며 C등급 검증 증거로 보존한다. 신규 QA root의 직전 사용량은0; 원본 workspace/cache의 전수 재측정은 하지 않았다. 관찰 C: 여유는50,079,821,824bytes, 사전 동일 시점 측정이 없어 실제 볼륨 변화는 비교 불가다. 삭제0bytes, payload 복사/다운로드0, 확보량 주장0. Get-Volume CIM 조회는 불가하여 해당 수치를 사용하지 않고 .NET DriveInfo로 확인했다. help 래퍼 첫 시도는 UTF-8 BOM 해석에서 종료하여 emulator 실행0이었고, BOM 처리 후 help만1회 실행했다. 앱/AVD 실행 실패나 재시도로 집계하지 않는다.

`npm run workspace:check` 통과(협업 HEAD `a2f3182`, 기준 앱1.1.9/88·82 계보); 이번 QA 대상이87임과 구분한다. 제품 코드 변경0이므로 앱 단위 테스트·이전 Gradle/Windows 합성 시험을 재실행하지 않았다. 두 제출 문서의 상대 링크14개·누락0, 민감정보/사용자 홈 절대경로 패턴 검출0, diff 형식 검사를 통과했고 독립 검토에서도 중대한 불일치0이었다. 패턴 검사를 모든 비밀정보 부재의 보장으로 확대하지 않는다. 두 문서만 명시적 stage, 일반 commit/push 및 원격 SHA 대조로 종료한다. 제출 SHA는 Git 이력과 완료 응답에 기록한다. Codex는 REVIEW까지만 제출한다.

**보존:** 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` 불변. 88 AAB 서명 **0/1**, 공개 Gradle 진단 **0/1**, 트랙 B 백업/복원 각 **0/1** 미소진. TASK-026/028·트랙 B **HOLD**. Play/Render 운영·실구매·유료 AI·보호 Firebase/키/DPAPI·운영 DB 접근0. **ALPHA87_QA_NOT_PASS / AAB_READY=false / PRODUCTION_NO_GO**.
