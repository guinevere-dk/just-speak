# RELEASE-004 — 최소88 앱 QA + LIVE 서버 안전 복구 검증 병렬 실행 승인 계획

기준일: 2026-11-04 KST.
**상태: TRACK_A_PUBLIC_DEPS_PREP_READY / AAB_EXECUTION_HOLD — 최신 사용자 추가 승인: 공개 의존성 격리 준비·검증만, 트랙 B BLOCKED 유지.**
목표: 2026-11-06까지 앱88 QA 진입·운영 복구 GO 검증, 2026-11-10 Play 공식 출시 목표(계정 appeal/Google 심사에 따라 연기 가능).
실행 모델 GPT-6 Astra / Ultra. RELEASE-003의 코드/테스트 후보는 CODE_CANDIDATE_PASS, 운영 배포 NO_GO.

## 이미 완료된 코드·브랜치 (변경 금지)

- 앱: release/minimal-88-20261103 @ 0e632c59d775e072936044d5dce247ae74fb8cc2. Alpha87 기준 기능 유지, 개인정보 고지 P/E null DRAFT. QA용 소스일 뿐 공개 출시용 확정 아님.
- 서버: release/account-p0-completion-20261104 @ 8d31ca303c7ab3cc40b910c667c013d537d5f9bf. SERVER P0 구매 RTDN 복구/AI 정산·비용 cap/유료 삭제 안전 어댑터/합성 복구·Orders read-only 후보. LIVE account product source6065f6f70f7ed2fc2fa522e65d90dfdcb5315044, compiled LIVE4e1b54c6ebf53bd7ef6f347be3e65441c829563e, gateway LIVE2c7e5c970cdf95a587178ed988dee1d6b2ada609 그대로.
- 기존 TASK-026/TASK-028 HOLD. 이전 CI R1/R2 실패는 새 서버 QA나 Play signing pipeline의 선행조건이 아님. 신규 CI 구축/재시도 금지.

## 트랙 A: 앱88의 QA — 서버 운영 배포와 독립

**승인 전 가능:** 기존 local Android signed Alpha87 성공 경로와 signer verify 스크립트/Gradle 보호·Firebase client config 입력 경계, 후보 v88 현재 package/version/lock/asset SHA를 읽기 전용 확인. v88의 P/E null을 배포 문구로 확정하거나 소급 금지. 새 빌드·서명·설치0.
**별도 OWNER_GO 후:** 기존 보존된 signing key/DPAPI 및 Firebase Android client config를 외부 검증 경로에서 최소 권한으로 사용해 v88 QA용 Play upload-signed AAB **최대1회** 생성. 개인 비밀은 출력/첨부/Git 저장 불가. 사전 source SHA·package com.justspeak.app/version1.1.9(88), 기존 Alpha87 업로드 인증서 SHA E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0, ABI ARM64/JS/Hermes 및 개인정보 고지 P/E DRAFT 검증. 서명/빌드 실패 시 키 변경·정책 완화·자동 재시도 금지.
- **기기 QA는 우선 안전한 격리 프로필/AVD 또는 별도 설치 환경**에서 UI/마이크/노트 DB/녹음 저장·강제종료 복구/로그인·세션 전환·백업을 시험. Galaxy Flip5 기존 com.justspeak.app 설치본·로컬 DB/녹음은 무단 덮어쓰기/제거/초기화 금지. 직접 업데이트가 필수라면 설치본 버전/키 및 사용자 데이터 backup·되돌리기 확인 후 설치 별도 명시 GO.
- QA용 AAB가 DRAFT P/E 문구를 포함한 채 Play 프로덕션/Alpha/내부 트랙에 업로드되지 않도록 금지. 최종 고지 시행일/P/E 확정 후 새 최종 빌드가 필요할 수 있으니 '한 번의 후보 빌드'와 '출시 최종 승인본'을 구분한다.

## 트랙 B: 운영 서버 DB/키 및 장애 복구

