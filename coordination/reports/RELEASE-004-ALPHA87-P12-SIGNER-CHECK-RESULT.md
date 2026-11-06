# RELEASE-004 Alpha87 — 지정 PKCS12 단일 확인 결과

2026-11-06 KST · **REVIEW / SECURE_PASSWORD_INPUT_NEEDED / CERTIFICATE_UNVERIFIED / INSTALL_NOT_RUN**

## 결과

사용자가 지정한 P12의 정규 경로와 실제 파일이 직전 후보 선택 결과와 같음을 로컬 metadata로 확인했다. 이후 사용자 직접 입력용 **독립 비에코 창1회**를 표시했으나, **5분 입력 대기 동안 제출이 없어 자동 종료**됐다. **암호 제출0·KeyStore load0·공개 인증서 취득0·개인키 사용0**이다. 무암호 검사를 반복하지 않았고, 해당 P12의 인증서 일치/불일치도 판정하지 않았다.

비교 기준은 [직전 Flip5 실측](RELEASE-004-ALPHA87-FLIP5-SIGNER-QA-RESULT.md)의 `com.justspeak.app` 1.1.5(84), signer SHA256 **`CF31291854BE72B363C2CA93D7E164C37FFC797EF2CF5D7294E21AD8971D115B`**다. 이번에는 기기를 다시 조회하지 않았다. 별도 공개 upload cert `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0`의 기존 불일치 사실로 이 P12까지 불일치라고 추정하지 않는다.

## 최신 지시와 파일 범위

