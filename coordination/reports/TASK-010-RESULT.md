# TASK-010 결과보고서

- 작성자: Codex / 2026-10-31 (Asia/Seoul)
- 상태: **REVIEW — 오프라인 감사·합성 마이그레이션 검토 대기**
- 지시서: [TASK-010](../tasks/TASK-010.md)
- 동기화 기준: `d91f2424a76b1ab292b09c95d543ec035311a648`
- 구현 커밋: **`74321c9f6a8f3121085f606e35899ea8c382b645`**
- 브랜치: `codex/isolated-learning-transfer`
- 권장 모델: GPT-6 Astra / Ultra. 실제 모델/추론 수준을 별도 검증하거나 전환하지 못했으므로 권장 조합으로 실행했다고 단정하지 않는다. 산출물 감사·마이그레이션·기존 회귀를 병렬 분담하고 주 작업자가 코드/증거를 재검토했다.
- **PRODUCTION_GO=false / PRODUCTION_NO_GO**. 최종 PASS/REWORK는 ChatGPT가 결정한다.

## 결과

실제 과거 배포 Git tree를 읽어 구 artifact와 sourceRevision의 관계를 확인하고, 신규 후보와의 JS·설정·API·스키마 차이를 문서화했다. 구 artifact의 실제 JavaScript constructor로 만든 새 합성 DB를 신규 emitted JavaScript constructor로 열어 **credit v1→v2, AI v2→v3, deletion v1→v2, subscription v1→v2** 전방 이행을 실행했다. 기존 accounts v2, allowances v2, participation v3를 이번에 새로 도입된 스키마로 잘못 세지 않았다.

환불 부채2·미소비 구매·계정 귀속·기존 영수증·AI 최종 결과 및 처리 중 작업·삭제 요청/24h 경계·구독 유료 period 5회 사용 후 잔여28 보존과 실패 차단을 확인했다. 부분 이행 상태 뒤 구 constructor가 신규 스키마를 거절하고 main DB를 보존하는지 검사했다. 기존 snapshot 검사로 혼합 세대·키 오류·tombstone/삭제 watermark·실제 합성 child 종료 경계를 다시 검증했다.

**서버/앱 실행 소스·운영 설정 변경은 0건**이다. 추가한 것은 오프라인 검사 도구 2개, 테스트/준비 helper 각 1개와 감사/전환 문서·정제된 증거다. 운영 maintenance fence, 외부 삭제 verifier, 복구 adapter, CLI 자동 배포·실행을 새로 연결하지 않았다. 개별 DB의 transaction은 전체 DB 집합의 원자적 migration이 아니므로 실제 운영 전환은 아직 NO-GO다.

## 신원과 최종 후보

| 구분 | 확인한 값 / 증거 |
| --- | --- |
| 구 배포 commit | `4e1b54c6ebf53bd7ef6f347be3e65441c829563e` — 로컬 Git object로만 읽음 |
| 구 sourceRevision | `6065f6f70f7ed2fc2fa522e65d90dfdcb5315044` |
| 구 artifact ID | `e0e6de099471857a28ee11c9d439729d1c09698ba8f6fbfa7e16417e462a82b1` |
| 구 바이트 검사 | payload157개 + manifest1개. source158개 중 Git blob 그대로63개, 당시 Windows CRLF 복원95개 일치. raw Git blob과 worktree hash를 구분 |
| 행동 검사를 실행한 baseline 후보 | `171b1f7c3b774ddb56698edef54b052aabf501c6fad6f22cef7e7c19cae246d2`, sourceRevision `d91f2424a76b1ab292b09c95d543ec035311a648` |
| **최종 구현 커밋 후보** | **`0b7709c6a77138081c3b1c488a29c5f8361dffaeaf4ac780d774a405d0068f1b`**, sourceRevision **`74321c9f6a8f3121085f606e35899ea8c382b645`** |
| 최종 동등성 검사 | 구현 커밋 뒤 다시 불변 build. baseline 대비 sources160개·payload159개 해시 map 전체 동일, 모든 실제 파일 hash도 재검증. manifest의 sourceRevision 변화로 ID가 달라진 것이며 서버 입력/출력 바이트는 동일 |
| 패키지/graph | runtime lock192개 integrity/entry, 상대 import275개, bare dependency 선언 및 missing-config listener 금지/exit1 검증. manifest 포함 후보 파일160개 |
| 실행 환경 | Windows x64 Node24.15.0, 최종 check.cjs 메모리 SQLite `artifact_runtime_ok`. 목표 Linux/Node24.22.1은 NOT_VERIFIED |

