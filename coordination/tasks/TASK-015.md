# TASK-015 — Play 1.1.9(88) 출시 빌드 경로 현실성 검증 및 기술·사업 P0 GO/STOP 결정

- 작성자: ChatGPT
- 작성일: 2026-10-31 (Asia/Seoul)
- **상태: READY**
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
