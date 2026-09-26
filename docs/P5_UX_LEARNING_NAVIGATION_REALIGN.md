# P5-MVP-07B 구현 및 검증 기록

상태: **P5-MVP-07B PASS**. 허가받은 Flip5(SM-F731N / `R3CW70K1F9N`)에서 데이터 보존 교체 설치와 수용 검증을 마쳤다. 운영 Verified App Link 종단 검증은 사용자 지시에 따라 다음 private-beta RC 감사의 필수 항목으로 이관했다. MOCK ON / LIVE OFF / 외부 배포 미시작. 기존 P1B 변경과 beta.3 RC 산출물은 보존했다.

## A. CURRENT ARCHITECTURE FINDINGS — 수정 전 구조 감사

- 루트: App.tsx의 currentTab + activeScreen 상태. 말하기/노트 2개 탭이며 상세/설정에서 탭 제거. Home → InitialStoryScreen으로 이동해야 녹음 가능. 선택 질문만 루트에서 유지.
- 녹음: AudioService의 단일 expo-audio AudioRecorder. AAC/MPEG4 옵션을 Android용으로 펼쳐 전달, directory=document. UI 상태는 메모리에만 있고 종료 파일은 영구 Document 영역. 제출 실패 때 파일 유지. 재녹음은 새 파일 검증 후 이전 초안 삭제.
- pause/meter: 설치된 expo-audio 57.0.5 AudioRecorder.kt/AudioModule.types.ts에서 pause(), record()로 native resume, durationAlreadyRecorded로 일시정지 시간 제외, isMeteringEnabled/getStatus().metering 지원을 확인. 기존 서비스/화면에서는 미노출. 기존 duration 계산의 wall-clock max는 pause에 부적합.
- 재생: AudioService.playAudio가 플레이어 생성 후 재생, stopPlayback은 release. 기존 초기 녹음 화면에는 재생 UI가 없음.
- 질문: Topic → Family(답변 의도) → Variant. user_question_notes는 사용자/Family 고유. initial_stories는 노트당 하나의 불변 원본.
- 답변: question_learning_records.id가 정확한 제출 ID. 전사/오디오/추천 대본/JSON 결과를 각 행에 보존. note_current_answers는 노트 단위 선택 포인터. 상세는 지정 ID 또는 최신 한 건만 보여주고 연습은 노트 전체 집계.
- 연습: practice_sessions/attempts는 answer_version_id 및 질문 스냅샷 소유. 제출 ID 직접 참조 없음. UNIQUE(session_id,round_number), UNIQUE(idempotency_key), composite FK 유지 필요. 구 reading target=10, speaking target=1. Recall UI에서 명시적 ASR/분석 생성 가능.
- 표현: AnswerGenerationOutput.expressions의 english_expression / meaning_ko / usage_example. JSON에서 결정론적으로 추출 가능. 추가 AI 불필요.
- 설정: 학습 주제, 베타 코드 입력, 개인정보 안내. 주제 선호는 새 질문 카탈로그만 필터링하며 역사 자료와 독립.
- 인증: /api/v1/access에서 Bearer jmb 코드를 검증한 뒤 Android BetaCredentials(Keystore AES-GCM, no-backup)에 저장. Gateway는 서버 BetaStore의 SHA-256 해시/폐기 상태를 검사하고 요청 quota/concurrency를 적용. OpenAI key는 서버에서만 필요하며 앱 Bearer와 별개.
- 링크: Android MainActivity는 launcher filter만 보유. React Native Linking 및 verified HTTPS app-link 없음. 공개 endpoint는 just-speak-beta-gateway.onrender.com. 서버 활성화 구현/도메인 assetlinks 배포·서명 검증을 구분해야 함.
- UI: Feather, theme/primitives, 루트 SafeWindow + 독립 Modal SafeWindow, 560/680dp 최대 폭과 IME 기반 safe area가 있음.

## B. NAVIGATION

루트 목적지는 `말하기 | 답변노트 | 단어장 | 설정`이다. 하나의 하단 내비게이션이 모든 상세 화면 아래에 남는다. 각 탭을 마운트한 채 활성 화면만 표시해 질문, 목록 검색·정렬·주제, 답변 ID, 피드백/연습 영역, 대본 표시 상태와 스크롤을 유지한다. 답변의 명시적 변경은 피드백 영역부터 시작한다. Android Back은 상세→목록→말하기 순이며 녹음 중에는 같은 이탈 가드를 거친다.

