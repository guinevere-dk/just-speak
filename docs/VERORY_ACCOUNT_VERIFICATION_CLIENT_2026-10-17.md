# VERORY 별도 서버 연결 전용 v36 후보 — 2026-10-17

## 실제 무료3회·재실행 영속성·RTDN 수신 검증 완료 — 2026-10-17 21:08 KST

사용자가 최초 이용 안내/연령 선택/동의하고 연결을 직접 완료했다. 동의 직후 앱에 일반 연결 오류가1회 표시됐으나 서버 read-only 확인에서 서비스 동의1/연령선언1이 정상 저장돼 있었다. 저장된 receipt의 형식/정책·서비스 version2는 유효했고 폰/서버 초 단위 시간이 일치했다. 정확한 최초 오류 원인은 미확정이며 네트워크/시계 오류로 단정하지 않는다. 재동의 없이 상태 조회를1회 다시 실행하자 연결이 성공했고 프로필에 실제 Free/AI답변3/3회 남음이 표시됐다.

상태 새로고침 후 동일3/3을 확인했다. VERORY만 force-stop→cold launch한 뒤 일반4탭·기존 SDK 로그인 유지와 재동의 없는 재연결 성공을 확인했다. 검증용 빌드는 재실행 시 자동 연결하지 않으므로 재연결 전 카드가 미확인이고 명시적 연결 후3/3이 돌아오는 실제 동작이다. 서버는 계정1/동의1/연령선언1/무료원장계정1/무료기간1/total3/available3이며 갱신시각2026-11-17 20:58:09.099 KST가 동일하게 유지됐다. 재실행 후에도 설치 검증행1개/동일 설치해시/version36/허용된 active session1을 확인했다. 로그아웃·실제 AI 차감·미래 월 갱신·실제 유료33회 지급을 이번 실검증으로 확대하지 않는다.

기존 Pub/Sub push 구독을 읽기 전용으로 재조회해 ACTIVE/기존topic/새 검증서버endpoint와audience/기존OIDC주체/ack30초 일치를 확인했다. Play Console의 com.justspeak.app 수익 창출 설정에서 RTDN OFF/빈topic인 기존 상태를 확인한 뒤, 승인된 projects/verory/topics/verory-play-rtdn과 '정기 결제, 무효화된 구매만 해당'으로 설정했다. Flip5 앱 프로세스 부재를 확인한 상태에서 테스트 알림 버튼을 정확히1회 눌렀고 설정 저장을 실행했다. 성공 toast를 놓쳐 그 자체를 근거로 삼지 않았다. 재접속한 Console에서 체크/topic/선택radio가 유지됨을 실제 확인했다.

Cloud Monitoring의 해당push구독 push_request_count는 전 기준15분0건, 테스트 후2026-10-17 12:04~12:05 UTC(21:04~21:05 KST)에 response_code=ack_204/response_class=ack/int64Value1인 시계열1개였다. 실제 앱종료 상태의 HTTPS204 ACK와 서버의 엄격한 OIDC·body·subscription·package 검증 경로 완료를 확인했다. 추가 테스트 전송0회다. 최종 서버 원장은 테스트 전후 같은 무료기간/3/3,계정1,작업0,구매0,upstream0으로 유지됐다. 폰은 다시 열어 재연결하고 Free3/3 프로필로 돌려놓았다.

Console 재조회 중 ERR_CONNECTION_CLOSED와 오류 data URL 제어 제한이1차 발생했다. 같은 기존 브라우저에서 정상 HTTPS Console 주소로만 새 탭을 열어 저장 유지 확인을 완료했고 보안 경고/URL 제한을 해제하거나 세션을 옮기지 않았다. 오류 탭 닫기는 정책 제한으로 보류했다. 정상 탭만 후속 화면으로 남긴다. 폰 카드 캡처는 PNG 수신 실패로 저장하지 않았으며 실제 카드 표시는 개인정보를 제외한 UI계층과 서버 원장으로 기록했다. Console RTDN 증거 이미지는 계정상단/라이선스키 영역을 제외해 저장·확인했다.

