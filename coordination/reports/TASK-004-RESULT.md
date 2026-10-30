# TASK-004 결과보고서

> 아래 최초 보고서는 이력 보존용이다. ChatGPT의 REWORK 판정 이후 최신 구현·검증은 문서 끝의 **REWORK R1~R5 보완 결과**에 기록했다. 현재 전달 상태는 REVIEW이며 최종 판정은 ChatGPT가 한다.

- 상태: **REVIEW — 합성 복구 실험과 운영 NO-GO 경계 검토**
- 구현 SHA: **5aeecfabc5bf0fff5978d3b6d59b1373cec756ac**
- 시작 SHA: b3a8a6122b13eda50a82ba7f5682bc8ea01d8801
- 브랜치: codex/isolated-learning-transfer
- 작성: Codex, 2026-10-30 (Asia/Seoul)
- 권장 GPT-6 Astra / High. 실제 세션 모델/추론 수준은 독립 확인하지 못했으며 적용했다고 단정하지 않는다. 하위 에이전트는 사용하지 않았다.
- ChatGPT 검토 대기. Codex 최종 PASS 선언 없음.

## 결과 및 실제 범위

운영 경로를 입력받지 않는 합성 SQLite 집합 실험을 추가했다. 12종 실제 서비스 constructor로 임시 저장소를 만들고, 전체 파일에 SQLite 쓰기 잠금을 획득한 뒤 read-only 연결의 backup API로 committed WAL을 포함한다. 새 목적지만 독점 생성하며 원본·이전 출력은 덮어쓰지 않는다. 운영 서버·실제 사용자 DB/키/음성·서명키·Play·Firebase·유료 API·Render에 접근하지 않았다.

운영 restore 명령·배포 코드·새 클라우드 자원·스케줄러는 만들지 않았다. helper는 tests 아래에만 있으며 Render source allowlist에 포함되지 않는다. 운영 복구 승격은 언제나 승인하지 않으며 반환값은 `productionApproval:false`다.

### 추가 파일

- `tests/helpers/snapshotLab.ts`: 생성한 고유 tmp 경로만 사용, 파일/상위 경로 링크 검사, no-overwrite, 집합 fence, 여유 공간 검사, schema/행 hash·크기/파일 hash·세대 manifest, 격리 목적지 backup API 복원.
- `tests/accounts/serverSnapshot.test.ts`: 실제 SQLite 12종, 구매/AI/삭제/암호화 자료와 장애·오염·구형 schema·복원 일관성 시험.
- [DATA-INVENTORY](TASK-004-DATA-INVENTORY.md): runtime/config/constructor/패키징/기존 gateway backup 감사, application_id/version, 필수·선택·보존 자료 및 키 의존성.
- [OPERATIONS](TASK-004-OPERATIONS.md): 판매·dispatch 제한, writer 배출, 독립 보관·키·외부 manifest, forward-fix와 승인 전 GO/NO-GO 절차.

현재 runtime의 DB 수를 “10개”로 고정하지 않았다. 과거 판매 옵션과 별도 법정 스토어까지 포함하는 12종 상위 집합을 시험했으며 운영의 실제 존재 목록은 미조회다. 기존 gateway backup의 평가 자료 삭제 정책도 전체 계정 백업과 다르므로 재사용/변경하지 않았다.

## 확인된 자동 검증

1. 최신 constructor의 전체 schema·application_id/version 및 모든 대상 table의 행 건수/논리 hash가 백업 전후 일치한다. 출력은 독립 DELETE journal 파일로 구성한다.
2. 5/15/30회권과 무료 월 3회, committed/reserved 작업, final 결과/유예 journal, 미소모 구매·복구 inbox, 구매 revocation, 암호화 신고·법정 기록을 보존하고 복원 후 상태/본문·키 검증을 수행한다. 실제 키는 포함하지 않았고 모든 키는 합성 fixture다.
3. 기존 삭제 실행기를 모의 외부 capability로 실행하여 완료·pending 삭제 요청, journal verified 단계와 계정 삭제 fence를 복구한다. 과거 accounts 파일 혼합과 원천부터 삭제된 계정이 되살아난 경우를 차단한다. 이 모의 capability는 실제 운영 잠금/삭제 증거가 아니다.
4. applied AI 결과와 credit 원장의 상태·결과 ID/hash, 완료 삭제 journal/계정/tombstone, 구독/allowance 소유자를 대조한다. 동일 세대라도 검사 대상 원천이 모순이면 거절한다.
5. 백업 중 다른 SQLite writer는 잠금 오류가 나며, 이미 active writer가 있으면 집합을 완료하지 않는다. 예외 주입으로 부분 출력을 남겨도 이전 출력은 보존된다.
6. 파일 혼합·손상·누락, manifest 변경, key mismatch, schema drift, hardlink, 미분류 DB, 용량 부족을 차단한다. 개인 녹음 fixture와 원본 상태 불변을 확인한다.
7. 이전 snapshot은 새 세대와 대조해 거절한다. 새 결제 후 새 snapshot이 아직 없어도 읽을 수 있는 현재 합성 원본과의 논리 hash 차이가 있으면 검토 필요로 거절한다.
8. credit-packs/account-ai/account-deletions/subscriptions의 이전 schema를 합성으로 구성하여 최신 constructor migration 후 집합을 seal하고 복원한다. 구형 바이너리 재배포·DB downgrade를 구현하지 않았다.