**승인 전 가능:** Render metadata/버전/백업 목록·기존 복구 프로그램을 **비밀/DB 본문·실결제 없이 읽기 전용** 확인. 현재 LIVE 1GB 디스크와 외부 저장소가 분리돼 있는지 검증 계획 작성, 정확한 scope/writer/API·알림 연계 계획만 수립.
**별도 OWNER_GO 후:** 운영자 승인된 저장 위치(같은 Render disk가 아닌 독립 encrypted object/path)와 담당자/검토자 및 키 세대 관리가 **사전 명시**된 경우에만, 기존 LIVE의 모든 account/credit/AI/result/삭제/구매 DB + 암호화 키 **동일 세대 독립 복사 1회와 격리된 원본 불변 복원 리허설 1회**. DB/키 내용은 채팅/Git/공개 로그/상용 서비스 외부 업로드 금지. 독립 storage·key custodian·fence/drain이 확인 안 되면 운영 DB 접근 전 STOP.
- 동시 writer(HTTP/RTDN/timer/provider) drain, 백업 manifest schema·generation/key id, 구매·환불·삭제 watermark, restore 후 읽기 동등성 및 rollback/forward-fix 안전성/실제 암호화 확인. 운영 DB를 직접 migration/restore/삭제하지 않는다. 변경 전후 고객 회계 부채·삭제 요청 기록 보존.
- 서버 후보 8d31ca3 배포는 **이번 QA 승인에 포함하지 않음**. 백업 성공 후 런타임 Node24.22.1·model/AI budget 설정·API/RTDN·배포 가능 여부를 점검하고 정확한 LIVE 배포/롤백 GO를 별도 받는다.

## 트랙 C: 운영 필수 절차

- 유료 사용자 삭제의 완전 자동 worker는 출시의 유일 수단이 아님. 그러나 이메일/웹 신청 실제 수신, 담당자·본인 확인, 미사용 구매분 환불/정산·법정 보존/외부 제공자·백업 제거 및 완료 증거를 **실제로 이행할 수 있는 안전한 수동 절차**는 필수. 이번 후보는 dry-run만이므로 운영 가능 증거 없으면 PRODUCTION_NO_GO.
- AI budget 계정 서버 기능의 비활성 config가 실제 핵심 AI 호출을 막을 수 있음. 승인된 tariffs/ASR 상한/토큰·모델별 보수적 요청·일일 예산, owner alert/장애 대응 확인 후에만 활성화. beta gateway 전반 cap과 혼동 금지. 실제 유료 API 콜은 명시된 횟수·KRW 비용 한도 승인 후.
- Orders GET 자동 재무 대사는 회계·분쟁 모니터링 기능. 이미 실제 Play ProductPurchaseV2 상태/소유자/수량/옵션으로 구매 권리를 안전하게 검증할 수 있다면 자동 Orders 영속 큐 자체는 공개 출시 후 P1로 미룰 수 있음. 단 실제 구매·환불·RTDN/복원 및 거래 대조의 최소 운영 프로세스는 출시 전 검증 필요.
- 개인정보 고지 새 공개일 P/시행일 E/개정 통지 책임자·필요 동의는 사용자 승인값으로 확정. 앱과 공개 웹의 개정 고지 일치가 없으면 signed AAB가 있어도 Play 제출 NO_GO.
- Play 개발자 계정 11/03 appeal pending/11/29 삭제 경고. 현 RESOLVED는 미확인. 현재 issue 및 Production 접근 READ-ONLY 확인, 별도 은행/개인정보/정책 수정 승인 없음.

## 목표 날짜·Stop 규칙

