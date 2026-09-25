# P5-MVP-04 — AI 전송 전 제품 안내

검증일: 2026-09-25. 기준 HEAD: `23143cfb7ae956d89217698fe8048c5863cbd618`.
결과: **P5_MVP04_FROZEN**. B0-1은 기존 누적 증거에 의해 CLEARED, B0-4는 이번 검증과 Git checkpoint로 CLEARED, B0-3은 UNRESOLVED다. 따라서 private external beta는 아직 준비되지 않았다.

이 제품 안내는 법률 의견이 아니며, 그 자체로 PIPA, 국외 이전, 아동·보호자, 앱 마켓 개인정보 공개 또는 공개 출시의 모든 법적 요건 충족을 의미하지 않는다. 법적 동의·철회, 연령 제한, 계정 기능은 추가하지 않았다.

## 실제 데이터 흐름

코드 근거: `learningPipelineService.ts`, `recallAnalysisService.ts`, `gatewayAiProvider.ts`, `gatewayTransport.ts`, `gatewayServer.ts`, `serverOpenAiAdapters.ts`, `betaStore.ts`, `betaUpstreamTelemetry.ts`.

| 작업 | 기기 → HTTPS Gateway | Gateway → OpenAI | 기기에 돌아와 저장되는 것 |
|---|---|---|---|
| 최초 음성 전사 | 선택한 audio/m4a 파일, 요청 ID, 길이·크기·MIME 메타데이터; Bearer 인증 | `/v1/audio/transcriptions`에 파일·모델 gpt-transcribe·전사 설정. 앱 메타데이터 전부를 프롬프트로 보내지 않음 | 원문 전사. 최초 전체 파이프라인 성공 시 학습 기록과 함께 저장 |
| 추천 답변 | family/variant ID, 영어·한국어 질문, taskType, 전사문(originalStoryText), 요청 스타일, requestId | `/v1/responses`에 영어·한국어 질문, 전사문, 스타일 및 고정 생성 지시. gpt-5.6-luna, store:false | 추천 답변·표현·코칭 및 AnswerVersion |
| 최초 피드백 | 질문 snapshot, raw 전사문과 transcriptUsed, 생성 답변/스타일/임시 AnswerVersion ID, helpState, requestId | 분석 요청 JSON과 고정 분석 지시; gpt-5.6-luna, store:false | 최초 PracticeAnalysis, 학습 기록 |
| 다시 말하기 전사 | 해당 PracticeAttempt의 녹음, MIME·길이·크기·요청 메타데이터 | 전사 파일과 설정; gpt-transcribe | RecallTranscriptRaw. 분석 실패해도 먼저 저장한 전사와 녹음 유지 |
| 다시 말하기 피드백 | 질문 snapshot, 저장된 RecallTranscriptRaw, 최초 baselineTranscriptText, **attempt에 결합된 과거 AnswerVersion**의 대본·스타일·표현 후보, assistance/helpState, attempt/note/family/version ID | Recall 요청 JSON과 고정 지시. recommendedExpressions는 Gateway에서 제거하고 표현 재사용을 결정론적으로 계산. 나머지 요청의 ID·문맥은 모델 입력에도 포함됨. gpt-5.6-luna, store:false | 최종 PracticeAnalysis 1.1, 결정론적 used_learned_expressions, 비교 피드백 |

기기가 생성한 requestId는 운영 Gateway에서 Gateway request ID로 교체한다. 인증 헤더는 Gateway 인증용이며 모델 프롬프트에 들어가지 않는다. 모든 작업이 위의 모든 자료를 보내는 것은 아니다. 이미 저장된 Recall 전사가 있는 재시도는 전사 업로드 없이 피드백만 요청한다.

질문노트, InitialStory, AnswerVersion, 학습 기록, 읽기 횟수, Recall 시도·분석, 주제 선택은 기기 `just_speak_v1.db`에 저장한다. 녹음은 앱 Document의 `just_speak_recordings`에 보관한다. 필요한 학습 자료의 사본만 요청 시 외부로 전송하며 전체 DB·읽기 횟수·주제 선택을 전송하지 않는다. 클라우드 학습 동기화는 없다. 현재 전체 학습 데이터 삭제 UI는 없으며 Android 앱 데이터 삭제/삭제 설치로 기기 자료가 제거된다. 이는 제공업체나 Gateway 운영 기록의 삭제 요청 기능이 아니다.

