# TASK-020 결과보고서

**REVIEW — STAGE_FIXTURE_PASS(저장소 내부 합성 파일에 한정).** 실제 staging 코드로 source/dependency/Maven 합성 파일 **3개·107 bytes를 단 한 번 성공 복사**했고, hash/identity·충돌·실패 보존을 검증했다. 실제 Release 후보나 서명 준비 완료가 아니다.

- 구현·시험·증거 문서 커밋: **`a22e1fda2ab4f4fb448756a2cd9bf28165a20d9d`**.
- 원격 READY 동기화 기준: `f248a6c75a28756f35adcb2c56e6a31e59316185`. 깨끗한 지정 브랜치에서 fetch/ff-only 후 시작했다.
- 권장 Astra/High는 필수가 아니므로 주 세션 GPT-6.1 Sol로 진행했다. 추론 수준은 독립 확인하지 않았고 하위 에이전트는 사용하지 않았다.
- **SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH** 유지.

## 구현

새 `scripts/androidPlayIsolatedStage.cjs` 192줄이 실제 copier/claim이다. 검토된 TASK-019 plan의 공개 receipt와 고정 SHA/manifest hash를 받아, 명시적으로 주입한 저장소 `artifacts/task-020-*` fixture의 `input → stage`만 처리한다. 고정 입력 schema·허용 공개 상대경로, source/manifest pin, 파일 수/bytes/디스크 한도, 정규 경로와 조상/파일 identity를 검사한다.

단일 exclusive mkdir로 claim하고 파일을 exclusive create/fsync해 source·destination SHA256/size 및 독립 identity를 대조한다. source hash/mtime를 최종 재검사한다. 기존 root는 비어 있어도 거부하고 실패 partial을 삭제·재사용·덮어쓰지 않는다. 소유한 새 root에만 redacted claim/result JSON을 남긴다. 비밀 option/environment 이름과 getter를 값 읽기 전에 거부하며 CLI는 언제나 `STAGING_NOT_AUTHORIZED`다. 라이브러리에서 child/Gradle/서명/네트워크 호출은 없다.

새 집중 시험은 `tests/security/androidPlayIsolatedStage.test.ts`다. 기존 plan/Preflight/signing wrapper/Gradle/앱/서버/정책/버전/package-lock은 변경하지 않았다. [STAGING-EVIDENCE](TASK-020-STAGING-EVIDENCE.md)에 정확한 입출력 SHA·claim·partial·단계별 오류·보존 결과와 한계를 기록했다.

## 검증

최종 **2개 고유 Jest 파일, 14 PASS / 0 FAIL / 2 SKIP**는 assertion별 최종 선택 결과다. 신규 staging 9 PASS/2 SKIP, 기존 wrapper AST/보존5 PASS이며 전체 앱 테스트 결과가 아니다.

| 항목 | 결과 |
| --- | --- |
| 실제 stage 성공 | 1회, 콘텐츠3파일/107bytes. source before/after hash·mtime·identity/nlink 동일, destination hash/size 동일·다른 identity/nlink1. 재시도 EEXIST, output 불변 |
| 기존 sentinel | 빈 root도 거부. 기존 파일 hash·mtime 불변 |
| 부분 실패 | 두 번째 hash 불일치 후 첫31bytes 보존. ENOSPC 주입 후0byte partial 보존. 실패 단계/오류 JSON 기록, source 불변 |
| 실제 동시 claim | worker2개 동시 시작, 1개만 claim·다른1개 EEXIST. 승자도 의도한 hash fault로 중단. 추가 성공 stage 없음 |
| 입력/경로 | SHA/manifest/variant/한도·누락/크기, 비밀·알 수 없는 파일·상대/절대/대소문자 중복, source/destination 경로 혼동·외부 root 거부 |
| 링크 | 실제 file symlink 거부 PASS. **junction 생성 EPERM, hardlink 생성 EPERM 각각 SKIP**. mocked 성공으로 대체하지 않음 |
| 기존 보호 | wrapper AST5검사로 Build/VerifyConfig 무조건 차단 확인. Debug guard 전체 hash 및 단일 bundleDebug+공유 prebuild 조건·release/mixed/민감 flag 거부 source 확인. 실제 Groovy/Gradle 실행 없음 |
| 정적 검사 | `npm run workspace:check`, `npx.cmd --no-install tsc --noEmit`, 신규 `node --check`, evidence runner PowerShell parse, `git diff --check` 통과 |
| 실제 CLI | execute·외부 root·Firebase 인자를 줘도 STAGING_NOT_AUTHORIZED/exit1. 인자를 실행하거나 해당 경로를 조사하지 않음 |

