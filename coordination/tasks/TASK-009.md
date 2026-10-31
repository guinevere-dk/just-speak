# TASK-009 — Play·Render 출시 현황 읽기 전용 확인과 실제 출시 P0 증거 고정

- 작성자: ChatGPT
- 작성일: 2026-10-31 (Asia/Seoul)
- **상태: PASS (읽기 전용 메타데이터·출시 증거 감사 한정)**
- Codex 권장 모델: **GPT-6 Astra / High**. 실제 배포나 고위험 운영 변경이 필요하다고 판단되면 실행하지 말고 별도 승인/Ultra 검토 항목으로 보고.
- 대상: `guinevere-dk/just-speak` / `codex/isolated-learning-transfer`.
- 시작 기준: TASK-008 ChatGPT 제한적 PASS 검토 커밋 `c2d7ac40a066c09097691196620b0b470dc76cbd` (이후 CURRENT READY 커밋은 정상).
- **PRODUCTION_GO=false**, 현재 운영/Play 판매·배포·실사용자/비밀/DB 변경 승인 아님.

## 배경 및 문제
TASK-001~008은 구매 복구·AI 정산·유료 삭제·합성 복구·배포 JS·정책 안내·격리 devLocal/네이티브 QA 등 **로컬 검증 범위 PASS**다. TASK-008에선 실제 Android 개발 화면 30 상태×폭 및 대표 실제 PNG6장까지 확인했지만, 이는 실제 Play/Firebase/AI/E2E 검증이 아니다.

출시 전 가장 큰 불확실성은 **현재 현장 상태의 부재**다. 마지막으로 저장된 Play Alpha 87 검토 상태와 Render Node/커밋, 상품3종 가격·구독 비활성 상태는 2026-10-25~27의 기록이다. 오래된 Git 문서만 보고 현재 상태라고 단정하거나 versionCode 88 업로드 가능 여부를 추측하지 않는다.

**이번 목표는 새로운 기능/모의 테스트가 아니라, 실제 Read-Only 메타데이터와 기존 증거를 구분해 P0 차단 조건을 줄이는 것이다.** 실제 서비스에 접근할 수 없는 경우에도 검증 문서와 재현 가능한 확인 절차를 완성하되, 현장 미접근 항목은 검증 미완료로 남겨라.

## 시작 및 권한 경계
1. `AGENTS.md`, `coordination/PROTOCOL.md`, `coordination/CURRENT.md`, TASK-001~008 최종 판정·운영 NO-GO, `docs/WORKSPACE.md`, `docs/releases/1.1.8-87.json`, `docs/CREDIT_PACK_SALES_ROLLOUT_2026-10-25.md`, TASK-005 RELEASE-GATES를 읽는다. `npm run workspace:check`, HEAD/브랜치/working tree/원격 fast-forward 동기화부터 확인한다.
2. **이 지시로 허용되는 외부 작업은 이미 연결·인증된 읽기 전용 관리 도구의 서비스/릴리스/상품 메타데이터 조회만**이다. 세션 연결 자체에 새로운 권한·로그인·MFA·비밀값 접근 승인이 필요하면 자체 로그인/우회하지 말고 그 부분은 `BLOCKED_ACCESS`로 남긴다. 원격 도구가 없는 Codex 환경이라면 새 클라이언트/관리자 credential 생성 없이 로컬 자료 감사와 구체적인 현장 확인 지시까지 작성한다. **GitHub READY가 외부 변경이나 보안 데이터 열람 권한은 아니다.**
3. 민감 영역 차단: Render environment variable **값**, Secret Files, API keys, OAuth, Firebase/Publisher 서비스 계정, SQLite 파일·backup 내용, 사용자/테스터 이메일·UID·주문/구매 토큰·개별 지불/AI 사용량·로그 본문·개인 음성/노트는 조회/다운로드/스크린샷/로그/커밋 금지. 화면 공유/브라우저 접근 권한이 있더라도 해당 탭이나 행으로 이동하지 않는다.
4. Play/Render의 **상태 변경 가능 버튼**(publish/rollout/review submit, 가격/offer/구독 변경, 서비스 restart/deploy/환경변수 save, backup/restore, test message, purchases/void/refund, tester add, signing, billing 등)은 **절대로 누르지 않는다**. 신원/비밀번호 입력, 실제 AAB 빌드·업로드, 실제 결제/유료 AI·Firebase user 조작 금지. HTTP GET/읽기 전용 목록 요청만 허용. Play/Render 자체에서 조회가 제한되면 PASS를 만들지 말 것.