## Gateway 보관 경계

- 오디오 업로드와 JSON 입력은 크기 제한이 적용된 메모리 버퍼에서 처리한다. 원본 음성, 전사문, 프롬프트, 답변, 분석 JSON을 파일/DB에 영속 저장하는 경로는 없다. 업로드 임시 파일도 만들지 않는다.
- `/var/data/just-speak/gateway.sqlite`: beta_tokens의 안전한 ID·SHA-256 해시·라벨·생성/폐기 시각·한도, usage_windows의 사용자/전체 사용량, upstream_attempts의 요청 ID·token ID·작업·시각·결과를 저장한다.
- 로그: 안전한 요청/작업/모델 ID, 상태·지연·바이트 수·OpenAI 요청 ID·숫자 사용량·허용된 오류 코드/경로. 실제 사용자 문장, 원본 오디오, 프롬프트/전체 응답, 인증 원문은 기록하지 않는다.
- 운영 DB/호스팅 로그에 자동 삭제 주기나 즉시 삭제를 보장하지 않는다. '서버에 아무것도 저장하지 않는다'는 표현을 사용하지 않는다.

## OpenAI 정책 사실과 제한

공식 출처: <https://developers.openai.com/api/docs/guides/your-data>, 확인일 **2026-09-25**. 이번 작업의 웹 조회는 문서 조사이며 애플리케이션 AI 호출이 아니다.

- API 데이터는 기본적으로 학습/개선에 사용되지 않는다. 명시적 데이터 공유 참여는 예외다.
- 기본 악용 감시 로그는 일부 API에서 최대 30일 보관될 수 있고 법률·안전 예외가 있다.
- 현재 표는 `/v1/audio/transcriptions`의 악용 감시 보관 및 application state 보관 모두 None으로 표시한다.
- 두 foreground `/v1/responses` 생성 경로는 **이미 store:false**였다. 세 작업(답변 생성, 최초 분석, Recall 분석) 실제 어댑터 payload를 fake fetch에서 검증한다. 별도 privacy 수정 없이 기존 동작을 유지한다. 저장 응답 조회, previous_response_id, background 작업에 의존하지 않는다.
- store:false는 기본 응답 application state 보관을 끄지만 악용 감시/ZDR 설정과 동일하지 않다. 공식 문서의 확장 프롬프트 캐시와 같은 별도 보관도 고려해야 한다. 조직/프로젝트 ZDR·MAM 승인 여부는 확인하지 않았고 추정하지 않는다.
- Gateway 위치는 Render Singapore다. OpenAI의 모든 처리 위치가 한국 또는 싱가포르라는 근거는 없다. 이 안내는 완결된 법적 국외 이전 고지로 주장하지 않는다.

## 안내 문구

실행 원본은 `src/config/aiDataDisclosure.ts`이다.

**AI 처리 전 안내**

AI 답변과 피드백을 만들기 위해 녹음 파일과 학습에 필요한 텍스트를 인터넷으로 전송합니다.

전송 경로: 이 기기 → 그냥 말해 HTTPS 서버 → OpenAI API

취소하면 전송되지 않으며, 질문 듣기·읽기 연습·저장된 기록 등 로컬 기능은 계속 사용할 수 있습니다.

링크: **자세히 보기**. 버튼: **취소**, **확인하고 계속**.

### 자세한 안내의 정확한 문구

**처리하는 정보**

음성을 글로 바꿀 때는 선택한 녹음을 보냅니다. AI 답변과 피드백을 만들 때는 질문, 음성에서 변환된 텍스트, 필요한 기존 답변과 연습 문맥을 보냅니다. 다시 말하기에는 비교할 최초 이야기, 당시 연습 대본과 대본 참고 여부도 포함됩니다. 요청한 기능에 필요한 정보만 전송합니다.

**처리 경로**

