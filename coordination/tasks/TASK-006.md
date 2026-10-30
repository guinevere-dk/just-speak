# TASK-006 — Alpha 차기 Android 후보 정책·결제 안내 정합성 및 안전한 로컬 빌드

- 작성자: ChatGPT
- 작성일: 2026-10-31 (Asia/Seoul)
- 상태: **PASS (로컬 문구/JS/Hermes 검증만)**
- 권장 모델: **GPT-6 Astra / High** (한정된 Android/client 문구·버전·기존 빌드 절차의 QA; 고위험 계정/결제 서버 재설계 필요 시 REWORK/BLOCKED 보고 후 별도 Ultra 검토)
- 저장소/브랜치: `guinevere-dk/just-speak` / `codex/isolated-learning-transfer`
- 선행 기준: TASK-005 ChatGPT PASS 기록 `4ff4ba50463bed24ddf32d1381f380484222acab` (이후 CURRENT 갱신은 정상).
- **PRODUCTION_GO=false. Play/Render 운영 배포·공개·유료 API·고객 데이터 작업 불허**.

## 목적과 현재 사실
TASK-005는 오프라인 emitted 서버 패키징 182검사 및 전체 2,884검사 PASS했으나 기존 Alpha 86/87에 실린 **개인정보·유료 횟수권·탈퇴 안내가 현재 소스와 불일치하는 P0**를 발견했다. 현재 소스에는 무료 월3회, 5/15/30회권 2,900/6,900/11,900원, 자동 갱신 결제 없음, 결제된 미사용 횟수 처리/환불 주의, 16~18세 보호자 관련 안내, 삭제 요청 접수≠삭제 완료가 반영되어 있다. 그러나 Alpha 87의 마지막 관찰은 2026-10-26 검토 중이었으며 현재 Play 승인/테스터 제공 상태를 확인한 적 없다. 서버 최신 정책 소스도 운영에 배포됐다는 증거는 없다.

**이번 목표는 실제 사용자가 받을 다음 Alpha Android 후보가 정확한 고지를 포함하는지 객관적으로 증명하고, 파일/서명/버전/회귀 테스트를 준비하는 것**이다. 기획 미확정 법률/연령/환불 권리를 임의로 확정하거나 판매/배포하지 않는다.

## 수행 요구
### 1. 원천 비교·문구 매트릭스
- 시작 전 `AGENTS.md`, `coordination/PROTOCOL.md`, `npm run workspace:check`, branch/HEAD, 수정되지 않은 로컬 작업 상태 확인. 보존/미추적 파일 손대지 않기.
- Git의 Alpha 86 원본 `2804af014f81521311c2db5a1dedad3c7d732ded`, Alpha 87 원본 `5a22872d21263f33bdcb90e1b5164101fa03e68b`, 최신 HEAD를 `git show`/diff로 **정확히 비교**. 기존 AAB 파일/Play 현재 상태를 볼 수 없으면 *소스 수준 비교*라고 표기; 설치 바이너리/스토어 현재 상태로 추정 금지.
- `src/config/privacyPolicy.ts`, `accountDeletion.ts`, `accountAge.ts`, `src/commerce/billing/creditPacks.ts`, `src/config/statutoryRetention.ts`, 서버 HTML /privacy-policy·/account-deletion, Android 설정/프로필·결제 UI 및 Play로 표시되는 가격/구매 옵션·잔액 API를 검색하고 **문구마다 실제 표시 경로**(앱 bundled / 서버 remote / 로컬 링크)를 대조한다.
- `coordination/reports/TASK-006-COPY-MATRIX.md`에 각각 86/87/현재 문구의 실질 차이, 어느 단계에서 사용자에게 노출되는지, 서버/앱 동시/순차 배포 위험, 변경 전후 근거, 승인 필요 여부를 기록한다. 중복 문구를 없애기 위해 UI/상수 공유가 가능하면 작은 범위에서 수정하고 테스트로 방어한다.

