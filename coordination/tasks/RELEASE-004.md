# RELEASE-004 — 최소88 앱 QA + LIVE 서버 안전 복구 검증 병렬 실행 승인 계획

기준일: 2026-11-04 KST.
**상태: OWNER_GO_REQUIRED — 실제 서명키/운영 DB/키·실기기 작업 실행 미승인.**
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

이번 문서는 실제 민감 작업의 자동 승인서가 아니다. OWNER_GO가 없으면 Play/DB/keys/실기기 쓰기를 시작하지 않는다. Codex는 최신 CURRENT/RELEASE-004를 읽고 두 병렬 트랙의 **한 페이지 preflight matrix와 정확한 owner ACTION/SHA/비용·STOP**를 제시할 수 있으나 이전 릴리스 코드나 보고서 전수 검증을 반복하지 않는다.
승인 범위의 실행이 시작되면 각 트랙의 source/deploy SHA, 실제 변경/검사 횟수, 서명 인증서, 버전/ABIs, Android/Flip5 데이터 보존 확인, backup/restore read-only 증거, 남은 P0 및 정확한 new GO 여부를 RELEASE-004 RESULT/CURRENT REVIEW로 구분해 제출. 이 문서에 없는 실결제/유료 AI·Play 게시·LIVE 서버 deploy는 반드시 별도 명시 승인 필요.

**PRODUCTION_NO_GO / NO_PLAY_PUBLISH / NO_LIVE_DEPLOY / NO_REAL_PURCHASE / NO_PAID_AI / TASK-026 HOLD / TASK-028 HOLD.**
