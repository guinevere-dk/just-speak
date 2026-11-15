# RELEASE-004-AI-BUDGET-AUTO-01 — 관리자 화면·비용 통제 후속 검증

- 날짜: 2026-11-15 KST
- 사용자 지시: “관리자화면까지만들고 실제 비용통제되는지 테스트해보자”. 기존 후보를 이어가는 후속 범위이며 새 TASK 자동 발행이 아니다.
- 상태 **REVIEW / 실제 OpenAI 한도 증감·복원 확인 / 강제 차단 미검증**
- 후보 브랜치: `codex/ai-budget-auto-01`
- 화면·통합시험 구현: `1ecff187af7125eb16835402a4e6ad4386d3962e`
- 한도 감액 수정: `6073d22b7fe8a4d2f4e3eb2c27f08df8ca148e27`
- 기반 구현: `39c197abc9b399f69cb9fe96c0010791b2a33437`. [이전 결과](RELEASE-004-AI-BUDGET-AUTO-01-RESULT.md)와 증거는 보존한다.

## 운영 프로젝트 한도 API 증감·복원 결과

사용자 승인에 따라 운영 OpenAI 프로젝트 `just-speak`를 대상으로 했다. 사용자가 기존 Render Gateway Web Shell에서 명령을 실행하고 응답을 전달했다. Render에 등록한 관리자 키는 서버 환경변수에서 읽었으며, 명령·결과에는 원문이 없다. 앞선 브라우저 자동화는 URL 식별 오류로 중단되어 변경 요청을 보내지 못했다.

| 관측 단계 | 결과 |
|---|---|
| 대상 프로젝트·초기 월 한도 조회 | HTTP 200 두 건. USD 2,000센트, enforcement `inactive` |
| 상향·재조회 | POST와 GET 모두 HTTP 200. 2,001센트, enforcement `inactive` |
| 복원 전 조회·복원·최종 재조회 | GET·POST·GET 모두 HTTP 200. 최종 2,000센트, enforcement `inactive` |

영수증 `CONFIG_ROUND_TRIP_PASS`는 운영 프로젝트의 월 한도 금액을 API로 올리고 다시 조회한 뒤 원래 금액으로 복원했음을 확인한다. 최초 시험은 `enforcing`을 금액 변경의 선행 조건으로 두어 변경 전 중단됐다. 이번 진단은 문서에 열거된 두 상태를 모두 읽되, 대상 프로젝트·USD·월간 단위·정확한 기준 금액을 확인했다. 제품 코드의 강제 적용 검사에는 변경이 없다.

사용자 화면에는 `Limit enforced`가 표시된 반면 API는 세 시점 모두 `inactive`였다. 불일치의 원인은 미확정이다. 실제 모델 호출 0회로 한도 도달 시 요청 차단은 미검증이다. 가입·이용권에 따른 운영 자동 증감과 관리자 UI의 운영 연결도 별도 검증 대상이다. 최종 조회의 OpenAI 요청 ID는 `17eae99c-7805-4338-b158-8c5c0f1c5417`이다.

추가 Render 배포, 운영 DB 변경, 결제 및 Play 변경 0회. `PUBLIC_COST_CLOSURE=false / PRODUCTION_NO_GO`와 기존 HOLD를 유지한다. 이번 변경은 보고서와 현재 상태 두 파일에 한정하며 `npm run workspace:check`를 통과했다.

## 당시 로컬 한도 API 상향·하향 검증

사용자가 최종 목표를 실제 OpenAI 프로젝트 한도 API의 상향·하향 및 재조회로 확인했다. 따라서 모델 호출 없이 한도 API를 시험하는 데 집중했다.

로컬 통합시험에서 처음에는 관리자가 예산을 낮춰도 같은 UTC 월의 최고 한도를 유지해 하향 POST가 생략됐다. 명시적 관리자 감액 시 이 기준을 다시 계산하도록 수정했다. 당월 사용액과 진행 중 예약액, 유효 구매 권리에 필요한 예산은 계속 포함한다. 자동 동기화에서 잔여 권리 감소는 다음 UTC 월에 반영하는 정책을 유지했다.

