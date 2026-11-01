# TASK-019 결과보고서

**REVIEW — 비실행 Release 계획과 실행 전 계약을 제출한다.** 계획 결론은 `PLAN_READY_PENDING_OWNER_APPROVAL`, 실제 서명 실행은 `BLOCKED_RELEASE_PATH / NO_GO_SIGNING_WRAPPER`다. Codex 자체 최종 PASS가 아니며 **SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false**.

- 구현/계약 커밋: **`723d40eac782c110f72777b8f9d7c8f9e520403a`**.
- READY 동기화 기준: `45e2e0cd1d77d113244424a74b125d2e5cdf0a0a`; clean 지정 브랜치에서 fetch/ff-only 수행.
- 대상: com.justspeak.app / 1.1.9(88) / internalPlayRelease / arm64-v8a / 명시된 5개 flag.
- 권장 Astra/High는 지시서상 필수가 아니다. 실제 주 세션은 GPT-6.1 Sol이며 추론 수준은 독립 검증하지 않았다. 하위 에이전트 미사용.

## 실제 변경

`scripts/androidPlayReleasePlan.cjs` 75줄은 기존 TASK-012 Preflight를 그대로 호출해 검증을 재사용한다. 고정 SHA·대상·public Gradle properties, 공개 source/dependency staging 조건, 신규 짧은 root 제안, cache/native/Firebase/JS/AAB/identity/log 예상 경로를 JSON 하나로 연결한다. 외부 경로를 조회/생성하지 않고 비밀 입력이나 실행 인자도 받지 않는다. 내부 evidence-slot의 absent 검사와 **실제 외부 build root의 미검증 상태**를 구별했다. CLI exit0도 buildAllowed=false다.

`tests/security/androidPlayReleasePlan.test.ts`에 5개 집중 테스트를 추가했다. 기존 Preflight 로직을 다시 구현하거나 wrapper/Gradle 보호 조건을 바꾸지 않았다. 앱·서버 실행 코드, 버전·상품·결제·서명/Firebase 정책·의존성은 변경하지 않았다.

[RELEASE-EXECUTION-CONTRACT](TASK-019-RELEASE-EXECUTION-CONTRACT.md)는 Debug/Release의 파일·task 차이, 물리 복제/표준 resolver 방법, 모든 예상 출력 범주, 비밀 읽기 전 단계, 승인 후 순서·중단 조건과 owner 결정표를 기록한다. TASK-012 output inventory를 새로 복제하지 않고 전체 독립 source/dependency tree로 상대 경로를 보존하는 방법을 구체화했다.

확인한 핵심 차이는 **Release --dry-run도 taskGraph에서 upload key를 읽으므로 비밀 없는 검증이 아니라는 것**이다. 실제 Release graph의 공유 CMake/prebuild 충돌은 여전히 미확인이다. Debug 예외를 확대하지 않았다. Metro 기본 cacheStore도 소스로 확인해 환경변수 이름만 믿지 않고 `<candidate>/temp/metro-cache`로 계획을 보정했다.

## 검증 결과

최종 **8개 고유 Jest 파일 중 7개 통과, 1개 전체 SKIP / 184 PASS / 0 FAIL / 1 SKIP**. 앱 전체 테스트 결과가 아니다.

| 검사 | 결과 |
| --- | --- |
| 신규 release plan | 5 PASS: 실제 Preflight 합성 입력·외부 IO 없는 composition, SHA/flag/package/version/ABI drift·혼합 variant, 비밀 getter/인자, 내부 슬롯 충돌/상대경로/junction, source hardlink 거부 |
| 기존 Preflight | 138 PASS. 새 저장소 내부 합성 fixture에서 검사; 실제 외부 root 안전성은 미검증 |
| wrapper·signing | AST/legacy 보존 5 + 서명 정책 10 PASS. Build/VerifyConfig 실행 0 |
| 기본 OFF·계정/과금 보호 | localDevelopment 6 + verificationClient 16 + accountDevelopment 4 PASS. 네트워크/계정/거래 mock만 사용 |
| TASK-018 production Groovy probe | **1 SKIP**. 필요한 도구가 보호된 외부 Gradle cache/root에 있으므로 접근하지 않음. 36조건을 이번 PASS에 더하지 않음 |
| workspace / TypeScript | `npm run workspace:check`, `npx.cmd --no-install tsc --noEmit` exit0 |
| 구문 / whitespace | 새 CJS와 기존 Preflight `node --check` exit0, wrapper AST 및 로컬 PowerShell evidence runner parse 통과, `git diff --check` 통과 |
| 실제 clean CLI | 구현 SHA의 깨끗한 canonical root에서 정상 계획 exit0; `--execute`와 빈 `--firebase-config-file` 각각 exit1/BLOCKED_RELEASE_PATH |