- 11/04: 소스 고정/키 경계/Play 경고 상태 및 기기 QA 보존 경계. 사용자의 트랙A/B 개별 승인 확보.
- 11/05: 승인된 안전한 QA 후보 생성과 별도 기기 QA + 승인된 독립 백업/복원1회 병렬 검증. 실제 운영 코드 배포 없음.
- 11/06: 합격 증거가 있으면 live 후보 배포 범위 및 실결제/AI 제한 E2E 승인을 별도 검토; 출시용 최종 고지/서명 source freeze·Play 제출 준비.
- 11/07~10: 계정 issue 해결·앱 심사·운영 이관 GO 시에만 실제 프로덕션 게시. Google 심사 완료일 보장 불가.
- 실제 QA/백업 실패 시 자동 재시도·다른 루트 확대·OS/CI fallback·키 변경/기존 데이터 삭제 금지. 원인·지원 가능한 작은 해결만 보고.

## Codex 지시와 제출 형식

사용자는 2026-11-04에 RELEASE-004-AUTHORIZATION.md의 조건부 작업을 명시 승인했다. 이전 미승인 문구 대신 승인서와 이 문서 마지막의 실제 실행 범위를 우선 적용한다. 확인되지 않은 전제조건이 있으면 해당 트랙 실행을 중단한다. Codex는 최신 CURRENT/RELEASE-004를 읽고 두 병렬 트랙의 **한 페이지 preflight matrix와 정확한 owner ACTION/SHA/비용·STOP**를 제시할 수 있으나 이전 릴리스 코드나 보고서 전수 검증을 반복하지 않는다.
승인 범위의 실행이 시작되면 각 트랙의 source/deploy SHA, 실제 변경/검사 횟수, 서명 인증서, 버전/ABIs, Android/Flip5 데이터 보존 확인, backup/restore read-only 증거, 남은 P0 및 정확한 new GO 여부를 RELEASE-004 RESULT/CURRENT REVIEW로 구분해 제출. 이 문서에 없는 실결제/유료 AI·Play 게시·LIVE 서버 deploy는 반드시 별도 명시 승인 필요.

**PRODUCTION_NO_GO / NO_PLAY_PUBLISH / NO_LIVE_DEPLOY / NO_REAL_PURCHASE / NO_PAID_AI / TASK-026 HOLD / TASK-028 HOLD.**

## 사용자 조건부 승인 이후 즉시 수행 — 2026-11-04 KST

**최신 효력 상태는 READY / OWNER_APPROVED_CONDITIONAL_A_B**이다. 이전 본문의 'OWNER_GO_REQUIRED', '별도 OWNER_GO 후'는 작성 당시 상태이고 현재는 [실제 사용자 승인서](../reports/RELEASE-004-AUTHORIZATION.md)가 우선한다. 그러나 승인 범위는 두 트랙에 따라 다르며 PRODUCTION_GO가 아니다.

### 트랙 A 실행(승인됨, 정확히 1회)

1. 권장 GPT-6 Astra / Ultra. 원격 최신 CURRENT/RELEASE-004/승인서, AGENTS/PROTOCOL/STORAGE_POLICY, 앱후보 SHA 0e632c59d775e072936044d5dce247ae74fb8cc2 및 기존 signed87 경로 확인. ff-only clean; 대상 source/키·Firebase 입력·별도 QA 기기 상태 검증.
2. 확인된 local build procedure에서 **기존 Play upload signer를 사용하는 QA용 signed AAB 최대1회 시도**. 앱 com.justspeak.app / 1.1.9(88), 87 upload signer fingerprint E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0, SHA256/bytes/manifest/JS/Hermes/arm64/native permissions, 서명 인증서를 검증. 새 키/기존 사용자 데이터/Play 트랙/Render·실고객 API 접근 금지. 실패면 더 실행하지 않고 STOP; TASK-026/028로 fallback 금지.
3. 반드시 **기존 사용자 설치가 없는 격리 QA AVD/프로필**에서만 AAB로부터 안전한 테스트 APK/splits를 만들고 설치하여 오프라인 녹음/노트·재시작/복원·권한·화면을 검증. 기존 Flip5 com.justspeak.app 덮어쓰기·기존 DB/녹음/로그/설정 변경 금지. AAB 자체는 APK가 아니며 upload 키 인증서가 Play 앱 서명 인증서와 같다고 주장 금지. 격리 공간 미확인 시 QA 설치 STOP하되 허용된 AAB 빌드 성과는 별도 보고.
4. 후보의 개인정보 공개일·시행일 P/E 미정은 변함없음. **QA용 AAB를 Play에 업로드·공식 출시하지 않는다**. 이후 최종 출시용 문구 결정과 신규 빌드는 별도 owner 승인 대상.

