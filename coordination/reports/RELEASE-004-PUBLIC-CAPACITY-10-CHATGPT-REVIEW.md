# RELEASE-004-PUBLIC-CAPACITY-10 — ChatGPT REVIEW

- 판정일: **2026-11-09 KST**
- 판정: **PASS (조사·설계·합성 검증 범위 한정)**.
- 공개 출시: **PRODUCTION_NO_GO**, `AAB_READY=false`; 기존 signed AAB 0/1·그래프 0/1·TASK-026/028·Track B HOLD 유지.
- 검토한 원격 REVIEW: `d85f56495c3201f6e0c1f554b22d8db2824ee16b`
- 증거 생성: `b760f81cfc83ee2d175bceb1c7429f13dc770ac6`, 이연 비용 확장: `dec71b175ff006b8338bbdc23d5045bc0c66ee69`
- 제품 후보: `e040fe2240a8167e478e4b2b7ac23bcada154d6b` (이번 조사에서 수정·배포하지 않음).

## 검토한 산출물과 PASS 근거

1. [지시서](../tasks/RELEASE-004-PUBLIC-CAPACITY-10.md)의 실제 상품 정책(초기 승인 500명·무료 매월 3회·기간 없는 5/15/30회 횟수권)을 [결과보고서](RELEASE-004-PUBLIC-CAPACITY-10-RESULT.md), [240행 비용 시나리오](RELEASE-004-PUBLIC-CAPACITY-10-COSTS.json), [대기열 설계](RELEASE-004-PUBLIC-CAPACITY-10-WAITLIST-DESIGN.md)에 반영했다. 구독/월33회 모델을 현행 판매로 계산하지 않았다.
2. [비용 계산기](RELEASE-004-PUBLIC-CAPACITY-10-COST-MODEL.cjs)의 기준 산술 검토: `500×3=1500`회/월, ASR `120초×$0.0045/분=$0.009`, Terra `2000×$2.5/M+1200×$12/M=$0.0194`; 합 `$0.0284`/회, 10% 추가 시 `$0.03124`. 무료 1500회는 AI `$46.86`, 2x `$93.72`, 3x `$140.58`/월. 공식 [gpt-transcribe](https://developers.openai.com/api/docs/models/gpt-transcribe), [gpt-5.6-terra](https://developers.openai.com/api/docs/models/gpt-5.6-terra) 단가와 일치하나 실제 분포/호출량은 **UNKNOWN**이다.
3. ₩160,000 월 예산은 정상적인 추정 조건만 가능하며 2x 스트레스·환율 1600원에서는 약 ₩181,152, 3x에서는 약 ₩256,174로 초과한다. `($165+$30)×1600×8×1.25=₩3,120,000`의 8개월 예비금 산술과 **₩3,200,000으로 상향한 제안**은 타당하다. 이는 실청구액이나 지출 보증이 아니며 **기간 없는 미사용 유료권의 미래 제공비용은 별도 적립**해야 한다.
4. Render 표시점유 Account 2.2MB/Gateway 0.6MB, 두 서비스 각각 1GB 디스크, 로컬 19개 합성 단언 및 경량 부하의 시험 범위를 분리했다. 이는 500명 실동시·Linux 음성파이프라인·일관된 온라인 백업·복원·실제 리소스 한도 검증을 대신하지 않는다고 명시했다.
5. [증설 API 조사](RELEASE-004-PUBLIC-CAPACITY-10-API-MATRIX.md)에 Render 크기·컴퓨트, Cloud Quotas vs 청구 상한, Firebase와 내부 승인 정원의 제어 주체를 분리했다. OpenAI 조직/프로젝트 **월 지출 hard limit의 GET/POST/DELETE 관리자 API** 존재는 공식 [조직 문서](https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/spend_limit), [프로젝트 문서](https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/projects/subresources/spend_limit)와 독립 대조했다. 실제 관리자 자격·적용/청구 반영·이 앱 키의 연결관계는 **미검증**이며 API 호출·설정 변경은 하지 않았다.
6. 대기열은 사용자 UI·공개 API에 정원 500·현재 인원·가입 순번/대기 순번을 표시하지 않는 서버 전용 원자 승인 설계다. 동일 UID 멱등성은 합성 DB에서 시험했고, 다중 이메일 계정의 동일인 식별·기기 정상 가족 오탐 위험을 과장하지 않았다.
7. [결과보고서](RELEASE-004-PUBLIC-CAPACITY-10-RESULT.md)는 완료한 조사와 FAILED/UNKNOWN인 제품 기능을 구분했다. 새 제품 배포·키/DB/비밀 열람·실결제·유료 AI 호출·앱 빌드를 수행하지 않았다.

## 출시 차단 P0 — 이번 PASS로 해제되지 않음

1. **단일 서버 authoritative admission/예산:** 실제 500명 트랜잭션, 구 Gateway의 독립 AI 경로 차단, 영속 공동 예산, 중복/결제/재진입/복구의 원자성 미구현.
2. **상품 정책과 비용 guard의 충돌:** 기존 08 guard 후보는 subscription 및 credit-pack 판매를 막는 계약을 포함한다. 현행 5/15/30회 비구독 상품·월 무료3회·기존 유료 잔액을 보존하는 별도 PUBLIC 분기 검증 전에는 출시 금지.
3. **실제품 비용과 메모리:** FFmpeg/M4A·전체 토큰/음성 길이 상한·실제 Linux p95/RSS·Gate·서버 재시작 HOLD 및 수동 복구·경보 미연동.
4. **운영 증거:** 조직 enforced $15(09 관측값)/프로젝트 한도 부재·실제 Render 키 연결, Firebase 청구 및 실제 Play 수수료·RTDN/백업·SQLite 복구·실제 이용자/paid ledger·qualityStore 총량 미검증. 운영의 비밀/고객 DB를 별도 권한 없이 조회하지 말 것.
5. **경제성:** 새 이용자·판매를 매출로 자동 증원하지 않는다. 순정산금에서 결제 수수료·세금·환불·미사용 유료권 escrow 및 기존 무료 의무를 차감한 뒤 수동 승인해야 한다. 320만 원은 고정비/AI 상한의 계획 안전자금이지 이용권 무한 동시소비의 보증이 아니다.

## 종료

**CAPACITY-10 조사 산출물은 PASS로 종결**, 실제 제품의 `PRODUCTION_NO_GO` 및 기존 HOLD는 그대로. 후속 구현은 별도의 작업 ID·모델 명시·지시서·권한 승인을 거쳐야 하며, 이 검토로 자동 생성·실행하지 않는다.
