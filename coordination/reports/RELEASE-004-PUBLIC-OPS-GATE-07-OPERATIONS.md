# PUBLIC-OPS-GATE-07 — 관리자 모바일 관제·중단·복구 계약

REVIEW / 운영 미배포. 실제 휴대전화나 고객 DB를 사용하지 않았다. 기존 관리자 UI 및 `AdminMonitor`는 Firebase issuer/subject의 서버 allowlist, 설치+계정 재검증, no-store 응답과 로그아웃 중 조회 취소를 갖추며 관련 합성10개 테스트가 통과했다. 이것만으로 모든 아래 지표가 이미 제공된다고 말하지 않는다.

## 모바일 화면 요구사항과 현재 관측

| 카드 | 권위 있는 자료/표시 | 현재 상태 |
|---|---|---|
| 전체 안전 상태 | RUNNING/HOLD, gate revision, 승인 만료, 일/월 reserved liability와 한도, pending, 갱신 시각 | 신규 gate.snapshot 숫자 read model 구현. 기존 모바일 API/화면에 연결하지 않음: BLOCKED |
| ASR/생성/분석 | 모델별 시도/성공/실패/불명확, server-confirmed duration/tokens, retry, p50/p95, 추정 가격 버전 | beta telemetry 기반. 기존 OperationsStore는 operation/model별 비용 대신 합계 통계 중심; 상세 집계 보강 필요. 실제 값 UNKNOWN. 분석 비활성은0호출 가정 대신 DISABLED로 표기 |
| 공식 비용 | 공급자 Costs 보고값, 확정 invoice, 통화·기간·project·수집시각·대사차이 | 기존 `OpenAiCosts`의 project-scoped read/15분cache/1분재시도 방어 존재. 실제 key 설정·금액 UNKNOWN. Costs API도 최종 invoice와 구분, stale/unavailable을0원으로 표시 금지 |
| 서버 트래픽·오류 | Render request/response status,p95,CPU/RAM,egress,instance,배포SHA | 이번 MCP 24시간 표본 확인. 매우 저부하, latency미반환·정확한 오류율 UNKNOWN |
| DB·복구 | DB별 물리/논리bytes,WAL,volume 여유,latest backup generation/time,key recovery 상태,복원 마지막 검증 | disk 각1GB 할당만 확인. 실제 크기/유효백업/키복구 UNKNOWN; 운영 DB직접 열지 않음 |
| 이용·매출 | 무료/유료 유효 account 수,권리별 사용/예약,만료/환불 debt,미소비 구매,매출vs정산액 | 실제 값 UNKNOWN. Firebase MAU4를 유료/무료 이용자수로 변환하지 않음. subscription/credit-packs 분리 |

좁은 화면 첫 화면에는 상태·금일/월 예산·미정산 수·최신성만 우선 표시한다. 자세한 원문 prompt/audio/UID/email/purchase token·카드/은행자료는 관제 payload에 포함하지 않는다. 최소권한 관리자로 인증, 서버 allowlist, 필요시 재인증/MFA, 응답 no-store, admin 세션 만료/철회 즉시 반영을 요구한다. 조회 권한과 halt/resume 권한을 분리한다. 숫자 자료가 stale이면 회색 UNKNOWN 경고를 표시하고 녹색 정상 상태로 유지하지 않는다.

## 경보와 자동 대응

