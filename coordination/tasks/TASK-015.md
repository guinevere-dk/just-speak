# TASK-015 — Play 1.1.9(88) 출시 빌드 경로 현실성 검증 및 기술·사업 P0 GO/STOP 결정

- 작성자: ChatGPT
- 작성일: 2026-10-31 (Asia/Seoul)
- 상태: **PASS (정적 설계 선택·owner-gate 문서화 한정)**
- **Codex 권장 모델: GPT-6 Astra / High**. 이번에는 새 격리 엔진 개발이 아니라 객관적 검증·선택·최소 향후 작업 명세가 중심이다. 실제 native/서명 엔진 수정이 승인되면 별도 Ultra 작업으로 분리.
- 저장소/브랜치: `guinevere-dk/just-speak` / `codex/isolated-learning-transfer`.
- 선행: [TASK-014 최종 제한적 PASS](TASK-014.md) `a273313746fd009d17c2e3ebb384e18d1dcc7e68` (이후 CURRENT 갱신은 정상).
- **PRODUCTION_GO=false / SIGNED_AAB=false / PLAY_UPLOAD=false**. `buildAndroidPlayBundle.ps1`의 Build/VerifyConfig 차단 및 `BLOCKED_DEPENDENCY_ISOLATION`, `BLOCKED_NATIVE_ISOLATION`, `NO_GO_SIGNING_WRAPPER` 유지.

## 문제 — 테스트는 많아졌지만 실제 출시 거리가 줄어들지 않는다
TASK-006부터 Android 1.1.9(88) 정책/디버그 화면을 검증했고, TASK-012~014에서 비밀 없이 signed 빌드를 준비한다며 안전한 정적 사전검사, 일회용 Git source-only 473파일 복제, Node dependency inventory 및 합성 CJS/ESM resolver guard를 구현했다. TASK-014 검증은 28 고유 파일 / 583 PASS이나 실제 dependency stage 0, Gradle/native 0, signed AAB 0이다. 설치 package manifest865개/lock876 위치 대조는 되었으나 설치 파일 provenance/ACL·9개 .node ABI·상위 Node fallback·현재 후보 경로 240자 초과603 entries·현행 Gradle `require.resolve(...,{paths})` 미지원이 남아 있다.

**현재 접근의 숨은 가정**: 'Windows에서 모든 원본/OS 쓰기를 완벽히 배제하는 맞춤형 Node guard와 폐쇄형 복제 빌드'가 실제 Play 내부 테스트 업로드의 필수/최소 경로라는 점. 이는 검증되지 않았다. Android/Expo/Gradle은 쓰기 경로가 많고 원본 외부 읽기까지 원천 봉쇄하는 기능은 OS sandbox 없이는 보장할 수 없다. 600여 경로 길이 충돌과 Gradle Node resolve가 맞춤형 guard의 실제 빌드를 차단한다.

이번 TASK는 **무의미하게 테스트 수만 늘리지 말고**, 사용자 기존 개인 파일·서명/계정 자료를 보호하면서 실현 가능한 *가장 짧은* Play AAB 기술 경로와 **그 실행에 필요한 정확한 별도 승인**을 결정한다. 기술 결론이 '현 코드로 불가'이면 그렇게 결론 내리고 다음 구현의 범위를 좁힌다.

