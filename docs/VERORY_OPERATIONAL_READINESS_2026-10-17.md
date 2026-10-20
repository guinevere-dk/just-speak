# VERORY 실제 운영·Play 준비 검증 — 2026-10-17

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

## Billing 연결 확인 후 승인 범위 재개 — 2026-10-17

사용자가 Billing 연결 완료 화면을 제공했고 verory의 billingEnabled=true를 실제 재조회했다. 같은 비용/리소스 승인을 다시 요청하지 않고 기존 approved-scope.json 범위를 이어갔다. 기존 LIVE·Firebase/Integrity 프로젝트·monthly-33 초안은 변경하지 않았다.

실제 완료: projects/verory/topics/verory-play-rtdn 생성(asia-southeast1 저장), Google Play 알림 주체에 해당 topic만 Publisher 부여, Google 관리 Pub/Sub 서비스 에이전트 초기화, 전용 verory-rtdn-push 계정 하나에만 roles/iam.serviceAccountOpenIdTokenCreator 부여. topic/policy/SA policy를 재조회했다. 프로젝트 전체 TokenCreator·새 개인 키·불필요한 actAs는 추가하지 않았다. agent 최초 미생성 및 전파 지연 오류는 기록했고 최종 바인딩은 성공했다. gcloud beta 미설치로 실행 불가였으나 구성요소를 설치하지 않고 공식 Service Usage API를 사용했다.

설정 준비만 완료: 기존 private repo의 codex/account-verification-20261017와 commit3d3a4169969276121a204e2a50673b907f9c71ee 고정 검사를 쓰는 Render 생성 양식을 준비했다. Singapore/0.5c-512mb/1GB /var/data/autoDeploy Off/health /readiness이며 화면 요금7USD+0.25USD/월을 확인했다. bootstrap·허용목록 빈 상태·AI/신고OFF다. 첫 시작은 서비스 이름을 검사하고 Render 실제 주입 service ID/origin으로 대상 메타데이터를 설정하며 기존 LIVE 거부 검사는 유지한다. 비밀값 없는 설정 probe만 통과했고 호스트/실제 자격 검사는 아니다.

사용자 입력 대기: 기존 GOOGLE_PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON을 사용자만 새 생성 양식에 직접 입력·제출하도록 요청했다. 비밀값을 열어 복사하거나 채팅으로 받지 않으며 민감 입력 중 UI 조회를 중지했다. 새 Render 서비스/디스크는 아직 생성·배포하지 않았다. actual assigned origin이 없으므로 push subscription과 Play RTDN 설정/테스트 알림도 미실행이다. 이후 bootstrap 실제 확인, 기존 Auth/Publisher/구독키의 private 호스트 사전검사와 SDK/Flip5 허용목록 등록을 거쳐 billing-only로 진행한다. 실제 구매·AI·복원·Play 출시·상품 활성화는 제외한다.

근거 .local-beta/billing-resume-20261017의 before.json, cloud-actions.json, verification.json, configuration-probe.json, summary.json. 앱 런타임 파일 변경이 없어 전체 회귀/빌드를 반복하지 않았다.

## Google Cloud 프로젝트 역할·Billing 읽기 전용 대조 — 2026-10-17

최신 사용자가 이번 작업을 읽기 전용으로 제한했다. 이전 구축 승인이 있어도 Billing 연결 확인 전 새 배포·RTDN·권한·키·요금제 변경을 진행하지 않는다. 기존 작업 브랜치/HEAD와 사용자 변경을 보존했다.

실제 Cloud 조회: 표시 VERORY = projectId verory / number14422954741 / ACTIVE / billingEnabled=false. 표시 just-speak = projectId gen-lang-client-0212554643 / number887967397232 / ACTIVE / billingEnabled=true. 두 프로젝트를 이름만 보고 중복으로 분류하지 않는다. Firebase Console에서 verory의 com.justspeak.app 등록, Spark, Google 및 이메일/비밀번호 제공자 활성, SHA-1 두 개·SHA-256 두 개를 확인했다. just-speak는 Firebase API와 Firebase label이 없고 Firebase 목록에도 없지만 상세 화면이 ‘프로젝트 부재 또는 권한 없음’으로 표시되어 Firebase 연결 부재를 절대 확정하지 않는다. Firebase REST 상세 조회403은 Console 읽기로 보완했고 권한/범위를 확장하지 않았다.