| 조건 | 자동 대응/합성 증거 | 운영 남은 일 |
|---|---|---|
| 일/월 liability80% | 새 gate.snapshot warning 배열. 테스트 통과 | 승인된 모바일 푸시/메일 수신자·전달 adapter 미구현/미설정. 전송0 |
| 새 요청이 금액 cap 초과 | transaction에서 durable pause, 신규 dispatch 거절; 기존 성공/사용액 보존 | 검증된 모델별 envelope 단가/기간/담당자 필요. cap을 결제 허가로 사용 금지 |
| 공통 pending 동시성 초과 | 신규 요청 즉시 거절, 추가 queue/자동재시도 없음; 두 DB연결 테스트 | 전체 AI 서비스들이 동일 권한을 공유하는 배치/용량 확인 |
| 연속 실패 threshold | 영속 failure_burst HOLD, 성공시 streak리셋. 합성 통과 | 실제 threshold는 승인 정책값, fixture2는 운영 권장값 아님 |
| timeout/결과불명확 | unknown_outcome HOLD, 예약비용·slot 유지, 시간 경과로 자동 해제 안 함 | provider 작업종료/과금/성공 journal 대사 및 운영자 증거 adapter |
| 트래픽 급증/429/메모리·디스크 | 기존 account/IP/installation rate limits, concurrency/size guards는 유지. 금액 cap으로 유료 실행 통제 | baseline대비2배/5분,5xx율·minimum sample,DB80/90%·disk free 임계치와 알림 전달은 요구사항; 현재 완성됐다고 주장하지 않음 |
| 관리자 긴급중단 | 로컬 privileged `halt()`가 shared DB에 영속화; 다른 connection즉시 신규 호출 거부 | 서명된 operator session·감사기록·안전한 모바일 명령 adapter 필요. 현 API에 임의 공개 route 추가 안 함 |

현재 repo의 제안/집계 기능과 실제 외부 알림 delivery를 구분한다. `notifyOnFail=default` Render 설정은 AI 예산 경보 전달을 증명하지 않는다. 수신 대상에게 메시지를 보내지 않았고 신규 paid monitoring 자원을 활성화하지 않았다.

## 중단·복구 정책

1. 비용 cap/이상/관리자 중단 시 **신규 provider dispatch만 HOLD**. 로컬 질문노트·기존 녹음/결과 열람, 결제 원장의 기존 데이터는 보존한다. 기존 처리 중 요청은 예산을 이미 확보했으므로 결과 저장/멱등 정산을 마무리한다. 안전장치를 해제하여 재시도하지 않는다.
2. 과금 가능성이 생긴 예약은 refund/retry/계정 탈퇴와 무관하게 비용 liability로 유지한다. 기존 사용자 이용권의 PROVEN_FAILURE release와 공급자 비용 반환은 별개다. 두 DB 사이 실패는 과예약일 수 있으며 비용을0으로 돌려서 복구하지 않는다.
3. 새 DB는 initial_hold이므로 누락/새 파일로 자동 정상화되지 않는다. **오래된 snapshot이 유효한 기존 DB처럼 열리는 공격/운영 실수는 독립 watermark 없이는 방어되지 않는다.** public-ai-gate.sqlite,ai-budget.sqlite,결제/AI journal/삭제 보존원장을 동일 복구 세대에 넣고 외부 최신 head와 확인해야 한다.
4. 운영자는 원인·금액·provider 작업종료·DB 일관성·백업 최신성·정책 만료를 검토한다. `resume(expectedRevision,approvalId)`는 현재 paused revision,미확정pending0,유효 승인 및 남은 일/월 예산이 있어야만 성공한다. outcome_conflict는 이 경로로 해제할 수 없다. 초기화/원장행삭제/시계변경으로 우회 금지.
5. crash로 영구 pending이 남으면 재시작/TTL로 slot을 비우지 않는다. 새 정책으로 같은DB를 여는 것도 hash불일치로 거절한다. **검증 가능한 수동 대사·정책갱신 adapter는 후속 P0**이며 이번 코드에 거짓 `force` 옵션을 만들지 않았다.
6. 재개는 소규모 승인 트래픽→지출/오류/미정산 관찰→단계적 확대 순서. 자동 resume,자동 deploy,자동 AI 재실행 없음. 정책에는 담당자·대체담당자·알림 ACK기한·복원 RPO/RTO를 실제로 정해야 한다(현재 담당/목표 UNKNOWN).

## 가장 작은 다음 운영 증거 묶음

Render env 화면은 로그인 상태가 아니어서 설정을 확인하지 못했다. **읽기 전용 조회는 이미 승인됐으며, 다음에 필요한 것은 로그인된 해당 두 서비스의 비밀 제외 설정표**다: billing model/sales flags/test profile/AI 만료/adaptive/숫자 limits/result TTL/operations enabled, 키는 존재여부만. 동시에 공개상품을 구독33으로 할지 횟수권으로 유지할지 확정해야 한다. 이 결정과 단가·음성 길이 상한을 바탕으로 승인 budget을 작성하고 후보를 검토한다. 실제 배포·실결제·유료 AI는 별도 승인 전까지0이다.
