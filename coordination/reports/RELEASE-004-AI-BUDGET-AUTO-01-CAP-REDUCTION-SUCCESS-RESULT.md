# AI-BUDGET-AUTO-01 — 실제 경고·한도 감액 및 복원 REVIEW

2026-11-15 KST. **ALERT_AND_CAP_REDUCTION_ROUND_TRIP_PASS / REVIEW**. 승인된 실제 설정 시험이 성공했다. **PUBLIC_COST_CLOSURE=false / PRODUCTION_NO_GO**는 유지한다. 설정 감액·복원 성공과 실제 AI 요청의 429 차단 및 운영 자동 조절 연결은 서로 다른 검증이다.

## 실제 결과

| 순서 | OpenAI API 관측 |
|---|---|
| 사전 조회 | 17:52:45.122 KST, cap·경고 각각2000센트($20), 기존 경고1개, 준비 파일4개 해시 일치, 새 claim 없음 |
| 경고 감액 | $20 → **$0.01**, POST200 및 개별/목록 GET 확인. 기존 수신자·제목 설정 유지 |
| 한도 감액 | $20 → **$0.01**, POST200 및 GET 확인. API enforcement **enforcing** 관측 |
| 한도 복원 | $0.01 → **$20**, POST200 및 GET 확인. enforcement **inactive** 관측 |
| 경고 복원 | $0.01 → **$20**, POST200 및 개별/목록 GET 확인. 이후 cap도 다시2000 확인 |
| 시험 종료 | 17:54:30.917 KST, **8,917ms**, 중단 신호 없음. 외부/내부 시험 결과 모두 ROUND_TRIP_PASS, 두 restorationVerified=true |
| 독립 최종 조회 | **17:56:28.341 KST**, cap·경고 **각각$20**, 경고 채널 해시 동일. `INDEPENDENT_RESTORE_VERIFIED` |

이전 HTTP400의 원인은 기존 $20 경고보다 낮은 cap을 허용하지 않는 공급자 제약이었다. 경고를 먼저 낮추는 순서로 실제 감액에 성공했다. `inactive`만으로 hard limit 기능이 꺼졌다고 판정하지 않는다. 이번에는 실제 감액 후 `enforcing`으로 전환되고, 복원 후 `inactive`로 돌아오는 것을 관측했다. **실제 모델 요청을 보내지 않았으므로 429 차단을 입증한 것은 아니다.**

## 승인과 실행 범위

사용자는 **“경고·한도 함께 감액 후 복원 승인”**에 이어 **“지금 코덱스 브라우저에 shell 열어뒀어”**라고 답했다. 기존 감액 재시도 횟수 제한 해제, 총$1 시험 예산, AI 호출 없는 경고·cap 순차 변경과 복원 승인을 재사용했다. 자동 알림 가능성도 승인됐으며 수신자는 변경하지 않았다. 이메일 전송 API는 호출하지 않았고, 공급자 자동 이메일의 실제 발송/수신 여부는 UNKNOWN이다.

대상은 기존 Render `just-speak-beta-gateway` 서비스 `srv-dapr62s9v7es739l8ejg`, 기존 `9hsvt` 인스턴스다. 사용자가 연 Codex IAB의 해당 Shell만 사용했다. 키는 기존 `OPENAI_COSTS_ADMIN_KEY` 환경변수에서 해당 Node 프로세스 메모리로만 읽었다. inference 키·P12·DPAPI·Firebase·사용자 DB·녹음에는 접근하지 않았다. 키·수신자·제목 원문 출력/저장/Git 커밋0.

사전 확인 뒤 새 Node 프로세스에서 검증된 export-only 모듈을 1회 실행했다. private 임시 폴더와 파일의 소유자·모드·링크·크기·SHA를 확인했고, 쓰기 전 새 claim을 O_EXCL/O_NOFOLLOW 및 fsync로 기록했다. 기존 journal을 덮어쓰지 않았다. `/tmp` 기록은 인스턴스 교체 뒤 영속성을 보장하지 않으므로 원본 해시가 일치하는 비식별화 결과를 Git 증거로 별도 보존한다.

## 구현과 증거

