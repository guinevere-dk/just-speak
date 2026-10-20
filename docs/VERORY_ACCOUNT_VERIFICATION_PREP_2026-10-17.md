# VERORY 계정·구독 검증 서버 준비 — 2026-10-17

## 실제 무료3회·재실행 영속성·RTDN 수신 검증 완료 — 2026-10-17 21:08 KST

사용자가 최초 이용 안내/연령 선택/동의하고 연결을 직접 완료했다. 동의 직후 앱에 일반 연결 오류가1회 표시됐으나 서버 read-only 확인에서 서비스 동의1/연령선언1이 정상 저장돼 있었다. 저장된 receipt의 형식/정책·서비스 version2는 유효했고 폰/서버 초 단위 시간이 일치했다. 정확한 최초 오류 원인은 미확정이며 네트워크/시계 오류로 단정하지 않는다. 재동의 없이 상태 조회를1회 다시 실행하자 연결이 성공했고 프로필에 실제 Free/AI답변3/3회 남음이 표시됐다.

상태 새로고침 후 동일3/3을 확인했다. VERORY만 force-stop→cold launch한 뒤 일반4탭·기존 SDK 로그인 유지와 재동의 없는 재연결 성공을 확인했다. 검증용 빌드는 재실행 시 자동 연결하지 않으므로 재연결 전 카드가 미확인이고 명시적 연결 후3/3이 돌아오는 실제 동작이다. 서버는 계정1/동의1/연령선언1/무료원장계정1/무료기간1/total3/available3이며 갱신시각2026-11-17 20:58:09.099 KST가 동일하게 유지됐다. 재실행 후에도 설치 검증행1개/동일 설치해시/version36/허용된 active session1을 확인했다. 로그아웃·실제 AI 차감·미래 월 갱신·실제 유료33회 지급을 이번 실검증으로 확대하지 않는다.

기존 Pub/Sub push 구독을 읽기 전용으로 재조회해 ACTIVE/기존topic/새 검증서버endpoint와audience/기존OIDC주체/ack30초 일치를 확인했다. Play Console의 com.justspeak.app 수익 창출 설정에서 RTDN OFF/빈topic인 기존 상태를 확인한 뒤, 승인된 projects/verory/topics/verory-play-rtdn과 '정기 결제, 무효화된 구매만 해당'으로 설정했다. Flip5 앱 프로세스 부재를 확인한 상태에서 테스트 알림 버튼을 정확히1회 눌렀고 설정 저장을 실행했다. 성공 toast를 놓쳐 그 자체를 근거로 삼지 않았다. 재접속한 Console에서 체크/topic/선택radio가 유지됨을 실제 확인했다.

Cloud Monitoring의 해당push구독 push_request_count는 전 기준15분0건, 테스트 후2026-10-17 12:04~12:05 UTC(21:04~21:05 KST)에 response_code=ack_204/response_class=ack/int64Value1인 시계열1개였다. 실제 앱종료 상태의 HTTPS204 ACK와 서버의 엄격한 OIDC·body·subscription·package 검증 경로 완료를 확인했다. 추가 테스트 전송0회다. 최종 서버 원장은 테스트 전후 같은 무료기간/3/3,계정1,작업0,구매0,upstream0으로 유지됐다. 폰은 다시 열어 재연결하고 Free3/3 프로필로 돌려놓았다.

Console 재조회 중 ERR_CONNECTION_CLOSED와 오류 data URL 제어 제한이1차 발생했다. 같은 기존 브라우저에서 정상 HTTPS Console 주소로만 새 탭을 열어 저장 유지 확인을 완료했고 보안 경고/URL 제한을 해제하거나 세션을 옮기지 않았다. 오류 탭 닫기는 정책 제한으로 보류했다. 정상 탭만 후속 화면으로 남긴다. 폰 카드 캡처는 PNG 수신 실패로 저장하지 않았으며 실제 카드 표시는 개인정보를 제외한 UI계층과 서버 원장으로 기록했다. Console RTDN 증거 이미지는 계정상단/라이선스키 영역을 제외해 저장·확인했다.

남은 개선: 최초 동의 저장 뒤 일반 오류로 표시된1회 실패의 원인/안전한 상태복구 UX, 일반 출시판의 자동 연결/조회 UX. 남은 실제 출시 검증은 별도 승인된 판매·라이선스 구매/갱신·만료와 실제AI/개인자료 처리 운영이다. 이번에는 상품 monthly-33 월12900원 초안/판매 비활성, 기존 LIVE/내부v36/키/IAM을 유지했고 실제 결제·환불·AI호출·자료복원0회다. 앱/서버 소스를 수정하지 않아 전체 합성검사/빌드/Play게시를 반복하지 않았다.

근거 .local-beta/verification-client-20261017의 free-allowance-verification-summary.json, allowance-first-actual.json, allowance-after-restart-actual.json, allowance-after-rtdn-actual.json, rtdn-test-status.json, rtdn-metrics-before.json, rtdn-metrics-after.json, rtdn-console-saved.png. 비밀값/계정주소/기록원문/음성은 포함하지 않는다.

## 기존 세 자격 파일 실제 배치·서버 조회·재시작 검증 — 2026-10-17 18:57 KST

사용자가 Publisher JSON과 기존 구독키를 직접 입력·Save only 완료했다. UI에서는 파일 이름3개와 readOnly 상태만 조회했고 내용/clipboard/Show secret은 읽지 않았다. 새 검증 서버의 동일 commit ccb194d91ac304ffd0c61f899aa83b5e090f31ce로 dep-db9kajijnfac73ck99a0를 배포해18:52:50 KST 실제 live를 확인했다. 기존 LIVE는 변경하지 않았다.