## Phase A — 고정된 현재 사실 및 목표 출시 후보
1. `AGENTS.md`, `coordination/PROTOCOL.md`, `CURRENT.md`, TASK-006~014의 최신 PASS/NO-GO와 `TASK-012-PREFLIGHT`, TASK-013/014 inventory·containment을 읽고 Git remote fetch/ff-only, workspace check/HEAD/clean 여부 확인. 기존 source-only 후보 `ee29c1e...` 포함 모든 ignored outputs/원본 캐시·node_modules/QA AVD/개인자료/서명 파일 보존.
2. 후보 사실 고정: `com.justspeak.app` v1.1.9(88), `internalPlayRelease`, `arm64-v8a`, account verification+AI+billing flags, Play upload signer fingerprint는 **기존 공개 정책 상수**에서만, Firebase client config는 향후 승인된 외부 입력 필요. 기존 TASK-009 Play Alpha87 제공/최고87 및 상품 상태는 **2026-10-31 당시 관찰**이고, 지금도 88 사용 가능하거나 결제 계정 문제가 해소됐다고 말하지 않는다.
3. 현재 TASK-012 signing wrapper가 의도적으로 `Build`/`VerifyConfig`를 무조건 거절함을 AST/source로 다시 확인하되 **실행하거나 차단 해제하지 말 것**. 실제 signed AAB/Google 결제/Render 배포와 구별.
4. 원본 source whitelist 473개가 전체 runnable asset closure라는 오해를 막는다. Play Android build가 정적 import/require/Expo asset registry로 참조하는 **Git 추적 공개 리소스** 중 의도적으로 제외된 이미지/오디오/폰트·manifest·Gradle script 등은 파일명/확장자·코드 참조 기반으로 누락 여부만 살펴본다. 개인 녹음/학습 파일·ignored/private asset·실제 오디오 본문/키 읽기 금지. 누락이 있으면 `ASSET_CLOSURE_BLOCKED` 기록, 기존 whitelist/오디오 금지를 임의 완화하지 말 것.

## Phase B — 빌드 환경 선택: 3개 대안 비교, 실물 빌드 금지
결과가 더 빠르고 신뢰할 수 있어야 하며, '완전한 OS sandbox' 같은 허위 목표로 늘어지면 안 된다.

- **Option A: 짧고 별도의 소스+의존성 물리 복제 작업공간.** `C:\\...\\` 등 짧은 후보 경로는 *정적 경로 길이 예시*로만 비교. 기존 root 아래 `.local-beta/play-candidates/<id>`는 absolute prefix가 길어 603 entries 240자 초과; 외부 짧은 경로 또는 별도 볼륨은 **사용자 승인 없이 실제 디렉터리 만들거나 복사하지 않는다**. relative module ancestor를 빠져나오면 parent repo fallback 위험이 감소하나, 빌드용 dependencies/Gradle/SDK 디렉터리 쓰기 격리를 대신하지 않는다.
- **Option B: 이미 설치되고 승인된 격리 실행 환경**(Windows Sandbox/VM/WSL/컨테이너 등). 사용자의 시스템 기능·CPU/디스크·SDK offline/GUI/Play signing support가 **정확히 확인되지 않으면 `NOT_AVAILABLE_OR_NOT_VERIFIED`**, 새 OS feature/VM/toolchain/npm/SDK 설치 금지. 이름만 들어 안전하다고 주장하지 않는다.
- **Option C: 기존 canonical repo에서 보존 대상 hash/명시 output cache 분리/짧은 staging만으로 빌드하는 기존 wrapper의 안전 재설계**. 이 접근은 RN settings autolinking과 native `node_modules` 내부 generated codegen, CMake/Gradle·IDE 공유 캐시를 건드릴 수 있다. 무엇이 관찰 가능하고 무엇은 보호되지 않는지 구체적으로 밝히고, 불확실성이 남으면 `NO_GO_CANONICAL_BUILD`.
- Option마다 실제 **출처/기존 파일 보호**, Node/Gradle plugin resolution compatibility, 긴 경로·Windows ABI, build.gradle settings/autolinking, Firebase/서명 credential input, 비용/추정 복사량(하한 vs 상한 구분), 진입/실패 cleanup/recovery 금지, 사용자의 승인·P0 해소 정도를 표로 비교한다. 최종 **추천안 1개**와 버린 이유, 정확한 첫 실행 불허 조건을 제출한다. 구현 불가라면 뚜렷한 STOP로 마무리.

