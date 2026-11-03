# RELEASE-001 — 매일 오픽 87기준 공식출시 P0 안정화·서버 검증

- 작성: ChatGPT / 2026-11-03 KST. 목표 공식 출시 **2026-11-10**(Google 심사/프로덕션 접근이 허용할 경우).
- 상태 **AUDIT_PASS — 출시 준비 조사·합성검증 완료; 제품 공개 NO_GO, 후속 RELEASE-002 READY**.
- 권장 모델/추론 **GPT-6 Astra / Ultra** (현재 Alpha와 소스·서버·계정/정책 릴리스 판단). 간단한 집중 자동 테스트는 GPT-6.1 Sol / High 가능.
- 저장소 guinevere-dk/just-speak, 협업 브랜치 codex/isolated-learning-transfer.
- 기준 분석 [RELEASE-001-BASELINE-20261103](../reports/RELEASE-001-BASELINE-20261103.md). 시작 원격 HEAD가 기록과 달라졌으면 fetch/ff-only·diff를 확인하고 위험한 자동 병합 없이 중단.
- Play 앱 매일 오픽 com.justspeak.app, Alpha 사용자 제공 화면 1.1.8(87) 테스터 제공 완료. 출시 AAB 원본 source 5a22872d21263f33bdcb90e1b5164101fa03e68b.
- 최신 앱 개발 소스 검토 HEAD 60fc2a2fa0d5f570786b7815a43f206efc9de69c, app.json/Gradle/appVersion 1.1.9(88). GitHub 기본 브랜치 p1-ai-quality-spike는 CI workflow 등록용이다. 앱 제품 main으로 혼동 금지.
- TASK-026 Windows native 및 TASK-028 Linux CI **명시 HOLD**. CI R3 및 새 Gradle 빌드는 이번 실행 범위 아님.

## P0 Phase A — Play Console blocker/프로덕션 접근, 최우선

1. 최신 Google Play Console 실제 앱/개발자 계정 상태 **읽기 전용** 조회. 사용자 스크린샷 상 계정 삭제 경고 2026-11-29. 2026-10-31 Google 이메일의 직접 사유는 판매자 지급용 은행 인증 실패 및 11-28 해결 기한, 11-02 Payments 은행 확인 완료 메일도 수신. 인증 이후 **Play Console 문제 상세 상태가 실제 해결됨/검토중/미해결**인지 분명히 구분. 문제가 해소됐다고 가정하거나 새 은행 계좌·결제수단을 자동 추가·수정하지 않는다.
2. 실제 프로덕션 접근(Production 탭·신청/승인), 비공개 테스트 참여12명 이상/연속14일 요건 적용 여부, 현재 스토어 등록정보/데이터 보안/콘텐츠 등급/연령/계정 삭제 링크/개인정보/정책 선언 및 Play 앱 대시보드의 **오류 vs 경고**를 검사. UI 접근 불가 시 정확히 NOT_VERIFIED와 필요한 화면 위치를 기록. 테스트 제공 화면에서 프로덕션 접근까지 자동 추정 금지.
3. 화면에 표시된 DEX 난독화1%는 2027년2월 기한으로 출시는 P2 후보(더 강한 필수 error 있으면 P0로 상향). Android15 edge-to-edge/Android16 resize·orientation은 Play 경고만으로 임의 대규모 코드 변경 금지; Flip5 Android16 실기기에서 치명적 손상 여부로 분류.

## P0 Phase B — 87 vs 최신 앱 실제 변경 범위 및 후보 결정