실제 Render Linux에서 게시된 배치 함수만 명시적으로 사전 실행했다. 함수 호출의 검사 설정을 billing-only로 전달했으나 서비스 환경변수·실행 listener는 bootstrap 그대로이며 외부 인증/결제/RTDN 경로를 열지 않았다. root 소유 읽기 전용 projection·파일 권한·정확한 주체/4계정 분리·암호화키 형식·기존 값 보존 검사를 모두 통과했다. 전용 폴더0700, 세 실제 파일0600/런타임 소유/단일 링크/비 symlink다. 즉시 재실행에서도 같은 파일 inode를 유지했다. 새 키/새 권한은0건이다.

새 Render 서버 내부에서 기존 Firebase/Integrity 서비스 자격 각각의 OAuth token 발급이 성공했다. 토큰/JSON/개인 키 원문은 반환하거나 저장하지 않았다. 이는 사용자 Firebase SDK 로그인이나 실제 Integrity decode·LICENSED/기기 판정을 수행한 결과가 아니다. 새 서버의 private Publisher 파일을 사용한 실제 Android Publisher GET은18:54:01 KST READ_OK, com.justspeak.app/verory_monthly_33/monthly-33/P1M/대한민국만/KRW12900/nanos0/DRAFT였다. 상품 활성화·주문·구매·환불 API는 실행하지 않았다.

키 영속성을 확인하려고 같은 코드로 dep-db9kc68m7kps73dnkc4g를 한 번 더 재시작했고18:56:16 KST live 완료를 확인했다.18:57:05 KST 새 인스턴스에서 배치 함수를 호출하기 전에 세 기존 파일 inode24/25/26이 먼저 존재함을 확인하고, 재검사 뒤에도 모두 동일하게 유지됐다. Auth2352bytes/Publisher2350bytes/구독키65bytes이며 전부0600이다. gateway.sqlite도 inode14·188416bytes·0600으로 유지됐다. 구독키의 저장된 텍스트 길이는 LF 기준65bytes이며 원문/키 바이트는 기록하지 않았다. /health·/readiness200, account/billing/RTDN/AI 경로404 bootstrap 차단을 확인했다.

남은 실제 검증은 새 origin을 선택하는 별도 connection-only 클라이언트 준비, 본인 기존 SDK 계정 최대2/Flip5 설치1의 허용 해시 등록, 엄격한 Play 설치 증명, billing-only 전환, RTDN Console 설정과 승인된 테스트 알림1회의 OIDC 수신이다. 현재 클라이언트 canary는 기존 LIVE origin만 선택하며 새 서버를 아직 선택하지 않는다. createStagingPlayAccess는 메모리 전용으로 존재하지만 canary의 AI 차단 guard를 그대로 적용하므로 설치 bootstrap 경로 준비가 별도로 필요하다. 현재 앱이 새 검증 서버에 연결됐다고 보고하지 않는다. 기존 LIVE 자격/토큰을 새 서버로 복사해 설치 증명을 대신하지 않는다. 새 내부 Play 배포·폰 업데이트는 아직 실행하지 않았고 이번 서버 구축 승인에서 제외된 범위다.

이번에는 서버/앱 소스·의존성을 바꾸지 않아 합성 전체 검사를 반복하지 않았다. 직전26 suites/274 PASS와 이번 실제 호스트 결과를 구분한다. 기존 branch/HEAD·194개 변경 항목을 보존했다. 기존 LIVE 최신 dep-db6bvdajnfac73d753o0/commit2c7e5c970cdf95a587178ed988dee1d6b2ada609 유지, 판매 초안·휴대폰·원본/백업·복원·구매·AI·UX 수집 변경0건, Play RTDN 테스트 알림 발송0회다. 사용자에게 재입력할 기존 키 파일은 없다. 입력 화면 탭은 하나만 남긴 상태를 유지한다.

Windows 파일 위치 정정: 일반 AppData 경로는 패키지 앱 리다이렉션을 받아 실제 탐색기 경로와 달랐다. 파일 핸들의 최종 경로로 C:\Users\Guiny\AppData\Local\Packages\OpenAI.Codex_2p2nqsd0c76g0\LocalCache\Local\VERORY\account-verification-20261017를 확인하고 탐색기에 실제 두 파일 이름이 표시됨을 확인했다. 파일 이동/추가 복사/재생성은 하지 않았다. 기존 사용자 입력을 반복 요청하지 않는다.

근거 .local-beta/credential-host-verification-20261017의 private-files-before-restart.json, private-files-after-restart.json, publisher-readonly.json, http-after-restart.json, remaining-client-boundary.json, summary.json 및 writable artifacts의 windows-file-location-correction.json. 모든 근거는 경로/건수/크기/참 여부와 상태만 포함한다.

## Render Secret File 호환성 수정·별도 서버 반영 — 2026-10-17 18:06 KST

사용자가 기존 인증 파일을 직접 입력하고 Save only를 완료한 뒤 계속 진행하도록 했다. 같은 commit 재배포에서 Firebase 전용 주체/프로젝트·Integrity와 분리됨을 서버 내부 참 여부만으로 확인했다. 비밀값은 열거나 출력하지 않았다. Render 실제 관리 파일은 root 소유0640·버전 디렉터리0755·/etc/secrets 루트0777·커널 읽기 전용(ro) tmpfs mount이며, 최초의 일반 private-file 검사와 호환되지 않았다.

기존 보안 검사를 유지하는 opt-in 배치 어댑터를 추가했다. billing-only/Render에서만 /proc/self/mountinfo의 정확한 읽기 전용 mount·중첩 mount 없음·root 소유의 지정 버전 경로·단일 실제 파일·권한/크기·inode 변화·4주체 분리를 검사한 뒤 서비스 소유0700 폴더/0600 파일에 배치한다. 기존 키는 동일 바이트일 때만 재사용하며 다른 값/위험 권한이면 중단하고 덮어쓰기·자동 chmod·키 교체를 하지 않는다. 원본 관리 파일은 변경하지 않는다. 임시 파일 정리와 충돌 시 이번 시도에서 생성한 파일만 회수한다. Windows 테스트 환경의 O_NOFOLLOW 부재는 가상 파일시스템 전용 주입으로 해결했고 실제 환경에서 NOFOLLOW 미지원 시에는 계속 실패한다. 실제 ro mount 확인 전까지 단순 0777 예외는 허용하지 않는다.

