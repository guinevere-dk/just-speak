# RELEASE-004-PUBLIC-CAPACITY-15 — ASR 전체 디코딩 길이 × canonical 전송 일치 (비운영)

- **상태: READY — ChatGPT 발행 / Codex 착수 대상 단 하나.**
- **권장 모델: GPT-6 Astra / High.** 코드 경로가 오디오 파서·자식 프로세스·비용 보호 경계를 건드리므로 단순 문서/저가 모델로 낮추지 않는다. 실행 모델/추론은 결과보고서에서 실측 가능 여부와 구별한다.
- 베이스: `codex/isolated-learning-transfer`, **최신 원격 HEAD fetch + clean/ff-only 검증 후** 착수. ChatGPT CAPACITY-14 검토를 포함한 현재 상태를 읽는다. HEAD 임의 reset/cherry-pick 전체 병합 금지.
- 먼저 읽기: [CURRENT](../CURRENT.md), [CAPACITY-14 ChatGPT REVIEW](../reports/RELEASE-004-PUBLIC-CAPACITY-14-CHATGPT-REVIEW.md), [CAPACITY-14 RESULT](../reports/RELEASE-004-PUBLIC-CAPACITY-14-RESULT.md), [CAPACITY-13 RESULT](../reports/RELEASE-004-PUBLIC-CAPACITY-13-RESULT.md); `src/server/accounts/accountAiRoutes.ts`, `accountCostAuthority.ts`, `src/server/betaRequest.ts`, `src/server/serverOpenAiAdapters.ts` 및 연결 fake provider/시험.
- 목표는 **실제 과금 길이를 조작할 수 있는 클라이언트 음성 길이/메타데이터에 의존하지 않는 ASR 선예약 후보**다. 제품/운영 AI를 켜라는 지시가 아니다.

## P0 관문 — FFmpeg 실행 신뢰/격리부터 확인

1. 사용할 FFmpeg/ffprobe(필요하다면) 실행파일을 **검증된 배포 출처·버전·고정 SHA 또는 신뢰된 패키지 서명**으로 특정한다. 기존 PATH의 미확인 바이너리, 새로 다운로드한 미검증 바이너리, 임의 자동 설치를 실행하지 않는다.
2. **OS 수준 일회용 격리**를 실제로 증명한 경우에만 FFmpeg를 실행한다. 네트워크 불가, 사용자 홈/소스 외 비밀정보/키/Firebase/운영 DB/녹음 접근 불가, 입력은 테스트가 만든 합성 파일/메모리만, read-only 실행파일, 임시 출력만, 제한된 사용자/파일시스템, 자식 프로세스/CPU/RAM/시간/출력 크기 상한, 종료 시 정리를 증거로 남긴다. CLI 옵션 `-protocol_whitelist` **만으로 OS 격리 충족 판정 금지**.
3. 증명이 불가능하면 **모든 ffmpeg 실행·다운로드·설치 전에 중단**한다. 단, 안전한 소스 후보·주입 mock decoder·순수 TS 계약 시험은 계속 가능하다. 결론을 `RUNTIME_BLOCKED / SOURCE_CANDIDATE_ONLY`로 분리해 보고하며, 합성 decoder 결과를 'FFmpeg 실검증'으로 표현하지 않는다.
4. 사용자의 실제 녹음/사진/개인정보·운영비밀 파일을 탐색·열람·복사·삭제·업로드하지 않는다. 실패했다고 격리 제한을 풀거나 유효하지 않은 A/V를 성공 처리하지 않는다.

## 소스 구현 (허용 범위: 격리 후보와 테스트)

