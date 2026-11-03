# RELEASE-002 — 합성 백업·복원 검증과 독립 리뷰

상태: **합성 후보 검증 PASS / 운영 재난복구 NO_GO**. 새 테스트 전용 임시 저장소만 사용했다. 운영 DB·키·원격 백업을 읽거나 복원하지 않았으며, 제품 runtime·삭제 API·배포 설정을 추가로 변경하지 않았다.

## 독립 리뷰에서 보완한 점

1. `seal()`이 수집한 schema/application ID/version이 이름 검사에만 쓰이던 공백을 수정했다. 이제 seal을 다시 덮어쓸 수 없으며, snapshot source·manifest·복원 전 현재 source·복원 output 모두 최초 schema 세대와 대조한다. 보조 `accounts.sqlite`의 schema, application ID, user_version만 바꾸어도 새 snapshot과 기존 snapshot 복원을 거부하는 3검사를 추가했다.
2. 신고 fixture의 계정 ID를 API가 요구하는 합성 `va_...` 형식으로 수정했다. `SqliteAiReports`의 잘못된 키는 생성자 단계에서 거절되므로 그 생성자를 직접 검증하고 오류코드를 `AI_REPORT_KEY_MISMATCH`로 고정했다. 테스트의 구독 저장소 생성자는 기존 3인자 계약을 사용한다.
3. 잘못된 키가 어떤 이유로든 예외를 던지면 통과하던 검사를 구체화했다. billing token, result, report, legal의 정확한 오류코드를 확인한다. 정상 키로도 복원된 credit token·recovery inbox·과거 subscription token·AI 결과·신고 본문·법정 보존 문서를 실제 복호화해 원문 fixture와 비교한다.
4. 삭제 TTL 검사는 문자열 변경만 하던 중복 검증을 바꿨다. 실제 삭제 요청 저장소에서 request→claim→identityDeleted metadata→complete를 수행하고, 24시간+1ms 후 `purgeCompleted()`가 1행을 제거하며 status가 null로 돌아오는 것을 확인한다. 그 사이 별도 변수에 유지한 합성 deletion watermark가 이전 snapshot 복원을 계속 거부한다. 실제 외부 identity 삭제나 영속 watermark 시스템을 수행했다는 뜻은 아니다.

검토·보완한 파일은 `tests/helpers/release002RecoveryLab.ts`, `tests/helpers/release002SnapshotMoney.ts`, `tests/accounts/release002Recovery.test.ts` 3개다. 제품 코드 범위를 늘리지 않았다.

## 실행 증거

개인정보 경로를 제거한 실행 결과는 [RELEASE-002-RECOVERY-TESTS-1.json](RELEASE-002-RECOVERY-TESTS-1.json)에 저장했다. `<CANONICAL>`은 승인된 기준 저장소, `<SERVER_CANDIDATE>`는 승인된 서버 후보 worktree다.

```text
node <CANONICAL>/coordination/reports/RELEASE-002-VALIDATE.cjs <SERVER_CANDIDATE> <CANONICAL>/node_modules test tests/accounts/release002Recovery.test.ts
```

- 독립 리뷰 보완 후 실행 1회(전체 복구 검증으로는 **3차**): **1묶음 16 PASS / 0 FAIL / 0 SKIP**, Jest 보고 34.857초.
- 앞선 통합 담당의 1차는 구독 저장소 fixture 생성자의 4인자/3인자 불일치로 컴파일 실패했고, 2차는 신고 owner 형식 오류로 13검사 모두 setup에서 실패했다. 이 실패 이력을 숨기거나 초기부터 통과한 것으로 집계하지 않는다. JSON의 execution=1은 리뷰 보완 후 횟수이며 overallExecution=3과 앞선 실패 설명을 함께 기록했다.
- 기존 13개 복구 검증과 schema/application ID/version 변조 3개를 포함한다.
- 다른 담당자의 별도 삭제 13검사, 구매 84검사, AI·구버전 rollback 검사는 이 16건에 포함하지 않는다.
- 기존 설치 의존성을 읽었고 다운로드·캐시 공유·junction·native build·CI를 실행하지 않았다. 검사 중 직접 만든 합성 임시 폴더만 승인 범위에서 정리했다.

후속 최종 서버 후보 commit은 통합 담당자가 확정한 `99264144dc11151c1d41b6f6f5123fc3cea3e2a6`이다. 이 보고서의 16검사는 해당 복구 테스트 소스의 검증이며, 통합 담당자의 별도 전체 TypeScript 664파일 PASS와 runtime Node 24.22.1 정합성 변경은 이 16건에 더하지 않는다.

## 무엇을 검증했는가

동일 프로세스의 새 임시 lab에서 12개 SQLite scope를 만들고 WAL 상태의 writer lock을 확보한 후 SQLite backup API로 복사한다. 각 파일의 integrity/foreign-key 검사, schema hash, application ID, user_version, 정렬된 원시 테이블의 logical hash, 파일 크기·SHA-256을 manifest에 남긴다. manifest.partial을 완성 후 rename하며, 테스트 프로세스가 기억한 최신 manifest digest와 비교한다. 복원은 같은 lab 내부의 새 디렉터리에만 가능하다.