### 2. 정확성·법적 권리 경계
- 사용자-facing 고지가 아래 사실을 뒤집지 않게 한다: 자동갱신 구독 신규 판매 없음(과거 구독은 별도 처리), 무료 월3회 이월 없음, 5·15·30회 일회성 권, 무료 우선 차감, **서버에 검증된 최종 AI 코칭 결과**에만 1회 확정 차감, AI 호출 대기/실패와 잔액 구분, 결과 열람/로컬 연습 무료, 계정 삭제 신청만으로 즉시 파기/자동 환불되지 않음, 실제 유료 삭제 기능은 운영 외부 증빙/법률 확인 전 자동 완료 불가.
- 16~18세 보호자 허락의 본인 진술은 실제 보호자 결제 승인으로 간주하면 안 된다. 미성년 신규 유료 구매 제한 경로와 안내 정합성을 검증한다. '19세 미만 가입 일괄 금지' 문구를 새로 만들지 말고 기존 16세 정책을 유지한다.
- `PRIVACY_POLICY_DATE='2026-10-19'`는 현재 수정된 내용의 시행일로 **자동 변경/소급 확정하지 말 것**. 실제 개정 시행일, 고지 방식, 법률 검토의 승인자가 확정하기 전에는 **P0 정책 게이트 OPEN**으로 명시. 임의의 합법성/환불 약속이나 외부 제공자 보존 기간 단정 추가 금지. 수정이 법률 판단을 요구하면 기존 문구를 보존하고 정확한 쟁점을 보고한다.
- 현재 판매 가격은 코드에 저장된 한국 KRW 가격이며 Play 서버에서 다시 조회해 인증한 가격으로 주장하지 않는다. 새 결제 옵션·자동 결제·무제한 생성 제공 금지.

### 3. Android 내부 테스트 후보 (로컬만)
- **실제 사용자에게 제공된 바이너리를 덮어쓰지 않는다.** 위 비교에서 현재 앱에만 반영된 정책 문구·정합성 개선이 필요하면 신규 versionCode **88** 및 versionName **1.1.9**를 `app.json`, `src/config/appVersion.ts`, `android/app/build.gradle`에서 정확히 일치시키고 다음 Alpha *로컬 후보*로 준비한다. 이전 버전 87을 재사용하지 않는다. 만약 현재 Play에 88 이상이 이미 있다는 증거가 발견되거나 버전 충돌 위험이 있으면 업로드 가능 버전이라고 주장하지 말고 BLOCKED로 보고하고 재지정은 별도 검토받는다.
- 새 AAB/APK가 필요한 이유를 명확히 증명한다. 앱이 서버 remote 정책 페이지만 표시하고 자체 번들 문구는 이미 동일하다면 불필요한 버전 증가/새 빌드는 하지 않는다. 서버 미배포 때문에 생긴 불일치를 **앱 버전 증가만으로 해결됐다고 주장하지 말라**.
- 로컬 기존 SDK·Gradle·캐시만 사용하여 의존성 다운로드, 클라우드/EAS/유료 빌드 없이 Android 후보를 구성한다. 기존 승인된 **서명 빌드 wrapper**가 안전하고 사용자 외부 보관 키를 이미 허용한 대로 참조할 수 있을 때만 *로컬* signed AAB를 생성한다. 비밀키·암호는 로그/보고서/소스에 포함하지 말고 경로/내용을 공개하지 말 것. 키/자격 부족·새 설치 필요 시 signed AAB를 억지로 만들지 말고 **signing NOT-EXECUTED** 보고 후 비서명 로컬 검증까지. 개인 기기/기존 Android 데이터 삭제·설치 금지.
- UI는 가능하면 실제 컴포넌트/Android 테스트 대상(격리 QA 환경에서만)을 사용해 320/360/600dp·글자 180%에서 잘림/동의 확인/구매 금액 표시/스크롤·Back을 검증. 실기기에서 안 했으면 명확히 합성/에뮬레이터라고 표기. 버전·서명 certificate fingerprint·앱 package·arm64·권한 변경 여부, 빌드 아티팩트 해시와 보안 보호 체크, 익명 스냅샷을 보고한다.
- `docs/releases/1.1.9-88-candidate.json`은 **실제로 빌드가 성공한 경우에만** 생성. 후보 ID·source SHA·파일 hash/size·제공 범위·미검증·서명 검증 결과만 포함. 업로드, Alpha 출시, Google Play 심사/등록 및 테스터 이메일 전송은 금지. 빌드에 실패하면 후보가 생성됐다고 주장하지 않는다.

