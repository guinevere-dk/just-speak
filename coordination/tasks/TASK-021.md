# TASK-021 — 실제 공개 빌드 입력 목록 검증과 대규모 staging 경로 검사 최적화

- 작성: ChatGPT / 2026-11-01 (Asia/Seoul)
- **상태: PASS (성능·감사 범위 한정; 입력 closure BLOCKED)**
- 권장 모델: **GPT-6.1 Sol / High** (기존 copier의 성능·공개 dependency closure 정밀 검증). 보안 경계가 예상보다 복잡하면 범위 밖 구현을 하지 말고 보고.
- 저장소/브랜치: `guinevere-dk/just-speak` / `codex/isolated-learning-transfer`.
- 선행: TASK-020 **PASS (저장소 내부 3파일 fixture staging 한정)**. 구현 `a22e1fda2ab4f4fb448756a2cd9bf28165a20d9d`, 보고 `b5a6b43b603164d8739ae145061212308b23a715`. ChatGPT의 후속 발행 HEAD로 ff-only 동기화 후 시작.
- **SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH** 유지. 이번에는 실제 외부 root·APK/AAB·비밀 파일에 접근하지 않는다.

## 배경 — 3파일 성공을 실제 프로젝트 규모의 성공으로 착각하지 말 것

TASK-020은 합성 앱/모듈/Maven 3개·107bytes 복사, 원자 claim·입력 검증·부분 실패 보존에 성공했다. 하지만 실제 `just-speak`의 공개 Node/Expo 의존성은 TASK-018 당시 약 2.9만 파일이었다. 새 `scripts/androidPlayIsolatedStage.cjs`의 manifest 경로 중복 검사는 지금 각 새 경로를 기존 모든 경로와 비교하는 **O(N²)** 방식이고, 현재 허용 확장자·파일당16MiB·경로180자 제한이 실제 공개 Release 입력 전체와 일치하는지 확인하지 않았다. 합성 Windows junction/hardlink 2건도 권한 때문에 SKIP이다.

**이번 목표는 소스·설치 의존성의 실제 비민감 입력 범위와 stager 호환성을 읽기 중심으로 검증하고, 확인된 성능/입력 결함만 최소 수정하는 것이다.** 또 다른 작은 합성 copier를 만들거나 문서만 늘리는 작업이 아니다. 실제 빌드·서명 가능 여부는 계속 미검증이다.

## 1. 시작 및 보호

1. `AGENTS.md`, `docs/WORKSPACE.md`, `coordination/PROTOCOL.md`, `CURRENT.md`, TASK-017/018의 실제 독립 빌드 증거, TASK-019 계획/계약, TASK-020 RESULT/STAGING-EVIDENCE/VALIDATION, `scripts/androidPlayIsolatedStage.cjs`와 focused 테스트를 읽는다. `npm run workspace:check`, Git status/fetch/ff-only; 미커밋·충돌 상태면 BLOCKED.
2. **읽을 수 있는 입력**은 정규 canonical 소스의 Git 추적 공개 앱 소스와 현재 설치된 해당 프로젝트의 필요한 **비민감** package/React Native/Expo 의존성 파일만이다. TASK-018의 공개 staging manifest/소스 선택 근거를 참고하되 과거 사본·cache를 입력으로 재사용하지 않는다. `node_modules` 전체를 무차별 hash하거나 Git 제외/private/임의 음성·DB·secret파일을 내용 검사하지 않는다.
3. 직접 수정은 `scripts/androidPlayIsolatedStage.cjs`의 확인된 경로·성능 결함, 그 집중 테스트, 필요 시 최소 read-only manifest audit helper와 보고서로 한정. 앱/서버·Gradle/Android·실서명 wrapper·Firebase·가격/계정/버전·package-lock 정책 변경 금지.
4. TASK-017/018 외부 root·APK/AAB/원 raw log/보존 cache, TASK-020 synthetic fixture/partial은 그대로 보존. 실사용자 개인자료/서명/DPAPI/Firebase/Google/SDK·외부 root의 존재 확인이나 정리는 금지.

## 2. 실제 공개 파일 범위 및 stager 수용성

1. 현재 검토 HEAD의 추적 소스와 lockfile/install metadata, TASK-018에서 성공한 독립 Debug AAB의 **공개 입력 선택 절차**를 대조해 필요한 앱 entry/src/assets/Android script·두 공개 signing-policy JSON·Expo/RN Gradle 포함 build·공개 Maven `expo.modules.sqlite` publication 등으로 비민감 후보를 분류. import/asset/Gradle 의존성 중 **정적 증거로 알 수 있는 것**과 dynamic/native Release로만 확인 가능한 것을 분리.
2. 실제 승인된 위치의 파일 메타데이터(상대경로·extension·size·nlink·isSymlink·존재)부터 좁게 조사하고, 명시 공개로 분류된 파일만 SHA256을 계산한다. 결과는 가능하면 상대 경로/해시/bytes만 담은 **로컬 ignored artifacts** JSON/manifest로 보존한다. 전체 raw 2만~3만 경로 목록을 Git/채팅에 올리지 말고 summary+manifest SHA/건수/최대 파일/부족한 범주만 커밋한다. 예상 파일 수/크기가 기존 TASK-018과 다르면 차이를 설명하며 그 수치를 최신 정답으로 간주하지 않는다.
3. 검토 후보를 기존 `publicPath` allowlist, 16MiB/file, 180자/path, 1GiB bytes/50,000 files, 240자 최종 Windows 경로 예상과 **실제 대조**. 필요한 파일이 규칙 때문에 거부될 경우 비밀 보호를 풀지 않는 가장 작은 규칙 변경·추가 검증을 제안하고, 안전이 입증된 경우에만 코드에 반영. 어떤 파일을 공개라 단정할 수 없거나 실제 Android 입력 closure가 빠졌으면 `BLOCKED_INPUT_CLOSURE` 및 정확한 파일 종류/원인만 보고. 비밀 패턴 전체 허용이나 자동 다운로드·패키지 설치로 해결하지 않는다.
4. Git source fingerprint·검사 대상 의존성 입력 SHA·상대경로 파일 수/bytes, native 및 Metro dynamic closure 미확인을 명확히. 실제 외부 staging root가 안전하다는 주장, 최신 Play versionCode88 확인, Release graph/서명/Firebase 검증으로 승격 금지.