남은 개선: 최초 동의 저장 뒤 일반 오류로 표시된1회 실패의 원인/안전한 상태복구 UX, 일반 출시판의 자동 연결/조회 UX. 남은 실제 출시 검증은 별도 승인된 판매·라이선스 구매/갱신·만료와 실제AI/개인자료 처리 운영이다. 이번에는 상품 monthly-33 월12900원 초안/판매 비활성, 기존 LIVE/내부v36/키/IAM을 유지했고 실제 결제·환불·AI호출·자료복원0회다. 앱/서버 소스를 수정하지 않아 전체 합성검사/빌드/Play게시를 반복하지 않았다.

근거 .local-beta/verification-client-20261017의 free-allowance-verification-summary.json, allowance-first-actual.json, allowance-after-restart-actual.json, allowance-after-rtdn-actual.json, rtdn-test-status.json, rtdn-metrics-before.json, rtdn-metrics-after.json, rtdn-console-saved.png. 비밀값/계정주소/기록원문/음성은 포함하지 않는다.

## 본인 계정·Flip5 등록 및 billing-only 실제 연결 완료 — 2026-10-17 20:50 KST

사용자가 직전 거부 사유를 포함한 구체적 서버 설정·재배포 범위를 명시 승인했다. 승인 후16개 환경변수를 replace=false로 병합 저장했고 성공했다. 이 작업이 배포 dep-db9m1pmq1p3s738or1r0를 자동으로 시작해 중복 trigger는 실행하지 않았다. 동일 commit ccb194d91ac304ffd0c61f899aa83b5e090f31ce의 배포가20:50:44 KST live 완료됐다. 기존 LIVE는 수정하지 않았다.

실제 새 인스턴스에서 readAccountVerificationConfig를 검사해 billing-only/본인 계정1개/Flip5설치1개/staged secrets/AI mock·실행0·키없음/신고OFF를 확인했다. 기존 Auth·Publisher·구독키의 inode24/25/26,0600,런타임소유/단일링크/정규파일 상태가 유지됐다. 건강·준비 검사200, 계정challenge GET405(POST 전용), 인증 없는billing/status401, AI transcribe404다. 구독 판매/키/IAM 변경은0건이다. 테스트 구매 토큰 허용은 설정됐지만 실제/테스트 구매·환불을 실행하지 않았다.

Flip5 기존 로그인 상태에서 프로필→구독하기(안내만)→계정 서비스 연결을 실행했다. 실제 Firebase 사용자 검증·허용목록·Play 설치 증명을 통과해 최초 서비스 이용 안내/연령대 화면으로 이동했다. 서버 read-only 검사에서도 account1/active session1, 모든 계정·설치가 승인 해시와 일치했다. 원문 이메일/UID/JWT/credential은 출력하지 않았다. 동의 전 스냅샷은 service consent0/연령선언0/무료원장0/구매0/AI작업0/upstream0이다.

사용자에게 휴대폰에서 이용 안내를 읽고 본인 연령대를 직접 선택한 뒤 '이용 안내를 확인했어요'→'동의하고 연결'을 누르도록 요청했다. 연령을 임의 선택하거나 최초 동의를 대행하지 않았다. 동의 후 무료3/3 표시·새로고침/재시작 영속성·RTDN 테스트1회는 아직 확인 전이다. 폰 앱 삭제/재설치/초기화/복원·외부 녹음 업로드·결제·유료AI는0회다. 추가 Play 빌드/게시 없이 이미 설치된v36을 사용했다.

근거 .local-beta/verification-client-20261017의 billing-runtime-actual.json 및 갱신된 flip5-registration-readiness.json. 이전 '승인 거부/설정 미적용' 기록은 이번 명시 승인과 실제 성공으로 해소됐고, 최초 이용 안내는 사용자 입력 대기다. 소스 변경이 없어 전체 합성 검사/빌드는 반복하지 않았다.