## Phase C — 새로운 위험 없는 검증·실행 결정
1. 현재 로컬 소스·lockfile과 공개 RN/Expo Gradle/plugin 자료에서 **소스 수준**으로 필요한 route/setting, artifact/version flags, 603 긴 경로의 임계 원인을 분석. 차기 short root의 길이 절감과 실질적인 native/Windows 한계를 **문자열·synthetic 경로 계산만으로** 시뮬레이션해도 된다. **이번 TASK에서 원본 node_modules 2만여 파일의 실물 복제·SHA전체 수집, 임의 외부 Gradle cache/SDK/JDK/인증/키/비밀 파일 접근, synthetic을 가장한 Native 실행은 금지.**
2. Node custom resolver `registerHooks`가 Expo/Metro/Gradle의 실제 dynamic loader와 호환되지 않는다는 BLOCKED를 변경 없이 인정. 이것을 출시 필수 런처라고 착각하지 않는다. 단순한 off-line Node metadata 검증과 **실제 Gradle 실행 가능성의 proof는 분리**. 새로운 resolver/Hook/security engine 개조 작업을 이번 단계에서 시작하지 않는다.
3. 네이티브 빌드에 실제로 필요한 신규 승인(짧은 별도 경로 사용/원본 공개 dependency physical copy/독립 Gradle cache read-only inventory 또는 승인된 OS Sandbox/서명·Firebase 입력의 별도 사용/실기기)을 **서로 독립된 승인 단위**로 정의한다. 세밀한 민감값·파일 위치·인증정보를 요구하지 않으며 사용자가 승인하지 않은 활동을 실행하지 않는다.
4. 사업 출시 **외부 P0 두 가지를 우선**: (a) Play Console **긴급 결제 계정 경고** 원인·신규 판매/정산 영향의 계정 소유자 확인, (b) 개인정보 개정 시행일·기존 87 사용자 고지 및 미성년 구매·유료 계정 탈퇴/보존 처리의 제품/법률 승인. 기존 TASK-009/010 근거에서 무엇이 아직 owner-dependent인지 정확히 요약. 사적인 결제 계정/금융정보를 직접 조회/기록하지 말고 **비식별 결론을 owner가 전달**하도록 하는 짧은 handoff만 작성. 이 P0는 AAB가 만들어져도 별개다.
5. Render 최신 소스 미배포/전체 writer fence·독립 백업·같은 키 복원·외부 구매/환불/삭제 watermark와 실제 Linux Node24.22.1, RTDN/AI 실거래도 별도 P0다. 오프라인 파일 준비 성공을 배포 GO로 승격하지 않는다.
6. 결론으로 **가장 작은 다음 실행** 한 가지를 정의: 사용자 별도 승인 *전에는 실행 불가*인 항목을 `NEEDS_OWNER_APPROVAL`, 기존 로컬 안전 합성/정적 검사로 가능한 항목 `READY_FOR_SCOPED_IMPLEMENTATION`, 기술적으로 실행 불가능/미검증 `BLOCKED`로 분류. 다음 작업에서 수정할 코드/검사 파일을 구체적으로 지정하되, 이번 작업에서 건드리지 않는다. 이 한 가지 작업이 실제 native AAB 단계로 얼마나 가까워지는지를 명시적으로 기술하라.

## 완료 산출물과 검증 기준
- `coordination/reports/TASK-015-RELEASE-PATH-OPTIONS.md`: option A/B/C 비교·권장안/거절 사유, 파일 경로·Gradle/asset/dependency closure 문제, 다음 최소 승인/범위와 STOP. **새 원본 파일 삭제/옮김/빌드 금지**.
- `coordination/reports/TASK-015-OWNER-GATES.md`: Play 결제 긴급 경고·법률/고지/유료 삭제, Firebase/서명·실제 Play/RTDN/AI/Render·백업/복구에 대한 owner/evidence/permission. 운영 자격증명/계정/고객 데이터는 보고서에 포함하지 않음.
- `coordination/reports/TASK-015-RESULT.md`: source SHA, 실제 조사 범위·검증, 최종 한 가지 권장 기술 경로, `NEXT_STEP_KIND` 및 blocker, `SIGNED_AAB=false/PLAY_UPLOAD=false/PRODUCTION_GO=false`. 기존 TASK-014 583 테스트를 이번에 실행하지 않았다면 새 통과로 반복 기록하지 않는다.
- 필요하면 `coordination/reports/TASK-015-PATH-MODEL.json`(비민감 fake root 길이 simulation)만. 새 JavaScript/PowerShell signing/Gradle 런처를 무리하게 제작하지 않는다. 이번 task는 **설계 선택 및 사업 gate 우선순위 결정**이므로 구현 없이 리뷰 문서만 제출 가능하다.
- 검증: `npm run workspace:check`, `npx --no-install tsc --noEmit`, 공개 버전/빌드 옵션·assets 경로의 정적 read-only check, `git diff --check`. 외부 URL/Play/Render 실제 탐색/운영 변경이나 새 SDK/npm install/빌드·실사용자 파일을 필요로 하지 않아야 한다. 실패/미확인 분리.
- `coordination/PROTOCOL.md`대로 감사/설계 문서 커밋 먼저, RESULT + `CURRENT.md` REVIEW 별도 commit/일반 push/원격 SHA 확인. Codex는 PASS/다음 TASK를 자동 시작하지 않는다.

