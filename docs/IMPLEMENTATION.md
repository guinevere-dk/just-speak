# IMPLEMENTATION.md — ‘그냥 말해’ P0 기술 구현 명세

이 문서는 JM-P0 지시서에 따라 확정된 engineering decision과 데이터 모델, 파일 시스템 아키텍처를 정의한다.

## 1. 기술 스택 결정 (Engineering Decision)
- **대상 플랫폼**: Android (P0 내부 검증판)
- **프레임워크**: Expo SDK 57 + React Native + TypeScript (strict mode)
- **로컬 데이터베이스**: `expo-sqlite` (FOREIGN KEY 활성화, 트랜잭션, 유일성 제약, 부분 고유 인덱스)
- **오디오 녹음/재생**: `expo-audio` 57.0.x (`RecordingOptions.directory = 'document'`를 통해 Document 영구 영역에 직접 녹음)
- **파일 관리**: `expo-file-system` 57.0.x (최신 `Paths`, `File`, `Directory` 객체 API 사용)
- **클라우드 백업 차단**: `android:allowBackup="false"` (app.json 및 AndroidManifest.xml 적용)

## 2. 데이터 관계 및 영속성 규칙
- **InitialStory**: 질문노트당 1개 불변(`initial_stories.note_id UNIQUE`). 사용자의 최초 입력(텍스트/녹음) 원본을 그대로 보존.
- **AnswerVersion**: 연습 대본 버전 관리. 사용자 직접 작성 또는 개발용 예시.
- **note_current_answers**: 현재 기준 대본 포인터의 SQLite composite FK (`(answer_version_id, note_id) REFERENCES answer_versions(id, note_id)`). 다른 노트의 대본이 잘못 연결되는 현상 원천 차단.
- **PracticeSession**: 대본당 활성 세션(in_progress, paused)은 단 1개만 허용하는 부분 고유 인덱스 적용.
  - reading: target_count = 10
  - speaking: target_count = 1
- **PracticeAttempt**: 완료된 연습의 단일 원장(중단/실패 건은 미등록).
  - `UNIQUE(session_id, round_number)`
  - `UNIQUE(idempotency_key)`: `"read:<session_id>:round:<round_number>"`
  - `completion_id TEXT UNIQUE`
  - 실제 제시 질문(`question_variant_id`, `prompt_snapshot`, `variant_version`) 스냅샷 보존.
- **audio_assets**: 독립 메타데이터 테이블. `InitialStory` 및 `PracticeAttempt`에서 non-polymorphic FK로 참조.

## 3. 오디오 저장 및 무결성 보장
- 녹음 종료 시 `File.exists` 및 `File.size > 0` 검증.
- SQLite 트랜잭션 실패 시 compensating cleanup(생성된 오디오 파일 삭제) 수행.
- 앱 재시작 시 `reconcileAudioStorage()`를 통해 DB 레코드와 실제 파일 시스템 일치 여부 점검 (파일 누락 시 `state = 'missing'`).

## 4. 제안과 확정의 구분
- **확정된 사항**: 위 1~3항의 로컬 저장, 10회 읽기 + 1회 말하기 집계 규칙, 중복 차단, 백업 비활성화.
- **제안/미확정 사항**: 외부 AI 모델 공급사(Gemini/OpenAI 등), 이용권 요금(12,900원 등), 질문은행 대량 확보, V2 온디바이스 음성 구절 추적.