## 검증 결과

| 검사 | 결과 |
| --- | --- |
| workspace:check | 지정 폴더/브랜치, 1.1.8(87), release82Ancestor 확인 |
| `npx tsc --noEmit` | 통과 |
| 초기 연관 5 suites | 143 tests 통과(이후 공간/추가 DB 2개 및 복원 차단 보강) |
| 최종 복구 suite | **20 tests 통과** |
| 분할 전체 Jest | **250 파일, 249 suites 통과, 온라인 전용 1 suite 제외** |
| 중복 제거 전체 집계 | **2,842 통과 / 0 실패 / 온라인 전용 2 제외 / 누락 파일 0** |
| diff 검사 | 통과 |

전체 실행은 12파일 단위 `node node_modules/jest/bin/jest.js --runInBand --runTestsByPath ... --json --outputFile=...`, 메모리 한도 4096MB로 수행했다. batch004가 Windows 종료 코드 3221226505로 JSON 없이 끝나 해당 12파일을 batch005~016으로 개별 재실행하여 모두 통과했다. 총 33 프로세스 시도다. 단일 프로세스 전체 통과라고 주장하지 않는다.

전체 실행 뒤 post-snapshot write 차단을 보강해 최종 복구 20개를 다시 실행했다. 이 재실행은 앞선 해당 suite 결과를 대체하며 합산하지 않았다. [TESTS.json](TASK-004-TESTS.json)에 파일별 결과·묶음·로그 hash·최종 재검증 hash를 기록했다. 원본 로그와 JSON은 Git 제외 `artifacts/task-004`에 보존한다. 개발 중 WAL sidecar 출력 처리와 합성 binding 제약 오류를 수정했으며 최종 실패는 없다.

## 남은 한계와 NO-GO

이 결과는 **운영 데이터의 안전한 복구를 자동 판정하는 완성된 운영 adapter가 아니다**. 다음은 확인하지 못했으며 운영 복원 성공으로 표시할 수 없다.

- 실제 분산 maintenance fence, 외부 비동기 작업 배출, POSIX 소유자/Windows ACL, 실제 권한·용량·볼륨 손실, 독립 백업과 영구 서명/최신 세대 신뢰 저장소. 실험의 최신 digest는 메모리에만 있다.
- 실제 프로세스 강제 종료·디스크 고갈은 실행하지 않았다. 예외 주입·용량 응답 모의 검증이며 운영 crash durability 증거가 아니다.
- 모든 구독 projection 의미, 환불 부채별 집합 복원 fixture, 유료 계정 삭제 후 모든 외부 기록의 복구, 법정 기록의 실제 만료 경계별 집합 복원은 추가 검증이 필요하다. 관련 기존 결제/정산/삭제/보존 회귀는 전체 테스트에서 실행했지만 개별 시험이 모든 복원 조합을 증명하지 않는다.
- 일반적인 모든 암호문을 일괄 복호화해 승인하는 운영 검증기는 없다. 시험은 알려진 합성 결과/법정 자료 및 key verifier를 검사한다. 운영에서 전체 암호문과 키 검증을 생략하면 안 된다.
- 원본 자체를 잃은 재해에서는 이 실험의 현재 원본 대조를 사용할 수 없다. 외부 Play/환불/삭제 watermark와 서명된 최신 manifest가 없으면 과거 snapshot의 완전성을 증명할 수 없으므로 NO-GO다. 24시간 뒤 삭제 journal 정리와 외부 제공자 시점도 별도 확인 대상이다.

지시서가 허용한 제한된 REVIEW 범위로 보고한다. 실제 고객 자료의 복구·운영 배포·원격 백업·판매/AI 설정 변경은 별도 명시 승인 및 객관적 운영 증거가 필요하다. 소스·개인 학습 자료와 TASK-001/002/003 안전 장치는 변경하지 않았다.

