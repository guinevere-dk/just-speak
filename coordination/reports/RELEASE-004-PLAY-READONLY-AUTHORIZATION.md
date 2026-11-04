# RELEASE-004 — Play Console 대상 한정 읽기 전용 승인

- 발행일: 2026-11-04 KST
- 상태: **OWNER_APPROVED_TARGETED_PLAY_CONSOLE_READ_ONLY**
- 근거: 사용자가 RELEASE-004의 보고 직후 '후속 Play 확인은 전용 Console 탭을 지정한 뒤 읽기 전용 접근을 승인해 주세요'라고 명시적으로 요청. 이 승인은 **Play Console의 특정 앱/개발자 계정의 비개인적 상태 확인만** 허용하고 일반 Chrome 열람·다른 서비스/계정 접근 권한을 주지 않는다.

## 정확히 지정된 대상

1. 개발자 계정 issue 상세, 읽기 전용 시작 URL: https://play.google.com/console/u/0/developers/5516672297480411452/account/issues/4987189669090122459/details
2. 매일 오픽 앱 게시 개요, 읽기 전용 시작 URL: https://play.google.com/console/u/0/developers/5516672297480411452/app/4973768779653733615/publishing
3. 동일 개발자 및 해당 앱 내의 **프로덕션 트랙, 비공개 Alpha 트랙, 정책 상태, 앱 콘텐츠 완료/미완료 선언, 상품 판매 상태**로 향하는 Play Console 내부 메뉴/링크는 필요 최소 읽기 전용 탐색 허용. Production '새 버전 만들기' 버튼은 클릭하지 말 것. 사용자 승인 범위 안의 Play origin/path만.

## 안전한 브라우저 식별 및 사용

- 기존 Chrome 창이 Play Console인지 불확실하면 **그 창의 전체 접근성 트리/본문·다른 탭 제목/URL/개인정보를 읽지 않는다**. 먼저 브라우저가 제공하는 탭 URL metadata 중 위 origin 및 developer/app ID에 정확히 맞는 대상만 선택할 수 있을 때만 그 탭에 대해 읽기 요청.
- 브라우저 통합이 별도 전용 탭을 만들고 사용자에게 알려진 Play Console 시작 URL을 직접 열 수 있다면, **새로 열린 그 탭에 한해서** GET/화면 확인 및 읽기 전용 이동 가능. 도구가 탭 단위 범위 지정을 지원하지 않거나 권한 검토가 거부하면 이유를 남기고 STOP. 일반 Chrome 윈도우를 포괄적으로 열거나 권한 거부를 우회하지 않는다.
- 별도 Google 로그인이나 2단계 인증이 필요하면 사용자가 직접 진행하도록 남기되 인증정보·OTP·쿠키·계정정보를 요청/출력/저장/스크린샷 수집하지 않는다. 화면의 명시적 이름·개인 계좌·결제 프로필·세금/개인 이메일·테스터 이메일 주소·고객 주문/결제 정보는 읽지 말고 목록/상태/숫자 등 최소 공개 가능한 필드만 기록.

## 실제 확인해야 할 필드

- 개발자 계정 현 상태: ACTIVE / ISSUE_RESOLVED / APPEAL_PENDING / 추가 조치 필요 / 삭제 경고 표시·기한. 11/03의 이의 신청 제출 및 11/29 삭제 예고가 현재도 유효한지, 화면 확인시각 KST 포함. 예전 은행 확인 완료 이메일은 이 issue 해결을 자동 증명하지 않음.
- 매일 오픽 Production 트랙: 접근 가능/새 버전 만들기 활성 여부/게시 차단 error 및 실제 허용 여부. **버튼 enabled만으로 출시 GO 선언 금지**.
- 비공개 Alpha: 사용자에게 제공되는 최신 1.1.8(87) 여부, 현재 상태/국가 수·리뷰/정책 고지 요약. 실제 테스트 계정 명단/이메일은 열람하지 않음.
- 앱 단위 정책: 조치 필요 P0 error와 비차단 warning 구분, 데이터보안/콘텐츠선언의 현 완료 상태(자세한 개인 항목·개인 정보 값 불필요). 현재 활성 횟수권 5/15/30 및 신규 월구독 비활성 여부를 상품 설정의 이름·가격·상태로만 조회, 구매자/매출·주문/결제금액과 구분.

## 명시적 금지

- 클릭/저장/수정/제출/이의 제기 재제출·취하/새 릴리스 만들기/가격 변경/상품 활성화/Play 게시/계정 지급수단·은행 인증·결제 프로필 열람·테스터 변경·OAuth 로그인·스크린샷 다른 탭/브라우저 데이터 수집 모두 금지.
- 이 승인은 **Play 확인을 위한 Read-only GO**만; RELEASE-004 AAB/기기 QA 1회와 B backup/restore 각1회는 기존 조건부 승인 상태 그대로이며, 선행조건이 만족되지 않은 것을 새로 승인한 게 아님. 누락 공개 의존성 설치/다운로드/캐시 복사나 운영 DB·키 직접 접근/삭제에 대한 별도 권한은 추가하지 않는다.
- 원본 보고서의 BLOCKED_PRECHECK와 0회 기록을 보존한 채 후속 Play 확인 결과만 `coordination/reports/RELEASE-004-PLAY-FOLLOWUP.md`에 KST 시각/관찰 범위/GO·NO_GO·UNKNOWN으로 기록. `CURRENT.md`는 Play 확인 REVIEW로 push, 사용자에게 한 문단으로 결론 보고. 대상 식별·권한 실패 시 `PLAY_UI_BLOCKED_SCOPED` 및 미검증 사유만 보고. 기존 TASK-026/TASK-028 HOLD, RELEASE-004 A/B 자동 재실행 금지.

**PLAY_SCOPED_READ_ONLY_APPROVED / NO_PLAY_PUBLISH / NO_LIVE_DEPLOY / NO_REAL_PURCHASE / NO_PAID_AI / PRODUCTION_NO_GO.**