### 트랙 B 실행(소유자·외부자원·비용·fence가 증빙된 경우만)

1. Render 현재 service/deploy SHA를 **읽기 전용** 확인. 동일 disk 내부 복사 외의 독립 암호화 보관 위치, 사용자 지정 책임자·복구 검토자, 비용 허용범위, key-generation/접근 역할, 전체 writer HTTP/RTDN/timer/provider 중단·드레인, 데이터/삭제/구매 watermark·전체 DB 범위, 격리 네트워크/복구 저장공간을 하나의 GO matrix로 검증.
2. 현재 사용자 메시지에 독립 위치/책임자/실비용이 지정되지 않았으므로 **기본은 BLOCKED_PRECHECK**이다. 기존 옵션 목록 조회 가능해도 임의 storage 생성/유료가입·데이터 이동·키 export/보관 위치 지정 금지. 핵심 항목이 UNKNOWN이면 운영 DB·키 접근 전 중단·실행0회 보고. 트랙A는 계속 독립 진행.
3. 모든 GO 증거가 실제로 충족된 경우에만 **운영 DB+관련 키 세대 외부 암호화 백업 최대1회**, **격리 네트워크/원본 불변 복원 리허설 최대1회**. 동시 writer/원본 변화 감지 즉시 STOP; 기존 디스크 삭제/초기화·운영 데이터 restore/migration/rollback·서버 재배포는 불허. 실제 DB 본문·개인·결제·키를 Git, chat, tool stdout/artifact/log에 싣지 않는다.

### 결과 및 상태

- A와 B 각각 독립 PASS/BLOCKED/NOT_RUN, 실제 횟수(1회 이하), GO 증빙·hash·남은 위험 기록. 트랙 B 불가를 트랙 A까지 자동 중단 사유로 확대하지 않는다.
- 결과는 coordination/reports/RELEASE-004-RESULT.md 및 CURRENT REVIEW로 별도 commit/push 후 원격 SHA 일치 확인. 계정 삭제 이의 상태, Play Production, 최종 고지 P/E, Render live deploy, 실거래·유료 AI/운영비용은 여전히 미승인/미검증.

**NO_PLAY_PUBLISH / NO_LIVE_DEPLOY / NO_REAL_PURCHASE / NO_PAID_AI / PRODUCTION_NO_GO / TASK-026 HOLD / TASK-028 HOLD.**
## ChatGPT 검토 후속 — Play 전용 탭 한정 읽기 승인 / 2026-11-04 KST

**신규 범위: PLAY_READ_ONLY_READY / A+B BLOCKED_PRECHECK 유지.** 사용자 요청에 따라 [RELEASE-004-PLAY-READONLY-AUTHORIZATION](../reports/RELEASE-004-PLAY-READONLY-AUTHORIZATION.md)을 등록했다. **현재부터 이 섹션이 후속 Play 조사에 우선 적용**된다. 일반 Chrome 윈도우의 전체 접근성 트리를 승인하지 않으며, 등록된 Console developer/app/issue의 exact URL 또는 검증된 동일 앱 전용 탭만 읽을 수 있다.

### 가장 먼저 할 일 — 실제 Play 상태 1회 한정 확인

