# TASK-023 — 실제 공개 입력 manifest 생성과 동적 의존성 검증 경계 분리

- 작성: ChatGPT / 2026-11-01 (Asia/Seoul)
- **상태: PASS (실제 선택 공개 파일 manifest 검증 범위 한정)**
- **권장 모델: GPT-6.1 Sol / High**
- 저장소/브랜치: `guinevere-dk/just-speak` / `codex/isolated-learning-transfer`
- 기준: TASK-022 구현 `e0fd9458f9d5b92bfa1dc4b79a8cc44c468d20a1`, REVIEW `ce7761d7658f46822e001aaaf6a0f294d9cf5959`; 이 지시서 발행 커밋으로 ff-only 동기화.
- **실행 경계:** `SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH` 그대로. 실제 외부 staging·native/Gradle·키/Firebase·스토어 업로드 승인 없음.

## 문제와 목표

TASK-022에서는 필요한 공개 빌드 파일만 정확한 경로로 허용하고 39 PASS/0 FAIL/2 SKIP 검증했지만, **완전한 Release 입력 집합은 여전히 BLOCKED_INPUT_CLOSURE**다. 정적 PE import 분석만으로 Hermes ICU 동적 로딩을 단정할 수 없고, Metro/native/SQLite 최종 선택은 실행 전 완전히 증명하기 어렵다. 매번 파일 10~50개만 hash하고 끝내면 실제 빌드를 향한 진척이 없다.

**이번 TASK의 실물 산출물은 실제 현재 설치된 공개 source/dependency의 파일별 SHA256·크기·선택 근거를 가진, 다음 복사 단계에서 소비 가능한 기계 판독 manifest**다. 다만 검증하지 못한 동적 항목을 임의 INCLUDE하지 않으며, manifest 생성 성공을 출시·실제 staging GO로 오해하지 않는다.

## 1. 시작·보호

1. `AGENTS.md`, `docs/WORKSPACE.md`, `coordination/PROTOCOL.md`, `CURRENT.md`, TASK-018~022 결과·공개 입력 결정, `scripts/androidPlayIsolatedStage.cjs` 및 TASK-019/020 계획/계약을 확인. `npm run workspace:check`, git status/fetch/ff-only. Dirty/분기/원격 drift면 STOP.
2. 이전 TASK-017/018 실제 APK/AAB·외부 root·cache, TASK-020~022 원시 fixture/manifest/증거 및 보존 자료를 수정·복사·정리하지 않는다. 현재 canonical의 **Git 추적 공개 소스와 명시적으로 분류한 설치 공개 npm/RN/Expo 파일만 읽기 전용** 사용. 링크를 따라가지 않고 private/secret/DB/녹음·ignored 임의 경로 내용은 조사 금지.
3. app/서버/Gradle·서명/Firebase·package-lock·상품/버전 수정 금지. 새 최소 **read-only manifest builder**(`scripts/` 한 파일 또는 `artifacts/task-023-*/`의 재현 가능한 helper), focused tests, 보고서만. 기존 stager의 fixture-only scope 및 NO-GO를 절대 풀지 않는다.

## 2. 진짜 입력 manifest 작성

1. 현재 HEAD 기준 Git-tracked 공개 source 파일 목록과 package-lock이 식별하는 설치 npm package distribution을 시작점으로 사용. TASK-018 성공한 Debug 물리 staging 방식과 TASK-022 INCLUDE 37개를 비교하되, 과거 경로/이전 candidate를 재사용하지 말 것. npm top-level과 하위 dependency path를 구분하고 provenance가 불명확한 파일은 목록에서 `UNVERIFIED`로 분리.
2. source 대상은 **현재 Git 추적본**의 app entry/src/assets/Android 공개 설정 및 필수 빌드 스크립트/공개 서명-policy JSON. 의존성 대상은 승인 범위의 RN/Expo/Metro/Hermes/Gradle plugin/SQLite 공개 distribution 중 빌드에 필요한 것으로 분류한 파일. 현재 `publicPath`를 통과하는 경로만을 기본으로 하고 TASK-022 exact 예외도 반영. 필수 경로가 deny에 걸리면 안심하고 목록에서 빼지 말고 `BLOCKED_INPUT_CLOSURE`에 근거를 남겨라.
3. **명시적으로 공개로 분류된 선택 파일 전체**의 상대경로, 종류(source/dependency), bytes, SHA256을 읽기 전용으로 계산한 `{sourceSha,files:[{path,kind,bytes,sha256}]}` 호환 manifest와 정확한 `SHA256(UTF8(JSON.stringify(manifest)))`를 만든다. metadata-only 수치와 실 SHA 증명을 혼동하지 않는다. source fingerprint와 lockfile SHA, 선택 파일 수·바이트·경로 길이 최대·상한 초과·프로비넌스 불확실 건수를 기록.
4. raw 전체 입력 manifest는 **새로 생성한 ignored `artifacts/task-023-*`에만 보존**하고 Git에는 SHA/건수/범주별 집계와 필요한 소수의 공개 샘플만 커밋한다. private absolute path, binary contents, key/credential, 녹음 목록, 전체 2만~3만 경로를 RESULT에 게시하지 않는다.
5. 범위 한도: 공개 파일 최대 **50,000개, 총 1GiB, 파일당 16MiB**(TASK-022의 개별 exact 예외만). 예상 출력 경로는 문자열로만 검증; 실제 외부 root 생성/충돌 조회 금지. 현재 파일이 변경/누락·비공개 의심·hash drift/TOCTOU·예산 초과/링크/숨김/생성물이라면 fail-closed로 해당 파일을 분리하고 원인 기록; 설치/재취득/자동 보정 금지. 파일 전체가 검증됐다는 주장 금지.
6. 기존 debug 빌드와 Release 사이의 unresolved **Hermes ICU/OS LoadLibrary, Metro dynamic assets, SQLite publication 조건, RN/Android native generated dependency**를 항목별로 **STATIC_INCLUDE / STATIC_EXCLUDE / RUNTIME_UNVERIFIED**로 기록. 실행하지 않고 알 수 없는 사실을 정적 결론으로 만들지 말 것. 정적 입력 선택을 마친 경우에도 `PUBLIC_MANIFEST_PREPARED_RUNTIME_GATES_OPEN`이고 `PUBLIC_INPUT_CLOSURE_READY`는 아니다.