## C. SPEAKING FLOW

질문 → 제자리 실제 녹음 → 일시정지/계속하기 → 마치기 → 재생 → 다시 녹음 또는 AI 피드백 받기 → 기존 전사/답변생성/분석 파이프라인 → 정확한 제출 ID의 답변노트.

- 공통 `RecordingDraft`가 native recorder 소유권, 진행 중 작업, 이전 초안, 저장 여부를 관리한다. 재녹음 성공 시 검증된 새 파일을 확보한 후에만 이전 미저장 초안을 정리한다. 저장된 파일은 정리 대상이 아니다.
- Document 영구 파일, native duration(일시정지 시간 제외), 실제 dB metering을 사용한다. 16개 막대는 실제 metering 값으로만 켜지며 가짜 음성 애니메이션이 없다. 파일이 없거나 비어 있으면 제출하지 않는다.
- 재생은 재생/일시정지/전체 길이/진행을 제공하고 화면 이탈 시 release한다. 마이크 사용 중에는 다른 기록의 재생을 막는다.
- 에뮬레이터에서 권한 첫 승인, 녹음 완료, pause/resume, 새 답변 제출, 재시작 후 원본 파일 재생을 확인했다. 에뮬레이터 무음 입력의 저장·시간 검증이며 사람 목소리 품질 검증을 대신하지 않는다.

## D. TAB-WHILE-RECORDING

활성 녹음에서 탭을 누르면 native pause가 먼저 완료된 뒤 확인창이 열린다. 이동 취소는 원래 활성 상태였을 때만 재개한다. 수동 일시정지 상태의 취소는 일시정지를 유지한다. 이동 확정은 미저장 녹음과 재생 자원을 정리한 후 이동한다. 에뮬레이터에서 이 세 경로를 확인했다. 비동기 시작 도중 이동, 연타, 이전 저장 파일 보존은 컨트롤러 테스트로 확인했다.

설치된 expo-audio Android는 foreground 시 paused recorder를 자동 재개한다. 따라서 background/잠금에서는 recorder를 종료하여 **미저장 초안**으로 보관하고 자동 집계·자동 제출·자동 재개하지 않는다. 연습에는 명시적인 ‘연습 저장’이 남는다. 권한 다이얼로그가 시작 도중 잠시 background를 발생시킨 경우, 시작 완료 후 실제 AppState가 active이면 종료하지 않는다. 전화/다른 앱의 오디오 포커스 등 기기별 중단은 Flip5 검증이 남았다.

## E. ANSWER NOTE DISCOVERY

최근 목록과 주제별 폴더, 질문·주제(한국어 표시명 포함)·전사·구조화 표현 검색, 최근/연습 적은 순/연습 많은 순을 제공한다. 각 행은 질문 Family가 아닌 제출 ID이다. 주제 폴더는 답변 수와 연습 합계를 보여준다. 설정의 새 질문 주제 선호는 기록 필터에 사용하지 않는다. 제출이 없는 예전 질문노트도 별도로 열 수 있다.

## F. ANSWER / FEEDBACK MODEL

`Topic → QuestionFamily → QuestionVariant → question_learning_records.id(제출 답변)`로 탐색한다. 질문 Family의 노트와 불변 최초 이야기를 유지하며 각 제출에 원본 오디오·전사·AI 출력·추천 버전을 보존한다. v6 소유권 테이블이 제출별 대본 선택과 연습을 연결한다. 새로운 추천 대본은 자동 선택하거나 기존 선택을 덮어쓰지 않는다. 같은 질문에 제출한 새 답변의 횟수는 0이며 앞선 답변의 횟수를 가져오지 않는다.

## G. MULTI-FEEDBACK UX

상단 이전/다음 버튼과 가로 스와이프 영역, `현재 / 전체` 위치 표시를 제공한다. 목록에서 열면 검색·정렬 결과의 순서를 사용한다. 세로 본문 스크롤과 충돌하지 않도록 스와이프는 상단 전환 영역에서만 처리한다. 본문은 피드백/연습 두 영역이며 각 답변의 읽기·말하기 횟수를 표시한다. 에뮬레이터에서 같은 질문의 여러 제출 전환과 앞선 답변의 1/1 횟수 보존을 확인했다. 새 제출이 이전 연습 영역에 열리던 문제를 수정했다.