1. 사용자 승인서와 CURRENT, 이 TASK의 마지막 섹션 및 [기존 Play 차단 보고](../reports/RELEASE-004-PLAY-READONLY.md) 읽기. Codex 추천 GPT-6 Astra / High (브라우저 범위/계정 상태 안전 검사). AGENTS/PROTOCOL과 최신 원격 SHA만 확인.
2. 기존 Chrome 창이 정확한 Play origin/developer ID인지 **URL metadata로 안전하게 특정 가능한 경우에만** 그 탭의 읽기 전용 화면 확인. 불가능하면 새 전용 탭에서 승인서의 정확한 `play.google.com/console/u/0/developers/5516672297480411452` + 지정된 issue/app URL을 직접 열어 읽기 전용 탐색. 툴이 특정 탭 단위로 접근할 수 없거나 보안 검토 거부 시 **즉시 BLOCKED로 중단**; 다른 Chrome 탭/창 정보 읽기 금지.
3. developer 계정 issue의 현재 RESOLVED/APPEAL_PENDING/삭제 경고, 매일 오픽 Alpha87 제공/Production 접근, 앱 정책 오류vs경고, 액세스 차단/상품 판매 상태 등 승인서에 명시한 **상태 메타데이터만** 확인. Play 수정/게시/버튼 클릭·고객 주문·테스터 이메일·개인 계좌/세금/결제 프로필/일반 Chrome 탐색 금지.
4. Play만의 조사 결과를 `coordination/reports/RELEASE-004-PLAY-FOLLOWUP.md`에 시각·URL 종류·GO/NO_GO/UNKNOWN, 필요한 다음 사용자/Google 조치와 함께 기입. CURRENT를 Play follow-up REVIEW로 협업 브랜치에 푸시하고 SHA 확인. 새로운 RELEASE-005 또는 Android 빌드/백업·서버 작업을 자동 시작하지 않는다.

### RELEASE-004 A+B 코드·QA 사전검사 ChatGPT 판단

- 기존 REVIEW의 A는 **사전조건 미충족이지 빌드 실패가 아님**. 고정 source와 signing wrapper 동일성 확인. 독립 candidate에 `node_modules` 부재, wrapper 강제 `<OWNER_GRADLE_HOME>` Gradle9.3.1/distribution/React Android-Hermes-Foojay cache 결핍, 기존 보호 Firebase 입력의 현재 binding 미확정. 기존 TASK-018 공개 cache 재사용의 integrity/provenance·script binding 미검증. 따라서 user-approved QA signed AAB 1회는 **미소진**, 실행은 선행조건 정리 전 HOLD.
- A 해소는 **공개 의존성 최소 폐쇄 목록과 안전한 복사 또는 공식 무결성 검증 다운로드 방법 하나**를 선정해 owner로부터 필요한 정확한 권한을 받는 것이 맞다. TASK-026/028 재개나 새 CI 설계/전수 디스크 감사 반복 금지. 현 승인에 없는 공개 의존성 복사/신규 다운로드/legacy wrapper 수정·새 secret 읽기를 임의 착수하지 않는다.
- B는 기존 승인서에 independent encrypted storage 위치/owner/reviewer/key custody/cost/writer drain·복원 장소가 없어 **BLOCKED_PRECHECK**. 같은 Render disk/Google Drive 등 임의 목적지 지정·새 자원 생성/실 데이터 이동 금지. DB·키 직접 접근0, backup/restore 승인 횟수는 미소진.
- **범위 분리**: 위 Play 읽기 승인은 A 의존성 설치·QA 키/빌드1회 재개 또는 B 데이터 복사를 자동 해제하지 않는다. 11/10 공개 목표는 여전히 조건부. 운영 서버 배포/Play 게시/실구매·AI/유료 삭제는 별도 사용자 결정.

**RELEASE-004 PLAY_READ_ONLY_READY; A BLOCKED_PRECHECK; B BLOCKED_PRECHECK; NO_PLAY_PUBLISH / NO_LIVE_DEPLOY / PRODUCTION_NO_GO / TASK-026 HOLD / TASK-028 HOLD.**
## 2026-11-04 Play Console 읽기 탐색 추가 승인 — 화면별 현재 요소 확인

