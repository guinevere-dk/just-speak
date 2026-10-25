# 매일 오픽 — 1.1.3(82) 기준 작업 소스

‘매일 오픽’은 한국어 사용자의 영어 OPIc 말하기 연습을 돕는 앱입니다.
내 이야기로 답변을 정리하고, 질문노트에 기록을 쌓으며, 안 보고 말할 수 있을 때까지 반복 연습(10회 읽기 + 다시 말하기)합니다.

현재 기준은 1.1.3(82)입니다. 일반 문제 503개(404개 답변 과제, 50개 주제)와 별도 서베이 질문 146개를 포함하며, 계정별 학습 자료·백업·결제·관리자 기능이 있는 배포 소스를 사용합니다. 후기 기반 연습문제는 공식 기출 원문으로 주장하지 않습니다.

공식 작업 폴더는 `C:\Users\Guiny\Documents\ChatGPT\just-speak`입니다. 예전 Codex 폴더와 `artifacts`의 소스 사본은 보관 자료입니다. 작업을 시작할 때 `npm run workspace:check`를 실행하고 [WORKSPACE.md](docs/WORKSPACE.md)의 배포 기준·외부 설정·복구 경로를 확인하세요.

## 1. 기술 스택 (Resolved Runtime Versions)
- **Framework**: Expo SDK 57 (`expo@57.0.23`, `react-native@0.86.3`, `react@19.2.3`, `typescript@6.0.3`)
- **Local DB**: `expo-sqlite@57.0.3` (SQLite 3 with foreign keys, transactions, unique partial index)
- **Audio**: `expo-audio@57.0.5` (Document directory native recording)
- **File System**: `expo-file-system@57.0.7`
- **Target OS**: Android (API 24+)

## 2. 주요 구현 흐름
1. **처음 이야기**: 질문 선택 후 텍스트 입력 또는 실제 음성 녹음 저장 (`InitialStory`).
2. **대본 선택**: 이야기와 코칭을 바탕으로 연습할 기준 대본 선택 (`AnswerVersion`). 예시 자료는 명시적인 개발 요청에서만 사용합니다.
3. **10회 수동 읽기**: 대본 고정, 1~10회 수동 완료 확인, 앱 종료 후 복원 이어하기 (`PracticeSession`, `PracticeAttempt`).
4. **대본 숨기고 다시 말하기**: 대본 숨김 상태에서 실제 마이크 녹음 및 영구 Document 저장.
5. **기록 확인**: 질문노트의 "기록" 탭에서 처음 이야기 및 각 회차 제시문 스냅샷, 녹음 재생, 총 11회(읽기 10회/말하기 1회) 확인.

## 3. 검증 및 실행 명령

```bash
# 의존성 설치
npm install

# 작업 위치·배포 계보·앱 버전 확인
npm run workspace:check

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

## 4. 실행·빌드 및 보존
- 일반 개발은 `npm start`, Android 개발은 `npm run dev:android`를 사용합니다. 단순 개발 실행은 배포 계정·결제 설정을 자동 활성화하지 않습니다.
- 서버 패키지는 `npm run gateway:build -- --profile account-verification`으로 생성합니다. 생성과 실제 배포는 별도 단계입니다.
- Play 서명 빌드는 `scripts/buildAndroidPlayBundle.ps1`을 사용합니다. Git 밖의 서명 키·Firebase 클라이언트 설정과 검증된 버전·빌드 인자가 필요합니다.
- 기본 테스트는 외부 요청을 차단하고 합성 자료를 사용합니다. 실제 AI 요청·유료 자원·배포는 해당 작업의 승인 범위에 따릅니다.
- 로컬 DB·Document 녹음·외부 서명 및 서비스 설정은 보존합니다. `artifacts/benchmark`와 `artifacts/p1b-stage2`에는 테스트 입력이 있으므로 유지합니다.
- 백업 설정: 개인정보 보호를 위해 Android 클라우드 자동 백업이 비활성화되어 있습니다 (`android:allowBackup="false"`).