타입 검사 PASS, 최종 직접 안전성40 PASS, 서버·구독·횟수 회귀26 suites/274 PASS. 초기 테스트 실패와 1차 회귀270 PASS도 별도 근거에 보존했다. 테스트 외부 응답은 합성이며 실제 유료 AI/구매를 실행하지 않았다. 새 산출물 b723c4399ca6b0f34cbd36b53da3f4090d6309b94ff8121f844ddfdf323ad1f8의114파일·모든 소스/파일 해시를 검증했다. 이전 산출물 대비 runtime/config/새 배치 helper/배포 예시·README만 변경됐고 dependency lock과 앱 코드는 동일하다.

기존 private 배포 branch에 commit ccb194d91ac304ffd0c61f899aa83b5e090f31ce로 게시하고 Git tree 바이트·원격 ref·기존 LIVE branch 보존을 검증했다. 새 검증 서버 srv-db9j7ndg1s2s738ts8mg만 고정 commit 빌드값을 갱신해 dep-db9jkpmq1p3s738gjoig를 배포했다.18:06:24 KST 실제 live, Node24.21.0 artifact_runtime_ok와 bootstrap listening 확인. /health·/readiness200, account/billing/AI 경로404. 실제 호스트 artifact 해시가 일치하고 staging은 OFF, 허용목록은 빈 상태다. gateway.sqlite는 inode14·188416bytes·600으로 재시작 전후 동일하게 유지됐다. 이는 사용자 기록 복원이나 실제 SDK·구독·RTDN 성공을 의미하지 않는다.

현재 실제 private 키 배치 자체는 아직 실행하지 않았다. 기존 사용자 입력 Auth 파일은 보존했고, 새 서버 Secret Files에 verory-publisher.json/verory-subscription.hex의 빈 입력 행을 준비했다. 사용자가 기존 로컬 두 파일 내용을 직접 넣고 Done 후 Save only해야 한다. 새 키 생성은0건이다. 이후 승인 SDK 최대2/Flip5 설치1 등록과 billing-only 전환·실제 인증/Integrity/OIDC 수신 검증이 남는다. Play 테스트 알림 발송0회, monthly-33 DRAFT 유지, 실제/테스트 구매·AI·기기·백업/복원·기존 LIVE 변경0건이다. 기존 LIVE 최신 배포 dep-db6bvdajnfac73d753o0/commit2c7e5c970cdf95a587178ed988dee1d6b2ada609를 재조회해 보존을 확인했다.

근거 .local-beta/auth-file-preflight-20261017의 host-projection.json, candidate.json, publication.json, staging-tests.json, server-regression-final.json, http-after.json, summary.json. 사용자 입력 중 화면/입력값 조회는 중지한다.

## 별도 검증 서버 실제 bootstrap 배포 — 2026-10-17 17:38 KST

사용자가 기존 Integrity JSON을 직접 입력했다고 알렸다. 비밀값은 읽지 않고 공개 필드·고정 commit·리전/요금제·1GB 디스크·자동배포Off를 확인했고, 기존 중복 서버가 없음을 조회한 뒤 생성/최초 배포를1회 제출했다. 처음 요금제 접근성 이름 조회는 제출 전 실패했고 공개 radio 텍스트·선택 상태 확인으로 해소했다. 반복 제출하지 않았다.

실제 새 서버 just-speak-account-verification / srv-db9j7ndg1s2s738ts8mg, origin https://just-speak-account-verification.onrender.com . 배포 dep-db9j7o5g1s2s738tsba0은 commit3d3a4169969276121a204e2a50673b907f9c71ee로17:38:23 KST live 완료했다. Singapore/0.5c-512mb/인스턴스1/1GB /var/data, 자동배포·preview OFF를 실제 재조회했다. Linux Node24.21.0의 manifest·native SQLite runtime probe artifact_runtime_ok 및 bootstrap listening 로그를 확인했다. 실제 health/readiness200이며 account/service/status, billing/status, generate-answer는404로 차단된 초기 단계다. 초기 JSON 로딩/서버 시작 성공을 실제 Google Integrity decode·Firebase 로그인·구독 검증 성공으로 취급하지 않는다.

확정된 새 origin으로 projects/verory/subscriptions/verory-play-rtdn-push를 생성하고 ACTIVE/주제/endpoint/audience/OIDC 전용 계정을 재조회했다. ack30초, retention7일, retry10~600초, inactivity expiration없음이다. Play Console RTDN 활성/테스트 알림0회이며 end-to-end OIDC 수신 미검증이다. bootstrap에서 RTDN 경로는 아직 열리지 않으므로 billing-only 준비 전 알림을 보내지 않는다.

기존 LIVE 최신 배포 dep-db6bvdajnfac73d753o0 / commit2c7e5c970cdf95a587178ed988dee1d6b2ada609가 그대로임을 재조회했다. 상품·Play 출시·AI·구매·휴대폰·복원 변경0건, 새 auth/Integrity 키0개다. 원본 작업 branch/HEAD와192개 변경 항목을 보존했다.

다음 사용자 입력은 새 서버 Environment의 준비된 빈 Secret file 창에 기존 LIVE의 verory-auth-verifier.json 내용을 직접 넣고 Done→Save only 하는 단계다. 파일 내용은 열거나 복사·기록하지 않았고 실제 파일 주체/용도도 이름만으로 확정하지 않는다. 이후 private 호스트 권한·정확한 Firebase 주체/4계정 분리·기존 Publisher/구독키를 검증하고, SDK 최대2/Flip5 설치1 허용목록을 등록한 후 billing-only로 전환한다. 파일 권한·영속 재시작·실제 SDK/Integrity/RTDN 검사와 구매는 미확인 또는 제외 상태로 남긴다. 입력 중 UI 조회를 중지한다.

