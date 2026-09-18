# 그냥 말해 (Just Speak) — Android 로컬 학습 기반 P0

‘그냥 말해’는 한국어 사용자의 영어 OPIc 말하기 연습을 돕는 앱입니다.
내 이야기로 답변을 정리하고, 질문노트에 기록을 쌓으며, 안 보고 말할 수 있을 때까지 반복 연습(10회 읽기 + 다시 말하기)합니다.

본 저장소의 결과물은 P0 내부 검증판으로, 외부 유료 AI 연결 없이 로컬 데이터 무결성 및 실제 녹음/재생/복원 흐름을 검증합니다.

## 1. 기술 스택 (Resolved Runtime Versions)
- **Framework**: Expo SDK 57 (`expo@57.0.23`, `react-native@0.86.3`, `react@19.2.3`, `typescript@6.0.3`)
- **Local DB**: `expo-sqlite@57.0.3` (SQLite 3 with foreign keys, transactions, unique partial index)
- **Audio**: `expo-audio@57.0.5` (Document directory native recording)
- **File System**: `expo-file-system@57.0.7`
- **Target OS**: Android (API 24+)

## 2. 주요 구현 흐름
1. **처음 이야기**: 질문 선택 후 텍스트 입력 또는 실제 음성 녹음 저장 (`InitialStory`).
2. **대본 선택**: 직접 영어 대본 작성 또는 "개발용 예시 불러오기" (`AnswerVersion`).
3. **10회 수동 읽기**: 대본 고정, 1~10회 수동 완료 확인, 앱 종료 후 복원 이어하기 (`PracticeSession`, `PracticeAttempt`).
4. **대본 숨기고 다시 말하기**: 대본 숨김 상태에서 실제 마이크 녹음 및 영구 Document 저장.
5. **기록 확인**: 질문노트의 "기록" 탭에서 처음 이야기 및 각 회차 제시문 스냅샷, 녹음 재생, 총 11회(읽기 10회/말하기 1회) 확인.

## 3. 검증 및 실행 명령

```bash
# 의존성 설치
npm install

# TypeScript 타입 검사
npx tsc --noEmit

# 단위 및 SQLite 제약조건 테스트
npm test

# Expo 호환성 진단
npx expo install --check
npx expo-doctor

# Android 빌드 및 실행
npx expo run:android
```

## 4. 현재 제한 및 안내
- 외부 AI API는 미연결 상태이며, 임의 입력에는 가짜 분석이 제공되지 않습니다 (`PROVIDER_NOT_CONNECTED`).
- 질문은행은 개발용 fixture 5개 Family(10개 Variant)로 구성되어 있습니다.
- 백업 설정: 개인정보 보호를 위해 Android 클라우드 자동 백업이 비활성화되어 있습니다 (`android:allowBackup="false"`).
