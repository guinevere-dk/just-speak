# RELEASE-004-AI-BUDGET-AUTO-01 — 실제 소액 시험 계획

2026-11-15 KST · **REVIEW / 계획만 작성 / 유료 호출·설정 변경 0회**

전용 OpenAI 시험 프로젝트 지정과 USD1 승인은 **답변 대기 중**이다. 후보·증거, `PUBLIC_COST_CLOSURE=false / PRODUCTION_NO_GO`, TASK-026/028·Track B HOLD를 유지한다.

## 시험 범위

독립 로컬 합성 DB와 공개 합성 입력으로 **ASR 최대1회 + Terra 생성 최대1회**, 추가 모델 비용 합계 **USD 1 이하**를 검증한다. 공식 token-count도 최대1회다. 순차 실행하고 실패·타임아웃·결과 불명확 시 재시도하지 않는다. 운영 DB·고객 음성·실구매·메일 발송·앱 빌드·설치·Play/Render 변경은 포함하지 않는다. 프로젝트·키 신규 생성도 하지 않는다.

로컬 HTTP 통합시험5개는 관리자·인증·예산·이용권·모의 공급자를 연결해 통과했다. 실제 청구·공급자 권한·운영 owner 연결은 미검증이다.

## 실행 전에 확인할 것

| 관문 | 필요한 증거 / 불충족 시 처리 |
|---|---|
| 전용 프로젝트 | 사용자가 지정한 기존 시험 프로젝트. 운영 앱·다른 작업과 공유하지 않음, 실행 전 사용량 기준점. 확인 안 되면 STOP |
| 키 결속 | 관리자 키의 프로젝트 cap·비용 조회 권한, 추론 키의 해당 프로젝트 소속 메타데이터와 소유자 확인. 키 모양이나 헤더만으로 소속을 입증하지 않음 |
| 공급자 cap | 조직 cap은 읽기만 확인. 프로젝트 cap GET/POST 후 USD·month·정수 센트·`enforcing`를 실제 readback. 필요한 최소값만 적용, 최대 USD 1. 권한 거부·inactive·불명확 응답이면 호출 전 STOP |
| 입력·단가 | 후보 SHA, 공개 오디오/텍스트 SHA, 실제 FFmpeg 실행 파일 SHA와 전체 AAC 디코딩, 공식 가격·환율·유효기간 |
| 계정·DB | 새 로컬 root, 합성 계정, 전용 관리자 hash/fresh session, 같은 예산 writer 하나. 합성 인증을 운영 Firebase 인증 성공으로 표시하지 않음 |
| 실행 예산 | 전송 전 영속 기록한 ASR0/1·생성0/1, 누적 예약 ≤1,000,000 USD micro, 동시성1. 손상·재시작·불명확 결과면 자동 재개 금지 |

키·토큰은 승인된 보안 입력으로만 받으며 화면·명령행·로그·Git에 남기지 않는다. 추론 요청은 고정 `OpenAI-Project`와 추론 키만 사용한다. 관리자 키를 추론에 보내지 않는다.