## PHASE A — 현재 Play 상태 (읽기 전용, 접근 가능할 때)
2026-10-31 시각을 명확히 기록하고 제공자 화면/관리 API의 *현재* 상태를 과거 docs와 구분:
- 앱: `com.justspeak.app` / Play Console의 이미 알려진 앱 ID `4973768779653733615`. 올바른 앱·개발자 계정인지 **비민감 앱 메타데이터만** 확인.
- 비공개 Alpha: 현행 제공 중 버전/코드, 86·87의 현재 검토/관리형 게시/테스터 제공 상태, 현재 Play가 기록한 **최고 versionCode ≥88 여부 및 88 충돌 위험**. 다른 트랙에서 88 이상이 사용됐는지 확인할 권한이 없으면 해당 항목은 `NOT_VERIFIED`로 남긴다. 검토 승인과 실제 게시·다운로드 제공을 혼동하지 않는다.
- 일회성 상품 `verory_coaching_5`, `verory_coaching_15`, `verory_coaching_30`: 한국 KRW 2,900/6,900/11,900, 일반 `buy`, 수량 1, 활성화/국가/판매 상태를 **각각** 조회. 판매 활성이라는 사실은 실제 구매/지급/소모 성공을 보장하지 않음.
- 과거 `monthly-33`의 신규 판매 비활성 및 현행 구독 판매와 앱 표시 상태. 과거 기존 구독·환불 고객 정보는 열람하지 않는다.
- RTDN 설정이 앱/스토어 화면의 비민감 값으로 보이면 존재·대상 설정 여부만 확인. 시험 전송/알림 유발은 금지. Producer/Publisher/OIDC 실제 처리 성공은 `NOT_EXECUTED`.
- 각 상태는 `provider observation`, `code/document historical`, `unknown`을 분리하고, 확인 시각(KST)·조회 화면/도구·식별자 없는 요약·비민감 공개 링크를 기록한다. 인증된 콘솔 스크린샷에는 다른 계정/테스터/영수증 식별자가 섞일 수 있어 **원본 캡처 Git 업로드 금지**.

## PHASE B — 현재 Render 상태 (읽기 전용, 접근 가능할 때)
- 문서에 기록된 기존 계정·AI 서비스 `just-speak-account-verification`과 workspace/서비스 ID를 *직접 읽은 메타데이터*로 일치 확인. 이름이 비슷한 `just-speak-beta-gateway` LIVE 및 중복 서비스를 혼동하지 않는다.
- 현행 service/deploy ID, 현재 배포 소스 revision/immutable artifact ID(제공자가 실제 노출하는 범위), last deploy 상태와 시각, Node 런타임 버전(메타데이터로 확인 가능할 때), auto-deploy/instance/disk **설정 이름·존재 여부** 등을 조회하되 Secret 값은 보지 않는다. Render의 build/deploy 상태를 Linux/Node 24.22.1 패키지 테스트 성공으로 오인하지 않는다.
- 허용된 **비인증 /health, /readiness** 경로가 이미 문서화되어 있고 네트워크 없이도 메타데이터만으로 확인 가능하다면 확인해도 되지만, 접근을 위해 JWT/관리자 키/사용자 쿠키·PII를 사용하지 않는다. 신규 요청이 운영 부하 또는 AI 호출로 이어질 수 있으면 생략.
- 실제 DB/디스크 파일 목록·스키마·용량·독립 백업·암호화 키 복구/배타적 writer drain·RTDN 수신·Firebase/Google 제공자 호출은 이번 읽기 범위가 **아니므로 미검증**. `TASK-004` 합성 PASS나 과거 10개 DB 백업 기록으로 실제 복원 GO를 선언하지 않는다.
- 배포된 서버가 TASK-001~003 코드보다 오래된 커밋이면 **현행 소스와 운영 간 gap**을 명시하고, 결제 지급/정산/삭제의 새 로직이 운영에 반영됐다고 주장하지 않는다. 적용·점검 지시서는 별도 승인 이후 작성.