근거 .local-beta/bootstrap-deploy-20261017의 render-verification.json, http.json, push-create.json, push-verify.json, summary.json. 앱/서버 소스·의존성을 바꾸지 않아 전체 테스트/빌드는 반복하지 않았다. Render에서 수행한 실제 빌드/runtime 검사와 과거 합성 회귀 결과를 구분한다.

## Integrity 자격 형식·정확한 수동 입력 위치 재확인 — 2026-10-17

최신 사용자가 배포 전에 기존 LIVE 자격의 형식과 대응 이름만 확인하라고 지시했다. 앞선 ‘입력 후 Deploy까지 누르기’ 안내는 현재 보류하며, 사용자 입력 완료 뒤 안전하게 후속한다. 이번 조회에서 배포/키/권한/설정 변경은0건이다.

기존 LIVE commit2c7e5c9와 현재 소스 playIntegrity.ts124~125, 게시된 compiled playIntegrity.js140/144가 GOOGLE_PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON을 직접 JSON.parse한다. 파일 경로/파일명이 아닌 JSON 원문 전체를 요구하며 keyFile/file-read 방식이 아니다. Play Integrity scope와 decodeIntegrityToken을 사용한다.

기존 Render LIVE Environment 화면에서 Key 입력의 이름만 한정 조회하여 GOOGLE_PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON과 GOOGLE_APPLICATION_CREDENTIALS 존재를 다시 확인했다. Integrity 행의 Copy value/Show secret 버튼 이름만 확인했고 누르지 않았다. 새 생성 탭5에도 같은 Integrity Key가 있다. 사용자가 기존 LIVE의 해당 행 Copy value를 직접 눌러 새 생성 화면 같은 Key의 VALUE에 그대로 붙여넣으면 된다. 추가 감싸는 따옴표/변수명= 접두어/경로를 넣거나 Generate를 누르지 않는다. 기존 LIVE의 Edit/Save나 새 배포는 현재 누르지 않는다. 비밀값을 채팅으로 보내지 않는다.

Secret Files에는 verory-auth-verifier.json 이름이 있으며 표준 mount는 /etc/secrets/verory-auth-verifier.json이다. 내용과 LIVE ADC 값/매핑을 열지 않았으므로 실제 파일 주체/용도를 이름만으로 확정하지 않는다. 이를 Integrity 원본으로 취급하지 않는다. 새 runtime43~47은 Firebase 전용 auth 주체와 Integrity/Publisher/push가 서로 다른4계정인지 검사한다. 관련 단위테스트나 런타임을 변경하지 않았고 전체 검사/빌드를 반복하지 않았다. 근거 .local-beta/billing-resume-20261017/integrity-format-and-handoff.json.

## Billing 연결 확인 후 승인 범위 재개 — 2026-10-17

사용자가 Billing 연결 완료 화면을 제공했고 verory의 billingEnabled=true를 실제 재조회했다. 같은 비용/리소스 승인을 다시 요청하지 않고 기존 approved-scope.json 범위를 이어갔다. 기존 LIVE·Firebase/Integrity 프로젝트·monthly-33 초안은 변경하지 않았다.

실제 완료: projects/verory/topics/verory-play-rtdn 생성(asia-southeast1 저장), Google Play 알림 주체에 해당 topic만 Publisher 부여, Google 관리 Pub/Sub 서비스 에이전트 초기화, 전용 verory-rtdn-push 계정 하나에만 roles/iam.serviceAccountOpenIdTokenCreator 부여. topic/policy/SA policy를 재조회했다. 프로젝트 전체 TokenCreator·새 개인 키·불필요한 actAs는 추가하지 않았다. agent 최초 미생성 및 전파 지연 오류는 기록했고 최종 바인딩은 성공했다. gcloud beta 미설치로 실행 불가였으나 구성요소를 설치하지 않고 공식 Service Usage API를 사용했다.

설정 준비만 완료: 기존 private repo의 codex/account-verification-20261017와 commit3d3a4169969276121a204e2a50673b907f9c71ee 고정 검사를 쓰는 Render 생성 양식을 준비했다. Singapore/0.5c-512mb/1GB /var/data/autoDeploy Off/health /readiness이며 화면 요금7USD+0.25USD/월을 확인했다. bootstrap·허용목록 빈 상태·AI/신고OFF다. 첫 시작은 서비스 이름을 검사하고 Render 실제 주입 service ID/origin으로 대상 메타데이터를 설정하며 기존 LIVE 거부 검사는 유지한다. 비밀값 없는 설정 probe만 통과했고 호스트/실제 자격 검사는 아니다.

사용자 입력 대기: 기존 GOOGLE_PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON을 사용자만 새 생성 양식에 직접 입력·제출하도록 요청했다. 비밀값을 열어 복사하거나 채팅으로 받지 않으며 민감 입력 중 UI 조회를 중지했다. 새 Render 서비스/디스크는 아직 생성·배포하지 않았다. actual assigned origin이 없으므로 push subscription과 Play RTDN 설정/테스트 알림도 미실행이다. 이후 bootstrap 실제 확인, 기존 Auth/Publisher/구독키의 private 호스트 사전검사와 SDK/Flip5 허용목록 등록을 거쳐 billing-only로 진행한다. 실제 구매·AI·복원·Play 출시·상품 활성화는 제외한다.

근거 .local-beta/billing-resume-20261017의 before.json, cloud-actions.json, verification.json, configuration-probe.json, summary.json. 앱 런타임 파일 변경이 없어 전체 회귀/빌드를 반복하지 않았다.

## 승인된 검증 환경 구축 1차 실행 — 2026-10-17

사용자가 직전 제시한 추가 비용·전용 서비스 계정/키·VERORY 앱 권한·RTDN·배포 전용 branch 범위를 명시 승인했다. 같은 범위를 다시 승인 대기로 취급하지 않는다. Cloud Billing 직접 연결 후 유료 자원을 생성한다는 조건은 유지한다. 기존 LIVE와 실제 Flip5/복원 자료는 변경하지 않았다. UX 분석은 출시 후 검토로 계속 보류한다.