이 기기 → 그냥 말해 HTTPS 서버 → OpenAI API. 음성을 글로 바꾸고 추천 답변과 텍스트 기반 피드백을 만드는 데 사용합니다. AI 결과는 틀릴 수 있으며, 발음이나 억양을 평가하지 않습니다.

**앱 서버 보관**

그냥 말해 서버는 녹음과 학습 문장을 처리 중 메모리에서 사용하고 파일이나 데이터베이스에 보관하지 않습니다. 접속 코드를 확인하기 위한 정보, 사용량, 요청 구분 번호·처리 시각·결과 등 운영 정보는 보관합니다. 진단 로그에는 처리 시간·오류 종류·사용량 등이 남으며, 녹음·문장·접속 코드 원문은 기록하지 않습니다.

**기기 저장**

저장한 녹음, 이야기와 전사문, 추천 답변·연습 대본, 읽기 횟수, 다시 말하기 기록과 피드백, 주제 선택은 이 기기에 보관합니다. AI 처리를 요청하면 필요한 자료의 사본이 전송됩니다. 기기 간 동기화와 앱 안의 전체 데이터 삭제 기능은 없습니다. Android 설정에서 앱 데이터를 지우거나 앱을 삭제하면 기기의 저장 자료가 삭제됩니다. 이 작업은 이미 전송된 제공업체의 자료를 삭제하는 기능이 아닙니다.

**OpenAI API**

OpenAI는 API 데이터를 기본적으로 모델 학습·개선에 사용하지 않으며, 명시적으로 데이터 공유에 참여한 경우는 예외입니다. 공식 문서에서 음성 전사는 악용 감시 보관과 서비스 기능을 위한 데이터 보관이 모두 없는 것으로 안내합니다. 답변·피드백 요청에는 응답 저장을 끄는 설정을 사용합니다. 그래도 일부 API의 악용 감시 기록은 기본 최대 30일 보관될 수 있고 법률·안전상 예외가 있습니다. 처리 속도를 위한 임시 캐시도 별개이므로, 모든 데이터가 즉시 삭제된다고 보장하지 않습니다.

**국외 처리**

앱의 중계 서버는 싱가포르에 있으며, AI 처리를 위해 OpenAI API로 데이터가 전달됩니다. OpenAI의 실제 처리 위치는 서비스 설정과 인프라에 따라 달라질 수 있습니다. 모든 처리가 한국이나 싱가포르에서 이루어진다고 보장하지 않습니다.

**사용자의 선택**

확인하고 계속을 눌러야 AI 전송이 진행됩니다. 취소하면 해당 요청은 전송되지 않습니다. 질문 듣기, 읽기 연습, 저장된 기록과 녹음 재생은 계속 이용할 수 있습니다. 이 안내는 설정 → AI 데이터 처리 안내에서 다시 볼 수 있습니다. 안내가 바뀌면 다음 AI 요청 전에 다시 확인합니다.

**주의**

녹음과 답변에 주민등록번호, 금융정보, 정확한 주소, 비밀번호 같은 민감한 정보는 넣지 마세요.

**문의**

support.dksoft@gmail.com

Configured: **YES**. Source: `BETA_SUPPORT_CONTACT`. 이 주소는 Product Owner가 베타 사용자 지원용 공개 연락처로 명시적으로 선택했다. Git·GitHub·머신·다른 계정 이메일을 추론하거나 노출하지 않는다.

설정에서 재열람할 때 추가 문구: **이 화면에서는 확인 기록만 저장하며 AI 요청은 보내지 않습니다.** 버튼은 **확인하고 계속**, **닫기**. 확인 후에는 설정에 **확인 완료**를 표시한다. 법적 동의/철회로 표시하지 않는다.

## 확인 기록과 전송 차단

