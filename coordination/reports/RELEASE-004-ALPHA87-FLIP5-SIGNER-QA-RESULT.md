# RELEASE-004 Alpha87 — Flip5 설치본 서명 대조 결과

2026-11-06 KST · **REVIEW / SIGNER_MISMATCH_OR_KEY_UNAVAILABLE / UPDATE_NOT_RUN / DEVICE_QA_NOT_RUN**

## 결론

Flip5 현재 설치본은 **`com.justspeak.app` 1.1.5(84)**이며, 실제 APK signer SHA256은 **`CF31291854BE72B363C2CA93D7E164C37FFC797EF2CF5D7294E21AD8971D115B`**다. 설치본의 공개 base APK를 한 번 추출해 `apksigner` 검증과 `aapt2` 신원 확인을 각각 한 번 수행했다. 두 도구 모두 exit0이다.

허용된 Documents 범위에서 조회한 **프로젝트 debug 인증서와 공개 upload 인증서는 설치본과 불일치**했다. 별도 PKCS12 후보는 무암호 조회에서 공개 인증서를 반환하지 않아 **미검증**이며, 불일치라고 단정하지 않는다. **현재 설치본과 정확히 일치하며 실제 사용할 수 있는 개인키를 입증하지 못해 관문2에서 STOP**했다. 재서명·업데이트 설치·앱 실행·기능 QA 모두0이다. 새로운 키 생성이나 기존 앱 삭제/초기화로 우회하지 않았다.

## 기준과 승인 적용

