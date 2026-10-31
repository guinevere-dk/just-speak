# TASK-009 — 출시 전 결정과 증거 게이트

2026-10-31 KST. **PRODUCTION_GO=false**. [이번 현장 관찰](TASK-009-LIVE-OBSERVATIONS.md)과 [기존 게이트](TASK-005-RELEASE-GATES.md)를 함께 사용한다. 아래는 승인 요청을 모아 둔 실행 전 검토 자료이며, 이를 작성한 것이 실행 승인이나 법률 판단은 아니다.

## 읽기만으로 줄어든 불확실성

- Alpha 87은 현재 테스터 제공, 86은 비활성. 관리형 게시 유지, 게시되지 않은 변경사항 없음.
- 모든 번들 67개를 대조했으며 최고 versionCode 87. 현재 88 충돌 없음. 미래 업로드 직전 재조회는 필요하다.
- 세 횟수권의 한국 가격 2,900/6,900/11,900원·활성 buy·다중 수량 비허용 일치. 가격 변경 승인 불필요.
- 구독 `verory_monthly_33`의 기본 요금제 `monthly-33` 비활성. 다시 비활성화하는 변경 승인 불필요.
- 위 사실은 설정 메타데이터에 한정한다. 실구매 지급·AI 정산·삭제·운영 복구 게이트는 해결되지 않았다.

## 먼저 결정할 사항

| 우선순위 / 항목 | owner | evidence | safety gate | reversible? | approval needed |
| --- | --- | --- | --- | --- | --- |
| P0 계정 결제 경고 | Play 계정 소유자 | 10-31 Console 자동 알림에 긴급 결제 계정 문제. 세부 화면 미접근 | 원인·판매/정산 영향·해소 여부를 소유자가 확인하고 비식별 결론만 전달. 결제 설정 변경이나 신원/금융정보 제출은 별도 범위 | 원인 불명, 일괄 가역이라고 판단 불가 | 사용자의 직접 확인 필요. Codex의 결제 설정 접근/변경은 이번 승인에 포함 안 됨 |
| P0 Render 현장 기준 | 운영 담당 / 사용자 | MCP 연결에 workspace 한 개, 선택 상태 없음. 현재 service/deploy 미조회 | 기존 `tea-dapqba8473hc73bt7u30` 대상 선택 확인 후 읽기 메타데이터만. env 값·로그·DB·용량 제외 | 조회는 비변경 | workspace 읽기 대상 확인만 필요. 새 OAuth/API키/배포 승인 요청 아님 |
| P0 개인정보 방침 시행일·기존 사용자 고지 | 제품 책임자 + 개인정보/법률 담당 | 로컬 PRIVACY_POLICY_DATE=2026-10-19 유지. 현재 87 제공판과 최신 policy/deletion/AI 안내 소스 차이 | 실제 개정일·기존 사용자 통지/필요 동의·문구를 법률/제품 담당이 확정. 소급 시행일로 자동 승인 금지 | 이미 전달한 고지/동의 이력은 단순 되돌리기 불가 | 정책 문안/시행일/고지 방식 승인 필요. Codex가 날짜·보존기간 변경하지 않음 |
| P0 미성년 구매·잔여분·권리 대응 | 제품 + 법률 + 고객지원 | 16~18세 이용 허락 진술과 유료 구매 동의 구분, 새 유료 구매 제한. 삭제 접수≠완료, 잔여분 자동 환불 아님 | 보호자 동의 준비 전 구매 제한 유지. 미사용 잔액/미종결 거래, 환불·법정 최소 보존·외부 파기 검증, 책임자/응답기한 확정 | 금전·개인자료 처리는 비가역 가능 | 제한을 풀거나 실제 환불/삭제하려면 각각 명시 승인. 청소년 전체 이용을 19세로 제한하는 변경은 아님 |
| P0 승인된 Firebase Android 입력 | 앱 릴리스 + 보안 담당 | TASK-007은 devLocal 인증 OFF로만 검증. 실제 Play 인증 입력 검증 안 함 | 승인된 외부 client config를 기존 wrapper 입력으로 안전하게 공급. Git/채팅 출력 금지, 실제 패키지/서명 대응 검증 | 입력 경로 준비는 가역, credential 노출은 아님 | 기존 안전 공급 경로와 실제 릴리스 빌드에 필요한 사용 승인. 파일 내용 업로드/credential 새 생성 요구 안 함 |
| P0 Play 서명 ARM64 AAB | 앱 릴리스 담당 | 로컬 1.1.9(88), 기존 scripts/buildAndroidPlayBundle.ps1. TASK-008 x86_64 debug APK는 출시 증거 아님 | source SHA 고정, 외부 서명 입력 보호, 기존 wrapper의 출력 격리, package/version/certificate/ARM64/권한/정책 포함 검증. build와 upload와 publish를 구분 | 로컬 빌드 가역, 공개/설치/사용한 코드 재사용 불가 | signed AAB 빌드 승인부터 별도 필요. 업로드·검토 제출·게시 승인 자동 포함 안 됨 |
| P0 독립 백업·복구 및 writer 정지 | 운영 + 보안 담당 | TASK-004 합성 PASS만. 10-25 같은 운영 디스크 백업은 독립 실복구 증거 아님 | 전체 writer fence/drain, 독립 암호화 보존·동일 키 복구·최신 세대/결제/삭제 watermark, 격리 실복원·ACL/native SQLite 검증. 원본 덮어쓰기 금지 | 실제 데이터 복구는 비가역/거래 소실 위험 | 범위·보관·접근자·격리 대상·중단/재개·복구 실패 대응을 명시한 별도 운영 승인 |
| P0 서버 산출물·운영 반영 | 운영 담당 + ChatGPT 검토 | 마지막 알려진 source 6065f6f는 TASK-001~003 전. 현재 provider source 미확인 | 먼저 현재 메타데이터 고정, 이후 승인된 격리 Linux/Node24.22.1/네이티브 의존성·시작/종료 검증. migration과 forward-fix 계획. 구형 binary/DB 단독 롤백 금지 | 코드만 재배포해도 원장 migration은 자동 복구되지 않음 | 별도 배포 계획/점검/실행 승인. 이번 문서 push는 Render deploy 요청 아님 |
| P0 RTDN·라이선스 결제·AI·환불 | 결제/AI 담당 + 운영자 + 테스트 계정 소유자 | Play 상품 설정은 현재 일치, 실제 공급자 E2E 미실행. RTDN 설정은 과거 문서만 | 먼저 RTDN 비민감 설정 분리 조회. 테스트 대상 계정/상품/예산/실데이터 보호/중단 조건 승인, 지급·중복·consume·지연·재시작·ASR/최종·복구·환불Debt 증거 | 결제·AI 비용·환불 외부 이벤트는 완전 가역 아님 | 결제/AI/환불/시험 전송 각각 허용 범위와 비용 한도를 명시. 라이선스 테스트라는 이름만으로 무과금/무영향 가정 금지 |
| P0 실제 삭제 | 개인정보/법률 + 운영 + 지원 | TASK-003 로컬 executor, 외부 증빙 verifier·작업자 중단 장치·법률 검토 미완료 | 잔액·거래 정산, 독립 증빙/법정 분리 보존, 외부 파기·멱등 재개·재지급 차단 검증, 본인 요청과 대상 명확화 | 비가역 | 유료 계정 삭제는 별도 명시 승인 및 미완료 adapter/운영 절차 충족 전 실행 금지 |
| P0 가격·버전 충돌 | 제품/릴리스 담당 | 현재 가격 일치, 전체 최고87, 88 검색0 | 업로드 직전 모든 트랙/번들 재조회; 변동 발견 시 중단·다음 코드/가격 의사결정 별도 | 코드 소비는 되돌리기 불가, 가격 변경은 고객 영향 가능 | 현재 변경 승인 불필요. 88 사용을 예약하거나 업로드 승인했다고 해석 금지 |

