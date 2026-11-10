# RELEASE-004-PUBLIC-CAPACITY-15 — 녹음 길이 검증·최대 비용 선예약·ASR 사용량 대조 (비운영)

- **상태: READY / 2026-11-10 사용자 승인 간소화 개정.** 이 문서는 기존 'FFmpeg 전체 디코딩 필수' 지시를 **대체**한다. 같은 TASK, 새 TASK 동시 발행 없음.
- **권장 모델: GPT-6.1 Sol / High.** 경계가 좁아진 TypeScript/계약·비용 회귀 작업이다. 실행 모델/추론 실측 여부는 Codex가 분리 보고.
- 브랜치: `codex/isolated-learning-transfer`. 최신 원격 fetch→clean/ff-only 확인. 기존 사용자/다른 세션 작업·HEAD·원본·증거를 보존하고 무단 rollback/전체 merge 금지.
- 참조: [CURRENT](../CURRENT.md), [CAPACITY-14 ChatGPT REVIEW](../reports/RELEASE-004-PUBLIC-CAPACITY-14-CHATGPT-REVIEW.md), [CAPACITY-14 RESULT](../reports/RELEASE-004-PUBLIC-CAPACITY-14-RESULT.md). 구현 전 `src/server/betaRequest.ts`, `serverOpenAiAdapters.ts`, `accounts/accountAiRoutes.ts`, `accountCostAuthority.ts`, 합성 ASR·비용·retained/recovery 테스트를 확인한다.
- 배경: 화면 녹음 타이머는 사용자를 위한 경과시간이다. 현재 `parseBetaRequest`가 `duration_ms`를 클라이언트에서 받아 ASR `audioAsset.duration_ms`에 넣는 사실을 보존한다. 이는 **과금·최대 길이의 신뢰 근거가 아니다.** 매 요청 FFmpeg 전체 디코딩은 현재 출시 전 위험·비용 대비 과한 구현이다.

## 구현 우선순위

1. **화면 타이머 그대로 유지.** Android 녹음/마이크/UX 코드를 수정하지 않는다. `duration_ms`는 표시·진단·이상치 탐지 참고값만 허용하며 고객이 보낸 값으로 비용을 낮추거나 180초 이하라고 확정하지 않는다.
2. **서버가 받은 오디오 파일을 가볍게 검증.** 기존 요청 크기·MIME·MP4 `ftyp` 검사를 보존하고, 가능하면 검토된 서버측 M4A/MP4 parser로 오디오 track 개수·코덱·sample timeline/`stts` 등으로 길이 범위를 독립 산출한다. 단순 파일 크기, `mvhd` 같은 헤더의 자칭 duration 하나, 클라이언트 값만으로 신뢰 길이를 만들지 않는다. parser가 오버플로/불분명/손상/다중 stream/외부 참조/긴 음성/트레일링 오디오를 발견하거나 **최대 180초 이하를 합리적으로 검증할 수 없다면 전송 전 거부 또는 HOLD**한다. 현재 더 작은 제한이 있으면 유지한다. 컨테이너 검증과 실제 full decode를 동일 수준의 보증이라 주장하지 않는다.
3. **최대 비용 선예약:** 비용/정원 단일 원장·기존 요율 승인·전역/일/월/요청 상한을 유지한다. ASR 예약비는 신뢰 경계에서 허용한 **최대 180초 전체**(및 필요 정책 마진)를 적용한다. `duration_ms`가 1초라고 주장해도 180초 한도를 우회할 수 없어야 한다. 사전 비용 예약 금액이 정책보다 크면 AI dispatch 전 거부. 기존 유료회수·무료 월3회·환불/삭제·작업 예약 순서를 변경하지 않는다.
4. **provider usage 대조 인터페이스:** OpenAI 공식 transcription 응답은 `usage`에 `{type:'duration', seconds}`를 **포함할 수 있다(선택 필드)**. `gpt-transcribe` 결과의 실제 `usage.seconds`가 있는 경우에만 신뢰성·비음수 유한·요청 상한과의 일치·모델을 검증하고 안전하게 통계 기록한다. 미반환·예외 타입·초과·서로 다른 값은 실제 이용량 확정으로 기록하지 않고 보수적인 예약/HOLD를 유지한다. **사전 발송한 OpenAI 과금을 사후 응답으로 취소할 수 없으므로**, 사용량 응답만으로 사전 길이 안전검증을 대체하지 않는다. mock 응답과 진짜 provider 응답을 엄격히 구분한다.
5. 실제 upstream에 전달할 **원본 M4A 바이트의 SHA-256 binding**을 측정/검증/dispatch 경계에서 확인한다. 전송 전 바이트·MIME·파일명/모델 교환·TOCTOU를 차단한다. 이번에는 PCM/WAV 변환·인코딩 변경·전체 재디코딩을 요구하지 않는다. 검증된 업로드 바이트를 변조 없이 기존 fake ASR provider로 전달한다.
6. **비운영 후보:** `NODE_ENV=test`와 주입 fake provider/합성 오디오·합성 parser로 연결하고, 실제 작동하지 않는 경로를 운영 가능이라고 표기하지 않는다. 검증된 trusted parser가 없으면 source-only adapter/test 및 `PARSER_RUNTIME_NOT_PROVEN` 차단 결과를 제출한다. FFmpeg/ffprobe 다운로드·설치·실행이나 OS 격리 증명은 이번 필수 작업이 **아니다**. 더 복잡한 진단이 필요한 경우 후속 별도 P0에 남긴다.
7. **기존 권리·예산·안전 관문 보존:** 계수/오디오 검증 await 중 auth/session revocation·참여동의/가입 승인·PENDING·구매권/환불·maintenance/readiness 다시 확인. 권리 예약→비용 상한 예약→결과 claim→fake ASR 호출 순서, retained 결과 재호출/재과금 금지, unknown provider outcome 비용 HOLD 유지. 서로 다른 고객·비용 원장 트랜잭션, 멀티호스트 보증을 과장하지 않는다. AnswerGeneration Terra mock count parity·`practice_analysis` fail-closed 503은 불변.