## PHASE C — 수집 증거의 교차 대조·승인 패키지
- 상태 정의: `READ_ONLY_VERIFIED` (이번 실행에 제공자 실메타데이터를 직접 확인), `HISTORICAL_ONLY` (과거 문서만), `NOT_VERIFIED` (확인 수단 없음), `NOT_EXECUTED` (실제로 시행 금지한 테스트/동작), `BLOCKED_ACCESS` (추가 명시 권한 필요). `PASS`라는 단어는 주장한 좁은 검사 범위에만.
- `coordination/reports/TASK-009-LIVE-OBSERVATIONS.md`: 앱/트랙/상품/구독/RTDN/Render 각 항목의 마지막 관찰 시각과 실제 현재 관찰, 출처·기술적 한계, 확인할 수 없었던 항목, 다음 안전 확인 방법. 상태 변화 없는 읽기 작업 건수 및 미실행 변경 작업도 작성.
- `coordination/reports/TASK-009-RELEASE-DECISIONS.md`: 사용자/법률/운영 담당의 **정말 필요한 승인만** (개정 개인정보 방침 2026-10-19 시행일/기존 사용자 고지, 미성년 구매 제한 및 삭제/잔여 구매 처리, approved Firebase Android client config 안전 공급, 기존 Play 서명 wrapper/출력/ARM64 signed AAB, 실제 현장 독립 백업·복구, RTDN·라이선스 테스트 결제/AI·환불/실삭제, 가격·버전 충돌), 각 항목 `owner / evidence / safety gate / reversible? / approval needed`.
- `P0` 중 읽기만으로 해결된 항목과 여전히 추가 권한/실거래/데이터 위험으로 남은 항목을 분리한다. **법률·개인정보 처리의 적법성은 Codex가 자동 승인하지 않는다**. 문구나 가격/판매 조건/AI 모델·데이터 보존기간을 이번에 자체 수정하지 않는다.
- 가능하면 기존 관리 화면을 읽기 전용으로 열어 이력을 확인하되, 어떤 API/브라우저도 쓸 수 없는 환경에서는 자료를 꾸며 채우거나 운영 credentials를 요구하지 말고 `HISTORICAL_ONLY/NOT_VERIFIED`를 정확히 기록한다.
- 실제 제공자 상태에 기반한 명백한 결함(예: 88 코드 사용 중, 대상 서비스 오인, 상품 가격 불일치)은 실행 없이 **P0 blocker**로 표시. 해결을 위해 버전/가격/구독/배포를 임의 변경하지 말 것.

## 완료/검증
1. 로컬 `npm run workspace:check`, `npx tsc --noEmit`, 관련 package/catalog/version/AI/billing/config 계보를 읽기 전용 검사. 앱/서버 원본 로직 변경 0. 새 합성 Jest 전체 재실행은 본 TASK의 목적이 아니므로 강제하지 않는다. 필요하면 현장 메타데이터 분류/출처/민감정보 비노출을 검증하는 간단한 **오프라인 체크**만 작성; 새 소프트웨어 패키지·의존성·서명 클라이언트 설치 금지.
2. `coordination/reports/TASK-009-RESULT.md`: 출처별 읽기 시각/항목·민감 정보 미접근 범위, P0 해결/잔존, 현재 `PRODUCTION_GO=false`, 수집한 사실/과거 기록/추정 구분, 사용자 결정이 필요한 우선순위. 실제 현장 데이터를 읽지 못하면 읽지 못했다고 명시하고 다음 실행에 필요한 exact permission/connector를 구체적으로 적는다.
3. 생성 산출물은 안전한 협업 문서와 필요 최소 범위의 도구/테스트 파일만. 구형 `docs/WORKSPACE.md`와 이전 `TASK-005` 관찰의 이력을 지우거나 현재 값으로 덮어쓰지 않는다.
4. 소스/문서 감사 완료 후 `coordination/PROTOCOL.md`대로 변경 커밋(문서만이면 그 사실을 명시), 별도 REPORT+CURRENT REVIEW 커밋, 일반 push 및 원격 SHA 일치 확인. Codex는 최종 PASS/REWORK 또는 운영 GO를 결정하지 않는다. 접근이 안 돼서 핵심 현장 점검이 빠지면 **TASK-009 결과를 검증된 범위의 REVIEW 또는 BLOCKED**로 제출하고 미확인 P0는 유지한다.

## 금지
실제 Play 트랙/상품·검토/계정/테스터·API 설정 변경, Render deploy/restart/env/disk 변경, 실제 고객/테스터·운영 SQLite/백업/비밀키/서명 파일 접근, 실제 매입/환불/RTDN test push/유료 AI, Firebase 사용자 삭제·계정 생성, signed AAB 빌드·업로드, 이메일 발송, Cloudflare 변경, 개인 기기 설치/삭제/녹음 처리, 타인 개인 정보·주문 ID/계정 로그 출력, 유료 신규 리소스/서비스, 강제 push 및 파괴적 git 금지.