상세 바이트/실행 증거: [ARTIFACT](TASK-010-ARTIFACT.json), [FINAL-ARTIFACT](TASK-010-FINAL-ARTIFACT.json). 최종 후보는 `dist/account-verification/<최종 artifact ID>`에 보존되며 Git 제외/미배포다. 같은 입력/출력임을 확인한 후 의미 없는 전체 행동 검사 재실행은 하지 않았다. 기존 산출물은 덮어쓰지 않았다.

이번에는 Render MCP/콘솔/health를 호출하지 않았다. 현재 Live commit/autoDeploy off/디스크 구성은 [TASK-009 ChatGPT 독립 검토](TASK-009-RENDER-REVIEW.md)의 이전 제공자 관찰이다. Play 최고87·활성 buy·결제 계정 경고도 [TASK-009 관찰](TASK-009-LIVE-OBSERVATIONS.md) 시점의 증거로 인용한다. 실제 실행 중 컨테이너·Node patch·DB 스키마/내용을 재인증한 것이 아니다.

## 변경 파일과 재현

| 산출물 | 역할 |
| --- | --- |
| [LIVE-TO-CANDIDATE](TASK-010-LIVE-TO-CANDIDATE.md) | 두 릴리스 신원/해시, 조건부 DB 개설과 application_id/user_version, 설정/키/시작/API·앱87/88 호환 차이 |
| [MIGRATION-REHEARSAL](TASK-010-MIGRATION-REHEARSAL.md) | 실제 old→new 시험의 전후 값·부정 사례·재현 명령·범위 한계 |
| [ROLLOUT-GATES](TASK-010-ROLLOUT-GATES.md) | 소유자·증거·중단/보존·재개 조건, 전체 writer 배출/독립 복원, 구형 rollback 금지 및 forward-fix |
| [task010ArtifactAudit.cjs](../../scripts/task010ArtifactAudit.cjs) | 정확한 Git tree·source/payload·lock closure 감사, 새 고유 추출 폴더 사용 |
| [task010EmittedQa.cjs](../../scripts/task010EmittedQa.cjs) | 기존 emitted JS 검사 8파일을 개별 프로세스로 실행하고 import trace/결과를 보존 |
| [task010Artifacts.cjs](../../tests/helpers/task010Artifacts.cjs), [마이그레이션 테스트](../../tests/server/task010MigrationRehearsal.test.ts) | 정확한 구 JS 및 현재 후보 hash 검증, 새 합성 DB에서 6개 검사. 운영 경로 입력/import 옵션 없음 |
| [MIGRATION-TESTS](TASK-010-MIGRATION-TESTS.json), [REGRESSION-TESTS](TASK-010-REGRESSION-TESTS.json) | 테스트별 상태/건수·DB별 비식별 hash/schema/count·실행 오류와 대체 결과 |

기존 보고서/출시 이력·구 소스·원격 배포 브랜치는 변경하지 않았다. 구현 10파일을 먼저 커밋했고, 이 RESULT·FINAL-ARTIFACT 및 CURRENT는 별도 보고 커밋으로 전달한다.

## 실행한 검사와 정확한 집계

| 명령 / 범위 | 이번 결과 |
| --- | --- |
| `npm run workspace:check` | 지정 경로/브랜치, v82 계보, 1.1.9(88), exit0. clean 확인 후 fetch/ff-only로 원격 문서4커밋 동기화 |
| `npx tsc --noEmit` | 초기 및 신규 테스트 최종 수정 후 exit0 |
| `node scripts/task010ArtifactAudit.cjs` | 정확한 구 artifact/source 및 신규 후보 해시·192 lock package 검사 통과 |
| `node scripts/buildBetaGateway.cjs --profile account-verification` 및 동일 builder 함수 | baseline/구현 커밋 후보 생성·불변 산출물 재확인, source/payload 동일성 통과 |
| `node scripts/testReleaseArtifact.cjs` | 해시/import/missing-config 검사는 통과. 최초 8-suite 묶음은 아래 오류로 전체 성공 아님 |
| `node scripts/task010EmittedQa.cjs` | 동일 emitted 후보 8개 파일 **182 통과 / 0 실패 / 0 제외**, 모두 exit0 |
| `node node_modules/jest/bin/jest.js --runInBand --runTestsByPath tests/server/task010MigrationRehearsal.test.ts --json --outputFile=<새 경로>` | 신규 1파일 **6 통과 / 0 실패 / 0 제외** |
| 기존 중요 합성 회귀 26파일 | **438 통과 / 0 실패 / 0 제외 / 누락0**. 파일 목록과 명령/로그 hash는 REGRESSION-TESTS |
| 문법/범위/문서 | 신규 CJS 3개 node --check, git diff --check/staged diff, 문서 email/credential 패턴 검사 통과. 테스트 JSON과 실제 원시 결과 hash도 대조 |
| Linux 가용 환경 확인 | 기존 WSL Ubuntu의 `/usr/bin/node` v22.23.2 / Linux x86_64만 확인. 목표24.22.1이 아니므로 목표 native 검사 미실행; 설치/다운로드 없음 |

