# TASK-012 결과보고서

- 상태: **REVIEW — 비밀 비접근 정적 사전검사·출력 충돌 방어의 검토 대기**. Codex 자체 PASS 없음.
- 시작 커밋: `bfd390a72ad052f0485965c0584706d3d38fa51e`.
- 구현 커밋: **`985af2233937e3fd168924100015a8a0e3ae8263`**.
- 브랜치: `codex/isolated-learning-transfer`.
- **SIGNED_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false**.
- 권장 모델: GPT-6 Astra / Ultra. 핵심 엔진 담당 하위 에이전트는 이 조합으로 명시적으로 실행했다. 주 세션의 모델·추론 수준을 별도로 검증하지 않았으며 전체 작업이 동일 조합이었다고 단정하지 않는다. 테스트·정적 감사는 병렬 분담 후 주 작업자가 검토했다.

## 결과와 실제 차단

**기존 Play wrapper의 Build/VerifyConfig를 차단하고, 파일을 만들지 않는 별도 Preflight 경로를 구현했다. 실제 signed 빌드는 계속 `NO_GO_SIGNING_WRAPPER`다.** source SHA·브랜치·버전·패키지·출력 후보가 정적 조건을 충족해도 Gradle이나 서명을 실행할 권한은 생기지 않는다.

정적 감사에서 RN settings의 `android/build/generated/autolinking` 고정 출력, safe-area CMake의 기존 `android/build/generated/source/codegen/jni` 고정 입력, Firebase generator의 `android` 내부 `build` 출력 제한을 확인했다. app buildDirectory나 AAB 복사 목적지만 바꿔서는 전체 intermediate/native/cache를 격리할 수 없다. 따라서 **`BLOCKED_NATIVE_ISOLATION`**을 명시하고 실행 가능한 Play용 init/격리 빌드를 완성했다고 주장하지 않는다. TASK-007/008의 devLocal/x86_64/debug 증거를 Play/ARM64/서명 증거로 재사용하지 않았다.

- `scripts/buildAndroidPlayBundle.ps1`: Preflight 외 모드를 credential 환경값 저장·외부 경로 계산·파일 검사보다 먼저 무조건 종료한다. 승인/force 우회 옵션이 없다. Preflight도 success/catch 모두 종료해 legacy body로 진행할 수 없다. 비밀 입력 인자를 빈 값이라도 명시하면 거부하고, Node 시작 전에 loader 환경변수의 존재만 확인한다. 기존 cryptographic/서명 hash/certificate/manifest 검증 본문은 그대로 보존했다.
- `scripts/androidPlayPreflight.cjs`: 정확한 `internalPlayRelease`와 5개 명시 flag(총 6개 선택자), 1.1.9(88), `com.justspeak.app`, ARM64만 허용한다. 현재 HEAD/지정 브랜치/clean 상태/추적 source를 확인하고, Git filter/include와 assume-unchanged/skip-worktree, 암묵적 signing/Gradle/Node/계정 환경변수를 거부한다. 환경값을 열거하지 않는다.
- 후보 출력은 저장소의 `.local-beta/play-candidates/<소문자 32hex>` 아래 신규 절대 경로로 제한한다. 상대/traversal/대소문자 alias/다른 root/기존 파일·디렉터리·symlink/junction/hard link 충돌을 거부하며 source의 link도 거부한다. 결과에는 제안한 intermediate/resource/codegen/native/manifest/AAB/log/identity 경로를 표시하되 **PROPOSED_ONLY_NOT_EXECUTABLE**이다.
- 출력 생성·원자적 예약 API는 없다. 두 실제 PowerShell 프로세스가 같은 미생성 후보를 검사할 수 있지만 양쪽 모두 `reserved=false`, `buildAllowed=false`다. 이는 동시 빌드 lock의 성공 증명이 아니다. 실제 예약·전체 출력 격리·실패/중단 복구는 후속 작업이다.

## 검증과 보존 증거

최종 선택 회귀는 **23개 고유 파일 / 402 PASS / 0 FAIL / 0 SKIP**다. 변경하지 않은 관련 회귀 20파일 246개, wrapper AST/보존 검사 1파일 5개, 신규 Preflight 2파일 151개(단위138 + 실제 PowerShell/Git 합성13)를 합한 수치다. 앱 전체 Jest 통과 주장은 아니며 TASK-011의 과거 수치와 합산하지 않는다.

`npm run workspace:check`는 정규 폴더·지정 브랜치·release82 계보·1.1.9(88)를 확인했다. 최종 `npx --no-install tsc --noEmit`, CJS `node --check`, PowerShell AST parse, `git diff --check`가 통과했다. 의존성·네이티브 설정을 바꾸지 않았으므로 Expo 온라인 설치/Doctor·실제 Android 빌드·서버 artifact 재생성은 실행하지 않았다.

[TESTS.json](TASK-012-TESTS.json)에 **28회 Jest 시도**, 원시 JSON/log SHA256, 최종 파일별 선택, 합성 보존 증거를 기록했다. 초기 wrapper 시험은 테스트 환경의 `NODE_ENV` 타입 누락으로 실행되지 않았고, 다음 시도는 PowerShell 모듈 준비 progress 출력 때문에 stderr assertion 1건이 실패했다. 테스트 환경 타입과 progress 표시만 고친 뒤 최종5개가 통과했다. 신규 시험은 초기 타입 오류(0개), 제한 실행의 link 생성 EPERM(103통과/4실패), 개발 중125통과, 합성 PowerShell 환경의 PATHEXT 누락(140통과/7실패)을 보존하고 최종151통과로 모두 대체했다. 실패/중간 통과를 최종402에 더하지 않았고 제품 검증을 완화하지 않았다.

