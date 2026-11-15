# AI-BUDGET-AUTO-01 — 공급자 직접 시험 REVIEW

2026-11-15 KST. **PARTIAL / 정상 유료 요청 1회 확인 / 실제 지출 한도 차단 미입증**. `PUBLIC_COST_CLOSURE=false / PRODUCTION_NO_GO`. Codex의 최종 PASS 판정이 아니다.

사용자는 기존 $1 시험 예산 안에서 **“공급자 직접 시험부터 진행”**을 명시 승인했다. 앱·이용권 시험과 공급자 시험을 분리했다. 기존 $20 → $20.01 → $20 설정 왕복 성공은 보존하며 이번 결과와 혼동하지 않는다.

## 실제 결과

| 단계 | 관측 결과 |
|---|---|
| 실행 위치 | 승인된 Render Gateway `srv-dapr62s9v7es739l8ejg`의 기존 Shell, Node v24.21.0. 기존 환경 키는 메모리에서만 사용 |
| 비용 API | 06:03:22 UTC GET429 `rate_limit_exceeded`. 비용 조회 제한이며 모델 한도 차단 증거가 아님 |
| 정상 AI 요청 | 06:24:49 UTC **HTTP200**, `gpt-5.6-terra`, 비개인 ASCII 입력 30,073bytes, 입력6,038/캐시0/출력5토큰. 도구·스트리밍·응답 저장·자동 재시도 없음 |
| 청구 추정 | 표준 요율 계산 $0.012136, 모든 입력에 캐시 쓰기 1.25배를 적용한 상한 추정 $0.015155. 공식 청구서 실측과 구분 |
| 감액 전 실제 집계 | 대상 프로젝트 Limits 화면 **US$0.02 / US$20.00, Limit enforced**. 반올림된 표시액을 정확한 청구액으로 사용하지 않고 1센트 이상 조건에만 사용 |
| 감액 시도 | $0.01 POST **1회**. 실행기 결과 `LOWER_WRITE_UNCERTAIN`. 정상 감액 확인 실패로 차단 요청 **0회** |
| 오류 기록 한계 | 실행본이 감액 응답의 HTTP 상태·request ID와 최초 오류를 보존하지 못했다. 원인을 400/429/권한/전파 지연 중 어느 하나로 추정하지 않는다 |
| 시험 직후 | 실행기 정리 단계의 GET은 $20/inactive. 감액 응답이 불확실하므로 원래 영수증 `restorationVerified=false` 보존. 복원 POST0회 |
| 독립 최종 확인 | **06:28:19 UTC GET200, $20/inactive**, request ID `7c0eada4-3472-42bf-a25a-12d07ed78279`. 대시보드도 $20/Limit enforced. 현재 한도 $20 확인과 감액·복원 왕복 성공은 서로 다른 판정 |

정상 요청 ID: `req_094e3540392041ba85c046d667254e0d`. [상세 안전 증거와 파일 해시](RELEASE-004-AI-BUDGET-AUTO-01-DIRECT-TRIAL-EVIDENCE.json).

**실제 합계:** Responses POST1회(정상1/차단0), 프로젝트 감액 POST시도1회, 복원 POST0회, 한도 GET5회, 비용 GET1회. 정상·차단 모델 재시도0. 조직 한도 변경0. $1 중 두 단계 합산 보수적 예약은 $0.166912이고, 실제 전송한 한 요청의 예약 상한은 $0.083456이다. 예약은 실제 청구액이 아니다. 화면 월 누적 사용액은 $0.02이며 정확한 공식 청구 총액은 UNKNOWN이다.

## 코드와 검증

- 실행 코드: `codex/ai-budget-auto-01` / **`0e01773895729ded4eb2c45cd34c554e3b83a5a8`**. `scripts/providerCapDirectTrial.cjs` 9,825bytes, SHA256 `70117b0bb3111e6ba30a67c17f6bcba02ab99f70a6b5d4c34f1e26c0043938c8`를 Render에서 재검증한 뒤 실행했다.
- 사후 진단 수정: **`dd91f8ce540f814f04fe862193e78881b6878365`**, 일반 push 후 원격 일치. `primaryReason`과 단계별 HTTP 상태·안전한 request ID·허용 목록 오류 분류를 보존한다. 인증 헤더·본문·임의 오류 문자열은 보존하지 않는다. 응답 수신 4xx와 응답 없는 통신 실패를 구분하며 기존 불확실성·원복 검증 기준은 완화하지 않았다.
- 변경 파일은 `scripts/providerCapDirectTrial.cjs`, `tests/server/providerCapDirectTrial.test.ts` 두 개다. **사후 수정본은 운영 재실행하지 않았다.** 이미 사라진 감액 응답을 새 시험 결과로 소급 보충하지 않는다.
- 실제 실행 전 회귀 **27/27**, 사후 수정 회귀 **33/33**, 실패0. 두 결과는 중복을 포함하므로 60개의 독립 시험이라고 합산하지 않는다. 사후 시험 9.726초.
- 명령: `node node_modules/jest/bin/jest.js --runInBand --no-cache --testMatch '**/tests/server/providerCapDirectTrial.test.ts'`. `node --check scripts/providerCapDirectTrial.cjs`, `git diff --check` 통과. canonical `npm run workspace:check` 통과(1.1.9(88), 기존 계보 유지). 기존219개 시험은 이전 보고서의 결과이며 이번33개와 별도다.

