# STATUS.md — ‘그냥 말해’ 구현 현황 및 로드맵

- **최종 업데이트**: 2026-09-18
- **현재 브랜치**: `p1-ai-quality-spike`

## 1. P0 단계: JM-P0-CLOSEOUT (Android 로컬 학습 기반 수용 기준 실증 완료)
- **최종 상태**: **`P0_LOCAL_FOUNDATION_PASS` (FROZEN PASS / 불변 봉인)**
- **Git 해시 구분**:
  - **Target Commit Hash**: `110de15052a3c9ba25c4c6a58bb23114241203f5` (`110de15`)
  - **Annotated Tag Object Hash**: `130b8ceb54853bd3514201ed96759880e3c2c493`
  - **Tag 명**: `jm-p0-local-foundation-pass`
- **완료 범위**:
  - Expo SDK 57 + React Native 0.86.3 + TypeScript 환경 구축
  - SQLite 영속 데이터 모델 및 마이그레이션 (엄격한 복합 외래키, 순차 round 제약, 유일성, 멱등키 제약)
  - `initial_stories` (질문노트당 1개 불변 원본)와 `answer_versions` 완전 분리
  - 가짜 Variant ID 완전 제거 및 실제 QuestionVariant ID(`var_travel_desc_1`) 참조
  - Reading(10회 순차 강제) 및 Speaking(독립 세션, 멱등키 `speak:<noteId>:<answerVersionId>:<clientActionId>`) 세션 분리
  - 오디오 파일 실패 시 보상 트랜잭션(정리 콜백) 및 `INSERT INTO audio_assets`
  - 실제 오디오 `duration_ms > 0`, `file_size_bytes > 0` 엄격 기록 (InitialStory: 55.58s, 100,355B / Speaking: 36.46s, 65,579B)
  - 새 대본 추가 시 `setAsCurrent = false` 적용
  - 자동화 테스트 슈트 (4개 스위트, 26개 테스트 전원 통과)
  - Standalone Clean APK 빌드 (`SHA-256: 9DC20466F08BC2BEA39013246BED81F1FD89CEDEA7B90108F58767F4569A884F`)
  - 실물 기기(삼성 갤럭시 Z Flip 5, `R3CW70K1F9N`) T01~T12 런타임 QA 및 SQLite DB 덤프 검증 완료
  - `RECORD_AUDIO` 권한 거절 시 안내 및 글 fallback 동작 실증
  - Metro 및 네트워크 미연결 Standalone 오프라인 동작 실증
- **개발용 Fixture / 경계**:
  - 질문 5개 Family, 10개 Variant 시드 데이터
  - 명시적 "개발용 예시 대본 불러오기" 동작 시 대본만 채워지고 사용자 이야기 원본 보존
  - 임의 입력에 가짜 분석을 생성하지 않고 `PROVIDER_NOT_CONNECTED` 상태 유지

## 2. P1A 단계: JM-P1A-AI-QUALITY-SPIKE (AI 품질 스파이크 및 계약 확립)
- **상태**: **`P1A_AI_QUALITY_SPIKE_PASS` (PASS / 확립 완료)**
- **기준 P1A 커밋**: `d812900`
- **완료 범위**:
  - 공급사 독립적 AI 계약 (`src/ai/contracts/`: 공통, 전사, 대본생성, 연습분석, 텔레메트리, 전사계보)
  - 전사 원본(`TranscriptRaw`)과 사용자 수정본(`TranscriptCorrected`)의 분리 및 불변 계보 모델
  - `TEXT_GOLD_CORPUS_V1` 32개 텍스트 픽스처 코퍼스 구축 (한국어 7, 영어 7, 한영 혼합 18 / 교차 검증)
  - F1~F7 품질 평가 루브릭 및 CRITICAL(`0 / N observed critical failures`)/MAJOR/MINOR 체계
  - 허위 인용 차단, 표현수 제한(<=3), 관리필드 침범 차단 런타임 검증기 구현
  - 결정론적 가상 프로바이더(`FakeAiQualityProvider`) 구현
  - 자동화 테스트 슈트 (7개 스위트, 49개 테스트 전원 통과 / P0 26개 100% 회귀 통과)
  - P1A 기술 명세서 작성 (`docs/P1A_AI_QUALITY_SPIKE.md`)
