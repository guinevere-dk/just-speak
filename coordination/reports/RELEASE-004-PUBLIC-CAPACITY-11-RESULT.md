# RELEASE-004-PUBLIC-CAPACITY-11 / REVIEW

2026-11-09 KST. **PARTIAL / PRODUCTION_NO_GO / AAB_READY=false**. 운영 집계와 공급자 콘솔 읽기를 완료했다. 기존 비운영 격리 프로젝트의 적격성을 입증하지 못해 공급자 한도 변경과 원복은 시험하지 않았다.

## 실제 가입·구매 집계

- 운영 Account 원장 계정 **5**, 비활성 **0**, 현재 미취소·미만료 세션이 있는 계정 **0**. Firebase 사용량의 월간 활성은 SAML/OIDC 제외 **6**이다. Firebase 전체 등록·고유 UID, 유효 레거시 접근 권리·이관 수는 **UNKNOWN**이다. 현재 공개 승인 정책과 관리자 정원 API는 **NOT_IMPLEMENTED**이며 500명 대비 실제 승인 여유·초과도 **UNKNOWN**이다.
- 횟수권 원장 등록 **2**, 현재 월 무료 완료 **1**, 예약 **0**, 남은 무료 **5**. 원장 전체 기간 무료 완료 **2**. 내부 5회권 grant **1건**, 15·30회권 **0건**, 지급 **5**, 완료 차감·예약·회수 **0**, 미사용 확정 **5회**, 구매자·현재 잔액 보유 계정 각각 **1**이다. Play 거래·현금 환불·입금과 독립 대사한 값은 **UNKNOWN**이다.
- 레거시 구독 바인딩 **1**, 검증된 만료 **1**, eligible 플래그와 미래 만료를 모두 만족한 계정 **0**. AI 처리 저널의 `dispatched` **1**은 결제 불명 건수나 횟수권 예약 1건으로 합산하지 않았다.
- 2026-11-09 03:02:39 UTC의 Account Web Shell 명령 1회와 DB 4개의 독립 읽기 transaction에 근거한다. 읽기 전용 SELECT 6개를 실행했다. 조회 조건·스냅샷 시각과 정확한 미확인 항목은 [COUNT MATRIX](RELEASE-004-PUBLIC-CAPACITY-11-COUNT-MATRIX.md)에 있다.

## 관리자 API 실증

| 대상 | 실제 조회 | WRITE / 원복 / 운영 적용 |
| --- | --- | --- |
| OpenAI 조직 `GET /v1/organization/spend_limit` | 콘솔에서 **enforced 월 $15**, 이번 달 표시 $0, 80%·100% 경보 확인. 정상 구성된 Admin API 클라이언트 미확인으로 직접 GET 0, HTTP status UNKNOWN. | 운영 POST/DELETE 0. 원복 불필요. 기존 한도에 이번 변경을 적용하지 않았다. |
| OpenAI 프로젝트 `GET /v1/organization/projects/{id}/spend_limit` | 활성 목록에는 just-speak와 Default project가 표시되고 두 프로젝트의 한도 열은 설정 링크로 표시됐다. just-speak의 설정값 없음은 UI 관측이다. 직접 GET 0. | **BLOCKED / LIVE_WRITE_NOT_TESTED**. Default project가 무사용·활성 서비스 키 0·다른 앱 영향 0의 격리 대상이라는 근거가 없다. $1→$2→$1 POST 및 baseline 복구 0회. |
| Render `GET /v1/services`, 배포 및 서비스 metrics | 기존 승인 워크스페이스에서 커넥터 서비스 목록 1회, 배포 목록 2회, metrics 2회 성공. 커넥터가 HTTP status를 노출하지 않는다. 두 live SHA가 10의 관측과 일치했다. | 계획/인스턴스 PATCH 0, 재배포 0, 원복 불필요. 무과금·독립 비운영 서비스와 안전한 중단창이 확인되지 않았다. |
| Render `GET /v1/metrics/disk-usage` / `disk-capacity` | 커넥터에 disk metric이 없어 직접 HTTP GET 0. UI에서 Account **0.223% / 1GB** (03:03:30 UTC), Gateway **0.062% / 1GB** (03:05:30 UTC)를 읽었다. | `PATCH /v1/disks/{id}` 0. 공급자 API는 증설만 지원하므로 감액·원복 시험에 사용할 수 없다. |
| Firebase / Google Cloud | Firebase Usage 콘솔에서 프로젝트 비용 표시 $0과 Auth 활성 수 확인. 기존 gcloud 자격으로 enabled service 조회 1회 성공. Identity Toolkit·Pub/Sub 확인. Quotas UI에서 Identity Toolkit Queries/min **180,000**, QueryUserInfo/min **900**, Pub/Sub asia-southeast1 ack 처리량 **48,000,000 kB/min**, 표시 사용량 **0**. QuotaInfo·Budget 직접 GET 0, 실제 Cloud Billing cap·budget 및 RTDN backlog는 UNKNOWN. | quota/budget WRITE 0. Cloud quota 조정은 심사·적용과 별도이며 지출 cap으로 사용할 수 없다. 경보용 budget과 지원 서비스에만 적용되는 spend-cap budget도 별개다. |
| 제품 `/internal/operations/admission-policy` | 공개용 단일 정원 정책과 제품 라우트는 **NOT_IMPLEMENTED**, 운영 호출 0. | 루프백 합성 fixture에서 GET 500 → PATCH 501 → GET 501 → PATCH 500 → GET 500. HTTP 검증 13건 통과. 실제 운영 반영 0. |