## 검증 필수

- **파일/시간:** 합성 정상 짧은 M4A, 180초 경계 전후, 앱의 타이머와 서버 길이 불일치, 1초 위장/긴 파일, 다중 audio/video track, 깨진 box/truncation/overlap/overflow, 변조된 `duration_ms`, MIME·magic/용량, VBR, container metadata 과소신고. 검증 못 할 경우 성공 대신 거부·HOLD; 단순 mock parser는 실제 codec 검증이라고 부르지 않는다.
- **비용:** `duration_ms=1000`이어도 최대 180초 비용 선예약; 사용자 잔여횟수/비용 한도 초과·이중 요청·경합에서 dispatch0; provider `usage.seconds` 정상/누락/왜곡/초과/0/NaN·다른 타입, unknown outcome 보존. 실제 청구/사용량은 이번에 0회.
- **HTTP/SQLite 회귀:** 업로드→서버 검증→고객·비용 선예약→fake transcription, payload SHA 일치, retained replay, 탈퇴/동의철회/세션 만료/환불/maintenance 중 검증 대기, 타임아웃·취소·재시작. 다중 writer/owner는 별도 P0.
- 5/15/30회권(₩2,900/₩6,900/₩11,900), 무료 월3회, `monthly-33` INACTIVE, RTDN/환불/삭제·CAPACITY-12/13/14 보호 회귀. 최종 선택 테스트 수/실패/제외 명확히 기록, TypeScript·workspace·diff 검증.
- 공식 문서상 `usage.seconds` 선택 필드·요율은 사실로 기록하되 **모델/계정 실 API 호환 또는 정확한 과금 보증으로 표현하지 않는다**. 외부 운영 API는 호출하지 않는다.

## 결과·제한

- `coordination/reports/RELEASE-004-PUBLIC-CAPACITY-15-RESULT.md`, 정규화된 VALIDATION JSON, `coordination/CURRENT.md`를 REVIEW로 push. 구현/소스만·mock parser/HTTP·독립 실제 parser·실 OpenAI(이번 0회)를 구분하고 문제와 다음 최단 해결책을 제시한다.
- 기존 사용자 녹음·개인 파일·secret/API key/P12/DPAPI/Firebase/운영 DB/실결제/Play/Render/기기를 열람·변경하지 않는다. 앱88·runner·08 후보/캐시 불변. 실제 OpenAI 전사/생성/계수0, FFmpeg 호출0, Android 빌드·서명·AAB·배포0.
- **PRODUCTION_NO_GO / AAB_READY=false / PUBLIC_COST_CLOSURE=false**, feature 기본 OFF, PUBLIC live 우회 차단, signed AAB0/1·release graph0/1 미소진, TASK-026/028·Track B HOLD.
- **이 TASK 하나만 진행**하고 원격 SHA 대조 후 중단. ChatGPT 판정 전에 CAPACITY-16 자율 착수·main 병합 없음.