## 3. 성능과 경로 충돌 규칙 개선

1. `androidPlayIsolatedStage.cjs`의 모든 기존 경로를 매번 순회하는 O(N²) collision 검사를 **정확한 중복·대소문자 중복·file/directory prefix 충돌을 유지한 O(N log N) 이하** 방식으로 변경하라. 예: case-folded 경로를 정렬해 인접 항목·prefix 경계만 비교. Windows reserved device/path traversal/상대·절대·링크·비밀 필터는 약화 금지.
2. 실제 디스크에 3만 개 더미 파일을 만들지 않고 **메모리상 30,000개 이상 유효 상대경로**로 경로 검사만 집중 시험. ① 정상 대규모 입력 ② 초반/중간/끝 case-fold duplicate ③ file-prefix·비밀·경로 길이 악성 사례 ④ 예상 시간/메모리·비교횟수에 대한 재현 가능한 수치 증거. 테스트 시간이 환경에 따라 달라지므로 성능을 절대시간 하나로만 합격 처리하지 않는다.
3. 기존 TASK-020 실제 3개 synthetic fixture와 부분 실패·exclusive claim·환경/비밀/CLI 차단 검사를 제품 로직이 바뀐 뒤 **관련 focused test만** 재실행. junction/hardlink 생성이 여전히 EPERM이면 SKIP/NOT_VERIFIED 유지. 권한 상승·모킹 PASS로 전환 금지.
4. 숨은 가정: manifest 자체는 trusted source SHA·공개성 검토가 전제이며 실제 Release source/dependency copy·Native write isolation·외부 ACL/reparse/경쟁은 이 시험만으로 확인 못 한다. 이를 별도 BLOCKED/NOT_VERIFIED로 보존하라.

## 4. 완료 조건 및 결과보고

- `coordination/reports/TASK-021-INPUT-CLOSURE.md`: 소스/의존성 공개 분류 방법, 실제 검사한 파일 수·총 bytes/최대 길이·크기, 허용/거부 분포, 누락·보류 항목, 로컬 원시 manifest SHA 및 경로(비밀/절대 private 위치 제외), dynamic/native 미확인. 실제 검사가 중단됐으면 그 사실과 재개 조건.
- `coordination/reports/TASK-021-RESULT.md`: 구현 전체 SHA, O(N²) 개선 증거·정확한 부정/회귀 결과·SKIP, 새로운 위험, `PUBLIC_INPUT_AUDIT_PASS` 또는 `BLOCKED_INPUT_CLOSURE`. **실제 Release stage/build/sign/upload 0** 명시.
- 원시 대용량 공개 manifest는 새로운 ignored `artifacts/task-021-*`에만 두고 Git binary/개인 정보 commit 금지. File counts/이전 task의 pass 수치 재가산 금지.
- `npm run workspace:check`, `npx --no-install tsc --noEmit`, 신규 CJS syntax/focused Jest, `git diff --check`. source/dependency read-only 조사에서 너무 넓은 filesystem scan이나 private 경로 문제가 발견되면 중단.
- 결과가 실질적으로 실제 staging 입력을 확정했다면 다음 **실제 공개 파일 staging 1회**를 위해 필요한 owner 승인 범위(허용 root, 메타데이터·파일 복사/재취득, 한도·보존, signer/Gradle 제외)를 구체적으로 제시. 이번 TASK는 승인 없이 복사를 실행하지 않는다.
- `coordination/PROTOCOL.md`에 따라 구현→REPORT/CURRENT **REVIEW** 별도 커밋→원격 push 확인 후 Codex 중단. PASS/다음 TASK는 ChatGPT가 결정.

## 절대 제외

외부 short root 생성·실물 공개 dependency 대량 복사·Gradle/Native/`--dry-run`·`Build`/`VerifyConfig`·업로드키/DPAPI/Firebase·Play/Render/AI·실기기/계정/실결제/RTDN·고객 자료·원본 cache/기존 APK/AAB/산출물 정리, package 설치/유료 서비스, 광범위 chmod/권한 상승, git reset/clean/force push 금지. **서명 차단은 유지하고 실제 Play AAB는 아직 생성하지 않는다.**

## ChatGPT 검토

2026-11-01: PASS (O(N²) 제거 및 25 PASS/0 FAIL/2 SKIP 감사에 한정). 공개 후보 28,837개 중 8,233개 거부, Hermes DLL, Gradle Kotlin, SQLite Maven, Android 장경로 미해결. 실제 staging 허가 아님. TASK-022 READY 발행. 실제 대규모 staging 없이 목록/성능 수치를 공개 증거로 검증했는지, O(N²) 제거·정확한 collision 보호, 비밀/경로 deny와 미검증 owner gate가 보존됐는지를 기준으로 PASS/REWORK.