1. Git tree SHA를 비교: 87 commit 5a22872.. vs 최신 HEAD. 이미 확인한 App.tsx/기존 UI·asset 동일, 버전/결제·삭제·개인정보 고지 차이, Android devLocal guard, 서버23파일·Dev용 도구/문서 변경. **v87 기능 UI를 그대로 기준**으로 한 RELEASE_FREEZE_SOURCE를 보고서에 정의. 최신 서버/Debug CI 파일을 앱에 무비판 병합하지 말 것.
2. 실제 Play 판매 상품(일회성 5/15/30회권 및 월 무료3회, 기존 구독 잔여 정책), Play 결제·환불/restore/미성년 정책이 87의 '구독' 고지와 맞는지 확인. 맞으면 **87 현재 AAB 그대로 승격 후보**, 불일치면 **최소 v88**: 버전3곳, 최신 검증된 법률/유료 횟수 고지/필수 guard 한정으로 신규 Play signer AAB 준비하는 선택안을 제시. 어떤 선택이든 동일 upload signing certificate와 실제 package/versionCode를 확인.
3. 87의 실제 출시 기록은 focused97 PASS, full suite 완료 아님, 실구매/AI/실기기 미검증. 이 점을 재사용 가능한 증거와 이번에 새로 검증할 항목으로 나눈다. 개인 DB·오디오·기존 설치 앱을 재설치/초기화/삭제 금지.
4. P0 집중 오프라인 합성 테스트: Google 로그인/토큰 계정 전환, 로컬 영구 녹음·재시작 복원, 노트 DB migrations/중복 방지, AI 요청 오류·취소·잔여 차감의 멱등성/복구, 구매/환불/RTDN state machine, 만16세 미만 제한·미성년 결제·약관 고지·계정 삭제 접수/증거. 기존 테스트 실행은 재현 가능한 고정 의존성만, 새 도구/다운로드/유료 AI 실행 금지. 실패한 테스트만 최소 수정 후보로 분류하고 실제 소스 수정은 별도 review 후 진행.

## P0 Phase C — 실제 서버 2개와 앱 API 계약/운영 준비

1. Render 귀니비어 workspace tea-dapqba8473hc73bt7u30, account-verification srv-db9j7ndg1s2s738ts8mg: 현재 live commit 4e1b54c6..(10-27 KST), gateway srv-dapr62s9v7es739l8ejg: live commit 2c7e5c970..(10-12 KST). 자동 배포 두 서비스 OFF, 각 1instance/1GB disk. 최신 dev 브랜치의 서버23 changed files는 live와 동일하지 않음. **현재 live API 계약과 Alpha87 호출 계약을 정적으로 비교**하고 필요한 변경만 선정.
2. 연결된 Render에서는 서비스/배포/메트릭/읽기 전용 health 수준만 접근. 11/03 connector 최근 메트릭 instance1 및 HTTP200 일부·메모리 정상 범위 관측, 로그 검색 기능은503로 현재 미확인; 실제 API·health/readiness·오류율·수익 AI성공/구매 성공·고객 상태 PASS로 과장 금지. 비밀·원시 주문·녹음·로그의 개인정보를 출력하거나 Git에 저장하지 말 것.
3. 계정 복원/데이터 백업 및 복구 가능성(독립 snapshot, restore drill), 과금 멱등성/환불/RTDN 처리, Google/Firebase 인증, AI 모델·ASR/응답 가용성·비용 상한, 장애 재시작·data retention/deletion, 공개 health 및 모니터링·실패 알림의 P0 GO 표를 작성. 실제 DB 조회/복원·AI 유료 호출·실거래 생성/환불·Render 재배포/환경변수 변경은 별도 범위 승인 없이는 하지 않는다.
4. 프로젝트의 운영 비밀·실명·토큰·결제 프로필·API key·기존 암호화 DB·사용자 녹음은 공개 Git/artifact/로그에 포함 금지.

## 7일 우선순위 및 출시 GO