Play Console의 com.justspeak.app → Google Play로 보호됨 → Play Integrity API 관리 화면에서 연결된 프로젝트는 just-speak /887967397232 한 개, 표시 일일 한도10000을 확인했다. Integrity 연결은 그대로 유지한다. 로컬 Firebase 빌드 검사와 새 계정 서버 issuer는 verory를 요구하며, 승인·게시된 Publisher/push 계정과 RTDN resource path도 verory다. 따라서 남은 RTDN을 위한 추가 Billing 연결 대상은 verory로 확정한다. 기존 결제 계정을 적절히 연결할 수 있으며 새 프로젝트/조직/결제 계정 재구축은 필요하지 않다. https://console.cloud.google.com/billing/linkedaccount?project=verory . 기존 just-speak Billing은 https://console.cloud.google.com/billing/linkedaccount?project=gen-lang-client-0212554643 에서 참조한다. Billing 연결 시 Firebase Spark→Blaze 자동 전환이 발생하므로 사용자가 직접 확인한다.

기존 Render 환경 화면에서 실제 Secret File 이름 verory-auth-verifier.json과 표준 mount /etc/secrets/verory-auth-verifier.json을 확인했다. GOOGLE_APPLICATION_CREDENTIALS 및 GOOGLE_PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON 환경변수 이름도 존재한다. 파일 내용·환경변수 값은 열거나 복사하지 않았다. 별도 Integrity Secret File은 목록에 없으며 기존 공급 방식은 마스킹된 환경변수다. 이는 자격 공급 흔적을 확인한 것이며 JSON의 project_id·키 유효성·실제 ADC 경로 매핑 검증은 남아 있다. 이전 ‘실제 공급 위치 미확인’은 이 파일명/환경변수 존재 확인으로 보완한다. 전용 새 서비스에 자동 공급된 것으로 취급하지 않는다.

현재 verory 인증 검증 주체는 custom role veroryAuthVerifier(firebaseauth.users.get)이고 Publisher/push의 프로젝트 역할은0개다. 기존 firebase-adminsdk의 SDK admin service-agent 및 project TokenCreator 역할도 관찰했으나 변경하거나 새 검증 서비스에 사용하지 않았다. just-speak의 Integrity 계정은 프로젝트 역할0개이며 이 사실만으로 고장으로 판단하지 않는다. 기존 auth verifier 사용자 관리 키2개·Integrity1개는 메타데이터만 읽고 추가 생성/회전하지 않았다. 양쪽 Pub/Sub topic/subscription은 각각0개다. 기존 Render만 한 개이며 전용 검증 서비스는 없다.

이전 완료 결과는 기록을 대조하고 반복하지 않았다: Publisher API/두 주체 존재 재확인, Play 앱 한정4권한 저장,16:37:34 KST Publisher 실제 GET 성공과 verory_monthly_33/monthly-33 P1M KRW12900 DRAFT, 서버113파일 게시 commit3d3a4169969276121a204e2a50673b907f9c71ee. 상품/Play 권한의 이번 새 조회로 확대하지 않는다. 기존 LIVE commit2c7e5c970cdf95a587178ed988dee1d6b2ada609·autoDeploy OFF 유지.

필요한 Cloud 구성은 기존 Firebase 인증·Publisher·Pub/Sub와 최소 OIDC IAM이며 Integrity는 기존 just-speak에 유지한다. 서버는 승인된 별도 Render 서비스로 준비하므로 새 Cloud Run/Functions/GCE/SQL/Storage/Secret Manager는 현재 설계에 필요하지 않다. Pub/Sub는 결제계정 단위 Basic 월10GiB 무료 구간 후40USD/TiB, 보관/외부 전송 비용 별도다. Render 추가 기본비7.25USD/월은 앞선 승인안 추정(서버7+1GB0.25)이며 세금/환율/워크스페이스/빌드/트래픽 별도, 실제 총액 미확정이다. 기존 Gemini 사용량/청구는 미조회이고 AI 호출0건이다. 새 비용을0원으로 보장하지 않는다. 근거 .local-beta/cloud-project-audit-20261017/audit.json. 앱 런타임 변경이 없는 조회/기록 작업으로 테스트/빌드를 반복하지 않았다.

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

검증 시각: 2026-10-17 00:42부터 00:48 KST까지. 기존 로그인과 읽기 전용 조회만 사용했다. API 키·암호·토큰·서비스 계정 주소·테스터 주소를 기록하지 않는다.

## 결론

