# VERORY 계정 AI·구독 연결 — 2026-10-17

## 이번 범위와 실제 상태

사용자가 요청한 3번(새 AI 답변·계정별 이용 횟수)과 4번(구독 연결)의 기존 서버/네이티브 구현을 새 프로필·말하기 화면에 연결했다. 최신 소스는 `C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak`, 브랜치는 `codex/isolated-learning-transfer`, 기준 HEAD는 `02c96d3836386c505b39a70a6dff67ded3241bd3`다. 기존 미커밋 작업을 보존했으며 커밋·푸시·배포하지 않았다.

| 항목 | 구분 | 근거 |
| --- | --- | --- |
| 계정별 프로필·말하기 연결, 구독 구매·구매 복원 코드 | 코드·합성 검증만 완료 | 동일 계정 공용 coordinator + 로컬 HTTP/SQLite 통합 검사 |
| 무료 첫 기간 3회, 이후 월 3회 / 유료 월 총 33회 | 코드·합성 검증만 완료 | 이미 사용한 무료분 보존, 중복 복원/갱신 추가 지급 없음 |
| 실제 DEV 에뮬레이터 화면 | 실제 완료 | 합성 상태임을 명시한 화면 QA; 실제 로그인·구매 증거가 아님 |
| Flip5 개인 기록·앱 설치 | 이번 작업 미실행 | 기기·백업·복원자료를 조작하지 않음 |
| 실제 계정 AI 호출·Play 결제·구매 복원 | 미실행 | 유료 호출·개인 녹음 업로드·실결제 실행 없음 |
| 운영 계정 AI/결제 설정·RTDN·출시 | 미실행 | 조건부 승인에 필요한 운영 준비 미확인; 설정/권한/판매를 변경하지 않음 |

## 화면과 수명 관리

- `AccountExperience`는 하나의 VaultSession에 결합된 `AccountServerConnection`과 `SubscriptionClient`를 소유한다. 생성·로그인·프로필 진입·구독 안내 열기만으로 서버나 Play를 실행하지 않는다. 사용자의 서비스 연결/동의/구매/구매 복원 동작이 필요하다.
- 프로필의 나란한 카드는 검증된 `AllowanceView`만 표시한다. 알 수 없는 상태는 `확인 전`/`— / —회`이며 임의 Free나 구독 권한을 만들지 않는다. 요금제 이름 미확정 상태에서 Standard/Hard를 추가하지 않았다.
- 구독 창은 실제 Play 지역 가격·월 주기를 표시하고 승인된 `verory_monthly_33` / `monthly-33` / KRW 12,900 / P1M만 새 구매 대상으로 노출한다. 가격·offerToken 변경 시 다시 표시해야 한다. 구매 대기·보류·일시 중지·기존 유효 구독에는 중복 구매 버튼이 없다.
- 구매·구매 복원·스토어 이벤트·포그라운드 재진입은 서버 재검증 후 같은 계정 allowance를 갱신한다. 결제 취소, 구매한 계정 불일치, 가격 변경 등은 고정된 안전한 문구로 표시하며 원문 오류/구매 토큰은 뷰 상태에 남기지 않는다.
- 로그아웃·계정 전환 시 Vault 무효화가 서버/구매 작업을 닫고 native 준비를 취소한다. 늦게 온 A 응답은 B의 카드·횟수·자료에 반영되지 않는다.
- 일반 4탭은 계속 `localOnly`를 유지한다. 말하기의 새 답변에만 별도 `accountExperience`를 공급한다. 기존 노트·연습·단어장·설정의 beta 동기화/품질 연구 업로드를 열지 않는다.
- AI 제출은 계정 서버의 동의·현재 이용 횟수를 다시 읽고 명시적 계정 Vault의 Gateway provider를 사용한다. 가짜 AI fallback은 없다. 모델·프롬프트·보안 정책은 변경하지 않았다.
- 녹음 ID에 묶인 기존 `learning_<asset-id>` 요청 ID를 유지한다. 같은 화면에서 같은 녹음을 다시 제출하면 잔여 0이어도 보관된 결과를 해결할 수 있다. 새 job은 서버가 거절한다. 앱 종료 후 미저장 녹음을 자동으로 다시 제출하는 기능을 추가한 것은 아니다. 완료된 기록과 서버 ledger/결과의 재접속·재시작 보존은 기존 및 이번 검사에서 확인한다.

## 실행 경계

정상 프로필 root는 기존 native 승인 플래그가 제공하는 연결 검증용 endpoint만 선택한다. 명시적 `ProfileApp.services` 주입으로 전체 계정 서비스 composition을 검증할 수 있으나, 출고용 설정은 여기서 만들지 않았다. endpoint가 `connection-canary`이면 aiEnabled/billingEnabled를 잘못 공급해도 AI transport와 native checkout이 열리지 않는다. native canary의 추가 차단도 유지한다.