## REWORK R1~R5 보완 결과 — 2026-10-30

- 전달 상태: **REVIEW — 같은 TASK-004의 재검토 대기**. 최초 보고서에 대한 ChatGPT REWORK 판정을 보존하며 Codex가 PASS로 바꾸지 않는다.
- REWORK 시작 SHA: `590a691f4f190bdae100e7e24fed1c035078fd88`.
- **새 구현 SHA: `f117559420174d4339cf09b83714414dabbdcfc8`**.
- 이전 구현 `5aeecfabc5bf0fff5978d3b6d59b1373cec756ac`, 이전 보고서 커밋 `6debcc463407e0d3266758cd1a8accbc65e530f4`와 [이전 TESTS.json](TASK-004-TESTS.json)은 그대로 보존했다.
- 지정 모델은 GPT-6 Astra / Ultra. 하위 작업 3개를 도구의 `gpt-6-astra`, `reasoning_effort=ultra` 설정으로 요청했다. 주 세션의 실제 모델/추론 수준과 공급자의 실제 실행 모델은 독립 확인하지 못했으므로 전체 작업이 해당 모델로 실행됐다고 단정하지 않는다.

### 실제 변경 파일

| 파일 | 이번 변경 |
| --- | --- |
| `tests/helpers/snapshotLab.ts` | 미완성 manifest 공통 거절 검사, 실제 child kill을 위한 비동기 afterFile hook, source loss의 명시적 NO-GO, 삭제 journal/구매/revocation의 TTL·소실 경계 검사 |
| `tests/accounts/serverSnapshot.test.ts` | 기존 20개를 유지하고 원본 손실 2개, 단독 과거 DB 혼합 7개, 삭제 완료 후 TTL 경계 2개 추가: 총 31개 |
| `tests/helpers/snapshotMoney.ts` | 실제 4개 저장소의 환불·legacy·구독 거래 fixture, 양방향 원장/AI 영수증 및 기간·귀속 검증 |
| `tests/accounts/serverSnapshotMoney.test.ts` | R1/R2의 실거래 복원 및 혼합·의미 충돌 16개 |
| `tests/accounts/serverSnapshotKeys.test.ts` | 실제 암호문 7종과 읽기 API, 정상 복원 1개·키 오류 6개·암호문 변조 7개: 총 14개 |
| `tests/helpers/snapshotCrashChild.cjs`, `tests/accounts/serverSnapshotProcess.test.ts` | 실제 오프라인 자식 프로세스 중단과 미완성 산출물 거절 1개 |
| [DATA-INVENTORY](TASK-004-DATA-INVENTORY.md), [OPERATIONS](TASK-004-OPERATIONS.md) | 과거 기록을 보존하고 R1~R5 근거, 키별 API, 삭제 이력 소실 및 운영 NO-GO 매트릭스 추가 |

구현 커밋은 위 9개 파일만 포함한다. 운영 소스, 앱, 결제 로직, 실제 서버/DB/키/녹음, 배포 설정, TASK-005는 변경하지 않았다. 외부 서비스나 실결제·실환불·실계정 삭제를 실행하지 않았다. 모든 삭제·환불은 이번 테스트가 만든 고유 임시 SQLite fixture에서만 수행했다.

### R1 — 환불 부채와 잔액

대표 검사 `5/15/30 paid usage, unused credits, untouched monthly free three, positive refund debt and retry inbox survive exact restoration`은 5/15/30회권 각각 무료 3회 완료 후 유료 1회 완료, 유료 1회 예약 및 미사용 잔액을 만든다. 별도 5회권 계정은 무료 3회+유료 2회를 사용한 뒤 환불하여 `refundDebt`가 **0→2**, 구매 잔액이 **3→0**이 된다. 별도 미사용 무료 계정의 3회도 보존한다.

snapshot→restore에서 `status()`, 모든 원본 테이블 행(암호문 포함), 구매/완료 job/AI 영수증, 미소비 token, recovery의 retry/pending/blocked/canceled 상태를 동일하게 대조한다. 다른 계정 불변, 환불 token 재지급 거절, 완료 영수증 재처리 후 부채 유지도 확인했다. `refund-before credit DB mixed into refund-after generation fails closed and leaves the other owner unchanged`는 환불 이전 credit 파일을 환불 이후 세대에 섞으면 거절되고 원본 부채·다른 계정은 유지됨을 확인한다.

### R2 — 비어 있지 않은 legacy·구독