**기존 서버의 health는 정상이나, 새 계정 AI·구독을 실제 실행할 운영 연결은 아직 준비되지 않았다.** 앱의 코드/합성 검증 성공과 실제 운영 준비를 구분해야 한다. 현재 주요 차이는 반영 지연이나 휴대폰 호환성으로 추정할 문제가 아니라, 확인된 서버 구성·Publisher 앱 권한·요금제 활성 상태·RTDN 설정의 차이다.

## 실제 확인 완료

| 대상 | 확인 결과 | 근거 |
| --- | --- | --- |
| 대상 앱 | 기존 Console 표시명 ‘그냥 말해’, 패키지 `com.justspeak.app` | 앱 대시보드에서 패키지 대조 |
| Play 상품 | `verory_monthly_33`, 혜택 ‘월 답변 총 33회 (무료 3회 별도 가산 없음)’ | 정기 결제 목록 1개 및 상품 상세 |
| 기본 요금제 | `monthly-33`, 월 자동 갱신, 대한민국만, **KRW 12,900** 저장됨 | 기본 요금제 상세의 가격 표, 저장 버튼 비활성 |
| 판매 상태 | **임시**, 활성 기본 요금제 **0개** | 상품 목록·요금제 상세; 활성화 버튼은 누르지 않음 |
| RTDN | ‘실시간 알림 사용 설정’ 미선택, topic 빈 값(0/300), 테스트 알림 비활성 | 앱 수익 창출 설정 |
| Publisher 접근 후보 | 기존 서비스 계정 **2개 모두 VERORY 앱 권한 없음** | A는 다른 앱 2개, B는 다른 앱 1개에만 앱 권한. 두 계정 모두 전체 앱 계정 권한 선택 0개, 권한 그룹 0개 |
| 라이선스 테스터 | 기존 ‘개발자만’ **2명** 선택, 별도 ‘테스터’ 6명 목록은 미선택, `RESPOND_NORMALLY` | 라이선스 테스트 설정 |
| 내부 테스터 | 동일 ‘개발자만’ **2명** 선택 | 내부 테스트 테스터 설정, 저장 버튼 비활성 |
| 내부 제공 버전 | **34 - VERORY local notes and playback navigation**, ‘내부 테스터에게 제공됨’, 게시일 10/16 21:57 | 내부 테스트 출시 화면. 제목 없는 기존 초안도 존재하며 수정/제출하지 않음 |
| 기존 참여 링크 | `https://play.google.com/apps/internaltest/4700984984265510346` | 내부 테스트 테스터 탭 |
| Render 서비스 | `just-speak-beta-gateway` / `srv-dapr62s9v7es739l8ejg`, 중지 안 됨, 자동 배포 꺼짐 | Render MCP 서비스 상세 및 대시보드 |
| 실제 배포 | **live**, `2c7e5c970cdf95a587178ed988dee1d6b2ada609`, 배포 ID `dep-db6bvdajnfac73d753o0` | Render 배포 목록. 소스 branch `release/live-baseline-20261011`, build command도 이 커밋을 고정 |
| 별도 검증 서비스 | 확인한 기존 workspace 목록(프리뷰 포함)에는 LIVE 1개만 있음 | Render 서비스 목록. 다른 workspace/외부 호스팅 존재는 판정하지 않음 |
| 기존 디스크 | `/var/data`, 1 GB, 서비스 인스턴스 1개 | Render 서비스 메타데이터 |
| 환경 변수 | 표시된 26개 key 중 새 계정/구독용 `VERORY_*`, `FIREBASE_*` 없음 | Environment 화면에서 key input 이름만 읽음. 값·비밀 파일 내용·API key는 읽거나 펼치지 않음 |
| 기존 비밀 파일 | 파일 항목 1개 존재, 연결 env-group 링크 0개 | 환경 화면 메타데이터. 자격증명 종류·주체·유효성은 확인하지 않음 |

### 운영 HTTP 결과

기존 주소 `https://just-speak-beta-gateway.onrender.com`에 무인증 GET만 실행했다. 계정 등록·설치 자격 발급·AI 호출·구매 검증·토큰 생성 요청은 하지 않았다.

| 경로 | HTTP | 안전한 응답 필드 | 확인 시각(KST) |
| --- | --- | --- | --- |
| `/health` | 200 | `status=healthy` | 00:42:06 |
| `/readiness` | 200 | `status=ready` | 00:42:06 |
| `/api/v1/account/service/status` | 404 | `error_code=NOT_FOUND` | 00:42:06 |
| `/api/v1/billing/status` | 404 | `error_code=NOT_FOUND` | 00:42:07 |