## Flip5 v36 설치·실제 등록 코드 준비 완료 — 2026-10-17 20:42 KST

사용자가 Play 업데이트 및 일반 화면 준비를 확인했다. Flip5는 versionCode36/Play 출처이며 최초 설치 시각2026-10-15 07:02:15를 유지했다. 인증 입력 화면을 수집하지 않고 정적 메뉴만 골라 프로필→설정→출시 전 연결 확인→계정·기기 등록 정보 준비를 실행했다. 기존 로그인 유지, 등록용64자 해시2개 생성 및 성공 문구를 실제 확인했다. 사용자 원문/이메일/UID/JWT/credential/음성은 출력·파일 저장하지 않았다.

새 Render 서버의 gateway.sqlite를 read-only로 열어 기기 확인 코드와 설치 session_id의 해시가 정확히 일치하는 행1개를 확인했다. version36/package/Play 앱 서명 일치, 미철회/미만료, verified_at2026-10-17T11:42:19.291Z였다. 이는 실제 strict Play 증명 성공이다. 앱의 기존 SDK token refresh는 통과했으나 서버의 Firebase 사용자 토큰 검증/동의/무료 원장은 billing-only 전환 전이라 아직 미실행이다.

본인 계정1개/Flip5설치1개와 기존 private 자격 파일을 사용한 billing-only 제안 설정 검사는 실제 호스트에서 PASS했다. 다만 merge 환경변수 저장이 자동 승인 검토에서 거부됐다. 검토 이유는 billing-only 전환과 테스트 구매 토큰 허용 설정에 대한 명시 승인 부재였다. 거부된 변경을 Dashboard나 Shell로 우회하지 않았다. 설정 저장/신규 배포/허용목록 적용은0건이며 기존 서버는 bootstrap을 유지한다. 실제 구매·환불·유료 AI·판매 활성화는 제안에도 포함하지 않는다. 해당16개 설정 병합 및 같은 서버 코드 재배포에 대한 구체적인 승인 질문을 남겼다.

새 앱 빌드/Play 배포 반복, 원본 데이터 삭제/복원, 키·IAM 변경은 하지 않았다. 서버 bootstrap dep-db9kc68m7kps73dnkc4g/commit ccb194d91ac304ffd0c61f899aa83b5e090f31ce, 기존 LIVE와 월12900원 monthly-33 초안 유지. 근거 .local-beta/verification-client-20261017/flip5-registration-readiness.json. 전체 검사는 소스 변경이 없어 반복하지 않았다.

## v36 내부 테스트 실제 출시 완료 — 2026-10-17 20:15 KST

사용자가 최종 v36 내부 테스트 출시와 Flip5 데이터 유지 Play 업데이트를 명시 승인했다. 기존 빈 초안 release15에 최종 AAB(SHA256 5726c960cde256177a6a0394b017334d302878c414d7df2f6067ff04bbf786ee, 25,996,951bytes)를 업로드했고 Console에서 versionCode36/기존 versionName/arm64-v8a를 확인했다. 차단 오류 없이 가독화 파일 미첨부 경고1개가 있었다. 표시된 모든 폼 팩터에서 지원 기기 추가/제외0이었다. 기존 테스터/국가 설정을 수정하지 않았다.

저장 및 출시와 내부 테스트 게시 확인을 완료했다. Console은 트랙 활성/최신 출시36/내부 테스터에게 제공됨/게시일10월17일 오후8:14/검토되지 않음으로 표시했다. 제출 수락만으로 제공 완료를 판단하지 않았다. 기존 선택된 '개발자만' 목록2명은 checked, 별도 '테스터' 목록6명은 unchecked임을 읽기 전용으로 확인했다. 참여 링크 https://play.google.com/apps/internaltest/4700984984265510346 유지. 프로덕션/구독 판매/서버 배포/RTDN 변경은 없었다.