**상태: PLAY_FRESH_NAV_READ_ONLY_READY / RELEASE-004 A+B BLOCKED_PRECHECK 유지.** 사용자 요청에 따라 [현재 요소 재식별 승인서](../reports/RELEASE-004-PLAY-NAV-AUTHORIZATION.md)를 기록했다. 이전 Play 승인·거부·부분 관찰 후 **현재 전용 탭의 정확한 대상에서만 읽기 전용 탐색을 재개**한다.

### Codex 즉시 실행 지시 (GPT-6 Astra / High)

1. 최신 remote CURRENT, 본 지시 마지막 섹션, 승인서, [지난 Play 후속 보고](../reports/RELEASE-004-PLAY-FOLLOWUP.md)를 읽고 ff-only. **11/04 현재 부분 확인된 삭제경고11/29/이의제기11/03 21:49/Production 비활성 정보를 보존**한다.
2. 기존에 지정 URL로 만든 Play Console **전용 탭**만 현재 URL/app id로 확인. 다른 일반 Chrome 탭/창의 전체 accessibility tree/개인정보를 열지 않는다. 탭 식별 불가 시 알려진 정확한 Play URL로 새 전용 탭만 생성.
3. 현재 Production 화면에서 **새 accessibility/DOM tree를 다시 읽고** 각 요소의 현재 텍스트/role/href/대상을 검사한 뒤 읽기 전용 메뉴로만 이동한다. **과거 인덱스54 또는 그 어떤 이전 element ID/좌표도 재사용 금지**. 매 이동 뒤에는 다시 fresh tree; '새 버전 만들기'는 절대 클릭 금지.
4. 같은 앱의 비공개 Alpha 현재 87 테스터 제공 상태, 정책 상태/앱 콘텐츠 미완료·차단 error와 권고 warning, Production 새 버전 버튼 현재 활성 여부만 읽기 전용 확인. 상품은 공용 가격/활성 상태만 필요 시 확인. 계정·은행·고객 주문·테스터 이메일/다른 탭·개인정보 접촉 금지.
5. 대상 불확실·보안 거부·로그인 요구 시 **우회하지 말고 즉시 STOP**, 관찰 값과 UNKNOWN 구분. `coordination/reports/RELEASE-004-PLAY-FOLLOWUP-R2.md` 및 CURRENT REVIEW만 commit/push/SHA 확인 후 중단. **기존 A/B 실행 재개·다음 TASK 발행·CI/빌드/서명·백업 금지**.

**PLAY_READ_ONLY_NAV_APPROVED / NO_PLAY_PUBLISH / NO_LIVE_DEPLOY / NO_REAL_PURCHASE / PRODUCTION_NO_GO / TASK-026 HOLD / TASK-028 HOLD.**


## ChatGPT 후속 최종 판정 — 2026-11-04 R2 탭 연결 소실

**PLAY_TAB_LOOP_STOP / RELEASE-004 REVIEW 계속.** [R2 검토](../reports/RELEASE-004-PLAY-R2-CHATGPT-REVIEW.md) 우선. 기존 전용 탭을 잃었다는 이유로 새 자동탭 재시도·이전 요소/인덱스 재사용을 반복하지 않는다.
- 11/03 직접 Play 관측의 Alpha87 제공과 앱 정책 문제 없음 기록은 그대로 유효한 과거 증거. 11/04 Alpha/정책 실시간 재검증은 NOT_VERIFIED. 계정 11/29 삭제경고/appeal submitted는 11/04 직접 관찰.
- Play 자동 탐색을 지금 더 추진하지 말 것. 실제 필요 시 사용자가 Play Console을 새 전용 브라우저 컨텍스트에 명시적으로 열어주는 경우만 읽기 허가를 새로 확인하고 진행. 원래 Play 계정·앱 정확한 대상 외 접근은 금지.
- 다음 실무 선행: 트랙A 공개 node_modules 및 Gradle9.3.1/React Android/Hermes/Foojay closure와 Firebase 현행 binding·legacy child 로그 보호의 최소 해소안. 현 지시 밖 다운로드/캐시 복사/서명 시도는 사용자 승인 없이 금지. 트랙B owner·독립 encrypted destination·비용·키·writer fence/복원 위치 지정 전엔 DB/키 접근 금지.
- 출시/서명/백업 시도 횟수 소진0, TASK-026/028 HOLD, 새 Task 발행 금지.
## 2026-11-04 최신 사용자 승인 — 트랙 A 공개 의존성 준비만 즉시 실행

