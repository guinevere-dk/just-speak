# TASK-009 — 현재 제공자 관찰과 과거 기록

관찰일: **2026-10-31, KST**. 기준 소스: `83833c4d972be30fa2ca739ae6e24b6d2e9b4242`. 문서만 작성했으며 **PRODUCTION_GO=false**다. 제공자 화면의 상태는 아래 관찰 시점에 한정한다.

## 증거 분류와 수집 경계

- `READ_ONLY_VERIFIED`: 이번 실행에서 이미 인증된 관리 화면/연결의 메타데이터를 직접 읽음.
- `HISTORICAL_ONLY`: Git에 저장된 과거 관찰. 현재 상태로 재인증하지 않음.
- `NOT_VERIFIED`: 현재 확인하지 못함. `NOT_EXECUTED`: 이번 지시가 금지한 실제 실행.
- `BLOCKED_ACCESS`: 추가 접근 또는 대상 선택 확인이 필요하여 중단한 범위.
- Play는 기존 Chrome 인증 세션으로 앱 ID `4973768779653733615`의 화면만 조회했다. 새 로그인, MFA, credential 생성, API 인증 파일 열람은 하지 않았다.
- 콘솔 원본 이미지·DOM 덤프·이메일·개별 고객/테스터·주문 식별자는 저장하거나 커밋하지 않았다. 브라우저 초기 헤더 및 workspace 목록 응답에는 관리자 계정 표시가 자동 포함되었으나 보고서로 전재하지 않았다. 이후 화면 출력은 계정 이메일을 제외/마스킹했다. 고객 목록·결제 설정·로그·비밀값 화면으로 이동하지 않았다.
- 아래 시각은 실행 중 UTC 시계와 KST(+09:00)를 대조한 분 단위 관찰 구간이다. Play 화면이 표시한 과거 이벤트 시각은 화면 표기를 그대로 인용하고, 별도 UTC 변환으로 단정하지 않는다.

## Play 관찰

공통 콘솔 경로: 개발자 `5516672297480411452` / 앱 `4973768779653733615`. 아래 링크는 관리 화면이며 인증이 필요하다. 비밀 토큰이나 개인 식별자는 포함하지 않았다. 패키지 `com.justspeak.app`와 앱 ID의 대응은 [87 출시 기록](../../docs/releases/1.1.8-87.json)의 역사적 근거이고, 이번 화면에서 확인한 앱 이름은 **매일 오픽 - 나만의 오픽 답변**이다. 패키지 문자열 자체의 제공자 재조회는 하지 않았다.

| 항목 / KST | 현재 직접 관찰 | 상태 / 한계 | 과거 근거와 차이 |
| --- | --- | --- | --- |
| 게시 개요 / 10:48~10:49 | 관리형 게시 사용 설정, 최근 게시일 2026-10-26. 테스트 및 출시 화면은 게시되지 않은 변경사항 없음 | READ_ONLY_VERIFIED. 게시 버튼 미실행 | 87 기록의 10-26 07:54 검토 중 상태는 HISTORICAL_ONLY |
| Alpha / 10:49 | 1.1.8(87), 비공개 테스트 Alpha, Google Play에서 테스터에게 제공, 전체 출시. 화면 최근 업데이트 10-26 오전 8:39 | READ_ONLY_VERIFIED. 승인 대기와 테스터 제공을 구분. 실제 다운로드·설치는 NOT_EXECUTED | 과거 86 제공/87 검토 중에서 87 제공으로 바뀜 |
| 86 / 10:49 | 번들 1.1.7(86) 비활성 | READ_ONLY_VERIFIED. 기존 설치 기기 상태나 개인 기록은 읽지 않음 | 과거 Alpha 86 제공 기록을 현재값으로 사용하지 않음 |
| 내부 테스트 / 10:49 | 1.1.5(84), 내부 테스터에게 제공됨, 전체 출시 | READ_ONLY_VERIFIED. 테스터 명단 미열람 | 과거 WORKSPACE의 84 제공과 일치 |
| 전체 versionCode / 10:50 검색, 10:55~10:57 전체 대조 | 모든 App Bundle 67개/7페이지 전부 대조. 최대 87, 88 이상 0개. 별도 88 검색도 결과 없음 | READ_ONLY_VERIFIED: 현재 콘솔 목록 범위의 충돌 없음. 업로드 예약/미래 동시 변경을 보장하지 않으며 실제 업로드 직전 재확인 | 로컬 1.1.9(88)은 Play 업로드 증거가 아니었음 |
| 계정 경고 / 10:48 | 자동 열린 알림에 10-31 결제 계정에 주의가 필요한 긴급 문제 표시 | READ_ONLY_VERIFIED: 경고 존재만. 원인·영향·해소는 NOT_VERIFIED, P0 보류 | 결제 설정 링크를 누르지 않음. 계정 소유자가 별도 확인해야 함 |