Flip5의 패키지 메타데이터만 조회했다. SM-F731N/com.justspeak.app/versionCode34/Play 출처(com.android.vending), 최초 설치2026-10-15 07:02:15/최근 업데이트2026-10-16 22:02:02다. 인증 입력 종료 및 Play 상세 화면 준비를 요청했고 아직 사용자 응답 전이므로 화면/계층을 수집하지 않았다. Play 업데이트는 미실행이며 v36 설치/실제 SDK/엄격한 설치 증명/허용목록 등록/billing-only/RTDN 수신은 남아 있다. 데이터 삭제/재설치/초기화/복원/결제/유료 AI0회.

근거 .local-beta/verification-client-20261017/play-v36-release-status.json 및 play-v36-released.png. 게시 결과와 실제 휴대폰 설치 결과를 구분한다. 아래 후보 준비 기록은 출시 전 시점의 이력이다.

로컬 서명 후보의 준비와 검증까지 완료했다. Play 업로드/출시와 Flip5 업데이트, 실제 SDK/설치 증명 및 서버 허용목록 등록은 미실행이다. 이전 서버 구축 승인에서 새 Play 배포가 제외되어, 검증된 후보를 준비한 뒤 이 배포 단계만 추가 승인받는다. 기존 LIVE/원본 자료/구독 판매/AI는 변경하지 않았다.

## 구현

- 별도 네이티브 opt-in은 internalPlayRelease + 기존 canary + transfer workspace + Google/vault 설정이 모두 맞을 때만 활성이다. 기본 Debug/Release/devLocal에는 활성화되지 않는다. 기존 운영 연결 경로는 그대로 남기고 새 빌드만 https://just-speak-account-verification.onrender.com을 선택한다.
- 새 설치 ID는 별도 앱 전용 SharedPreferences namespace에 보관한다. 기존 운영 설치 ID/토큰은 읽거나 저장/삭제하지 않는다. 새 서버의 엄격한 Play challenge/Integrity verify 성공으로 받은 credential은 메모리에만 보관한다. 서버는 재검증 후 같은 설치 session_id를 유지하므로 재시작 뒤 등록 해시가 바뀌지 않는 계약이다. 이는 실제 Flip5에서 아직 확인하지 않았다.
- 기존 SDK 세션을 갱신·동일 계정인지 재확인하고, SHA-256(JSON.stringify([issuer, uid])) 및 엄격한 설치 session_id의 SHA-256만 표시한다. 계정 전환·로그아웃·화면 종료 중 완료된 이전 결과는 폐기한다. 이메일/UID/ID token/설치 credential/녹음은 등록 결과로 표시·저장하지 않는다. 이 코드는 등록 참고용이며 서버의 서명/issuer/audience/revocation/설치 증명 검사를 대체하지 않는다.
- 프로필 → 오른쪽 위 설정 → ‘출시 전 연결 확인’ → ‘계정·기기 등록 정보 준비’. 로그인한 계정과 Play 설치가 준비되어야 두 확인 코드가 나온다. 자동 네트워크/등록은 하지 않는다. 서버에 승인된 해시(본인 계정 최대2, Flip5 설치1)를 등록한 다음 프로필의 기존 연결 동작으로 실제 서비스/횟수를 검증한다.
- 일반/기존 staging 경로의 canary AI 차단은 유지한다. 새 빌드에서는 이전 LIVE 전용 내부 설치 helper의 직접 호출도 차단한다. 새 경로는 설치 증명만 허용하며 AI/checkout/구매 복원/개인자료 업로드를 열지 않는다. 기존 노트·녹음·백업·4탭 흐름은 바꾸지 않았다.

## 실제 후보 검사

