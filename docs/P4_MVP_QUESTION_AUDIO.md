# P4-MVP-05 질문 듣기

## 결과

`P4_MVP05_PASS`. Home에 표시된 현재 `QuestionVariant.prompt_en`을 Android 기기의 로컬 영어 TTS로 읽는다. 별도 음원 파일, 앱 서버, Gateway, API 키, OpenAI 또는 다른 클라우드 TTS를 사용하지 않는다.

이 기능은 학습자의 질문 이해를 돕는 기기 내 보조 기능이다. 공식 OPIc 시험 음성을 재현하지 않는다.

## 구현

- `QuestionSpeechModule.kt`가 Android `android.speech.tts.TextToSpeech`를 React Native에 노출한다. 새 npm 패키지나 대형 음성 프레임워크는 추가하지 않았다.
- 사용 가능한 영어 음성 가운데 `isNetworkConnectionRequired == false`인 설치된 음성만 선택한다. `en-US`를 우선하고, 없으면 설치된 다른 영어 로컬 음성을 허용한다.
- JavaScript의 `QuestionSpeechService`는 가용성 확인, `en-US` 재생 요청, 중지, 상태 이벤트만 제공한다.
- Home은 현재 선택된 Variant의 `prompt_en`을 그대로 서비스에 넘긴다. Family 제목, 한국어 뜻, 대본, 이전 질문을 별도로 해석하거나 읽지 않는다.
- 음성은 일시적이다. `AudioAsset`, 노트, 연습 횟수, 연습 기록, AI 기록에 저장하지 않는다.

## 재생 규칙과 오류 처리

- 첫 탭: 현재 영어 질문을 처음부터 재생한다.
- 재생 중 탭: 현재 재생을 중지한다. 겹쳐 재생하지 않는다.
- 재생 완료 뒤 탭: 현재 질문을 다시 재생한다.
- 다른 질문: 먼저 이전 음성을 중지하고 새 Variant를 선택한다. 새 질문은 자동 재생하지 않는다.
- 설정 이동, Home 이탈·unmount, 앱 background: 음성을 중지한다.
- 말하기 시작: 음성 중지를 기다린 다음 기존 InitialStory 또는 Recall 흐름으로 이동한다. 녹음 서비스도 마이크 권한 확인 전에 다시 중지해 방어한다.
- API 또는 설치된 비네트워크 영어 음성을 사용할 수 없거나 재생이 실패하면 `이 기기에서는 질문 음성을 재생할 수 없습니다.`를 보여 주고 나머지 앱 흐름은 유지한다. 앱은 음성 데이터를 내려받거나 네트워크 음성으로 전환하지 않는다.

## 자동 검증

- 현재 A의 정확한 `prompt_en` 재생, B 선택 후 B만 재생
- 질문 변경 시 stop 후 선택 변경, B 자동 재생 없음
- 재생 중 두 번째 탭은 stop, 겹친 utterance 없음
- 말하기 시작 시 stop 완료 후 동일 Family/Variant 전달
- Home 이탈·background 중지
- CUSTOM 음악 풀과 임의의 미래 질문 모두 현재 `prompt_en` 직접 사용
- 질문 듣기 전후 노트, PracticeAttempt, AudioAsset, 학습·AI 분석 행 수 동일, Gateway `fetch` 0회

최종 결과는 TypeScript PASS, 집중 7개 스위트 61개 PASS, 전체 36개 스위트에서 481개 PASS 및 온라인 전용 2개 SKIP이다. `artifacts/benchmark` diff는 0이다.

## Release와 실기기 증거

- 시작 HEAD: `96f8a98e73e036c961120b8321d004e45df8ae46`
- APK: `android/app/build/outputs/apk/release/app-release.apk`
- 크기: `79,493,706` bytes
- SHA-256: `D86A0EB55B794DC33EA902636C9FCACABACF2A796B7973A6774FA3C2FB6AA3A4`
- 빌드 시각: `2026-09-23 07:07:09 +09:00`
- 기기: Samsung `SM-F731N`, Android 16, serial `R3CW70K1F9N`
- 설치: `adb install -r`, 앱 데이터 삭제 없음, Metro 불필요
- 설치된 음성: `en-us-x-tpf-local`, locale `en-US`, `networkRequired=false`

기기에서 첫 여행 질문을 재생하고 Android 오디오 상태의 실행 중 `CONTENT_TYPE_SPEECH` 트랙과 스피커 비음소거 출력을 확인했다. 재생 중 두 번째 탭은 중지했고, `다른 질문`은 이전 음성을 중지한 뒤 새 질문을 자동 재생하지 않았다. 새 질문을 명시적으로 재생했을 때 표시 영어 문구만 전달됐으며 뜻을 펼쳐도 한국어 뜻은 읽지 않았다.

CUSTOM을 음악 하나로 바꾼 뒤 다음 동일성을 확인했다.

```text
Variant ID: var_music_1
Home prompt: What kind of music do you like listening to? When and where do you usually listen to music?
TTS input:   What kind of music do you like listening to? When and where do you usually listen to music?
Recall prompt: What kind of music do you like listening to? When and where do you usually listen to music?
```

음성이 실행 중일 때 즉시 `말하기 시작`을 탭했다. 네이티브 stop 호출이 화면 전환 전에 완료됐고 Recall 화면에서 실행 중인 speech 트랙이 없었다. 따라서 기기 내레이터가 녹음 경로로 남지 않았다. 마이크 녹음은 시작하지 않았다.

강제 종료·콜드 실행 후 CUSTOM 음악 설정과 현재 음악 질문이 유지됐고 질문 듣기를 다시 사용할 수 있었다. 설치 전후 보이는 질문노트 5개, 제목, 연습 횟수는 동일했다. 검증 뒤 주제 설정을 `전체 주제`로, 미디어 음량을 검증 전 값으로 복구했다.

외부 네트워크 시도 0, 외부 OpenAI 호출 0, 유료 API 비용 `$0`이다. 이 결과는 검증한 `SM-F731N`의 설치된 로컬 음성에 한정하며 모든 Android 기기의 오프라인 영어 음성 설치 여부를 보장하지 않는다.