실제 공급자 시험은 지정 시험 프로젝트에서 월 한도 GET → 상향 POST/GET → 원래 금액으로 하향 POST/GET 순서로 진행한다. 각 GET에서 USD, 월 단위, 변경 금액과 `enforcing`을 대조한다. 예를 들어 기존 시험 한도가 US$0.50이라면 US$1.00으로 올리고 US$0.50으로 복원한다. 임의 운영 프로젝트나 조직 한도는 이 절차의 대상이 아니다. 변경 결과가 불명확하면 현재 값을 먼저 조회한다. [OpenAI 프로젝트 한도 API](https://developers.openai.com/api/reference/typescript/resources/admin/subresources/organization/subresources/projects/subresources/spend_limit)

로컬에는 추론용 키만 확인됐고 관리자 키 연결은 없었다. `OPENAI_COSTS_ADMIN_KEY`의 비밀 연결과 시험 프로젝트 지정을 요청했다. 실제 공급자 한도 변경 0회, 모델 호출 0회. 모델 호출용으로 작성한 초안은 이번 최종 검증 범위에서 보류했다. [OpenAI 관리자 API 권한](https://developers.openai.com/api/docs/guides/admin-apis)

## 완료한 구현

관리자 공간에 서버가 실제 적용한 LIMIT, 자동 계산 필요 예산, 공급자 확인 한도를 분리했다. 무료·구매 잔여/예약 횟수, 예상 비용, 공식 청구 조회 상태와 중단·재개·예산 정책 편집을 연결했다. 적용 대기나 조회 불가를 0원 또는 적용 성공으로 표시하지 않는다.

`ProfileApp`의 실제 계정 컨트롤러를 관리자 공간에 연결했다. 변경 권한 만료 시 기존 Google/이메일 재인증을 사용하며, 재인증 후 과거 변경은 자동 재전송하지 않는다. 비밀번호 입력은 화면 닫기·백그라운드·인증 시작 시 비우며 저장하지 않는다. 계정 전환은 기존 확인창을 무효화한다. 자동 새로고침은 확인창을 취소하지 않지만 서버 revision 충돌은 계속 거부한다.

권한은 서버가 검증한 소유자 UID hash로 부여하며 클라이언트 이메일 문자열로 허용하지 않는다. 실제 `support.dksoft@gmail.com` UID의 운영 연결은 아직 미검증이다. **현재 설치된 v88에 새 화면이 들어갔다고 주장하지 않는다.** Android 빌드·설치는 하지 않았다.

## 검증 결과

| 검증 | 결과 |
|---|---|
| 관리자 화면·클라이언트·프로필·관리자 HTTP·비용 원장·한도 API 회귀 | 10개 파일 **162 PASS / 0 FAIL / 0 제외**, 18.393초 |
| 그중 관리자 화면 | 17 PASS |
| 그중 비용 통제 통합시험 | 6 PASS. 상향 후 하향 복원과 두 값의 재조회 포함 |
| `npm run typecheck` | exit 0 |
| `npm run workspace:check` | PASS, 기준 폴더·후보 브랜치·1.1.9(88)·v82 계보 확인 |
| 변경 diff·민감정보 패턴 검사 | PASS, 실제 키·개인 절대경로 커밋 없음 |

실행 명령:

```text
npm test -- --runInBand --runTestsByPath tests/accounts/adminMonitorUi.test.ts tests/accounts/adminMonitorClient.test.ts tests/accounts/managedAdminCostControl.test.ts tests/accounts/managedAiBudget.test.ts tests/accounts/profileServicesAutoConnect.test.ts tests/accounts/profileBoundary.test.ts tests/accounts/profileUi.test.ts tests/security/adminBudgetRoutes.test.ts tests/security/adminMonitorRoutes.test.ts tests/server/budgetConnections.test.ts
```

새 통합시험은 실제 로컬 HTTP·계정 세션·관리자 controller·SQLite 예산 writer·이용권 원장과 loopback 모의 공급자를 연결한다. Firebase/Publisher/공급자 응답은 합성이며 **실제 OpenAI 청구 검증이 아니다**.

- 비관리자의 조회·재개는 403이며 공급자 변경·생성 수신은 0회다.
- 관리자 한도를 요청 상한보다 낮추면 생성 전송 0회, 이용권 잔여·예약 불변이다. 한도 재적용 후 정상 요청은 1회만 전송된다.
- 진행 중 중단은 새 요청을 거부하고 이미 보낸 요청의 예약·정산을 보존한다. 같은 성공 작업 재조회는 공급자 재전송·중복 차감이 없다.
- 공급자 결과 불명확 시 비용을 0으로 돌리지 않는다. writer 재시작 후에도 HOLD가 유지되며 관리자 재개와 중복 재시도가 거절된다.
- 합성 Publisher의 실제구매 형태 응답은 5회 잔액과 필요 한도를 한 번만 증가시킨다. 무료3회 후 구매1회 차감이 같은 원장에 반영된다. 실제 구매·RTDN 증거로 간주하지 않는다.

이전 넓은 회귀의 오래된 백업 하니스 7건은 공개 캐시 JAR 부재로 실행 불가였으며 이번 좁은 변경에서 다시 실행하지 않았다. 전체 저장소 테스트 PASS로 바꾸지 않는다.

## 이전 소액 모델 시험 준비 기록

이전 승인과 준비는 모델 호출 시험을 대상으로 했다. 이후 사용자가 실제 한도 상향·하향 확인을 우선 요청했다.

앞선 읽기 전용 OpenAI 대시보드 확인에서 활성 프로젝트 `just-speak`, `Default project`와 기존 관리자 키 `select_cost`가 보였다. 프로젝트와 키 원문은 연결하지 않았다.

Render 연결 도구는 두 차례 모두 인증 후 재호출 안내를 반환해 서비스 실제 조회 결과를 얻지 못했다. 운영 상태는 UNKNOWN이다. 이는 자동 승인 검토 거부가 아니며 운영 설정 변경도 아니다.

비개인 시험 입력을 오프라인 Windows 음성 합성으로 새로 만들었다. 개인 녹음·기기·유료 TTS를 사용하지 않았다. 새 파일만 FFmpeg로 M4A 변환했으며 기존 녹음의 길이를 자른 것이 아니다.

| 입력 | bytes | SHA-256 |
|---|---:|---|
| `artifacts/ai-budget-admin-live-inputs-20261115/public-test.wav` | 261,046 | `ad93df1fd6052cd0f76dc6d4b09e2a6f22866f8a07db4a01fae744edf02d24fc` |
| 같은 폴더 `public-test.m4a` | 40,742 | `2b13d54c657db898ea41f54ae30a50d47f4d5aa0b4274e88927b5ff757dda9fc` |

기존 FFmpeg 8.1.1 실행 파일 SHA-256은 `09948d4cdd0650da6ff5a87577469f2a218dc2615ae379f8f734d24c49de0f73`로 고정했다. 다운로드·원본 캐시 변경은 없다.

초기 M4A는 기본 편집 목록을 포함해 기존 검사기가 거부했다. 별도 공개 합성 입력을 편집 목록 없이 인코딩해 기존 구조 검사와 전체 AAC 디코딩을 통과했다. 새 파일은 57,505 bytes, SHA-256 `90fe6fbd0da28076e94ffeb76f4793edb4382b235f6bdc42decd9a9de2598797`, 디코딩 길이 5.944308초다. 한도 API 시험에는 이 자료가 필요하지 않다.

## 보존 및 출시 경계

동결 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` 참조 불변. 기존 AAB·키·Firebase·운영 DB·개인 자료에 쓰지 않았다. Play·Render 배포, 실제 구매, 메일 발송, 기기 조작 0. TASK026/028·Track B HOLD, `PUBLIC_COST_CLOSURE=false / PRODUCTION_NO_GO` 유지.

새 코드·시험 및 위 공개 합성 입력은 후속 검증 증거로 보존한다. 기존 파일 정리·삭제 0. 로컬 통합시험은 자신이 만든 합성 임시 DB만 종료 후 정리한다.