HTTP 상태는 직접 관찰한 루프백 응답만 수치로 기록했다. 관리 UI의 읽기 성공을 Admin REST 성공으로 바꾸지 않았다. 운영 API에 쓰기를 시도하지 않았고 청구서와 설정의 전후 전수 비교는 수행하지 않았다. 조회 증거는 [API EVIDENCE](RELEASE-004-PUBLIC-CAPACITY-11-API-EVIDENCE.json)에 있다.

공식 OpenAI Admin spend-limit API의 금액 단위는 USD cents이며 적용 전파 지연에 따른 초과 가능성이 있다. 운영자는 기존에 구성된 Admin 클라이언트에서 조직·실프로젝트 GET의 상태와 숫자만 제공할 수 있다. 쓰기 실증에는 소유자가 이미 존재하는 별도 격리 프로젝트의 무사용·활성 서비스 키 0·앱 영향 0과 baseline을 입증해야 한다. 이번에는 새 키·프로젝트를 요청하거나 만들지 않았다. [OpenAI Admin API](https://developers.openai.com/api/docs/guides/admin-apis) · [OpenAI 지출 한도](https://developers.openai.com/api/docs/guides/spend-limits)

Render 두 서비스는 각 **0.5 CPU / 512 MB / 1 인스턴스 / 1 GB**이며 자동 배포 꺼짐을 조회했다. 11월 8일 03:00~11월 9일 03:00 UTC의 시간 단위 샘플에서 Account RAM 최고 **97,234,940 B**, CPU **0.000393755 core**, Gateway RAM **60,207,104 B**, CPU **0.0002899072 core**다. HTTP count 반환 버킷 합은 각각 5·7이고 p95 배열이 비어 지연 p95는 **UNKNOWN**이다. 낮은 부하 구간이며 두 디스크는 각각 별개다. 정확한 디스크 byte·WAL 성장과 500명 부하·복원은 미검증이다. 디스크 증설은 active 서비스에서만 가능하며 무중단 보증은 확인하지 못했다. 컴퓨트 변경 적용에는 별도 배포 및 disk-attached 서비스 중단창 확인이 필요하다. [Account 지표](https://dashboard.render.com/web/srv-db9j7ndg1s2s738ts8mg/metrics) · [Gateway 지표](https://dashboard.render.com/web/srv-dapr62s9v7es739l8ejg/metrics) · [디스크 변경 API](https://api-docs.render.com/reference/update-disk) · [컴퓨트 플랜](https://render.com/docs/compute-plans)

Google Quotas UI 숫자는 요청·처리량 한도다. 운영 Google 예산 정책 확인에는 소유자가 해당 프로젝트 범위의 Billing → Budgets & alerts에서 예산 종류·값·대상 서비스·경보만 제공하면 된다. Auth/Pub/Sub를 Cloud Billing spend cap의 적격 서비스로 보지 않는다. 기존 격리 대상의 권한과 원복이 확인되지 않아 실제 quota 쓰기는 `NOT_TESTED`다. [Identity Toolkit 쿼터](https://console.cloud.google.com/apis/api/identitytoolkit.googleapis.com/quotas?project=verory) · [Pub/Sub 쿼터](https://console.cloud.google.com/apis/api/pubsub.googleapis.com/quotas?project=verory) · [Google Cloud Quotas](https://docs.cloud.google.com/docs/quotas/view-manage) · [Google Cloud spend-cap budget](https://docs.cloud.google.com/billing/docs/how-to/budgets-spend-caps)

## 비용과 수용 정원 제안

| 항목 | 현재 근거 | 제안 또는 조건 |
| --- | --- | --- |
| 이용권 의무 | 현재 새 원장 무료 잔여 5회와 미사용 유료권 5회. 승인 가능 레거시와 실제 월별 청구는 UNKNOWN. | 두 잔액을 분리 관리하고 유료 5회 보존. 500명 목표를 기준으로 신규 승인·판매를 실제 반영하지 않는다. |
| 500명 무료 제공 | 월 1,500회가 정책상 최대 의무다. 단가 $0.03124/회는 10의 실패·재시도 반영 추정치. | 정상/2배/3배 AI **$46.86 / $93.72 / $140.58**. 인프라·예상 egress 포함 월 **₩92,904 / ₩158,508 / ₩224,152**(1,400원/USD), **₩106,176 / ₩181,152 / ₩256,174**(1,600원/USD). |
| 월 ₩160,000의 수용 범위 | 1,600원/USD, 인프라 $19.50, 3배 비용, 기존 유료권 5회 동시 사용 가정. | 신규 판매·기타 비용·부하 검증 전 산술 상한 **284계정**, 총비용 25% 여유 적용 시 **213계정**. 조직 $15 전부가 이 앱에 사용 가능하다는 가정에서는 같은 3배 비용과 유료 5회 반영 후 **51계정**이 상한이다. 실제 안전 승인 수는 UNKNOWN. |
| 보유 유료권 및 정산 | 미사용 5회 관측. 5회권 기록 가격 ₩2,900과 Play 입금은 별개. | 5회 제공 충당 **최소 ₩938**(3배·환율 1,600·25% 여유). 10의 VAT·3% 환불/부정 적립 가정에서 수수료 15%/30% 순유입 추정 **₩2,174 / ₩1,790**. 실제 입금·이익은 UNKNOWN. 추가 판매를 전제해 비용을 상쇄하지 않는다. |
| 상한·예비금 | 운영 조직 $15, 실프로젝트 cap 미설정 UI 확인. 단일 AI 예산의 운영 enforcement는 미입증. | 500명 계획은 서버 일 $6/월 $150, 프로젝트 $165, 조직 앱 몫 $180 + 타 사용분 별도 검토. 월 **₩400,000**, 8개월 **₩3,200,000 + 유료권 충당금**을 기존 보수 권고로 유지한다. 조정·판매 활성화 0. |

수용 정원 계산은 월 가용 비용에서 인프라 및 미사용 유료권의 3배 비용을 차감한 뒤 계정별 무료 3회의 3배 비용으로 나눠 내림했다. 정원 초과를 확인하더라도 기존 승인·구입 권리의 삭제나 감원은 적용하지 않는다. [CAPACITY-10 원가 모델](RELEASE-004-PUBLIC-CAPACITY-10-COSTS.json)

## 검증과 종료

- 합성 HTTP 13건에서 권한 거부, 증감·원복, stale revision, 동일 change ID 재전송·다른 payload 거부, 승인 수 498명 아래 감액 거부, 공개 pending 본문·헤더의 정원/순번 비노출을 확인했다. 정원은 500으로 돌아갔고 revision은 1에서 3으로 진행했다. 최초 sandbox는 loopback EACCES, 승인 후 첫 호출은 다른 TEMP 경로로 fixture를 로드하지 못했다. 승인된 로컬 재실행에서 구문 검사와 13건 검증이 통과했다. 제품의 인증·영속성 또는 운영 API 검증으로 분류하지 않는다. [재현 fixture](RELEASE-004-PUBLIC-CAPACITY-11-ADMISSION-FIXTURE.cjs)
- `npm run workspace:check` PASS. 기준 `8a368459c98d207a057bd19ae272c55c226715ee`까지 clean/ff-only 동기화. 앱 1.1.9(88), v82 계보 확인. 기존 미배포 제품 후보 `e040fe2240a8167e478e4b2b7ac23bcada154d6b` 보존. 새 제품 코드 없음. 로컬 합성 fixture 커밋 `1d631c4e95df4b917355ebc6b409610b13283540`. 권장 모델 GPT-6.1 Sol / High, 별도 추론 등급 확인값 없음.
- 남은 P0는 단일 권한으로 기존 권리를 보존하는 정원 정책과 영속 AI 예산의 운영 계약이다. 공급자 실 WRITE 증거와 실제 대사·부하·복구 검증은 별도 관문이다. CAPACITY-12는 QUEUED/DRAFT로 둔다.
- 운영 데이터 변경·개인행/DB 파일 내보내기·보호값 조회·공급자 WRITE·유료 AI·결제·Play·새 빌드·서명·배포 0. **PRODUCTION_NO_GO / AAB_READY=false**, signed AAB 0/1·graph 0/1, TASK-026/028 및 Track B HOLD. REVIEW 제출 뒤 다음 TASK는 시작하지 않는다.