- 후보 HEAD **`24591ccbc48360d9a577d950dc40ba3ae94e5362`**, 실제 실행 모듈 구현 **`eb63826ad50104fa25a0f63a05ea0cdf6e4e4399`**. 이번 후보 코드 수정·배포0.
- cap 모듈 10,112bytes / SHA256 `2ea0a75e230d31605e9cc12546b95069fddbc6521f95003cac39852937cbad59`.
- alert 모듈 12,888bytes / SHA256 `3a5af029fb93d898ac61e501328113fafc480aea5d0a35c5274747332c411044`.
- 실제 실행 driver SHA256 `205d4d29e45ee8890fe4fbe9f6738b9aacb73e882cb1ce90951e989dc9e1e98f`; 로컬 `artifacts/ai-budget-reduction-20261115/alert-cap-run-driver.cjs` 보존, `node --check` PASS.
- trial ID `d13ee28b863cefdd75789429aa0d5942`.
- [실제 결과 원문 영수증](RELEASE-004-AI-BUDGET-AUTO-01-CAP-REDUCTION-SUCCESS-RECEIPT.json): **5,759bytes**, SHA256 **`6c7a13b637d066036d8f671a01f63bd58e8cdcff1cfa69b95fad330aaba19335`**. Render 원본과 로컬 수집본의 bytes/SHA 일치. 실제 stage/request ID/반환 상태20개 포함.
- alert claim: 1,109bytes / SHA256 `f7a127c7b6e11a0e8d80febd4430d108154ff6b3e71c2ff5a9ea883d29fbb445`; cap claim: 971bytes / `9cfb2f0bb8abcd4be49d1e5c30a3c7a598be046fce6f309316153f0a1c6dabef`.
- 경고 채널 원문 대신 SHA256 `d9df0c261189942807849550609a1ad64b6d866bb5110daf0ae2242b4d9036e2`를 대조했다. 마지막 독립 조회에서도 일치.
- 로컬 화면 증거 `artifacts/ai-budget-reduction-20261115/cap-alert-restored.jpg`, SHA256 `c4d4cf03c87df736d87d1e116c516ca3d9ca54ec49a4e0765a64b806df5fe954`. 화면은 Git에 게시하지 않는다.

사전 GET request IDs: cap `1229621c-0f09-4f80-9e27-03d8e048ffa8`, alerts `78c01019-7042-4f7f-bd96-aa92b454b885`. 최종 독립 GET request IDs: cap `ba9caddb-b3de-4f38-89af-adeca0c7eb65`, alerts `f9c73191-587b-4e8c-8f2d-8d142f184ed4`. 네 조회 모두200이다.

## 검증 및 회계

- 시험 내부 **HTTP20회 모두200**: capGET9, alertGET7, capPOST2(감액1/복원1), alertPOST2(감액1/복원1).
- 독립 사전·사후 GET4회를 포함하면 이번 **HTTP24회: capGET11 + alertGET9 + POST4**. 실제 시험1회, 재시도0.
- 이번 **모델 요청0 / Costs 요청0 / 새로운 모델 사용료0**. 다른 동시 작업이나 공급자 공식 청구 전체가0이라고 주장하지 않는다.
- 이전 실패를 합친 누적: 정상 AI1, 차단 AI0, cap 감액 POST시도4(이전 거부3+이번 성공1), cap 복원POST1. 이번 최초 alert 감액1/복원1.
- 이전 **3 suites / 123 PASS / 0 FAIL** 증거와 소스 해시를 재확인했고 합성 시험을 불필요하게 반복하지 않았다. 별도 검토자가 실제 영수증의 해시·20개 상태·복원·호출 집계를 독립 확인했다.
- canonical `npm run workspace:check` PASS: 1.1.9(88), release82 계보 유지. 최종 diff·민감정보 검사 수행. 기존 미추적 초안3개 보존.
- 저장공간 정책의 C등급 증거 보존 적용: 이번 로컬 영수증/driver/화면3파일 합계150,894bytes. 변경 영역 metadata만 확인했으며 전수 스캔·해시·삭제는 하지 않았다.

## 남은 경계

요청한 **실제 감액과 복원은 완료**됐다. 실제 모델429 차단은 이번 승인에 모델 호출이 없으므로 미실행이다. 가입/월 무료3/영구 이용권에 따른 자동 한도 조정의 운영 연결, 관리자 표시, 앱·이용권 E2E, 영속 예산/HOLD/복구는 기존 후속 관문으로 남는다. 이번 시험 성공만으로 AI 비용 통제 전체나 출시를 PASS 처리하지 않는다.

이전 [원인 규명](RELEASE-004-AI-BUDGET-AUTO-01-CAP-REDUCTION-RESULT.md) 및 [승인 후 연결 중단 기록](RELEASE-004-AI-BUDGET-AUTO-01-CAP-REDUCTION-AUTHORIZED-RESULT.md)을 보존한다. 승인된 OpenAI 설정4회 외 Render 배포·앱/서버 코드 운영 반영·DB·기기·Android 빌드·Play·실결제·삭제는 모두0. TASK026/028·Track B HOLD. REVIEW 제출 후 다음 TASK 자동 시작하지 않는다.
