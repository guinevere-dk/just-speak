# RELEASE-004-PUBLIC-CAPACITY-12 — ChatGPT REWORK 검토

- 날짜: 2026-11-09 KST
- 검토 원격 SHA: `4df7767baa3c28822a1d15428f73f1ab26ae4b47`
- 기준 소스: 협업 `9baf05b60ee5f35400ea899d4862aae4c0792ddb`에서 진행한 CAPACITY-12; 08 별도 후보 `e040fe2240a8167e478e4b2b7ac23bcada154d6b`
- 판정: **REWORK**. 중단 결정은 승인된 안전관문을 준수했으나 제품 인수 목표는 미구현이다.
- 출시·운영: **PRODUCTION_NO_GO / AAB_READY=false**, 모든 기존 HOLD 유지.

## 확인된 사실과 판정

1. 원격 기준 대비 CAPACITY-12의 2개 커밋은 `coordination/CURRENT.md`, `coordination/reports/RELEASE-004-PUBLIC-CAPACITY-12-CONTRACT-CHECK.cjs`, `coordination/reports/RELEASE-004-PUBLIC-CAPACITY-12-RESULT.md`만 바꿨다. 제품 코드는 변경되지 않았다.
2. 8개의 source assertion은 협업 branch의 `purchaseBlocked`, `deletionInventory`, `withMaintenanceWriter` 존재 및 08 후보의 부재, 08 PUBLIC의 `credit-packs` 거부를 확인한다. PUBLIC 허용 대조군은 budget 의존성을 합성 치환했다. 이 시험은 실제 삭제/회복·writer·전체 비용을 동등성 검증하거나 불가능성 판정한 것이 아니다.
3. 별도 08 후보에만 있는 비용 구현을 전체 merge/cherry-pick하면 현재 branch의 회수된 결제 복구 차단, 삭제 증거, maintenance quiescence가 손상될 위험이 있다. 이전 Task12가 명시한 stop condition에 맞춘 중단은 옳다.
4. 하지만 **가입 승인 writer·대기열·관리자 정원 API의 개발은 08 비용 통제 이식의 논리적 선행조건이 아니다.** 원래 지시서의 두 목적을 묶어 불필요하게 차단시켰다. 이를 ChatGPT가 분리·수정한다.

## 재개 결정 — CAPACITY-12 / REWORK

- **유일한 수정 기준은 현 협업 브랜치 `codex/isolated-learning-transfer`의 `4df7767baa3c28822a1d15428f73f1ab26ae4b47`이다.** Codex는 로컬 clean, 동일 branch, ff-only를 확인한다. 다른 브랜치를 병합·체리픽하거나 08 후보 파일을 통째 덮어쓰지 않는다.
- 이 단계에서는 **08 PUBLIC 비용 구현 이식/통합을 요구하지 않으며 금지**한다. PUBLIC 판매/AI가 동작하도록 비용 방어를 완화하거나 기존 gate를 꺼서 통합 시험을 통과시키는 것도 금지다. 08와 비구독 5/15/30 충돌은 후속 독립 P0로 유지한다.
- 현 협업 branch의 Account/credit ledger/RTDN/recovery/삭제 및 `LocalMaintenanceQuiescence`, 기존 `allowlist|play-licensed` 계층을 유지한다. 이 위에 별도 `SERVICE_APPROVED|PENDING` 정원 정책과 승인/관리 기능을 후보 코드로 추가한다.
- **운영 적용 기본값 OFF**: 새 정원/관리자 PATCH 기능을 운영 환경에서 자동 활성화하지 않는다. 명시적 비운영 fixture만 활성화. 설정이 켜졌는데 영속 writer·정상 인증·필수 감사가 준비되지 않으면 신규 승인·판매를 fail-closed하고 기존 구매·잔액조회/권리복구는 훼손하지 않는다.
- '기존 사용자 수 5'를 이관 승인 5명으로 추정하지 않는다. 계정 5·Firebase MAU 6·유료잔액 5회는 서로 다른 지표다. 소유권·이관 권리가 불명확하면 마이그레이션 자동 승인/삭제를 하지 않고 보류한다.

## 이번 REWORK 인수 기준

1. 독립 임시 SQLite DB에서 server authoritative 단일 approval writer를 구현해 동시 2/10/100 UID, 동일 UID 반복, 재시작과 499→500 경계가 엄격히 보장되는지 테스트한다. Account/Gateway 두 DB를 별도 정원 writer로 사용하지 않는다.
2. 관리자 `GET/PATCH /internal/operations/admission-policy`의 권한 거부, `expectedRevision` 충돌, `changeId` 멱등, 감액 거부, 감사 원자성, 500→501→500 원복을 **실제 후보 모듈/테스트 DB에서** 검증한다. 현재 관리자 인증 모델로 안전한 엔드포인트 노출이 불가하면 **독립 내부 handler만 구현·공개 연결 HOLD**하고 정확히 보고한다. 합성 fixture를 실제 제품 시험이라고 표현하지 않는다.
3. 기존 유료권/삭제 fencing/비활성·기존 account 및 RTDN 복구에 영향 없는지 회귀 시험한다. pending 신규 사용자의 AI reserve·무료권 자동 지급·새 checkout intent는 차단하지만, 이미 지급된 미사용 유료권/환불 부채는 삭제·만료·강제 환불하지 않는다. 별도 DB 간 거래를 원자적이라고 주장하지 않는다.
4. 공개 pending 표시에서 `500`, 승인자·대기 순번·잔여 자리 등을 body/header/오류/번들에서 노출하지 않고 일반 안내만 제공한다. 중복 이메일 1인 판별 불가.
5. 기존 admission policy `allowlist|play-licensed`, 일반 인증, maintenance writer, purchaseBlocked, deletionInventory, 삭제 source digest와 복구 동작을 보존. 기능 OFF 시 기존 회귀 테스트와 소스 hash/diff를 확인한다.
6. 새 제품 기능을 비운영 격리에서 검증하더라도 공급자(OpenAI/Render/Google) API 실쓰기/한도 자동 증액, 프로덕션 DB/Play/AI, 실제 빌드/배포는 0. 공개 출시 NO_GO 지속.
7. 필수 통합 가능성이 입증되지 않는 부분은 부분 구현·테스트·원인을 정확히 REVIEW로 제출하고 즉시 중단한다. 기존 CAPACITY-12 최초 BLOCKED 증거를 덮어쓰지 말고 결과보고서에 REWORK 섹션을 추가한다.

## 후속 별도 P0

CAPACITY-12의 admission 후보가 검증되면, **현재 협업 코드에 08 비용 경계를 선택적으로 이식**하는 별도 TASK에서 유료 삭제/복구·maintenance writer·PUBLIC 비구독 분기의 통합을 다룬다. 이 작업 전 500명 실제 개방·판매·AI 호출은 불허. OpenAI 조직 월 $15 cap과 미검증된 Admin API도 그대로다.

## 근거

- [CAPACITY-12 첫 결과](RELEASE-004-PUBLIC-CAPACITY-12-RESULT.md)
- [8 source assertion](RELEASE-004-PUBLIC-CAPACITY-12-CONTRACT-CHECK.cjs)
- [CAPACITY-11 검토](RELEASE-004-PUBLIC-CAPACITY-11-CHATGPT-REVIEW.md)
- [CAPACITY-12 수정 지시서](../tasks/RELEASE-004-PUBLIC-CAPACITY-12.md)