Jest는 파일별 `node node_modules/jest/bin/jest.js --runInBand --runTestsByPath <file> --no-cache --cacheDirectory=<새 task 경로> --testTimeout=30000 --json --outputFile=<새 task JSON>`로 실행했다. 부모 PowerShell이 Node 시작 전에 환경을 비우고 새 TEMP/TMP 및 테스트 cache를 지정했다. npm 설정은 서로 다른 빈 user/global config와 task 전용 cache다. 구체 명령·raw JSON/log SHA·선택된 최종 실행은 [VALIDATION](TASK-019-VALIDATION.json)에 있다.

첫 sandbox 시험은 **158 PASS / 6 FAIL / 1 SKIP**였다. 실패6개는 모두 합성 junction/hardlink 생성 EPERM이며, 제한을 완화한 제품 수정으로 숨기지 않았다. 저장소 내부 새 fixture 링크 생성만 승인받아 같은 2개 파일을 재실행해143 PASS를 얻었다. Metro 계획 경로 보정 후 신규5개만 최종 재실행했다. 최종184에는 이전 실패·중간 통과·과거 TASK 수치를 중복 합산하지 않았다.

소스8개(앱/lock/settings/Gradle/wrapper/Debug guard)의 SHA·mtime는 TASK-018 기록과 모두 동일했다. 특히 wrapper SHA `a9842e454aa30096096692a1d5e7a7a11fe5b63c3f4bc8c578b1bee7ad6cf77a`, Debug guard SHA `ddedaff5969be7df14249bc08baa9ba25158064ba2c5e274ae87ddf9b39f1c13`를 확인했다. 이것은 실제 Groovy 재실행이나 OS 전체 쓰기 감시의 대체 증거가 아니다.

실제 계획 [PLAN.json](TASK-019-PLAN.json)의 source SHA는 구현 커밋이다. 이 파일은 clean CLI 출력을 그대로 보존하며 SHA256은 `2381291064ddebe7a009ea65b4fc932361c1657c6db5b85b4bb4891eeb21d8d1`이다. 제안 root와 내부 슬롯 모두 reserved/created=false. 보고 커밋 이후나 다음 작업에서는 최신 검토된 SHA로 다시 계획해야 한다.

## 미완료와 다음 승인 단위

**실행 blocker**는 staged-root 전용 launcher·원자 예약·Release graph/전체 쓰기 관측이 아직 없다는 점이다. legacy wrapper는 canonical/shared 출력과 고정 로그를 사용하므로 barrier 제거만으로 안전해지지 않는다. 외부 root 존재/조상·링크/ACL/전체 경로, installed dependency closure, 실제 Release native 격리, upload key·DPAPI·Firebase, 최신 versionCode88/상품·트랙, 제품/법률 P0 모두 NOT_VERIFIED 또는 승인 대기다. 현재 허용된 계획/보고 범위는 완료했지만 실제 서명 준비 완료로 표현하지 않는다.

**다음 단 하나의 실행 제안:** 계약의 선행 launcher 검토와 owner의 별도 공개 복사·비밀 입력 사용 승인이 충족된 후, 새 고유 root에서 `bundleInternalPlayRelease` 최대1회 및 AAB identity 검사까지. 실패 시 guard를 약화하거나 자동 재시도하지 않는다. Play 업로드/기기 설치/Render/실구매·환불·AI·RTDN은 별도다. 개인정보 시행일·기존 Alpha87 고지·미성년 결제·유료 삭제/보존·운영 writer fence/독립 백업·동일키/구매·삭제 watermark는 남아 있다. SideClock 경고는 별도 처리 사항이다.

TASK-017 APK/raw log, TASK-018 AAB와 두 외부 root/cache는 **이번에 접근·수정하지 않는 방식으로 보존**했다. 전체 파일의 새 before/after hash를 주장하지 않는다. 실제 Gradle/dry-run/native, Build/VerifyConfig, 개인 key/Firebase/DPAPI 존재/내용/해시 조회, Play/Render/실계정·기기·고객 DB/녹음, 복사/설치/cleanup 모두 0이다. 새 작은 합성 fixture와 검증 증거는 `artifacts/task-019-release-plan-01` 및 task-019/012 테스트 fixture에 보존한다. 다음 TASK는 시작하지 않는다.