`nonempty free/paid legacy periods, active/canceled/expired/revoked subscriptions and migrated receipts coexist after restore`에서 과거/현재 무료·유료 기간, 구독 5행, legacy 완료 job 6개, 환불 revocation, legacy→credit 이관 영수증과 현재 횟수권 job이 함께 존재한다. 실제 subscription token과 allowance 상태·삭제 inventory·AI 정산을 복원 후 대조한다.

`%s is rejected even before a same-generation snapshot can be labeled complete`의 **11개** 사례는 구독/AI/구매의 계정 교차, snapshot 구매 참조 오류, stale renewal key·검증 시각·만료·잔액, 환불 tombstone 소실, legacy 영수증 및 이관 job 충돌을 주입한다. 원천부터 모순인 집합은 manifest 완료 전에 거절된다. `%s alone rolled back before a verified subscription extension is not a valid restored generation`의 **2개** 사례는 실제 구독 기간 갱신 전 subscriptions/allowances 파일을 각각 섞어 거절한다. 합법적인 과거 이관 행의 중복 존재는 이중 차감으로 오판하지 않는다.

### R3 — 실제 암호문과 키

`correct separated keys restore all seven nonempty encrypted record types through six actual read APIs` 및 저장소별 wrong-key **6개**, ciphertext tampering **7개**를 실행했다. 대상은 credit 구매·복구 inbox, subscription token, 선택/과거 subscription-sales 계약, AI 결과, AI 신고, 법정 보존 기록이다. billing/result/report/legal의 네 메모리 키 계열을 사용하며 sales는 기존 billing 파생 방식이다.

정상 snapshot에서는 전체 쓰기 잠금 아래 read-only AES-GCM/AAD 검증을 하고, 격리 복원 callback에서는 실제 constructor와 `pendingConsumptions`, `pendingRecoveries`, `tokensForAccount`, `list`, `recover`, `readForReview`, `readForAccount`를 사용한다. 모든 암호문은 실제 행 1개 이상이 있음을 단언한다. 키 오류 중 3개 저장소는 constructor 성공 뒤 읽기에서 실패하고 나머지는 key verifier에서 거절한다. 암호문 변조 7개는 모두 constructor 성공 뒤 실제 읽기에서 실패한다.

변조 시험은 정상 snapshot 복호화가 먼저 실패함을 확인한 뒤, 의도적으로 구조 검사만 하는 fault fixture를 만든다. 이때 manifest/hash가 맞아도 restore의 실제 읽기가 실패하므로 파일 hash만으로 복호화를 대신할 수 없음을 증명한다. 이 고장 주입 경로를 정상 백업 승인 경로로 사용하지 않는다. manifest에 키·token·개인 본문이 없는지도 검사했다.

### R4 — 재해·단독 과거 파일·삭제 TTL

- `R4 source disaster %s never approves without independent watermarks` **2개**: 이 시험이 소유한 전체 원본 또는 credit DB를 임시 격리하여 접근 불가로 만든다. `NO_GO_REVIEW_REQUIRED_SOURCE_UNAVAILABLE`로 끝나며 restore 목적지를 만들지 않는다. 원본은 finally에서 되돌린다.
- `R4 single old %s store in a newer generation is refused` **7개**: credit/AI/deletion/subscription/allowance/accounts/legal 각각 유효한 새 세대와 구 세대를 만들고 구 파일 하나만 혼합한다. `MIXED_OR_CORRUPT_GENERATION`으로 거절한다. 법정 기록도 실제 API로 추가한 자료이며 단순 오염 fixture로 대체하지 않았다.
- `R4 paid deletion TTL cannot approve without watermark (post-deletion snapshot observed=%s)` **2개**: 유효한 합성 계약의 유료 5회를 모두 사용한 계정을 실제 삭제 실행기로 완료한다. 외부 증거/잠금/identity capability는 합성 mock이며 운영 증거가 아니다. 24시간+1ms 뒤 실제 journal/fence 정리를 실행하고, 계정 부재·구매 tombstone·암호화 법정 기록 보존을 확인한다. 이전 집합 복원과 새 snapshot은 `NO_GO_REVIEW_REQUIRED_DELETION_WATERMARK`다.

마지막 두 사례는 삭제 직후 snapshot을 본 경우와 보지 않은 경우를 모두 포함한다. 미관측 사례는 실제 post-TTL DB 집합을 `backup()`으로 **새 SnapshotLab**에 옮겨 이전 메모리가 전혀 없어도 orphan 구매 tombstone 때문에 NO-GO임을 추가 확인한다. 같은 lab에서 이후 계정 부활/구매 tombstone 삭제를 주입해도 과거 구매·완료 이력 소실로 거절한다. journal이 없다는 사실을 삭제가 없었다는 근거로 사용하지 않는다.