**최신 우선 지시:** [사용자 승인 원문·정확한 실행 경계](../reports/RELEASE-004-A-PUBLIC-DEPS-AUTHORIZATION.md) > 과거 Play 브라우저·A/B 미승인 문구. Codex가 먼저 원격 CURRENT, RELEASE-004 본문과 승인서를 읽고 원격 clean fetch/ff-only / pinned 앱 SHA를 검증한 다음 실행.

1. **실제 공개 입력 준비 착수**: 원본 App source SHA `0e632c59d775e072936044d5dce247ae74fb8cc2`로 lock/wrapper/Gradle 고정 버전/공식 checksum을 검사하고 빠진 공개 node_modules·Gradle9.3.1·React Android/Hermes/Foojay 및 필요한 공개 transitive 의존성만 선택. 검증된 기존 공개 캐시에서 별도 격리 경로로 물리 복사하거나 공식 HTTPS 저장소에서 버전과 신뢰 가능한 해시를 검증해 취득. 구경로/캐시 원본은 읽기 전용 보존. 버전·체크섬/공개성 불명확하면 STOP.
2. 모든 격리 입력 SHA/출처·복사 전후 보존·기존 cache 무변경·디스크 경계 확인. 운영 비밀·서명키·Firebase·DPAPI 내용 및 기존 AVD/고객 DB/녹음/신원정보 복사·읽기 금지. `npm install`의 임의 lifecycle scripts, Gradle bootstrap/native 빌드, 원본 cache 변경, 레지스트리 무단 접근·유료 리소스·dependency version drift 금지.
3. **실제 빌드 가능성 정적 판정**: legacy signer가 owner `GRADLE_USER_HOME`을 강제하는 사실과 이번 isolated stage의 관계를 검사. 해당 경로를 기존 승인된 안전한 방식으로 바인딩할 수 없으면 `WRAPPER_BINDING_BLOCKED`로 보고. 현재 Firebase Android binding와 자식 프로세스/로그 비밀 노출 경계도 해결하지 못했으면 AAB_READY=false. 어느 경우에도 빌드·키 복호화해서 알아보려 하지 말 것.
4. 이번 사용자 요청은 **준비 후 가능 여부 보고**이므로 **실제 AAB 빌드/Gradle 실행·실서명·기기 설치는 하지 않고** `coordination/reports/RELEASE-004-A-PUBLIC-DEPS-RESULT.md`와 공개 input manifest/검증·남은 blockers를 CURRENT REVIEW에 푸시하고 중단. 기존 QA용 signed AAB 1회 승인 0/1 그대로 유지. 후속 빌드 호출을 자동 시작하지 않음.
5. B backup/restore는 기존 위치·책임자·비용 등 미충족 시 중단, Play 일반 탭 접근/재시도 금지. TASK-026/028 HOLD; NO_PLAY_PUBLISH/NO_LIVE_DEPLOY/NO_REAL_PURCHASE/NO_PAID_AI 유지.

**OWNER_APPROVED_PUBLIC_DEPENDENCY_STAGE_ONLY / NO_AAB_EXECUTION_THIS_STAGE / PRODUCTION_NO_GO.**
