# RELEASE-004-PUBLIC-CAPACITY-16 — 실제 M4A 컨테이너 파서·AAC corpus 검증 (FFmpeg 전체 디코딩 불필요)

- **상태: READY / Codex 단일 다음 TASK.**
- **권장 모델: GPT-6 Astra / High.** ISO BMFF 박스·오디오 sample table·비용/권한 경계를 함께 다루는 고위험 파서 작업이므로 이번 한 번은 강한 코드 검토를 권장한다. 실제 사용 모델/추론 실측은 분리 기재.
- 브랜치 `codex/isolated-learning-transfer`. 최신 원격 fetch→clean/ff-only 확인. main 병합·과거08 후보 통째 merge/cherry-pick·HEAD rollback 금지.
- 선행: [CURRENT](../CURRENT.md), [CAPACITY-15 REVIEW](../reports/RELEASE-004-PUBLIC-CAPACITY-15-CHATGPT-REVIEW.md), [CAPACITY-15 RESULT](../reports/RELEASE-004-PUBLIC-CAPACITY-15-RESULT.md), [VALIDATION](../reports/RELEASE-004-PUBLIC-CAPACITY-15-VALIDATION.json), `src/server/accounts/accountAsrEvidence.ts`, `tests/helpers/mockM4a.ts`, `accountAiRoutes.ts`, `accountCostAuthority.ts`, `src/server/betaRequest.ts`, `serverOpenAiAdapters.ts`.
- 목표는 mock JSON이 아닌 **서버가 받은 실제 형식의 M4A/MP4 컨테이너**에서 재생시간을 유도하는 최소 구현·검증이다. 사용자 화면 타이머는 건드리지 않는다. **매 요청 FFmpeg 전체 디코딩으로 복귀하지 않는다.**

## 실제 입력 증거 (진입 관문)

1. 먼저 디코딩 가능한 AAC 오디오가 들어 있는 **저작권/라이선스가 명확한 비개인 합성 초단편 M4A fixture**를 확보할 수 있는지 확인한다. 출처·재사용 조건·byte length·SHA-256·생성 도구/인코더 증거를 명시. 사용자 녹음·개인 파일/키/앱 실기기 녹음 탐색·반출 금지. 가능하면 0.1~3초 무음/톤 등 원본 없는 작은 파일 사용.
2. 이 파일의 구조를 **독립 표준 구현/검증 방법**으로 교차 확인한 증거를 남긴다(코덱을 실제 재생 검증했다는 주장은 재생 증거가 있을 때만). 임의 실행파일·패키지 자동 설치/다운로드 금지. 기존 신뢰 가능한 pure TS/JS 로컬 환경을 먼저 조사한다. 새 파서 의존성이 정말 필요하면 출처·고정 버전·무결성·라이선스·postinstall/network·운영 번들 크기/취약성까지 사전 검증하고 기존 dependency lock/보존 계약을 따른다. 조건 미충족 시 설치 없이 BLOCKED.
3. 재현 가능한 진짜 AAC fixture가 준비되지 않으면 **기존 mock fixture를 실제 M4A라고 재명명하지 않는다.** 소스 후보/테스트를 제출할 수 있으나 `REAL_M4A_RUNTIME_NOT_PROVEN`으로 명확히 종료. 이전 CAPACITY-15 391 mock PASS는 유지.

## 구현 요구