**실제 완료:** verory의 Android Publisher API 활성화 및 재조회, 전용 Publisher와 keyless RTDN push 서비스 계정2개 생성, Publisher JSON private key1개·구독 암호화32-byte key1개 생성/검증. 키는 Git·산출물 밖의 현재 사용자/SYSTEM 전용 폴더에만 저장했고 파일 ACL을 확인했다. 키/토큰 원문을 출력하지 않았다. 전용 두 계정에 프로젝트 단위 역할0개, push 사용자 관리 키0개를 실제 확인했다. 광범위 프로젝트 권한은 부여하지 않았다.

Play Console에서 전용 Publisher를 com.justspeak.app 한 앱에만 추가해 활성 상태로 저장했다. 앱 정보 읽기·이에 필수로 종속된 앱 품질 읽기·재무 보기·주문/구독 관리의4개 권한이며, 계정 전체 권한은0개, 관리자/출시/스토어 수정/테스터 변경 권한은 부여하지 않았다. 다른 사용자·다른 앱 권한은 변경하지 않았다. 16:37:34 KST 새 키를 사용한 실제 Publisher GET이 성공했고 verory_monthly_33/monthly-33, P1M, 대한민국만 KRW12900/nanos0, DRAFT를 확인했다. 상품 활성화/주문 변경/구매를 하지 않았다. 카탈로그 조회 성공을 구매·갱신·RTDN 성공으로 취급하지 않는다.

서버 전용 산출물52ce02721eb4add5e5cbd84b3067ce0b7aa2276969d604a6a28a58ea525a64af의113개 파일만 기존 private 저장소의 새 codex/account-verification-20261017 branch에 게시했다. 원격 commit 3d3a4169969276121a204e2a50673b907f9c71ee이며 Git tree의 모든 바이트를 고정 원본과 대조했다. 기존 작업 브랜치/HEAD와 LIVE branch를 바꾸거나 오래된 원격 소스로 덮어쓰지 않았다. 로컬 Windows Node24.15.0에서 manifest·better-sqlite3 실제 memory DB 점검이 통과했지만 Render/Linux 배포 성공을 의미하지 않는다. 실제 유료 Render 서비스/디스크·PubSub는 아직 생성하지 않았다.

**사용자 입력 대기:** 16:39:47 KST에도 Cloud Billing은 false다. 사용자가 https://console.cloud.google.com/billing/linkedaccount?project=verory 에서 사용할 결제 계정/약정을 직접 확인해 연결해야 한다. 같은 승인을 다시 요청하는 단계가 아니다. 기존 Firebase verifier·Play Integrity 서버 자격증명의 실제 공급 위치도 필요하다. 작업 폴더/원래 프로젝트의 최상위 환경 설정에는 이 경로가 없고, 과거 문서의 /etc/secrets/verory-auth-verifier.json은 공급을 확인한 증거가 아니다. 기존 파일 경로나 기존 Render Secret File 이름만 요청했으며 내용을 채팅으로 받지 않는다. 이 역할의 키를 추가 생성하지 않는다. 이후 승인된 최소 IAM·RTDN 테스트·호스트 사전검사/허용목록과 billing-only 연결을 계속한다. AI 결과/신고 키·실제 AI·결제·판매/Play 출시·개인자료 복원/삭제는 승인 범위에 포함하지 않는다.

검증 중 로컬 UTF-8 설정 읽기 오류는 Git 게시 전 수정했다. 첫 API 점검의 URL 경로 오류404도 공식 subscriptions GET 경로로 고쳐 실제 성공을 확인했으며 상품/권한 실패로 보고하지 않는다. 실패 이력은 보존했다. 런타임 앱 소스/의존성 변경이 없어 전체 Jest/TypeScript/Expo를 반복하지 않고 현재 고정 서버 파일·게시 tree·로컬 runtime probe와 실제 Cloud/Play 상태를 검증했다. 근거 .local-beta/account-verification-provision-20261017의 summary.json, approved-scope.json, initial-cloud-actions.json, key-metadata.json, play-permissions-verification.json, publisher-readonly.json, publication.json, final-cloud-verification.json. 비밀 파일과 publish/.git은 증거 사본에 넣지 않는다.

## 출시·운영 검증 재개 및 UX 분석 보류 — 2026-10-17

사용자 지시로 UX 분석은 출시 후 재검토한다. 앞선 최소 이벤트 설계는 참고로 보존하며 수집 코드/SDK/전송/동의창을 추가하거나 활성화하지 않았다. 현재 branch codex/isolated-learning-transfer, HEAD 02c96d3 및 기존192개 변경 항목을 보존했다.

실제 조회 완료: 기존 Render 서비스는 Singapore/0.5c-512mb/1GB/인스턴스1·자동배포OFF, 최신 배포 live/2c7e5c970cdf95a587178ed988dee1d6b2ada609다. 확인된 기존 workspace에는 서비스1개이며 별도 just-speak-account-verification은 없다. get_selected_workspace의 세션 선택 없음 응답은 기존에 지정·승인된 서비스 상세와 그 workspace ID를 사용한 읽기로 해소했고 새 선택/인증/권한 변경은 하지 않았다. 기존 저장소 guinevere-dk/just-speak는 private이며 배포 전용 branch는 아직 만들지 않았다.

16:24~16:25 KST Google Cloud/HTTP 새 실조회 결과: verory의 활성API39개 중 androidpublisher는 미활성, Pub/Sub는 활성이나 topic/subscription 각각0개, 전용 Publisher/push 주체 없음, billingEnabled=false다. HTTP health/readiness는200이지만 새 account/service/status와 billing/status는404/NOT_FOUND다. 서버 건강 검사를 새 계정·구독 준비 완료로 취급하지 않는다. Play 상품/테스터/참여 링크는 이전 확정 기록을 사용했고 이번에 중복 조회하거나 판매·출시 설정을 변경하지 않았다. 과거 Console 주문0건 결과도 이번 실조회로 확대하지 않는다.