- `AI_DATA_DISCLOSURE_VERSION = 1`. 기존 `expo-sqlite/kv-store`의 `ExpoSQLiteStorage`에 키 `ai_data_disclosure_acknowledgement`, JSON `{acknowledged_version, acknowledged_at}` 저장. 학습 DB schema/migration 변경 없음. bearer는 기존 Keystore 경계 유지.
- 성공한 쓰기와 다시 읽은 현재 버전이 일치해야 진행한다. 메모리 플래그를 권한으로 사용하지 않는다. 읽기 오류/잘못된 JSON/없음/구버전/미래 버전은 모두 차단한다.
- Initial/Recall AI 버튼은 `DisclosureActionGate`로 검사한다. 미확인 상태는 modal, 확인 저장 후 원래 작업 하나만 재개한다. 취소/system back/background/unmount는 아직 시작하지 않은 작업을 무효화한다. 저장 중 취소해 이미 기록이 저장되더라도 해당 작업은 재개하지 않는다.
- `GatewayTransport`는 매 JSON AI 요청과 native upload 생성 **전에** 같은 현재 버전을 검사한다. 미확인 시 비재시도성 `DATA_PROCESSING_DISCLOSURE_REQUIRED`로 로컬 실패. JSON 직렬화/native 파일 열기/멀티파트 생성/fetch 전 차단. 저장 실패는 안전한 한국어 오류이며 0 전송.
- 예외는 학습 body가 없는 `GET /api/v1/access` 접속 코드 확인뿐이다. 같은 경로의 body 포함 호출도 차단된다. 향후 다른 transport 경로도 기본 차단한다.
- beta 인증은 별도 기존 조건이다. 확인 기록이 있다고 인증을 우회하지 않는다. UI만 통과해도 provider 경계가 다시 검사한다.
- 기존 사용자는 업그레이드 후 다음 AI 요청 때만 확인한다. Home/질문/뜻/TTS/Notes/읽기/녹음·재생/주제 선택에는 이 gate를 넣지 않았다. 취소는 현재 녹음을 삭제하지 않는다.
- modal은 스크롤/글자 크기 확대, 제목·버튼 접근성 role, 최소 52dp 버튼을 제공한다. 닫기/system back은 취소다. 스크롤 하단에서 버튼에 도달할 수 있다. 실제 TalkBack 전체 운용은 별도 접근성 평가 범위다.

## 검증 행렬

| 항목 | 방법/결과 |
|---|---|
| 최초/Recall 첫 AI, 취소, 재시도, 확인 1회 | 공통 controller를 두 흐름에 연결; synthetic 자동 테스트 PASS |
| 5개 AI 작업 전송 전 차단 | 실제 GatewayAiProvider를 미확인/구버전/미래 버전으로 호출: fetch 0, createUploadTask 0 PASS |
| 직접 호출/새 경로/접속 확인 경로로 body 우회 | 로컬 차단·직렬화 0 PASS |
| 확인 후 실제 전송 계층 재개 | fake native upload 1회, 다음 JSON 요청 및 기록 소실 후 재차단 PASS |
| 저장/읽기 실패·중복 클릭·빠른 재진입 | 원래 작업 최대 1회; 오류 때 0회 PASS |
| background/unmount | 비동기 읽기/저장 완료 후 늦은 재개 없음 PASS |
| cold persistence | 별도 SQLite 파일 close/reopen + 새로운 service 인스턴스 PASS |
| Settings 리뷰 | 재열람, 확인만 저장하고 AI 작업 없음 PASS |
| local product regression | 기존 Home/주제/TTS/읽기/Recall/저장/마이그레이션 테스트 포함 전체 기본 suite PASS |
| Responses store:false | 생성·최초 분석·Recall 분석 실제 adapter payload fake fetch 검증 PASS |
| tsc / gateway build | PASS |
| 전체 suite | 48 suites, 576 PASS, 온라인 전용 2 SKIPPED |
| 실제 기기 | 아래 실기기 결과 참조 |

OpenAI inference 0, /models 0, 애플리케이션 외부 네트워크 0. 테스트 중 HTTP는 loopback synthetic 서버만 사용하며 외부 요청 차단 helper가 적용된다. 정책 문서 웹 조회는 별도다. Render는 접근/변경/재배포하지 않으며 기존 MOCK 상태를 유지한다. P1B benchmark diff 0; 기존 세 P1B 파일과 Android URL 작업은 보존한다.

## 실기기 결과