### R5 — 실제 프로세스 종료

`real child kill after one SQLite backup leaves no complete manifest, rejects restore input and preserves prior snapshot` **1개**를 실행했다. 최소 환경변수만 받은 자식이 실제 2개 SQLite 저장소와 기존 정상 snapshot을 만든다. 전체 원본 write lock을 보유하고 첫 DB의 `backup()`을 마친 IPC 지점에서 부모가 그 자식의 handle만 종료한다. callback 예외 주입을 프로세스 종료로 대신 계산하지 않는다.

실제 종료를 기다린 뒤 complete manifest 부재, restore와 공유하는 `INCOMPLETE_SNAPSHOT` 검사, 이전 출력 전체 바이트 동일성, 원본 committed 행 보존과 잠금 해제를 확인한다. Windows의 nonzero 종료 코드 또는 SIGKILL을 허용하며 IPC/종료 timeout과 자식 watchdog이 있다. stdout/stderr는 0바이트이고, 자식 종료 후 검증된 고유 임시 경로만 정리한다.

### 최종 검증 집계

| 검사 | 이번 최종 결과 |
| --- | --- |
| `npm run workspace:check` | 지정 폴더/브랜치, 1.1.8(87), release82Ancestor=true |
| `npx tsc --noEmit` | exit 0 |
| 복구 집중 4파일 | **62 통과**: 기존 20개 + 추가 42개 |
| 전체 분할 Jest | **253파일: 252 suites 통과, 온라인 전용 1 suite 제외** |
| 파일별 중복 제거 집계 | **2,884 통과 / 0 실패 / 온라인 전용 2 제외 / 누락 0** |
| 프로세스 실행 | 12파일씩 22회, 모두 exit 0, 비정상 종료·복구 재실행 0 |
| 변경 범위 및 diff 검사 | 요청된 tests/coordination만 변경, 공백 오류 없음 |

전체 명령은 `node node_modules/jest/bin/jest.js --runInBand --runTestsByPath <최대 12개 파일> --json --outputFile=<묶음 JSON>`이며 메모리 한도 4096MB다. Windows localhost/하드링크 및 합성 프로세스 검사를 허용한 실행 환경에서 수행했다. 실행 도중 승인 도구의 사용량 제한으로 한 번 중단됐으나 사용자의 계속 지시 후 재개되어 최종 실행은 완료됐다. 해당 중단이나 개발 중 실패/부분 실행을 성공 개수에 더하지 않았다.

새 [REWORK-TESTS.json](TASK-004-REWORK-TESTS.json)에 새 구현 SHA, 전체 253개 파일의 최종 결과, 모든 묶음의 종료 코드 및 로그/원본 결과 JSON SHA-256, 집중 62개 검사 제목·상태를 기록했다. 원본 로그·JSON과 실행/집계 스크립트는 Git 제외 `artifacts/task-004-rework`에 보존한다. 집중 62개는 전체 2,884개에 이미 포함되어 있으며 최초 2,842개 결과와도 합산하지 않는다. 테스트 완료 이후 실행 코드 변경은 없고 문서·보고서만 정리했다. 앱 의존성 변경이 없어 이번 REWORK에서 Expo 진단은 재실행하지 않았다.

### 남은 위험·미완료 범위

요청한 R1~R5 합성 증거를 추가했으며 최종 판단은 ChatGPT 검토를 기다린다. 최초 보고서의 환불·legacy·키·journal TTL·프로세스 종료 미검증 문구는 위에서 구체적으로 확인한 합성 범위에 한해 이 보완 기록이 대체한다.

실제 운영 maintenance fence, 외부 독립 백업/서명 신뢰 저장소, 결제·삭제 watermark, 실제 키 복구·ACL·디스크 고갈·볼륨 손상·운영 복원은 여전히 미검증이며 이번 지시서의 금지 범위다. 원본과 모든 tombstone/법정 기록/관측 이력까지 소실된 새 환경에서는 과거 결제·삭제 여부를 이 실험만으로 증명할 수 없다. 관련 증거가 없는 운영 복구는 NO-GO다.

`SnapshotLab`은 테스트 전용이며 메모리 최신 digest와 현재 합성 원본을 대조한다. 성공 반환도 항상 `productionApproval:false`다. 모든 가능한 원장 조합과 실제 외부 상태를 보증하는 운영 adapter가 아니며, 운영 adapter를 추가하지 않은 사실을 숨기거나 운영 GO로 바꾸지 않았다. 실제 복원·공개 출시·실계정 삭제는 승인하지 않는다.
