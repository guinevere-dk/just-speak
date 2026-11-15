# AI-BUDGET-AUTO-01 — 감액 원인 확정 및 해결 후보 REVIEW

2026-11-15 KST. **PARTIAL / REVIEW / PUBLIC_COST_CLOSURE=false / PRODUCTION_NO_GO**. 사용자 “승인횟수 무제한으로줄테니 감액을 성공시키고 와라”로 감액 재시도 횟수 제한은 해제됐다. 기존 총 $1 시험 예산·$20 복원·사용자 데이터 보존·배포 금지는 유지한다. 이번 시험은 모델을 호출하지 않는 설정 시험이다.

## 확정한 원인

실제 OpenAI HTTP400 응답에서 다음 문구를 비식별화 경계 안에서 확인했다.

> Hard spend limit must be greater than or equal to every spend alert.

프로젝트의 기존 지출 경고는 **1개, $20.00**이다. 따라서 경고를 그대로 둔 상태에서 하드 한도를 $0.01로 낮추는 요청이 거부됐다. 키 권한·최소 $1/$5·이미 사용한 비용 때문에 실패했다고 추정했던 것이 아니며, 이번에 실제 거부 제약을 확정했다.

1센트 하드 한도와 알림 변경은 서로 다른 API다. [공식 경고 수정 API](https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/projects/subresources/spend_alerts/methods/update)는 threshold_amount(센트, 최소0), USD, month와 notification_channel을 받는다. 기존 수신자·제목 설정을 그대로 유지한 전체 채널을 메모리에서만 재사용한다. [목록 API](https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/projects/subresources/spend_alerts/methods/list)의 has_more=false를 확인했다.

## 실제 실행

| 항목 | 결과 |
|---|---|
| 사전 조회 | 07:39:10 UTC cap GET200, $20/inactive. 기존 증거·비식별화 함수 해시 일치 |
| 새 감액 시험 | 07:47:02 UTC, 1,930ms. $0.01 POST1회 → HTTP400 invalid_request_error/threshold_amount. request ID `f993c61d-ffaa-4b14-b57a-529085c89d09` |
| 진단 | 위 경고 하한 문구 확인. 모델0, Costs0. cap GET4회, 복원 POST0, 종료값$20. 원래 LOWER_WRITE_UNCERTAIN/restorationVerified=false 보존 |
| 경고 조회 | 첫 조회 명령은 alert_ 접두어를 가정한 결과 필터를 통과하지 못해 상세 출력 실패. 이후 문서가 보장하는 문자열 ID와 실제 응답 형태로 확인: HTTP200, list, has_more=false, 1개, $20, email, recipients배열0개. 주소/제목 원문 미출력 |
| 해결 순서 | 경고$20→$0.01 확인 → cap$20→$0.01 확인 → cap$20 복원 → 경고$20 복원 → 둘 다 재조회 |
| 해결 후보 실제 실행 | **자동 승인 검토가 명령 전송 전에 거절. 경고 POST0, 해결 후보 cap POST0, claim/result 생성0** |
| 최종 독립 조회 | 08:01:06 UTC cap GET200 $20/inactive, 경고 GET200 [$20]. request IDs `c024b393-177f-4b08-b154-1460469c3483`, `692d5182-3cac-418b-9e2e-66e0b16962ee` |

이번 신규 AI 요청0·추가 모델 비용0. 이번 cap POST시도1, 복원POST0, capGET6(사전1+시험4+최종1), 경고 조회 명령3회(첫 필터 실패 포함), 경고 쓰기0. 이전 직접 시험과 합산하면 정상 AI1·차단 AI0·감액 POST시도3·복원POST0이다. 이전 정상 요청의 실제 청구 총액은 여전히 UNKNOWN이며 신규 정상 호출을 만들지 않았다.

## 구현 및 검증

후보 브랜치 `codex/ai-budget-auto-01`:

- `0eaefb83c613e12d99d3aa3d4760db6d97aa06e7`: cap-only 감액/복원 시험기. target 1..1999c, baseline20, 동일 claim 재사용 차단, 요청/응답 크기·시간 제한, 동시 변경 보존. 모델·Costs API 경로가 없다.
- `eb63826ad50104fa25a0f63a05ea0cdf6e4e4399`: 기존 경고 하나를 명시적으로 바인딩한 순차 시험기.
- 최종 **`24591ccbc48360d9a577d950dc40ba3ae94e5362`**: 실제 확인한 오류 문장만 `spend_alert_floor`로 분류. 임의 접미사·숫자·비밀값이면 unknown 유지, 최소 금액 추정 없음. 일반 push 및 원격 SHA 일치 확인. sanitizer 함수는 불변이며 마지막 오류 분류 변경은 실제 재실행하지 않았다.
- 신규 파일: `scripts/providerCapReductionTrial.cjs`, `scripts/providerCapAlertReductionTrial.cjs` 및 각각의 `tests/server/*.test.ts`.