최종 단위 증거126사례와 실제 PowerShell 실행19회에서 보존한 source/출력/Git metadata의 전후 manifest hash를 대조했다. AAB/identity/log/intermediate/snapshot/cache/codegen·link 충돌 sentinel의 개별 hash/mtime도 포함한다. 실제 PowerShell 검증이 사용한 공개 source·엔진·wrapper의 바이트 해시는 최종 작업 트리와 일치한다. 실제 출력 예약/서명/네이티브 실행은 검사 수에 포함하지 않는다.

기존 `internalPlayBuildWrapper.test.ts`는 합성 키와 DPAPI mock으로 legacy Build를 실행하던 시험이었다. 이번 작업에서는 Build/VerifyConfig를 실행하지 않도록 **PowerShell AST의 무조건 차단·종료 검사**로 바꾸고, 기준 커밋의 legacy body 전체를 LF 정규화 SHA256으로 고정해 검증 약화가 없음을 확인한다. 원래 body hash는 `4365bd5a986a2ed7b3516f99c775b2f82fa096b0d8d7a29bf1416a6c05a42705`다. 이것은 실제 키나 AAB의 hash가 아니다.

새 테스트는 fresh synthetic repository만 사용한다. 실제 PowerShell→Node→Git 실행도 복사한 공개 source와 새 Git commit/후보 경로만 사용하며 실제 프로젝트의 `.local-beta`/Android 산출물을 조사하지 않았다. 충돌 sentinel은 이번에 만든 합성 AAB/identity/log/intermediate/snapshot/cache/codegen 바이트다. 새로운 합성 link/폴더와 raw evidence는 보존했다. 실제 keystore/DPAPI/Firebase 파일의 존재·위치·내용·해시·권한을 조사하지 않았다.

## 변경 파일과 사용 문서

| 파일 | 목적 |
| --- | --- |
| `scripts/buildAndroidPlayBundle.ps1`, `scripts/androidPlayPreflight.cjs` | 서명 진입 차단과 비변경 정적 검사 |
| `tests/security/internalPlayBuildWrapper.test.ts` | 실행 없는 AST 보안 경계와 legacy 검증 보존 |
| `tests/security/androidPlayPreflight.test.ts`, `tests/security/androidPlayPreflightProcess.test.ts` | 계약·충돌·link·비밀 비접근·실제 PowerShell/Git 합성 검증 |
| [OUTPUT-INVENTORY](TASK-012-OUTPUT-INVENTORY.md) | 기존 쓰기 순서와 공유 출력/캐시 16개 범주의 정적 근거 |
| [PREFLIGHT](TASK-012-PREFLIGHT.md) | 안전한 명령 예시, 결과 해석 및 미검증 경계 |
| 이 RESULT, TESTS.json, `coordination/CURRENT.md` | 구현 SHA·검증 근거·REVIEW 전달 |

앱/서버 실행 코드, Android Gradle 설정과 Firebase/signing 정책 상수, 버전·가격·상품·모델·개인정보 시행일·보존 규칙·의존성·운영 설정은 변경하지 않았다. 기존 자료 삭제·이동·덮어쓰기, Gradle/native 빌드, 실제 Build/VerifyConfig·서명·AAB 생성·Play 업로드/게시·운영 서비스/기기 접근은 실행하지 않았다.

## 한계와 남은 조건

1. **정적 적합성만 확인**: Preflight는 서명키/DPAPI·실제 upload fingerprint·Firebase config·Google 로그인·AAB package/version/권한·ARM64 실행을 검증하지 않는다. 각각 NOT_VERIFIED다. 알려진 native/Firebase 출력 충돌을 해결하는 승인된 구현과 별도 실제 빌드 승인이 필요하다.
2. **동시성/신뢰 경계**: output 비존재 재확인은 예약이 아니다. 신뢰된 PowerShell/Node/Git 및 local Git metadata를 전제로 한다. loader/env/filter/include의 알려진 주입 경로를 거부하지만 악성 실행파일·검사 중 metadata 교체에 대한 OS sandbox나 전체 source의 원자적 동결 증거는 아니다. wrapper 바깥의 임의 직접 Gradle 명령도 OS 차원에서 막지 않는다.
3. **Play/제품**: 최고87·당시88 미사용은 TASK-009의 2026-10-31 관찰이며 이번 조회/예약이 아니다. 업로드 직전 다시 확인해야 한다. 긴급 결제 계정 경고의 원인·판매 영향은 소유자 확인이 필요하고, 개인정보 시행일·기존87 이용자 고지·미성년 결제·유료 탈퇴/법정 보존의 제품·법률 승인은 미완료다.
4. **실운영 검증**: 실제 Firebase/ARM64 실기기·Play 구매/환불/RTDN/AI E2E, 운영 전체 writer fence·독립 암호화 backup·동일 키·외부 결제/삭제 watermark·격리 실복원·목표 Linux 환경은 여전히 P0다. 이번 작업에서 Play/Render/Firebase/Cloudflare/OpenAI 운영 UI/API·실계정·고객 DB/음성에 접근하지 않았다.

허용된 코드·합성 검사 결과를 REVIEW로 제출한다. 실제 signed 빌드와 운영 GO의 차단은 유지하며 최종 PASS/REWORK는 ChatGPT가 결정한다.
