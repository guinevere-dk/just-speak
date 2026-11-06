# RELEASE-004-ALPHA87-P12-SIGNER-CHECK — 사용자 지정 Play PKCS12 후보 확인

**2026-11-06 KST · OWNER_SCOPE_CONDITIONAL / 권장 GPT-6 Astra · Ultra**

## 이유와 기준

[직전 Flip5 서명 QA 결과](../reports/RELEASE-004-ALPHA87-FLIP5-SIGNER-QA-RESULT.md)에서 설치본은 `com.justspeak.app` **1.1.5(84)**, 실제 signer SHA-256 `CF31291854BE72B363C2CA93D7E164C37FFC797EF2CF5D7294E21AD8971D115B`로 확인됐다. 프로젝트 debug cert `FAC61745DC0903786FB9EDE62A962B399F7348F0BB6F899B8332667591033B9C`와 별도 공개 Play upload cert `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0`는 **불일치**한다. `JUST_SPEAK_UPLOAD_CANDIDATE_1`로 요약한 PKCS12는 null-password load에서 인증서를 얻지 못해 **미검증**이다.

사용자가 후속 대화에서 **Documents의 just-speak 전용 private-signing 폴더에 있는 특정 `.p12` 파일을 직접 지목**했다. 이 추가 정보로 다음 검사를 **그 한 파일에만 한정**한다. 전체 Documents/기타 프로젝트 키 탐색 재개, 파일명·별칭·개인 절대경로를 Git/채팅/보고서에 남기는 일은 금지한다. 최신 [Flip5 승인 및 보호 경계](../reports/RELEASE-004-ALPHA87-FLIP5-SIGNER-QA-AUTHORIZATION.md)를 적용한다. 이 문서는 단일 파일의 공개 인증서와 개인키 실제 사용 가능성을 검증할 뿐 새로운 키 생성·Play 배포 승인이 아니다.

## 실행 순서 — 순서·중단 조건 준수

1. `codex/isolated-learning-transfer` 최신 원격 ff-only/clean, CURRENT, 전 결과, AGENTS와 보호 앱88/runner/server SHA 확인. 지정 P12가 과거 `JUST_SPEAK_UPLOAD_CANDIDATE_1`과 **같은 정규 실제 파일인지 로컬에서만** 확인한다. 동일성 불명확하면 STOP. 키 파일에 쓰기/복사/ACL 변경을 하지 않고 reparse point를 따라가지 않는다. 다른 앱/사이드클락 키·비밀번호 접근 금지.
2. **해당 단일 PKCS12만** Java KeyStore/JDK `keytool` 등 검증된 기존 설치 도구로 열어 **공개 인증서 SHA-256**을 확보한다. null-password에서 인증서가 없었다는 과거 결과만 재진술하지 않는다. 스토어 암호가 필요하면 사용자가 **PC의 독립된 비기록·비에코 대화형 로컬 입력**으로 직접 제공한다. Codex 명령/PTY 기록·채팅·Git·환경변수·CLI 인자·stdout에 암호/보안 질문을 입력·보관하지 않는다. 암호파일 내용 읽기/DPAPI 복호화/자동 암호 추측/기본값 시도 금지. 안전한 입력 경로가 불가능하면 `SECURE_PASSWORD_INPUT_NEEDED`로 STOP.
3. 공개 cert를 실제 설치본 `CF3129…971D115B`와 **정확히 전체 SHA-256** 비교한다. `E7E31A…C4885E0`와 같으면 이 파일은 확인한 공개 **upload cert** 후보로 분류하되 Flip5 직접 업데이트용 **동일 signer 불일치**로 판정한다. 인증서 조회 성공이 개인키 복호화/서명 성공이라는 뜻은 아니다.
4. **실제 설치본 cert와 정확히 같을 때에만** 동일 P12 내부의 올바른 PrivateKeyEntry 존재/사용 가능 여부를, 키 본문·암호·alias 원문·서명 결과 원시값을 외부 출력하지 않는 로컬 안전 경로로 검증한다. 실제 키 사용을 검증할 보안 경로가 없다면 `PRIVATE_KEY_USE_UNPROVEN`으로 STOP. 인증서만 같거나 무암호 metadata만으로 설치 GO 선언 금지. 다른 키/새 키를 임의로 시험하지 않는다.
5. cert 일치·실제 사용 가능성이 모두 입증된 경우에만 [기존 Flip5 QA 지시서](../tasks/RELEASE-004-ALPHA87-FLIP5-SIGNER-QA.md)의 **버전·앱 데이터 복구 가능성/migration·오프라인 차단** 관문을 이어서 진행한다. 이들 관문이 입증되지 않으면 **재서명/설치0**으로 STOP. 이 단계는 앱88 빌드나 기존 Play 배포 기능을 허용하지 않는다. 기존 앱 삭제·`pm clear`·downgrade·원본 QA APK/APKS 덮어쓰기 금지.
6. **불일치 시** 원인과 공개 cert 지문만 보고하고 종료. Google Play가 재서명한 설치본일 가능성은 설명할 수 있지만 설치 출처·Google 보유 키를 확인 없이 확정하지 않는다. 다음 대안으로 Play 내부 테스트 경로를 *제안*할 수 있으나 **실제 Play 업로드/트랙 변경/키 재설정/새 키 생성0**. 동일한 무암호 PKCS12 조사와 다른 후보 대량 탐색을 반복하지 않는다.
7. `coordination/reports/RELEASE-004-ALPHA87-P12-SIGNER-CHECK-RESULT.md`와 CURRENT만 일반 commit/push, remote SHA 대조 후 **REVIEW로 STOP**. 결과는 cert 일치 여부, 실사용 검증 단계, 데이터/서명/설치/기기 작업 실제 횟수, key/개인정보 비노출, 기존 승인 소진을 명확히 한다. 절대경로·비밀번호·키/비밀번호파일 본문/alias/기기 serial·원시 로그는 Git/채팅 금지.

## 불변 관문

Flip5 이외 기기 접근0, 기존 앱/로컬 DB/음성 보존. Windows 새 QA 계정/AVD 생성·첫 부팅0/1 미소진. 앱88 소스 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, server `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` 불변. 88 AAB 서명0/1·Gradle probe0/1·Track B backup/restore 각0/1, TASK-026/028 HOLD, `AAB_READY=false`, `PRODUCTION_NO_GO`, 실제 결제·유료 AI·Firebase/Render 운영·Play 업로드 금지.