- 협업 원격 **`2fd7e0df13ada4b7457ecd4951f37ace5911a217`**를 확인하고 깨끗한 `4eede4bf9782a58d740cee7d774db765daa36c82`에서 fetch/ff-only 동기화. [지정 P12 지시서](../tasks/RELEASE-004-ALPHA87-P12-SIGNER-CHECK.md)·CURRENT·직전 결과·[Flip5 승인](RELEASE-004-ALPHA87-FLIP5-SIGNER-QA-AUTHORIZATION.md)을 읽었다.
- `npm run workspace:check` 통과: 1.1.9(88), v82 계보 유지. 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf`의 원격 SHA 일치 확인.
- 같은 좁은 보관 영역에서 직전 후보 선택 방식으로 얻은 파일과 지정 파일의 canonical path 및 `samefile` 일치, **4,312bytes**, 전체 경로의 Windows reparse 경계 없음 확인. 다른 후보를 열거나 광역 검색하지 않았다. 이전 실행의 file-ID 스냅샷은 없으므로 과거부터 byte 불변이라고 주장하지 않는다. 키 파일 내용/hash 조회·복사·쓰기·ACL 변경0.

## 대화형 입력 경로와 실제 실행

기존 설치 JDK와 로컬 Java helper를 사용했다. 창은 `JPasswordField` 마스킹 입력이며 사용자만 직접 조작하도록 했다. PTY/stdin·CLI 인자·환경변수로 암호를 받지 않았고, stdout/stderr/stdin은 DEVNULL 처리했다. 화면·접근성 트리·암호 readback0, 클립보드 전달/IME 비활성화, 단일 제출 상태·취소/입력 timeout 뒤 종료·결과 CREATE_NEW를 적용했다. helper는 공개 인증서 조회 코드만 갖고 `getKey/getEntry`를 호출하지 않는다. `char[]` 초기화와 필드 비우기는 보완 조치이며 Windows 보안 데스크톱이나 전체 메모리 완전 삭제를 보장한다고 표현하지 않는다. [JPasswordField 문서](https://docs.oracle.com/en/java/javase/21/docs/api/java.desktop/javax/swing/JPasswordField.html)

| 수행 | 결과 |
|---|---|
| 첫 실행기 프로세스 | 표시 전 `SECURE_INPUT_PREFLIGHT_FAILED`, 창0·load0. Windows JDK의 `BasicFileAttributes.fileKey=null`을 자체 코드가 실패로 취급한 오류 |
| 오류 원인 확인 | 파일 본문 없이 metadata만 검사: regular=true, size 일치, Java fileKey 없음, headless=false. 안전한 UI가 OS에서 금지됐다는 결과가 아님 |
| 입력 전 수정 | 원본 helper/결과/클래스 보존. 수정본은 새 클래스 경로에 컴파일. Windows native metadata handle의 volume/file ID·크기·mtime 대조 후 창을 표시하도록 보완 |
| 실제 표시된 입력창 | **1회**, 사용자가 직접 입력하도록 알림. 화면 캡처0. 300초 입력 대기 종료 후 `SECURE_PASSWORD_INPUT_NEEDED` |
| 실행기 프로세스 합계 | **2회**: 표시 전 오류1 + 실제 입력 대기1. P12 load/암호 시도 재실행이 아님 |
| 암호 제출·P12 load | **0 / 0**. 입력창 내부 키 입력 여부를 관측하지 않았으며 제출0과 구분 |
| 종료 | helper exit0, 입력 timer에 의한 정상 종료. 360초 프로세스 watchdog 강제 종료0. 자식 종료 후 launcher의 핸들 해제 |
| 검증 | 최초/수정 javac 각각 exit0·stderr0, JVM 안전 옵션 검사 exit0, launcher 구문 검사 통과. 기존 앱/Gradle 검증은 실행하지 않음 |

입력 대기5분과 별도 프로세스 watchdog6분을 구분한다. JVM attach 및 heap/core dump 옵션을 제한하고 Java 옵션 환경변수를 상속하지 않았다. 암호를 요구하는 OS/계정 설정이나 기존 키의 암호파일·DPAPI를 조회하지 않았다.

## 실행기 검토에서 철회한 보장

독립 코드 검토에서 **`FILE_READ_ATTRIBUTES`만 요청한 핸들은 쓰기·삭제 공유 제한을 강제한다는 근거가 되지 않음**을 확인했다. 최초 launcher 기록의 `metadataHandleDeniesWriteAndDelete=true`와 해당 사용자 안내는 부정확하므로 **철회**한다. volume/file ID 대조 성공과 쓰기/삭제 배타성은 다른 사실이다. [Microsoft 파일 공유 검사 규격](https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-fsa/8c0e3f4f-0729-49f4-a14d-7f7add593819)

해당 한계는 입력창 표시 뒤 확인됐고 사용자에게 알렸다. 현재 창의 단일 종료 결과만 보존했으며 추가 창·암호 시도는 하지 않았다. 원본 기록을 덮어쓰지 않고 `file-guard-review-correction.json`에 정정을 남겼다. 실제 키 변경이나 암호 노출을 관측한 것은 아니며 **실제 load0**이다. 이 실행기를 그대로 안전 검증 완료/재사용 가능으로 판정하지 않는다. 재개 전 공유 제한을 실제 강제하는 handle 설계와 정제된 결과 기록을 보완·검토해야 한다. 이번에는 보완 후 재실행하지 않았다.

## 후속 관문과 보존

| 관문 | 판정 / 실제 횟수 |
|---|---|
| 지정 P12 공개 cert 및 설치본 지문 비교 | **UNVERIFIED / cert 취득0**, 일치·불일치 판정 없음 |
| 해당 개인키 실제 사용 가능성 | NOT_REACHED / 0 |
| 버전·데이터 복구 가능성/migration·오프라인 조건 | NOT_REACHED. 기존 데이터 읽기·복사·백업·초기화0 |
| 후보 APK 생성/재서명·in-place 설치 | NOT_RUN / 모두0 |
| Flip5/다른 기기·ADB·앱 실행·실기능 QA | 이번 모두0. 읽기0/10·다시 말하기0/1 |

재개에는 **사용자 직접 비노출 암호 제출**과 위 실행기 한계 보완이 필요하다. 암호를 채팅·Git·명령으로 요구하지 않는다. 먼저 공개 cert를 취득해 전체 지문을 비교하고, 일치한 경우에만 개인키 사용 및 데이터/오프라인 관문을 순서대로 검증해야 한다. Play 업로드·새 키·키 재설정 또는 앱 삭제로 우회하지 않는다.

새 로컬 Git 제외 root `artifacts/release004-alpha87-p12-20261106`에 helper·클래스·정제된 상태 기록 **18파일 / 52,177bytes**를 보존했다. 직전 동일 root 사용량0에서 증가한 논리 bytes이며 볼륨 여유 변화는 이번 미측정이다. 키 사본·암호 파일·원시 GUI/사용자 로그 생성0. 해당 증거는 C등급이며 삭제0·기존 캐시 전수 스캔0·다운로드0이다.

- `p12-certificate-result.json` SHA256: `c5ac1f2cef612b423e41f1ef7304abc0e7b35ac44dcfc0af831979164eea6a46`.
- `completion-summary.json` SHA256: `66fefcd5604deb79bb685a5b29ec496dec4c0780da890c13ebc3097b5b537cb7`.
- `file-guard-review-correction.json` SHA256: `d2545ffc17b17ddbb76c8cc87bc33ce27f17063fd976da11594fcd923cfc73a4`.

원본 P12·기존 APK/APKS/AAB/QA 키·Flip5 앱/DB/노트/녹음·앱88/runner/server를 변경하지 않았다. 제출 문서2개의 상대 링크32개·diff·민감정보/비공개 파일명 패턴 검사를 통과했다. 독립 검토에서도 최종 상태 JSON3개와 문서의 중대한 불일치0이었다. 키 원문·암호·alias·private 경로·기기 serial은 공개 문서에 넣지 않는다. 이 보고서와 CURRENT만 명시적 stage·일반 commit/push하고 원격 SHA 확인 후 REVIEW로 중단한다. 제출 SHA는 Git 이력과 완료 응답에 기록한다.

**Windows 새 계정/AVD 생성0·최초 부팅0/1·88 AAB 서명0/1·Gradle 진단0/1·트랙 B 백업/복원 각0/1 미소진. 트랙 B·TASK-026/028 HOLD. Play/Render·운영DB·실구매·유료 AI·신규 AAB/CI 실행0. AAB_READY=false / PRODUCTION_NO_GO / 다음 TASK 발행0.**
