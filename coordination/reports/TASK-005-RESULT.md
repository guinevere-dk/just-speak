# TASK-005 결과보고서

- 상태: **REVIEW**, ChatGPT 최종 검토 대기. **PRODUCTION_GO=false**.
- 작성일: 2026-10-31 (Asia/Seoul).
- 시작 커밋: `a7c576ea15a303e50d461f391b95a227bbb5bf35`.
- 구현 커밋: **`fae7fe967bece0849418ce312405009ae098480f`**.
- 브랜치: codex/isolated-learning-transfer.
- 권장 GPT-6 Astra / High. 실제 주 세션 모델/추론 수준은 독립 확인하지 못했으며 적용했다고 단정하지 않는다. 하위 에이전트는 사용하지 않았다.

## 결과

현재 소스의 account-verification 서버를 오프라인 빌드하고 실제 생성 JS를 기존 통합 fixture에 연결해 182개 검사를 통과했다. 전체 소스 회귀 2,884개도 통과했다. 앱·운영 소스·버전·의존성·배포 설정은 변경하지 않았다. 출시 준비가 완료됐다는 판정은 내리지 않는다. 특히 기존 Alpha 안내 차이, 목표 Linux/Node 패치 환경 미검증, 외부 삭제 처리 미연결 및 현장 증거 부재는 출시 NO-GO다.

구현 파일은 `scripts/testReleaseArtifact.cjs`, `tests/helpers/releaseArtifactResolver.cjs`, [RELEASE-GATES](TASK-005-RELEASE-GATES.md) 세 개다. 보고 커밋은 이 보고서, CURRENT와 아래 두 증거 JSON을 포함한다.

## 최종 산출물

- ID: **`be9617c67a6a6f9f91c4cca4b7c9f6253296190579930ccb6dbe9750eb28a10a`**.
- 위치: `dist/account-verification/<위 ID>` (로컬 Git 제외, 배포/업로드 없음).
- sourceRevision: 위 구현 SHA와 동일. 160파일(artifact.json 포함), JS 상대 require 275개 정적 연결 확인.
- [ARTIFACT.json](TASK-005-ARTIFACT.json): manifest 전체 source/payload SHA256, 실제 JS import trace, Node/OS, 테스트 제목/상태, 원본 결과/log hash.
- 같은 커밋에서 두 번 빌드해 동일 ID·바이트 확인. 초기 감사 산출물 `2421bb9ab841170970e778d599d35c8a76b30aecfa25d97f89b2c5dfeaafee7d`의 sourceRevision은 시작 SHA다. 최종 후보와 혼동하지 않는다. 두 산출물 모두 기존 파일 덮어쓰기 없이 보존했다.

실제 파일 hash와 현재 소스 hash를 대조했고 Node start는 `app/src/server/runAccountVerification.js`다. server 모듈 누락은 TS fallback 없이 실패한다. resolver는 emitted module을 실제 Jest load 경로로 돌려주므로 단순 소스 문자열 존재 검사와 구분된다. 서버 외 모바일/학습 fixture 도우미는 기존 TS로 실행한다. 암호문/개인 자료/키는 산출물·Git에 추가하지 않았다.

TASK-001 복구 worker·credit v2 tombstone/inbox, TASK-002 정산 v3·TTL, TASK-003 삭제 executor/journal v2 및 보존 코드가 실제 JS로 포함된다. listening 시 retry/settlement/TTL 연결을 검증했지만 **삭제 executor는 자동 등록하지 않는다**. 정산 운영 CLI `scripts/reconcileAccountAi.ts`는 패키지 밖이다. 별도 승인된 소스 체크아웃/의존성이 필요하며 운영 실행 경로는 추가 검토 대상이다. TASK-003 실제 외부 증빙 adapter와 TASK-004 운영 복구 adapter는 미연결이다.

## 서비스 계약 검증

최종 `node scripts/testReleaseArtifact.cjs`는 8개 기존 suite를 생성 JS로 실행했다. 전체 제목과 결과는 ARTIFACT.json에 있다.

| 요구 | 실행 증거 |
| --- | --- |
| 비인가/설정 누락 | emitted run 함수의 누락 환경 종료1, fetch/listen 차단 hook. accountVerificationRuntime 검사의 opt-in/phase/키 분리/권한 경계도 emitted JS로 실행 |
| RTDN/OIDC·지급·consume | creditPackRecovery, billingLifecycle, creditPackVerificationServer: 위조 push 거절, SDK OIDC 검증 호출 인자, 최신 PurchaseV2 mock, 기등록 계정 1회 지급, consume 장애·재전송·startup retry |
| ASR/최종/정산/복구 | accountAiSettlementGateway, accountAiSettlements: 실제 루프백 HTTP·임시 SQLite, ASR+최종·영수증·crash/restart·startup/periodic·환불/계정 경계 |
| 삭제 접수만 자동 제공 | accountDeletion의 인증·같은 소유자/202·영속 요청·무삭제 검사. executor의 명시 권한/외부 증빙 합성 경계와 runtime 미등록 정적 대조 |
| 환불/계정 간 이동 | recovery의 tombstone 재지급 거절·다른 binding·다른 owner, snapshot의 환불/삭제 기록 세대 검증 |
| migration/rollback | recovery의 credit v1→v2, deletion requests v1→v2 및 snapshot의 credit/AI/deletion/subscription forward migration·혼합 세대 거절. 실제 구형 바이너리를 운영 DB에 실행하지 않음; 기존 schema validator와 버전 변경에 근거해 downgrade NO-GO |