- 11/03: 계정 지급 인증 경고 실제 해소·프로덕션 접근·가용 Alpha87 확정 및 위험 레지스터 작성.
- 11/04: 앱87↔88의 최소 diff·판매 고지 일치·오프라인 P0 회귀를 병렬 확인, 87 direct promotion 또는 최소 v88 후보 결정.
- 11/05: Flip5 실기기 사용자 데이터 보존형 QA, 계정·AI/잔여·구매/복원 핵심; Render live API 호환성/복구·비밀·요금 안정성 검토.
- 11/06: P0가 모두 PASS한 후보를 기존 검증된 Play signing 경로로 확정하고 **사용자 승인 후** signed AAB 준비/Play Console 프로덕션 검토 제출(액세스/정책 충족 시). CI R3 필수 아님.
- 11/07~11/10: Google 정책 심사/게시 승인, 필요 시 차단 오류만 최소 대응. 실제 승인·심사 완료 후 사용자 승인/정해진 공개 범위로 공식 출시. Google 심사 시간은 보장하지 않는다.
- P0 GO 기준: developer account 정상, production access 승인, 판매/개인정보 고지 일치, 앱 치명적 오류0, 서버 핵심 API 실제 테스트/결제·AI 범위 승인 확인, DB 보존/백업복구, release signer/manifest 버전 확인, Play 사전 검토 치명적 오류0. 어느 항목이 검증되지 않았는지 구분해 NO_GO/CONDITIONAL로 보고.
- DEX·광범위 폴더블 레이아웃·CI·새 기능 등 일정 방해 P2는 의도적으로 출시 이후로 옮긴다.

## 산출물·중단 경계

- coordination/reports/RELEASE-001-PLAY-GATES.md : 계정 경고·Production status·필수 정책/차단과 실제 화면 증거 또는 정확한 NOT_VERIFIED.
- coordination/reports/RELEASE-001-APP-DELTA.md : 87↔88 Git SHA 증거·문구/상품 불일치·단일 권장 후보 및 minimal patch 목록.
- coordination/reports/RELEASE-001-SERVER-GO.md : 두 Render 서비스의 실제 Live SHA/메트릭/health/backup/API 연계·잔여 P0.
- coordination/reports/RELEASE-001-RESULT.md : 테스트/단계/남은 P0/7일 일정·GO/NO_GO 판단, 실행0/실행 수, 보안/비용/원격 SHA. CURRENT.md를 RELEASE-001 REVIEW로 갱신.
- 사용자에게 보고 후 새로운 Code/서명/Play 공개/Render 배포/실결제/파괴적 작업은 개별 명시 승인 전 금지. 원격 ff-only, 기존 TASK-026/028의 evidence 보존, 기존 승인으로 임의 재개 금지.

**NO_PLAY_PUBLISH / NO_RELEASE_SIGNING / NO_LIVE_DEPLOY / NO_REAL_PURCHASE / TASK-026 HOLD / TASK-028 HOLD.**

## ChatGPT 최종 검토 — 2026-11-03 KST

**RELEASE-001: AUDIT_PASS (조사·앱 비교·테스트 범위 한정). PRODUCTION_GO=false.** 검토 원격 SHA 38f4e6055babda7da5485d199dae71168af066b5. 자세한 실증과 P0 분류 [검토 보고서](../reports/RELEASE-001-CHATGPT-REVIEW.md).
- Play Alpha87 실제 제공/상품+개발자 계정 appeal pending/프로덕션 UI enabled와 서버 live SHA/고지 불일치 독립 점검을 수용. 로그인/구매/AI/DB 실제 종단 검증으로 확대 금지.
- TypeScript PASS/30 suite·535 unique 합성 PASS는 가용한 오프라인 안전성 근거. 운영 결제 신규 RTDN 복구·AI reserve settlement·계정 삭제 이행·독립 DB/키 복원 및 계정 issue는 미해결.
- **앱88 후보 GitHub 브랜치 생성**: `release/minimal-88-20261103` @ `b3acfa1880a4ec2a3344031cb05dca24cdbf7f8f` (Alpha87 소스 부모, Play 승인 없이 6파일만). 아직 빌드·서명·업로드 없음.
- **다음 Task: [RELEASE-002 READY](RELEASE-002.md)** — 최소88 코드/고지·서버 P0 최소 구현 및 합성 테스트. TASK-026/028 계속 HOLD. 최초 운영 서명/배포/실계정 작업은 별도 사전 승인 필요.