1. `MockM4aParser`와 `MOCK_ASR_TIMELINE`을 실제 오디오 길이 증거와 **명확히 분리**한다. 운영 계량 승인/기능 ON은 이번에 금지. 테스트에서만 실제 입력 parser의 결과를 검증된 fixture에 연결한다. 거짓 evidence tag를 억지 cast하거나 `NODE_ENV=test` 검문을 제거하지 않는다.
2. 서버로 받은 `Buffer`만 읽고 **nested ISO BMFF 구조**를 제한된 범위로 검사. `ftyp`, `moov`/`trak`/`mdia`/`minf`/`stbl`, `stts`, `stsz`, `stsc`, `stco/co64`, `mdhd`, `hdlr`, `stsd`(AAC mp4a)를 실제 파일에서 대조한다. 알 수 없는 edit list/외부 data ref/fragmented `moof`/encryption 등은 명시적으로 거부. byte offset/size와 sample arithmetic를 BigInt 또는 검증된 safe integer로 안전하게 처리한다.
3. **파일 전체를 참조할 수 있는 한 개 AAC audio track**만 허용하고 정확한 sample count·offset·`mdat` 안의 범위·duration/time scale을 확인한다. 추적할 수 없는 청크/중복/범위초과/가짜 길이/트랙 혼합을 거부한다. 실제 M4A에 흔한 합법적 `free`, metadata, padding 등은 무조건 `ftyp+mdat+moov` 세 box만 허용하던 mock envelope 때문에 잘못 거부하지 않도록 진짜 fixture로 호환성을 검증한다. 다만 미검증 box를 무제한 허용하지 않는다.
4. 파일 header duration 또는 앱 `duration_ms` 단독으로 길이를 믿지 않는다. `stts` sample timeline 등 서버 검증 결과만 최대 **180초**(더 엄격한 현행 제한은 보존) 판정에 사용. 미확정이면 upstream 전 거부. 컨테이너 검증은 **AAC 전체 디코딩·공급자 실제 청구 증명보다 약한 보증**임을 유지.
5. 현재 `reportedMs`의 타이머 과소신고 strict 비교가 코덱 패딩/반올림 때문에 정상 녹음을 거부할 수 있는지 실제 짧은 fixture와 합성 차이 데이터로 점검. 비용은 항상 최대 180초 예약이므로 앱 타이머를 비용 절감 근거로 사용하지 않는다. 작은 차이의 정책 변경은 근거·명시 테스트·회귀를 갖추고, 조작 파일을 허용하도록 완화하지 않는다.
6. 같은 업로드 바이트 원본 SHA-256 binding→고객 예약→비용 최대 180초 선예약→result claim→fake upstream 순서를 보존한다. 실제 사용자 AI 요청은 여전히 OFF. retained replay·PENDING·refund/deletion/consent·maintenance·시간초과/취소·인증과 admission 500 검문을 깨지 않는다. `MOCK_ASR_USAGE`와 실제 provider `usage.seconds`를 절대 혼동하지 않는다.
7. 사용량 반올림 위험을 별도 표기한다. CAP15의 `seconds===measuredSeconds` 정확 비교는 테스트 mock에서만 보장된다. 진짜 provider 응답을 보지 않은 상태로 임의 `±N` 허용 폭을 '운영 승인'하지 않는다. 사용량 누락/불일치 비용 180초 예약/HOLD 정책과 사용량 민감정보 로그 금지 유지.

## 필수 증거·시험

- 실제 형식 AAC fixture 최소 1개를 새 parser로 검사; 독립 구조 도구/표준 decoder 실제 교차검증을 했다면 그 실행 환경·증거를 따로 적는다. 불가능하면 진짜 fixture/독립 검증은 BLOCKED로 세분화.
- 합성 변형: 179.999/180/180.001초 등 시간 경계(허용되는 rounding 규격을 문서화), `stts` count vs `stsz`/chunk 불일치, `mdat` 밖/overflow, hidden/두 번째 audio track, video/외부 ref, edit list, 비정상 box size/extended size, free/metadata/padding, truncate, false `duration_ms`, VBR 형식, malformed input. 반드시 **거짓 짧은 시간으로 비용 우회 성공 0건**.
- 공급자/권리 synthetic HTTP + real temporary SQLite: 파서 지연/거부·세션 revoke·탈퇴·환불/RTDN·maintenance·취소 중 새 호출/중복 비용 0; 동일 원본 SHA; 최대 180초 예약 및 daily/monthly/per-request cap, unknown outcome HOLD; retained 출력 재호출0.
- 기존 무료 월3·비구독 5/15/30회권과 `monthly-33` INACTIVE, CAPACITY12~15 cost/count/admission/recovery/PUBLIC live 거부, `practice_analysis` 503 검증. TypeScript·workspace·diff·기존 가능 회귀; 초기/최종 시험 수 분리 보고.
- 결과물: `coordination/reports/RELEASE-004-PUBLIC-CAPACITY-16-RESULT.md`, 정규화 VALIDATION JSON, `coordination/CURRENT.md`. 결과를 **mock / syntactically valid real M4A / independently confirmed decoding / actual OpenAI(이번 0회)** 4등급으로 구분. 불확실성은 `PARTIAL / REVIEW` 또는 `BLOCKED`로 명시.
- 인코더/fixture/패키지 출처가 실제로 불가한 경우 재현 가능한 실패 이유를 보고하고 안전한 최소 후보만 제출. 실제 파일 없는 완성 주장 금지.

## 절대 금지·종료

- 실제 OpenAI 계수·전사·생성, 운영 API/키·P12/DPAPI·Firebase/고객 DB·실구매/Play/Render/실기기 접근, Android build/서명/AAB·배포, 사용자 녹음/파일 삭제·복제 금지. 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 기존 caches/08 후보 보존.
- 기능 기본 OFF, PUBLIC live 차단, **PRODUCTION_NO_GO / PUBLIC_COST_CLOSURE=false / AAB_READY=false**, signed AAB0/1·release graph0/1 미소진, TASK-026/028·Track B HOLD.
- 완료/차단 결과를 REVIEW로 push하고 원격 SHA 확인 후 **다음 TASK 없이 중단**. ChatGPT 단독 판정/다음 발행 전 CAPACITY-17·main 병합 금지.