외부 Google/Firebase/OIDC/Publisher/AI 응답은 합성 주입이다. 실제 자격을 넣어 운영 runtime을 시작하면 /var/data·secret reader 경로가 필요하므로 그렇게 시작하지 않았다. emitted factory+임시 DB+루프백 HTTP 검증과 무설정 emitted entry 검사를 구분한다. 외부 인증·서비스·실결제 성공으로 계산하지 않는다.

## 검증 명령과 집계

| 검사 | 결과 |
| --- | --- |
| `npm run workspace:check` | 경로/브랜치, 1.1.8(87), release82 계보 확인 |
| `npx tsc --noEmit` | exit0 |
| `node scripts/buildBetaGateway.cjs --profile account-verification` | 초기 오프라인 빌드 성공. 최종은 아래 실행기가 동일 builder를 두 번 호출 |
| `node scripts/testReleaseArtifact.cjs` | 최종 구현 SHA 산출물, manifest/JS 연결/check.cjs/누락 설정 검증, **8 suites / 182 통과 / 0 실패** |
| 전체 분할 Jest | **253파일, 252 suites 통과, 온라인 전용1 제외; 2,884 통과/0 실패/온라인2 제외/누락0** |
| 프로세스 | 전체 22묶음 모두 exit0. 이번 실행은 Windows 비정상 종료 없음 |
| Expo offline | `EXPO_OFFLINE=1 EXPO_NO_DOTENV=1 node node_modules/expo/bin/cli install --check`: exit0, 로컬 맵에서 up to date; offline 정확성 제한 안내 있음 |
| Expo Doctor | 로컬 패키지 없음. 다운로드/온라인 진단 안 함. 과거 19/21 및 패치3개 권고는 87 출시 기록의 과거 결과이며 이번 재검증 아님 |
| 범위/문법 | 두 CJS node --check, git diff --check 통과; 앱/운영 소스 diff 없음 |

전체 명령은 최대12파일씩 `node node_modules/jest/bin/jest.js --runInBand --runTestsByPath ... --json --outputFile=...`, 메모리4096MB다. [TESTS.json](TASK-005-TESTS.json)에 파일별 중복 제거 결과와 묶음 로그/JSON hash를 보존했다. 원본은 `artifacts/task-005-full`, 최종 emitted 검사는 `artifacts/task-005-OmzBls`다. 초기 emitted 실행 두 번은 개발 중 검증이며 최종 집계에 더하지 않는다. **182개도 기존 2,884개 중 선택한 검사를 다른 로딩 방식으로 실행한 것이므로 합산하지 않는다.** 전체 회귀 동안 실행 소스/기존 test 파일은 바뀌지 않았고, 실행기 증거 출력·문서만 정리한 뒤 최종 SHA emitted 검사를 다시 수행했다.

최초 Expo 실행은 기본 dotenv loader가 `.env.local`을 자동 로드했다는 안내와 변수 이름만 출력했다. 값을 출력하거나 외부 호출에 사용하지 않았으며, 즉시 dotenv를 비활성화한 위 명령으로 재검증했다. 이후 실행기의 자식 환경은 PATH/시스템/임시 경로와 테스트 설정만 허용한다. 운영 DB·원격 키·서명키·실제 고객/기기 자료에는 접근하지 않았다.

## 한계와 우선순위

- **P0**: Alpha86/87 기존 개인정보/삭제 문구와 현재 서버의 횟수권/잔여분/미성년 유료 구매 문구가 다르다. Git 소스 대조로 발견했으며 새 AAB/공지·법률 정책 변경을 임의로 하지 않았다. 출시 전 일치 여부와 방침 시행일을 승인받아야 한다.
- **P0**: 로컬 check.cjs는 Windows x64 **Node24.15.0** 및 기존 better-sqlite3 네이티브를 검증했다. 템플릿/과거 운영 기록의 **Linux Node24.22.1** 검증이 아니다. check는 major24만 요구하며 source hash와 메모리 SQLite 검사 이상의 인증을 하지 않는다. 신규 npm ci/설치/업그레이드 없음.
- **P0**: 현재 Render/Play 상태, 실제 상품/RTDN/라이선스 테스터 결제·AI, 독립 백업/키/외부 watermark, 법정 보존과 실제 유료 삭제 처리 체계는 모두 미검증/미실행이다.
- **P1**: costPricing snapshot 유효기간이 10월12일에 끝나 현재 비용 추정은 unpriced가 된다. 모델/요금 정책을 변경하거나 현재 가격이라고 주장하지 않는다. 정산 운영 CLI의 실행 위치·지원 담당·경보/처리 기한도 운영 확정 필요다.

[RELEASE-GATES](TASK-005-RELEASE-GATES.md)에 현장 기준 확인 → 앱/정책 정합성 → 독립 복구 → 목표 환경 → Play 연동 → 라이선스 실기기 → 개인정보 권리 대응 → 장애 절차 → 관측 → 최종 승인 순서와 담당/필요 증거를 정리했다. 지원 접수·본인확인·잔여분/보존 검토·처리 기한/에스컬레이션을 승인받는 대안을 제안했으며, 이메일 전송이나 실제 고객 삭제를 수행하지 않았다.

로컬 산출물 검증의 최종 PASS/REWORK는 ChatGPT가 결정한다. 이 보고서는 운영 GO, 배포, 판매, 공개 출시 또는 실제 삭제 승인 요청을 대신하지 않는다.