HTTP400/401/403/429, 통신 오류, 잘못된 JSON, 원복 실패, 비용 증거 없음, 중복 claim, 비밀값 출력, 동시 한도 변경, 시간·출력 상한 및 정상 원복을 합성 검증했다. 합성 `project_spend_limit_exceeded`는 실제 공급자 거부 증거가 아니다.

## 실행 경계와 보존

공개 모듈의 GitHub raw 취득은 HTTP404로 실패했고 코드 실행·폴더 생성 전 중단했다. 같은 검토 원문을 Shell로 전달해 정확한 SHA를 확인한 후 준비했다. 이는 AI 호출 재시도가 아니다. GitHub 토큰을 Render에 복사하지 않았다.

새 시험 폴더 `/tmp/just-speak-provider-budget-20261115-01`만 만들었다. 디렉터리0700, 파일0600, 배타적 생성·소유자/실경로/링크 검사, phase claim의 파일·디렉터리 fsync를 적용했다. 각 단계 claim은 API 실행 전에 기록했으며 덮어쓰지 않았다. 기존 소스·DB·사용자 파일·캐시를 쓰거나 삭제하지 않았다. 키 원문은 파일·Git·출력에 남기지 않았다.

`/tmp`는 Render 인스턴스 교체 뒤 보존을 보장하지 않는다. 인스턴스 변경이나 journal 소실 시 새 폴더로 횟수를 초기화하거나 호출을 반복하면 안 된다. SIGINT/SIGTERM/SIGHUP에서는 즉시 종료하지 않고 정리 경로를 유지하지만 SIGKILL·호스트 소실까지 복원을 보장하지 않는다. 이번 실행은 중단 신호 없이 끝났고 후속 읽기로 $20을 확인했다.

이번 실제 앱 요청·실기기 조작·이용권/DB 변경·실구매·메일 발송·Render 배포·APK/AAB 빌드·Play 작업0회다. 기존 canonical 미추적 초안3개와 첨부자료, 과거 증거는 보존했다. TASK026/028·Track B HOLD. 다음 TASK 미발행.

## 남은 차단점과 최소 후속 범위

**최우선 하나: 실제 한도 감액의 응답을 확인하고 공급자가 모델 요청을 지출 한도로 거부했다는 증거를 확보해야 한다.** 정상 모델 호출·설정 왕복·녹색 UI만으로 비용 통제 완료를 선언하지 않는다.

이미 정상 요청1회와 실제 집계가 있으므로 정상 유료 요청을 다시 만들어서는 안 된다. 다음 시험은 이번 실패 claim을 보존한 채 사후 진단 수정본과 현재 한도·실제 비용 증거를 검토하고, 감액 오류의 HTTP/request ID를 남겨 원인에 맞게 진행하는 최소 범위다. 실제 `429 / project_spend_limit_exceeded`와 최종 $20 확인이 필요하다. 이번 세션에서는 추가 감액·모델 호출을 반복하지 않았다.

앱 경로는 별도다. 현재 서버 어댑터는 upstream 오류 본문을 폐기하고 앱에 일반 `502 / UPSTREAM_ERROR`를 보내므로 정확한 공급자 거부를 앱 화면만으로 검증할 수 없다. 원문 오류를 노출하지 않는 허용 목록 분류·request ID 상관관계가 필요하다. 앱 실패 때 이용권 예약/차감·중복 호출·재시작 복구 검증도 남는다. 후보의 단일 예산 writer·Gateway 차단·관리자 UID·영속 원장·시작 HOLD·알림은 실제 운영에 연결하지 않았다. 운영 배포와 데이터 복구는 계속 별도 검토 대상이다.

## 공식 근거

- [프로젝트 지출 한도 POST 계약](https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/projects/subresources/spend_limit/methods/update): 월/USD, 금액 단위 cents, 문서상 최소1. 실제 실패 원인을 이 문서만으로 확정할 수 없다.
- [지출 한도 안내](https://developers.openai.com/api/docs/guides/spend-limits): 정확한 공급자 오류와 적용 지연 경계를 확인. `inactive` 문자열만으로 사용자 설정이 꺼졌다고 결론내리지 않았다.
- [gpt-5.6-terra 공식 요율](https://developers.openai.com/api/docs/models/gpt-5.6-terra): 입력$2/M·출력$12/M 기준의 추정치. 실제 청구와 구분.

**제출 상태 REVIEW. 정상 호출은 확인됐으나 공급자 차단·앱 비용 통제 E2E는 미완료다.**