초회 staging 파일은 **8 PASS/1 FAIL/2 SKIP**였다. 대소문자 시험의 `SRC/SAMPLE.ts`가 source 허용목록에서 먼저 거부돼 기대 오류 PATH_COLLISION과 달랐다. 입력을 `src/SAMPLE.ts`로 바꾼 **그 부정 시험1개만** 재실행해 PASS로 대체했다. 제품 코드와 성공 시험은 재실행/변경하지 않았다. 이름 필터로 실행하지 않은 다른10개를 새 SKIP으로 집계하지 않았으며 기존 capability SKIP2개만 유지한다. 최종 파일에서 그 한 문자열을 되돌린 hash가 초회 테스트 파일 hash와 일치함도 기록했다. 마지막 full-suite 전체 실행이 통과했다고 주장하지 않는다.

Jest는 fresh task cache·TEMP/TMP에서 `node node_modules/jest/bin/jest.js --runInBand --runTestsByPath <file> --no-cache --cacheDirectory=<task> --testTimeout=30000 --json --outputFile=<task JSON>`로 실행했다. 부정 재검사는 `--testNamePattern=private/unknown`을 추가했다. 부모 런처가 Node 시작 전에 환경을 비웠고 npm도 task 전용 cache와 빈 user/global config를 사용했다. 정확한 명령/원시 JSON·log hash/최종 assertion 선택은 [VALIDATION](TASK-020-VALIDATION.json)에 있다.

원본8개 source/policy SHA가 TASK-019 기록과 일치한다. staging 소스 SHA256은 `bc71e78bc07cf36517db9fda2f953c4eea43bf4e6da9b58386ebaff75bd1ba49`다. 기존 TASK-017/018의 외부 root·APK/AAB·raw log·cache에는 접근하지 않았다. 기존 사용자 자료를 새 hash로 조사하거나 전체 OS 불변을 증명했다는 뜻은 아니다. 새 fixture/partial/증거는 보존했고 자동 정리하지 않았다.

## 남은 blocker와 다음 단 하나의 승인

Windows ACL/특수 reparse tag/적대적 동시 경로 교체는 **NOT_VERIFIED**다. cooperating workers의 exclusive claim과 일반 파일 검사를 OS 전체 race 방어로 확대하지 않는다. junction/hardlink 실험은 이번 권한으로 실행하지 못했으며 실제 전체 dependency closure·manifest 및 private 파일의 내용 기반 분류도 미검증이다. fixture receipt sourceSha는 TASK-019 plan의 계약 핀이고 3개 synthetic literal의 Git blob 출처를 의미하지 않는다.

따라서 모든 결과는 `externalStageAllowed=false`이고, 현 함수/CLI는 실제 외부 staging에 사용할 수 없다. 다음 한 가지 owner 승인 제안은 **새 `C:\b\p020-7b61c84e`에서 검토된 최신 SHA의 공개 앱 source·dependency/Maven manifest만 1회 stage하고 종료**하는 범위다. 구체적 입력 범위·상한은 STAGING-EVIDENCE에 있다. 그 전에 외부 ancestry/ACL/reparse·경쟁 경계를 검증할 별도 구현 검토와 파일별 실제 manifest 확정이 필요하다. 현재 경로의 존재도 확인하지 않았으며 owner 동의만으로 fixture gate를 제거하지 않는다. 재취득/설치/키/Firebase/Gradle/서명은 이 제안에서 제외하고 누락이면 중단한다.

실제 signing·Firebase·Release graph·Play versionCode88/트랙·법률/개인정보/유료 탈퇴·보존·Render·실기기/실거래는 계속 NOT_VERIFIED다. 이번에는 외부 후보 생성/복제, 실제 node_modules 대량 복사, 키/DPAPI/Firebase private 조회, Gradle/dry-run/native, Play/Render/계정/AI/RTDN/결제/DB/녹음·설치·정리 모두 수행하지 않았다. REVIEW 푸시 후 중단하며 다음 작업을 만들거나 시작하지 않는다.