로컬 서버 후보 52ce02721eb4add5e5cbd84b3067ce0b7aa2276969d604a6a28a58ea525a64af의 원본113개 해시와 manifest ID가 현재 소스와 일치한다. 이는 앞선183 suites/2043 PASS·제외2개로 검증한 코드·합성 결과이며 실제 Firebase/Publisher/OIDC·계정 삭제/신고 처리 성공은 아니다. 런타임 소스·의존성 변경이 없어 전체 검사/빌드는 반복하지 않았다. 기기/복원·외부 개인자료 전송·새 키/권한/유료 자원·배포·구매 변경0건이다.

다음 실제 단계는 기존 LIVE와 다른 검증 서비스의 bootstrap→본인 계정 최대2/Flip5 설치1 허용목록→billing-only 연결이다. 기존 구체적 승인 범위를 최신 고정 산출물로 갱신했다. 새 Render 서버0.5c-512mb/1GB/인스턴스1의 추가 기본비 추정은 US$7.25/월(서버7+디스크0.25), 세금·환율·빌드/트래픽·계정 플랜 별도다. Pub/Sub는 결제계정 단위 월10GiB basic 메시지 처리 무료 구간이 있으나 초과·보관·외부 전송 등 사용량 비용은 별도이며 총액 상한으로 보장하지 않는다. Cloud Billing은 사용자가 직접 대상 결제계정/약정을 확인해 연결해야 하고, 연결 확인 전 유료 Render/PubSub를 생성하지 않는다.

별도 승인이 필요한 보안 변경은 verory의 Publisher API 활성, 전용 Publisher와 keyless RTDN push 주체2개, Publisher JSON key1개/구독 암호화 key1개, com.justspeak.app에 한정한 주문/재무 읽기·주문/구독 관리, 지정 topic/subscription 최소 IAM와 테스트 알림1회다. 주문/구독 관리 권한에는 환불·취소 능력이 있지만 실제 실행은 제외한다. 기존 인증/Integrity 자격은 승인된 것만 호스트 사전검사 후 사용하며 새 광범위 권한을 추가하지 않는다. 검증된 서버 산출물만 private 저장소의 새 배포 전용 branch에 게시하는 범위도 승인 대상에 포함한다. 기존 작업 폴더/원격 LIVE branch를 덮어쓰지 않는다. AI 결과/신고 키와 실제 AI 실행, 실제/테스트 구매·판매 활성화·Play 게시·개인자료 업로드·실제 계정 삭제/복원은 이번 제안에 포함하지 않는다.

후속 출시 조건: 실제 SDK/설치 인증과 무료 횟수 원장 연결, 승인된 라이선스 구매/RTDN/갱신·만료, 실제 국외 처리/위탁 계약·고지 확정 뒤 AI 연결, 승인된 대상에서 삭제/신고·보관/파기·거래 증빙 운영 확인, 올바른 대상 화면 QA와 최종 내부 Play 후보 검증을 순서대로 남긴다. 새 인증 화면은 사용자가 준비하기 전 수집하지 않는다. 실기기 자료·백업은 계속 보존한다.

