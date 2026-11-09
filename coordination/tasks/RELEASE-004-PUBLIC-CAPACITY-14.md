# RELEASE-004-PUBLIC-CAPACITY-14 — 공식 입력 토큰 계수와 실제 생성 요청 일치 (비운영 후보)

- 발행: **ChatGPT / 2026-11-10 KST**
- 상태: **READY — Codex 착수 가능**. 결과는 **REVIEW**로 제출하고 중단. Codex는 PASS/다음 TASK 자동 발행·착수 금지.
- 권장 모델·추론: **GPT-6 Astra / High**. 공급자 요청 본문 정합성·비용 원장·개인정보 경계를 함께 검증하는 보안 작업.
- 브랜치: `codex/isolated-learning-transfer`, ChatGPT CAPACITY-13 검토 `0df1aba3f3579782f25ba6f1494f309f4c72c4db` 이후 **최신 원격 clean/ff-only**에서 시작. `coordination/CURRENT.md`가 CAPACITY-14 READY인지 대조.
- 선행: `CAPACITY-13` 구현 `5e7727530bd3e55f5760e5c0b0b3be5548068575`, 제출 `7be72c38e381419c2c41f883f6a088ae06e6e53e`, [ChatGPT 검토](../reports/RELEASE-004-PUBLIC-CAPACITY-13-CHATGPT-REVIEW.md), [13 RESULT](../reports/RELEASE-004-PUBLIC-CAPACITY-13-RESULT.md). 08 참고 후보 `e040fe2240a8167e478e4b2b7ac23bcada154d6b`는 **읽기 전용**.
- 출시 상태: **`PRODUCTION_NO_GO`, `PUBLIC_COST_CLOSURE=false`, `AAB_READY=false`**. 실제 입력 계수·운영 연결 미검증이므로 제품 기능은 기본 OFF, PUBLIC live 시작 금지.

## 목표 (이번 단계의 명확한 상한)

CAPACITY-13은 비용 선예약이 먼저 실행되게 만들었지만, `AccountCostGate.measure`는 신뢰된 **`SYNTHETIC_ONLY` fixture**다. 이번에는 **Responses API의 공식 `POST /v1/responses/input_tokens`를 사용하는 서버 전용 입력 계수 어댑터를 소스에 구현하고, Terra AnswerGeneration의 실제 생성 요청과 계수 대상이 동일함을 합성에서 증명한 뒤 비용 선예약 경로에 연결**한다.

**실 OpenAI API 요청 0회**, 진짜 토큰 청구·모델/권한/가격 호환 확인은 여전히 미검증이라고 표시한다. mock 결과를 실제 provider 증명으로 승격시키거나 `NODE_ENV=test`를 운영에 배포하지 않는다.

