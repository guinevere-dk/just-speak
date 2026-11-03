# RELEASE-003 — 복구 계약 독립 검토 및 보완

상태: **독립 코드 검토·합성 재검증 완료 / 통합 REVIEW 요청 / PRODUCTION_NO_GO**. 검토 범위는 `recoveryGeneration.ts`, `release003RecoveryFixture.ts`, `release003Recovery.test.ts`, `accountAiRollback.test.ts`다. 실제 DB/키/네트워크 복구·운영 writer drain을 실행하거나 승인하지 않았다.

## 발견하여 수정한 사항

1. **비동기 capture 입력 변경**: 최초 검증 후에도 caller의 generation/source/approval/clock 참조를 다시 읽던 경로를 검증된 원시 값 snapshot으로 바꿨다. scope/schema도 복사하여 고정한다.
2. **before-image·head·manifest 참조 별칭**: port가 같은 객체를 재사용하거나 caller가 검증 중 manifest를 변경하면 최초 기준값까지 바뀔 수 있었다. 제한된 필드만 복사·검증·freeze하고, 최신 independent head를 별도로 복사하여 마지막 비교가 같은 객체 참조에 의존하지 않게 했다.
3. **민감 부가 필드의 manifest 유입**: `RecoveryEntry` 타입에 없는 부가 필드가 포트 응답에 붙어도 complete manifest에 그대로 들어갈 수 있었다. allowlist 정규화로 byte/hash/schema/key-generation 메타데이터만 보존한다. inventory/manifest 최대 32 scope, 독립 head 최대 32 key-generation 항목, 정확한 식별자/hash/안전 정수 경계가 검사된다.
4. **새 예산 DB의 백업 증거 부족**: 기존 네 money fixture DB에 synthetic `ai-budget.sqlite`를 실제 추가해 다섯 scope로 검증했다. 두 요청의 승인된 합성 XTS 일일 예약 40을 저장하고 SQLite backup API snapshot의 별도 복사본에서 호환 candidate를 열었다. 기존 요청은 replay false, 추가 요청은 일일 cap 초과로 차단된다. 읽기 전용 plan 전후와 candidate 복사본 검사 후 원래 snapshot 파일 해시는 동일하다.
5. `accountAiRollback.test.ts`의 EOF 빈 줄을 정리했다. 구 live constructor/DDL 중단 검증의 로직을 약화하거나 schema journal을 삭제하지 않았다.

변경 전 문제를 재현하는 mutable shared head, capture 입력 변경, mutable before-image, caller manifest/target 변경, 부가 metadata, 최종 fence 손실/attestation 만료와 bounded-input 사례를 추가했다. 최초 17개 복구 검사에 7개가 더해져 최종 24개다.

## 검증 결과

```text
node <CANONICAL>/coordination/reports/RELEASE-003-VALIDATE.cjs <SERVER_CANDIDATE> <CANONICAL>/node_modules test tests/accounts/release003Recovery.test.ts tests/accounts/accountAiRollback.test.ts
node <CANONICAL>/coordination/reports/RELEASE-003-VALIDATE.cjs <SERVER_CANDIDATE> <CANONICAL>/node_modules typecheck
git -C <SERVER_CANDIDATE> diff --check
```

- 최종 선택 검증: **exit 0, 2 suites / 30 PASS / 0 FAIL / 0 SKIP**, Jest 16.176초. 복구 24개 + exact old-constructor/DDL rollback 6개.
- 앞선 중간 실행: 23+6=29 PASS. 최종 합계에 재차 더하지 않는다.
- 당시 전체 후보 TypeScript: **exit 0, 680 files, diagnostics []**. 다른 담당 동시 작업 완료 이후 최종 통합 검증은 통합 보고서를 따른다.
- `git diff --check`: whitespace 오류 없음. 줄바꿈 정규화 경고만 있었으며 기존 EOF 오류는 제거됐다.
- canonical offline guard가 환경 비밀값·외부 HTTP/TLS/DNS/UDP/child-process 출구를 막았다. exact old binary 읽기는 승인된 pinned SHA `6065f6f70f7ed2fc2fa522e65d90dfdcb5315044`의 두 source 파일 `git show` allowlist만 사용했다. 구 credit v1/AI results v2 생성자가 candidate v2/v3을 거부하고 데이터가 그대로 남는 증거는 유지된다.