### 4. 테스트와 범위
- `npm run workspace:check`, `npx tsc --noEmit`, 관련 개인정보/계정 삭제·연령·구매·로컬 노트/녹음·클라이언트 UI Jest, Android 빌드 플래그/버전/결제 native 경계를 확인. 변경 전의 안정 버전 87은 그대로 검증 가능한 Git 기록으로 유지한다.
- 전체 Jest는 가능하면 기존처럼 <=12파일 묶음으로 실행하고 253개 파일+신규만 정확히 누락/중복 없이 집계. 2026-10-30 TASK-005의 2,884개에 중복 추가하지 않는다. Windows native 종료 오류는 해당 파일 개별 검증 여부와 process exit를 기록.
- Expo install --check/Doctor의 기존 19/21은 **과거 결과**로 별도 표시; 무단 인터넷 설치/업그레이드/lockfile 변경 금지. 새 빌드와 Kotlin/Gradle 검증은 로컬 의존성 범위만 허용.
- 화면/문구만 바꾸되 TASK-001 구매 지급·TASK-002 정산·TASK-003 삭제/법정 보존·TASK-004 복원/운영 NO-GO를 훼손하지 않는다. AI 모델, prompt, 가격, 상품 ID, 횟수, 로그인, 수집 정보, 서명 또는 package id 변경 금지. 개인정보 저장 기간/법정 의무를 자체 판단으로 변경 금지.

## 절대 금지
Render/Play/Firebase/Cloudflare 운영 변경·배포/업로드, Alpha 게시/심사/테스터 추가·메일 전송, 실제 결제/환불·유료 AI, 외부 자격증명/계정/운영 DB/키 확인, 사용자 개인 녹음·노트·기기 설치/삭제, EAS/유료 Cloud Build, 기존 빌드 삭제/덮어쓰기, 파괴적 git/force push 금지. **로컬 기존 승인 wrapper의 일반 서명 출력만 예외**이며 운영 secret을 사람이 읽거나 복사하지 않는다. 실제 운영 GO 판정은 하지 않는다.

## 완료 조건과 보고
- 실제 UI에 뜨는 **번들/서버 문구 차이** 매트릭스와 해소 범위, 남은 법률/고지/운영 배포 P0를 기록한다.
- 필요 시 신규 88 후보를 로컬에서 구성·검증하고 (실제 생성됐을 때만) hash 기반 후보 보고, AAB 업로드 없음. 파일과 버전, 녹음/DB/서명 키 원본 불변 증빙.
- `coordination/reports/TASK-006-RESULT.md`에 변경파일·최종 소스 SHA·검증 명령/수치·Android AAB 유무·UI 증거 수준·실기기/Play 미검증·PRODUCTION_GO=false·다음 단계 P0를 쓴다.
- 코드를 먼저 커밋하고, 협업 문서/결과보고 및 `coordination/CURRENT.md` REVIEW를 별도 커밋·일반 push로 동기화하며 원격 SHA 확인. `coordination/PROTOCOL.md` 준수, Codex 자체 최종 PASS 금지.
- 실기기/계정/법적 승인 또는 서명 키 사용 환경이 부족해 현 단계 실행이 불가능하면 **사실대로 BLOCKED 또는 미실행 gate로 보고**. 필요 이상의 앱 코드 변경·무의미한 AAB 생성을 하지 않는다.

## ChatGPT 검토
미검토. Codex의 실제 코드 diff/Android 후보·문구 매트릭스 및 검증 결과를 보고 PASS 또는 REWORK 결정.