- 공식 근거: [OpenAI Counting tokens](https://developers.openai.com/api/docs/guides/token-counting), [Get input token counts API](https://developers.openai.com/api/reference/resources/responses/subresources/input_tokens/methods/count).
- 공식 API가 `input_tokens`를 반환한다는 것은 문서로 확인됐다. 그러나 **현재 프로젝트의 gpt-5.6-terra + 구조화 JSON schema + 정확한 요청 계약에 성공한다는 실측은 없다**. 실제 지원·호환을 추정해 통과시키지 말 것.
- 현재 PUBLIC 사업 규칙은 무료 월3회 + 만료 없는 **비구독 5/15/30회권**(₩2,900/₩6,900/₩11,900). `monthly-33` 구독은 INACTIVE. 08의 총33회·월 구독 전제/상품 복귀 금지.

## A. 원 요청과 계수 요청의 단일 원천

1. `serverOpenAiAdapters.ts`의 실제 Terra AnswerGeneration 요청 본문 구성 경로, `src/config/aiModels`, prompt revision, 모든 시스템/사용자 입력, 연습 목표, schema/text format, 출력 상한, reasoning/response storage를 먼저 조사한다. `08`의 `OpenAiInputTokenCounter` 참고 구현은 읽기·선별 이식만 한다. 08 파일 통덮어쓰기·cherry-pick/merge 금지.
2. **하나의 정규화된 요청 구성 함수**에서 실제 `responses.create`에 보낼 완전한 입력·모델·schema를 만든다. 공식 count API 요청은 **같은 입력 구조로부터** 파생시킨다. count API가 허용하지 않는 출력 전용 필드를 제외할 경우 그 목록·근거·검증을 기록한다. 두 payload를 별도로 작성해 유지보수 중 서로 달라질 수 있는 구조 금지.
3. **정확한 모델 매칭**: account cost quote의 모델 값, token-count body 모델, generation 실제 body 모델이 다르면 첫 요청 전에 거부한다. 사용자가 임의 model/prompt/schema를 보낼 수 없고 요청의 input hash/canonical revision 불일치 시 provider dispatch는 0회. 실제 API의 schema 계수 지원 여부를 현재 문서와 후보 코드로 판단하되 **실 호출 검증 미완료 표시** 유지.
4. `max_output_tokens=1200`의 전체 출력 상한과 전체 입력 계수를 비용 선예약에 반영한다. 출력 가시 문자열만 세거나 `글자수/4`, 클라이언트 `costTrace`, 계산되지 않은 schema/시스템 prompt를 싸게 처리하면 FAIL. 안전한 시계·가격 입력은 server authoritative이고 **합성 단위 요율은 실제 요율이 아님**.
5. `practice_analysis`는 현재 비용 quote가 거부하는 상황이다. 현재 제품의 허용 상태와 실제 모델을 코드/설정/승인 기록으로 대조하라. **승인된 별도 분석 호출이면 전체 입력 계수와 비용 견적을 같은 보호 아래 연결**하고 테스트한다. 승인되지 않은 분석 호출이면 명시적 fail-closed + 테스트·미지원 P0로 기록한다. 어떤 경우에도 임의로 Luna↔Terra 모델을 바꾸거나 무료 우회 경로를 만들어서는 안 된다.

## B. 안전한 서버 계수 어댑터·비용 선예약 연결

1. 공식 `/v1/responses/input_tokens` 대상의 서버 전용 `count` 메서드 및 **의존성 주입 가능한 fetch transport**를 구현한다. production default는 구성되지 않은 상태; 합성에서는 가짜 자격·로컬 mock만 이용한다. 실제 provider key·운영 secret·사용자 답변/녹음에 접근 금지.
2. **요청 제한**: 허용 HTTPS origin/path 고정, 임의 URL/redirect 거부, timeout≤5초, retry0, 동시 계수≤2, 응답 body≤4KiB, HTTPS/HTTP 상태와 `object='response.input_tokens'`·안전한 양의 정수 검증, AbortSignal 전파, 이중 응답·잘린 JSON/오류 body/서버 429/500·요율 미정/지원 안 됨 전부 fail-closed. 이 수치는 08 검토 후보의 가드로서 실제 성능 검증값이 아니다.
3. 계수 대상 입력·본문·토큰·API key를 오류/로그에 남기지 않는다. 계수도 이용자의 텍스트를 공급자에 전송하므로 개인정보 동의·저장금지·전송 경계가 없으면 실제 호출은 차단한다. 기존 `store:false`/답변 저장 금지 계약 보존.
4. `AccountCostGate.measure`가 현재 동기 fixture이므로 **검증된 비동기 계수 결과를 기다리는 경로**를 구현한다. body 검증→인증·admission 확인→계수(시간·취소·상한 적용)→최신 권리/로그아웃·삭제·maintenance 재검증→고객 예약→비용 영속 선예약→결과 claim→fake upstream 순서로, 계수 중 세션이 무효화되면 호출/차감0을 보장한다.
5. **증거 타입 분리**: 합성 count를 provider 실증으로 혼동하지 않게 타입/경로로 구분한다. 운영에서 `SYNTHETIC_ONLY`를 통과시키지 않고 계수 엔드포인트 실패·네트워크 미연결·모델 불일치 시 신규 AI 0회. 구 provider adapter로 직접 우회하거나 새 키/별도 예산 fallback을 허용하지 않는다.
6. 더 오래된 승인/결과와 이미 완료·보존된 ASR/답변 조회는 계수 요청을 다시 요구하지 않는다. unknown outcome 비용예약은 상한을 계속 점유하고 HOLD. 다른 비용·고객 DB 간 원자성을 거짓 주장하거나 비용 환급을 성공으로 간주하지 않는다.
7. public mode guard/Account test-only gate를 보존한다. **실제 LIVE provider dispatch·유료 추론·운영 cap/비밀 설정 변경은 이번 작업에서 계속 0회**다.

## C. 검증과 명확한 종료 기준

- **Payload parity**: 실제 생성 payload의 model·system instructions·사용자 transcript·한국어·coaching schema·revision 및 개인화 필드와 계수 payload의 관계를 구조 테스트로 고정. 소규모 합성 필드 하나가 달라져도 요청이 fail-closed 되는 부정 시험. JSON schema가 빠진 단순 텍스트 count의 성공으로 PASS 처리 금지.
- **Counter failure matrix**: 성공 mock, 401·403·429·5xx, 지연·Abort·redirect, malformed/oversize/wrong object/noninteger/0/overflow, 누락된 모델/schema, 변조된 input hash, 취소 직후 응답. 각 실패에 새 provider 호출·고객 debit·비용 예약이 0(이미 시작된 별개 정상 작업 제외)이어야 함.
- **동시성**: 계수 2건 초과가 원격 mock으로 나가지 않음, 처리 중 탈퇴·세션 만료·maintenance drain/구매환불이 최신 재검증에서 차단됨, 같은 job 재전송이 중복 계수/비용 차감·provider 재호출하지 않음. 필요 시 보수적 over-reserve는 허용하되 자동 환급 금지.
- **연결된 실제 합성 HTTP**: 명시적 Account cost candidate + admission + credit packs에서 count mock→단일 선예약→fake Terra upstream 1회 증명. 증거의 model·input hash가 다르면 0회; 5/15/30회권·free3·PENDING 및 기존 ASR 결과 복구는 변화 없음. `practice_analysis` 지원 여부 별도 판정.
- **회귀**: CAPACITY-13의 비용 원장·PUBLIC live 차단·Account admission·CreditPackGateway·RTDN/구매복구·삭제·AI settlement·maintenance, TypeScript noEmit, workspace:check, diff --check. 모든 최종 suite별 정확한 PASS/FAIL/중단 이력 기록. 전체 테스트를 돌릴 권한이 없는 환경이라면 제한/미검증 명시.
- **오프라인/보호**: mock fetch/local synthetic test 외 외부 API 호출0, 기존 제품/실DB/로그/녹음·키/서명/Play/Render/실사용자/앱 및 runner 원본·08 worktree 불변. 필요 없는 대규모 파일 복제·다운로드·삭제 금지.

## 반드시 남길 P0

- **ASR의 실 M4A 완전 디코딩 길이**는 이번 작업 범위 밖이다. 신뢰 FFmpeg 버전/해시/OS 격리/모든 PCM stream 검증 없이는 기존 합성 길이를 실로 간주하지 않는다. 공급자에는 검증된 원본과 동일한 canonical audio만 보내야 하며, 해당 구현은 이후 별도 TASK에서 수행한다.
- 공식 계수 endpoint의 **실 gpt-5.6-terra/schema 호환·가격과 API key 프로젝트 귀속**, 실 공급자 Admin cap/사용량, 정확한 영속 예산 운영자 증거/복구, 배포의 `VERORY_PRODUCT_MODE`·단일 key/worker, 앱 checkout 전 gate·legacy 이관/RBAC는 여전히 미검증. 이번에 실 API를 호출하거나 증원하지 않는다.
- 시작할 때 실 요율·월 조직 $15·500명 한도를 혼동하지 않는다. 요율 미정이면 합성 시험만 PASS 가능하고 PUBLIC 운영은 NO-GO 유지.

## 제출

1. `coordination/reports/RELEASE-004-PUBLIC-CAPACITY-14-RESULT.md`에 원/계수 payload 대응표·모델별 판정, 소스 변경/시험 증거, API 호출/키/개인자료/실비용0, P0 미완료 및 보호 SHA를 기록. 필요하면 검증 JSON/합성 시험 fixture도 제출.
2. `coordination/CURRENT.md`를 **CAPACITY-14 / REVIEW**로 바꾸고 기존 이력 보존.
3. 구현 커밋과 결과보고서 커밋을 분리해도 좋다. 일반 push 및 원격 SHA 일치 확인 뒤 **중단**. CAPACITY-15 발행·시작과 PUBLIC live/상품/Play/Render/AAB 배포·한도 변경 금지.
4. `AAB_READY=false`, signed AAB 0/1, release graph 0/1, TASK-026/028 및 Track B HOLD 유지.

**이번 인수의 PASS는 official token-count 계약을 반영한 비운영 소스 후보 PASS일 뿐, 실제 공급자 검증·운영 구매/AI 활성화 승인과 다르다.**