RTDN 조회 및 Render 읽기 대상 확인은 위험한 운영 실행과 묶어 포괄 승인받지 않는다. 외부 증빙·삭제 adapter가 미구현인 상태에서 ‘운영자가 승인했다’는 사실만으로 안전성 게이트를 생략할 수도 없다.

## 로컬 계보 대조

- app.json, Android defaultConfig, src/config/appVersion.ts는 `com.justspeak.app` / 1.1.9 / 88과 일치. package.json의 1.0.0은 프로젝트 package 메타데이터이며 설치 버전 기준으로 사용하지 않는다.
- src/commerce/billing/creditPacks.ts의 세 상품/가격은 이번 제공자 관찰과 일치. native PlayBillingModule은 buy만 허용하고, server/billing/creditPackService.ts는 quantity=1 및 rent/preorder/offer 배제를 검사한다.
- src/config/aiModels.ts는 gpt-transcribe / gpt-5.6-terra, prompt p5-09d-i-ae62f22. 87 소스 이후 해당 모델/상품 카탈로그 파일 변경 없음. 실제 API 가용성·단가 확인이 아니다.
- 87 소스 `5a22872d21263f33bdcb90e1b5164101fa03e68b`와 비교해 privacyPolicy/accountDeletion/aiDataDisclosure는 변경됨. AI_DATA_DISCLOSURE_VERSION=5이고 PRIVACY_POLICY_DATE=2026-10-19는 유지된다. 새 문구가 현재 제공 중인 87에 포함됐다고 주장하지 않는다.
- runtime의 subscription sales 활성은 명시적 환경값에 달려 있다. 소스 검사와 Play 구독 비활성으로 **현재 Render 환경값**을 추정하지 않는다. 환경값은 이번에 읽지 않았다.
- P1: src/server/costPricing.ts snapshot 적용 종료는 2026-10-12. 현재 비용 추정을 실청구 감시로 사용하지 않는다. 단가·예산·관측 정책 갱신은 별도 작업이다.

TASK-001~008의 최종 ChatGPT 판정은 모두 해당 로컬/합성/격리 QA 범위에 한정됨을 재확인했다. 전체 테스트를 새로 더 돌리는 것으로 위 사람·현장 증거를 대체할 수 없다.