1. 기존 Account transcription 입력 경로에서 **클라이언트 `duration_ms`, 컨테이너 duration, fast probe, `-t`로 자른 결과**를 비용 증거로 사용하지 않도록 fail-closed 측정 인터페이스를 추가한다. M4A는 헤더/metadata만 보지 않고 **전체 오디오 샘플을 끝까지 디코딩한 성공 결과**가 있어야 길이를 확정한다.
2. 입력 허용 계약을 명시한다. 파일 크기·MIME·magic·제한된 포맷, 정확히 한 개 오디오 stream, 영상/첨부/외부 참조/다중 audio/깨진 구조/무음 0샘플/무한 프레임/거짓 duration/trailing payload를 어떻게 처리하는지 검증한다. 위험하거나 불명확하면 거부한다. 임의 URI/path, network protocol, shell interpolation, 자식 프로세스 옵션 삽입, stderr의 민감정보 출력 금지. `pipe:0` 같은 통제된 입력/출력을 사용하되 **OS 격리를 전제**한다.
3. 디코딩 표준을 고정한다(예: mono 16kHz signed PCM 16-bit). **PCM sampleCount / sampleRate**에서 길이를 계산하고 모든 스트림 처리의 정상 EOF를 확인한다. 기존 정책상 더 짧은 녹음 제한이 있으면 보존하고 절대 상한은 **180초 이하**로 제한한다. 표준 16kHz/s16/mono라면 180초 출력은 **5,760,000바이트**이며 상한 초과는 자르지 않고 전체 요청을 거부한다. 검사 전 input/output/stream 메모리·disk 상한을 강제한다.
4. decoder의 성공 증거에는 버전/실행 검증 수준, 원본 SHA-256, canonical audio SHA-256, sampleCount/rate/length, full-read/exit0, 제한 통과 여부를 담되 **음성·원문·이메일·API key·개인 절대경로는 로깅하지 않는다**. 결과를 고객/서버가 수정할 수 있는 자유 필드로 만들지 말고 서버측 immutable receipt 또는 내부 binding을 사용한다.
5. 가장 중요한 조건: **계량된 바로 그 canonical 오디오 바이트만 fake gpt-transcribe 전송 경계에 도달**하도록 연결한다. 계량 후 원본 오디오로 다시 바꾸는 경로·TOCTOU·다른 hash/filename/mime/모델로 dispatch하는 경로는 차단한다. 기존 `gpt-transcribe` 모델·실제 출력을 유지한다. WAV 등 지원 형식으로 감쌀 경우 바이트·길이·MIME가 검증 대상이며 **실 provider 호환을 검증했다고 주장하지 않는다**.
6. Account 비용 견적은 현재 `SYNTHETIC_ONLY` ASR에서 분리된 **검증 근거 타입**을 사용한다. mock decoder 영수증은 `NODE_ENV=test`와 명시적 fake provider 한정; 실 FFmpeg 증거가 없으면 운영에서 수용 불가. 서버가 decode를 await 하는 동안 CAPACITY-14와 같이 인증/동의/가입 정원/PENDING·권리·환불·삭제/maintenance·readiness를 재검사하고 **고객 권리 예약 → 비용 선예약 → 결과 claim → ASR dispatch** 순서를 깨지 않는다.
7. 기존 result retained/retry/recovery는 다시 디코딩하거나 중복 청구하지 않도록 보존한다. 종료/취소/시간초과/오디오 한도 실패/서버 crash의 unknown outcome에는 무조건 낙관적 비용 반환 금지; 증명 가능한 미전송만 해제한다. 동일 writer와 분산 writer의 보증 범위를 명시한다.
8. `practice_analysis` 비용 지원·모델 변경은 이번 범위 밖이다. 현재 503 fail-closed 유지. AnswerGeneration mock 계수·payload parity·1200 출력 상한·일월/per-request 비용, 5/15/30 유료권/무료 월3회·RTDN·환불·삭제·유지보수와 admission 500 동작 변경 금지.

## 필수 테스트/결과

- 합성 M4A fixture(실행 가능 조건에만)를 짧은 정상 오디오, 180초 경계 전후, VBR, 허위 컨테이너 길이, 다중 audio/영상 stream, 잘림/CRC/구조손상, metadata tamper, 고의 trailing extra audio, 유효하지 않은 MIME/확장자/매직 등에 적용한다. 거짓 duration으로 **더 싼 견적을 획득하는 경우 0건**. 테스트 출력물만 임시 생성하며 실 사용자 음성 없음.
- codec/decoder 자체를 mock한 **순수 TS unit tests**는 FFmpeg 실행 실패와 구분한다. 합성 HTTP/SQLite 경계: 측정→권한·ready 재검증→권리/비용 예약→fake upstream, retained replay, 측정 중 세션 revoke/탈퇴/환불/maintenance/abort, 동시성/크기/시간 한도, 같은 바이트 SHA parity, 다른 바이트 거절. 실패시 새 AI dispatch·paid debit·cost reserve 0(이미 예약된 미확인 지출 예외는 유지).
- child process: 고정 argv·no shell, no network/FS access(실 OS 격리 증거가 있을 때만), stderr 제한·출력 크기/시간 제한·SIGKILL/정리·종료코드 오류·부분 PCM·stream drift 안전 실패 시험.
- 전체 적용 가능 회귀, `tsc --noEmit`, workspace:check, git diff --check; 결괏값은 초기/최종을 구분하고 테스트 건수 중복 합산 금지. 독립 CI 미실행이면 별도 표시.
- 결과보고서 `coordination/reports/RELEASE-004-PUBLIC-CAPACITY-15-RESULT.md`와 안전하게 정규화된 VALIDATION JSON, `coordination/CURRENT.md`를 REVIEW로 업데이트. 각 주장에 **source-only / mock / trusted isolated FFmpeg runtime / actual OpenAI (이번 0회)** 라벨을 붙인다.
- 차단 시에도 우회·권한 확대 대신 구체 증거와 최소 차기 복구 경로를 제시한다.

## 절대 금지·종료

- 운영 OpenAI API 계수/전사/생성, 유료 실제 호출·실결제, Play/Render/Firebase/운영 DB·실고객 데이터 접근/변경, secrets/P12/DPAPI/디바이스/기존 캐시 열람·수정, Android 빌드·서명·AAB·업로드·배포. 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad` 원본 보존.
- feature 기본 OFF, `PUBLIC live` 차단, **PRODUCTION_NO_GO / AAB_READY=false / PUBLIC_COST_CLOSURE=false**, signed AAB 0/1·release graph 0/1 미소진, TASK-026/028·Track B HOLD.
- **한 TASK만 수행**하고 GitHub 별도 작업 브랜치/현재 협업 브랜치의 보존 계약을 따른다. 소스/보고/검증을 REVIEW로 push, 원격 SHA 일치를 확인한 후 종료. ChatGPT 후속 PASS/REWORK 전에 CAPACITY-16 자율 시작·main 병합 없음.