공식 문서는 프로젝트 hard cap API를 지원한다. 문서 존재만으로 현재 계정의 권한·집행 상태를 판정하지 않는다. [공식 Spend Limit API](https://developers.openai.com/api/reference/typescript/resources/admin/subresources/organization/subresources/projects/subresources/spend_limit)

## 로컬 시험과 Render 운영 검증의 구분

**로컬 OpenAI 시험에 Render 배포나 운영 DB 연결은 필요하지 않다.** `ManagedAiBudget`는 일반적인 인프라 비용 영수증을 받고, 현재 운영 조립은 Render 모니터를 연결하는 구조다. 이는 현재 운영 구현의 연결 조건이며 OpenAI API 자체의 요구가 아니다.

추가 클라우드 생성0, 로컬 실행 범위·파일 사용량·관측/만료 시각에 근거한 **로컬 시험 인프라 영수증**을 수용하는지 확인한다. 추가 클라우드 비용0을 Render 총비용0으로 표시하지 않고 전기료 등 미측정액은 UNKNOWN으로 둔다. 가짜 Render 응답·허위 fresh 시각으로 gate를 통과시키지 않는다. 기존 계약이 실제 로컬 증거를 수용하지 못하면 guard를 제거하지 않고 차단 보고한다. 운영 배포·DB 영속성·총비용 검증은 별도다.

## 비용과 입력 한도

제품 모델 `gpt-transcribe`, `gpt-5.6-terra`를 유지한다. 권장 오디오는 비개인 공개/합성 M4A 5~10초 하나이며 원본을 자르지 않는다. 서버의 185초 비용 예약, 입력32,768/output1,200 token 상한을 그대로 적용한다.

| 최대 예약 | 계산 | USD |
|---|---|---:|
| ASR1회 | 185초 × $0.0045/분 | 0.013875 |
| Terra 입력 | 32,768 × $2/1M × cache-write1.25 | 0.081920 |
| Terra 출력 | 1,200 × $12/1M | 0.014400 |
| 합계 | 110,195 micro | **0.110195** |

25% 여유 포함137,744 micro이며 실제 청구액과 다르다. 직전 단가·token-count 과금 여부를 확인하고 미확인 요금이면 STOP한다. 도구·고속처리·장기캐시·할인을 추가하지 않는다. [전사 가격](https://developers.openai.com/api/docs/models/gpt-transcribe), [Terra 가격](https://developers.openai.com/api/docs/models/gpt-5.6-terra), [가격표](https://developers.openai.com/api/docs/pricing)

무료 월 정책은 승인 환율 기준 USD0.50 이하의 정수 원화, 일 한도≤USD1, 시험 유료구매 예산0으로 설정한다. `budget.plan()`의 실제 권리 기반 cap이 USD1을 넘으면 전송 전 거절한다. 계산값을 덮어쓰지 않는다. cap을 일부러 초과하는 유료 시험은 하지 않는다.

## 필요한 최소 추가 작업

**로컬 진입점 하나와 회귀시험**이 필요하다. 실행 명령은 아직 미완성이다.

- 기존 gateway·계정 서비스·관리자 HTTP·controller·budget·공식 provider·token counter·FFmpeg를 새 DB에 조립하고 127.0.0.1에만 연결한다. 기존 시험의 가짜 공급자/인프라를 실제 연결로 오인하지 않는다.
- 명시적 `CLOSED_TEST` live 승인으로 실행한다. `publicLiveBoundary.ts`와 PUBLIC guard는 변경하지 않으며 운영 모드를 바꾸지 않는다. 합성 인증은 로컬 시험에만 사용한다.
- 입력 SHA·프로젝트·상한·횟수를 실행 영수증에 결속하고 전송 직전 시도를 원자적으로 기록한다. 기존 정산 로직은 재사용한다. 자동 동기화·메일 발송은 시작하지 않고 알림은 pending으로 남긴다.
- 실제 dispatch/수치 usage 계측과 비밀 배제 출력만 추가한다. 기존 모의5개 시험 및 잘못된 프로젝트·cap 불일치·인프라 불명확·소진 횟수·재시작·HTTP 오류 회귀와 TypeScript를 통과시킨다.

진입점·입력 검증 후 정확한 명령을 확정한다.

## 실행·판정·중단

1. 승인, 고정 SHA/공개 입력, 새 DB, 단가, 실제 프로젝트/키·인프라 증거를 확인한다. 조직/프로젝트 cap·사용량 기준점은 읽기 전용으로 먼저 확인한다.
2. 관리자 resume가 실제 프로젝트 cap 동기화와 GET 확인을 완료해야 한다. cap 변경 실패·불명확이면 모델 호출0으로 종료한다.
3. ASR≤1회 성공 후에만 token-count≤1회와 Terra≤1회를 순차 실행한다. 모든 요청은 동일 승인 프로젝트·유일 작업 ID를 쓴다. 사용량·모델·결과 불명확이면 즉시 HOLD한다.
4. 관리자 stop 후 새 작업의 외부 전송0, 성공 작업의 중복 재청구0, 화면 값과 동일 예산/권리 원장 일치를 확인한다. 공급자 전송 전후 횟수·예약/추정액을 기록한다.
5. cap과 프로젝트/시간 한정 공식 비용·사용량을 다시 읽는다. 지연되면 `PENDING_BILLING`; 필요 시 나중에 읽기 대조1회만 허용하고 모델 호출은 추가하지 않는다. 비용0 즉시 표시는 무과금 증거가 아니다.
6. `LOCAL_LIVE_CONTROL_VERIFIED`와 공식 청구 대조 `BILLING_RECONCILED`를 구분한다. 운영 공개 PASS로 올리지 않는다.

전송 후 실패는 승인1회 소진이다. 예약 환급·새 DB/job 초기화 금지. stop은 이미 전송한 요청의 과금 취소가 아니다. HOLD·DB·증거·승인값 이하 cap을 보존하고 재개·cap 삭제·상향 복원하지 않는다.

보고서는 SHA, 시각, 모델, endpoint 종류, 실제 횟수, cap/readback, 디코딩 길이, 숫자 usage, request ID 해시, 예약·추정·공식 비용을 분리해 남긴다. 키·토큰·개인 경로·고객 UID·원시 오류/관리자 응답은 제외한다.

## 최소 승인 범위 — 답변 대기

전용 프로젝트1개, 추가 USD1 이하, ASR1·Terra1·token-count1, retry0, cap 최대USD1 변경/읽기·비용 조회. 로컬 합성 DB·공개 입력만 사용한다. 조직·운영 설정·운영 DB·메일·배포·결제·앱 작업 금지. 관문 실패 시 STOP하고 REVIEW 제출.