## 절대 금지
TASK-012의 signed wrapper `Build`/`VerifyConfig` 차단 해제·실행, Android Gradle/devLocal/release/build, Play/Render/Firebase/Cloudflare/OpenAI 외부 상태 변경/실결제/환불/RTDN/AI/삭제, 외부 Firebase client/키/DPAPI·운영 DB/백업/음성/실기기 접근, 기존 후보/캐시/node_modules·Gradle output 정리·수정·자동 사용, 전체 dependency 복제, 외부 짧은 root 생성, 새 VM/SDK/리소스 설치, 강제 Git 수정·push 금지.

**현재 출력: BLOCKED_DEPENDENCY_ISOLATION / BLOCKED_NATIVE_ISOLATION / NO_GO_SIGNING_WRAPPER / SIGNED_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false.** TASK-015 문서 PASS만으로 하나라도 풀지 않는다.

## ChatGPT 검토
미검토. 구체적 근거 없는 '안전한 native build' 주장이나 P0 사업 위험 우선순위 누락, 이미 확인된 603 path 및 Node/Gradle resolver 제약을 회피하는 허위 승인, 불필요한 새 보안 코드와 외부 변경이 없는지 검토해 PASS/REWORK 결정.


## ChatGPT 최종 검토 — 2026-10-31