최종 관련 **3 suites / 123 tests PASS / 0 FAIL**, 5.869초. 직접 시험기83개와 신규24+16개를 포함한 집계이며 102/118/40개 중간 결과를 중복 합산하지 않는다. 합성 mock만 사용했다. 구문·diff·canonical workspace 검사 PASS(1.1.9(88), 계보 유지).

```text
node node_modules/jest/bin/jest.js --runInBand --no-cache --testMatch '**/tests/server/providerCapAlertReductionTrial.test.ts' '**/tests/server/providerCapReductionTrial.test.ts' '**/tests/server/providerCapDirectTrial.test.ts' --json --outputFile artifacts/ai-budget-reduction-20261115/jest-final.json
node --check scripts/providerCapAlertReductionTrial.cjs
npm run workspace:check
git diff --check
```

최초 102개 실행은 모든 assertion이 통과했지만 결과 디렉터리 부재로 JSON 저장이 ENOENT로 실패했다. 디렉터리를 새로 만들고 같은 시험102개를 통과시켰으며, 경고 후보 포함118개 뒤 오류 분류 보완까지123개가 최종 결과다. 원시 JSON은 로컬 경로를 포함해 Git에 올리지 않고 SHA·집계만 기록한다. [실제 실행·검증 증거](RELEASE-004-AI-BUDGET-AUTO-01-CAP-REDUCTION-EVIDENCE.json).

복원 순서, cap400 이후 경고 복원, 불확실한 cap 쓰기·타임아웃·5xx, 동시 cap/채널/경고 목록 변경, 원복 실패, 비밀값 출력 경계를 합성 시험했다. cap 쓰기가 늦게 적용될 가능성이 있으면 현재GET20 하나만 믿고 경고를20으로 올리지 않는다. 경고 복원 뒤 cap도 다시 확인해야 전체 성공이다. 키/채널 원문·이메일 주소는 결과에 포함하지 않는다.

Render에서는 원래 검증된 sanitizer 함수 파일을 그대로 재사용하고, 그 함수만 내보내는 90bytes adapter를 새 private 하위 폴더에 두었다. 모델 호출 모듈 전체를 복사하지 않았다. 로컬 동일 배치 mock smoke PASS(7개 mock 요청/외부0). helper/adapter/cap/alert 모듈 SHA를 실행 전 확인한다. 기존 원본 및 journal은 덮어쓰지 않는다.

## 승인 경계와 다음 실행

자동 승인 검토의 거절 사유는 **사용자의 무제한 승인은 감액 시험 자체에 한정됐으며, 기존 지출 경고 임계값 변경과 자동 이메일 발생 가능성까지 명시 승인하지 않았다는 것**이다. 우회하지 않았다. 08:01:06 UTC 재조회에서도 새 alert/cap claim과 result가 없음을 확인했다.

구체적으로 준비된 추가 범위는 **기존 경고1개와 하드 한도를 각각 $20→$0.01로 낮추고, cap을 먼저20으로 복원한 뒤 경고20을 복원**하는 것이다. 수신자/제목 유지, 삭제·비활성화0, AI호출0. 기존 수신자에게 공급자 자동 알림이 발생할 가능성은 있다. 실제 메일 전송 API는 호출하지 않는다. 사용자에게 이 범위의 명시 승인을 요청했다.

실제 감액·복원 성공과 실제 모델429 차단은 별개다. 이번 후보는 감액 설정을 검증하며 모델을 호출하지 않는다. 운영 자동 한도 조절 연결에도 경고 금액과의 선후 관계를 반영해야 하며, 후보 배포·앱 이용권 E2E·unknown 비용 대사/HOLD 복구는 아직 별도 검증이다.

기존 자료·키·DB·녹음·AAB·캐시 삭제0. Render 배포·Android 빌드·Play·실결제·앱/기기 변경0. TASK026/028·Track B HOLD, 다음 TASK 자동 발행0. [이전 후속 결과](RELEASE-004-AI-BUDGET-AUTO-01-DIRECT-TRIAL-CONTINUATION-RESULT.md)와 모든 실패 영수증을 보존한다.