기존26파일438개와 신규1파일6개는 서로 다른 **27파일444개**다. emitted182개는 별도 로딩 방식으로 겹치는 검사를 다시 실행한 수치여서 444에 합산하지 않는다. snapshot62개는438에 포함된다. TASK-008의2,924개는 과거 전체 회귀 이력이며 이번 전체 검사 결과로 기록하지 않는다. 이번에는 서버/앱 로직·의존성 무변경이므로 전체256파일·Expo·Android 빌드를 반복하지 않았다.

**실패/재실행 이력:** 기존 회귀 batch002는 Windows3221226505로 최종 JSON 없이 중단됐다. 그6파일을 개별 재실행해 모두 통과했고 실패 batch를 대체하여 집계했다(총11프로세스). 최초 emitted 묶음은 sandbox의 루프백 `connect EACCES`와 Windows3221226505로 종료했다. 로컬 합성 소켓 권한으로 동일8파일을 각각 재실행해 통과했다. 오류 원인을 소스 결함으로 단정하거나 최초 묶음을 PASS로 바꾸지 않았다. 새 migration은 최초6개 통과 후 legacy 거래/증거를 강화해 최종6개 통과로 대체했다.

원시 자료는 `artifacts/task-010-regression-d0c69a4a`, `artifacts/task-005-qsrLAg`(기존 도구 prefix), `artifacts/task-010-emitted-ymsJ6X`, `artifacts/task-010-migration-14q1bB`, `artifacts/task-010-artifact-25NtOd`에 보존한다. 기존 산출물/사용자 자료는 삭제하지 않았다. WSL 목록 최초 제한 실행의 ACCESSDENIED는 읽기 목록 권한으로 재확인했고, 이후 profile/기존 환경을 비운 상태에서 node/OS 버전만 조회했다.

## 운영에 적용할 수 없는 경계

1. **OLD_EMITTED_CONSTRUCTORS_EXECUTED / OLD_FULL_SERVER_START_NOT_EXECUTED.** 과거 전체 서버를 실행한 시험이 아니다. 기존 local node_modules를 공유하며 독립된 과거 Linux 설치 환경을 복원한 것도 아니다. AI v1은 기존 fixture 검사이고 실제 이 배포 constructor는 v2다.
2. 개별 DB migration/old constructor 거절은 전체 generation preflight나 자동 배포 중단 기능이 아니다. 이미 앞 DB가 바뀐 후 후속 DB open이 실패할 수 있다. 부분 이행본을 보존하고 승인된 forward 재개/전체 복구를 검토해야 한다.
3. 전체 writer fence/drain이 없다. RTDN/consume/void sweep·AI dispatch/settlement/TTL·로그인/admin·삭제/운영 CLI까지 실제 배출 증거가 필요하다. sales=0 단독 변경은 adaptive 설정과 충돌할 수 있으며 maintenance 명령으로 쓰지 않는다.
4. 같은1GB 디스크의 snapshot은 독립 백업이 아니다. 실제 동일 키의 복구·전체 DB와 외부 최신 세대/구매/환불/AI/삭제 watermark·ACL·격리 실복원은 미검증이다. 모든 외부 증거가 소실된 과거 snapshot을 로컬 hash만으로 승인할 수 없다.
5. 앱87의 안내와 신규 policy/삭제 안내 간 차이, 방침 시행일/기존 사용자 고지·미성년 유료 제한·잔여분/법정 보존, approved Firebase/ARM64 signed AAB, 결제 계정 경고, 실제 RTDN/결제/AI/환불 E2E는 P0로 남는다. 실제 유료 삭제에는 외부 증빙/작업자 제어·법률 검토가 먼저 필요하다.
6. 단가 snapshot 만료 및 경보/지원 소유자·기한은 P1이다. 모델·가격·보존기간을 임의 변경하지 않았다.

실제 DB/백업/키·개인 자료·운영 로그/환경값·실기기에는 접근하지 않았다. Render/Play/Firebase/Cloudflare 변경·실결제/환불/RTDN push·유료 AI·계정 삭제·서명 AAB·새 자원/설치/네트워크 다운로드는 **0건**이다. 운영 전환 순서는 ROLLOUT-GATES의 단계별 별도 승인과 증거가 충족된 뒤에만 검토한다. 코드·문서·합성 검사 완료는 운영 GO가 아니다.