- 최신 협업 원격 **`1e02232bbd899d7a2fe25b05b6503c3c6232d980`**를 확인하고 깨끗한 `77dddfe04d832cc2e9c047d86e909ae156529d65`에서 fetch/ff-only 동기화. `npm run workspace:check` 통과, 1.1.9(88)·v82 계보 유지.
- [Flip5 지시서](../tasks/RELEASE-004-ALPHA87-FLIP5-SIGNER-QA.md) 및 [최신 승인](RELEASE-004-ALPHA87-FLIP5-SIGNER-QA-AUTHORIZATION.md)을 적용. 기존 Windows 프로필의 정상 ADB 인증 사용은 이 Flip5에 한해 승인된 것으로 처리했다. 이전 신규 계정/AVD/ADB 홈 관문을 반복하지 않았다.
- 기존 adb1·emulator2·java1 프로세스는 이름별 개수만 확인했고 인자/기기 내용 조회·종료0. 다른 작업의 완료/미사용을 입증한 것으로 취급하지 않는다. 기존 출력 경로를 재사용하지 않았다.
- 원격 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` 일치. 해당 코드·브랜치 변경0.

## Flip5 실측과 비접촉 경계

기존 로컬 ADB 서버의 연결 metadata에서 모델 `SM_F731N`이 정확히1개, 상태 `device`임을 확인했다. serial은 메모리에서만 대상 선택에 사용하고 파일·Git·채팅에 남기지 않았다. 서버 자동 재시작 가능성을 피하려고 기존 socket의 `host:transport:<검증한 serial>`을 각 연결마다 명시했다. 이는 `adb -s`의 대상 선택 방식이며, 다른 transport나 CLI fallback은 사용하지 않았다. [ADB 서비스 규격](https://android.googlesource.com/platform/system/core.git/+/36b39a97f3fc5790538e2e69429043b78ba486e4/adb/SERVICES.TXT)

읽기 명령은 잠금 상태 metadata2회, 모델1회, 해당 package metadata1회, 해당 package 설치 경로1회로 **총5회**다. 잠금 metadata의 `showing=false`·`inputRestricted=false`를 확인했다. package 출력은 버전 식별에만 사용하고 원시 출력은 보존하지 않았다. 현재 설치 base.apk에 대해서만 `sync:RECV`1회, DATA≤64KiB·전체100MB 상한·DONE 완료를 확인했다. SEND·LIST·재귀 기기 탐색·DB/노트/음성/토큰 읽기0이다. [SYNC 규격](https://android.googlesource.com/platform/packages/modules/adb/+/f28db662b11a3d2359ca38d574784e145f7a88a9/SYNC.TXT)

| 실측 항목 | 결과 |
|---|---|
| 대상 | Samsung SM-F731N, 기존 인증된 연결, 잠금 해제 metadata 확인 |
| 설치 package/version | `com.justspeak.app` / **1.1.5(84)** — 과거 v24 기록으로 추정하지 않음 |
| base APK | **37,388,034bytes** / SHA256 **`303c11ae37c077aa0a6f08baf914dc07789d0e893e0cfc5bfda6a74c593302ab`** |
| 설치본 cert SHA256 | **`CF31291854BE72B363C2CA93D7E164C37FFC797EF2CF5D7294E21AD8971D115B`** / signer1개 |
| apksigner | exit0, v2/v3=true, v1/v3.1/v4=false, stderr0bytes |
| aapt2 | badging exit0, stderr0bytes. 설치본 versionCode84는87보다 낮지만 업데이트 GO를 의미하지 않음 |
| 공개 검증 도구 | 기존 SDK36 apksigner JAR SHA256 `3716d9311e55d2b0918a2fd9d54ba9e406c5f6abeea700b287f11259bc163dec`, aapt2 SHA256 `babf3122e515ddb954c5ac4669e085ce990536c035e3072de30127bddd6e3608` 재대조 일치 |

첫 제한 환경의 localhost 조회는 `PermissionError`였고 기기 요청 전 실패했다. 승인 범위의 읽기 전용 조회를 권한 경계 밖에서 수행해 정상 응답을 받았다. 이는 기기 인증 거부나 ADB 서버 부재가 아니다. 추출 이후 로컬 수집기의 SDK 경로 AST 해석 오류와 local.properties BOM 처리 오류가 각각1회 발생했다. 공개 도구 경로 해석만 고쳐 **이미 추출된 APK를 검증**했다. 오류 이후 기기 조회·추출 재실행0, apksigner/aapt2 재시도0, 설치/서명 실패 후 재시도0이다.

## Documents 한정 공개 인증서 비교

현재 프로젝트의 Android debug-keystore와 just-speak 전용 private-signing 영역의 최상위 후보만 확인했다. 지정 경로의 reparse 경계를 확인했고 다른 프로젝트·전체 Documents·과거 사본을 재귀 검색하지 않았다. 실제 파일명·절대경로·alias·키 파일 hash는 공개하지 않는다.

| 후보 별칭 / 유형 | 공개 cert SHA256 및 대조 | 개인키 사용 가능성 |
|---|---|---|
| PROJECT_DEBUG_01 / debug 후보 | `FAC61745DC0903786FB9EDE62A962B399F7348F0BB6F899B8332667591033B9C` — **불일치** | 미검증, 개인키 취득/서명 시도0 |
| JUST_SPEAK_PUBLIC_UPLOAD_CERTIFICATE_01 / 공개 upload 인증서 | `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0` — **불일치**. 기존 AAB upload cert와 일치 | 인증서만으로 대응 개인키 사용 가능성을 입증하지 않음 |
| JUST_SPEAK_UPLOAD_CANDIDATE_1 / PKCS12 후보 | null-password 공개 조회에서 cert 미반환 — **미검증**, 불일치 아님 | PrivateKeyEntry metadata만 관측, 실제 개인키 사용/대응 cert 미검증 |

키 저장소2개는 Java `KeyStore`의 null-password load·`getCertificate`·`entryInstanceOf`로 공개 인증서/항목 유형만 조회했다. **무암호 load는 저장소 무결성 검증이 아니다.** `getKey`/`getEntry`·개인키 복호화·서명·암호 추측/기본값 대입은0이다. [Java KeyStore 규약](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/security/KeyStore.html) 별도 PEM 후보는 공개 CERTIFICATE header 확인 후 `keytool -printcert`1회 exit0으로 지문만 추출했다. PEM과 PKCS12의 암호학적 대응을 입증했다고 주장하지 않는다.

현재 설치본 cert가 위 공개 upload cert와 다르다는 것은 실측이다. 이를 근거로 설치 출처를 확정하거나 Google Play 앱 서명 개인키를 PC에서 보유한다고 주장하지 않는다. 기존 QA-only cert `928A9A6D7B5CAB5A2CE77B3662FFE8C2DC1FCB5F79F740D0A301AA5CEF985E80` 역시 이번 설치본과 같지 않으며, 기존 QA APK/키를 재생성하거나 설치하지 않았다.

## 이후 관문과 실제 수행 횟수

| 항목 | 판정 / 횟수 |
|---|---|
| 동일 cert + 정당한 개인키 실제 사용 | **BLOCKED / SIGNER_MISMATCH_OR_KEY_UNAVAILABLE** |
| 데이터 복구 가능성·migration 안전성 | **NOT_REACHED**. 사용자 데이터 백업·복사·업로드·전체 DB 동일성 검사0 |
| 동일 signer 신규 후보 APK | **NOT_RUN / 생성·서명0** |
| 데이터 보존 in-place 업데이트 | **NOT_RUN / 시도0**, uninstall·pm clear·downgrade0 |
| 오프라인 실효 상태·앱 실행 | **NOT_REACHED / 앱 실행0**. 사용자 통신 설정 변경/복원0 |
| 노트 생성·수정·저장 | NOT_RUN / 0 |
| 실제 녹음·재생·강제종료 후 보존 | NOT_RUN / 0 |
| 읽기10회·다시 말하기1회·중복 방지 | NOT_RUN / 읽기0/10·다시 말하기0/1 |

재개에 필요한 것은 **현재 설치본 CF3129…971D115B와 정확히 일치하는 기존 개인키를 안전하게 사용할 수 있다는 증거**다. 한정 후보에서 그 증거를 확보하지 못했으며 PC 전체에 해당 키가 없다고 단정하지 않는다. 미검증 PKCS12를 해소하려면 사용자 직접 비노출 입력 등 기존 승인 조건을 충족해야 한다. 키가 입증되어도 데이터 복구/migration·오프라인 관문을 별도로 통과하기 전에는 업데이트나 앱 QA를 진행할 수 없다.

## 보존 및 제출

로컬 Git 제외 `artifacts/release004-alpha87-flip5-20261106`에 **8파일 / 37,406,909bytes**를 신규 보존했다. 그중37,388,034bytes는 공개 설치 base APK이고 나머지는 읽기 검증 helper와 비식별 요약이다. 새 작업 root의 직전 사용량0에서 위 논리 bytes만 증가했다. 볼륨 여유 변화는 미측정이므로 실제 디스크 확보/감소량으로 환산하지 않는다. 키 사본·비밀번호 파일·기기 serial·원시 ADB/사용자 출력 저장0. 새 증거는 C등급으로 보존하며 삭제0, 기존 캐시 전수 스캔/다운로드0이다.

요약 증거 SHA256:

- `installed-summary.json`: `aa8539ccc53fe56e51fd98af9fb599712037a7496706d92b1516530dd678f203`.
- `candidate-public-summary.json`: `faf67b0f86afa2e00b41cdc5673daa786aa613592b063930bc634c228ac0c652`.
- `upload-public-certificate-summary.json`: `17c179ec37e0b917daa55e77a750021400fb8dd0bb7781b11c247c1033a397eb`.

ADB 서버 시작/kill/restart0·다른 기기 명령0·기존 앱/사용자 데이터 변경 명령0이다. 앱 데이터의 byte 동일성을 새로 검증한 것은 아니다. 키 파일 수정/복사/hash·DPAPI 복호화·Firebase 보호입력·다른 프로젝트 키 접근0. Windows 계정/UAC/AVD 생성0. 현재 앱88/runner/server 소스 변경0으로 앱/Gradle 회귀 실행0. 제출 문서2개의 상대 링크29개·diff·민감정보 패턴 검사를 통과했고 독립 검토에서 요약 JSON3개와의 대조상 중대한 문제0이었다. 이 보고서와 CURRENT만 명시적 stage·일반 commit/push하고 원격 SHA를 확인한 뒤 REVIEW로 중단한다. 제출 SHA는 Git 이력과 완료 응답에 기록한다.

**새 AVD 첫부팅0/1·88 AAB 서명0/1·Gradle 진단0/1·트랙 B 백업/복원 각0/1 미소진. 트랙 B·TASK-026/028 HOLD. Play/Render·실구매·유료 AI·신규 AAB/CI 실행0. AAB_READY=false / PRODUCTION_NO_GO / 다음 TASK 자동 발행0.**