실제 배포 커밋의 `src/server/runGateway.ts`도 Git에서 읽어 대조했다. 해당 파일에는 계정 인증/서비스 동의/billing/allowance-AI/RTDN composition이 없다. 따라서 health/readiness 200은 기존 설치 베타 서버의 정상 상태이며 새 기능 준비 완료를 뜻하지 않는다. 최신 로컬 소스의 canary 또는 전체 기능 factory가 운영에 배포됐다는 증거도 아니다.

## 미확인·미실행 구분

- **코드·합성 검증만 완료:** 이전 턴의 새 프로필/말하기 연결, 무료 월 3회·유료 총 33회, 구매·구매 복원·갱신·실패·계정 전환 검증. 이전 전체 158 suites / 1,792 PASS, 마지막 보강 66 PASS를 이번 외부 실검증 수치로 재사용하지 않는다.
- **운영 준비 미확인:** 승인된 전용 Publisher principal/`androidpublisher` credential, API 활성·OAuth scope, 구매 토큰/AI 결과의 안정된 운영 암호화 키·별도 저장소, ACK 재처리, RTDN 또는 별도 정산 실행. 표시된 비밀 파일 하나나 다른 앱의 서비스 계정만으로 준비됐다고 판단하지 않는다. 기존 권한 거절 endpoint를 재시도하거나 scope를 확대하지 않았다.
- **실제 기능 미실행:** 실제 계정 AI 요청·개인 음성 업로드·Play 구매·구매 복원·RTDN 수신. 운영/API/요금제가 준비되지 않은 상태에서 테스트 성공을 선언하지 않는다.
- **사용자 입력 대기:** 이번 읽기 검증에 필요한 로그인 입력은 없었다. 휴대폰 Play 계정·참여 여부·설치 버전·앱 서명은 이번에 재조회하지 않았다. Flip5 UI 수집이나 앱 삭제/초기화/설치/복원을 실행하지 않았다.
- **접근 실패:** 이번 핵심 Render/Play 조회는 성공했다. 최초 Render 선택 workspace 없음 메시지는 지정 서비스 조회와 기존 승인 workspace 읽기로 해결했다. 다른 프로젝트·권한·개인 인증정보를 이용해 우회하지 않았다.

## 다음 실행에 필요한 구체적 준비

1. 새 계정 인증·서비스 동의·allowance·암호화 AI 결과·billing을 연결할 **실행 가능한 검증 서버 구성**을 확정한다. 현재 운영 baseline을 검증 서버로 간주하지 않는다. 기존 LIVE 변경은 기존의 조건부 승인만으로 자동 실행하지 않는다.
2. VERORY에만 적용할 **Publisher principal과 앱 권한**을 확정한다. 기존 다른 앱용 서비스 계정을 무단 재사용/확장하지 않는다. 필요한 ‘재무 데이터/주문 보기’와 ‘주문 및 구독 관리’는 구매 API 접근뿐 아니라 환불·취소 권한의 영향도 있으므로 신규 권한은 별도 승인 대상이다.
3. 별도 저장소/안정된 키/보존·ACK 복구, 인증된 RTDN 또는 정산 경로를 준비한다. 새 자격증명·Pub/Sub·IAM·유료 자원 생성은 이번 읽기 요청에 포함되지 않는다. 구체적 대상·비용·권한을 정리한 후 필요한 변경만 승인받는다.
4. 위 준비 뒤 기존 2명으로 제한한 테스트와 현재 앱 UI를 한 번의 후보로 묶는다. 판매 활성화, 새 Play 출시, 유료 AI·개인 녹음 업로드·실결제는 각각 실제 실행 범위를 확인한 뒤 진행한다. 이미 확정된 상품 ID·가격·무료/유료 횟수를 다시 승인받을 필요는 없다.

이번 턴의 외부 변경: **0건**. 로컬 변경은 검증 보고서·증거 JSON·상태 문서 갱신뿐이다.

## 조회 화면

- [Play 상품 상세](https://play.google.com/console/u/0/developers/5516672297480411452/app/4973768779653733615/subscriptions/s/verory_monthly_33)
- [monthly-33 기본 요금제](https://play.google.com/console/u/0/developers/5516672297480411452/app/4973768779653733615/subscriptions/s/verory_monthly_33/base-plans/b/monthly-33)
- [Render 배포](https://dashboard.render.com/web/srv-dapr62s9v7es739l8ejg/deploys)

검증에는 Render 모니터링 스킬과 컴퓨터/브라우저 도구를 사용했다. 설정·보안·판매를 변경하기 위한 skill 승인 흐름을 이번에 시작하지 않았다.