- 기기: SM-F731N. `com.justspeak.app` Release 교체 설치(`adb install -r`) PASS. 원래 서명/버전 유지; B0-3 작업 없음. Metro 개발 서버 없이 실행.
- 기존 Gradle 9.3.1 wrapper 배포 캐시 확인 후 첫 실행부터 `--offline`, `GRADLE_USER_HOME=C:\Users\Guiny\.gradle`. 첫 sandbox 실행은 캐시 lock 접근 제한으로 멈췄고 권한을 확보해 오프라인으로 재실행했다. 다운로드 없음. 최종 빌드는 `EXPO_NO_DOTENV=1`, `EXPO_NO_TELEMETRY=1`, `EXPO_OFFLINE=1`.
- 최초 안내 전 Home/뜻 보기/질문 변경/TTS 시작, 기존 Notes/연습 기록과 저장된 피드백 접근 PASS. AI 요청을 시작하지 않았으며 기존 학습 DB/녹음을 초기화하지 않았다.
- 새 Initial 경로를 위해 주제 선택을 잠시 카페로 바꿨다. 기기 내 마이크 테스트 녹음만 만들고 추천 답변 만들기를 눌러 **AI 처리 전 안내** 표시를 확인했다. 확인 전 서버 요청 없음. 자세히 보기, 시스템 뒤로가기, 재진입, 취소 버튼 PASS. 취소 후 로컬 녹음 듣기와 AI 버튼이 그대로 남았다. 답변노트를 저장하거나 연습 회차를 추가하지 않았다.
- 테스트 Initial 화면에서 정상 취소/이탈하며 해당 화면의 기존 정리 로직이 **이번에 만든 미저장 테스트 녹음만** 정리한다. 기존 학습 자료는 보존. 주제 설정은 원래 ALL_TOPICS로 복원하고 재시작 후에도 확인했다.
- 설정 → AI 데이터 처리 안내에서 모든 상세 항목을 스크롤해 읽을 수 있고 마지막 문의/확인/닫기 버튼에 도달했다. 문의에 Product Owner가 지정한 `support.dksoft@gmail.com`을 표시한다. 글자가 Android 상태 표시줄과 겹치지 않도록 새 modal에 상단 여백을 반영하고 최종 APK에서 재확인했다.
- 설정의 **확인하고 계속**은 확인 기록만 저장하고 AI 작업은 하지 않는다. 확인 완료 표시 PASS → force-stop/cold launch → 설정의 확인 완료 복원 PASS. 최종 APK 교체 설치 후에도 확인 기록 유지 PASS.
- Initial 실제 화면의 gate/cancel과 Settings durable acknowledgement를 실기기로 검증했다. Recall 및 확인 후 원래 AI 작업 1회 재개는 자동 synthetic 테스트로 검증했고, 실기기에서 후속 AI 전송은 실행하지 않았다.
- 문의 주소 반영 최종 APK: **79,489,186 bytes**, SHA-256 `b93b4f95d3a5baf2171726663ad135d3b584a44ab43fb8a98771a4988c98b38c`.
- 최종 APK 교체 설치 후 Home 정상 로드, 기존 확인 기록과 학습 데이터 보존, 설정 상세 재진입 PASS. 문의에 `support.dksoft@gmail.com`이 줄임 없이 표시됐고 확인·닫기 버튼에 스크롤로 도달했다. 기기 글자 크기 설정 0.9에서 확인했다.
- 최종 Hermes bundle/source map에서 로컬 API secret 값, OpenAI key 패턴, 실제 bearer 형태 검출 **없음**(값 출력 없음). 첫 빌드의 Expo가 `.env.local` 변수 이름을 읽은 점도 확인했고, 최종 빌드는 dotenv 자동 로드를 끄고 다시 생성/설치했다. 클라이언트 키/토큰 경계 테스트 PASS. beta bearer/endpoint/SDK/분석 로그 구현 변경 없음.
- 실기기에서 AI action 확인을 누르지 않고 취소했고, Settings 확인은 전송 코드가 없는 경로다. Render/OpenAI AI 요청 **0**, 신규 토큰 **0**, 기기 데이터 초기화 **0**. 네트워크 패킷 캡처 자체를 수행했다는 의미는 아니며, provider fake counters와 실제 조작 경로로 전송 부재를 검증했다.