## ChatGPT 최종 검토 — 2026-10-31

- **판정: PASS — 앱 번들 안내 정합성 수정·JS/Hermes 로컬 검증 범위에 한함.** Android native 빌드/AAB/서명/실화면/Play 업로드는 **미완료**, 실제 공개 출시·유료 결제·운영 반영은 **NO-GO**.
- 검토 구현: `99b0dc8b6b9c7e3066240760d3b36167cd9d56ca`. 결과보고: `f35324a3d7579e7552f34d1fefd81683a9748b42`. 지시서 대비 실제 diff: 7개 파일(앱·Gradle·appVersion 1.1.9/88, `aiDataDisclosure` 문구+VERSION=5, 관련 테스트 3개). 계정/결제/AI 서버·법정 기간·기존 출시 87 소스와 서명 설정은 변경하지 않음.
- 소스 확인: 이전 Alpha 86/87 안내와 현재 번들/remote가 다르다는 원인을 `TASK-006-COPY-MATRIX.md`로 분리하고, 새 bundled AI 처리 안내는 횟수권 구매·소모·환불 vs 이전 구독, 만 16~18세 이용 허락의 본인 진술 vs 유료 구매 보호자 동의를 구분한다. 기존 안내 확인은 버전4에서 5로 정확히 갱신하며 취소/Back/계정별 중복 전송 차단 규칙 유지. 현재 법률적 동의/고지 적법성을 별도로 인정한 것은 아님.
- 증거 교차 계산: `TASK-006-TESTS.json`의 **253개 고유 테스트 파일, 2,888 PASS / 0 FAIL / 온라인 2 SKIP**, 252 통과 suite + 온라인 단독 suite 검증. Windows 3221226505로 중단된 12파일 개별 재실행, `inlineDisclosureUi`의 초기 assertion 실패는 수정 후 단독 검증으로 **교체**됐으며 중복 가산 안 됨. 전체 단일 프로세스 한 번의 PASS를 주장하지 않는다. `TASK-006-BUNDLE.json`: 1.1.9(88) Android production JS 2,493,840 bytes/해시, Hermes 3,531,125 bytes/해시, 11개 번들 정책/UI source-map 근거 확인. ChatGPT는 컴파일을 별도 직접 실행하지 않았으며 Codex의 검증 기록·소스/JSON 대조에 근거.
- **정확한 미완료 경계:** `compileDebugKotlin --offline`은 `FIREBASE_CLIENT_CONFIG_INVALID`로 **실패**. AAB/APK·서명/최종 certificate/package/arm64/permissions 바이너리·기기 스크린샷은 **생성·검증되지 않음**. 비밀 Firebase 입력 없이 실제 Play용 유료 검증 클라이언트를 만든 척하지 않음. `docs/releases/1.1.9-88-candidate.json` 미생성은 지시서에 부합.
- **P0 정책/출시 게이트**: `PRIVACY_POLICY_DATE=2026-10-19`를 이번 수정 시행일로 소급 확정하지 않음. 운영/법률 승인·기존 사용자 고지 방식·Alpha 실제 최댓값/버전 충돌·Render remote 정책, 실기기 가독성·서명·AAB/Play/결제/RTDN/AI·유료 계정 삭제/독립 백업은 미확인. **PRODUCTION_GO=false**.
- **다음 TASK-007**: 승인된 개인 인증정보를 읽거나 꾸미지 않고, 기존 별도 `devLocal` Android 개발 변형을 통해 **Firebase 입력 없이 통과 가능한 안전한 네이티브 QA 경로를 조사·검증**하고, 가능한 경우 기존 QA 에뮬레이터에서 1.1.9(88) 안내의 실제 픽셀·터치·Back 시각 검증. 실제 Play 업로드용 내부 서명 AAB는 별도 정확한 Firebase 클라이언트 입력·실제 Play 버전/법률 승인이 갖춰지기 전까지 생성/배포 승인하지 않음.