- **외부 경계 준수**:
  - 외부 유료 AI API 호출 0건, API 키 요구/저장 없음, 비용 0원 유지
  - P0 SQLite DB 스키마 및 Git 태그(`jm-p0-local-foundation-pass`) 불변 유지

## 3. P1B 단계: JM-P1B-STAGE1-EXECUTE (Stage 1 스모크 벤치마크 가드 구축 및 프리플라이트 감사)
- **상태**: **`P1B_STAGE1_PREFLIGHT_BLOCKED_SAFE_HALT` (가드 러너 구축 완료 / 프리플라이트 안전 정지)**
- **러너 커밋**: `f450294` (`feat(ai): add guarded P1B stage1 runner`)
- **결과 문서**: `docs/P1B_STAGE1_SMOKE_RESULT.md`
- **완료 범위**:
  - **결정론적 58회 호출 매트릭스 및 가드 러너 구현 (`src/ai/benchmark/stage1Runner.v1.ts`)**:
    - ASR 10회 (5 mini + 5 primary), GEN 캐너리 2회, GEN cheap 22회, Sonnet 5 12회, Sol 12회 = 총 58회.
    - 정답 누출 방지(`verifyNoGoldLeakageInCall`) 강제.
    - $2.00 예산 가드(호출 전 보수적 예약 계산 및 즉각 중단) 구현.
    - 자동 재시도 0회(`automatic_retries = 0`) 및 실패 시 재호출 금지.
    - Google API 모델 0회 (프로덕션 미성년자 정책 불일치로 엄격 배제).
  - **프리플라이트 안전성 감사 실증**:
    - 실물 기기(`R3CW70K1F9N`) Expo Go 샌드박스 격리로 인한 오디오 파일 외부 접근 불가 감지 (`BLOCKED_AUDIO_NOT_ACCESSIBLE`).
    - 세션 환경 변수 `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` 부재 감지 (`BLOCKED_MISSING_OPENAI_CREDENTIAL`).
    - 프리플라이트 불변 규칙에 따라 외부 네트워크 호출 직전 안전 중단(Safe Halt).
  - **외부 경계 및 무과금 준수**:
    - 실제 외부 API 시도 횟수: **0건**.
    - 실제 지출 비용: **$0.00000 USD** (예산 $2.00 대비 100% 준수).
    - API 키 노출/커밋: **0건**.
    - Stage 2: **`NOT_STARTED`** (미승인 및 미착수 상태 엄격 유지).
  - **자동화 테스트 슈트**:
    - 10개 스위트, 126개 테스트 전원 통과 (P0, P1A, P1B 회귀 100% 통과).

## 4. 남은 V1 기능 (P1B 완료 이후 마일스톤)
- P1B Stage 1 실제 네트워크 실행 (로컬 오디오 반출 및 환경변수 설정 후)
- P1B Stage 2 (Screening) 및 Stage 3 (Finalist) 단계적 실행
- 최적 공급사 선정(ASR/GEN) 및 실서버 프롬프트/전사 연결
- Google 로그인 및 계정 텍스트 동기화
- 이용권 결제 및 이용량 원장 관리
- 질문은행 확장 (300~500 핵심 질문 및 1,000+ 변형)
- 표현장 복습 기능 상세화 및 PDF 공부책 내보내기

## 5. V2 PENDING
- 온디바이스 음성 인식을 통한 10회 읽기 구절 하이라이트 표시
- 정교한 카드 개봉/전환 시각 효과

## 6. 다음 작업 (Next Step)
- 안드로이드 기기에서 녹음된 5개 오디오 파일 및 manifest를 `.local-ai-benchmark-audio/stage1/`로 반출하고, 로컬 터미널에 `OPENAI_API_KEY`와 `ANTHROPIC_API_KEY` 환경변수를 설정하여 58회 실측 스모크 벤치마크 실행 (`npx ts-node scripts/runStage1Benchmark.ts --execute`)
