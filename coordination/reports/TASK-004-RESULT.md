# TASK-004 결과보고서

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
