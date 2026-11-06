# RELEASE-004 — Play 서명 경로 사전확인 결과

## 최신 후속 결과 — 지정된 Codex 내장 Play 탭 실측

- 확인일: **2026-11-06 21:24 KST**. 협업 기준 `05cadfb4fcdd68800f5532e3fcb26defc25319d4`; fetch 후 원격과 동일, 작업 트리 깨끗함 확인.
- 상태: **REVIEW / SIGNING_ROUTE_PREFLIGHT_PASS**. 이는 아래 세 기술 조건의 충족이며 ChatGPT 최종 검토 PASS·AAB 준비·출시 승인이 아니다.
- 사용자가 이미 열어둔 화면은 외부 Chrome이 아니라 **Codex 내장 브라우저**였다. 앞선 외부 창 탐색은 대상 선택 오류였다. 사용자의 정정 후 공식 내장 브라우저 연결에서 정확한 URL의 기존 탭 1개만 선택했다. 다른 외부 브라우저 창 탐색을 재개하거나 이전 거부를 우회하지 않았다.
- 대상: [해당 앱의 Play 앱 서명 페이지](https://play.google.com/console/u/0/developers/5516672297480411452/app/4973768779653733615/keymanagement), 제목 `앱 서명 | 매일 오픽 - 나만의 오픽 답변`. 화면의 Digital Asset Links JSON에서 **`com.justspeak.app`**도 직접 확인했다.

### 세 가지 독립 판정

| 판정 | 결과 | 직접 관측 및 대조 |
|---|---|---|
| `PLAY_UPLOAD_CERT_MATCH` | **PASS** | 화면의 **업로드 키** SHA-256 복사 버튼에서 읽은 전체 지문이 기존 P12 인증서와 일치 |
| `PLAY_APP_SIGNER_MATCHES_FLIP5` | **PASS — 현재 활성 인증서 기준** | 화면의 단일 **앱 서명 키 / 사용 중** 카드에서 읽은 전체 지문이 Flip5 설치본의 기존 실측 인증서와 일치 |
| `UPLOAD_PRIVATE_KEY_SIGN_VERIFY_PASS` | **PASS — 기존 성공 증거 재사용** | 직전 실제 난수 challenge 서명1·정상 검증1·변조 거부1 성공. 이번 후속에서 비밀 파일 읽기·DPAPI·키 로드·서명 추가 실행 **0** |

| 이번 Console에서 직접 확인한 용도 | SHA256 |
|---|---|
| 업로드 키 | `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0` |
| 현재 사용 중인 앱 서명 키 | `CF31291854BE72B363C2CA93D7E164C37FFC797EF2CF5D7294E21AD8971D115B` |

화면의 공개 앱 링크 JSON에도 동일한 CF 지문이 표시됐다. 앱 서명 설명은 Google Play가 키를 관리·보관하고 AAB에서 생성된 배포 APK에 서명한다고 명시한다. 현재 **Play App Signing 사용 상태와 활성 키**를 확인했다.

현재 화면에는 앱 서명 키 카드 1개와 업로드 키 카드 1개가 표시됐다. 별도 OS 조건의 대체 키·과거 키 카드·회전 이력 섹션은 표시되지 않았다. **Android 16별 적용 문구와 과거 회전 이력 자체는 화면에 없었다.** 현재 `사용 중`인 인증서와 Flip5 실측 인증서의 일치에 대한 판정이며, 과거 회전이 없었다거나 실제 Play 설치 출처·향후 업데이트 성공을 입증한 것은 아니다. `설치한 사용자 수 0.0%`의 도움말은 해당 인증서로 서명된 앱이 설치된 활성 기기의 비율이라고 설명하므로 이를 Android 버전 적용 범위로 해석하지 않았다.

### 이번 후속의 실제 수행 및 보존

- 승인된 기존 탭에서 DOM snapshot 1회, 접근성 상태 읽기 10회, 공개 SHA-256 버튼의 DOM 속성 읽기 1회. 앱 서명 설명과 사용자 비율 도움말만 펼쳤다.
- 공개 SHA-256 복사 버튼: 앱 서명 키 2회, 업로드 키 1회. 최초 단순 clipboard text API가 빈 값을 반환했고, 호스트 clipboard의 엄격한 지문 형식 검사도 값을 채택하지 않았다. 이후 **내장 탭 clipboard의 `text/plain` 항목**으로 두 전체 SHA256을 정상 확인했다. 이 과정의 원시 비지문 clipboard 값은 출력·보존하지 않았다.
- Play 키 변경·업로드 키 재설정·인증서 다운로드·업로드·트랙 변경·저장·게시 **0**. 앱 설치·실행·기기 접근·Gradle·AAB 빌드·서명·운영 호출 **0**.
- P12 성공 결과 JSON과 기존 helper는 다시 실행하지 않았다. 누적 개인키 서명은 **1회**, 누적 정상/변조 검증은 각각 **1회**다.
- 사용자 첨부 화면을 추가 복사하거나 Git에 넣지 않았다. 새 스크린샷 및 전체 DOM 파일 보존 **0**. 공개 보고서에는 인증서 지문과 대상 앱의 필요한 상태만 기록했다.
- 아래 최초 보고서의 Play 미확인 및 자동 승인 거부는 **당시 이력으로 보존**한다. 현재 판정은 이 후속 절을 따른다.

### 남은 범위와 다음 단일 단계

이번 서명 경로의 세 조건은 충족됐다. 다음 단일 단계는 **별도 요청에서 고정 앱88·runner의 남은 공개 의존성 및 기존 서명 실행 관문을 검토해 정식 v88 AAB 생성/서명 진입 여부를 결정하는 것**이다. 이번에 AAB 생성·서명이나 Play 내부 트랙 작업을 시작하지 않는다.

**AAB_READY=false / PRODUCTION_NO_GO** 유지. AAB88 서명0/1·공개 Gradle 진단0/1·트랙 B 백업/복원 각각0/1 미소진, Documents 전체 감사·트랙 B·TASK-026/028 HOLD. 앱88·runner·서버 기준 SHA는 아래 기존 보고서와 동일하다. CURRENT와 이 보고서만 REVIEW로 일반 push하고 원격 SHA 확인 후 중단한다.

---

## 보존 이력 — 최초 제출 당시 결과

- 수행일: 2026-11-06 KST.
- 상태: **REVIEW / SIGNING_ROUTE_PREFLIGHT_INCOMPLETE**. Codex 자체 최종 PASS 판정 없음.
- 지시서: [RELEASE-004-PLAY-SIGNING-ROUTE-PREFLIGHT](../tasks/RELEASE-004-PLAY-SIGNING-ROUTE-PREFLIGHT.md).
- 협업 기준: `codex/isolated-learning-transfer @ 33e96997e264c58434acbcbf2597edf651942eb4`. 원격 fetch 후 깨끗한 작업 트리를 ff-only 동기화했다.
- 변경 범위: 이 결과보고서와 `coordination/CURRENT.md`만. 앱·runner·서버 구현 변경 없음.

## 독립 판정

| 질문 | 실제 결과 | 근거 |
|---|---|---|
| `PLAY_UPLOAD_CERT_MATCH` | **UNKNOWN** | 현재 Play Console의 upload 인증서를 읽지 못함. 로컬 공개 upload 인증서와 P12의 일치는 이전 증거이며, 현재 Console 등록 상태의 대체 증거가 아님 |
| `PLAY_APP_SIGNER_MATCHES_FLIP5` | **UNKNOWN / PLAY_APP_SIGNER_UNRESOLVED** | 현재 Play 앱 서명 인증서·Android 16 적용 키·회전 이력 미확인 |
| `UPLOAD_PRIVATE_KEY_SIGN_VERIFY_PASS` | **PASS** | 정확히 지정된 P12와 대응 저장 암호로 ephemeral 개인키 로드, 난수 challenge 서명 1회, 정상 검증 1회 및 변조 거부 검증 1회 성공 |

전체 `SIGNING_ROUTE_PREFLIGHT_PASS`는 선언하지 않는다. **AAB_READY=false / PRODUCTION_NO_GO**를 유지한다.

## Play 읽기 전용 확인 — 접근 경계에서 중단

승인된 개발자·앱의 게시 개요 URL을 새 전용 Chrome 창으로 여는 요청 1회를 수행했다. 대상은 기존 승인서의 `play.google.com` origin, 개발자 `5516672297480411452`, 앱 `4973768779653733615`였다. 창 metadata에서 승인 대상 Play 창을 분리 식별하지 못했다. 사용자도 전용 창을 열었다고 응답했으나 도구에서 해당 창을 안전하게 결합하지 못했다.

후속 브라우저 창 metadata 탐색 요청은 **자동 승인 검토에서 거부**되었다. 사유는 승인된 Play 창이 식별되지 않은 상태에서 브라우저 창 전체를 탐색하면 다른 탭 열람 금지 범위를 침범할 위험이 있다는 것이었다. 거부 후 다른 도구·좌표·API로 우회하지 않고 UI 확인을 중단했다.

- `OWNER_READ_ONLY_CHECK_NEEDED / PLAY_UI_BLOCKED_SCOPED`.
- 현재 Console의 앱 패키지 identity·Play App Signing 가입 여부·두 인증서·Android 16 적용 classical 키·업그레이드/회전 이력: **NOT_OBSERVED**.
- 현재 페이지 본문/접근성 트리 읽기 0, 화면 캡처 0, 전체 UI 로그 저장 0. 인증/권한 요청 화면을 관찰하거나 조작하지 않았다. 로그인 실패로 추정하지 않는다.
- Play 업로드·트랙 변경·키 등록/변경·저장·게시 0. Console fingerprint만으로 Play 설치 출처를 증명하지 않는다.

비교 기준으로 보존하는 공개 SHA256은 다음과 같다. **아래는 이번 Console에서 읽은 값이 아니다.**

| 출처 | 인증서 SHA256 |
|---|---|
| 이번 P12 로드에서 재확인한 upload 인증서 | `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0` |
| 직전 Flip5 설치본 실측 — com.justspeak.app 1.1.5(84) | `CF31291854BE72B363C2CA93D7E164C37FFC797EF2CF5D7294E21AD8971D115B` |

[직전 P12 MAC/인증서 보고서](RELEASE-004-ALPHA87-P12-SIGNER-CHECK-RESULT.md)와 [Flip5 실측 보고서](RELEASE-004-ALPHA87-FLIP5-SIGNER-QA-RESULT.md)를 보존한다. 두 인증서가 다른 사실만으로 Google Play 배포 불가나 동일 개인키 분실을 단정하지 않는다.

## 실제 개인키 서명·검증

기존 정확히 알려진 P12와 대응 암호 파일 1쌍만 사용했다. 원본을 읽기 전용으로 열고 `FileShare.Read`로 읽는 동안 쓰기·삭제 공유를 허용하지 않았다. 경로의 reparse 여부와 기존 파일 크기를 확인했으며 다른 Documents 후보를 탐색하지 않았다.

암호는 동일 사용자의 CurrentUser DPAPI로 프로세스 내부에서 해제했다. 평문은 메모리의 byte/char 배열에서만 전달하며 CLI 인자·환경변수·표준입력·PTY·클립보드·출력·파일로 내보내지 않았다. 실행 자식의 환경은 OS 실행에 필요한 항목만 전달했다.

- PowerShell **7.6.5**, .NET **10.0.11**. 공개 span-password API 검사와 helper CompileOnly: **exit 0**, 비밀 입력·난수·서명 0회인 사전검사.
- `.NET X509CertificateLoader.LoadPkcs12`에 `EphemeralKeySet`만 지정했다. `Exportable`/영구 저장 플래그 미요청, key/certificate 최대 각 1개 제한. 실제 `RSACng.Key.IsEphemeral=true` 확인.
- 인증서 전체 SHA256 고정값 일치, `HasPrivateKey=true`, RSA 공개키 OID 확인. Java KeyStore의 alias 열람 대신 해당 인증서에 연결된 개인키 취득과 동일 인증서 공개키 검증으로 key-entry 대응관계를 확인했다.
- 새 32-byte 난수 challenge **1건**, **RSA / SHA-256 / PKCS#1 v1.5** 서명 **1회**. 같은 인증서 공개키의 정상 검증 성공 **1회**.
- challenge 한 비트만 변경하고 **같은 서명**으로 검증하여 거부 성공 **1회**. 두 번째 서명은 하지 않았다.
- 실제 helper 자식 **exit 0**, stderr 없음. `CertificatePrivateKeyBindingVerified=true`.
- 직접 관리한 암호·P12·challenge·서명 배열을 정리하고 개인키/공개키/인증서 및 파일 핸들을 Dispose했다. 런타임·암호 공급자의 내부 복사나 OS paging까지 완전히 소거했다고 주장하지 않는다.
- 개인키 export·키스토어 복제·인증서 저장소 등록·APK/AAB 서명 **0**. challenge/서명 원시값·alias·비밀 파일 경로를 공개 보고서에 기록하지 않았다.

최초 외부 launcher는 가정한 PowerShell 실행파일 경로가 없어 `CreateProcess/WinError 2`로 **자식 시작 전 실패 1회**했다. 이때 실행 표식·결과 파일 모두 없음을 확인했다. 실제 실행 중인 PowerShell의 검증된 경로로 launch 주소만 교정했으며, 이후 helper 실행·비밀 접근·서명은 아래의 **각 1회**가 전부다. 서명 실패를 반복하거나 보안 조건을 완화한 것이 아니다.

## 실제 수행 횟수

| 항목 | 이번 작업 |
|---|---:|
| 대응 암호 파일 읽기 / CurrentUser DPAPI 해제 | 각 1 |
| P12 읽기 / ephemeral 로드 / 연결된 개인키 취득 | 각 1 |
| 난수 challenge 생성 / 개인키 서명 | 각 1 |
| 정상 공개키 검증 / 변조 challenge 거부 | 각 1, 모두 성공 |
| 명시적 `Pkcs12Info.VerifyMac` 호출 | 0 — 직전 성공 기록 재사용. 이번 `LoadPkcs12` 내부 검증과 구분 |
| Play 현재 인증서 본문 읽기 / Console 수정 | 각 0 |
| Documents 전체 감사·다른 키 탐색 | 0 |
| ADB·AVD·Flip5 명령 / 앱 실행·설치·삭제·초기화 | 각 0 |
| Gradle·앱 빌드 / APK·AAB 서명 / Play 업로드 | 각 0 |
| 다운로드 / 기존 자료 삭제 / Render·운영 데이터 접근 | 각 0 |

## 로컬 증거와 검증

새 ignored 증거 폴더 `artifacts/release004-play-signing-route-20261106`에 4파일 **15,280 logical bytes**를 보존한다. helper에는 로컬 입력 결합 정보가 있으므로 Git에 추가하지 않는다. 측정 범위는 이 작업 폴더의 metadata와 작은 증거 파일뿐이며 전체 캐시/디스크 재귀 조사를 하지 않았다. 삭제 0, 확보 용량 주장 없음.

| 파일 | bytes | SHA256 |
|---|---:|---|
| UploadKeyChallenge.cs | 10,409 | `bdeb8d437aa3761812e83c3cba4fe78da7d7c5f51050c904ae71575cc20dc26d` |
| invoke-upload-key-challenge.ps1 | 3,478 | `d216a61d8f21b7c145cf5de467e78155efdfe920fe9a1995930663d623af1ccb` |
| private-challenge-attempt-started.json | 63 | `658ffda84bb683088dfb16f41327529ead17a1235c52f475f710b33bc8308ca0` |
| private-challenge-result.json | 1,330 | `7581b64beab30ea24e4ddcbe301bb10ad1ef6e41f061942e4da63fbfcbeb0089` |

`npm run workspace:check` 통과(app 1.1.9(88), 기존 계보 확인). helper 정적 검토·CompileOnly 및 실제 결과 JSON의 독립 검토 완료. 문서 diff·상대 링크·민감정보 패턴 검사, 결과 횟수 단언과 로컬 증거 Git 제외 확인 통과. 앱 코드 변경이 없어 앱 전체 테스트/Gradle은 실행하지 않는다.

## 남은 차단 원인과 다음 단일 단계

**유일한 이번 서명 경로 미완료 항목은 Play의 현재 두 공개 인증서 및 적용 키 확인이다.** 기존 읽기 전용 승인 범위에서 전용 앱 탭을 안전하게 식별·결합할 수 있는 연결을 확보한 뒤, 현재 upload/app signing SHA256과 Android 16 적용 키·회전 이력만 대조하는 것이 다음 단일 단계다. 자동 승인 검토에서 거부된 전체 브라우저 탐색을 재개하는 의미가 아니다. P12 challenge는 성공 증거를 재사용하며 재서명할 필요가 없다.

이 항목이 해결되어도 공개 의존성 완결·AAB 준비·기기 QA·정책/운영 조건은 별도다. 이번 결과로 AAB 생성이나 Play 내부 트랙 변경을 시작하지 않는다.

- 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` 보존.
- AAB88 서명 **0/1**, 공개 Gradle 진단 **0/1**, 트랙 B 백업/복원 각각 **0/1** 미소진.
- Documents 전체 감사·트랙 B·TASK-026/028 **HOLD**. 다음 TASK 자동 발행 없음.
- 이 보고서와 CURRENT를 일반 commit/push하고 원격 SHA를 확인한 뒤 **REVIEW로 중단**한다.