`createAccountGatewayComposition`은 기존 계정 세션·동의·allowance·암호화 AI 결과·선택적 Publisher/구매 저장소를 조합할 수 있다. 현재 운영 `runGateway`의 canary 구성은 이 전체 기능의 운영 활성화 증거가 아니다. JS 옵션만 바꾸어 실제 AI/결제가 준비됐다고 취급하면 안 된다.

## 실제 검증에 남은 최소 준비

1. 기존 VERORY 계정/Flip5 설치 허용 목록과 운영 계정 서버 상태를 읽기 전용으로 대조한다. 현재 연결 검증용 구성과 전체 AI 구성의 차이를 확인한 뒤, 별도로 승인된 배포 계획에 반영한다.
2. 기존 Publisher API 권한, VERORY 앱 접근 권한, 구매 토큰/AI 결과의 안정된 암호화 키·저장 경로, ACK 재처리, 인증된 RTDN 또는 서버 정산 실행 준비를 확인한다. 임의 키/서비스 계정 생성이나 권한 추가는 하지 않는다.
3. Play 상품과 `monthly-33` 기본 요금제는 이전 승인·저장 결과를 이어받은 값이며 이번 턴 Console을 재조회한 것은 아니다. 판매 활성화는 미실행이다. 기존 라이선스 테스터/참여 계정과 최종 서명을 실제 화면에서 확인해야 한다.
4. 운영 준비와 별도 실행 승인이 갖춰지면 현재 프로필·노트·계정 AI·구독 변경을 한 번에 묶어 후보를 만들고 Flip5에서 실검증한다. 새 내부 출시/판매/실구매/개인 녹음 업로드는 이번 코드 작업으로 자동 승인되지 않는다.

## 검증

최종 검증 수치와 원본 보존 SHA는 아래 실행 기록에 갱신한다. 이전 전체 1,780 PASS와 이번 변경 후 결과를 혼동하지 않는다.

### 최종 실행 기록 (2026-10-17 00:37~00:39 KST)

- 전체 회귀: **158 suites / 1,792 PASS / 2 의도된 제외 / 0 FAIL**, 118.525초. 마지막 native canary 우선 적용 보강 후 관련 5 suites / **66 PASS**를 다시 실행했다. 이 66개는 전체 결과에 단순 합산하지 않는다.
- 최종 `npm run typecheck`: PASS. `git diff --check`: PASS (기존 CRLF 정규화 경고만 있음).
- Expo offline 의존성 검사: up to date. 오프라인 검사는 신뢰성 제한 경고가 있다.
- 캐시된 Expo Doctor 1.21.4, 네트워크 차단 실행: **18/21 PASS**. 스키마/RN Directory 조회 2개는 네트워크 차단, 나머지 1개는 기존 native/app.json 동기화 경고다. dependency 설치·prebuild는 실행하지 않았다.
- 첫 전체 실행은 테스트 결과를 내기 전에 Windows 프로세스가 `0xC0000409`로 종료되었다. Node 메모리 상한을 명시하고 다른 컴파일과 겹치지 않게 다시 실행해 위 전체 PASS를 얻었다. 원인을 단정하지 않는다.
- DEV `emulator-5556` / `com.justspeak.app.dev`에서 정상 미연결 화면, 합성 Free 2/3, 구독 32/33, 구매 대기, 서비스 동의 UI를 실제 확인했다. 320dp·글자 1.8배에서 스크롤로 동의 버튼 접근, 체크 전 비활성/체크 후 활성, Android 뒤로 닫기를 확인했다. 실제 결제 버튼은 누르지 않았다.
- 화면 예시는 `서비스 UI 예시 · 실제 계정·구독 아님` 표시를 붙인 일시적 QA 주입이었다. 원본 `LocalDevelopmentApp.tsx`를 byte-for-byte 복원했고 SHA256은 `682249077a91b54ab4f4bb92ea0ad5359ed995f6435ccf6ea2df5fac1b2b9732`다. 임시 preview 파일은 제거했다. DEV 앱만 재시작한 뒤 정상 4탭/개발 자료와 예시 제거를 확인했다. 에뮬레이터 화면 1680×2200·density 320·fontScale 1.0으로 복원했다.
- 이 작업에서 실제 Flip5·개인 백업·Play Console·Render 운영 설정을 변경하지 않았다. 기존 실제 복원/녹음 재생 성공은 이전 사용자 확인이며, 이번 합성 검증과 구분한다.

재현 증거: `.local-beta/account-experience-20261017/verification.json`, `final-focused-tests.json`; 전달용 사본: `C:/Users/Guiny/Documents/ChatGPT/just-speak/artifacts/verification-20261017/account-ai-subscription/`.


## 후속 실제 조회

같은 날 실제 Render·Play 읽기 검증을 완료했다. 서버는 기존 baseline이며 새 API404, 승인 요금제는 임시, 기존 서비스 계정의 VERORY 권한 없음, RTDN 미설정을 확인했다. 최신 운영 준비는 [실제 준비 검증 보고서](VERORY_OPERATIONAL_READINESS_2026-10-17.md)를 따른다. 외부 설정은 변경하지 않았다.