12개 scope는 `allowances`, `subscriptions`, `credit-packs`, `account-ai`, `gateway`, `accounts`, `account-deletions`, `account-service`, `subscription-sales`, `operations`, `ai-reports`, `legal-records`다. `legal-records`는 기존 operator용 선택 저장소의 합성 fixture이며 runtime에서 활성화하지 않았다.

돈과 AI의 네 저장소에서는 무료·과거 구독·만료·회수·마이그레이션, 5/15/30회권, 사용·예약·환불 부채, 미소비 토큰, 복구 inbox, retained 결과와 settlement receipt의 논리적 정합성을 추가 검증한다. 복원 전후 이 네 저장소의 원시 행과 암호문도 같음을 확인했다. 신고·법정 보존은 암호화된 fixture 내용의 정상 복호화를 확인했다. 나머지 scope는 이 실험에서 주로 빈 초기 저장소의 schema·행·파일 보존을 검증하며 전체 운영 생명주기를 재현하지 않는다.

실패 주입은 source의 schema 세대 변경, 합성 구매/삭제/key/code 경계 변경, source 소실, 복사 도중 중단, snapshot 파일 손상, snapshot 이후 source 쓰기, 활성 writer lock, 잘못된 키다. 불완전 세대는 manifest가 없으며, 기존 완성 manifest는 그대로 유지된다. source가 없어지거나 snapshot 이후 쓰기가 생기면 복원을 허용하지 않는다.

## 아직 증명하지 않은 운영 조건

- **독립된 외부 증거와 watermark는 구현되어 있지 않다.** boundary와 최신 digest는 프로세스 메모리의 합성 값이다. `codeSha`의 고정 baseline 문자열과 `keyGeneration`은 코드·키를 실제 측정한 attestation이 아니다. 이 실험은 값 불일치 시 차단하는 로직을 검사할 뿐, 원격 서명 manifest·실제 Play 구매/환불 시점·삭제 외부 watermark를 확보하지 않는다.
- **재난복구 성공은 아니다.** 현재 source가 읽히고 snapshot 이후 데이터 변경이 없을 때만 복원이 허용된다. 영속 디스크 소실 후 외부 보관본·키를 재취득하여 복원하는 경로는 의도적으로 `SOURCE_UNAVAILABLE_NO_GO`다.
- **운영 writer 배출·단일 세대 fencing은 미연결이다.** 이 테스트의 SQLite lock은 한 프로세스의 합성 fixture 범위다. 배포된 앱·다중 프로세스·외부 비동기 작업을 정지하고 일관된 세대를 확인하는 운영 adapter, 파일/디렉터리 fsync 및 재부팅 후 manifest 내구성 검증을 제공하지 않는다.
- **코드/schema 배포 호환은 별도 확인이 필요하다.** 12DB가 이 fixture를 생성한 후보 schema와 같다는 것은 확인했다. 실제 compiled artifact·운영 설정·키 세대·manifest 코드 지문과의 연결, 구버전 rollback 및 승인된 운영 E2E는 종합 출시 게이트에서 별도로 판단한다.
- **보존·삭제 완료를 자동화하지 않는다.** 완료 영수증 TTL purge는 실제 저장소 메서드로 검증했지만, identity/provider 삭제·법정 이관·외부 백업 재삭제·사용자 완료 통지는 수행하지 않았다. 유료 삭제 SOP와 운영 담당의 증거가 필요하다.

따라서 결과의 `productionApproval`은 항상 false다. 실제 운영 승인을 위해서는 전체 DB·키 세대와 독립 보관 증거, writer 정지/fence, 현재 Play/환불·삭제 watermark, 검증된 compatible artifact를 담당자가 준비하고 별도 승인된 격리 복원/E2E를 수행해야 한다.

## 검증 파일 지문·저장정책

아래 값은 보완 후 PASS 실행 직후 파일 바이트 SHA-256이다. Git commit/blob SHA 또는 서버 전체 산출물 SHA가 아니다.

| 파일 | bytes | SHA-256 |
|---|---:|---|
| `tests/helpers/release002RecoveryLab.ts` | 7,436 | `4224588c912e943d57e439972729575a29995d7a8bef3e25a1680c2cef71f838` |
| `tests/helpers/release002SnapshotMoney.ts` | 14,755 | `aac7cd9ba515a3d33d640c63696be07fac67862b69c80f49c153bdf34594c06d` |
| `tests/accounts/release002Recovery.test.ts` | 10,964 | `cb9afafdc11c6e89dee305e5efece13c783e47dc676ef4904c9d052d025302ee` |

세 테스트 소스는 총 33,155bytes다. 테스트 소스·본 보고서·검증 JSON은 C등급 보존 대상으로 남겼다. 기존 파일 삭제·운영 데이터 삭제·키 읽기는 0이고, 새로 만든 합성 테스트 임시 자료만 테스트 종료 시 정리했다.