출처: [게시 개요](https://play.google.com/console/u/0/developers/5516672297480411452/app/4973768779653733615/publishing), [최신 버전 및 번들](https://play.google.com/console/u/0/developers/5516672297480411452/app/4973768779653733615/releases/overview), [모든 App Bundle](https://play.google.com/console/u/0/developers/5516672297480411452/app/4973768779653733615/bundle-explorer-selector).

전체 목록의 페이지별 코드: `87..78`, `77..68`, `67..58`, `57..48`, `47..38`, `37,36,34,33,32,24,23,22,21,20`, `19..13`. 총 67개, 마지막 페이지 다음 이동 비활성. 초기 Playwright 목록 추출은 빈 배열/이동 오류가 발생해 증거에서 제외했다. 이후 접근성 화면으로 각 페이지가 완전히 로드된 것을 확인하고 수동 대조했다. 중간에 열린 과거 66 번들 상세는 현재 출시 판단에 사용하지 않았다.

### 횟수권 — 각각 직접 확인

| 상품 | KST | 한국 가격 | 구매 옵션 / 상태 | 국가 / 수량 | 판정 |
| --- | --- | --- | --- | --- | --- |
| `verory_coaching_5` | 10:52 | KRW 2,900 | `buy`, 구입, 활성 | 대한민국 사용 가능, 다른 표의 국가 및 새 국가/지역 사용 불가. 2개 이상 구매 허용 체크 0 | READ_ONLY_VERIFIED |
| `verory_coaching_15` | 10:53 | KRW 6,900 | `buy`, 구입, 활성 | 대한민국 사용 가능, 다른 표의 국가 및 새 국가/지역 사용 불가. 2개 이상 구매 허용 체크 0 | READ_ONLY_VERIFIED |
| `verory_coaching_30` | 10:54 | KRW 11,900 | `buy`, 구입, 활성 | 대한민국 사용 가능, 다른 표의 국가 및 새 국가/지역 사용 불가. 2개 이상 구매 허용 체크 0 | READ_ONLY_VERIFIED |

각 상품 상세의 옵션 표에 활성 일반 `buy` 한 개가 표시됐다. 가격 표와 고급 옵션의 **읽기/펼치기만** 수행했다. 가격 입력, 체크박스 변경, 저장, 활성/비활성 전환, 혜택 추가는 하지 않았다. 저장 버튼은 비활성이었다. 다중 수량 비허용은 단일 거래 수량 1 설정의 근거이며 실제 결제/지급/consume 성공 증거가 아니다.

출처: [5회권](https://play.google.com/console/u/0/developers/5516672297480411452/app/4973768779653733615/one-time-products/sku/verory_coaching_5), [15회권](https://play.google.com/console/u/0/developers/5516672297480411452/app/4973768779653733615/one-time-products/sku/verory_coaching_15), [30회권](https://play.google.com/console/u/0/developers/5516672297480411452/app/4973768779653733615/one-time-products/sku/verory_coaching_30). 각 상세의 ‘구매 옵션 보기’로 연결된 `purchase-options/po/buy#edit` 화면에서 가격/고급 옵션을 확인했다. URL의 edit는 화면 이름이며 수정/저장은 수행하지 않았다.

### 구독 및 RTDN

| 항목 / KST | 현재 근거 | 판정 / 다음 안전 확인 |
| --- | --- | --- |
| 구독 / 10:54~10:55 | 목록 `verory_monthly_33` 활성 기본 요금제 0. 상세의 기본 요금제 `monthly-33`, 매월 자동 갱신, 대한민국, **비활성**, 최근 업데이트 10-25 | READ_ONLY_VERIFIED: 신규 판매 비활성. 과거 고객의 계약/환불 상태와는 별개. 고객 내역 미열람 |
| 앱 구독 표시 | 로컬 안내는 자동결제 없는 횟수권과 과거 구독 처리를 구분. 87 설치 바이너리/실제 로그인 화면 미실행 | 로컬 소스 확인; 실제 앱 표시는 NOT_VERIFIED. TASK-006~008 합성 QA로 대체하지 않음 |
| RTDN 구성 | 10-25 문서에 기존 topic과 정기 결제·무효화 구매·모든 일회성 제품 설정 기록 | HISTORICAL_ONLY / 현재 NOT_VERIFIED. 비민감 RTDN 항목만 분리하는 안전한 조회 경로를 확보하지 못해 수익 창출 설정 화면을 추가로 열지 않음 |
| RTDN 처리 | Producer/Publisher/OIDC, 개별 수신 ACK/재시도 | NOT_EXECUTED. 시험 전송/실구매/Publisher 자격 증명 사용 안 함 |

출처: [구독 목록](https://play.google.com/console/u/0/developers/5516672297480411452/app/4973768779653733615/subscriptions), [구독 상세](https://play.google.com/console/u/0/developers/5516672297480411452/app/4973768779653733615/subscriptions/s/verory_monthly_33), [과거 판매 전환](../../docs/CREDIT_PACK_SALES_ROLLOUT_2026-10-25.md). 다음 RTDN 확인은 이미 인증된 도구에서 topic 존재/대상 유형만 반환하도록 제한하고, 키/서비스 계정/시험 전송/고객 이벤트 없이 수행해야 한다.

## Render — 접근 상태와 역사적 기준

10:47~10:48 KST에 기존 Render MCP `get_selected_workspace`와 `list_workspaces`만 호출했다. 전자는 `no workspace selected`, 후자는 기존 문서와 같은 workspace ID `tea-dapqba8473hc73bt7u30` 한 개를 반환했다. 연결된 workspace의 존재는 READ_ONLY_VERIFIED다. 서비스 이름/배포 상태는 아직 직접 읽지 않았다.

Render 접근 스킬 [SKILL.md](C:/Users/Guiny/.codex/plugins/cache/openai-curated-remote/app-6a624c56bfe081918f7544f7d58f6faf/1.1.0/skills/render-monitor/SKILL.md)가 요구하는 [render-access.md](C:/Users/Guiny/.codex/plugins/cache/openai-curated-remote/app-6a624c56bfe081918f7544f7d58f6faf/1.1.0/skills/render-monitor/references/render-access.md)의 지시: “If no workspace is selected—or if the intended workspace is ambiguous—list the available workspaces and have the user identify the correct one.” 사용자에게 해당 workspace의 읽기 조회 선택만 질문했고, 답변 전 서비스 조회/선택 변경은 실행하지 않았다. 새 로그인이나 credential이 필요한 상황으로 확인된 것은 아니다. 이번 서비스 현장 검증은 **BLOCKED_ACCESS — workspace 선택 확인 대기**로 제출한다.

| 항목 | 마지막 역사적 근거 | 이번 상태 / 안전한 다음 단계 |
| --- | --- | --- |
| 대상 서비스 | `just-speak-account-verification`, `srv-db9j7ndg1s2s738ts8mg` | HISTORICAL_ONLY. workspace 확인 후 service 메타데이터에서 두 식별자가 함께 일치하는지 조회. `just-speak-beta-gateway`와 혼동 금지 |
| 현재 deploy | 10-27 `dep-dbfu8uh42hec73d11e2g`, Live 08:39:15 KST | BLOCKED_ACCESS. `list_deploys`를 해당 serviceId, 확인된 workspaceId, limit 1로 호출; live 여부와 시각을 다시 기록 |
| 배포 커밋 | `4e1b54c6ebf53bd7ef6f347be3e65441c829563e` | HISTORICAL_ONLY. provider가 실제 반환한 현재 commit과 대조할 때까지 최신이라고 단정 금지 |
| sourceRevision / artifact | `6065f6f70f7ed2fc2fa522e65d90dfdcb5315044` / `e0e6de099471857a28ee11c9d439729d1c09698ba8f6fbfa7e16417e462a82b1` | HISTORICAL_ONLY. 배포 commit에서 source/artifact로의 대응은 과거 manifest 기록. 현재 provider가 노출하지 않으면 NOT_VERIFIED 유지 |
| Node | 10-27 24.22.1 관찰 | 현재 NOT_VERIFIED. metadata에 버전이 없으면 env 값·로그·shell로 확장 금지 |
| auto-deploy / instance / disk | 과거 autoDeploy off, instance 1, persistent disk 존재 | 현재 NOT_VERIFIED. 허용되는 설정 존재/이름만 조회; DB·파일 목록·스키마·용량·디스크 사용량 조회 금지 |
| health/readiness | 과거 200 | 이번 NOT_EXECUTED. 운영 endpoint 요청/부하·인증/AI 위험을 넓히지 않음 |

근거: [WORKSPACE](../../docs/WORKSPACE.md), [Node 보안 적용 기록](../../docs/releases/node-security-20261027.json), [TASK-005 출시 게이트](TASK-005-RELEASE-GATES.md). 이력을 수정하지 않았다.

**배포 격차:** 마지막 확인된 서버 소스는 TASK-001 구매 복구, TASK-002 AI 정산, TASK-003 유료 삭제 작업 전이다. 현재 provider 커밋을 읽지 못했으므로 ‘지금도 구형이다’는 확정 사실이 아니다. 그러나 최신 로직이 배포됐다는 증거도 없으므로 결제/정산/삭제 새 로직의 운영 반영을 전제로 출시할 수 없다. deploy Live만 읽더라도 Linux/Node24.22.1 native dependency 검증·실제 복구 성공을 뜻하지 않는다.

## 읽기 건수와 미실행 변경

비교 가능한 단위는 **중복 로딩/새로 읽기/메뉴 이동을 제외한 제공자 증거 뷰**다. Play 19개: 게시 개요 1, 테스트 및 출시 요약 1, 최신 버전 개요 1, 전체 번들 7페이지, 88 검색 1, 상품 목록 1, 세 상품의 구매 옵션 3, 세 상품 상세 3, 구독 상세 1. 구독 목록 1을 더해 **Play 20개**, Render workspace 조회 2회로 **총 22개 증거 뷰/조회**다. 초기 실패한 자동 페이지 추출·과거 66 번들·일반 메뉴 탐색은 이 증거 건수에서 제외하며 API HTTP 요청 수를 의미하지 않는다.

Play/Render 상태 변경 **0건**. 게시/검토 제출/가격·offer·구독 저장/테스터 추가/결제/환불/RTDN 전송/배포/재시작/환경변수·disk 변경/백업·복원/계정 삭제/유료 AI/실기기 설치/AAB 빌드 모두 **NOT_EXECUTED**. Git 협업 문서 commit/push는 별도 승인된 전달 작업이다.