com.justspeak.app / versionCode36, upload certificate E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0, debuggable=false, allowBackup=false, arm64-v8a. SHA256 5726c960cde256177a6a0394b017334d302878c414d7df2f6067ff04bbf786ee, 25,996,951bytes. 포함된 로컬 소스174개의 Metro 원문을 현재 파일과 대조했고, 실제 AAB bundle과 생성 bundle 바이트 일치 및 네이티브 등록/별도 설치 메서드·compiled opt-in3개를 확인했다. 고정한12개 주요 소스 해시도 빌드 전후 동일하다. 서버 소스와 sqlite/backup/서버키 파일은 포함되지 않았다. 기본 HEAD만으로 이 dirty 소스 전체를 식별하지 않는다.

파일: .local-beta/verification-client-20261017/candidate-v36/VERORY_v36_account_verification.aab. 중간 산출물은 superseded-build에 표시해 구분했으며 이 최종 SHA 파일만 후보로 사용한다. 기존 Android 출력 파일도 before-build에 보존했다.

타입 검사 PASS. 전체186 suites/2096 PASS/의도된 제외2/실패0. 전체 검사 뒤 추가한 PowerShell stderr 처리와 새 빌드의 legacy LIVE proof 차단은 최종6 suites/36 PASS로 검증했다. Expo 의존성 check는 변경 없음, offline 신뢰도 경고가 있었다. 실제 Android 네이티브 컴파일·Metro/Hermes·AAB signing/JAR signature·package/version 검사도 성공했다. 전체 합성 결과를 실제 SDK/Play 설치 검증으로 보고하지 않는다.

Console을 읽기만 했다. 기존 개발자 계정/com.justspeak.app의 전체 업로드15개(versionCode34,33,32,24~13 중 실제 목록)를 확인했고 최고34, 내부 제공34, 별도 기존 임시 버전이 있다.35는 기존 로컬 후보이며 업로드되지 않았다.36은 미사용이다. 기존 임시 버전이나 테스터/국가를 변경하지 않았다. 이후 배포 시 기존 임시 버전의 실제 범위를 다시 확인하고 같은 최종 AAB만 사용한다.

## 빌드 복구 및 입력 보존

기존 Windows PowerShell5는 native stderr를 Stop 예외로 취급해 로그 수집 전 중단했다. Gradle 구간만 두 스트림을 수집하고 실제 종료 코드로 판정한 뒤 암호를 가리도록 수정했고 가짜 stderr/서명 입력으로 가림 회귀를 검증했다. 그 뒤 내부 Google 빌드에 예전 이메일 전용 v27 설정을 선택했던 것을 확인하고 이미 승인된 v28 Google 설정으로 바로잡았다. v27과 v28 모두 verory/com.justspeak.app이지만 Google web client 존재가 각각 false/true다. 기존 C:/Temp/verory-approved-google-v28/google-services.json과 C:/Temp/verory-internal-play-transfer-native 캐시를 재사용했다. 설정/개인 키/암호 값은 출력하지 않았고 새 설정·키·권한은 만들지 않았다.

## 승인 후 순서

1. 이 최종 v36을 기존 내부 테스트에 올려 제공 상태까지 확인한다. 기존 테스터·국가를 유지한다. 프로덕션/구독 판매는 제외한다.
2. Flip5에서 Play 업데이트로 데이터를 보존한다. 삭제/재설치/초기화/실제 복원은 하지 않는다. 인증 입력은 사용자가 직접 하고, 입력을 닫았다고 알리기 전 화면 수집을 하지 않는다.
3. 등록 화면의 두 해시만 확인해 승인된 본인 SDK 계정/Flip5 허용목록을 등록한다. 실제 SDK와 strict Integrity 결과를 확인한 뒤 billing-only로 전환한다.
4. 실제 동의·무료 월3/유료 총33 표시와 OIDC RTDN 테스트 알림1회를 검증한다. 실제/테스트 구매, 유료 AI 호출, 새 키/권한, 원본 자료 업로드는 제외한다.

근거 .local-beta/verification-client-20261017의 summary.json, candidate-source-verification.json, final-source-freeze.json, full-tests.json, final-safety-tests.json, wrapper-tests.json 및 가려진 빌드 로그. writable artifacts에는 비밀값 없는 요약과 후보 식별 정보만 복사했다.