## 독립 판단과 남은 한계

선택 범위에서 보완 후 추가적인 코드 변경을 요구하는 결함을 발견하지 않았다. stale purchase/refund/deletion watermarks, 잘못된 key generation·실제 가짜 키 복호화 실패, 잘못된 schema/target, 손상·누락 snapshot, 오래되거나 중간에 바뀐 독립 head는 fail-closed다. returned plan은 `COMPATIBLE_HOLD`, `productionApproval:false`, `restoreExecuted:false`다.

포트는 **신뢰할 운영자 adapter 계약**이다. 실제 승인 진위 확인, 모든 process/HTTP/RTDN/timer/provider에 걸친 fence, immutable 외부 object version, 독립 보관 인증/권한은 이 모듈이 구현하지 않는다. 입력 freeze와 마지막 head 재검사는 이런 운영 통제의 대체물이 아니다. 이번 독립 head는 동일 합성 임시 root 안에 별도 저장하고 가짜 키 HMAC으로 확인한 모델이며, off-device independent backup의 실증이 아니다.

다섯 scope는 선택된 합성 money/AI 예산 입력일 뿐, 실제 서비스 전체 DB·키·삭제 journal/watermark inventory가 완성되었다는 뜻이 아니다. 새로운 운영 scope가 켜질 때 승인된 전체 inventory와 backup/retention 계약에 포함되어야 한다. 운영 rollback은 old binary redeploy로 해결되지 않으며 최신 generation을 소비할 호환 forward-fix/hold artifact와 owner 승인, 별도 실제 drain·독립 저장·격리 복원 리허설이 필요하다.

실제 customer/운영 DB/키/백업 생성·restore·Play/Orders/AI·서명·빌드·배포·CI·설치·다운로드 0회. 기존 자료 삭제 0회. fresh synthetic fixture의 임시 DB만 해당 fixture 종료 절차로 정리했다. 아래 source/test 및 이 보고서는 C등급 보존 대상이며 새 dependency/cache/junction은 없다.

## 검증 후 소스 지문

로컬 바이트 SHA-256이며 commit/blob hash가 아니다. 통합 후 수정되면 갱신이 필요하다.

| 파일 | bytes | SHA-256 |
|---|---:|---|
| `src/server/accounts/recoveryGeneration.ts` | 12,438 | `606885e3f8f3d6c247cdaf26bf0ab9f7383668c2ffef6ffb26048da42862e1f3` |
| `tests/helpers/release003RecoveryFixture.ts` | 8,747 | `530bdd0530fc4091e67f489a4ee27bcbe645eb747bd0010e7f1defc257c84241` |
| `tests/accounts/release003Recovery.test.ts` | 12,312 | `d39859b8c45e884dd0b8f698b10dda9c585e77486bd4ca0e8fab287918868f86` |
| `tests/accounts/accountAiRollback.test.ts` | 11,889 | `729398bf0593de9e5df8197913b254b7e7784d576634477cd68a5b743adaf196` |

이 네 파일 총 45,386bytes는 검토 후 현재 크기이며 이번 검토가 새로 만든 전체 증가량을 뜻하지 않는다. 전체 작업공간 이전 동일 범위 측정값이 없어 전체 증감은 비교하지 않았다.

**PRODUCTION_NO_GO / NO_LIVE_DEPLOY / NO_REAL_PURCHASE / NO_PAID_AI / TASK-026 HOLD / TASK-028 HOLD.**