근거 .local-beta/release-operations-20261017의 summary.json, cloud-readonly.json, http-readonly.json, remote-metadata.json, candidate-verification.json, next-approval-scope.json. [Render 요금](https://render.com/pricing), [디스크 비용](https://render.com/articles/how-much-does-cloud-application-hosting-cost-for-small-businesses), [Pub/Sub 요금](https://cloud.google.com/pubsub/pricing), [Cloud Billing 조건](https://docs.cloud.google.com/free/docs/free-cloud-features), [Publisher 최소 요구 권한](https://developers.google.com/android-publisher/getting_started).

## 실제 실행 결과

최신 소스는 `codex/isolated-learning-transfer`, 기준 HEAD `02c96d3836386c505b39a70a6dff67ded3241bd3`의 로컬 변경 포함 상태다. 기존 프로필·답변노트·백업 복원·DEV 변경을 보존했다. 기존 운영 `runGateway.ts`, 모델·프롬프트, 실제 Flip5와 복원 자료는 이번 작업에서 변경하지 않았다.

- **실제 완료:** 독립 서버 실행 파일·설정 검사·전용 배포 프로필 작성, 로컬 컴파일/패키징/HTTP·SQLite 검사. 외부에서는 기존 Google Cloud 메타데이터를 읽기만 했다.
- **코드·합성 검증만 완료:** 검증 서버의 SDK/설치 허용 목록, 동의, 무료 월3/유료 총33 원장, 구매 검증·RTDN·중복 방지, 앱 종료 후 ACK 재시도. 실제 Publisher/OIDC/Play 구매 확인을 뜻하지 않는다.
- **사용자 승인·입력 대기:** 아래 새 리소스·권한·자격증명·비용, Cloud Billing 연결, 승인 계정과 Flip5 설치의 새 검증 서버 등록.
- **접근 실패:** 작업 전체를 막는 도구 장애 없음. 일반 sandbox에서 한 IAM 읽기는 실패했으나 동일 읽기 전용 명령의 정상 승인 경로에서 조회에 성공했다. 접근 거절을 우회하거나 새 로그인·권한을 만들지 않았다.

## 이번 메타데이터 실조회

| 대상 | 실제 결과 |
| --- | --- |
| 기존 `verory` 서비스 계정 | 사용자 관리 계정2개, 전용 `verory-play-billing` 없음 |
| 기존 인증 검증 계정 | `veroryAuthVerifier` 사용자 정의 역할1개, permission은 `firebaseauth.users.get` 하나 |
| 활성 API | 39개. Firebase/Identity Toolkit/Pub/Sub 활성, `androidpublisher.googleapis.com` 미활성 |
| RTDN topic / subscription | 각각0개, 제안한 이름도 없음 |
| 전용 push 주체 | `verory-rtdn-push` 없음 |
| Cloud Billing | `billingEnabled=false`. 결제 계정 연결/생성/유료 전환은 실행하지 않음 |
| 기존 Console/운영 | 직전 실조회 보고서의 구독 임시·활성 요금제0개·RTDN OFF·계정 API404 상태를 이번에 다시 조회한 것으로 표현하지 않음 |

## 준비한 실행 결과물

- `src/server/runAccountVerification.ts`: 별도의 실행 파일. import는 네트워크·저장소를 열지 않는다. 기존 LIVE 시작 파일의 환경변수 토글로 선택할 수 없다.
- `accountVerificationConfig.ts`: 기존 LIVE 서비스 ID/주소 거부, 다른 `/var/data/verory-account-verification` 경로 강제, 새 서비스 ID·원점 일치, 테스트 정책·한도·허용 목록·자격증명/키 분리를 검사한다. 실제 런타임은 POSIX 호스트만 허용한다.
- `accountVerificationRuntime.ts`: private 파일·키를 확인하고 개별 계정/동의/원장/구독 DB를 연결한다. SDK/Publisher는 승인된 서버 자격증명만 사용하며 계정·키·IAM·API를 스스로 만들지 않는다.
- `accountVerificationServer.ts`: `bootstrap`은 건강 검사와 Play 설치 검증만 허용한다. `billing-only`는 허용된 SDK 계정 최대2개/설치1개, 동의·원장·Publisher·OIDC RTDN을 연결한다. 두 단계 모두 AI·학습자료 수집·일반 beta/admin 경로는 차단한다.
- `ai-approved`는 후속 별도 승인용 경로다. live 키·유료 실행 승인·별도 결과 암호화 키·명시 TTL을 모두 요구한다. 현재 배포안에는 AI 키가 없고 이 단계를 활성화하지 않는다. TTL 만료는 SQLite/WAL/스냅샷 물리 삭제를 보장하지 않는다.
- ACK 재시도는 60초마다, 이미 같은 구매 기간의33회 지급 근거가 DB에 있는 구매만 Play에서 다시 확인한다. 새 구매·보류·불명 토큰으로 백그라운드 지급하지 않는다. 서버 재시작에도 암호화된 미완료 상태를 다시 읽으며 종료 시 작업을 취소한다.
- `deploy/account-verification/`는 LIVE와 다른 이름·시작 명령·패키지의 전용 프로필이다. 자동 배포/preview OFF, 기본 승인값0으로 서버 실행을 막는다. 공식 Render JSON Schema 로컬 검사 통과; Render CLI는 설치돼 있지 않아 CLI 검증은 하지 않았다. Blueprint를 동기화하지 않았다.

빌드: `node scripts/buildBetaGateway.cjs --profile account-verification`.
산출물은 `dist/account-verification/<SHA256>/`에 새 이름으로 생성하며 기존 결과물을 덮어쓰지 않는다. 소스/파일 해시와 server-only 잠금 의존성을 포함하고 자격증명·개인 DB·음성·APK는 포함하지 않는다. 소스의 변경분도 파일 해시로 고정하며 HEAD만으로 구현 전체가 식별된다고 주장하지 않는다.

## 다음 실제 작업의 구체적 승인 범위 — 아직 미승인/미실행

기존 구독 ID·가격·총33회 결정을 다시 승인받는 것이 아니다. 새 비용과 보안 변경에 대한 사용자의 기존 별도 승인 조건이 적용된다.

| 대상 | 요청할 변경·범위 |
| --- | --- |
| 별도 Render 검증 서비스 | 기존 확인된 workspace에 `just-speak-account-verification` 신규 생성. Singapore, `0.5c-512mb`, 인스턴스1개, 디스크1GB `/var/data`, 자동배포/preview OFF. 위 고정 산출물만 게시·배포하고 bootstrap→허용목록 등록→billing-only까지 준비한다. 기존 LIVE를 수정하지 않는다. 저장·재시작·권한·외부 인증 검사를 통과하기 전 실제 성공으로 보고하지 않는다. |
| 예상 비용 | 서비스 US$7 + 디스크 US$0.25 = **약 US$7.25/월 추가**. 세금·환율·트래픽·빌드 사용량 별도. 상위 플랜·디스크 증설·자동 확장은 제외. [Render 공식 요금](https://render.com/pricing) |
| Publisher API | 기존 `verory` 프로젝트의 `androidpublisher.googleapis.com` 활성화. 새 Google 프로젝트/새 OAuth 동의 화면은 만들지 않는다. |
| Publisher 전용 주체·키 | `verory-play-billing@verory.iam.gserviceaccount.com` 신규 생성, 서버용 JSON private key **1개**를 승인된 비밀 저장 경로로 안전하게 배치. 원문 출력·채팅 전달·Git/산출물 포함 금지. 기존 다른 앱용 SA 권한을 늘리지 않는다. |
| Play 앱 권한 | 위 주체를 **com.justspeak.app 한 앱에만** 초대하고 앱 정보 읽기, 재무/주문 정보 조회, 주문·구독 관리에 필요한 권한만 부여. 전체 계정/전체 앱/관리자 권한은 제외. 주문·구독 관리 권한에는 환불·취소 능력도 포함되지만 이번 작업의 실제 환불·취소 실행은 제외. [공식 요구 권한](https://developers.google.com/android-publisher/getting_started#use_a_service_account) |
| RTDN 리소스 | `projects/verory/topics/verory-play-rtdn`, `projects/verory/subscriptions/verory-play-rtdn-push`, 전용 OIDC 주체 `verory-rtdn-push@verory.iam.gserviceaccount.com` 신규 생성. push 주체 JSON key는 생성하지 않는다. HTTPS endpoint와 audience는 새 검증 origin의 `/api/v1/billing/rtdn`과 정확히 일치시킨다. |
| RTDN 최소 IAM | Google Play 알림 주체에 위 topic만 Publisher. Google 관리 Pub/Sub 서비스 에이전트에는 위 push 주체에 대한 OIDC 토큰 발급 권한만, 구성 주체에는 필요한 경우 위 push 주체에 대한 actAs만 요청한다. 프로젝트 Owner/Editor 또는 프로젝트 전체 Token Creator를 추가하지 않는다. 사용자 계정의 새 광범위 권한이 필요하면 중단한다. [OIDC 공식 설명](https://docs.cloud.google.com/pubsub/docs/authenticate-push-subscriptions) |
| Console RTDN | `com.justspeak.app`에 위 topic 설정, 구독·무효 구매 알림만 선택하고 테스트 알림1회로 실제 push 수신/인증을 확인한다. 상품 판매 활성화나 테스트 구매가 아니다. [공식 설정 절차](https://developer.android.com/google/play/billing/getting-ready#configure-rtdn) |
| 구독 암호화 키 | stable random 32바이트 키 **1개** 생성 후 0600 비밀 파일로 보존. 키 교체로 기존 암호문을 잃지 않도록 유지한다. AI 결과 키는 이번 billing-only 범위에서 만들지 않는다. |
| 기존 인증 자격증명 | 승인된 auth-verifier 및 Integrity 자격증명만 안전한 서버 경로로 재사용. 별도 키를 무단 생성하지 않는다. 실제 파일 종류·주체·권한 확인 실패 시 중단한다. |

### Cloud Billing은 사용자 직접 조작 필요

현재 `verory`는 billing 연결이 없다. RTDN에 사용하는 Google Cloud Free Tier도 활성 billing 계정이 필요하다. 월10GiB 메시지 무료 한도는 billing account 기준이며 초과·장기 backlog·외부/리전 전송에 과금 가능성이 있다. 무료라고 단정하거나 월 상한을 보장하지 않는다. [Free Tier 자격](https://docs.cloud.google.com/free/docs/free-cloud-features#free-tier), [Pub/Sub 요금](https://cloud.google.com/pubsub/pricing).

사용자가 직접 [verory 결제 설정](https://console.cloud.google.com/billing/linkedaccount?project=verory)에서 사용할 결제 계정과 약정을 확인하고 연결해야 한다. 결제수단·카드·청구 개인정보는 조회·수집하지 않는다. 이 문서 작성은 결제 연결, Firebase 요금제 전환, 새 billing 계정 생성에 대한 승인이 아니다. 위 새 리소스 승인이 있어도 직접 결제 연결이 끝나기 전 Pub/Sub 생성·유료 자원 활성화를 완료했다고 주장하지 않는다.

## 이후 실제 검증 순서

1. 새 비용/권한/키 범위 승인 후 고정 소스와 산출물을 전용 배포 위치에 게시한다. 다른 앱·기존 LIVE 설정에 묶인 변경이 없음을 다시 대조한다.
2. 새 서비스 bootstrap 및 private 디스크/비밀 파일 preflight를 확인한다. 기존 LIVE 자격을 복사해 설치 허용 목록을 조작하지 않는다.
3. 사용자가 준비한 Flip5와 본인 SDK 계정만 등록할 별도 클라이언트 연결을 준비한다. 현 native canary의 AI/결제 차단을 이번 작업에서 해제하지 않았다. 이메일/UID·설치 원문 대신 허용 해시만 남긴다.
4. billing-only에 연결해 실제 Firebase 동의/원장과 Publisher 상품 조회를 확인한다. 앱이 닫힌 상태 RTDN 테스트·서버 재시작 영속성도 구분해 보고한다.
5. 실제 라이선스 구매는 활성 기본 요금제와 테스트 실행 승인이 별도로 필요하다. 현재 구독은 임시이므로 준비와 구매 성공을 혼동하지 않는다.
6. 실 AI는 호출 비용/데이터·TTL/삭제 정책·자격증명이 승인되고 실제 무결성 검사를 통과한 다음 단계다. 모델·프롬프트·보안 정책을 바꾸지 않는다.

앱 삭제·초기화·재설치·복원 재실행·Fold 조작·실결제·판매 활성화·새 Play 출시·기존 LIVE 배포는 실행하지 않았다.

## 검증 기록

- TypeScript 검사 통과.
- 관련 통합·배포 검사 4 suites / 65 PASS. 이후 Blueprint 스키마 수정 포함 전체 회귀 검사 **159 suites / 1,805 PASS / 의도된 제외2개**, 종료 코드0. 로컬 HTTP·합성 데이터만 사용했다.
- 공식 Render JSON Schema 검사 통과. 리소스 생성0건, 신규 자격증명/키/권한/API 변경0건, 유료 AI/실결제0건.

- Expo 의존성 검사 종료0: up to date. 오프라인 결과의 한계가 있다.
- Expo Doctor 1.21.4를 기존 npm 캐시로 실행: **20/21 통과**, 기존 native 폴더와 app.json의 prebuild 동기화 경고1개. native 파일을 재생성하거나 보정하지 않았다. 설치형 Doctor가 없어 첫 no-install 시도는 실행되지 않았으며 캐시 실행 결과와 구분한다.
- `git diff --check` 종료0. 기존 파일의 CRLF 변환 안내만 있고 공백 오류 없음.
- 기존 `src/server/runGateway.ts`·`src/config/aiModels.ts` diff0. 의존성 잠금 파일도 변경 없음.
- 최종 고정 산출물 **f53cb728674aad00e2e184dd0e9179c250355fe10146040db059de35de925f2a**, 총102파일. 파일 해시·source hash 일치, default entry/실행 승인0·비밀정보 미포함을 검사했다. 이 결과는 Linux/Render에서 실제 배포 성공이나 계정/Purchase/OIDC 성공을 뜻하지 않는다.
- `/readiness`는 로컬 구성/저장소 준비를 의미한다. Firebase/Publisher/실 OIDC 접근과 호스트 파일 권한은 별도 실제 검사가 필요하다.