## 3. 검증

- manifest generator는 독립된 **소규모 synthetic fixture**에서 SHA·size/provenance/중복·case-fold·prefix·허용목록/비밀·해시 drift·실패 보존을 focused tests로 확인. source metadata drift 전/후/파일 내용 변경, unknown npm distribution, symlink/hardlink, 경로/bytes 초과를 부정 검증. 기존 `validatePublicPaths`를 재사용하고 중복 구현하지 않는다.
- 실제 입력 manifest에는 복사·수정·실행 없이 **metadata precheck → 명시 공개파일 read/hash → 재검증 → local ignored manifest**만 수행한다. 실제 공개 input package들이 build에 충분한지 *실행 검증했다고 주장하지 않는다*. 보안이나 근거가 불명확하면 `BLOCKED_INPUT_CLOSURE`와 정확한 blocker를 기록.
- `npm run workspace:check`, `npx --no-install tsc --noEmit`, `node --check`, 관련 Jest, `git diff --check`. wrapper Build/VerifyConfig NO-GO·Gradle Debug-only guard 기존 상태 focused source/AST 확인. Windows junction/hardlink EPERM은 SKIP/NOT_VERIFIED.
- 새 실행기가 디스크에 대량 dummy 파일을 만들거나 Gradle/Metro/Hermes/Java/네트워크를 실행하지 않는다는 근거를 기록한다.

## 완료 조건/보고

1. `coordination/reports/TASK-023-PUBLIC-MANIFEST.md`: 실제 선택 파일 수·hash된 byte 합계, source SHA/lock/manifest digest, 현재 선택 규칙과 누락 범주, 정적/동적 분리, 안전한 다음 **1회 공개 staging**에 필요한 사용자 승인(root·파일 수/size·보존·재취득 제외)를 제시.
2. `coordination/reports/TASK-023-RESULT.md`: 구현 SHA·테스트 결과·미검증/차단 항목·보존, `PUBLIC_MANIFEST_PREPARED_RUNTIME_GATES_OPEN` 또는 `BLOCKED_INPUT_CLOSURE`. 성공해도 `externalStageAllowed=false / buildAllowed=false`.
3. Codex는 구현→REPORT/CURRENT **REVIEW** 별도 커밋, 일반 push/원격 SHA 확인 후 중단. PASS·다음 TASK·실행 승인은 ChatGPT 담당.

## 절대 제외

실제 외부 work root 생성/복사, canonical node_modules 통째 복사/무차별 해시, SDK/npm 설치/다운로드, Hermes/Gradle/Metro/native 빌드/실행·`--dry-run`, signing key/DPAPI/Firebase private 조회, Play Console/업로드/게시·Render·실기기/실구매/AI/RTDN·운영 DB/음성 접근, 기존 APK/AAB/cache/fixture 정리, `git clean/reset --hard`/force push, release guard·서명 barrier 해제.

## ChatGPT 최종 검토 — 2026-11-01 (Asia/Seoul)

- **PASS (범위 한정)**: 구현 `71c0d59b2d5535fdad6479581f73f4995f1d0b63`, REVIEW `1cd4c029f4a7b52a458a781b9e6ac0ce9439dcde`. GitHub `androidPlayPublicManifest.cjs`·집중 테스트·RESULT/VALIDATION 확인. 원격 code·문서 검토이며 ChatGPT가 Windows의14,862 로컬 파일을 재해시한 것은 아니다.
- 공개 선택 **14,862파일/157,700,428bytes** 전체 SHA256을 고정한 compatible manifest digest `951c9a1e7d047269a445e78d09d7c57c60e52a9158ac24de3e88d6d892b645a5`. Git-tracked source blob/CRLF와 lock-associated npm metadata 확인; registry byte attestation은 미검증.
- **17 PASS/0 FAIL/1 SKIP** Jest, workspace/TypeScript/CJS syntax/diff PASS 보고. hardlink EPERM SKIP, junction rejection NOT_VERIFIED; 툴이나 Android runtime 직접 실행 없음. CLI MANIFEST_SELECTION_REQUIRED, stager fixture-only, wrapper Build/VerifyConfig NO_GO 유지.
- 전체 `BLOCKED_INPUT_CLOSURE` 타당: 공개 후보5,920개 deny 중 Android CMakeLists, vector-icons fonts/Metro assets, Hermes ICU/SQLite 선택/native generated dynamic input이 남음. manifest prepared는 build readiness가 아니다. `SIGNED_PLAY_AAB=false/PLAY_UPLOAD=false/PRODUCTION_GO=false`.
- **TASK-024 READY**: 확인된 Android CMake·asset 필수 deny만 exact 허용하고 실제 manifest 재생성/다음 공개-only Debug 실측에 필요한 owner 별도 승인 범위를 명료화. 실제 외부 복사/Gradle·서명은 이 READY에서 계속 금지.
