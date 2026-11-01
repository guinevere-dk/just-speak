# TASK-022 — Release 공개 입력 closure 차단 해소
상태: PASS (정적 파일 경로·검증에 한정; BLOCKED_INPUT_CLOSURE 유지)
권장 모델: GPT-6.1 Sol / High
브랜치: codex/isolated-learning-transfer
기준: TASK-021 구현 852e6c83b7e94d98656f3d0b67e1ec2805b3541d / 보고 df3e3a26a654519ad81808d930209aa32e274709
배포 경계: SIGNED_PLAY_AAB=false, PLAY_UPLOAD=false, PRODUCTION_GO=false, NO_GO_SIGNING_WRAPPER, BLOCKED_RELEASE_PATH.

## 목표
TASK-021에서 확인된 실제 빌드 입력 불일치를 필요한 공개 파일에 한해 해결한다. 실제 외부 staging/Gradle/서명은 수행하지 않는다. 결과가 완전하지 않으면 BLOCKED_INPUT_CLOSURE를 유지한다.

## 작업
1. AGENTS.md, docs/WORKSPACE.md, coordination/PROTOCOL.md, CURRENT.md, TASK-018~021 결과와 INPUT-CLOSURE, scripts/androidPlayIsolatedStage.cjs를 읽고 git status/fetch/ff-only, workspace:check. dirty/충돌 시 중단.
2. 현재 canonical의 Git 추적 공개 소스와 명시적으로 필요한 설치 RN/Expo 공개 의존성만 읽기 전용으로 검사. 기존 ignored artifacts/task-021-inputs-01 메타데이터는 근거로 참고하되 현재 HEAD와 실제 파일을 재대조. private/ignored secret/키/DB/음성/cache는 내용·존재 조사 금지.
3. 네 범주별 필요성·공개성·선택 경로를 파일 수준에서 분류: (a) Windows Hermes 실행기 및 icudt64.dll 27,534,336bytes, (b) RN Gradle Kotlin .gradle.kts, (c) expo-sqlite 공개 Maven .aar/.md5/checksum과 25 publication, (d) Android에 필요한 장경로 header(180자 초과 6개 중 필수 구분). scripts/androidIsolatedQa.cjs/.init.gradle 등 과거 helper도 실제 참조 필요성 확인. README/iOS/map 등 거부 8,233개 전체를 무조건 허용하지 말 것.
4. 필요성이 정적 근거로 확인된 공개 입력만 scripts/androidPlayIsolatedStage.cjs의 publicPath/길이/파일당 상한을 최소 변경. Hermes의 특정 경로·파일만 크기 예외로 두고 전체 .dll/.exe나 임의 바이너리 허용 금지. Android source/Gradle 경로도 특정 하위 범주로 제한. Windows 최종 경로 240자 예상 및 native generated 경로 미검증을 별도 기록.
5. 고정 source fingerprint와 lock SHA, 선택된 파일별 상대경로/size/SHA256의 로컬 ignored manifest 작성. 명시 공개로 확정된 파일만 hash. 전체 node_modules 무차별 해시/복사 금지. 파일의 동적 필요성이 불확실하면 NOT_VERIFIED 및 BLOCKED_INPUT_CLOSURE.
6. focused 부정 시험: private/unknown/absolute/traversal/device/link/case collision, 크기 예외 오용, long-path 제한, 기존 synthetic copier 3파일·부분 실패·claim·signing wrapper NO-GO. Jest·tsc·workspace·node --check·diff check. junction/hardlink EPERM은 SKIP으로 남길 것.
7. 보고서 coordination/reports/TASK-022-INPUT-DECISIONS.md 및 TASK-022-RESULT.md: 각 범주 INCLUDE/EXCLUDE/UNVERIFIED와 근거, 파일 수·bytes·manifest SHA, 실제 closure가 확정됐는지, 남은 owner gate. 상태는 PUBLIC_INPUT_CLOSURE_READY 또는 BLOCKED_INPUT_CLOSURE. 전자는 실제 외부 staging 승인과 동일하지 않음.
8. coordination/PROTOCOL.md에 따라 구현 커밋과 RESULT/CURRENT REVIEW 커밋 분리, 원격 SHA 확인 후 중단. PASS와 다음 TASK는 ChatGPT가 판정.

## 절대 금지
실제 외부 root 생성·복사, node_modules 대량 복사, Gradle/dry-run/native/릴리스 AAB, 업로드 키/DPAPI/Firebase/실계정·Play/Render/AI/결제/RTDN/운영 DB/녹음, 다운로드·설치, 기존 APK/AAB/cache/fixture 정리, wrapper 차단 해제, force push/reset/clean. 비밀 접근과 실제 서명은 별도 사용자 승인 사항.


## ChatGPT 최종 검토 — 2026-11-01 (Asia/Seoul)

- **PASS (범위 한정):** 구현 `e0fd9458f9d5b92bfa1dc4b79a8cc44c468d20a1`, 보고 `ce7761d7658f46822e001aaaf6a0f294d9cf5959`. GitHub 코드 diff/INPUT-DECISIONS/VALIDATION 확인. exact Hermes 실행기4·RN Gradle Kotlin6·SQLite publication25 및 selector1·Android 장경로 header1만 예외; general binary/KTS 허용·ICU 16MiB cap 완화 없음.
- 집중 4파일 **39 PASS/0 FAIL/2 SKIP**(junction/hardlink EPERM), TypeScript/workspace/syntax/diff 통과 보고. ChatGPT는 Windows의 raw binary와 실행을 독립 검증하지 않음.
- PE ordinary/delay imports만으로 ICU의 동적 LoadLibrary 필요성을 부정할 수 없으므로 `BLOCKED_INPUT_CLOSURE` 타당. Metro assets/native generated 및 SQLite runtime 선택도 미확정. 실제 외부 staging/build/signing 진행하지 않음; wrapper NO_GO 유지.
- TASK-023 READY: 현재 설치 공개 입력의 **파일별 SHA·bytes·출처가 고정된 machine-readable manifest**를 작성하고 정적 확인 가능 항목과 런타임 요구 항목을 분리. 출시용 빌드/외부 복사는 계속 별도 승인 대상.