## H. PRACTICE

- `AnswerPractice → saveAnswerPractice`는 AI 모듈을 가져오지 않고 DB/실제 녹음만 사용한다. 새 ASR/분석/품질보정/Recall 실행을 노출하지 않는다. 예전 분석은 읽기 전용이다.
- 활성 녹음 중 한 번이라도 대본이 보이면 읽기 1회, 활성 구간 전체에서 숨겨져 있으면 말하기 1회이다. 수동 일시정지 중에만 보고 다시 숨긴 것은 활성 노출로 집계하지 않는다. 재개 시 보이는 대본은 읽기로 분류한다.
- 정상 종료 후 한 트랜잭션으로 음성·회차·소유권을 저장한다. 오디오 ID 기반 멱등 키와 기존 `UNIQUE(session_id,round_number)`/멱등 제약을 유지한다. 10개의 개별 읽기 완료는 한 reading session을 완성하고 다음 읽기는 새 session을 연다.
- 단순 작성·선택·열람·재생·시작·일시정지·취소는 집계하지 않는다. 에뮬레이터에서 읽기 1회/말하기 1회를 저장했고 해당 연습 동안 Gateway AI 요청 수가 증가하지 않았다.
- 모호한 과거 기록을 최신 제출에 붙이지 않는다. 원본과 대본 선택 포인터를 보존하고 ‘이전 질문노트 기록’에서 미할당 기록을 볼 수 있다.

## I. VOCABULARY

저장된 `AnswerGenerationOutput(schema_version=1.0,status=ready).expressions`의 `english_expression`, `meaning_ko`, `usage_example`, `source_type`만 사용한다. 추가 AI·정규식 추측·가짜 예문은 없다. 영어 표현 trim+소문자와 한국어 뜻 trim의 쌍으로 중복을 합치고, 다른 뜻은 별도 항목이다. 각 항목은 원래 예문·주제·날짜·질문·제출 ID를 보존한다. 같은 표현에 여러 출처가 있으면 모두 제공한다. MOCK 결과는 ‘예시 응답’으로 표시한다. 검색과 주제 필터, 정확한 출처 답변 이동을 제공한다.

## J. PRIVATE BETA ACCESS

기존 정상 설정의 코드 입력을 제거하고 앱 버전 연속 7회 탭의 개발 도구 안으로 옮겼다. 이 제스처는 서버 이용 권한을 부여하지 않는다. 정상 설정은 학습, 개인정보·데이터, 앱 정보이며 서버 인증/한도/폐기 검사는 계속 필수이다.

새 흐름은 HTTPS `/activate#ref=…` App Link → `/api/v1/activate` 일회성 교환 → 설치별 임의 session ID 및 만료 credential → 기존 Android Keystore AES-GCM/no-backup 저장이다. 고유 기기 식별자·사용자 음성은 활성화에 전송하지 않는다. 초대 reference는 256-bit 난수이고 서버에는 hash만 저장한다. 기본 초대 15분, 최대 24시간; 설치 session 기본/최대 30일. 재사용·만료·폐기·형식 오류는 거부한다. 교환은 SQLite 트랜잭션이며 bearer/API key를 링크에 넣지 않는다. fragment는 웹 요청 경로에 포함되지 않는다.

활성화 경로는 1KB 본문 제한, 시간 제한, 전역 분당 20회·동시 2회 제한을 가진다. 기존 AI quota/concurrency/dispatch 경계는 유지한다. 운영 CLI는 초대 링크를 무시되는 로컬 파일로 한 번만 출력하며 stdout에 비밀을 쓰지 않는다. credential을 안전 저장하지 못했거나 앱 제거 후에는 새 초대가 필요하다.