- **판정: PASS — 출시 경로 옵션의 정적 비교·경로 모델·Play/법률/운영 owner-gate 문서화에 한정.** **NEXT_STEP_KIND=NEEDS_OWNER_APPROVAL, 실제 실행 STOP**. `SIGNED_AAB=false` / `PLAY_UPLOAD=false` / `PRODUCTION_GO=false` / `NO_GO_SIGNING_WRAPPER` / `BLOCKED_DEPENDENCY_ISOLATION` / `BLOCKED_NATIVE_ISOLATION` 유지. TASK-015는 실행 가능한 AAB 빌드나 기술적/법률 GO 승인이 아니다.
- 검토 설계 커밋 `849ea2b1f0b250c37d349c5577bfdfa5fe6336fa`, 보고 커밋 `92d079817b038e462e909b66216066d67c4cc017`. 실제 변경 파일은 `TASK-015-RELEASE-PATH-OPTIONS.md`, `TASK-015-OWNER-GATES.md`, `TASK-015-PATH-MODEL.json`, `TASK-015-RESULT.md`, `coordination/CURRENT.md` 문서5개에 한정. 앱/서버/Android Gradle·signing wrapper/로컬 Node resolver/의존성·판매 정책 소스는 미수정.
- **옵션 판단**: A는 원본 repo 밖의 짧은 물리적 일회용 root + 독립 검증된 공개 source/dependency를 사용해, 원본 고정 출력과 부모 `node_modules` fallback을 회피할 수 있는 **설계 후보**라는 논리적 근거가 있다. 하지만 실제 디렉터리·복제·Gradle 실행으로 검증하지 않았으므로 `A_READY`가 아니라 `A_CONDITIONALLY_RECOMMENDED_STOP`. B는 승인된 VM/Sandbox/Android 환경의 유무·SDK/서명 호환 `NOT_VERIFIED`, C는 원본 RN settings autolinking 및 라이브러리 CMake/codegen/cache writes 위험이 미해소되어 `NO_GO_CANONICAL_BUILD`; 자동 fallback 금지. A가 장기적으로 효율적인 선택인지 실제 비용/성공률은 검증되지 않았음.
- **경로 수치**: `TASK-015-PATH-MODEL.json`은 기존 node_modules prefix127문자와 **가짜 새 prefix21문자**의 차이106을 정적으로 계산. TASK-014의 기존 관찰 240자 초과603·상대 180자 초과3에 근거한 '최소600개 해소, 0~3개 잔존 가능'이라는 **가정하의 범위**는 타당하다. 실제 long-path 지원·미수집/향후 generated CMake/Ninja paths를 새로 실측한 것은 아니므로 603개 모두 해결됐다고 해석 금지.
- **자산 범위**: `index.ts` 기준 literal relative import/require 정적 추적251 공개 text files, 이미지8 참조/고유6 Git 추적 및 기존 whitelist 포함. dev path `src/dev/fixtures/synthetic-tone.m4a`는 source-only whitelist에서 제외됨. 그러나 현 Play entry의 필수 누락 증거는 없으므로 `ASSET_CLOSURE_BLOCKED_FOR_FULL_RUNNABLE_SOURCE`와 `PRODUCTION_ASSET_CLOSURE_NOT_VERIFIED`를 분리. 음원 본문은 읽지 않았으며 생산 이미지/오디오·Metro dynamic/package graph 전체 closure PASS 아님.
- **검증 경계**: `npm run workspace:check`, `npx.cmd --no-install tsc --noEmit`, PowerShell AST/signing 선행 무조건 거절·source/asset 정적 검사·diff check PASS는 Codex 현지 실행/문서 증거와 Git diff 범위로 확인. **신규 Jest=0, Gradle/native=0, signed Build/VerifyConfig=0**. TASK-014 과거583개를 이번 성공에 합산하지 않았고 ChatGPT가 실제 Windows PC에서 명령을 재실행한 것은 아님.
- **owner P0 및 승인 분리 적절**: ① Play 결제 계정 긴급 경고의 정확한 원인 범주/판매·정산 영향·해결 상태와 확인 시각(계정 소유자, 비식별 결론만), ② 개인정보 2026-10-19 실제 시행일/기존87 사용자 고지·미성년 결제·유료 계정 삭제·환불/법정 보존(제품 및 법률 책임자), ③ PC/저장소 소유자의 정확한 짧은 외부 root·공개 파일 범위/해시 manifest·용량/복제 한도 승인, ④ 제한된 Gradle cache read 승인, 그리고 별개 Firebase/서명/기기/Play·실거래/운영 배포 승인. ①②를 AAB 개발만으로 해소하지 못함.
- **다음 상태**: `TASK-015 PASS`로 마치고 **자동 TASK-016 READY를 생성하지 않는다**. 본 TASK 결정은 `NEXT_STEP_KIND=NEEDS_OWNER_APPROVAL`이고, 아직 실사용 가능한 정확한 짧은 경로·승인된 공개 dependency file manifest·운영/결제·법률 게이트가 없다. 임의로 새 빌드/복제 지시서를 READY로 열면 승인 없는 환경 변경·과잉 개발을 유도한다. 다음 지시서는 소유자가 범위/경로/입력·행위별 승인을 명시하거나, 권한 없는 **read-only preapproval 범위**를 별도로 요청했을 때 신규 ID로 작성. 현재 `CURRENT.md`는 `TASK-015 PASS / NEXT: OWNER_APPROVAL_REQUIRED` 상태로 유지하며 Codex는 새로운 READY/REWORK 없이 진행하면 안 됨.


## 2026-11-01 사용자 추가 확인 — SideClock 정산 알림, 매일 오픽 진행 재개

사용자가 2026-10-31에 관찰된 Play 결제 계정 긴급 경고를 **SideClock 수익금 지급을 위한 별도 처리 사항**이라고 확인하고, 매일 오픽은 이를 무시하고 개발을 진행하라고 지시했다. 따라서 위 최종 검토의 'Play 결제 계정 경고 확인'을 **매일 오픽의 TASK-016 기술 작업을 가로막는 P0로 반복하지 않는다**. 기존 미확인 이력과 당시 판단은 감사 기록으로 보존하고 최신 프로젝트 분류는 [TASK-015-OWNER-GATES 정정](../reports/TASK-015-OWNER-GATES.md)을 우선한다.

새 지시 `TASK-016`은 재개하되, 이 '진행'은 외부 작업공간·실제 앱/의존성 복제, Native/서명·Play 게시/실거래·Render 운영 변경의 포괄 승인이 아니다. 사용자 작업 디렉터리 내 소스/테스트와 합성 실험·비민감 정적 분석만 READY로 허용하고, 실제 외부 파일 쓰기/네이티브 실행은 별도 범위·안전 증거·명시적 승인 뒤 진행한다. 나머지 출시 P0는 계속 유지한다.
