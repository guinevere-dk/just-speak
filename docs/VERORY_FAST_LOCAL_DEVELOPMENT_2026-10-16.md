# VERORY 빠른 로컬 개발 환경 — 2026-10-16

상태: 실제 에뮬레이터 실행·4탭 이동·Fast Refresh 확인 완료.

## 작업 경로와 실행

최신 소스: `C:\Users\Guiny\Documents\Codex\2026-10-11\task-2\just-speak`
브랜치: `codex/isolated-learning-transfer`. 기존 변경은 보존했다.
`C:\Users\Guiny\Documents\ChatGPT\just-speak`의 오래된 소스로 빌드하지 않는다.

최신 소스 폴더에서:

```powershell
npm run dev:android
```

이 명령은 `JustSpeakQa07D` 에뮬레이터를 시작/재사용하고, 별도 `com.justspeak.app.dev` 앱과 localhost:8088 Metro를 연결한다. 네이티브 소스/의존성 지문 또는 APK가 달라졌을 때만 로컬 빌드·개발 앱 업데이트를 한다. 에뮬레이터만 설치 대상으로 허용한다. 명시적 재빌드는 `npm run dev:android:rebuild`.

별도 Expo dev-client 패키지 추가 없이 기존 React Native/Expo 네이티브 호스트의 개발 모드와 Metro를 사용한다. devLocal만 JS를 APK에 넣지 않으며, 기존 오프라인 Debug와 Play/release의 JS 묶음 방식은 유지된다. 새 네이티브 설정이므로 기존 v35 후보 AAB를 재생성하거나 업로드하지 않았다.

## 평소 개발 순서

1. 실행 명령을 한 번 실행하고 에뮬레이터의 `VERORY DEV · 로컬 개발` 표시를 확인한다.
2. 화면/문구/JS 로직을 수정하고 저장해 Fast Refresh로 확인한다. 이 단계는 Play 등록과 앱 재설치가 필요 없다.
3. 수정 범위의 테스트와 타입 검사를 실행한다. 여러 개선을 묶은 후보에서 전체 회귀 검사와 서명 빌드를 한 번 실행한다.
4. 서명·Google 인증·Play 업데이트/결제 연동처럼 실제 Play 경로가 필요한 검증은 범위를 확정한 내부 출시에서 진행한다. 새 내부 출시 승인은 별도이며 이 개발 환경 설정은 v35 출시 승인이 아니다.

## 자료 및 기능 경계

- Flip5/Fold8에 대한 설치·초기화·삭제·복원·화면 조회 0회. 기존 Play 앱과 복원 자료는 그대로 둔다.
- 개발 앱은 별도 패키지/앱 저장 공간과 네이티브로 발급된 로컬 guest capability만 사용한다. 실제 계정 인증, Firebase 연결, Gateway/구독/수집 경로를 열지 않는다.
- 실제 4탭 컴포넌트를 localOnly로 사용한다. 신규 유료 AI 답변 생성은 닫혀 있다. 이 환경만으로 실제 Play 인증/결제/업데이트 검증이 완료되지는 않는다.
- 개인 백업·녹음을 에뮬레이터에 가져오지 않았고, 개발 fixture도 자동 주입하지 않았다. 답변노트/단어장은 빈 상태에서 시작했다.
- Metro는 IPv4 localhost에만 바인딩하고 dotenv/Expo 원격 조회·텔레메트리를 끈다. CI 모드는 파일 감시를 끄므로 Metro 프로세스에는 적용하지 않는다.
- 이미 있는 표준 Android Debug 키를 사용한다. Play 키/앱 서명/Firebase 권한을 변경하거나 새 키를 만들지 않았다.
- 기존 에뮬레이터 또는 개발 앱의 데이터를 자동 초기화하지 않는다. 8088에 다른 서버가 있으면 임의 종료하지 않고 멈춘다.

## 실제 검증

- TypeScript PASS.
- 전체 155 suites / 1,753 PASS / 2 intentional skips / 0 FAIL.
- devLocal APK 로컬 빌드·에뮬레이터 설치 성공. 실제 말하기/답변노트/단어장/설정 화면과 하단 탐색 확인.
- 2026-10-16 22:48 KST: 임시 개발 문구 변경을 6.24초 이내 관찰, 원래 문구 복귀 확인. APK 해시와 네이티브 프로세스 유지. 관찰 시간에는 UI 덤프 시간이 포함되며 모든 변경의 성능 보장은 아니다.
- 같은 실행 명령 재실행 1.89초, 빌드/재설치 생략 확인. 이미 부팅된 에뮬레이터와 Metro 기준.
- `bundleDevLocal --dry-run`은 `LOCAL_DEV_REQUIRES_ISOLATED_OFFLINE_APK`로 거절됨. 실제 AAB 업로드/내부 출시 없음.
- 첫 준비 중 키 기본 경로 누락, 새 앱의 정상 미설치 상태, Expo CLI 옵션 중복, IPv6 localhost 연결/CI 파일감시 설정 문제를 수정해 최종 실행 확인.

근거: `.local-beta/fast-dev/{state.json,refresh-proof.json,tabs-proof.json,tests.log,publish-denial.log,ready.png}`.
문서·검증 사본은 `C:\Users\Guiny\Documents\ChatGPT\just-speak\artifacts\verification-20261016\fast-dev`.

참고: [React Native Gradle 개발 variant](https://reactnative.dev/docs/react-native-gradle-plugin#debuggablevariants), [Expo CLI](https://docs.expo.dev/more/expo-cli/).

## 1·2번 후속 검증 완료

사용자가 명시 승인한 DEV 예시 자료 버튼을 통해 노트2/답변3/합성 오디오2를 추가했다. 자동 주입은 유지하지 않는다. 실제 읽기1·말하기1 저장과 재시작, 화면/키보드/조회 오류 검증 및 수정은 [최신 점검 기록](VERORY_FOUR_TABS_FLOW_QA_2026-10-16.md) 참조. DEV 툴과 예시 음성은 Play 후보에서 제외됐다.