## ChatGPT 검토
미검토. 실제 CURRENT/작업 diff, 제공자 메타데이터 provenance, 문서에 기재한 확인 경계/NO-GO 상태, 프라이버시 준수와 사용자 추가 승인 필요 항목을 확인한 뒤 PASS 또는 REWORK 결정.


## ChatGPT 최종 검토 — 2026-10-31

- **판정: PASS — Play Console의 기존 연결 읽기 전용 상태 확인·로컬 소스/계약 대조·출시 P0 의사결정 패키지 작성에 한함**. Render 접근은 Codex에게 `BLOCKED_ACCESS`였으며, ChatGPT가 확인된 기존 workspace에서 **별도 읽기 전용 서비스/배포 메타데이터를 재검증**해 해소한 범위만 포함한다. `PRODUCTION_GO=false`.
- Codex 문서 구현 커밋 `3442f4d9fcfa75802a85f1ba1a8325e562940d4f`, 결과보고 커밋 `8f372bfeebc954ecc1f3d02b9fd49572f1cafe0d`. 변경 범위는 TASK-009 LIVE-OBSERVATIONS/RELEASE-DECISIONS/RESULT 및 CURRENT, 앱/서버 실행 코드 변경 없음. `workspace:check`/TypeScript PASS는 Codex 실행 보고이며 검토자가 동일 로컬 PC에서 재실행한 것은 아님.
- Play 현장 조회 출처: 기존 Chrome 인증 화면, 2026-10-31 KST 10:48~10:57 Codex 관찰 보고. Alpha **87 테스터 제공**, 86 비활성, 67개 AAB 목록 최고 versionCode **87**, 신규 88 충돌 관찰 없음(업로드 직전 재확인 필수). `verory_coaching_5/15/30` 한국 활성 일반 `buy` 단일 수량·₩2,900/₩6,900/₩11,900 확인, 구독 `monthly-33` 비활성. **ChatGPT가 Play 콘솔 원본/스크린샷을 직접 독립 검수한 것은 아니며** Codex가 기록한 화면별 시각·제공자 경로를 대조한 범위.
- **신규 P0**: Play Console의 2026-10-31 결제 계정 긴급 경고가 존재한다는 보고는 확인했지만 원인·판매/정산 영향 미확인. 계정 소유자만 안전한 범위에서 사유를 확인해야 하며 금융/신원 자료를 채팅·Git에 공유하거나 이번 검토를 해결 승인으로 간주하면 안 됨.
- **Render 보완 확인**: ChatGPT의 별도 `coordination/reports/TASK-009-RENDER-REVIEW.md`에 직접 MCP 메타데이터 기록. 기존 확인된 workspace `tea-dapqba8473hc73bt7u30`, 올바른 service `srv-db9j7ndg1s2s738ts8mg`/`just-speak-account-verification` 일치, 현재 latest `dep-dbfu8uh42hec73d11e2g` **live**, 배포 commit **`4e1b54c6ebf53bd7ef6f347be3e65441c829563e`**. `autoDeploy=off`, persistent disk 구성/인스턴스1·readiness 경로만 확인. 실제 Node 프로세스 패치 버전·health HTTP 응답·DB/백업/키·secret·운영 설정 값/로그는 **NOT_VERIFIED**, 조작 없음. 이 배포 commit은 TASK-001~003 신규 안전 코드 이전이므로 운영에 최신 구매 복구/AI 정산/삭제 실행기가 탑재됐다고 선언 불가.
- **남은 GO/NO-GO**: Render 신규 아티팩트 전방 schema/migration·exclusive writer drain/별도 외부 백업·키/운영 rollback, 실제 Play 구매/RTDN·AI/실기기, Firebase/서명 ARM64 AAB, 고지/법률 시행일·미성년 제한·유료 삭제/소비자 대응, 결제 계정 경고, P1 최신 AI 단가 및 운영 대응자. 담당 승인/순서는 RELEASE-DECISIONS에 남김. **TASK-009 PASS ≠ 실제 서비스 출시 GO**.
- **다음 TASK-010**: 현재 Render Live 배포 `4e1b54c...`와 TASK-001~003 이후 소스가 만든 신규 계정 검증 서버 후보의 **오프라인 전방 migration 및 배포 전환 안전성 검증**. 실제 Render/Play 변경, 운영 DB/비밀/결제 고객 자료 접근·서명/배포는 별도 명시 승인 전 금지.