Manifest/app.json에 exact HTTPS host/path와 autoVerify를 추가했고 서버는 실제 서명 SHA-256 fingerprint가 주어졌을 때만 `assetlinks.json`을 제공한다. **운영 서버에 이번 변경을 배포하지 않았으며 서명 fingerprint/도메인 검증/실제 클릭에 의한 자동 활성화는 미검증**이다. 단위·로컬 HTTP 테스트의 성공을 verified App Link 성공으로 간주하지 않는다. 기존 [Android App Links 규칙](https://developer.android.com/training/app-links/add-applinks)에 따른 운영 검증이 필요하다.

## K. VISUAL THEME

따뜻한 말하기 공간과 차분한 영어 노트 방향이다. 크림 `#FAF6EF`, 종이색 `#FFFCF7`, 잉크 `#302B27`, 테라코타 `#A4402C`를 사용한다. 말하기는 큰 질문과 원형 마이크·실제 입력 크기, 노트는 본문과 가는 구분선·날짜·명확한 제목 위계를 사용한다. Feather 선 아이콘과 기존 기본 글꼴을 유지했다. 기존 SafeWindow/IME, 560dp 말하기·680dp 읽기 최대 폭, 320dp/큰 글꼴에서 줄바꿈하는 선택 항목 기반을 보존했다. 타 제품의 그림·로고·화면을 복제하지 않았다.

## L. DATA MIGRATION

기존 체크포인트의 **로컬 보관 사본** `flip5-db-after/just_speak_v1.db`를 복제해 v5→v6을 두 번 적용했고, 이후 허가받은 Flip5에서도 동일 마이그레이션을 직접 검증했다. 보관 사본의 원본 hash는 유지했다.

| 항목 | 이전 | 이후 |
|---|---:|---:|
| 연습 회차 | 39 | 39 |
| 연습 세션 | 13 | 13 |
| 대본 버전 | 9 | 9 |
| 기존 선택 대본 포인터 | 7 | 7 |
| 오디오 메타데이터 | 14 | 14 |
| 최초 이야기 | 7 | 7 |
| 제출 답변 | 6 | 6 |
| 이전 AI 연습 분석 | 8 | 8 |

34개 연습 회차만 유일한 버전 증거로 제출에 연결되고 5개는 legacy-unassigned로 남는다. 과거 보고서의 ‘기존 음성 13개’는 그 체크포인트 시작 기준이며, 설치 직전 Flip5에는 오디오 행과 실제 파일이 각각 **14개** 있었다. 로컬 사본 검증 증거는 `.local-beta/ux07b/migration-report.json`이다.

| Flip5 실제 데이터 | 설치 전 v5 | 검증 후 v6 | 설명 |
|---|---:|---:|---|
| 질문노트 | 7 | 7 | 기존 노트 삭제 없음 |
| 제출 답변 | 6 | 7 | 같은 여행 질문에 MOCK 제출 1개 추가 |
| 연습 세션 | 13 | 15 | 완료 연습 3회 중 세션 2개 추가 |
| 연습 회차 | 39 | 42 | 읽기 2회, 말하기 1회 추가 |
| 선택 대본 포인터 | 7 | 7 | 기존 선택 유지 |
| 대본 버전 | 9 | 10 | 새 MOCK 제출 추천 버전 1개 |
| 오디오 메타데이터/실제 파일 | 14/14 | 18/18 | 제출 1개·연습 3개 추가 |

설치 전 기존 오디오 파일 14개의 SHA-256은 최종 스냅샷에서도 모두 같고, 기존 행은 의도된 노트 `updated_at`과 앱 실행에 따른 프로필 `last_active_at` 외에 변경이 없다. 주제 선호 행 hash는 복원 후 동일하며 FK 위반은 0이다. 새 제출의 오디오·대본과 기존 답변의 연습 3회는 각기 다른 제출 ID에 연결된다. 암호화된 기존 베타 credential과 상태 파일은 QA 후 원래 SHA-256(`36f2f0d0…`, `ff00145c…`)으로 복원했다. 증거: `.local-beta/ux07b/flip5/{pre,migrated,post,verified}-snapshot.json`, `compare.cjs`.

## M. FLIP5 VALIDATION

사용자가 2026-09-26에 Flip5 사용을 허가했다. 기존 앱과 07B APK의 package/signature 호환성을 먼저 확인했고, `adb -s R3CW70K1F9N install -r`로 표준 빌드와 localhost QA 빌드를 순차 교체했다. uninstall/clear/reset은 하지 않았다. 최종 설치는 **표준 07B debug APK**, `com.justspeak.app`, `1.0.0-beta.3` / versionCode 4이며 테스트 중 QA 주소와 ADB reverse는 제거했다.

| 필수 항목 | 결과 | Flip5에서 확인한 사실 |
|---|---|---|
| A 제자리 말하기·실제 미터 | PASS | 질문과 녹음이 같은 화면. 기존 사람 목소리 녹음의 로컬 사본을 다른 음량으로 재생해 무음 약 4칸, 보통 4~5칸, 큰 음량 약 6칸을 캡처. 타이머 증가. |
| B 녹음 pause/resume | PASS | native pause 상태·시간 정지, 계속하기 후 시간 증가, 종료·재생. 단순 녹음/정지로 연습 회차 증가 없음. |
| C 제출 전 재생 | PASS | 재생 진행·일시정지·재개와 1:46 길이 표시, 재녹음·AI 제출 버튼 확인. 재생 중 0:40까지 진행한 화면 보존. |
| D 재녹음 안전 | PASS | 기존 1:46 유효 초안에서 다시 녹음 후 취소하자 이전 1:46 초안과 재생 버튼 복귀. |
| E 활성 녹음 탭 이탈 | PASS | 즉시 pause, Speaking 유지, 확인창 표시. ‘계속 녹음’에서 active 재개, ‘이동’에서 미저장 녹음 폐기·선택 탭 이동. |
| F 수동 pause 탭 이탈 | PASS | 수동 pause 00:02에서 확인창 취소 후에도 00:02·pause 상태 유지. |
| G Home/잠금 | PASS | Home 및 화면 잠금 복귀에서 자동 재개·제출·집계 없음. 앱은 완료된 미저장 초안으로 복귀. 전화 수신은 만들지 않았다. |
| H 답변노트 탐색 | PASS | 최근/주제별, 최근·연습 적은·연습 많은 순, 전사 `home` 검색. 집 주제 비활성 중에도 기존 집 노트 목록에 남음; 전체 주제로 복원, 선호 행 hash 동일. |
| I 여러 답변·소유권 | PASS | 같은 여행 질문의 MOCK 신규 제출과 기존 제출을 1/3↔2/3으로 이전·다음 및 상단 가로 스와이프 전환. 새 답변 횟수 0, 기존 집 답변 연습만 10/1→12/2. 제출별 오디오/대본 FK 확인. |
| J 대본 표시 연습 | PASS | 실제 녹음·pause/resume·재생, 읽기 +1/말하기 +0. |
| K 대본 숨김 연습 | PASS | 실제 녹음·재생, 말하기 +1/읽기 +0. |
| L 중간 대본 열기 | PASS | 숨김 시작 후 active 상태에서 열자 ‘이번 연습은 읽기로 기록돼요’ 안내. 종료 시 읽기 +1/말하기 +0. |
| M 단어장 | PASS | 저장된 표현·뜻·예문·주제·출처 질문과 정확한 출처 답변 이동. MOCK 예시 표시. 탐색 중 AI 요청 없음. |
| N 설정/인증 | PASS | 4탭과 일반 설정 3개 그룹 확인; 수동 코드는 앱 버전 7회 탭 뒤 개발 도구에만 노출. 유효 QA 코드 서버 확인, 폐기 후 재확인 거부. |
| O 안전 영역/키보드 | PASS | Flip5 상태줄·하단 3버튼과 주요 화면 분리. 답변노트 검색 및 대본 입력의 키보드가 입력 칸을 가리지 않음. 대본 입력은 저장 없이 취소. |
| P 콜드 재시작 | PASS | 강제 종료·재실행 뒤 7개 답변, 집 답변 선택 대본과 12/2 횟수, 기존 8초 녹음과 새 13초 연습 녹음의 재생 진행 확인. |

로컬 QA 서버의 현재 기기 제출에는 `transcription`·`answer_generation`·`practice_analysis` 각 1회만 기록됐다. 연습 3회, 재생, 탐색, 편집 취소에는 새 dispatch가 없었다. 폐기한 QA token은 평문 로컬 파일에서 제거했고, QA 서버 프로세스와 tcp:3007 reverse를 종료했다. 화면·DB·요청 로그는 `.local-beta/ux07b/flip5/` 및 `.local-beta/ux07b/requests.jsonl`에 보존했다.

## N. RESPONSIVE VALIDATION

전용 새 AVD `JustSpeak07B`, 고정 serial `emulator-5586`만 사용했다. 420dpi에서 다음 화면을 실제 캡처하고 확인했다. PASS는 해당 에뮬레이터 레이아웃 범위이며 Flip5 수용 검증의 PASS가 아니다.

| 폭 | 말하기 | 목록 | 답변 상세 | 연습 | 단어장 | 설정 |
|---|---|---|---|---|---|---|
| 320dp (840×1680) | PASS | PASS | PASS | PASS | PASS | PASS |
| 약 411dp (1080×2400) | PASS | PASS | PASS | PASS | PASS | PASS |
| 840dp (2205×2400) | PASS | PASS | PASS | PASS | PASS | PASS |

320dp 정렬 항목은 줄바꿈되고 긴 질문·대본·녹음 조작은 세로 스크롤로 접근한다. 840dp는 중앙 본문 폭을 유지한다. 입력 중 411dp의 대본 편집기와 탭 바는 키보드 위로 이동한다. 캡처 직후 로딩/화면 크기 전환이 남은 이미지는 안정된 화면으로 다시 촬영했다.

화면 증거는 `.local-beta/ux07b/`의 `narrow-{speaking,notes,detail,practice,vocabulary,settings}.png`, `normal-{speaking,notes,practice,vocabulary,settings}.png`, `normal-feedback.png`, `wide-{speaking,notes,detail,practice,vocabulary,settings}.png`이다. 추가로 `keyboard-editor.png`, `paused-cancel.png`, `first-permission-fixed.png`, `cold-restart-playback.png`, `new-answer-feedback-fixed.png`, `background-return.png`을 보관했다.

격리 에뮬레이터 최종 DB 감사: 제출 3개, 선택 대본 1개, 읽기 1회·말하기 1회, 실제 Document 파일 5개(각 SHA-256 확인), FK 오류 0. 새 답변 3회에만 MOCK dispatch 총 9회(전사/추천/분석 각 3회)가 있었고 연습·재생·탭·대본 편집에는 추가 dispatch가 없었다. `.local-beta/ux07b/emulator-audit.json`과 `requests.jsonl`에 근거를 남겼다.

## O. AUTOMATED TESTS

최종 명령과 결과:

```powershell
$env:EXPO_NO_DOTENV='1'
npx tsc --noEmit
npm test
npx expo install --check
npx --no-install expo-doctor
$env:GRADLE_USER_HOME='C:\Users\Guiny\.gradle'
./android/gradlew.bat -p android :app:assembleDebug --offline --no-daemon --no-configuration-cache --console=plain
git diff --check
```

- TypeScript: PASS. Jest: **56 suites / 645 passed / 2 skipped / 647 total**, 실패 0. 기존 온라인 전용 2개 스킵 유지.
- 녹음 상태 전환/권한 창/탭 확인/저장 파일 보존, 답변별 FK/분류/멱등/트랜잭션, 실제 v5 사본 마이그레이션, 표현 출처, 활성화 재사용·만료·폐기·요청 경계·client parsing을 검증했다. 기존 테스트 삭제 없이 새 UX의 의도적 차이를 반영했다.
- Android 표준 로컬 debug 빌드: **BUILD SUCCESSFUL**. QA의 로컬 서버 주소는 임시 Metro 설정으로만 주입했고 표준 번들에서 제거했다. Flip5에서 동일 서명 `install -r`을 마친 뒤 최종 표준 빌드를 복원했다. EAS·외부 배포 없음.
- 표준 APK: `.local-beta/ux07b/just-speak-07b-standard-debug.apk`, SHA-256 `28ae95ba2d165c4b8ec7bac8d57f920285d8d81a95c175cb6c0b77e51b47abbc`. 개발 서명 산출물이며 새 beta RC로 선언하지 않는다.
- Expo 온라인 진단: **19/21**. 기존 native/app.json sync 안내 및 `expo 57.0.23→~57.0.25`, `expo-asset 57.0.17→~57.0.18` 권고. 업그레이드/prebuild/검사 무시 설정은 하지 않았다. 오프라인의 ‘up to date’를 최종 판단으로 쓰지 않았다.
- Flip5 수용 검증 후 `npx tsc --noEmit` PASS, `npm test` **56 suites / 645 passed / 2 skipped / 0 failed**, `git diff --check` 오류 없음(Windows LF→CRLF 안내만 있음). 동시 실행한 첫 Jest 시도는 Windows `Access is denied` 환경 오류로 중단됐고, 독립 재실행은 전체 PASS였다. 구현 변경이 없어 Android 재빌드는 필요하지 않았다.
- 단계별 로컬 로그/스크린샷/APK는 `.local-beta/ux07b/`에 보관하며 비밀 토큰 파일은 보고서나 Git에 포함하지 않는다.

## P. SECURITY / FROZEN BOUNDARIES

Gateway AI 구조/모델/ASR·답변생성·분석·correction semantics: 유지. Authorization: 일회성 활성화와 설치 session 만료를 의도적으로 추가, 기존 token hash/폐기/quota 유지. 고지의 내용·동의 조건·AI 전송 경계: 유지; 활성화는 학습 데이터를 전송하거나 동의를 대신하지 않는다. DB: v6 추가 테이블/인덱스/유일한 증거 기반 연결만 수행. 기존 행 재작성·삭제 없음.

MOCK: **ON**. LIVE: **OFF**. OpenAI 유료 호출: **0**. External distribution: **NOT STARTED**. QA gateway는 외부 fetch를 차단한다. 초기 QA 번들 설정 확인 중 기존 HTTPS 서버의 access 검증이 거부된 뒤 번들 주소를 수정했다. 인증에 실패한 요청은 AI dispatch/음성 업로드로 진행되지 않았다. 실제 제출 검증은 localhost MOCK에서 수행했다.

검증 종료 후 임시 QA credential을 서버에서 폐기하고 Flip5 개발 도구에서 재검증을 거부하는 것을 확인했다. Flip5의 기존 암호화 credential/상태 파일을 설치 전 SHA-256으로 복원했다. 로컬 평문 QA token 파일과 Flip5 tcp:3007 reverse를 제거하고 QA MOCK 서버만 종료했다. 전용 에뮬레이터는 앞선 로컬 검증 때 종료했다. 임시 루트 Metro 설정은 제거했고 표준 번들에 QA 주소가 없음을 확인했다. 테스트 DB·녹음·화면·APK 증거는 보존한다.

## Q. WORKING TREE

작업 기준: `p1-ai-quality-spike`, `bef3a07d5ecb2c2cf14256754f6a2651c7e8fddb` / `p5-ui-responsive-foundation-pass`.

07B 변경: App/4탭·Speaking·Notes·Practice·Vocabulary·Settings, 공통 녹음·재생 UI/서비스, 답변별 소유권 DB, 활성화 client/server/CLI/manifest, 관련 테스트와 이 보고서/STATUS/IMPLEMENTATION. 단계별 검증 로그와 Flip5 PRE/POST 증거를 보관했다.

기존 별도 변경은 보존했다: `artifacts/p1b-stage2/stage2_screening_1789824272596/human_review/`의 `human_audit_decisions.json`, `stage2_ai_assisted_final_review.json`, `stage2_review_audit_summary.json`; 기존 미추적 `docs/P5_BETA_SIGNING_PREP.md`, `docs/P5_PRIVATE_BETA_OPERATIONS_PREP.md`. 기존 beta.3 RC APK도 그대로 보존했다. 외부 push 없음.

## R. OPEN ISSUES

1. **MANDATORY NEXT RC AUDIT ITEM:** 정확한 새 서명 RC 산출물과 운영 gateway로 `assetlinks.json`, Android 도메인 verification, 실제 초대 링크 클릭·자동 활성화의 종단 경로를 검증한다. 이는 07B PASS blocker가 아니다. 이번에는 Render 배포·테스터 초대·외부 배포를 하지 않았다.
2. 실제 전화 수신/타 앱 오디오 포커스 중단은 의도적으로 만들지 않았다. Flip5에서는 Home·화면 잠금의 안전 동작을 검증했다.
3. Expo 기존 패치/sync 권고가 남아 있다. 이 변경 때문에 새로 패키지를 업그레이드하지 않았다.
4. 배포 전 새 private-beta RC 감사가 필요하다. 기존 beta.3 RC는 변경 전 증거이다. P5-MVP-08은 시작하지 않았다.

## S. VERDICT

**P5-MVP-07B PASS**

최종 source tag: `p5-ux-learning-navigation-realign-pass`. commit SHA는 최종 보고에 표시한다. 07B 구현·Flip5 수용 검증·데이터 보존·회귀 테스트는 통과했고, 운영 Verified App Link E2E는 다음 RC 감사에 남겼다.
