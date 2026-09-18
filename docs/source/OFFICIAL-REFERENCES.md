# 공식 확인 경로

확인일: 2026-09-18. 아래는 참고 경로다. 앱을 만드는 Antigravity의 설치 버전, 계정 UI와 SDK 실제 동작은 별도 확인한다. Gemini API의 thinking 지원과 Antigravity IDE에 노출되는 설정을 혼동하지 않는다.

## Antigravity / Gemini

- 모델 목록: https://antigravity.google/docs/models
- 모델 High/Medium slug와 reasoning effort 안내: https://www.antigravity.google/docs/cli/headless/
- IDE Planning/Fast, Artifact Review Policy: https://www.antigravity.google/docs/artifact-review
- Gemini 공유 할당량 안내: https://antigravity.google/blog/changes-to-antigravity-plans
- Gemini 모델 목록: https://ai.google.dev/gemini-api/docs/models
- Gemini API thinking 설명: https://ai.google.dev/gemini-api/docs/generate-content/thinking

본 지시서는 IDE 작업이다. CLI plan 모드의 읽기 전용 계획 동작과 IDE Planning 실행을 동일하게 취급하지 않는다. API 호출 예제를 실행하거나 API 키를 발급하는 작업은 P0 범위 밖이다.

## Expo

- 실제 녹음/재생 및 기본 캐시 위치: https://docs.expo.dev/versions/latest/sdk/audio/
- SQLite: https://docs.expo.dev/versions/latest/sdk/sqlite/
- 영구 파일 관리: https://docs.expo.dev/versions/latest/sdk/filesystem/

공식 expo-audio 문서는 기본 녹음 위치가 캐시이며 document 경로 옵션이나 파일 이동으로 보존할 수 있음을 안내한다. 지원 구문과 실제 저장 결과는 채택한 SDK 및 Android 빌드에서 검증한다.

## 설계 출처

Google Drive `ChatGPT → 그냥 말해 — 제품·개발 설계`의 Google Docs 00~06을 text/plain으로 내보냈다. 상세 출처와 해시는 SOURCE-MANIFEST.json에 있다. 외부 법률·가격·콘텐츠 권리의 검증은 기존 설계나 이번 P0 패키지 생성으로 완료된 것이 아니다.
