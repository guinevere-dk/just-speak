## Node 인증서 보안 패치 — 2026-10-27

현재 계정·코칭 서버만 환경변수 `NODE_VERSION=24.22.1`로 merge 갱신했다. 사용자 승인 범위의 런타임 패치이며 고정 배포 커밋4e1b54c·원본6065f6f·artifact e0e6de0 및 기존 명령/디스크/자동배포Off/인증·과금 설정을 보존한다. 저장 시 시작한 dep-dbfu8uh42hec73d11e2g가08:39:15KST Live. 배포 로그에서 Node24.22.1·artifact_runtime_ok·ai-approved listener, 실제 health/readiness200을 확인했다. 실제 AI·구매 호출은 하지 않았다.

로컬의 account-verification render.yaml/.env.example/README, 공유 gateway .node-version/render.yaml 및 기존 gatewayDeployment 검사 기대값을24.22.1로 맞췄다. 현재 서버 배포 브랜치에는 새 payload를 게시하지 않았다. TypeScript·기존 배포/SQLite/재시작6검사 PASS, Expo Doctor 기존19/21. 구형 게이트웨이·PC cloudflared 업데이트와 신규 운영 DB 백업은 이번 적용에 포함하지 않았다. [검증·배포 기록](releases/node-security-20261027.json)을 따른다.

후속 승인된 Render Google 로그인으로 Web Shell에 접근해21:16:32KST 기존 운영 인스턴스7jwb2/Node v24.22.1의 기본 fetch·node:https를 별도 프로세스에서 실행했다. 권고 인증서2개는 각 경로에서 모두 CERT_REVOKED, Google Firebase 공개 서명키 정상 인증서는 두 경로200으로6검사 PASS다. TLS 검증 비활성=false, 추가CA 없음. 실제 인증된 앱 요청·유료 AI·구매 호출과는 구분한다. 연결된 Flip5의 구형versionCode43은 메타데이터만 확인했다. 이후 사용자가 폴드8에서 대신 로그인·코칭 잔여횟수 모두 정상을 확인했다. 이는 사용자 보고에 따른 실기기 확인 완료이며 폴드8의 설치 버전이나 화면을 에이전트가 직접 검증한 것은 아니다.

## 답변노트 상단 위치·높이와 Alpha87 — 2026-10-26

주제별 폴더에서도 정렬 버튼의 공간을 유지하고 투명 처리·터치 차단·접근성 제외로 제목 행 높이를 최근 모드와 같게 맞췄다. 전환 버튼과 검색은 기본48dp 부모 안의 배경을 위아래4dp씩 넣어40dp로 표시한다. 전환 버튼·입력·지우기는 세로 hitSlop으로 조작 영역을 확보하며 글자 크기·큰 글자의 자연스러운 높이 증가·검색어 유무의 행 높이를 유지한다.

버전1.1.8(87), 소스 `5a22872d21263f33bdcb90e1b5164101fa03e68b`를 기존 설정으로 빌드해 Alpha release14에 저장·검토 전송했다. 07:54 KST 기준 자동 빠른 검사 중이며 승인 후 관리형 게시의 최종 게시가 남는다. TypeScript·관련8묶음97검사 PASS. 전체 검사 두 번은 최종 집계 없이 종료해 전체 통과로 기록하지 않았다. 상태·제약·빌드 해시는 [87 출시 기록](releases/1.1.8-87.json)을 따른다. 기존86은10월26일06:58 테스터 제공을 후속 읽기로 확인했다.

## 말하기·답변노트 한 줄 UI와 비공개 Alpha85 — 2026-10-25

`QuestionMetadata`의 선택적 제목을 기존 주제·유형 행에 넣고 일반 배율은 한 줄 말줄임표, 130% 이상은 펼친 제목으로 표시한다. `PracticeGoalLabel`의 compact 모드는 말하기에서만 반·시간·문장 수·짧은 설명을 같은 행에 배치하며 넘치면 줄바꿈한다. 답변노트는 최근/주제별과 검색을 한 행에 두고 큰 글자에서는 세로로 배치한다. 정렬·검색 지우기·주제 복귀와 48dp 조작 영역을 유지한다.

앱 소스 `bfe02e11666e43c5ca028d07abcff54cf931fd59`, 버전1.1.6(85)를 기존 서명·ARM64로 빌드·검증해 Alpha release12에 업로드하고 검토 전송 접수를 확인했다. 19:07 KST 기준 Google 자동 빠른 검사 중이며 승인·테스터 제공 완료는 아니다. 관리형 게시 유지로 승인 후 최종 게시가 남는다. 기존 Alpha82 게시 준비 항목과 내부84는 유지했다. 전체239묶음2,622 PASS/온라인2 skip 후 버전 관련8묶음97 PASS·TypeScript PASS. 상세 상태는 [출시 기록](releases/1.1.6-85.json)과 STATUS를 따른다.

## 횟수권 화면 내부 테스트 1.1.4(83) 출시 완료 — 2026-10-25

사용자 요청으로 횟수권 소스와 버전 83을 `59e7b6f0b33ac4c5da6924438039783bc508dd39`에 커밋하고 기존 `codex/isolated-learning-transfer`에 푸시했다. 로컬 서명 AAB를 Play 내부 테스트 release52에 업로드하고 출시명·한국어 노트를 저장한 뒤 ‘저장 및 출시’와 확인 대화상자를 완료했다. Console의 최신 출시가 ‘매일 오픽 1.1.4 (83) AI 코칭 횟수권 화면’, 상태가 **내부 테스터에게 제공됨**, 게시일이 10월25일 오후4:39로 표시된다. 실제 Flip5 업데이트 완료는 아직 확인하지 않았다. 기존 내부 테스터·Alpha 82·관리형 게시·별도 게시 항목은 변경하지 않았다.

AAB SHA256은 `fc0ca05f1bdddda0466c28e12ee3f04d1a6af6a8b008835e5ece6cea01002c10`이며 26,416,223바이트다. 기준 폴더의 커밋 소스 467파일을 동결했고 실제 번들 소스 246개·새 INAPP 네이티브 메서드·기존 서명·권한·아이콘25개·ARM64 유지·개인 파일 미포함을 검증했다. 새 버전/서명/인증 관련6묶음59 PASS와 TypeScript PASS, 앞선 횟수권 전체238묶음2,613 PASS·온라인2 skip·0 FAIL을 근거로 한다. Play 지원 기기 감소0건·기존과 같은 가독화 파일 비차단 안내1건이다.

이번 내부판은 횟수권 화면·기본 동작 확인용이다. 실제 구매·구매 잔액 차감은 Play 상품3종 등록과 서버 모드 전환 후 검증한다. 상품 등록·판매 활성화·서버 배포·실결제·유료 AI·개인 기기 설치/삭제/재설치를 수행하지 않았다. 출시 정보는 [1.1.4(83) 기록](releases/1.1.4-83.json), 근거는 `artifacts/credit-packs-release-20261025/{play-result.json,build-verification.json,release-tests.json,play-internal-83-published.png}`을 따른다. 아래 준비/미배포 기록의 앱 등록 상태는 이 완료 기록으로 갱신한다.

## 횟수권 내부 테스트 83 준비 — 2026-10-25

사용자가 커밋·푸시와 내부 테스트 등록을 요청했다. Console 최신 App Bundle 82·내부 제공 79를 읽기 전용으로 확인하고 1.1.4(83)으로 버전 세 곳을 일치시킨다. 검증된 횟수권 소스를 기존 서명·Firebase 클라이언트·ARM64·계정/AI/Billing 빌드 설정으로 묶는다. 실제 상품 등록·판매 활성화·서버 전환은 이번 내부 앱 등록과 별도이며, 새 화면과 기본 동작을 먼저 확인하는 후보판이다. 기존 Alpha 82·테스터·관리형 게시를 변경하지 않는다. 진행/완료 근거는 `artifacts/credit-packs-release-20261025`와 후속 완료 항목을 따른다.

## 횟수권 지급·사용 원장과 결제 연결 — 2026-10-25 (로컬 검증 완료)

신규 `creditPacks.ts` 카탈로그와 세 상품의 KRW 가격 확인, `CreditPackClient`/Android INAPP 조회·구매, 계정/세션/조건 선택에 묶인 일회용 구매 검토, 전용 결제 화면을 연결했다. 구독 구현은 과거 호환 검사용으로 남겼고 앱 기본 `ProfileApp`은 credit-packs 모드를 사용한다. 구형 서버가 새 카탈로그를 반환하지 않으면 구매는 열리지 않는다.

`SqliteCreditPackLedger`는 기존 DB를 변경하지 않는 별도 파일이다. 구매 지급·암호화된 토큰·조건 기록·소모 재시도를 원자적으로 저장하고 Publisher 검증 후 consume한다. 무료 이력은 최초 한 번 복사하고 과거 유료 구독은 검토 대상으로 닫는다. 최종 결과 저장과 작업 ID/결과 ID 제약에 따라 차감을 확정하며 불확실한 타임아웃은 중복 실행 없이 임시 확보 상태로 복구한다. RTDN·최근 30일 회수 조회·tombstone·사용 후 환불분 조정, 잔액 없는 계정의 무료 월 갱신 복귀를 검사했다. 서버 모드와 판매 활성화는 별도 명시 설정이며 이번에 운영 설정을 변경하지 않았다.

최종 전체 238묶음/2,613 PASS·온라인 2 skip·0 FAIL, TypeScript·Kotlin 결제 모듈·서버 생성/런타임 검사 PASS. Expo Doctor는 기존 19/21·패치 권장 3개다. 실제 Play 상품·실결제·유료 AI·기기 재설치·배포 검증을 의미하지 않는다. [전환 문서](VERORY_CREDIT_PACKS_2026-10-25.md)와 `artifacts/credit-packs-20261025/{summary.json,source-freeze.json,verified-final-tests.json}`에 적용 정책과 검증 범위를 기록했다.

## 보관 산출물 실제 삭제 — 2026-10-25

사용자가 오래된 산출물 삭제를 승인했다. 동일 작업 폴더 안의 보관된 artifacts·generated·node_modules-before만 대상으로 정규 절대 경로를 검사했다. 현재 제품 소스와9ffb710의 Git 차이0, 복구 ZIP SHA256, 최신82 AAB SHA256 및 필요한 Git 객체의 누락0을 확인한 뒤 삭제 목록을 생성했다. PowerShell의 개별 LiteralPath 삭제를 사용하고 재귀 삭제/링크 순회를 피했다. DB·음성·외부 입력·복구 번들과 진행 중 초안은 보존했다.

95,566개 파일,10,687,191,548바이트를 삭제했다. 기존 산출물의 전체 사본은 더 이상 유지하지 않는다. 재사용 테스트 입력은 활성 artifacts에서 보존됐으며 관련2묶음106검사 PASS다. 실행 코드·버전·의존성 잠금 파일·배포 변경은 없고 최종 검증은 deletion-result.json/deletion-verification.json을 따른다.

## 단일 작업 폴더와 v82 소스 통합 — 2026-10-25

현재 루트를 v82 문서 포함 075d7bb 기준 `codex/isolated-learning-transfer`로 전환했다. 기존 d647e04의 미커밋·신규 변경 100파일을 로컬 archive/workspace-before-v82-20261025의 4a9e878에 보존하고 779파일 ZIP·독립 Git 번들을 검증했다. 9ffb710·075d7bb·cef148a·보존 커밋의 객체 5,583개에 누락이 없으며 현재 Git의 외부 alternates/shallow 의존성은 없다. 과거 candidate는 외부 Git object 저장소와 node_modules junction에 의존했지만 통합 루트는 독립돼 있다.

src·Android·assets·App·app.json·deploy·package-lock은 v82와 동일한 Git 내용이다. 원래 루트의 문제은행은 이미 v82에 포함돼 있어 재적용하지 않았다. 기존 TypeScript 산출물 제외와 Jest roots/cache 설정을 최신 Jest의 PNG mapper와 결합했다. `.workspace-archive`, 원격 첨부, native 캐시와 local.properties를 Git에서 제외했다. `scripts/checkWorkspace.cjs`는 현재 경로, v82 ancestry, 계정·결제·관리자 소스 존재와 세 곳의 버전 일치를 읽기 전용 검사한다.

129개 오래된 산출물/생성물 경로는 동일 볼륨 rename으로 보관했고 junction을 순회하거나 재귀 삭제하지 않았다. Git 추적 artifacts 및 실제 테스트 입력은 남겼다. 이전 Codex 폴더의 AGENTS 원문을 백업한 뒤 보관 위치 안내를 추가했다. 외부 서명·서비스 입력은 Git만으로 복구되지 않으므로 삭제하지 않았다. 의존성은 손상된 오프라인 npm 캐시 설치를 중단한 뒤, 잠금 패키지 구성이 같은 기존 배포 폴더에서 링크를 제외한 실제 파일을 복사했다. npm lock·버전 변화 없이 Node 모듈과 메모리 SQLite를 검증했다.

최종 TypeScript 및 전체 Jest 235묶음/2,564 PASS/온라인2 skip/0 FAIL. Expo Doctor19/21·기존 패치권장3건 유지. 서버 account-verification 패키지 생성·runtime check 통과. 검증 자료는 `artifacts/workspace-consolidation-20261025`의 source-audit.json·verified-full-tests.json·server-comparison.json·cleanup-result.json을 따른다. 새 배포/AI 호출/개인 자료 변경은 없다. 복구 및 외부 입력 설명은 [WORKSPACE.md](WORKSPACE.md)에 있다.

## 문제은행 503문항 서버 배포·Alpha 82 검토 전송 접수 — 2026-10-25

사용자가 Chrome을 재시작한 뒤 연결이 복구됐다. 확인된 귀니비어's workspace의 기존 just-speak-account-verification에 cef148a479f044328eb87596509ff4dd36461867을 배포했다. Build Command의 커밋 고정값만 갱신하고 기존 시작 명령·자동 배포 Off·인스턴스·1GB 디스크·환경변수는 유지했다. 배포 dep-dbep759srm7s73cstq20은 14:29:37 KST Live이며 artifact_runtime_ok/Node 24.21.0/원본 9ffb710, 실제 /health 200·/readiness 200을 확인했다. 유료 AI 요청은 하지 않았다.

검증된 매일 오픽 1.1.3(82) AAB를 기존 비공개 테스트 Alpha release11에 업로드하고 출시명·한국어 노트를 저장한 뒤 변경사항 1개 검토 전송을 확정했다. 게시 개요의 ‘검토 중인 변경사항’에 82가 표시된다. 현재 Google 빠른 자동 검사 실행 중이며 검사가 성공하면 심사로 전송되는 상태다. Google 심사 시작·승인·테스터 제공 완료는 아직 확인하지 않았다. 기존 관리형 게시·다른 게시 준비 항목·내부 트랙·국가·테스터는 유지했다. 지원 기기 감소 0건, 기존과 같은 가독화 파일 비차단 안내 1건이다.

일반 503문항·404과제·50주제·67출처를 포함한다. 후기 기반 독립 작성 303문항과 기존 앱 작성 200문항이며 공식 기출 원문 검증 수는 0이다. 별도 서베이 전용 146문항은 유지한다. 전체 검증 235개 파일/2564 PASS/2 skip/0 FAIL, 실제 소스 TypeScript PASS. 실행 소스 9ffb710·검증 기록 296fded를 푸시했고 서명 빌드 SHA256은 8c6db81a43c8725998179561e3648b653c1147add67579773abc12cc7534a600이다.

아래 브라우저 연결 실패/서버·Play 미배포 기록은 위의 실제 완료 범위로 갱신한다. 다음 작업은 Google 검사·심사 결과 확인 후 82만 게시하는 것이다. 증거: 대화 작업공간 artifacts/question-bank-deploy-20261025/{server-release-result.json,server-public-checks.json,render-live.jpg,play-result.json,play-review-submitted.jpg,validation-summary.json}.

## 문제은행 최신 배포 소스 통합 — 2026-10-25

reported 팩·출처·50주제·기존 힌트에 303개 후기를 추가했다. 기존 서베이 힌트 resolver와 계정·녹음·진행 흐름을 유지하고 Home 및 실제 InitialStoryScreen에 QuestionMetadata를 연결했다. 구형 RecallSpeakingScreen에도 표시 helper를 추가했으나 현재 AppMain에서 사용하지 않아 해당 구형 화면과 helper는 AAB에 포함되지 않는다. recallQuestionMetadata는 저장된 ID·버전·영문이 정적 PRACTICE_CATALOG와 모두 일치해야 표시하며 DB 조회를 추가하지 않는다.

reportedSurveyQuestions의 명시적 활동 매핑으로 같은 free_time/exercise 주제만으로 미선택 종목이 섞이지 않게 한다. 기존 서베이 답변과 DB 스키마는 유지한다. 신규 303개 전체의 서버 parseBetaRequest 수락과 위조 본문 거절을 외부 API 없이 검사했다. 과거 확장 검사는 고정된 당시 200문항 fixture를 기준으로 검증한다. 최종 전체 235개 테스트 파일 / 2564 PASS / 2 skip / 0 FAIL, TypeScript PASS다.

앱 1.1.3/code82 실행 소스 9ffb710과 서버 cef148a는 푸시했고 서명 AAB를 검증했다. Render 기존 커밋 pin 변경 및 Play 업로드는 브라우저 URL 안전 확인 중단으로 대기 중이다. 정확한 후속 절차와 증거는 STATUS 및 대화 작업공간 artifacts/question-bank-deploy-20261025/HANDOFF.md를 따른다.

## 비공개 테스트81 사용자 직접 게시 완료 확인 — 2026-10-24

사용자가 “내가 게시함”이라고 직접 완료를 알렸다. 이번 반 이름·프로필 오른쪽 정렬 수정은 매일 오픽1.1.2(81), 비공개 테스트 Alpha의 release10으로 기록한다. 에이전트는81 AAB 업로드 수락·출시명/한국어 노트·출시 저장을 Play Console에서 확인했다. 이후 브라우저의 현재 URL 안전 확인 실패로 제어가 중단돼 검토 전송/게시는 에이전트가 완료하지 않았고, 마지막 게시 완료는 사용자 직접 확인을 근거로 기록한다. Google 승인 또는 테스터 제공 화면을 게시 후 독립적으로 재확인했다고 주장하지 않는다.

빌드 소스06329a7d3854d1042f9288f40c4978a5b343ce91, AAB SHA256 28b079699b16388f87e3401ccd2b8cae27a755871c50abdfb5464599d3a322e1다.227개 번들 소스 일치·전체 반 이름/오른쪽 정렬 포함·기존 서명/권한/아이콘25개/ARM64 유지·개인 파일 포함0건을 검증했다. 관련 화면/선택 검사60 PASS·Android 합성 평가20항목·버전/업데이트/인증 빌드 경계55 PASS·소스 TypeScript PASS다. Console 지원 기기 감소0건·기존과 같은 가독화 파일 비차단 경고1건이다. 서버·배포 대상/국가/테스터·관리형 게시·중요 업데이트 정책은 변경하지 않았다. 추가 업로드나 게시 재시도는 하지 않았다.

근거: 대화 작업공간 artifacts/practice-class-release-20261024/{play-result.json,build-verification.json,source-freeze.json,release-tests.json,typecheck.log}. 아래 미배포 기록은 이 사용자 직접 완료 확인으로 갱신한다.

## 프로필 반 이름과 행 정렬 — 2026-10-24 (미배포)

PracticeClassPicker의 작은 카드 표시는 PRACTICE_CLASSES의 저장된 name을 사용한다. 고정27×35 면 대신 최소64×38과 텍스트 여백을 사용해 전체 이름과 시스템 글자 배율을 수용한다. 버튼은 최소76×52·flexShrink0·marginLeft:auto로 배치한다. ProfileAccountSection의 이메일/버튼 행은 가로 줄바꿈을 제거하고 이메일에 flex1/minWidth0를 적용해 긴 메일만 줄바꿈한다. 기존 모달·저장·목표 컨텍스트와 ID는 유지한다. 검증 범위와 실제 소스 기반 합성 Android 캡처는 STATUS.md의 같은 날짜 항목을 따른다.

## 비공개 테스트80 업로드·심사 제출 완료 — 2026-10-24

사용자가 직접 배포 재시도를 요청해 Chrome의 정식 Play Console 연결을 복구하고 기존 비공개 테스트 Alpha에 매일 오픽1.1.1(80) 단어카드 화면 개선(release9)을 업로드·저장·검토 전송했다.80은 중복 없이 수락됐고 지원 기기 감소0건, 기존과 같은 가독화 파일 비차단 경고1건이다. 현재 게시 개요의 검토 중인 변경사항에80이 표시되며 Google 빠른 검사 성공 후 심사로 전송되는 단계다. **승인 또는 테스터 제공 완료를 뜻하지 않는다.** 기존 관리형 게시·별도로 게시 준비된79·내부 트랙·테스터·국가·서버·중요 업데이트 정책은 변경하지 않았다.

앱 소스5ff41eb574f4973c013720c8855758a81018a1ef를 커밋·push했고 로컬 서명 AAB SHA256은28182fff50dadaad783f87c6308b8098b72f4dcf5b060da4f3ec88b1707c756c다. 최신 카드 포함227개 번들 소스·기존 업로드 서명·권한·아이콘25개·ARM64 구성이 이전79와 일치한다. 관련8묶음68 PASS, 실제 소스 TypeScript PASS, Expo 의존성 오프라인 PASS다. Windows 경로 길이 제한은 기존 짧은 네이티브 빌드 경로 옵션으로 해결했고 최종 배포 아키텍처는79와 같은 ARM64로 검증했다. 클라우드 빌드·새 자원·유료AI·개인자료 변경·에뮬레이터 추가 실행은 없다.

근거: 대화 작업공간 artifacts/vocabulary-release-20261024/{play-result.json,play-review-submitted.jpg,play-review-submitted-dom.txt,build-verification.json,tests.json,push-result.json}. 아래 업로드 미완료 기록은 이 결과로 대체한다.

## 단어카드 축소·비공개 테스트80 준비 — 2026-10-24

사용자가 축소 화면을 승인하고 커밋·push·비공개 테스트 업로드를 요청했다. 카드 면을2:1·최대높이220dp/최대너비440dp로 줄이고 표현20·예문15를 적용했다.360×780dp/글자100%의 실제 Android 전용 합성 평가에서 최신 화면2개 소스 해시 일치와 문제/정답/평가 버튼 표시를 확인했고 에뮬레이터·Metro를 종료했다. 앞선 미시각검증 기록은 이 캡처 범위에 한해 갱신한다. 근거: 대화 작업공간 artifacts/vocabulary-screenshots-20261024/{capture-result.json,01-question.png,02-answer.png}.

기존 앱 설정·업로드 서명·인증/결제 설정을 보존해1.1.1(80) 로컬 AAB를 준비한다. Play Console 접속 및80 중복 확인·비공개 트랙 업로드/심사 제출은 아직 미완료다. 내부79 및 서버 배포를 변경하지 않는다. 배포 근거와 최종 상태는 artifacts/vocabulary-release-20261024에 기록한다.

## 단어카드 가로 직사각형·높이 축소 — 2026-10-24 (미배포)

사용자 요청으로 화면 높이를 채우던 카드 면을 축소한 뒤, 추가 요청에 따라3:2→2:1로 다시 줄였다(같은 너비에서 높이 추가25% 축소). 최종 최대높이220dp/최대너비440dp, 표현 기본20·예문15이며 위아래 여백과 모서리 접힘도 줄였다. 작은 화면에서는 가용 높이 안으로 줄고 평가 영역을 확보한다. 시스템 글자 배율과 최소18/14, 긴 본문 예외 스크롤·다음 문제 맨위 복귀·위로 넘김·누적 평가를 유지한다.

검증: 최종 기존 단어장3묶음/23 PASS, 생성물 제외 실제 앱·테스트·스크립트 TypeScript PASS. 전체 검사·에뮬레이터 시각 재확인은 수행하지 않았고 기기를 새로 실행하지 않았다. DB/서버/의존성/앱 버전/빌드·배포 변경 없음. 근거: 대화 작업공간 artifacts/vocabulary-slim-20261024/{changes.json,tests.json,typecheck.log}; 첫 축소 기록은 vocabulary-landscape-20261024를 따른다.

## 내부79 서베이 서버 수정 배포 완료 — 2026-10-23

사용자가 귀니비어's workspace 사용을 확인해 기존 just-speak-account-verification(srv-db9j7ndg1s2s738ts8mg)에 준비된 d7236a051580eb412d1fec527070115978904ce3를 push·배포했다. Build Command의 커밋 고정값만3ac9411→d7236a0으로 변경했으며 AutoDeploy Off·기존 인스턴스/디스크·비밀값·중요 업데이트 기준78/notifyAll=true를 유지했다. Render dep-dbdaklt9fdbs73af1itg가09:29:46 KST Live이고 실제 배포 로그의 artifact_runtime_ok/Node24.21.0/원본cc5331c와 /health200·/readiness200·공개 업데이트 정책200을 확인했다.

서버는 일반200문항과 서베이150문항을 포함한 PRACTICE_CATALOG를 질문 정체성 검증에 사용하고 당시 연습 목표도 처리한다. 실제 생성된350개 질문 파싱·변조 차단과 패키지 무결성은 오프라인 검증을 따르며, 이번 배포 확인을 위해 실제 유료 AI를 호출하지 않았다. 내부테스트1.1.0(79)은 사용자가 출시했고 이미 테스터에게 제공 중이다. 아래의 서버 작업공간 확인/배포 대기 기록은 이 완료 기록으로 대체한다. Alpha·추가 앱 빌드·새 자원·개인 기기/DB/녹음 초기화는 없다. 증거: 대화 작업공간 artifacts/final-review-20261023/{server-release-result.json,server-public-checks.json,server-live.png,validation-summary.json}.

## 내부79 사용자 직접 출시 확인 — 2026-10-23

사용자가 직접 출시를 완료했고 Play Console 내부 트랙 release51에서 매일 오픽1.1.0(79)이 내부 테스터에게 제공됨(게시일10월23일오전8:58)으로 확인됐다. 앱 출시 상태는 아래 초안 기록을 대체한다. 서베이 gateway 수정본d7236a0은 아직 서버 배포 전이며 Render 작업공간 사용자 확인 대기는 유지한다. 검증 요약의 play.published=true와 internal-release.png에 반영했다.

## 네 기능 종합 검증·내부79 출시 준비 — 2026-10-23 (서버 작업공간 확인 대기)

난이도·서베이·단어장·힌트를 통합한 실제 개발 원본을 동결해 검증했다. 전체228개 테스트 파일을 8개씩 독립 프로세스로 실행했고, 검증 사본에 빠진 기존 평가 JSON을 복사한 뒤 관련4묶음과 서버/버전 변경 영향 검사를 교체 집계했다. 새 서베이 gateway 검사를 포함해229묶음2539 PASS/기존 온라인2 skip/0 FAIL이며 중복 합산이나 단일 전체 실행 성공으로 주장하지 않는다. 최종 TypeScript PASS, Expo check 오프라인 PASS, Doctor20/21의 기존 native/app.json 동기화 안내 유지다.

읽기 전용 JustSpeakQa07D/com.justspeak.app.dev에서 실제 Android UI를 조작했다. 네 반 순환·취소·저장·말하기 목표 반영, 힌트 Back, 서베이6단계·12개 적용·재시작 초안 복원·설정 진입, 단어카드 뒤집기·정답 평가·다음 카드와360/600dp·320dp/글자180%를 점검했다. 큰 글씨 검색 키보드/하단 복원과 단어장 설정·한글 우선 평가도 통과했다. 실제106,594ms/1,334,461bytes 녹음을 files/Audio에 저장하고 당시 초급반90초/8문장 목표 스냅샷과 함께 보존했다.90초 강제 종료 없이 안내만 표시, 일시정지 중 힌트, 프로세스 재시작 후 네이티브 재생 시계 증가를 확인했다. SQLite에는 반2·복습평가2행(쉽네1/어렵네1)·서베이 적용/초안이 유지되고 기존 연습 집계도 유지된다. DEV 도구 높이만 검증 사본에서 임시 축소 후 원본 해시로 복원했다. 초기 driver의 Activity 재생성/타이머 덤프 지연은 성공 근거에서 제외하고 복구 후 결과를 따로 보존했다.

통합 점검 중 서버가 일반 QUESTION_CATALOG만 허용해 서베이 질문을 INVALID_REQUEST로 거절하는 결함을 수정했다. PRACTICE_CATALOG를 검증하도록 하고 패키저 allowlist를 확장했다. 실제 생성한 서버 JS에서 일반/서베이 전체350문항의 경계 파싱과 변조 차단 회귀, 패키지 무결성/SQLite 런타임 검사를 통과했다. 실제 AI 호출/과금은0이다.

앱 소스cc5331ce7abf3fcd9db517583befbaaf2462d138를 codex/isolated-learning-transfer에 커밋·push했다. 로컬 서명1.1.0(79) AAB SHA256은dd08cce2d709fef20dd61978a5f40a1b9e960e4da6482d6f3e1e1e75c87281bc이며 실제 앱 소스227개·아이콘30개·기존 업로드 서명·권한 유지·개인 자료 제외를 검증했다. Play 내부 release51에 업로드/초안 저장했고 최종 검토에는 가독화 파일 관련 비차단 경고1건, 지원 기기 감소0건이다. **아직 저장 및 출시를 실행하지 않아 내부 테스터 제공 버전은78이다.** 서버 배포 브랜치의 수정본d7236a051580eb412d1fec527070115978904ce3는 로컬 준비만 했고 push/배포하지 않았다. Render 도구가 미선택 작업공간의 사용자 확인을 요구해 귀니비어's workspace 확인 질문이 대기 중이다. 확인 후 기존 서버 수정 배포/health/readiness 확인을 먼저 완료하고79 내부 출시를 진행한다. Alpha·중요 업데이트 정책·새 자원·클라우드 빌드·개인 기기/자료는 변경하지 않았다. 실계정 로그인·유료 AI 품질·실기기/iOS는 검증하지 않았다.

근거: `C:/Users/Guiny/Documents/ChatGPT/just-speak/artifacts/final-review-20261023/validation-summary.json`, `verified-tests.json`, `candidate-verification.json`, `native-persistence.json`, Android 캡처 및 `play-draft-review.png`.

## 서베이 실제 Android 시각 검증 — 2026-10-23 (미배포)

- 읽기 전용 `JustSpeakQa07D` / `com.justspeak.app.dev`에서 실제 최신 소스를 실행해 360dp·100%, 600dp·100%, 320dp·180%, 320dp·100%를 직접 조작·캡처했다. 프로필/설정 진입, 전체 6단계, 다열 재배치, 검색, 초안 프로세스 재시작 복원, 적용/11개 미완성 차단을 확인했다.
- 320dp·180%에서 키보드가 본문을 가리는 문제를 발견해 `SurveyScreen`의 키보드 표시 중 반복 진행 안내/고정 하단을 접고, 해제 시 복원하도록 수정했다. 검색 완료 키 동작과 긴 선택지 균형 줄바꿈, 회귀 테스트를 추가했다.
- 네이티브 증거 검사 14개 + 실제 재시작 복원 통과, 실제 원본 `tsc --noEmit` 통과, 관련 2개 파일 18개 테스트 통과. 전체 회귀/Expo 검사 결과는 이전 구현 검증과 구분한다.
- 기본 배경 목록의 긴 스크롤, 큰 글씨에서 반복 그룹명/긴 적용 안내로 보이는 선택지가 적은 점, 한글 어절 중간 줄바꿈은 개선 후보로 남긴다. 실제 로그인/첫 완료 피드백 유도/iOS/실기기/네이티브 디스크 실패 화면은 이번 범위 밖이다.
- 반응형 QA 동안 DEV 도구 목록만 임시 축소했으며 원본 SHA256을 검증해 복원했다. QA AVD와 로컬 Metro는 종료했다. 개인 휴대폰, 실제 사용자 DB/음성, 외부 AI/배포는 사용하지 않았다.
- 평가·캡처: `C:/Users/Guiny/Documents/ChatGPT/just-speak/artifacts/survey-emulator-20261023/evaluation-report.md`, `validation-summary.json`.


## 내 오픽 서베이 — 2026-10-22 (구현, 미배포)

사용자가 승인한 인터넷 정리본 기준 배경 4영역·관심 활동 69개를 추가했다. 설정의 연습 주제를 내 오픽 서베이로 교체하고, 내 정보 탭에 시작/이어서 작성/수정 바로가기를 둔다. 기본 배경→여가→취미→운동→휴가·출장→최종 확인의 6단계를 사용한다. 선택 칩은 실제 컨테이너 너비·글자 배율에 따라 여러 개씩 자동 줄바꿈하며 긴 문구를 생략하지 않는다. 기본 배경은 라디오 목록, 긴 관심 목록은 검색, 하단은 선택 개수와 이전/다음/적용 버튼을 제공한다.

서베이는 선택 사항이다. 미작성·초안 상태는 기존 연습 범위를 유지하고 마지막 적용 버튼 이후 새 질문에만 반영한다. 첫 완료 피드백 아래에만 비차단 안내를 제공하고 나중에 선택은 계정별로 보존한다. 여러 피드백이 있는 기존 사용자는 새 자동 안내 대상에서 제외한다. 프로필/설정은 동일 화면을 열고 기존 위치로 돌아온다. 저장 실패 재시도·명시적 초안 폐기·Android Back·계정 전환·세션 무효화·연타와 revision 충돌을 처리한다.

선택한 세부 활동마다 앱이 직접 작성한 질문/힌트를 제공한다. 기존 집 묘사·업무 일과는 기존 Family를 재사용하며 새 대본/개인 경험/AI 분석을 만들지 않는다. 서베이 전용 질문은 일반 출제 집합과 분리한다. 국내/해외 여행·비즈니스 출장·집 휴가·개별 운동·음악 감상/연주를 넓은 Topic으로 합치지 않는다. 빈 서베이 출제 집합을 전체 주제로 자동 확대하지 않는다. 최초 이야기·대본·녹음·연습 회차와 기존 200문항은 보존한다.

opic_surveys는 schema8 안의 별도 추가 테이블이며 UI는 기존 ScopedLearningRepository와 계정 트랜잭션을 거친다. 읽기만으로 테이블/행을 만들지 않는다. 초안과 적용 응답을 분리하고 낙관적 revision 검사로 이전 쓰기를 차단한다. 백업 format1/schema8에 선택적인 survey 확장을 추가하며 기존 백업과 동시에 추가된 practiceGoals 확장을 함께 지원한다. 백업의 첫 피드백 안내 ID는 제거하고 자동 안내는 복원하지 않는다.

검증 완료: 실제 원본 TypeScript PASS, 전체228묶음2536 PASS / 기존2 skip / 0 FAIL. Windows 네이티브 프로세스 중간 종료 후 8파일씩29개 독립 묶음으로 실제 원본의 전체228파일을 누락·중복 없이 검증했고 중단된 실행은 합산하지 않았다. 전체 검증 이후 작은 화면·큰 글씨의 저장 실패 복구 버튼을 한 줄로 보완하고 키보드를 닫도록 했으며, 최신 원본 TypeScript와 관련2묶음17 PASS로 별도 확인했다. 단일 전체 실행 성공이나 중복 합산으로 주장하지 않는다. Expo 의존성 검사 PASS(오프라인 신뢰도 안내 유지), Expo Doctor20/21의 기존 native/app.json 동기화 안내1건이다. 320/360/600/720 너비·글자180%, 검색·선택 유지·저장 실패·연타·Back, 실제 SQLite 재시작·계정 격리·기존 자료/오디오 보존·구백업/서베이 복원을 검사했다. 합성 레이아웃 ui-preview.html을 생성했으나 브라우저 loopback timeout과 로컬 파일 프로토콜 정책으로 시각 캡처는 완료하지 못했다. 실기기 검증으로 주장하지 않는다. 최종 근거는 작업공간 artifacts/survey-20261022/validation-summary.json과 source-batches이다. 새 외부 AI·유료 자원·의존성·버전·빌드·배포 변경은 없다. 동시 작업의 연습 목표/단어장 변경을 최신 원본과 병합해 보존했다.

## 반 선택 기능 원본 통합 — 2026-10-22 (미배포)

검증 커밋243af21의 기능 차이(기준6f01331)를 현재 개발 원본에 반영했다. 기존200문항 확장 파일은 그대로 두고 문서는 기능 기록을 기존 최신 기록 앞에 추가했다. 코드 파일32개는 보존 기준과 원본이 같아 그대로 반영하고 새 파일8개를 추가했다. 문서2개는 원본의 최신 기록을 유지했다. 적용 전 백업·각 파일 해시·검증 결과는 대화 작업공간 artifacts/practice-class-apply-20261022에 있다. 테스트용 배포는 하지 않았다.

## 반 선택 플로팅 카드 — 2026-10-22 (별도 브랜치, 미배포)

`PracticeClassPicker`는 투명 Modal 안에서 카드 패만 중앙에 배치한다. 별도 시트·딤 배경은 없다. 카드 너비는 화면 안전영역을 제외해 최대248로 줄이고, 일반 글자에서 세로 비율1.65, 큰 글자에서 최대 높이520을 사용한다. 뒤 세 장은 음의 회전과 왼쪽 이동·작은 축소를 적용하며 큰 글자에서는 회전각을 줄인다. 카드 안에 제목/닫기, 세로 스크롤 목표 본문, 고정 이동/저장 영역을 둔다. 바깥의 투명 터치 영역은 기존 close 경로를 사용하며 접근성 탐색에서는 제외한다. 제목 포커스·명시 저장·잠금·세대 검사·모션 줄이기 동작은 유지한다.

Android 본문 ScrollView에서 부모 PanResponder의 이동 콜백이 전달되지 않는 실제 오류를 확인했다. 카드와 ScrollView의 onTouchStart/onTouchEnd로 좌표를 관찰하고 가로 이동48dp 이상·가로/세로 비율1.5 초과일 때만 한 장 넘긴다. 시작 좌표를 종료 시 소모하므로 본문과 부모에 같은 종료 이벤트가 버블링해도 중복 이동하지 않는다. 네이티브 세로 스크롤을 가로채지 않고 취소/다중 터치는 무효화한다. 이동 자체는 기존 저장 잠금·모션 줄이기·애니메이션 세대 검사를 따른다.

LearningAccountPreview에 활성 DEV 게스트 세션의 createVaultDatabase/PracticeGoalProvider와 실제 선택기를 연결했다. 합성 이메일 표기를 유지하며 로그인·인증·AI를 호출하지 않는다. 사용자 계정/게스트 소유권을 바꾸지 않는다. 이 경로는 기존 native/debug 게이트 안의 로컬 개발 앱에서만 로드한다.

검증: TypeScript 및 관련94개 테스트, 읽기 전용 Android 에뮬레이터 실제21항목 통과. 360dp와320dp/글자180%의 캡처를 직접 확인했다. 합성 HTML 생성 스크립트도 실제 그림자 값과 카드 뒷면 아이콘 대체 표시를 반영했다. 전체 검사 재실행과 Expo 진단은 STATUS.md의 같은 날짜 항목 및 연결한 검증 자료를 따른다.

## 연습 목표 반 선택 — 2026-10-21 (별도 브랜치, 미배포)

`src/domain/practiceGoal.ts`는 version1 고정 목표(반1~4,90초,6/8/10/12문장)와 한국어 표시·코칭 컨텍스트를 정의한다. 능력 평가나 OPIc 등급이 아니다. 설정 미선택은 null로 유지한다. 실제 녹음 길이만 시간을 표시하며 전사 문장 수는 반복·필러·한국어만인 조각을 제외하는 보수적 추정이다. 전사가 불확실하면 개수를 표시하지 않는다. 음향 유창성·발음·억양을 판정하지 않는다.

`practice_class_preferences`는 local_profiles 소유자별 현재 반을 저장하고, `practice_goal_snapshots(kind,entity_id)`의 복합 PK와 insert-only 검증은 audio/version별 당시 목표(null 포함)를 보존한다. 기존 schema8의 학습 테이블을 변경하지 않는 추가 테이블이다. UI는 기존 ScopedLearningRepository의 소유권/세션 검사 경로로만 접근한다. 현재 선택을 역사 조회의 fallback으로 사용하지 않는다. 생성 대본, 과거 대본 목록, 연습 화면에 당시 반을 라벨링하고 완료된 연습 오디오에는 사용한 대본의 목표를 연결한다.

AppContent의 `PracticeGoalProvider`가 설정을 읽고 공유한다. InitialStoryScreen.beforeStart에서 목표를 복사하고 이후 녹음/제출은 그 복사본을 사용한다. 설정 읽기가 실패하면 새 녹음을 막고 재시도를 제공한다. 기존 진행 녹음은 현재 목표를 다시 조회해 바꾸지 않는다. SubmissionJournal.input_json에 목표를 함께 보존하며 resume 및 저장된 AI 결과의 재사용은 최초 입력의 목표를 사용한다. 저장된 로컬 녹음의 뒤늦은 피드백도 녹음 당시 목표 또는 null을 사용한다. 녹음/버전 목표의 저장은 학습 기록의 트랜잭션과 함께 이루어진다.

PracticeClassPicker는 흑백 세로 카드 한 장과 뒤의 세 장, 순환 좌우 이동, 점 표시, 명시 저장을 제공한다. 저장 잠금·취소/백그라운드/언마운트 세대 검사·취소 뒤 오래된 콜백 무효화를 적용한다. 가로 제스처만 잡아 세로 본문 스크롤을 유지하며 모션 줄이기에서는 즉시 교체한다. 선택 버튼은 ScrollView 밖에 있고 안전영역 및 큰 글자를 수용한다. RecorderPanel.goalSeconds는 종료 안내만 추가하며 오디오 정지/파일/횟수 처리를 호출하지 않는다.

AnswerGeneration/PracticeAnalysis 요청의 선택적 practiceGoal은 고정 객체 구조로 서버에서 검증한다. 동일한 기존 요청 안에 반별 발화량/완성도와 간결한 코칭 지시를 더한다. 목표가 없으면 기존 시스템 프롬프트 문자열도 그대로 유지한다. 베타 준비/완료 결과의 fingerprint에는 목표가 있을 때만 정규화된 목표를 넣어 기존 결과를 다른 목표로 재명명하지 못하게 한다. 계정 서버의 기존 요청 전체 fingerprint와 멱등성 정책을 유지한다. 서버 전용 빌드 허용 목록에는 의존성 없는 domain/practiceGoal.ts만 추가했으며 모바일 저장소/UI는 서버에 포함하지 않는다.

LearningTransfer format1/schema8은 기존 rows/테이블 계약을 유지하고 선택적 version1 practiceGoals를 읽고 쓴다. 현재 소유자의 녹음/대본 ID에 포함된 목표만 내보내고, 복원은 고정 목표·중복·엔터티 소유권을 검증한 뒤 기존 ID 매핑에 맞춰 같은 트랜잭션으로 삽입한다. 현재 반 선택도 함께 보존한다. 목표가 없는 이전 백업은 계속 유효하며, 이 확장을 모르는 구버전 앱은 새 확장이 있는 백업을 읽지 못할 수 있다.

검증 결과와 환경상의 한계는 STATUS.md의 같은 항목 및 대화 작업공간 artifacts/practice-class-20261021/validation-summary.json을 따른다. scripts/renderPracticeClassUiSynthetic.cjs는 실제 컴포넌트/스타일의 합성 HTML만 생성한다. 브라우저 정책 차단으로 시각 캡처 및 Android 실기기 검증은 미완료다.

## 문제은행 200문항·25주제 및 벤치마킹 — 2026-10-21 (미배포)

12개 신규 defineReviewedPack과 기존 travel/freeTime 확장으로 신규 Family50·Variant100을 추가했다. 전체 활성 Family101·Variant200·Topic25이며 기존 ID·의도·본문·뜻·버전·출처·상태는 그대로다. 신규 주제는 TOPIC_DISPLAY에 라벨을 추가하고 질문 index에서 명시적으로 조합한다. 기존 Family 우선 출제와 ALL/CUSTOM 주제 경로를 사용하므로 특별한 유형 모드·DB 마이그레이션·서버 변경이 없다.

answerFlowHints의 ID·버전 검토 등록100개와 과제별 한국어 가이드50개를 함께 추가했다. 롤플레이의 질문3개·대안2개 등 수량을 힌트에 유지하고, 새 비교·선호·과거 경험·직접 요청을 별도 Family로 구성했다. 기존100문항 카탈로그+힌트 fixture와 새 questionBankBenchmark20261021 테스트7개로 과거자료 정확 보존·새 주제 출제·기존CUSTOM 유지·힌트 검토·반복SQLite sync를 검사한다. topicPreferences 테스트의13주제 고정값은 실제 TOPIC_DISPLAY 길이로 교체했다.

TypeScript PASS, 관련 8묶음 74 PASS, 최종 전체 224묶음 2492 PASS / 기존 온라인 2 skip / 0 FAIL. 최종 전체 검사는 한 번의 온전한 실행 결과이며 다른 실행과 합산하지 않았다. 초기 작성 단계에서 배열·객체 구분자 컴파일 오류와 직접 말하기 지시 검사 1건을 발견해 수정한 뒤 다시 검사했다. Expo install --check는 오프라인 PASS(도구의 오프라인 검증 신뢰도 안내 유지), Expo Doctor는 기존 native/app.json 설정 동기화 안내 1건으로 20/21이다. 실기기·새 문항의 실제 AI 응답 품질·독립적인 사람 검수는 수행하지 않았다.

타 서비스의 공개 수와 집계 한계·향후300~500문항/150~250과제라는 제품 운영 제안은 QUESTION_BANK_BENCHMARK_20261021.md에 정리했다. 검증 증거와 전200문항·뜻·힌트 열람본은 대화 작업공간 artifacts/question-bank-benchmark-20261021에 있다.

## 질문·힌트 확장 및 명시적 변형 검수 — 2026-10-21 (미배포)

기존 12개 주제 팩에 26개 Family·52개 Variant를 추가해 전체 활성 51개 Family·100개 Variant·13개 Topic이 됐다. 기존 roleplay/opinion 타입을 사용해 내부 TASK_TYPES 9개 모두 커버하며 schema/enum/서버 변경은 없다. travel/music은 원본 history와 새 defineReviewedPack 결과를 합치며 기존 ID·내용·순서를 보존한다. 롤플레잉은 직접 상대에게 말하는 과제이고, 과거 문제 경험·비교·선호는 별도 Family로 유지한다.

answerFlowHints.ts의 HINT_REVIEWED_VARIANT_VERSIONS는 모든 출제 Variant의 명시적인 힌트 검토 버전을 기록한다. resolver는 등록 버전과 카탈로그 활성/출제 가능 여부·Family·본문을 확인한 뒤 Family 가이드 또는 개별 override를 반환한다. 같은 의도라 해도 새 변형의 검토 등록 없이 일반 힌트를 자동 사용하지 않는다. 기존 변형 override와 48개 원문·뜻·힌트 스냅샷 회귀를 보존했다. 앞으로 질문·뜻·과제·힌트와 검토 버전을 한 세트로 추가한다.

검증: TypeScript PASS, 집중90 PASS, 최종 223 suites/2485 PASS/2 skip/0 FAIL. 초기 전체의 음악 단일 Family 가정 1FAIL은 수정 후 관련9묶음90 PASS로 대체 대조했다. 모든 유형과 힌트 검토 커버리지, 선택 주제 내 신규 유형 출제, 기존 SQLite의 반복 sync에서 사용자 자료 및 FK 보존을 검사했다. 60문항 상한과 과거 48/8개 고정 집계는 확장 가능한 실제 집합 검사로 교체했다. Expo check PASS, 기존 Doctor20/21 유지. 실제 AI·실기기·배포는 미수행. 상세는 QUESTION_CATALOG_EXPANSION_20261021.md 및 대화 작업공간 artifacts/question-expansion-20261021의 검증 자료를 따른다.

## 말하기 답변 흐름 힌트 — 2026-10-21 (미배포)

`src/data/answerFlowHints.ts`는 Family별 3단계 한국어 사고 가이드와 세부 과제별 Variant override를 포함한다. `getAnswerFlowHint`는 활성/출제 가능 카탈로그의 family·variant ID·version·prompt 일치 후에만 제공하며 topic/task_type에 의한 추측이나 AI 호출을 하지 않는다. 신규 질문은 출제 카탈로그 커버리지 테스트에 힌트 누락이 검출되므로 함께 작성해야 한다. 사용자 학습 DB 스키마나 질문 ID/버전은 변경하지 않는다.

`AnswerFlowHint.tsx`는 읽기 전용 바텀시트다. InitialStoryScreen이 active 및 ready/paused와 기존 busy/저장/질문 변경/소진 팝업 상태로 available을 결정한다. question key와 available이 바뀌면 열림 상태를 폐기하며 background에서도 닫는다. Android Back/닫기는 녹음 작업을 호출하지 않는다. 안전영역/큰 글자에 맞는 최대 높이, 스크롤 본문과 독립적인 닫기 영역, 모달 접근성/제목 포커스를 제공한다. 아이콘은 기존 Feather help-circle을 사용한다. RecorderPanel에는 선택적 readyPrompt만 추가해 말하기 화면에서 두 줄 한국어 혼용 안내를 전달하며 녹음 중 statusText·기존 연습 화면은 유지한다.

검증: TypeScript PASS, focused 53 PASS, 전체 222 suites/2478 PASS/2 skip/0 FAIL. Expo check PASS, doctor 20/21의 기존 native 설정 안내 유지. 합성 컴포넌트 UI 검증이며 실제 기기 캡처/녹음은 수행하지 않았다. 상세 기록은 대화 작업공간 artifacts/speaking-hints-20261021을 따른다.

## 단어장 가로 주제 필터·스프링 카드·로컬 복습 평가 — 2026-10-21

사용자가 승인한 설계대로 주제 버튼을 단어장 전용 한 줄 가로 스크롤로 바꿨다. 목록/카드 전환과 영어 먼저/한글 먼저를 지원한다. 카드 우하단 종이 접힘이 첫 진입에서 두 번 살짝 들리며, 안내 문구는 표시하지 않는다. 위쪽 스프링·겹친 종이와 윗변을 축으로 아래에서 위로 넘기는 320ms 애니메이션을 정답 확인·다음 문제에 공통 적용했다. 시스템 모션 줄이기는 정적으로 전환한다. 긴 표현·예문은 생략하지 않고 화면 스크롤로 읽는다. 기존 목록 펼치기·주제별 정확한 출처 답변 연결을 유지했다.

카드 문제 면 좌상단에 쉽다/아직 못 외웠다 누적 횟수를 표시한다. 정답 면에서만 평가할 수 있으며 저장 성공 뒤 다음 랜덤 카드로 넘긴다. 쉽다 누적3회면 기본 목록/카드에서 제외하고 외운 표현에 보존한다. 못 외웠다는 누적 횟수에 따라 최대4배 추첨 가중치를 주며 다른 카드가 있으면 직전 카드의 즉시 반복을 막는다. 외운 표현의 다시 공부하기는 새3회 주기만 시작하고 두 누적 합계는 보존한다. 표시·뒤집기·평가는 말하기/읽기 연습 횟수를 변경하지 않는다.

평가는 계정 보관함의 별도 vocabulary_reviews 테이블에 추가 저장한다. UNIQUE(user_id,exposure_id), 트랜잭션, 동일 카드 평가 재시도 충돌 검증으로 중복을 막는다. 기존 schema8에 대한 비파괴적 추가 테이블이며 학습 자료·오디오·이전 DB 행을 수정/삭제하지 않는다. 원시 DB 접근 없이 기존 ScopedLearningRepository를 거쳐 계정별 소유권·세션 유효성을 확인한다. 기존 백업/기기 이동 format1/schema8에는 새 복습 평가 기록을 포함하지 않으며 기존 노트·녹음 백업 계약을 유지한다. 이 한계는 후속 백업 형식 확장 대상이다.

한국어 예문은 해당 영어 예문과 같은 출처의 선택적 usage_example_ko/exampleKo로 읽는다. 없는 기존 표현은 한글 뜻만 표시하며 다른 예문의 번역이나 영어 정답을 끼워 넣지 않는다. 새 번역 생성·AI 호출·요금 차감·서버/의존성/앱 버전/배포 변경은 없다. 검증: 최신 개발 원본 TypeScript·Expo 의존성 검사 PASS. 전체222묶음/2478 PASS/2 기존 skip/0 FAIL. 새 단어장 검증16개를 포함하며 SQLite 중복/소유권, 재시작, 실제 계정 보관함 격리, 정답 노출·평가·실패 재시도·탭 이동 중 저장 완료를 검증했다. Expo Doctor는 기존 native/app.json 동기화 안내1건(20/21)이다. 검토 사본의 전체 검사는 증거 경로가 달라 최종 근거로 사용하지 않았고, 최신 원본에서 별도 임시 DB로 다시 전체 통과했다. 같은 원본의 다른 작업이 추가한 문서 기록도 보존한다. 최종 근거는 artifacts/vocabulary-cards-20261021/validation-summary.json 및 source-full-tests.json을 따른다. 실제 컴포넌트 합성 미리보기를 ui-preview.html에 만들었으나 브라우저 로컬 접근 정책 때문에 시각/기기 캡처로 검증했다고 주장하지 않는다.

## 계정 확인 전에 앱 시작 업데이트 확인 — 2026-10-21 / 1.0.9 (78)

사용자가 중요 업데이트 팝업이 계정/피드백 확인보다 먼저 떠야 한다고 지시했다. 기존 useAppUpdates가 AppContent 안에서 시작돼 ProfileApp의 AccountAppBoundary와 ProfileServices/가입 경계를 통과해야 조회할 수 있었다. AppUpdateBoundary를 ProfileApp과 일반 AppMain 진입의 계정 경계 바깥에 두고, 실행 시 한 번 Play/공개 정책을 먼저 읽도록 변경했다. 중요 업데이트면 계정/vault/피드백 자식을 마운트하지 않고 로고 위에 닫을 수 없는 기존 필수 팝업을 표시한다. 별도 로그인·계정 네트워크 없이 업데이트 버튼이 동작한다. 중요 업데이트가 없으면 같은 서비스와 상태를 AppContent/설정에 전달하며 계정 전환·백업·화면 이동으로 다시 생성/조회/종료하지 않는다. 일반 안내는 본 화면 상단을 유지한다. StartupCover에는 업데이트 확인 중 상태만 추가하며 기존 계정/피드백 상태는 유지한다.

Play가 응답하지 않을 때 시작을 무한 차단하지 않도록 최초 조회 대기는 최대3초이고, 브리지 미지원/조회 실패는 바로 계정 단계로 넘어간다. 시간 초과 후 늦게 도착한 결과로 사용 중 팝업을 만들지 않는다. 이미 확인된 필수 팝업은 시간 초과·취소·일시 오류로 풀지 않는다. 사용 중 새 안내와 일반 포그라운드 재조회 금지 원칙, 녹음/결제 보호를 유지한다. 구현은78 설치 후부터 적용하며 기존76/77에 서버만으로 소급되지 않는다. 테스트는 합성 Play 포트로 실행한다. 전체 검증/로컬 서명 빌드/내부 출시 및 중요 업데이트 정책 결과는 대화 작업공간 artifacts/update-first-20261021에 기록한다. Alpha·심사 제출은 변경하지 않는다.

검증·배포 완료: TypeScript·Expo 의존성 검사 PASS, 전체217묶음2445 PASS/2 skip/0 fail. Expo Doctor는 기존 native/app.json 동기화 안내1건(20/21)이고 실제 컴파일된 버전·브랜드·아이콘30개·앱 소스200개·기존 서명·권한 유지 검증을 통과했다. 동결된 소스1340개로 빌드한78의 SHA-256은 ea987f413f094e2dedb4de29a149b34b708818f49156b80ae92ceed029c3603c이다. 소스5dcac68ae20eaabdb769471cbeacb2869dbfc6de을 push했고 내부 트랙 release50에서1.0.9(78)이 내부 테스터에게 제공됨을 확인했다. Alpha/심사는 변경하지 않았다. 기존 Render 서비스의 중요 버전 기준만77→78로 merge했고 notifyAll=true를 유지했다. 자동 배포 dep-dbc41hhsrm7s739jdifg이 기존 서버3ac941105788e5cc3522ae9124687d7403d98a63으로 Live이며 공개 정책·health·readiness 모두200이다. 이미 설치된76/77에서 이번78을 안내하는 위치는 이전 코드대로이며,78 설치 후 이후 중요 업데이트부터 계정 확인 전 팝업이 가능하다. 실제 기기 시작/팝업 순서는 아직 검증하지 않았다. 증거: 대화 작업공간 artifacts/update-first-20261021의 final-tests.json, validation-summary.json, candidate-verification.json, release-result.json, internal-release.png, live-verification.json.

## 구독 결제 수정판77 중요 업데이트 지정 — 2026-10-21

사용자가 구독 결제 불가 수정판은 중요 업데이트인지 확인해 기존 승인된 Render 서비스의 VERORY_UPDATE_IMPORTANT_VERSION_CODE만76→77로 merge 변경했다. notifyAll=true는 유지했다. 자동 시작된 dep-dbc3ceuq1p3s73c5c5gg이 기존 서버3ac941105788e5cc3522ae9124687d7403d98a63으로 Live이며 공개 정책 {version:1,importantVersionCode:77,notifyAll:true}, health/readiness 모두200을 확인했다. 내부 트랙에서77을 실제 제공받는76 사용자는 다음 앱 실행 시 닫을 수 없는 필수 팝업 대상이고 사용 중 새 팝업은 만들지 않는다. 이전71~75는 이미 설치된 이전 안내 UI를 사용하므로77 설치 전에는 새 필수 팝업 레이아웃으로 바뀌지 않는다. 새 번들·Alpha·심사 제출은 변경하지 않았다. 실제 기기 팝업 표시는 아직 확인 전이다. 증거: 대화 작업공간 artifacts/checkout-handoff-20261021/important-policy-live.json.

## 구독 카드 선택→결제 시작 경합 수정 — 2026-10-21 / 1.0.8 (77)

카드 선택 후 구독하기를 누르면 결제창이 열리지 않고 PURCHASE_TERMS_REQUIRED(현재 가격과 구독 조건을 다시 확인해 주세요)가 표시되는 오류를 실제 AccountExperience/SubscriptionClient와 로컬 서버 회귀 테스트에서 재현했다. 구매 작업은 microtask로 실행하지만 busy 상태는 먼저 동기 발행되며, 이때 UI canPurchase=false 효과가 선택 확인 정보를 취소할 수 있었다. purchase가 명시적인 클릭의 확인 정보를 busy 발행 전에 일회성으로 인계하고, 지연 작업에서도 승인 상품·판매자·연령·조건 버전·현재 계정 세션·표시 가격/offer 검증을 계속 수행하도록 수정했다. 구독창 자동 열기나 카드 선택만으로 구매하지 않으며 Play 실제 결제 전 최신 상품 검증과 중복 요청 single-flight를 유지한다. 이전 확인의 재사용과 인계 직후 계정 세션 변경도 차단하는 테스트를 포함한다.

서버 변경 없이 클라이언트 수정판77을 내부 테스트에 배포한다. Alpha와 심사 제출, 업데이트 실행 시점 정책은 변경하지 않는다. 실제 유료 결제는 실행하지 않고, 테스트는 로컬 합성 데이터와 가짜 Play 포트만 사용한다. 검증/배포 증거는 대화 작업공간 artifacts/checkout-handoff-20261021을 따른다.

검증·배포 완료: 수정 전 회귀 테스트에서 PURCHASE_TERMS_REQUIRED 1 FAIL을 확인한 뒤 수정 후 전체216묶음2438 PASS/2 skip/0 fail, TypeScript와 Expo 의존성 검사 PASS를 확인했다. Expo Doctor는 기존 native/app.json 동기화 안내1건(20/21)이다. 로컬 서명 빌드77의 SHA-256은 e4932edcb6c6d5e201d91248659b8ae2f47461c7a4070ac5c1d32670b4da0644이며 동결된 소스1338개와 실제 포함된 앱 소스199개, 브랜드/아이콘30개, 업로드 서명과 권한 유지 검증을 통과했다. 소스3acceaaaebfc6f3fa32055e310438c04c66cb466을 push했고 내부 트랙 release49에서 1.0.8(77)이 내부 테스터에게 제공됨을 확인했다. Alpha/심사와 서버는 변경하지 않았다. 실제 기기의 Play 결제창/실결제는 아직 검증하지 않았다. 증거는 대화 작업공간 artifacts/checkout-handoff-20261021의 reproduction.log, final-tests.json, validation-summary.json, candidate-verification.json, release-result.json, internal-release.png이다.

## 중요 업데이트는 실행 시 필수 팝업·일반 업데이트는 상단 안내 — 2026-10-21 / 1.0.7 (76)

사용자가 중요 업데이트는 닫을 수 없는 팝업으로 업데이트 후 이용하게 하고, 일반 업데이트는 상단 안내로 표시하라고 요청했다. 추가 지시로 새 자동 안내는 앱 실행 때만 허용한다. 최초 Play/정책 조회 결과가 오기 전에 사용자가 화면을 터치해 사용을 시작하면 그 늦은 응답으로 팝업·배너를 만들지 않는다. 사용 중 수동 확인이나 일반적인 포그라운드 복귀도 새 안내를 만들지 않는다. 실행 때 이미 표시된 필수 팝업에 한해서 Play 복귀 시 상태를 갱신하며, Play 취소·일시적인 조회 실패·정책 조회 장애로 기존 필수 팝업을 없애지 않는다. 실제 제공 버전이 없다고 Play가 새로 확인하면 설치 불가능한 강제 루프를 만들지 않는다.

필수 팝업은 닫기·나중에·배경 닫기 없이 Android 뒤로를 소비한다. 지금 업데이트와 필요 시 Play 스토어 업데이트 복구 동작만 제공하며 실제 설치 동의는 기존 Play 흐름을 따른다. 일반 안내는 새 업데이트가 있어요와 secondary 업데이트 버튼을 사용한다. 현재 녹음·저장 전 결과·피드백·계정 구매 작업에는 끼어들지 않는다. useRecordingDraft가 등록하는 일시적인 화면 보호 상태만 관찰하며 오디오 중단·삭제·자동 저장은 하지 않는다. 모든 보호 상태의 소유자가 안전해져야 팝업을 띄울 수 있다.

기존71~75의 화면은 서버 설정만으로 변경되지 않아76 설치가 한 번 필요하다. 새 정책/레이아웃은76부터 적용하며 이후 실제 제공되는 중요 업데이트에서 필수 팝업을 확인한다. 전체 검증·서명 빌드·내부 배포 결과는 대화 작업공간 artifacts/required-update-20261021을 따른다. 기존 Alpha와 심사 제출은 이번 내부 수정에서 바꾸지 않는다. 메일 문구 변경 보류 유지.


검증·배포 완료: TypeScript·Expo 의존성 검사 PASS, 전체216묶음2436 PASS/2 skip/0 fail. Expo Doctor는 기존 native/app.json 동기화 안내1건(20/21)이며 실제 컴파일된 버전·브랜드·아이콘30개·앱 소스199개·기존 서명·권한 유지 검증을 통과했다. 로컬 오프라인 서명 빌드76의 SHA-256은 a35deb8b1e7add1b9c4b806941609494e42e0a66199ac05aada4e547ad0e88b8이다. 소스88f183e2a1e6c75930f624aa3350f499c34cc5e5를 push했고, 내부 트랙 release48에서 2026-10-21 11:56 KST 내부 테스터에게 제공됨을 확인했다. Alpha/심사는 변경하지 않았다. Render 환경변수는 기존 서비스에서 VERORY_UPDATE_IMPORTANT_VERSION_CODE=76, VERORY_UPDATE_NOTIFY_ALL=1 두 키만 merge했다. 자동 시작된 dep-dbc2irlg1s2s73bjv68g이 기존 서버3ac9411로 Live이며 공개 정책·health·readiness 모두200이다. 실제 기기의 새 필수 팝업·설치는 아직 검증하지 않았고76 설치 후 이후 중요 버전으로 확인해야 한다. 출시 증거·검증 결과는 artifacts/required-update-20261021/internal-release.png, release-result.json, validation-summary.json, candidate-verification.json, live-verification.json에 저장했다.

## 중요 업데이트 자동 안내 테스트 활성화 — 2026-10-21

사용자가 빌드71에서 자동 업데이트 안내를 테스트하겠다고 요청해 승인된 기존 Render 서비스 srv-db9j7ndg1s2s738ts8mg의 VERORY_UPDATE_IMPORTANT_VERSION_CODE만 merge 방식으로 68→75 변경했다. notifyAll=false를 유지한다. 환경변수 업데이트가 배포 dep-dbc1q3vavr4c73ei5hv0을 자동 시작했고 같은 서버 커밋 3ac941105788e5cc3522ae9124687d7403d98a63으로 Live를 확인했다. /health·/readiness·공개 업데이트 정책 모두200, 실제 policy={version:1,importantVersionCode:75,notifyAll:false}. 기존 업데이트/공개 경로 테스트2묶음10개 PASS.

빌드71을 완전 종료 후 재실행해 실제 Play에서75를 제공하는 내부 테스터 계정으로 들어가면 앱 내 중요 업데이트 안내 대상이 된다. OS 푸시가 아니라 앱 화면 안내이며, Play에서75가 제공되지 않는 계정·기기는 안내하지 않는다. 이미75인 기기는 대상이 아니다. 기기에서 실제 표시 및 설치는 사용자 확인 전으로 남긴다. 아직75로 업데이트하지 말고 안내만 먼저 확인하면 된다. 새 앱 번들·서버 소스·심사 제출·리소스·다른 환경변수는 변경하지 않았다. 증거: 대화 작업공간 artifacts/update-notice-test-20261021/live-verification.json.

## 앱 시작의 중복 토큰 갱신·구독 상품 대기 축소 — 2026-10-21 / 1.0.6 (75)

사용자가 74 변경사항을 Google 검토에 제출했다고 알렸고 Console에서도 Alpha74 검토 중을 확인했다. 새 작업은 앱 시작 속도 개선이다. 복원은 SDK의 새 인증 확인을 먼저 1회 완료한 뒤 로컬 저장소 작업 전후의 동일 계정·이메일 인증 상태·generation 검사에는 currentIdentity를 사용한다. currentIdentity 미지원 제공자는 기존 current 검사로 대체한다. 첫 인증 실패·계정 전환·로그아웃 시에는 계속 vault를 열지 않는다. 신규 로그인 등 다른 동작은 최초 current 검증을 유지하고 저장소 이후의 중복 강제 갱신만 제거한다.

ProfileServices는 구독 상품·가격·거래내역 조회를 구독창 열기까지 미룬다. 최초 연결·동의 완료·잔여 횟수 새로고침에서 Play 상품 조회를 기다리지 않는다. 서버의 실제 계정·동의·유료 구독·잔여 횟수 확인은 유지한다. 활성 프로필에서 인증된 사용자가 구독창을 열 때만 기존 계정 작업 슬롯을 통해 읽고, 구매는 기존 명시 선택을 따른다. 조회 실패는 계정/잔여 횟수 성공을 취소하지 않으며 자동 재시도하지 않는다. 상품 조회 완료 시각을 잔여 횟수 최신 확인 시각으로 취급하지 않는다. 실제 개선 시간은 기기 측정 전까지 확정하지 않는다. 테스트·로컬 빌드·내부 배포 결과는 대화 작업공간 artifacts/startup-speed-20261021을 따른다. 이미 심사 중인 Alpha74를 이번 작업에서 교체하지 않는다. 메일 문구 변경 보류 유지.

검증 완료: 전체 213묶음 2417 PASS/온라인 2 skip/0 FAIL, TypeScript PASS, Expo install --check(오프라인) PASS. Expo doctor는 20/21이고 기존 네이티브 설정 동기화 경고만 남았다. 75 AAB 26,218,920bytes/SHA256 9467e0aab0f37767b89a8c7713a5287df20746ea8f635b2e802225fc48bb5ab8. 기존 업로드 서명·1334개 동결 소스·실제 번들 앱 소스198개·아이콘30개 픽셀 일치, 새 권한0·개인 파일0 확인. 기능 커밋 f8ef591abc8f64a0651766b4b79b9959d899e7ad 푸시 완료. Play 내부 release47은 1.0.6(75) 내부 테스터에게 제공됨으로 확인했다. Alpha74 검토 중 상태를 유지하고 Alpha75는 만들지 않았다. 75를 기기에 설치한 뒤 실제 진입 시간 확인이 필요하며 시간/개선율 수치는 아직 측정하지 않았다. 서버 코드·요금제·인스턴스는 바꾸지 않았다. 결과와 화면 증거는 대화 작업공간 artifacts/startup-speed-20261021/{release-result.json,validation-summary.json,internal-available.png}를 따른다.

## 횟수 소진 안내를 녹음 버튼 팝업으로 이동 — 2026-10-21 / 1.0.5 (74)

사용자가 말하기 화면의 항상 보이는 무료 AI 소진 문구와 구독 확인 버튼을 제거하고, 기존 녹음 시작 화면을 유지하도록 요청했다. 최초 녹음·다시 녹음을 누르면 횟수 0회 차단을 유지하면서 ‘이번 달 피드백을 모두 사용했어요.’ / ‘0 / 3’ 팝업을 연다. 무료 계정에는 ‘구독하러 가기’와 ‘닫기’를 같은 ActionButton 스타일로 제공한다. 팝업을 닫아야 구독 요청이 이어지며, 이후 73의 활성 프로필 이동/숨은 모달 차단을 그대로 사용한다. 팝업은 활성 말하기 탭에서만 마운트하고 Android 뒤로 닫기·스크롤·큰 글자 배치를 지원한다.

유료 소진은 서버 total에 따라 0 / 33으로 표시하고 닫기를 제공한다. 업그레이드·낱개 횟수·상위 상품은 아직 출시되지 않아 연결이나 구매 버튼을 추가하지 않았다. 기존 녹음을 교체하거나 마이크·AI 요청을 시작하지 않는다. 검증: 기능 회귀 89개, 최종 전체 213묶음 2409 PASS/기존 온라인 2 skip/0 FAIL, TypeScript PASS. 로컬 arm64 서명 AAB 26,218,340bytes/SHA256 9281eae27700fd630ad6ce6ab814aca97445ea5c75eca27a888c2ece6f2ed053, 기존 업로드 인증서 일치·동결1334파일·실제 번들 앱 소스198개 일치·아이콘30개 픽셀 일치·새 권한0·개인 파일0 확인. 기능 소스 d577b5f3145fb2a274f45f44a367db8c91e2a7f6 커밋·푸시 완료. 07:41 KST 내부 release46은 1.0.5(74) 내부 테스터에게 제공됨으로 확인했다. 같은 번들을 Alpha에 승급·저장해 미제출 73을 74로 교체했다. 자동 승인 검토가 앞서 별도의 Google 최종 심사 제출을 거부했으므로 이 단계는 명확한 사용자 승인 전까지 다시 시도하지 않는다. 이전 73 승인 질문은 최신 74 제출 질문으로 갱신한다. Alpha74는 자동 사전 검사 중·최종 검토 미제출이고, 승인된 Alpha72의 관리형 게시 및 프로덕션은 변경하지 않았다. 실제 기기의 새 팝업 표시·닫힘은 74 설치 후 확인이 필요하다. 메일 문구 변경 보류는 유지한다. 증거는 대화 작업공간 artifacts/quota-popup-20261021을 따른다.

## 횟수 소진 후 녹음 버튼의 숨은 구독창 차단 수정 — 2026-10-21 / 1.0.4 (73)

사용자는 횟수 0회에서 녹음을 차단하는 정책은 유지하고, 버튼을 누른 뒤 앱 전체가 반응하지 않는 현상을 수정하라고 명확히 했다. 종전 말하기의 구독 요청은 탭을 옮기지 않고 숨겨진 ProfileMembershipSection의 Modal을 열었다. 숨은 탭에서도 모달 visible=true가 되는 경로를 회귀 검사에서 재현했다. 기기 네이티브 창의 터치 가로채기는 직접 재현하지 못했으며, 이것이 이번 화면 멈춤의 가장 유력한 경로다.

구독 요청은 이제 공통 navigate/기존 녹음 이탈 확인을 통과한 뒤 내 정보 탭을 활성화하고 요청 번호를 증가시킨다. 말하기와 저장 녹음의 구독 연결이 같은 경로를 쓴다. 숨은 프로필은 구독 요청을 소비하거나 Modal을 열지 않고, 탭을 벗어나면 열린 창과 구매 선택을 닫는다. Modal visible과 결제 선택 가능 조건에도 active를 요구한다. 횟수 0회에서는 최초 녹음과 다시 녹음 모두 마이크를 열거나 새 AI 요청을 보내지 않는다. 이탈 거절 뒤에는 요청이 증가하지 않고 다음 시도·탭 이동이 가능하다. 기존 녹음의 폐기 여부는 기존 명시 확인을 따른다.

검증: 관련 4묶음 88개 및 전체 213묶음 2408 PASS/기존 온라인 2 skip/0 FAIL, TypeScript PASS. 기존 Expo 19/21 진단의 네이티브 설정 동기화·3개 패치 불일치는 이번 의존성 변경 없이 유지한다. 로컬 arm64 서명 AAB 26,217,495bytes/SHA256 d251cc7d8c66c7951a5bcb9ec7c5f1467eeb3810e871a1c1b9a880f56d1b79a2, 기존 업로드 서명 일치·1334개 소스 동결·실제 번들 앱 소스 198개 일치·아이콘30개 픽셀 일치·새 권한0·개인 파일0을 확인했다. 기능 소스 dd5eac30c37b712efdc5d5ad95c1b55e5fa9c72e 커밋·푸시 완료. 내부 트랙 release45는 07:25 KST 1.0.4(73) 내부 테스터에게 제공됨으로 확인했다. 같은 번들을 비공개 Alpha에도 승급·저장했으나, 자동 승인 검토가 테스트 업로드와 별개의 최종 Google 검토 제출에는 명확한 승인이 없다고 판단해 거부했다. 사용자에게 Alpha73 검토 제출의 명시 승인을 요청했고 최종 전송은 대기 중이다. 자동 사전 검사도 진행 중이며 기기에서 73 설치 후 터치/구독창 닫기 재검증은 미완료다. 이전 Alpha72는 승인 후 관리형 게시 대기이며 해당 버전을 게시하지 않았다. 최종 상태는 release-result.json을 따른다. Console 최고 업로드 72 확인 후 app.json·appVersion.ts·Android Gradle을 1.0.4/73으로 일치시켰다. 실제 원본은 C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak이며 대화 작업공간 artifacts/recording-quota-freeze-20261021에 증거를 보관한다. 메일 문구 변경은 사용자 요청대로 보류한다.

## 로그인처럼 보이던 만료 구독 조회 오류·중복 계정 검사 개선 — 2026-10-21

운영 v71의 06:43 KST 요청에서 Play Integrity와 계정 인증 이후 이용 횟수 조회가 반복 INTERNAL_ERROR로 끝난 것을 확인했다. 운영 SQLite를 읽기 전용으로 점검한 결과, 현재 무료 갱신 구간 안에서 유료 테스트 구독이 만료된 계정 1개가 있었다. 원장은 이 경우 추가 무료 지급을 막으려고 ALLOWANCE_RENEWAL_REQUIRED 예외를 던졌고, 시작 화면이 첫 allowance 성공을 기다려 계정 서비스 실패로 표시했다.

이제 해당 구간은 정상적인 무료 0/3·다음 갱신일로 응답한다. 기존 원장·사용 기록을 바꾸거나 무료 횟수를 새로 지급하지 않는다. 유료 전환 전 무료 행에 잔여 횟수가 있어도 예약을 차단하고, 기존 완료 작업의 멱등 재조회와 다음 갱신의 정상 3회 지급을 유지한다. 만료 뒤 재가입의 33회 계산도 그대로다.

SubscriptionService는 한 조회 안에서 동기식 저장소 검사 사이에 반복되던 원격 계정 검증을 제거했다. ACK 완료 구독 하나를 조회할 때 검증이 6회에서 2회로 줄어든다. 요청 시작과 Google 응답 이후, ACK 성공·실패 이후의 새 계정 검증은 유지한다. 교차 요청 인증 캐시를 만들지 않고 계정 취소·세션 만료·동시 검증 순서 보호를 유지한다. HTTP 통합 회귀는 짧은 테스트 구독 만료 후 503 대신 200·0회, 반복 조회·재시작·옛 무료 행의 재사용 차단을 검증한다.

검증: TypeScript·서버 산출물 런타임 검사 PASS, 전체 213묶음 2407 PASS/기존 온라인 2 skip/0 FAIL. Expo doctor 19/21과 기존 네이티브 설정 동기화·expo/asset/sqlite 패치 불일치는 유지한다. 서버 산출물 cd9b2504ddfa55d455e1c2f4a15ab4e37db1f61391af9c2d9f857647056f9d98을 기존 비공개 배포 브랜치 3ac941105788e5cc3522ae9124687d7403d98a63에 반영하고 원격 트리 바이트 일치를 확인했다. 기존 서비스 Build Command의 커밋 고정값만 변경했고 AutoDeploy Off·인스턴스·디스크·비밀값은 유지했다. Render dep-dbbuab0m7kps73d9mtig는 07:04 KST Live, health/readiness 200. 새 인스턴스에서 운영 문제 계정 1개의 원장 계산을 읽기 전용으로 재검증해 예외 0·무료 0/3·미래 갱신일과 동일 산출물 해시를 확인했다. 앱·의존성·개인 녹음은 변경하지 않았고 실제 AI·결제 요청은 수행하지 않았다. 이번 서버 수정은 설치된 앱에도 적용된다. 기기에서의 실제 체감 시간과 재시도 성공은 사용자 재확인이 필요하다. 자료: 대화 작업공간 artifacts/login-reliability-20261021.

## v67 관리자 운영 현황·Play 앱 내 업데이트 — 2026-10-19

후속 Live 확인(2026-10-19): 운영자가244040f5935f0a04489637cdda285826adba5a1c 배포·관리자 키 등록·Live 완료를 보고했다. 공개 health/readiness와 새 업데이트 정책200을 확인했고 policy={version:1,importantVersionCode:0,notifyAll:false}로 사용자가 최종 선택한 중요 업데이트만 안내 정책을 확인했다. 관리자 access/status 두 경로는 익명 요청401 AUTH_REQUIRED로 차단되므로 활성 경로와 기본 인증 경계도 확인됐다. 비밀값은 읽지 않았다. 실제 비용 API 금액 조회·공급자 금액 대조는 미검증이다. Play v67은 사전 자동 검사 표시를 마치고 Google 검토 중이며 아직 테스터 제공은 확인하지 않았다. 자료 live-verification.json을 따른다.

Play 최종 확인: v67 Alpha release2 심사 요청을 확정했고 게시 개요에서 검토 중인 변경사항과 v67 전체 출시 시작을 확인했다. Google 사전 자동 검사 진행 중으로 아직 v67 테스터 제공 완료는 확인하지 않았다. 기존 가독화 파일 경고1개 외 차단 오류 없고 기기 지원 변동0. 기존 내부65·프로덕션 미변경. 공개 서버 health/readiness200, 새 policy경로404이므로 Render 새 배포·관리자 키 활성화·실제 금액 확인은 운영자 수동 적용 대기다. 증거 이미지 play-review-request.jpg를 저장했다.

관리자 모니터링과 업데이트 기능을 함께 로컬 서명 빌드했다. 설정 → 앱 정보 → 업데이트 확인에서 Play가 해당 계정·기기에 실제로 제공하는 버전을 확인한다. 기본은 일반 업데이트 자동 안내 없음, 중요 버전만 한 줄과 버튼으로 안내한다. 공개 읽기 전용 /api/v1/app/update-policy는 VERORY_UPDATE_IMPORTANT_VERSION_CODE(기본0), VERORY_UPDATE_NOTIFY_ALL(기본0)을 제공한다. Play 우선순위4~5도 중요 대상으로 처리한다. 아직 받지 못하는 트랙·순차 배포 버전으로 사용자를 막지 않는다. 로컬 학습 전체를 차단하는 최소 지원 버전이나 무동의 설치를 구현했다고 주장하지 않는다.

공식 Google Play app-update:2.1.0 네이티브 모듈을 추가했다. 사용자가 업데이트를 선택하면 녹음 이동 확인과 피드백·결제 처리 차단을 거친다. Play 즉시 업데이트 동의 후 다운로드·설치·재시작은 Play가 처리한다. 취소 후 자동 재시도하지 않으며 진행 중 업데이트는 이어가기 안내를 제공한다. 자동 확인은 조용히6시간 간격·동시 요청 합치기로 처리하고 직접 확인은 간격을 우회한다. 정책 실패는 Play 조회를 막지 않으며 조회 실패를 최신 버전이라고 표시하지 않는다. 인증·피드백 잔여 횟수 조회·AI 호출과 분리했다. v66에는 모듈이 없어 v67은 Play에서 한 번 직접 업데이트해야 한다.

검증: TypeScript PASS. 전체 회귀 실행 후 수정한7개 묶음을 파일명별로 대체 대조해 중복 없이209묶음2356PASS/기존 온라인2skip/잔여FAIL0. 기존 화면의 수동 React 훅 모의는 새 업데이트 훅을 격리하고 기능 자체는 전용 테스트9개·공개 경로1개·실제 AppMain 녹음 거절/처리 중 차단1개로 확인했다. Expo doctor19/21, 기존 native-sync와expo/asset/sqlite 패치 불일치는 유지했다. 첫 Android 빌드는 Windows260자 경로 제한으로 실패했고 짧은 네이티브 staging 경로에서 성공했다. 클라우드 빌드·모델 호출·개인 녹음 삭제·새 권한 활성화는 수행하지 않았다.

AAB67 SHA256 a3b652261cb0150cd8d218ae7900b9539ab337e2342f8633433f9c3beae042dd /26210388bytes. 기존 업로드 인증서,441개 소스 동결과195개 실제 번들 앱 소스 일치,PlayUpdates 네이티브 클래스와 공식 SDK 포함,개인 파일0/새권한0/아이콘30개 픽셀 일치 확인. Console 최고66과 v66 테스터 제공 상태를 확인하고 Alpha track4699491195921726534 release2에67만 업로드·저장했다. 기존 내부65/프로덕션은 변경하지 않았다. 심사 전송·제공의 최종 상태는 release-result.json 및 console-observation.txt를 따른다.

서버: 검증된 산출물 f726979bdf5a1e0206f347fb7da42150fed4abd65eaabd2d24a719c1e77e743f(122파일)를 승인된 기존 비공개 배포 브랜치에244040f5935f0a04489637cdda285826adba5a1c로 반영했다. 부모071ebb88e85347e0e61aa9125c098c8344b84c57,원격 트리와 검토 산출물 일치,로컬 node check.cjs PASS. Render는 운영자 수동 적용 방침을 유지했다. 새 커밋 Build Command와 관리자 환경변수4개는 activation-guide.md를 따른다. 서버Live/실제 Costs API 금액/실제 Play 상위 버전 설치·재시작은 별도 확인 전까지 완료로 기록하지 않는다.

자료: 대화 작업공간 artifacts/app-update-20261019/{changes.json,validation-summary.json,candidate-verification.json,server-publication.json,release-result.json,activation-guide.md}. 실제 관리자 구현의 이전 보안/비용/집계 검증은 artifacts/admin-monitor-20261019를 참조한다.

## 관리자 전용 운영 현황·공급자 실제 비용 — 2026-10-19 (로컬 구현, 미배포)

사용자 요청으로 운영 화면을 금액·짧은 갱신 상태·핵심 지표4개·일별 비용으로 간소화했다. UTC/청구서/집계 정의·수집 시각·성공/미확인 상세는 사용자가 안내를 펼쳤을 때만 보인다. 기본 화면에서 긴 설명이 숨겨지고 펼침/접힘·계정 전환 보호가 유지되는 UI6개 검증을 통과했으며 기존 UI6개를 대체한다. 새 빌드/배포는 아직 수행하지 않았다.


사용자가 앱 안의 관리자 공간을 선택했고 관리자 이메일·Firebase UID·OpenAI 프로젝트 ID를 직접 제공했다. 원본 소스에 설정→계정·백업→운영 현황을 구현했다. 서버가 확인한 capability가 있어야 메뉴가 나타나며, 직접 API도 기존 설치 증명·Firebase 철회 검증·계정 세션·정확한 issuer/UID 해시 허용목록을 요구한다. 비동기 비용 조회 뒤 권한을 다시 검사하고 로그아웃된 계정에는 금액을 반환하지 않는다. 클라이언트에 관리자 이메일 허용목록이나 관리자 키를 넣지 않는다.

대표 비용은 토큰 단가 계산이 아닌 OpenAI Costs API가 해당 프로젝트에 보고한 USD 합계다. UTC 일별/현재 UTC 월, 동기화 시각, 반영 지연과 최종 청구서·카드 결제액 및 Render 비용과의 차이를 표시한다. 15분 캐시·동시 요청 합치기·실패 1분 대기·이전 성공값 stale 표시·새 월의 이전값 차단을 적용했다. 연결/조회 실패는 0달러가 아닌 확인 불가이며, 극소 금액도 0처럼 반올림하지 않는다.

기존 AI 처리 로그에서 호출별 성공·실패·미확인·재시도·처리 시간을 별도 operations.sqlite에 숫자로만 누적한다. 중복 dispatch 방지·재시작 보존·32일 보관을 적용했다. 활성화 이전 자료를 만들어 넣지 않으며 노트·음성·계정·횟수 원장을 수정하지 않는다. 기본 비활성이고 외부 비용 조회/모델 호출/운영 환경 변경/권한 부여는 수행하지 않았다.

검증: TypeScript PASS, 관련 10묶음 117 PASS/0 FAIL/0 skip. 새 비용·권한·저장소·앱 UI·클라이언트 검증과 기존 계정 연결 통합51개를 포함한다. 공급자는 전부 모의이며 실제 AI 호출0. Expo doctor19/21 및 기존 패치 불일치 유지, 의존성 변경 없음. 실제 기기 UI 및 실제 Costs API 금액 대조는 아직 수행하지 않았다.

배포 경계: 서버 비용 조회용 관리자 키 등록·검토된 새 서버 파일 배포·앱 새 빌드 배포·실제 계정 검증이 남았다. 심사 전송된 v66에는 이 기능이 포함되지 않으며 해당 심사·내부 트랙은 변경하지 않았다. 운영 환경변수는 활성화 단계에서 운영자가 직접 입력한다. 자료: 대화 작업공간 artifacts/admin-monitor-20261019/{changes.json,implementation-result.json,monitor-tests-final.json,client-runtime-tests.json,connection-tests.json,activation-guide.md}.

## v66 만 16세 이상 정책·공개 개인정보처리방침 / 비공개 테스트 심사 전송 — 2026-10-19

사용자가 Play 대상 연령 구간을 만 16세 이상으로 결정했다. Console 타겟층은16~17/18+로 저장했다. 앱의 연령 라디오를 만16세 미만/16~18/19세 이상으로 맞추고 정책 버전2를 사용한다. 과거14~18 확인을16+로 추정하지 않는다. 기존 DB 행·성인 정책1 확인·서비스 최초 동의 시각을 보존하며, 과거 청소년은 명시적으로 다시 확인한다. 서비스 DB는 트랜잭션으로 schema3으로 이전하고 중단 시 되돌리는 회귀 검증을 통과했다. 노트·음성·이용 횟수를 초기화하지 않는다.

운영자가 Render Singapore, 결과TTL3600000(1시간), 신고사용1/TTL7776000000(90일), OpenAI입출력공유Disabled를 확인했다. 같은 개인정보처리방침을 설정의 읽기 전용 화면과 공개GET /privacy-policy에 준비했다. 인증·준비상태와 무관하게 방침을 열 수 있지만 다른 인증/AI 경로는 열지 않는다. 기존 AI 처리 안내의 국가·보관 문구와 안내 버전4를 맞췄다.

검증: TypeScript PASS; 202묶음2309PASS/기존2skip/FAIL0. 최초 단일 프로세스 전체 테스트 중단 후 순차 격리 묶음으로 전체 파일집합을 대조했으며 관련4묶음36개도 최종 문구에서 PASS다. Expo doctor19/21 및 기존 native-sync·expo/asset/sqlite 패치 불일치는 유지한다. 최종 소스431개 고정, 번들190개 앱 소스 일치, 이전 업로드 서명과 아이콘30개 픽셀 일치, 새권한0·개인자료포함0. v66 AAB SHA256 879afaf4f676527257694f3ff0d7874df5a860ff202bc9a34ba4aa48f7ba02c9 / 26181884bytes. 빌드의 오래된 방침 소스를 검사에서 찾아 업로드하지 않고 최종 소스로 다시 빌드했다. 공개 Android 클라이언트 입력은 v65에 이미 포함된 값과 완전히 동일함을 확인해 임시 복원했다. 새 인증정보를 만들거나 노출하지 않았다.

서버 컴파일 파일6개와 artifact.json만 기존 비공개 배포 브랜치에 반영했다. 사용자 명시 승인 후 commit 071ebb88e85347e0e61aa9125c098c8344b84c57 / artifact 269caeffaff713f9abaeaadf1bec29bac0f40c1e41b36db18a7b94c1db4b4993. Render 사설 화면·비밀값은 조회하지 않았고 최종 배포는 운영자가 직접 진행했다. 첫 배포의 이전 커밋 고정을 수정한 뒤 운영자가 Live를 확인했다. 2026-10-19 21:46 KST 공개 GET 검증에서 health/readiness 모두200 healthy/ready, privacy-policy200 및 검토 HTML 바이트 완전 일치를 확인했다. 인증·AI 호출은 수행하지 않았다.

Play에는 실제 제공된 화면2장을 여백을 넣은1080x1920으로 저장했고 제목·설명·아이콘·그래픽 등록이 완료됐다. 심사용 로그인 섹션은 완료이며 비밀번호는 읽지 않았다. 사용자 명시 승인 후 v65를 현재 Alpha 초안에서만 제외하고 v66만 저장했다. 콘솔 확인창은 라이브러리에서 다시 찾을 수 있음을 명시했다. 내부 트랙·번들 라이브러리 전역 삭제는 수행하지 않았다. 공개 개인정보 URL과 데이터 보안10유형을 최종 저장했다. 앱 이름 필드와 제출 목록은 ‘매일 오픽 - 나만의 오픽 답변’이다. 2026-10-19 21:49 KST 변경사항14개를 전송했고 제출 활동 ID1/검토 중을 확인했다. 자동 사전 검사는 마지막 관찰 시 진행 중이며 검사 통과 후 심사로 전송된다. Google 승인·비공개 테스터 제공은 아직 확인되지 않았다. 기존 내부테스트v65·프로덕션은 변경하지 않았다. OpenAI 공유 설정은 변경하지 않았으며 운영 프로젝트 Disabled 유지를 권장했다.

증거: 대화 작업공간 artifacts/closed-v66-age16-20261019/{closed-release-result.json,candidate-verification.json,full-tests-complete.json,privacy-tests-final.json,source-freeze.json,changes.json,server-publication.json,privacy-policy.html}. 실제 원본은 C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak.

## v62 계정·남은 피드백 확인 공통 시작 표지 / 내부 테스트 제공 — 2026-10-19

사용자 요청대로 첫 실행의 계정 확인과 첫 서버 이용 횟수 확인을 같은 매일 오픽 표지로 묶었다. 마이크 심볼·앱 이름·나만의 오픽 답변 문구 아래에 ‘계정을 확인 중이에요.’ / ‘피드백 남은 횟수를 확인 중이에요.’를 표시한다. 진행 바는 실제 두 단계와 현재 처리 중 표시만 보여주며 시간 기반 가짜 퍼센트나 최소 대기 시간을 추가하지 않는다. 진행 중인 구간은 밝기가 변하며 시스템 모션 줄이기를 따른다. 좁은 화면·큰 글자는 스크롤을 허용한다. 처음 로그인하지 않은 사용자의 로그인 화면과 이메일 인증·연령 가입 과정은 유지한다.

원인은 AccountEnrollmentBoundary가 서버 잔여 횟수 확인 전에 로컬 가입 확인 사본만으로 학습 화면을 열던 동작이었다. 이제 계정 세대별 첫 연결에서 서비스 확인·allowance·연결 작업 완료를 기다린 뒤 학습 화면을 연다. 알려진0회도 정상 확인 결과다. 이후에는 진입 상태를 유지하므로 v61의 포그라운드 조용한 동기화나 일시 오류가 녹음·노트 화면을 표지로 덮거나 새로 마운트하지 않는다. 서버가 가입 안내를 다시 요구하는 consent 상태는 기존 가입 화면으로 보낸다.

마지막 TypeScript와 변경 파일 git diff --check를 통과했다. 최초 잔여 횟수 확인 실패는 표지에서 재시도를 안내한다. 이전 가입 확인 기록이 있는 계정만 ‘저장한 기록 보기’를 직접 선택할 수 있다. 이는 기존 계정의 로컬 학습 접근만 유지하며 첫 진입은 답변노트로 연결한다. 정상 확인 완료는 기존 말하기 시작을 유지한다. 이 선택은 AI·결제 권한이나 이용 횟수를 만들지 않는다. 계정 세대·세션이 바뀐 뒤의 옛 재시도/로컬 보기 버튼은 동작하지 않는다. 계정 인증·저장소 오류의 기존 복구 경계와 사용자 자료 보존을 유지한다.

검증: 초기4묶음40PASS와 TypeScript PASS. 전체201묶음2302PASS/기존2skip 후 마지막 ‘횟수가 먼저 도착해도 연결 작업이 끝날 때까지 표지 유지’ 보강을 포함한 오프라인 기록 보기의 실제 답변노트 진입까지 보강한 같은4묶음41PASS로 대체 대조했다. 최신 합산은 중복 없이201묶음2303PASS/2skip/잔여FAIL0이다. 최초에 캐시가 있어도 학습 화면 미노출,0회 완료 허용, 후속 새로고침·오류에서 화면 유지, 신규 계정의 오프라인 우회 차단, 명시적 로컬 기록 선택, 이전 계정 액션 차단 및 실제 단계의 접근성 값을 검증했다. 실제 컴포넌트 기반320px/360px 계정·횟수·실패 화면을 브라우저 합성 레이아웃으로 검토했으며 네이티브 기기 캡처나 실기기 성능 측정으로 주장하지 않는다. 첫 미리보기 캡처는 일시 timeout 후 같은 API의 다음 캡처로 확인했다.

Expo doctor19/21 및 기존 native-sync·expo/expo-asset/expo-sqlite 패치 불일치를 유지한다. 의존성 설치·서버 배포·환경변수·요청 한도·AI·실결제·실가입·개인 음성 접근/삭제는 수행하지 않았다. 이름 매일 오픽·말하기 시작 탭·내 정보·v60 가입 연령 흐름·v61 동기화/차감 보호는 유지한다.

기존 업로드 인증서로 로컬 AAB62를 생성했다. 최종 SHA256 244df9fe4b9c4278c536379f8aa8c1efca193d3e2abe872fb43c8e54911269aa /26024217bytes. 첫 빌드는 마지막 진입 조건 보강 전 AccountEnrollmentBoundary가 들어간 것을 소스맵 검사에서 검출해 업로드하지 않고 같은 미업로드62를 최신 고정 소스로 다시 빌드했다. 오프라인 진입 탭까지 포함한 최종406개 소스 동결/실제 번들188개 앱 소스 일치/기존 서명 일치/개인 파일0/새 권한0을 확인했다. 최고 업로드61 확인, 기존 내부 트랙4700984984265510346 release39에62만 출시했다. 최신62/활성/내부 테스터에게 제공됨/10월19일오후5:00/검토되지 않음을 확인했다. 기존 테스터·참여 링크를 유지하고 Alpha·프로덕션은 변경하지 않았다. 최종 출시 확정과 SHA256은 release-result.json 및 released-console-observation.txt에 기록한다.

증거 위치: 대화 작업공간 artifacts/internal-v62-startup-20261019/{changes.json,source-freeze.json,focused-tests.json,full-tests.json,final-startup-tests.json,validation-summary.json,candidate-verification.json,ui-preview.html}. 실제 개발 원본은 C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak이다.


## v61 계정 동기화 지연·피드백 동시성 / 내 정보 정리 — 2026-10-19

앱 복귀 시 계정 이용 횟수 확인이 오래 걸리고 피드백 요청과 충돌할 수 있다는 사용자 보고를 조사했다. 기존 ProfileServices는 복귀마다 refresh 또는 Play restore를 수행했고, AccountServerConnection은 읽기 중 기존 allowance를 지웠다. AccountExperience는 다른 종류의 동시 작업을 ACCOUNT_OPERATION_BUSY로 거절했다. 특히 controller.getIdToken은 전후 auth.current를 호출했고 Android current가 각각 getIdToken(true)를 수행하므로 ProfileServices의 강제 토큰 요청까지 포함해 한 요청에 불필요한 토큰 갱신이 반복될 수 있었다. 기존 중복 차감 방어와 별개로 처리 중 오류·추가 동기화·숫자 대신 회전 표시가 나올 수 있는 구조였다. 실제 휴대폰에서의 지연 시간은 측정하지 않았다.

변경: SDK의 currentIdentity로 토큰 전후 issuer/UID를 대조하고 getIdToken(false)를 사용한다. 최초 복원은 기존의 신선한 인증 경계를 유지하며 서버는 모든 요청의 Firebase 서명·만료·철회·계정 세션을 계속 검증한다. 포그라운드 복귀는 이전 상태가 active가 아닐 때만 resume을 호출하고, 60초 내 성공 상태가 있으면 불필요한 재조회를 생략한다. resume은 Play restore나 상품 조회를 실행하지 않는다. 초기 연결/실패 재시도는 그대로 두고 정상 재조회 때 기존 서버 확인 숫자를 표시한다. 알 수 없는 횟수에만 로딩 아이콘을 표시하며 0은 유효한 숫자로 유지한다. 실패는 AI 권한을 차단하고 자동 재시도하지 않는다.

runAnswer는 진행 중인 상태 확인을 기다린 뒤 피드백 사전확인·실제 처리·마지막 잔여 횟수 조회를 같은 계정 작업 안에서 수행한다. 처리 도중 앱 복귀는 추가 요청을 시작하지 않는다. 최근의 유효한 표시 상태가 있으면 사전확인의 중복 GET을 생략하되 실제 AI admission/동의/무료·유료 차감은 항상 서버가 결정한다. 완료 뒤 설치형 beta 이벤트에 의한 계정 중복 조회를 제거했다. 생성·저장 실패를 자동 재실행하지 않으며 최종 횟수 조회 실패로 이미 저장한 결과를 지우지 않는다. 같은 내구성 작업ID/녹음의 재시도와 서버 멱등성은 유지한다.

프로필의 빈 사진·닉네임 미설정 문구를 제거했다. 이메일과 연결 방식을 표시하며 일반 화면 헤더도 이메일을 사용한다. 탭과 화면 이름은 내 정보로 바꾸고 관련 계정·구독·뒤로 가기 안내도 일치시켰다. 이름·사진을 새로 수집하거나 저장한 개인정보를 삭제하지 않았다. 매일 오픽 브랜드·말하기 시작 탭·v60 연령 가입 흐름은 유지한다.

검증: 전체200묶음2293테스트PASS/기존2skip 후 마지막 중복 GET 최적화와 서버 동의 철회 사례를 포함한 핵심2묶음60PASS를 같은2묶음 결과와 대체 대조했다. 중복 합산 없이 최신2294PASS/2skip/200묶음/잔여FAIL0. 인증 중 계정 전환, 짧은 복귀 네트워크0, 복귀 시 구매 복원0, 지연된 조회와 피드백의 순서, 피드백 중 복귀 요청0, 동일 작업 차감1회, 마지막 조회 실패 시 결과 보존, 캐시가 있어도 서버 동의 철회 시 upstream0을 검증했다. 마지막 TypeScript/변경 파일 git diff --check PASS. 첫 단일 프로세스 검증은 완료 기록 없이 종료했고 초기 집중 검증의 UI 기대값3건은 새 동작에 맞춰 갱신 후 전체에서 통과했다. Expo doctor19/21 및 기존 native-sync·expo/asset/sqlite 패치 불일치는 유지한다. 외부 AI·실결제·실가입·사용자 음성 접근/삭제는 실행하지 않았다.

로컬 서명 AAB61: SHA256 e68e54ff44a6ffdf1e211ce714e05b4780bf71eace1393303f31cb03cf2d7c9d /26022049bytes. 최종405개 실행 소스 해시와 번들187개 앱 소스가 일치하고 기존 업로드 인증서·매일 오픽 리소스·debuggable=false·개인DB/백업/키0·새권한0을 확인했다. 최고 업로드60 확인 후 기존 내부 트랙4700984984265510346 release38에61만 출시했다. 최신61/활성/내부 테스터에게 제공됨/10월19일오후3:58/검토되지 않음을 확인했다. 기존 참여 링크·테스터를 유지하고 Alpha·프로덕션은 변경하지 않았다. 계정 서버 코드·환경·리소스·요청 한도·결제 활성 조건은 변경하지 않았다.

검증 증거: 대화 작업공간 artifacts/internal-v61-status-20261019/{changes.json,source-freeze.json,candidate-verification.json,full-tests.json,final-core-tests.json,validation-summary.json}. 배포 확정 상태는 release-result.json 및 released-console-observation.txt를 따른다.


## v60 가입 시 연령 확인·청소년 안내 / 내부 테스트 제공 — 2026-10-19

사용자 승인대로 이메일 가입 단계에서 연령대를 선택하고, Google 간편 로그인은 계정에 서버 확인 기록이 없는 최초 이용에서만 연령대를 확인한다. 생년월일·신분증을 수집하지 않는다. 선택 화면은 ‘연령대를 선택해 주세요 / 연령에 맞는 서비스 제공을 위해 확인해요.’와 라디오 카드로 구성한다. 근거가 불명확한 특정 법률의 의무라고 표시하지 않는다. 만14세 미만은 가입 불가 팝업, 만14~18세는 별도 청소년 이용 안내와 ‘보호자와 확인하고 이용 허락을 받았어요’ 단일 버튼, 성인은 추가 청소년 팝업 없이 공통 서비스 안내 동의로 진행한다. 프로필의 중복 연령/동의 UI를 제거했고 설정에 ‘연령대 변경’을 추가했다. 매일 오픽 이름과 말하기 시작 탭을 유지한다.

이메일 가입 선택은 인증 메일 발송 전 Firebase issuer/UID별 로컬 기록에 보존한다. 메일 인증 후 명시한 선택을 서버에 한 번 전달하며, 응답 불명·재시작 상태에서는 자동 재전송하지 않고 상태 재조회 후 사용자의 다시 확인으로 진행한다. 기존 서버 확인 기록은 재로그인에서 선택 화면을 생략한다. 서버 확인 기록의 로컬 사본은 오프라인 로컬 학습만 유지하며 AI/결제 권한을 주지 않는다. 연령/보호자 확인은 본인 진술 기록이며 실명·보호자 신원 검증이나 보호자의 실제 동의 입증으로 취급하지 않는다.

설정의 수정은 기존 인증 경로를 사용하는 POST /api/v1/account/service/age에서 처리한다. 정확한 본문/명시 확인/기존 확인 기록/수정 전 타임스탬프를 검증하고 같은 값의 재시도는 멱등 처리한다. 기존 서비스 동의 버전과 동의 시각, 무료/유료 이용 횟수, 결제 활성 조건은 유지한다. 기존 개인 DB·녹음·계정 데이터 초기화나 삭제를 수행하지 않았다.

실제 최신 개발 원본 C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak에28개 구현/테스트 파일 적용. TypeScript 및 전체200묶음2286테스트 통과, 기존2테스트 skip. 이번 변경 범위 git diff --check 통과. 전체 diff 검사에는 기존 LearningTransferSection.tsx EOF 공백 경고가 남는다. Expo doctor19/21과 expo/expo-asset/expo-sqlite 패치 불일치 및 native 설정 동기화 안내는 기존 상태다. 의존성 설치·변경 없음. 실제 컴포넌트 기반320/360px 합성 레이아웃 검토를 수행했고 실제 휴대폰 설치/신규 가입/실AI 호출은 수행하지 않았다.

기존 업로드 인증서로 로컬 AAB60 빌드. 405개 소스 동결 및 실제 번들187개 앱 소스 일치, 새 권한0, 개인DB/백업/서명키 포함0, 매일 오픽 런처 리소스 포함 확인. SHA256 ae0302f33b23e8a38dfb4314056b4a9475b28779f6e4e77b960d8713ea59c410 /26020563bytes. Console 최고 업로드59 확인 후 내부track4700984984265510346 release37에60만 출시. 최신60/활성/내부 테스터에게 제공됨/10월19일오후3:15/검토되지 않음을 확인했다. 기존 참여 링크와 테스터를 유지하고 Alpha/프로덕션은 변경하지 않았다. Play 경고1개는 기존 가독화 파일 미첨부 안내다.

기존 Render 계정 서버 srv-db9j7ndg1s2s738ts8mg의 비공개 배포 브랜치에 검토한 실행 파일8개와 artifact.json만 게시했다. commit4499267997ac35bb84d0321aea48e1d00d58be6d / artifact f15e96b56fee4923dd6f6f79a5c89fe3d5655a42486804907b8ab2ddc31effe0 / deploy dep-dbara1tg1s2s73d7fasg live. 연령 수정 경로 외에는 기존 요청의 매일 오픽 브랜드 문구 반영이다. /health·/readiness 모두200, 공개 계정 삭제 페이지 브랜드 확인. 환경변수·과금·리소스·모델·비밀값을 변경하지 않았다.

상태/빌드/검증 기록은 이 대화 작업공간 artifacts/internal-v60-onboarding-20261019/의 release-result.json, candidate-verification.json, validation-summary.json, full-tests.json, source-freeze.json, changes.json, server-publication.json에 있다.


## v59 말하기 시작 탭·연령 선택 UI 개선 / 내부 제공 — 2026-10-19

사용자 요청에 따라 최신 원본의 ProfileApp 시작 탭을 말하기로 변경했다. 연령 선택을 둥근 카드와 선택 표시로 정리하고, 긴 본인 진술·개인정보·청소년 AI·결제 설명 및 계정 서비스 전문은 별도 ‘서비스 이용 안내’ 화면으로 옮겼다. 프로필 동의 화면과 설정 > 개인정보·데이터에서 다시 열 수 있다. 청소년을 선택했을 때 필요한 보호자 허락 확인은 유지한다. 만14세 미만/청소년/성인 구분, guardianPermission, 서비스 동의·서버·결제 승인 조건과 버전은 바꾸지 않았으며 열람만으로 동의하지 않는다. 앱 이름은 사용자 확인대로 ‘매일 오픽’을 유지한다.

최신 원본 TypeScript 및 기존/보강 7묶음97테스트PASS. 기존 나이 변경/보호자 확인/계정 전환 초기화/연타/닫기 및 새 안내 읽기 전용·숨김·닫기를 확인했다. 초기 검토 사본의 브랜드 테스트2개는 복사하지 않은 Android 소스 파일 때문에 실패했으며 누락을 보완한 후 브랜드3개와 실제 원본 전체 해당97개가 모두 통과했다. 실제 컴포넌트를 사용한320px청소년/360px성인 브라우저 레이아웃 검토를 했으며 네이티브 기기 검증으로 주장하지 않는다. Expo doctor19/21 및 expo/asset/sqlite 기존 patch mismatch/native-sync 경고는 v58과 동일하다. 의존성을 설치하거나 바꾸지 않았다.

기존 업로드 서명의 오프라인 로컬 AAB59 생성,401소스 동결/183bundle소스 일치/새 권한0/개인DB·백업·키0/매일 오픽 리소스 포함을 확인했다. SHA256 8cad5328d5ab72638f38e8c00068be2ee63555e48904feac637043c7dbdb3688 /26012074bytes. 실제 Console 최고 업로드58/내부58 확인 후 내부track4700984984265510346 release36에59만 출시했다. 활성/최신59/내부테스터에게제공됨/게시표기10월19일오후2:22검토되지않음 확인. 기존 테스터/참여링크 유지. Alpha/프로덕션/서버/결제활성/사용자자료는 바꾸지 않았다. 휴대폰 업데이트/실가입/로그인/실AI는 이번 작업에서 실행하지 않았다.

코드 적용·빌드·업로드 승인 검토가 이번 턴 정상 처리되어 이전 v59 차단 기록은 해소됐다. 단, 마지막 배포 확인 캡처 첨부는 계정정보가 포함될 수 있다는 자동 승인 검토 거부에 따라 생략했으며 다른 경로로 우회하지 않았다. 상태·빌드·검증: 작업공간 `artifacts/internal-v59-speaking-20261019/`의 release-result.json/candidate-verification.json/original-tests.json/source-freeze.json 및 released-console-observation.txt.

## v58 매일 오픽 이름 변경 / 내부 테스트 제공 — 2026-10-19T13:31:32+09:00

사용자의 내부 테스트 배포 요청으로 기존 서명의 로컬 오프라인 AAB 버전58을 빌드하고 내부 트랙4700984984265510346의 release35에 출시했다. Console에서 최신58/활성/내부 테스터에게 제공됨/검토되지 않음을 확인했다. 런처 이름과 앱 표시 문구는 매일 오픽이다. 기존 참여 링크와 테스터를 유지한다.

검증: 앞선 TypeScript 및 관련10묶음117테스트 통과 소스와 현재400개 동결파일 해시 일치, bundle 내 앱 소스182개 일치, merged 런처 리소스 매일 오픽, 기존 업로드 인증서 일치, 개인DB/백업/키/서버·DEV 소스0, 새 권한0을 확인했다. AAB SHA256 3ecd6c25e120c816c8e77bd12c4bd8b01c9ca5b358cec54b7b18ff490b304bac / 26010796 bytes. 설치된 휴대폰 업데이트·실제 로그인은 이번에 수행하지 않았다. 서버/Alpha/프로덕션/결제 활성 상태는 바꾸지 않았다. 증거는 대화 작업공간 artifacts/maeil-opic-20261019/internal-v58/이다.

## 표시 브랜드 변경 — 2026-10-19

표시 이름은 `src/config/brand.ts`의 `BRAND_NAME='매일 오픽'`이며 기본 소개는 `나만의 오픽 답변`이다. Expo name과 Android app_name을 함께 맞췄다. 최신 계정/설정/문의/구독 화면과 서버가 렌더링하는 삭제·초대 페이지의 문구도 변경했다. 신규 백업 파일의 접두사만 변경하며 기존 저장 폴더/복원 시작 URI/확장자/암호화 포맷은 유지한다. 기존 사용자의 저장 자료를 수정하거나 마이그레이션하지 않는다.

스토어 제목은 `매일 오픽 - 나만의 오픽 답변`; 정확한 등록 문구는 [STORE_LISTING_KO.md](STORE_LISTING_KO.md). Firebase/Google 로그인 공개 표시명과 Play 구독 표시명은 실제 Console에 저장했다. 코드 변경은 앱과 서버의 다음 배포에서 반영되며 이번에 새 버전을 출시하지 않았다. 최신 원본의 TypeScript와 관련 117개 테스트가 통과했다. 상세 상태는 STATUS.md의 2026-10-19 표시 브랜드 항목을 따른다.

## v57 가입 비밀번호 짧은 규칙·구체적 오류 안내 / 내부 제공 — 2026-10-19T13:07:20+09:00

사용자 요청에 따라 가입 비밀번호 입력 바로 아래에 8~128자 · 특수문자 사용 가능 한 줄을 표시한다. 입력이 짧으면 8자 이상 입력해 주세요., 길면 128자 이하로 입력해 주세요.로 바꾸며 빨간색/접근성 오류를 제공한다. 확인값 불일치는 비밀번호가 일치하지 않아요.로 별도 표시한다. 해당 조건을 만족하지 않으면 버튼과 실제 제출을 모두 막는다. 가입 입력의 기존 maxLength128에 의한 조용한 잘림은 저장되지 않도록 수정했다. 129자 이상 입력도 오류를 보고 고칠 수 있으며 매우 큰 입력의 화면 제한4096자에 도달하더라도 가입 길이 위반으로 차단된다. 글자 종류·대소문자·공백·특수문자를 임의로 제한/정규화/trim하지 않는다.

기존 앱 가입 기준8~128을 공용 TypeScript 규칙으로 묶어 기존 설정 가입 화면과 Firebase adapter에 적용하고 Android native 가입 경계도 최대128로 맞췄다. 기존 계정 로그인/재인증에 가입 길이 규칙을 강제하지 않는다. Firebase Console 정책을 읽기 전용으로 확인: 알림/최소6/최대4096/문자조합 조건 없음/로그인 강제 업그레이드 없음. Cloud 정책·암호 재설정 서비스·자격증명·권한을 변경하지 않았다. 이 안내는 앱 가입 기준이며 Firebase 전체 정책이8~128로 바뀐 것은 아니다.

검증: 가입 화면·기존 계정 화면·adapter 포함 4묶음/99PASS/FAIL0, TypeScript/diff검사 통과. 7/8/128/129자, 구체적 길이 오류, 특수문자·공백 정확한 보존, 불일치·입력 정리·연타 및 기존6자 계정 로그인 호환을 확인했다. 초기 수정 스크립트는 같은 maxLength 패턴2개를 감지해 실제 파일을 바꾸기 전에 중단됐고 정확한 요소로 한정한 뒤 적용했다. 기존 업로드 서명의 오프라인 AAB57 빌드 및397소스 동결/182bundle 소스 일치/개인자료·키·서버·DEV소스0/새 권한0을 확인했다. SHA256 003dc06528677a2c8f089902acdfb5d6189c7a798e9faf66229e68179e2c6974, 26017844bytes.

실제 Play: 최고 업로드56/내부56을 확인하고 내부 track4700984984265510346 release34에57만 출시했다. 실제 활성/최신57/내부테스터에게제공됨/검토되지않음 확인. 게시 표기 10월 19일 오후 1:06 검토되지 않음. 기존 테스터·링크 유지. Alpha v52 초안/프로덕션/상품/서버48회·인증 설정은 변경하지 않았다. 휴대폰 업데이트·실가입·실제 비밀번호 조회·수집·캡처는 이번에 실행하지 않았다. 업데이트 후 가입 화면에서 짧은 규칙과 오류 안내를 사용자가 확인할 수 있다.

## 인증 메일 한국어·VERORY 공개 이름 정리 / 맞춤 템플릿 제한 — 2026-10-19T12:58:31+09:00

사용자가 인증 메일의 발신 앱 식별 개선을 요청했다. 실제 Firebase verory Authentication 템플릿은 영어/발신자 이름 없음/기본 제목 Verify your email for %APP_NAME%였고, 일반 설정 공개용 이름은 프로젝트 기본 이름이었다. 템플릿 기본 언어를 한국어로 저장하고 재접속 후 유지됨을 확인했다. 공개용 이름은 VERORY로 저장됐음을 Console에서 확인했다. 공식 도움말상 %APP_NAME%는 이 공개용 이름을 사용하므로 기본 제목은 VERORY의 이메일을 인증하세요., 서명은 VERORY팀으로 해석될 설정이다. 새 메일의 실제 발송·수신·표시 검증은 아직 미실행이다.

발신자 VERORY/제목 [VERORY] 이메일 주소를 인증해 주세요/회신 support.dksoft@gmail.com을 저장하려 했으나 Console이 현재 이 프로젝트에서는 이메일 템플릿 업데이트를 사용할 수 없습니다라며 거부했다. 저장 실패 후 원래 발신자 없음/회신 noreply/기본 한국어 제목임을 확인했다. 해당 세 항목을 완료로 취급하지 않는다. 이메일 인증 본문은 Console에서 비활성 편집 항목이며 기본 한국어 문구를 사용한다. 차단 사유의 세부 원인은 미확인이고 다른 API·키·SMTP·도메인으로 우회하지 않았다. 지원 문의를 대신 발송하지 않았다.

실제 완료: 한국어 기본 언어, 공개용 이름 VERORY. 접근/설정 제한: 맞춤 발신자·제목·회신 저장. 코드·APK·서버·인증 공급자·키·권한·도메인·테스터·상품·실제 메일 발송 변경0. 현재 내부 제공 버전56 유지, 이 설정에는 앱 업데이트가 필요하지 않다. 사용자 다음 확인은 앱에서 인증 메일 다시 받기를 직접 눌러 새 메일의 한국어/VERORY 표시를 확인하는 것이다. 맞춤 템플릿은 Console 안내 Firebase 지원 링크에서 제한 확인이 필요하다. 수신 메일의 인증 링크·계정·암호는 읽거나 기록하지 않았다.

근거: https://support.google.com/firebase/answer/7000714?hl=ko 및 artifacts/closed-beta-20261019/email-template-korean-saved.png, email-template-update-blocked.png, email-branding-result.json.

## v56 가입 비밀번호 확인 추가 / 내부 제공 — 2026-10-19T12:54:22+09:00

사용자의 가입 화면 지적을 반영해 이메일 가입에만 비밀번호 확인 입력을 추가했다. 기존 비밀번호 8자 이상 조건과 두 값의 정확한 일치를 만족해야 가입 버튼이 활성화되고 SDK 호출 전에도 같은 조건을 확인한다. 확인 입력이 있되 서로 다르면 비밀번호가 일치하지 않아요 한 줄을 표시한다. 키보드 다음은 확인 입력으로, 완료는 검증 후 가입으로 연결한다. 로그인/비밀번호 찾기에는 확인 입력을 추가하지 않았다. 두 입력 모두 마스킹하며 제출 직후·오류·닫기·모드 변경·백그라운드·재열기에 정리한다. 확인값은 서버로 보내거나 저장하지 않는다.

검증: 관련 화면 2묶음/55PASS/FAIL0, TypeScript/diff 검사 통과. 누락·불일치/첫 암호 재수정/키보드 제출/연타/오류/두 비밀 입력 정리를 확인했다. 테스트 준비 함수가 이미 입력을 채운 상태에서 빈 값을 기대한 테스트 오류 1건을 고친 후 재실행한 최종 결과만 집계했다. 이전 v55 전체 198묶음/2258PASS/제외2 결과는 별도 이력이며 이번 한 필드 수정으로 전체 실행을 반복하지 않았다. v55 대비 앱 실행 소스 변경은 EmailLoginDialog.tsx 한 개다. 기존 서명 AAB56 빌드,396소스 동결/181bundle 소스 일치/개인자료·키·서버·DEV소스0/새 권한0 확인. SHA256 cbce6d32c690ed1fe6d001cbc05865afc4063c662d0f4cbfaa516133e9853121, 26016765bytes.

실제 Play: 최고 업로드55/내부55를 확인하고 내부 track4700984984265510346 release33에56만 출시했다. 실제 활성/최신56/내부테스터에게제공됨/검토되지않음 확인. 게시 표기 10월 19일 오후 12:53 검토되지 않음. 기존 테스터·참여 링크 유지. Alpha v52 초안/프로덕션/상품/서버/인증 설정은 변경하지 않았다. 휴대폰 업데이트·실가입·인증메일 수신은 이번에 실행하지 않았으며 비밀번호를 조회·촬영·기록하지 않았다. 사용자가 기존 내부 테스트를 업데이트해 가입 화면의 비밀번호/비밀번호 확인 두 입력을 확인하면 된다.

## v55 이메일 가입·최초 인증·비밀번호 로그인 완성 / 내부 제공 — 2026-10-19T12:07:29+09:00

사용자는 비밀번호 없는 링크 방식 대신 가입 후 최초 이메일 인증+이후 비밀번호 로그인을 선택했다. 기존 미리 등록한 계정만 로그인 가능한 불완전한 공개 UI에 가입하기/비밀번호 찾기를 추가했다. 가입하고 인증 메일 받기에서 기존 Firebase SDK로 계정을 만들고 주소 확인 메일을 요청한다. 메일 요청에 실패해도 가입된 미인증 계정과 재발송 경로를 유지하며 새 가입을 반복하지 않는다. 미인증 계정은 vault/AI 토큰을 열지 않고 메일의 링크를 확인한 뒤 인증 완료했어요를 눌러 SDK reload/token 검증 후 자료를 연다. 자동 계정 합치기/이메일만으로 소유권 부여/심사 우회/새 공급자/권한/키는 추가하지 않았다.

실제 사용자 화면의 실패 문구만으로 잘못된 암호/미등록 계정/네트워크 중 원인을 단정하지 않았다. 별도로 코드에서 모든 인증 시도에 #invalidate가 로그인 입력창까지 unmount시키던 구조를 확인했다. configured=true이고 인증 계정이 없는 동안에는 key 없는 같은 로그인 루트만 유지해 비공개 자료는 닫고 메일 입력/실패 안내/재시도를 보존한다. EmailLoginDialog는 자신의 정상적인 generation 증가를 허용하고 이후의 다른 계정 전환·닫기·취소의 늦은 결과는 무시한다. 최소 연령 체크를 성인 선언으로 취급하지 않으며 최초 서비스 동의/청소년 보호자/결제 정책은 유지한다.

검증: 중요4묶음101PASS 및 전체 오프라인 198묶음/2258PASS/제외2/FAIL0, TypeScript/diff검사 통과. 가입 인증 메일 성공·실패/재발송/미인증자료차단/인증후원본유지/비밀번호찾기비열거응답/로그인루트유지/다른계정generation 차단을 포함한다. 최초 전체 실행은 결과파일 없이 종료돼 성공으로 세지 않았고, 메모리 제한·재활용하는2worker 방식으로 완료한 결과만 집계했다. 기존 업로드 서명으로 로컬 AAB55 빌드 및396소스 동결/181bundle 소스일치/개인DB·백업·키·서버·DEV소스0/새권한0 확인. 변경 소스는 AccountAppBoundary/VaultAccountController/ProfileAccountSection/EmailLoginDialog4개다. SHA256 396c992cf8eb46b1d37e6a533c7484fa9bb8ceb83073cf7422c2efb29723afcc/26016443bytes.

실제 Play: 최고 업로드54/내부제공54 재확인 후 내부track4700984984265510346 release32에55만 업로드, 오류0/기존가독화파일경고1개 후 저장 및 출시. 실제 활성/최신55/내부테스터에게제공됨/검토되지않음 확인, 게시표기 10월 19일 오후 12:06 검토되지 않음. 기존테스터/참여링크 https://play.google.com/apps/internaltest/4700984984265510346 유지. Alpha v52 초안/프로덕션/상품/서버48회/인증공급자설정은 변경하지 않았다. 실제 계정 생성·인증 메일 발송/수신·휴대폰 로그인은 사용자 직접 확인 대기이며 합성/배포 결과를 실제 메일 성공으로 보고하지 않는다. 비밀번호는 채팅/로그/캡처로 수집하지 않았다.

사용자 다음 경로: 업데이트 > 만14세이상체크 > 메일로로그인 > 처음이라면가입하기 > 본인이 메일과VERORY전용비밀번호 입력 > 가입하고인증메일받기 > 메일링크 > 인증완료했어요. 이후 같은계정은 비밀번호로그인만 사용한다. 실제 심사용 전체기능 접근/무료횟수 및 공개개인정보처리방침/데이터보안의 계정생성방식(password+OAuth) 선언은 정식·비공개 심사 제출 전 별도 확인이 남는다.

## v54 첫 로그인 화면 개선 내부 테스트 실제 제공 — 2026-10-19T11:40:57+09:00

사용자의 내부 테스트 반영 지시에 따라 실제 Git HEAD02c96d3/기존 누적 변경을 보존했다. Console 최고 업로드/내부 제공53을 재조회한 뒤54를 선택했다. v53 소스 동결과 비교해 실행 변경은 ProfileAccountSection.tsx 단1개이며 직전6묶음74PASS/TypeScript 검증 당시 해시와 정확히 일치해 변경 없는 검사를 반복하지 않았다. 만14세 이상 한 줄 확인, 메일로 로그인 버튼, 간편 로그인 제목/원형Google아이콘 및 중간선택팝업 생략을 포함한다. 이 체크를 성인/보호자 허락으로 추정하지 않으며 최초 계정 서비스 이용 안내의 연령대/청소년 보호자 확인/결제 제한은 유지한다.

기존 설정/업로드 서명을 사용한 오프라인 로컬 AAB 빌드,396소스 동결/181실제bundle 소스 일치/직접로그인 소스 포함/서버·DEV·개인DB·백업·키파일0/새권한0을 확인했다. versionCode54/SHA256 2ba2ec45951786214d2a6a13c360aac4a15b948d11707a388bf61073a09ad3bd/26015056bytes. 기존 서명/학습·녹음·백업 모듈/계정 소유권 분리/서버48회/모델·상품은 유지했다.

실제 Console 내부 track4700984984265510346 release31에54만 업로드하고 오류0/기존가독화파일 경고1개 확인 후 저장 및 출시를 완료했다. 실제 상태 활성/최신54/내부 테스터에게 제공됨/검토되지 않음, Console 게시 표기 10월 19일 오전 11:40 검토되지 않음. 기존 테스터 목록과 참여링크 https://play.google.com/apps/internaltest/4700984984265510346 유지. Alpha v52 초안/프로덕션/판매/서버/인증설정 변경0이며 휴대폰 업데이트·이메일/Google 실로그인·새AI·복원·결제는 이번턴 미실행이다. 해당 실제 단말 성공은 배포 제공 성공과 구분한다. 증거 internal-v54-console.txt/internal-v54-released.png/internal-v54-release-result.json 및 .local-beta/internal-v54-20261019/에 보존했다.

## 로그인 첫 화면 직접 진입·최소 연령 확인 간소화 — 2026-10-19T11:30:44+09:00

사용자가 제안한 메일 아이콘+메일로 로그인, 작은 간편 로그인 제목, 원형 Google 아이콘을 welcome 첫 화면에 직접 배치했다. 일반 로그인 버튼 및 중간 provider 선택 팝업을 거치지 않고 각 인증 절차로 이동한다. 기존 프로필/복구 화면의 제공업체 선택과 인증 메일 동작은 보존했다. 현행 앱 정책은 청소년을 일괄 제외하지 않으므로 만19세 필수 체크로 바꾸지 않았다. 로그인 전 확인만 만14세 이상입니다 한 줄로 줄였으며 확인하지 않거나 다시 해제하면 캐시된 버튼 이벤트도 SDK를 호출하지 못한다. 이 최소 연령 체크로19_plus/보호자허락을 추정하거나 서버에 저장하지 않는다. 처음 계정 서비스를 연결할 때의 실제14~18/19이상 구분, 청소년 보호자 AI 허락 확인, 미성년자 결제 제한 및 서버 age receipt 검증은 그대로 유지한다.

검증: 직접 메일 진입, 직접 Google chooser, 최소 연령 미확인/해제 후 오래된 이벤트 차단과 연타 차단을 포함해6묶음74PASS, TypeScript PASS, 변경 파일 diff 형식 검사 통과. 신규 테스트의 PNG 모형/중복 모형 선언 오류를 수정한 최종 파일 기준으로 재검증했다. 실제 기기 화면·로그인·Play 빌드/업로드/배포는 이번 턴 미실행이다. 현재 실제 내부 제공 버전은 직전v53이며 이 새 첫 화면은 아직 포함되지 않는다. 다음 후보 빌드에 반영해야 한다. 기존 DB·녹음·계정·자격증명·서버48회·상품·Alpha 초안 변경0.

## v53 이메일 로그인 추가·기존 내부 테스터 실제 제공 — 2026-10-19T11:06:10+09:00

최신 사용자 승인에 따라 이메일·비밀번호 로그인 선택지를 기존 로그인 팝업의 원형 봉투 아이콘으로 추가했다. 새로운 회원가입 화면·공용 마스터 암호·심사 우회·계정 합치기를 추가하지 않았다. 사전에 Firebase에 등록한 이메일 계정을 기존 Firebase SDK로 인증한다. 이메일 미인증 사용자는 자료 진입 전에 인증 메일 보내기/인증 상태 확인으로 본인이 인증해야 한다. 새 form은 비밀번호를 제출·오류·닫기·백그라운드·재열기 때 정리하며 취소 후 stale 제출·계정 generation 변경·연타를 차단한다. 기존 Google 버튼 계정 선택 수정도 포함했다. age gate 및 14세 미만/청소년 결제 제한은 이번에 변경하지 않았다. Firebase VERORY Console의 이메일/비밀번호와 Google 두 공급자는 이미 사용 설정됨이어서 외부 인증 설정 변경0이다. 심사용 자격증명 생성/조회/계정 추가·실로그인은 아직0이다.

검증: 신규 이메일 form 안전 동작 포함 10묶음208PASS, TypeScript PASS. 기존 소유권·자료 격리·취소·서버 password 토큰 서명/만료/이메일확인·미성년자/횟수/보존 회귀를 포함한다. 기존 서명을 사용한 오프라인 로컬 내부 Play AAB v53 빌드 및 396소스 동결/181bundle 소스 일치/이메일 form 포함/서버·DEV·개인DB·백업·키파일0/새권한0을 확인했다. SHA256 9311971e33ad02af40791e1f30b81edd78090f021c46155b05d86365d61d47d8, 26014236bytes. 첫 빌드는 과거 C:/Temp 임시 Firebase 설정 파일이 없어 실패했으며 내용 출력 없이 해시가 정확히 같은 기존 작업폴더 보존본으로 경로만 바꿔 정상 완료했다. 설정 값/키를 새로 만들지 않았다.

실제 Play 완료: 최고 업로드52/기존 내부50을 재조회한 뒤 v53을 내부 track4700984984265510346 release30에 업로드했다. 기존 아티팩트50을 포함하지 않고53만 출시했다. Console 오류0/가독화 파일 경고1개를 확인하고 승인된 저장 및 출시를 완료했다. 2026-10-19 11:05KST 게시, 실제 상태 활성/최신53/내부 테스터에게 제공됨/검토되지 않음이다. 기존 테스터와 참여 링크 https://play.google.com/apps/internaltest/4700984984265510346 유지. 제출 수락만으로 완료 판정하지 않았다. 실제 단말 업데이트·계정 생성·이메일 로그인/피드백/결제는 이번에 미실행이다. 기존 Alpha v52 초안·프로덕션·상품 초안·48회 서버 설정은 변경하지 않았다. 비공개 심사용 최신본에는 이후53을 사용해야 한다.

후속 사용자 직접 단계: Firebase VERORY Authentication > 사용자 > 사용자 추가에서 수신 가능한 심사 전용 이메일과 VERORY 전용 비밀번호를 직접 생성한다. 값은 채팅/로그에 보내지 않는다. 내부 테스트 업데이트 후 로그인 > 봉투 > 연령 확인 > 이메일 로그인, 인증 메일 보내기 > 메일의 인증 링크 > 인증 상태 확인, 최초 계정 서비스 이용 안내까지 진행한다. 리뷰 자격증명은 Play 로그인 세부정보에 직접 입력해야 하며 무료횟수/심사 접근 보장은 별도 확인 전 완료로 표시하지 않는다. Google 기본 ID 토큰에는 나이/생일이 없고 현재 자가 연령 선언은 Google 제공 정보가 아니다. 현행 법상 동의가 필요한14세 미만 개인정보 처리의 법정대리인 동의 확인과 현재 앱 정책을 구분해 안내했다. 세 개 선택지의 독립 화면 자체가 모든 앱에 공통 의무라고 단정하지 않는다. 재로그인/첫 이용 안내의 중복 확인은 후속 UX 개선 대상으로 남긴다.

## Google 로그인 다른 계정 선택 수정 — 2026-10-19T10:45:28+09:00

사용자 제공 화면에서 기존 Google 계정 하나의 확인창만 표시됐으며 실제 native 경로 signInGoogleAuthorized가 GetGoogleIdOption의 authorizedOnly=true를 사용함을 확인했다. 일반 로그인 버튼을 공식 GetSignInWithGoogleOption으로 전환하고 기존 JS 브리지 이름은 호환성을 위해 유지했다. 기존 계정 확인용 하단 시트가 새 계정 선택을 막는 동작을 수정한 것이며 새 로그인 공급자/키/권한이나 인증 우회를 만들지 않았다. Firebase 토큰 검증, 이메일 확인, 취소/세션 generation, 계정 연결 UID 일치, 계정별 자료 격리와 소유권 정책은 보존했다.

코드·오프라인 검증 완료: 인증/계정 통합/프로필 경계/백업 인증 4묶음89PASS, TypeScript 및 Android compileDebugKotlin 통과. 이전 원본2개는 .local-beta/google-account-picker-20261019/before/에 보존했다. 실제 기기 계정 선택·로그인, APK 설치, Play 업로드/출시는 이번 턴 미실행이며 기존 v52 초안에는 이 수정이 포함되지 않는다. 현재 휴대폰 로그인/암호 화면은 조회·촬영·입력 수집하지 않았다. IARC는 사용자가 완료했다고 전달한 상태로 기록하며 이번 턴 Console 재확인은 하지 않았다. 비공개 출시의 나머지 서류/개인정보처리방침/스토어 이미지/심사용 계정 준비는 별도 진행 상태를 유지한다.

## 비공개 Alpha v52 업로드·초안 저장 / 필수 설정5/11 / 사용자 입력 대기 — 2026-10-19T10:16KST

사용자가 비공개 테스트 출시를 명시 요청했다. 한국1개와 기존 ‘개발자만’+‘테스터’ 목록은 보존했다. 기존 v51 고정AAB 무결성을 확인해 Alpha release1에 업로드한 뒤 출시 검사에서 초기 앱 설정/전체 설명/금융·건강 선언 오류를 실제 확인했다. 광고없음·정부앱아님·금융없음·건강없음·광고ID미사용 선언을 각각 저장했다. 교육 카테고리와 기존 support.dksoft@gmail.com을 저장/게시했다. 스토어 앱이름 VERORY 기존초안을 유지하고 짧은설명/전체설명425자를 임시저장했다. 미완료 이미지 요건은512아이콘/1024×500그래픽/개인정보없는 실제휴대전화스크린샷2개이상이다. 데이터 보안은수집있음/전송암호화/OAuth/기존공개account-deletionURL 및10유형을초안저장했지만데이터별처리설명0/10으로미완료이며최종제출하지않았다.

실제 수정·검증: 앱소스에잠금화면/백그라운드재생활성호출이없고Expo Audio기본shouldPlayInBackground=false임을앱코드와실제설치된SDK코드로대조했다. 앱manifest의미사용AudioControlsService/FOREGROUND_SERVICE/FOREGROUND_SERVICE_MEDIA_PLAYBACK만제거하고 app.json에 enableBackgroundPlayback=false/enableBackgroundRecording=false를명시했다. 사용자기록/녹음/키/서명/모델/서버/다른권한/연습기능은바꾸지않았다. 변경전원본은 closed-v52-20261019/before/에보존했다. 기존녹음/재생/시작종료회귀5묶음51PASS/FAIL0. 새코드JS기능을변경하지않아기존전체검사를반복하지않았고395동결파일/180실제bundle소스/기존업로드서명/원래학습·녹음·백업native모듈/개인파일미포함/새권한0/제거권한정확히2를확인했다. 실제기기녹음·재생실험은이번턴미실행이다.

v52 signed AAB SHA256 976299cccbe18b61867a60378a4678f840faf18172a0c21eca9ea6c72eade3b6 / 26012676bytes. Play Console에서versionCode52/target36/arm64-v8a를확인했고출시명VERORY v52 비공개 테스트로임시저장했다. v51은아티팩트라이브러리에보존하고이번초안에서만제외했으며실행취소/다시추가가능함을Console확인했다. 최종v52만포함됐다. 실제출시검사에는아직초기앱설정/전체설명2오류가있고저장·심사전송이차단됐다. 앱대시보드5/11완료·비공개진행3/5이다. 업로드/초안은실제완료이고비공개출시/Google검토전송/테스터제공/참여링크는모두미완료다.

정확한대기: Google은검토자가개인Google계정/새계정을만들어심사할수없다고명시하므로개인자료없는전용심사계정이필요하다. tab14로그인세부정보추가화면에영어397자안내만입력했고아이디·비밀번호·전체액세스확인란을비워두었다. 사용자에게Console에직접입력/추가/저장을요청했으며그뒤민감입력완료확인전에는이탭의화면/계층/입력값을읽거나촬영하지않는다. IARC등급화면은설문사용시법적서비스약관동의를요구하므로별도액션시점승인을요청하고설문을시작하지않았다. 공개개인정보처리방침URL은확인되지않아기존주소또는기존서버게시확인을요청했다. privacy-review-draft.html은기존앱안내에현재1시간/90일및UX수집미제공사실을반영한검토초안일뿐,기존국외처리미확정문구를남겨공개하지않았다.최종고지확정과데이터선언대조가필요하다.

FGS주의표시는v52에서해결됐다고단정하지않는다.Console권한해당아티팩트팝업에는기존내부트랙v50단1개만표시됐으며v51/v52는없다. 기존내부트랙을임의로배포/중지/삭제하지않았다. 이부분은비공개서류마무리때정리한다. 서버는직전승인48회설정유지/변경없음. 실AI/결제/개인기기/백업복원삭제/새자격증명/프로덕션/구독판매0. 증거 closed-release-result.json,candidate-v52-verification.json,alpha-v52-review-blocked.png,play-dashboard-5-of-11.png,foreground-existing-v50.png,iarc-terms-required.png. 사용자입력3건은아직답변대기다.

## 승인된 하루48회 비공개 서버 실제 적용 완료 — 2026-10-19 09:40KST

사용자는 120회 제안을 선택하지 않고 기존 48회 상한을 확정했으며 본인과 추가2명 실사용 계획을 밝혔다. 기존 Play 두 테스터 목록/국가 설정을 변경하지 않았고 정식 출시 지시로 확대하지 않았다. 전사+생성 합계48시도/일, 설치별 전사3/생성3/일, 로그인 계정별 월무료3/유료총33, 전체동시3/설치동시1을 유지한다.

실제 완료: 검증된 서버 산출물 f4499e0c37c715b435e368991f72b13e397ae11d82bc6b327b0ba9fbdc862025를 기존 비공개 배포브랜치에 게시했다. runtime payload는 검토한3JS+artifact.json뿐이다. 원격commit7a18b9ab4af25b8deeef2d45e5553de2022a5c34/전용service srv-db9j7ndg1s2s738ts8mg/deploy dep-dbamd13bc2fs73buvdig가09:39:03KST live임을 Render와 새실행인스턴스에서 확인했다. 개별identity/install 등록 및7일종료제한을 이 명시적closed-beta 프로필에서 해제하고 정상Play LICENSED설치·Integrity·Firebase Google인증·서비스동의 검증을 보존했다. 구독판매/checkout·기존LIVE·자격증명·모델/프롬프트·월이용권·DB스키마를 변경하지 않았다.

실제검증: 배포후 health/readiness 각각200, 인증·개인자료·음성없는 POST3경로 각각403. 09:39:53KST 새인스턴스의 설정파싱으로 closed-beta/play-licensed/ASR3/LLM3/전체48/개별해시목록0/종료없음/신고켜짐/결과TTL1시간·신고TTL90일을 확인했다. 배포전후 모든기존DB테이블건수가 같고 upstream_attempts2·allowance_jobs1 그대로다. 기존비밀파일5개 경로·크기·수정시각·권한메타데이터가 모두일치한다. 비밀값은출력하지않았다. 기존제한복귀용 선택설정은 서버영구영역 closed-beta-rollback-20261019.json(0600)에만보존했다. 현재오류로그0(배포직후확인); 새정상인증AI실호출0이며 추가2명 실사용성공은아직확인하지않았다.

실행기록: MCP환경변수merge가 autoDeploy off에도 API빌드를 자동시작했다. 최초 dep-dbamcf5g1s2s73clm41g는 이전commit고정검사에서 npm/start전에 build_failed가되어 기존운영을유지했다. 로그로원인을확인한뒤검증commit고정값을저장하고1회정상재배포했다. 최종 autoDeploy off 유지. API접수나빌드성공만으로완료판정하지않고 실제live/commit/HTTP/설정/보존을확인했다.

남은것: Alpha국가·테스터설정2/4는저장됐지만 비공개버전생성/Play필수11항목/심사제출은미완료다. 클라이언트v51AAB는기존로컬후보·미업로드그대로이며이번서버배포로앱버전이변경되지는않는다. 12묶음185PASS/TSC검증은직전준비결과를재사용했고 변경없는테스트를반복하지않았다. runtime-verification.json/post-deploy-probe.json/server-publication.json/deployment-plan.json/summary.json 및서버배포스크린샷을보존했다.

## 2026-10-19 명시적 Play-licensed 비공개 서버 프로필 준비

accountVerificationConfig의 closed-beta는 별도승인flag/admission/deadline0/빈개인허용목록/유효안전한도를모두검증한다. runtime은 admissionPolicy를전달하고 server는기존BetaStore.accountInstallProof와Firebase검증을통과한설치/계정에동일한AccountSessionService/participation/ledger/results를사용한다. 기존allowlist프로필은변경하지않으며closed프로필만개별등록·시간종료검사를대체한다. 설치별12/min·동시1,전체동시3,월Free3,외부합계최대48/일을강제한다. 새profile의server constructor도정책상한/빈목록을재검증한다. 소유권·DB형식·키·모델·구독판매코드는변경하지않는다. 아직원격적용전이며STATUS의승인상태를먼저확인한다.

## 2026-10-19 계정 삭제 안내에서 구독·결제로 이동

ProfileApp.settingsSection → AppContent.SettingsScreen.accountSection이 openBilling render callback을 전달한다. AccountDeletionSection은 onOpenBilling을 제공받아 삭제 Modal을 닫고 기존 SettingsScreen detail=billing을 연다. 현재 계정 세대/session 검증은 ProfileApp, pending/unmount/중복 이동 차단은 삭제 컴포넌트가 유지한다. SubscriptionSupport의 구독 취소·환불·거래내역·문의 공개 링크는 각각 명시적인 사용자 동작으로만 연다. 이 경로는 서버 접수·결제·메일 발송을 수행하지 않는다. v51 후보는 로컬 검증 완료/미업로드이며 비공개 준비 미완료 항목은 STATUS 최상단과 final-readiness summary를 따른다.

## 2026-10-19 v49 삭제 안내의 백업 이동 버튼

AccountDeletionSection에 optional onOpenBackup을 전달하고 안내 카드의 짧은 secondary 버튼으로 노출했다. 준비되지 않은 경로에는 빈 버튼을 만들지 않는다. goToBackup은 alive/pending/일회성 leavingForBackup ref를 검사하고 Modal을 먼저 닫는다. ProfileApp은 snapshot의 phase ready/generation/session 일치를 확인한 뒤 기존 transfer route를 연다. 재인증·자료 합치기·자동 저장·삭제 요청은 추가하지 않았다. 기존 AccountBackupScreen과 같은 controller/state를 사용한다.

관련41PASS/최종 TSC, DEV 합성 화면에서 이동과 삭제 Modal 제거 확인 후 release28 v49를 기존 내부 트랙에 실제 제공했다. 개인정보 백업·복원·삭제/이메일 전송/기기 업데이트 검증은 실행하지 않았다. 자세한 증거와 범위는 STATUS 최상단 참조.

## 2026-10-19 v48 삭제 요청 Modal의 안전 영역과 주요 액션

AccountDeletionSection의 Modal 자체가 SafeAreaProvider/SafeAreaView를 소유하고 ScreenHeader를 PageScroll 밖에 둔다. SafeAreaView는4방향 inset을 처리한다. 기존 모달은 inset consumer가 없어 화면 첫 문장이 상태표시줄 아래로 올라갔다. 고정 헤더의 onBack과 Modal onRequestClose가 동일한 closeDialog를 사용하며 하단의 별도 닫기 버튼은 제거했다.

기본 안내를 백업/기기 파일 보존/구독 별도 처리로 축약하고 전체 copy.body/local/billing/retained/email/operator는 접힌 상세에 보존했다. 직접 요청 가능 여부는 기존 deletionRequestsAvailable을 그대로 사용하며 이메일 fallback과 서버 접수를 섞지 않는다. 기본 이메일 버튼은 작성 화면만 열며 직접 발송이 필요하다는 안내를 가깝게 표시한다. details 펼치기는 네트워크/삭제 동작이 없다. openDialog는 과거 메시지와 상세 펼침 상태를 초기화한다. request async 처리 블록은 v47과 문자 단위 동일함을 확인했다.

관련43PASS/마지막 문구UI8PASS/TSC와 DEV 일반·작은/큰 글자·상세 스크롤 고정 헤더 확인 후 release27 v48을 실제 내부 테스터에게 제공했다. 실제 삭제/이메일/구독/개인자료/휴대폰 조작은 실행하지 않았다. 전체 테스트를 다시 수행한 것으로 혼동하지 말고 STATUS 최상단의 범위와 실제 증거를 참조한다.

## 2026-10-19 v47 계정 메뉴와 자동 로그인 연결

SettingsMenu/SettingsMenuRow를 계정 설정의 공통 시각 단위로 추가했다. AppMain은 백업·복원 → 보관 제출 녹음(있을 때) → ProfileAccountSection settings의 로그아웃 → AccountDeletionSection menuRow를 하나의 카드에 배치한다. 기존 Alert/삭제 Modal과 실제 controller 동작은 유지하며 모양만 통일했다. ProfileApp의 일반 설정에서 VerificationRegistrationSection을 제거하고 실제 release sourcemap에서도 제외를 검증했다.

ProfileServices는 configuration과 ready/verified 계정/session을 확인해 AccountExperience를 생성한 뒤 microtask에서 connect를 시작한다. current cleanup guard가 StrictMode/계정 변경 전 아직 실행되지 않은 작업을 차단하고 coordinator dispose/vault invalidation이 시작된 작업을 기존 계정 범위로 제한한다. deps는 phase/session/generation/issuer/subject/emailVerified/configuration이다. 동일 세션의 UI rerender는 coordinator를 만들지 않는다. 기존 connect single-flight·허용 목록·서비스 동의·원장·Play proof 검증을 사용하며 AI/purchase/동의 accept는 자동 실행하지 않는다. 구성 없는 DEV/미인증 계정은 시작하지 않고 실패는 자동 루프 없이 수동 재확인으로 남긴다.

전체 검사는 STATUS 최상단의 실제 집계를 참조한다. 관련99PASS/최종 TSC, production 메뉴를 사용한 명시적 DEV 예시의 일반·작은/큰 글자 화면 확인 완료. v47을 기존 내부 테스트에 실제 제공했고 프로덕션/판매/서버 허용 범위는 바꾸지 않았다. 개인 기기의 실제 로그인·업데이트·삭제·복원을 실행한 결과로 취급하지 않는다.

## 2026-10-18 v46 계정 백업 화면과 Android 폴더 저장

ProfileApp은 AccountAppBoundary와 ProfileServices 안에서 AccountBackupScreen을 열어 이미 선택된 계정 controller/state를 전달한다. 일반 설정 진입은 TransferWorkspace의 격리 인증 절차로 재진입하지 않는다. 이전 특수 복구 entry는 보존했다. AppMain의 설정 진입도 작은 폴더 동작으로 정리했다.

LearningTransferSection은 2개 동등한 짧은 카드, 접힌 상세 안내, 파일 확인/내용 보조 동작으로 정리했다. secure password Modal을 KeyboardAvoidingView 바깥 레이아웃과 스크롤 영역으로 감싸 작은 화면/키보드에서도 저장 동작에 접근한다. 암호 일치와12~128자 검사 후에만 저장하며 복원은 네이티브 파일 선택 후에 암호를 요구한다. busy ref/작업 generation/readStatus request ticket으로 연타·계정 전환·늦은 상태 응답·unmount를 차단한다. 실제 저장/검증 후 receipt 저장 실패 상태를 과거 성공으로 덮어쓰지 않는다.

learningTransferService의 파일 선택 객체는 WeakMap의 controller/session/generation/native ID에 묶인 일회성 opaque capability다. 파일 선택은 복호화/복원을 수행하지 않는다. prepareSelectedImport 전후에 계정을 검증하며 계정 변경 후 생성된 decrypted digest는 forgetImport로 정리한다. native는 선택 URI를10분간 메모리에만 유지하고 owner/ID/만료를 검증한다. 완료·취소는 선택을 무효화한다. 기존 무선택 prepareImport 경로와 archive/토큰/소유권/빈 대상/멱등성 검증은 유지한다.

LearningBackupDocuments.java는 API29+ MediaStore.Downloads에 pending 새 항목을 만든 뒤 제한된 암호화 stream을 기록하고 fsync 후 공개한다. current-owner source.check를 반복하며 실패 시 이번 URI만 지운다. 기존 파일 overwrite/listing/새 저장소 권한은 없다. 고유 파일명과 Download/VERORY relative path를 사용한다. 이전 Android는 로컬 document save picker로 안전하게 fallback한다. import/verify는 LOCAL_ONLY와 primary:Download/VERORY 초기 폴더 힌트를 가진 실제 document picker를 사용한다. 백업 암호화 형식은 바꾸지 않았다.

실제 Android 검사5개 및196묶음2217PASS/2제외/TSC, 후속UI33PASS. DEV preview의 operations 주입은 명시적인 합성 화면에서만 사용하며 release 번들에 DEV/server 코드가 없음을 검증했다. release25 v46을 내부 트랙에 실제 출시하고23:24KST 제공 상태를 확인했다. 개인 사용자 백업/복원이나 설치 검증을 대신한 결과로 취급하지 않는다. 상세 증거는 STATUS 최상단과 `.local-beta/internal-v46-20261018/release-result.json` 참조.

## v45 녹음 완료 3버튼 복구·7일 내부 피드백 서버 실제 개방 — 2026-10-18 22:34KST

실제 완료: release24 `45 - VERORY recorded feedback controls`를 기존 내부 트랙에 출시하고 Console의 ‘활성 / 내부 테스터에게 제공됨 / 검토되지 않음’, 게시22:28을 확인했다. AAB versionCode45, 기존 업로드 서명·4개 native opt-in·Firebase·권한 유지, 실제 번들183개 로컬 소스 일치, DEV/server/개인자료·키 포함0, 추가 권한0/지원 기기 손실0이다. SHA256 `79dd48deb49f0a15585fef532b6ba3849897b3ea207ac63bc2bf3af3bf55f2a2`. 기존 테스터/국가/참여 링크는 수정하지 않았다.

원인 및 수정: InitialStoryScreen이 일시적인 accountExperience.state.aiReady=false를 localPracticeOnly로 취급해 피드백을 숨기고 ‘녹음 저장’으로 전환했다. 이제 로컬 전용 여부는 계정 coordinator 존재/명시적 connectionOnly로 구분한다. 실제 로그인 계정은 조회 중/실패 상태에서도 듣기·다시 녹음·피드백 가로 행을 유지하며, 사용자 피드백 동작은 기존 beforeAnswer 서버 사전 검사를 거친다. 조회·화면 진입 자체는 AI 호출을 하지 않는다. 이미 실패한 요청은 버튼을 숨겨 배치를 바꾸는 대신 비활성 상태와 기존 복구 경로를 유지하고 submit 내부 error guard로 중복 실행을 막는다. 원본 녹음을 삭제하거나 새 실패 job 재생성을 구현한 것으로 보고하지 않는다.

사용자가 별도 ‘7일간 열기 승인’을 제출했다. 전용 검증 서비스 srv-db9j7ndg1s2s738ts8mg만 internal-free profile로 열었다. 배포 dep-dbackdbbc2fs73asv5kg / commit f8b4ca9795eb8224cbc513291b65b1b8227fd9ff가22:32:17KST Live다. 기존 branch에 게시한 payload 차이는 accountVerificationConfig.js와 artifact manifest뿐이다. 원래 one-workflow 기본값(1시간/ASR1·LLM1·전역2)은 보존하고 명시적 internal-free에서 최대7일/ASR3·LLM3·전역6만 허용한다. 실행 기한2026-10-25 22:31:27KST, 기존 허용 계정1·기기1, 계정별 월 Free3/유료33 규칙과 원장·인증·기존 모델/프롬프트·암호화 결과TTL1시간은 유지했다. 환경변수5개만 merge했고 플랫폼 자동 배포를 확인하여 추가 trigger하지 않았다. 기존 LIVE는 변경하지 않았다.

실제 runtime 집계: 실행창 true, 허용 계정1·기기1, Free 총3/잔여2, committed1, 기존 성공 ASR1/생성1 그대로여서 이번 추가 유료 호출0이다. 기존5개 private key inode24/25/26/21/22와0600·본인소유·regular·single-link를 확인했으며 키 원문은 읽지 않았다. health/readiness200, 미인증 전사/결과403, 새 배포 후 error 로그0. 실행 가능 설정과 실제 새 음성 생성 성공은 구분한다.

코드·DEV 검증: 전체196묶음2211PASS/의도된 제외2/FAIL0, 추가 서버·보안·할당량19PASS, TSC PASS. DEV 명시적 합성 음원으로 보통 화면과 작은 화면·1.8배 글자에서 가로3버튼을 확인했고 에뮬레이터 설정을 복구했다. DEV 상태·문구/미리보기 safe-area 수정은 출시 번들에 포함되지 않는다. 기존 Expo 패치3개/native-app.json 동기화 경고는 미해결 기존 경고로 유지했다.

이번 턴 Flip5 업데이트·녹음·업로드·새 생성·복원·결제는 실행하지 않았다. 사용자 다음 조작은 기존 Play 참여 링크에서 v45로 업데이트한 뒤 본인이 선택한 새 테스트 녹음의 피드백을 확인하는 것이다. 프로덕션/판매 활성화·자격증명 생성·기기 추가 없음. 증거: `.local-beta/internal-v45-20261018/{candidate-verification,source-freeze,release-result}.json`, `.local-beta/recording-feedback-20261018/`의 검사/서버 집계, ChatGPT 작업 폴더 `artifacts/recording-feedback-20261018/`와 `artifacts/internal-v45-20261018/`의 실제 Play/Render 화면.

## 2026-10-18 v44 내부 출시 검증

승인된 최신 UI 묶음을 기존 signed internalPlayRelease/versionCode44로 빌드해 release23에 실제 출시했다. 최고 업로드43 확인 후44 선택, frozen388파일/실제 소스183개 일치, 기존 서명/권한/allowBackup/보안 opt-in 유지, DEV/server/개인자료 포함0이다. Console의 실제 상태 ‘내부 테스터에게 제공됨/검토되지 않음’과22:04KST 게시를 확인했다. 테스터 ‘개발자만’2명/국가/기존 참여 링크/프로덕션/구독 판매/서버 설정은 변경하지 않았다.

실패 상태 문구와 결과 복구는 포함하지만 실패 녹음의 명시적 새 생성 재요청은 포함하지 않는다. 이번 턴에 기존1회 검증의 서버 실행창이나 호출 상한을 재개방하지 않았고 실제 새 AI/신고/결제/Flip5 업데이트 테스트는 실행하지 않았다. 사용자 최종 확인은 Play v44 업데이트 후 진행한다. 검증/증거/과거 Expo 경고는 STATUS 최상단 및 `.local-beta/internal-v44-20261018/release-result.json` 참조.

## 2026-10-18 실패 안내 상태와 답변노트 보관 작업

TranscriptStage는 theme.feedbackHighlight(#FFF29A)로 현재 원문만 강조한다. submissionStatus는 생성/차감 여부를 추측하지 않고 journal의 prepared/readyToSave/기타 상태를 구분한다. readyToSave의 추가 차감 없음은 stored-only 저장 동작에 한정하고, 결과 화면 읽기 오류의 추가 차감 없음은 로컬 DB 재열기에 한정한다. uncertain dispatch의 원래 차감/해제 여부를 클라이언트가 추론하지 않는다.

StoredSubmissionList는 AppContent의 계정 scoped journal 요약을 받아 NotesListScreen에서 pending/archived 녹음을 표시한다. 선택 ID를 보존해 해당 작업만 RecoveryPanel에 넘긴다. UI 진입과 mount는 provider를 호출하지 않는다. archive의 메타데이터만 변경하며 실제 녹음/대본/연습 횟수는 변경하지 않는다. 새 schema나 API/권한/원장 변경은 없다. 기존 설정의 archive 진입은 선택 필터를 초기화해 유지한다. 일반 결과와 별도 구역이므로 아직 대본이 없는 작업을 완성된 대본으로 취급하지 않는다.

중요한 미완료 경계: 현재 실패한 job의 새 생성 재요청은 지원하지 않는다. 기존 서버의 확정 실패 예약 해제와 timeout의 예약 보류를 유지하고, 기존 결과 복구만 제공한다. ‘실패는 무조건 미차감·재요청 가능’ 고지는 구현 및 서버 상태 증명이 뒷받침되기 전에는 금지한다. 실제 지원하려면 확정 해제 조회/불확실 예약 정리/명시적 새 시도 ID와 중복 방지·계정/기기 검증을 함께 설계·검증해야 한다.

최종 전체196묶음2208PASS/제외2/실패0, TSC PASS. Notes→복구→archive→Notes 및 기존 설정 진입, 서버의 확정 실패 해제/불확실 timeout 유지, 상태 문구의 과도한 미차감 보장 금지를 검증했다. DEV 일반/작은 화면·큰 글자 검증 완료이며 실기기/Play/서버에는 미반영. 상세 증거 및 사용자 질문 정정은 STATUS 최상단 참조.

## 2026-10-18 녹음·피드백 흐름 정리

RecorderPanel.confirmStop의 기본값 true는 유지하고 InitialStoryScreen만 false를 전달한다. 실제 stopRecordingAndVerify 완료 뒤에만 recorded 자산을 표시하며 자동 피드백 호출은 없다. SpeakingFeedbackRevealModal은 저장된 reveal timestamp를 재사용해 진입 즉시 COACHING을 시작하고, 이미 완료한 결과는 재기록하지 않는다. 새 schema/소유권 이전/연습 횟수 변경은 없다. 전환 ref lock과 epoch로 연타·unmount/계정 변경의 늦은 DB/애니메이션 완료를 차단한다.

TranscriptStage.plain/footerInset, 말풍선 꼬리·그림자·작은 화면 높이 제한 및 실제 패널 안 anchor clamp를 적용했다. 큰 글자/짧은 화면에서는 중복 카테고리 표시를 생략해 추천 표현을 우선한다. AiResultSafety.compact는 신고 터치 영역을 줄이지 않고 최하단 문구만 작게 한다. 최초 처리 안내 acknowledgement/버전과 상세는 보존한다.

SubmissionJournal은 invoke의 TIMEOUT/CONNECTION_ERROR 뒤 인증된 동일 job 결과를 조회할 수 있다. ready 출력은 기존 검증/암호화 journal/저장 경로를 거치고 failed/expired는 구분한다. 이전 dispatch flag를 취소하거나 missing 응답으로 재전송을 허용하지 않는다. UI는 feedbackFailure의 공개 분류로 계정/기존 결과/보관 대안을 선택한다. FeedbackBugReport는 기존 AiReportDraft/접수증 검증을 재사용하고 공개 메타데이터만 사용하며, 원문 예외/사용자 자료/자동 신고는 금지한다. 서비스가 없을 때 mailto는 작성 화면만 열고 실제 발송은 사용자가 한다.

DEV의 FeedbackFlowPreview는 명시적 버튼으로만 여는 메모리 DB/합성 문장이고 실제 SpeakingFeedbackRevealModal을 렌더링한다. 계정 provider, 실제 DB, AI, 신고 전송을 사용하지 않는다. 전체195묶음2202 PASS/제외2/실패0 및 최종 TSC PASS. DEV 실제 화면은 일반 글자/작은 화면·1.8 큰 글자에서 검증했다. 실제 Flip5 업데이트·새 Play/서버 배포·실제 유료 호출/신고 검증은 이번 변경에 포함하지 않는다. 상세 근거와 기존 Expo 경고는 STATUS 최상단 참조.

## 실제 피드백 1회·v43 저장 완료 복구 검증 — 2026-10-18

실제 완료: 사용자가 새 비민감 테스트 녹음 1개를 만들고 AI 처리 안내를 직접 확인했다. 20:15KST 전사와 답변 생성이 OpenAI live에서 각각 1회/HTTP200으로 성공했다. 서버 Free 3→2 차감 1회와 committed 영수증 1개를 확인했다. 임의의 기존 개인 녹음을 선택하거나 추가 AI 호출을 하지 않았다. 49초 테스트 녹음의 전사·피드백·대본과 원본 재생을 확인했다. 원문·음성 파일·개인 식별정보·토큰·비밀값·휴대폰 스크린샷을 증거에 보관하지 않았다.

v42에서는 DB에 결과가 실제 저장됐지만 완료 journal이 save_pending에 남아 저장 실패로 표시됐다. 재시작 후 결과 화면과 원본 녹음 재생은 열렸으나 저장 전용 재시도도 완료되지 않았다. 코드에서 Node DB의 직렬 처리와 달리 Expo DB가 배타 트랜잭션을 즉시 병렬 시작하는 차이를 확인했다. 같은 메타데이터 DB의 후속 조회와 journal 완료가 겹치는 합성 조건에서 SQLITE_BUSY 2건을 재현했다. src/data/database.ts에 DB 포트별 순서 큐를 두어 native 트랜잭션/rollback 자체와 계정 경계는 유지하고, 실패 뒤에도 다음 작업이 진행되도록 보완했다. v43 실기기에서 같은 저장 전용 재시도가 성공한 것은 이 보완의 실제 검증이며, v42의 비공개 예외 원문을 수집해 확인했다는 뜻은 아니다.

실제 내부 출시: v42 대비 앱 소스 변경은 database.ts 1개다. 383파일 freeze/번들 179개 대조, 서명 동일, 새 권한·DEV/server/개인자료 파일 포함 0을 확인한 v43을 기존 내부 트랙 release22에 출시했다. 20:36KST Console은 ‘내부 테스터에게 제공됨/검토되지 않음’, 지원 기기 손실 0, 기존 R8 mapping 경고 1개다. 테스터·국가·프로덕션·구독 판매는 변경하지 않았다. AAB SHA256 cea505090361dc1534eb3740a4099f3fd44167df71f5a0e409fe8c26c43b3163.

실제 Flip5 적용: Play 업데이트로 versionCode43/설치 출처 com.android.vending/업데이트20:37:06/최초설치2026-10-15 07:02:15 유지를 확인했다. 같은 결과 ‘저장 다시 시도’는 AI 공급자가 호출 불가능한 stored-only 경로에서 성공했다. 저장 대기 배너가 사라지고 기존 전사·피드백·대본이 열렸다. 앱 프로세스를 다시 시작한 후에도 최근 답변노트가 열리고 내 녹음 재생 상태가 true/재생 오류 false였다. 최종 일반 말하기 화면의 녹음 시작 버튼과 2/3회 표시, 대기 항목 없음까지 확인했다. 앱 삭제·재설치·초기화·복원·실결제·Fold8 조작 없음.

검증 경계: 실제 AI 호출 총 ASR1·생성1, 추가 호출/추가 차감 0, 실제 committed 영수증 1개다. 새 실행 기한을 1로 닫은 전용 서버 배포 dep-dbaamje1egvs73a0hkhg가20:20:22KST live이며 account/report/결과 복구 경로와 기존 자격증명을 보존했다. 결과 암호화 payload는 전사397bytes/답변2021bytes, 보관 만료 예정은21:15KST다. 이번에는 1시간 만료를 기다려 실제 파기까지 확인하지 않았고, 인증 HTTP로 ready 결과를 강제 재조회하거나 v43에서 새 유료 요청을 실행하지 않았다. 실제 로컬 결과 재저장/재시작 보존과 이를 구분한다.

코드·합성 검증: 전체194묶음, 2190PASS/의도된 제외2/FAIL0. 신규 native 경합 검사3PASS, 관련4묶음43PASS, 전체 tsc 및 변경 diff 검사 PASS. expo install --check는 expo57.0.23→~57.0.30/expo-asset57.0.17→~57.0.20/expo-sqlite57.0.3→~57.0.4 패치 차이를 보고했다. expo-doctor19/21로 같은 패치 차이와 native/app.json 동기화 경고가 남는다. 패키지·네이티브 설정을 이번 수정으로 바꾸지 않았다.

AI 안내 질문: 현재 안내는 계정·버전별 1회 확인이며 같은 계정의 재시도에는 반복되지 않는다. 이 팝업 형태 자체가 항상 법적 필수라고 단정하지 않는다. 계약 이행에 필요한 국외 처리위탁·보관의 법정 고지 요건과 별도 동의가 필요한 처리를 구분해야 한다. 첫 전송 화면을 짧게 하고 상세를 설정에 두는 UX를 추천했으며, v43에서는 이 문구/고지 내용을 변경하지 않았다.

증거: .local-beta/ai-once-20261018/actual-test-final.json, provider-test-events.json, ai-runtime-after-v43-recovery.json, phone-v43-restart-audio-playing.json, phone-v43-restart-no-pending.json, tests-v43.json, play-v43-released.png 및 .local-beta/internal-v43-20261018/candidate-verification.json. 사용자 입력 대기 없음.

## AI 전용 서버 Live·내부 v42·Flip5 업데이트 실제 완료 — 2026-10-18

사용자가 기존 OpenAI API키 직접 입력·Save only 완료를 알렸다. 입력값/클립보드를 수집하지 않고 저장된 보기와 OPENAI_API_KEY 이름 존재만 확인했다. 기존키 값은 읽거나 복사하지 않았다. 실행기한1개만 merge로 갱신했고 플랫폼이배포를시작했으므로 중복 trigger하지 않았다. 실제배포dep-dba9nl0m7kps73811lg0/commit9343841a3688387cf255c3ec0cfeea9fc765a169가19:14:20KST live다. 실제runtime은ai-approved/API키존재true/실행창유효/결과TTL3600000/허용계정1·설치1/ASR1·LLM1·전역2회 한도다. 기존private키inode24/25/26/21보존, 신규result키inode22,5개키모두0600·본인소유·단일링크·regular를확인했다. 실제호출0/암호화결과0/Free3/3/기존신고1건을집계로확인했다. health200/readiness200/미인증AI및결과조회403/연습분석404/미인증신고401이다. 준비설정성공은실제피드백성공을뜻하지않는다.

기존내부트랙에v42/release21 ‘42 - VERORY account feedback verification’을19:17KST출시했다. 업로드AABversionCode42/최소API24/target36/arm64-v8a를실제Console에서확인했다. 더이상지원되지않는기기0/기존R8가독화파일경고1개/새약정·권한없음. 실제Console상태‘내부테스터에게제공됨/검토되지않음’을확인했다. 기존참여링크유지/테스터·국가변경없음/프로덕션·구독판매활성화없음. 파일SHA25625bab338e86d41de6296f163fdd2cd932e03c829c0e0327698294a76e38ff8bb.

Flip5SM-F731N만기존Play설치본의업데이트버튼으로갱신했다. 실제versionCode42/출처com.android.vending/최종업데이트19:19:04/최초설치2026-10-15 07:02:15유지를확인했다. 기존인증과답변노트목록열림,새로고침한프로필Free3/3및말하기상단3/3,활성녹음시작버튼을확인했다. 삭제·재설치·초기화·복원·결제·기존녹음전송없음. 임시XML은읽은즉시정리하고개인이메일·제목·원문·화면이미지를기록하지않았다.

사용자입력대기:말하기화면에서개인정보없는새테스트답변약20초를사용자가직접녹음·마치기까지만하고알려주도록요청했다. 이새녹음1개를VERORY서버→OpenAI로보내피드백1회를검증할예정이며기존개인녹음을임의로선택·업로드하지않는다. 실제피드백생성/3→2차감/새결과재시작보존은아직미확인이다. 완료전추가호출·가짜발화·자동성공처리를하지않는다.

증거:`.local-beta/ai-once-20261018/{summary,activation,ai-runtime-baseline,ai-http-preflight,phone-install-v42,phone-ui-latest}.json`, Play/Render PNG/TXT. 코드검사189PASS는앞선코드·합성검증이며실제유료호출증거로합산하지않는다.

## 결과키 실제 저장·AI 비활성 준비 서버 배포 — 2026-10-18

사용자가 결과 복구용 암호화 키1개 생성·보관과 결과 본문1시간 후 정리를 명시 승인했다. 전용 Render의 기존4개 Secret Files 이름을 확인하고 verory-ai-results.hex만 새로 추가했다. CSPRNG32-byte lower-case hex를 메모리에서 생성해 신규 Contents에만 입력하고 Done 후 메모리buffer/문자열을 정리했다. Save only 후 기존4개와 신규1개가 목록에 있고 자동배포가 발생하지 않은 것을 확인했다. 기존 비밀값/새 키값을 출력·캡처·로컬파일·저장소에 보관하지 않았다. 같은 승인 재요청은 불필요하다.

기존 LIVE just-speak-beta-gateway의 Environment에 OPENAI_API_KEY 행과 Copy value 버튼이 존재하는 것을 읽기 전용으로 확인했다. 값 표시/복사/클립보드 읽기/기존 LIVE 설정 변경을 실행하지 않았다. 사용자는 기존 키를 찾는 안내를 요청했고, 기존 LIVE에서 해당 행의 Copy value를 직접 누른 뒤 전용 서버 같은 변수에 붙여넣도록 두 화면을 준비했다. 전용 서버 환경 양식에는 승인된 제한/phase/결과경로/1시간TTL/실행기한10개 일반설정이 입력·대조되었으며 API키 값은 빈 상태다. 기존 숨겨진 일반설정은 최초 focus의 지연 표시 때문에 이전 값으로 돌아와 실제값 대조로 발견하고 다시 입력해 검증했다. 아직 Save only를 누르지 않았으며 사용자 보안입력 대기다. 입력 완료 전에 화면·입력값·클립보드를 수집하지 않는다. 실행기한은 배포 직전 새로 확인/갱신한다.

승인된 AI 검증의 준비 작업으로 검토된114파일 서버 산출물을 같은 전용 브랜치에 게시하고 전체 Git tree를 대조했다:9343841a3688387cf255c3ec0cfeea9fc765a169. 자동배포OFF를 보존하고 build command의 정확한 commit만 갱신한 뒤 수동배포dep-dba9k1rrjlhs739edtl0가19:06:41KST live가 된 것을 확인했다. 기존 billing-only·키 없음·AI 비활성을 유지한 준비 배포다. 실제health200/readiness200/AI生成404/미인증신고401, 실제유료AI호출0을 확인했다. 새 결과키의 private0600 staging 및 실제 암호화 결과 저장은 ai-approved 적용 후 검증할 일이다. Play는v41, Flip5도v41 그대로이며v42 업로드/출시는 아직 하지 않았다.

증거: `.local-beta/ai-once-20261018/{summary,deployment-plan,key-handoff,pre-ai-deploy,publication}.json`, 키값 없는 입력 안내PNG2개. 사용자에게 필요한 조작은 기존키 직접 복사→준비된 전용 입력칸에 붙여넣기→Save only이며 채팅으로 키를 받지 않는다.

## 실제 피드백 1회 검증 준비 — 2026-10-18

사용자가 실제 유료 AI 피드백1회 검증을 승인했다. 현재 Flip5 일반 화면의 실제 설치는v41이고, 전용 서버는billing-only/AI 비활성/OpenAI API키 없음/결과키 미설정이다. 기존7개 노트와 서버 신고/인증/구독키를 보존했다. 기존 ai-approved 코드만 켜면 Render managed secret 경로와 앱 canary에서 실패하므로 별도의 서명 native opt-in을 준비했다. 새 flag는 정확한 전용origin·계정bound gateway에서만 AI를 허용하며 설치용/guest/기존LIVE/결제/계정삭제는 열지 않는다. 결과키는 별도 verory-ai-results.hex private0600로만 안전 배치하며 다른 키 재사용/기존키 교체/비정상projection을 거절한다.

새 provider dispatch는 전사1/생성1·전역2회/일 상한과 최대1시간 실행창으로 제한한다. 실행창이 만료돼도 계정·신고·인증된 결과 복구는 계속 열리며 새 호출은 차단한다. 누락되어 있던 전용 서버 POST /api/v1/account/ai-result 복구 경로를 ai-approved에서만 열고 같은 계정·설치·workflow 검증을 유지했다. 결과는1시간 암호화 보관 후 기존 타이머/재시작 정리로 처리하고, 기존 모델/프롬프트/자료/DB구조를 변경하지 않았다.

코드·합성 및 로컬 후보 검증 완료:11묶음189PASS/실패0, 최종 TypeScript PASS, diff check PASS(기존 줄바꿈 경고). 신규 테스트의 타입/DEV플래그/활성scope fixture를 바로잡은 초기 결과도 보존했다. v42 AAB는 기존 업로드서명과 일치하며SHA256 25bab338e86d41de6296f163fdd2cd932e03c829c0e0327698294a76e38ff8bb, 포함 로컬소스179개 일치/새Android권한0/DEV·서버·개인자료0이다. 이전v41 서명 기록과 후보를 보존했다. 새 서버 산출물d13248eedfa88be076db434042716f2aa5fa3cf1c82486456bbf55f5f78889ae/114파일은 기존 실제배포7ace7edf와대조해README와verification모듈4개만 바뀌었고 삭제0이다.

사용자 입력 대기: 기존 OpenAI API키의 직접 보안입력과 결과용 새 암호화키1개 생성·보관 승인. 인계의 새키 별도절차에 따라 질문했으며 키값은채팅으로받지않고 기존키를복사·공개하지않는다. 이번에는 외부 환경/키/권한/서버배포/Play게시/Flip5업데이트/실제AI호출/개인녹음업로드/복원/결제를 실행하지 않았다. 현재Play제공v41과전용서버billing-only를유지한다. 실제3→2차감·실제피드백저장·새결과재시작보존은아직확인하지않았다.

증거: `.local-beta/ai-once-20261018/{summary,deployment-plan,tests-final,artifact-comparison}.json`, `task-only.diff`, `before/`, `.local-beta/internal-v42-20261018/{candidate-verification,source-freeze}.json`. 준비와 실제 성공을 혼동하지 않는다.

## v41 실제 신고 연결·내부 테스트·Flip5 반영 완료 — 2026-10-18

최신 사용자 승인으로 신고 전용32-byte 키1개를 생성해 기존 전용 Render 서비스의 Secret File verory-ai-reports.hex에 저장했다. 기존 인증/Integrity/Publisher/구독 키는 재발급·교체하지 않았으며 내용은 채팅/로그/저장소에 출력하지 않았다. 환경변수3개만 merge로 설정했다: VERORY_AI_REPORTS_ENABLED=1, VERORY_AI_REPORT_KEY_FILE=/var/data/verory-account-verification/secrets/verory-ai-reports.hex, VERORY_AI_REPORT_TTL_MS=7776000000. 검증된 배포 commit7ace7edf4ba0a77a8d6f4a0897c00b0730ec2ec2로 build command를 고정했다. 최초 배포 dep-dba7vj2jnfac73enbafg가17:14:44KST live, 재시작 검증 배포 dep-dba8543bc2fs73ae3ib0가17:26:27KST live다. billing-only, AI 비활성, 허용 계정1/설치1 및 기존 서비스 자원은 유지했다. 기존 인증/Publisher/구독 private파일 inode24/25/26 보존과 모든 private파일0600/소유권/단일링크/regular 검증, 신고 DB0600을 실제 확인했다.

v41은 내부 테스트 release20 ‘41 - VERORY reporting and focused practice UI’로17:18KST 게시했으며 Console의 실제 상태는 ‘내부 테스터에게 제공됨 / 검토되지 않음’이다. 기존 ‘개발자만’2명 선택/다른 그룹6명 미선택 및 참여 링크 https://play.google.com/apps/internaltest/4700984984265510346 를 유지했다. 지원 기기 감소0, 새 Android 권한0. 최종 AAB SHA256 04765aa4b4f1cd5ed303e91cb676d43998005fb4ee5703e23c6febf90e055b0d, 로컬 소스179개 일치/DEV·서버·개인자료 번들0 확인. 경고1개는 기존 가독화 파일 안내였다. 프로덕션/판매 활성화는 하지 않았다.

Flip5 SM-F731N만 Google Play 업데이트했다. 실제 versionCode41, installer com.android.vending, lastUpdate17:19:15, 최초 설치2026-10-15 07:02:15 유지. 삭제/재설치/초기화/복원 없이 실제 화면에 새 검색창과 신고 전송 기능을 확인했다. 기존 예시 AI 결과는 신고를 표시하지 않는 기존 정책을 유지하며 다른 기존 결과의 신고 창에서 ‘기타’ 사유를 선택하고 결과 내용 미포함으로 QA 신고1건을 보냈다. 앱 접수 확인, 서버 수신함1건·발췌0자·90일 만료 설정 및 운영자 조회/복호화 확인을 교차 검증했다. 같은 창 재열기에서 접수 상태를 유지하고 전송 버튼이 다시 나오지 않았으며, 실제 서버 재시작 후 동일 접수증/내용/보관 시각과1건이 보존됐다. 기존 원문·음성·표시 결과 내용은 첨부하지 않았다. 신고는 전용 암호화 수신함을 운영자가 확인하는 방식이다.

Flip5 목록 끝까지 관찰해 기존 노트 유형7개, 재시작 후 실제 새로고침한 Free3/3을 확인했다. 개인 제목/이메일/원문/녹음/암호/토큰/키 값은 보고서에 보관하지 않았고 점검용 임시 UI XML도 정리했다. 신규 대화형 로그인/실제 AI 생성/결제/복원/계정 삭제/테스터 변경은 미실행이다. 90일 경과 후 정리는 코드·합성 검증이며 실제90일 경과 실험으로 보고하지 않는다. 기존 LIVE와 구독 초안/판매 상태는 변경하지 않았다.

코드 검증: 앞선 신고 관련8묶음136 PASS, UI 관련6묶음70 PASS, 타입 검사 PASS. 실제 완료/검증 범위는 `.local-beta/report-release-20261018/summary.json`, `server-runtime-final.json`, `actual-receipt.json`, `receipt-after-restart.json`, `phone-ui-history.jsonl`, `phone-note-count.json`, `phone-install-v41.json`, Play/Render PNG/TXT에 기록했다. 현재 승인 범위의 사용자 입력 대기는 없다.

## UI 행동 강조·검색·터치 정리 — 2026-10-18

사용자가 검토 후 승인한 범위에서 답변노트 검색창을 항상 제목 아래 표시하고 검색 열기 버튼/상태를 제거했다. 검색어 지우기와 Android 뒤로가기(정렬 닫기→검색 지우기→주제에서 복귀), 최근 기본 모드 및 정확한 검색 결과 답변 열기를 보존했다. 단어장과 검색 위치를 맞췄으며 자동 키보드는 열지 않는다. 읽기 진행1~9회에서는 읽기 이어하기만 primary, 완료/진행 없음에서는 말하기 primary로 표시한다. 읽기·말하기 진입/저장/집계 방식은 유지한다. 공통 아이콘·횟수 새로고침·상세 답변/피드백 화살표·녹음 제어·원문/이력/표현 펼치기 등의 터치 영역을48dp로 조정하고, 상세 내용 묶음 사이 여백을 정리했다. 녹음 중 정지 문구는 녹음 마치기로 명확히 했다. 흑백 테마·4탭·원문/녹음·대본을 보존했고 데이터/스키마 변경은 없다.

코드/DEV 실제 확인 완료: 관련6묶음70 PASS, 타입 검사 PASS. 360dp/글자100%와320dp/글자140%에서 검색·카드·재생·읽기/말하기를 확인했다. 큰 글자에서는 학습 행동을 세로 배치하고 두 버튼이 화면 내 표시되는 것을 확인했다. 실제 마이크/개인자료/AI 호출/결제는 실행하지 않았고 합성 DEV만 사용했다. DEV 표시 설정은1680x2200/320/1.0으로 복원했다. 초기 검사에서 JSX 마감 및 기존 문구/크기 테스트 기대값을 고친 뒤 최종 통과했고 초기 실패 결과를 보존했다.

배포 준비: UI 이전의 신고 전용 v41 후보는 superseded-report-only에 보존하고 새 UI까지 묶은 v41을 재빌드했고 서명·포함 소스·추가 권한 없음까지 검증했다. 이 항목은 아직 Play 업로드/테스터 제공/Flip5 반영 완료를 뜻하지 않는다. Render 로그인은 실제 완료 확인했으나 실제 전용 서버에서 reportsEnabled=false, 신고 키/TTL/path 모두 없음, AI 비활성·허용 계정1/설치1을 확인했다. 이전 보안 변경 별도 확인 지시에 따라 신고 전용 키 생성/보관 승인만 질문 중이다. 환경·키·권한 변경/서버 신고 접수 검증은 아직 실행하지 않았다. 기존 LIVE 및 판매 설정은 보존했다.

증거: `.local-beta/ui-hierarchy-20261018/{summary,tests-final,layout-verification}.json`, `task-only.diff`, `before/`, PNG; `.local-beta/internal-v41-20261018/`.

## 신고 실제 연결 준비 — 2026-10-18

사용자의 출시용 실제 연결 지시로 신고만 독립 활성화하는 코드를 반영했다. 전용 검증 앱의 정확한 origin/native 플래그와 aiReportsEnabled가 모두 맞는 경우 신고를 허용하며 AI 실행·결제·삭제 요청 canary 제한은 유지한다. 인증·기기 allowlist, 현재 SDK 계정, 원문/녹음 미첨부, 기본 빈 결과 발췌, 동일 요청 재시도와 서버 접수증 검증을 보존했다. Render managed Secret File verory-ai-reports.hex의 별도32-byte 키를 기존 엄격한 projection 검증으로 private regular file에 배치하도록 추가했고 누락/키 재사용/기존 키 교체는 거부한다. 키 자동 생성은 없다.

실제 완료: 전용 배포 branch codex/account-verification-20261017에 서버 산출물114개를 게시하고 원격 Git tree 전부를 대조했다. commit 7ace7edf4ba0a77a8d6f4a0897c00b0730ec2ec2, artifact b6930a3b65fec49777d397db8960a9faf56ac837b5ef9801d8889ee0fb95610e. 기존 LIVE/작업 checkout/환경변수/키는 변경하지 않았다. 현재 실제 서비스의 live 배포는 여전히 ccb194d이며 자동배포OFF·build command도 그 commit에 고정되어 있다. 수동 배포 전에 deployment-plan.json의 새 build command와 키·설정을 확인해야 한다.

코드·합성 검증: 관련8묶음/136 PASS, 전체 타입 검사 PASS. 실제 서버 접수/재시작 검증과 v41 Play 게시는 아직 미실행이다. 기존 guest UI 정리·신고창/피드백 설명 정리를 v41 후보에 함께 준비했다. 사용자 입력 대기: Render 세션이 풀려 인앱 브라우저10에서 기존 Google 계정 선택 대기. 새 계정/자격증명/권한을 만들지 않았고 인증정보는 수집하지 않았다. SSH 접근은 연결 시간 초과, 우회·권한 변경 없음. 이 준비를 실제 신고 접수 성공이나 출시 완료로 해석하면 안 된다.

증거: `.local-beta/report-live-connection-20261018/{summary,tests,artifact-comparison,publication,deployment-plan}.json`, `before/`, `.local-beta/internal-v41-20261018/`.

# IMPLEMENTATION.md — ‘그냥 말해’ P0 기술 구현 명세

## 신고 선택 후 흐름·피드백 설명 정리 — 2026-10-18

확인: 신고의 “연결 준비되지 않음”은 낡은 문구만 남은 문제가 아니다. 현재 내부 테스트 클라이언트의 `AccountExperience.aiReportsAvailable()`는 `aiReportsEnabled===true`와 canary 아님을 함께 요구하며, ProfileApp의 기본 구성은 연결 canary다. 현재 화면은 전송 불가 상태인데도 사유·첨부 선택지를 보여주고 전송/닫기 버튼을 긴 ScrollView 아래로 밀어 사용자가 선택 뒤 진행할 수 없었다. 이번 작업에서 실제 서버 환경/키를 조회하거나 가드를 우회·활성화하지 않았다.

구현 완료: 전송 불가 시 선택지/첨부/전송 버튼을 숨기고 상태 안내와 항상 보이는 닫기(X)만 표시한다. 전송 가능한 구성에서는 사유 선택 → 결과 내용 포함 여부(기본 미포함, 선택 시 미리보기) → 고정된 “신고 전송” → 동일 요청의 서버 접수증 확인 → 접수 상태/닫기 순이다. 사유 선택만으로 전송하지 않는다. 전송·닫기를 스크롤과 분리했고, 완료 후 다시 열어도 접수를 다시 전송하지 않는다. 불확실한 응답 재시도는 기존 동일 요청 ID/본문을 유지하며 stale 전송 동작도 현재 가용성을 재확인한다. 발음·억양 설명 문장은 분석/빈 피드백/피드백 카드3군데에서 제거했다. AI 생성·오류 가능성 안내, 평가 범위와 모델/프롬프트는 유지했다.

검증 완료: 관련5묶음34 PASS/실패0, 최종 TypeScript PASS. 로컬 HTTP/암호화 SQLite/합성 자료로 사유·선택 첨부·인증·실패·멱등성·접수증·계정/문맥 변경을 검사했다. DEV360dp 및320dp/글자140%에서 닫기/전송이 모두 화면 안에 있고 본문 스크롤 전후 위치가 같음을 확인했다. DEV 미리보기는 전송 요청 시 무조건 거절하며 SDK/네트워크/DB/가짜 접수증을 사용하지 않는다. 실제 신고·개인자료 업로드·Flip5/Fold8 조작·Play/Render 배포는 하지 않았다. 화면 설정은1680x2200/밀도320/글자1.0으로 복원했다. 확인 시각 2026-10-18T15:57:48.370242+09:00.

남은 출시 준비: 실제 신고 접수 활성화는 미완료다. 코드에는 인증된 신고 경로와 선택적 암호화 수신함이 있으나 운영 준비 상태는 이번에 조회하지 않았다. 안전한 전용 수신함 설정/보존/검토 절차와 승인된 클라이언트 가용성 구성을 확인해야 한다. 현재 canary 가드·서버/키 설정을 바꾸거나 문구만으로 접수 성공을 표시하지 않는다. 이번 UI 정리는 앞선 로그인 정리와 다음 묶음 업데이트에 포함하며 아직 휴대폰 적용 전이다.

근거: `.local-beta/report-feedback-ui-20261018/`의 `summary.json`, `tests.json`, `layout-verification.json`, PNG/JSON, `task-only.diff`, 수정 전 `before/`. DEV 신규 `ReportSafetyPreview.tsx`는 다음 릴리스에서 다른 DEV 도구와 함께 번들 제외 여부를 확인한다.

## 로그인 필수 정책에 맞춘 Guest 안내·토스트 제거 — 2026-10-18

사용자의 최신 승인 반영: 로그인해야 녹음할 수 있는 현재 정책에 불필요한 기록 연결/분리 확인창, 설정의 Guest 안내, 로그인 전 Guest 건수/연결 정책 조회를 제거했다. v40에서 추가했던 완료 토스트와 registry→coordinator→controller→앱 루트 알림 전달, DEV 토스트 미리보기, 사용하지 않는 Guest UI 속성/메서드도 제거했다. 연령/인증 안전 절차 뒤 로그인 성공 시 일반 화면으로 진입한다. 구버전 미귀속 기록을 보존하는 원자적 내부 연결, 후속 계정 분리·소유권 검증, 영구 녹음 및 백업 전용 처리는 유지했다. DB 스키마나 개인자료를 변경하지 않았다.

코드·합성 검증 완료: 관련6묶음115 PASS/실패0, 최종 TypeScript PASS. 실제 SQLite·합성 녹음으로 구버전 최초 연결/재시작/계정 전환/취소/실패/롤백/소유권 및 백업 컨트롤러 경계를 확인했다. DEV 시작 화면에서 제목·슬로건·로그인 버튼과 추가 기록 안내 부재를 확인했다. 확인 시각 2026-10-18T15:47:06.061147+09:00.

배포 상태: 이번 정리는 새 AAB 업로드/Play 출시/Render 변경 없이 다음 묶음 업데이트용 코드로 준비했다. Flip5/Fold8 조작·실제 로그인/개인자료 연결·복원·삭제/초기화·유료 호출은 미실행이다. 앞서 출시한 v40에는 토스트가 포함돼 있으며 이 정리가 기기에 적용됐다고 보고하지 않는다. 기존 내부 테스트의 현재 상태를 이번 작업에서 새로 조회하거나 바꾸지 않았다.

다음 빌드 주의: v40 소스와 비교 시 `src/ui/accountRecordNotice.ts` 삭제는 이번 승인된 의도적 변경이다. 이전 v40 후보 검증의 필수 파일 목록에서 이 모듈을 제거하고 로그인/계정 경계가 최신 소스로 묶였는지 확인한다. 삭제된 파일을 옛 산출물에서 복원하지 않는다.

근거: `.local-beta/login-flow-cleanup-20261018/`의 `tests.json`, `summary.json`, `task-only.diff`, 수정 전 `before/`, DEV 로그인 PNG/JSON. 초기 검사에서 이전 화면 API 참조와 잘못 지정한 검사 경로를 정리한 뒤 최종115 PASS와 타입 PASS를 확인했다. 이전 실패 결과는 `tests-first-attempt.json`으로 보존했다.

## v40 최초 로그인 기록 연결 간소화·실기 반영 대기 — 2026-10-18

사용자 승인2번 구현 완료: 첫 로그인 계정에 아직 귀속되지 않은 기존 기록은 별도 확인창 없이 기존 원자적 연결 정책으로 이어 사용한다. 소유권 저장 완료·SDK 동일 계정 재확인·현재 세션 게시가 모두 끝난 뒤에만 “기존 기록을 계정에 합쳤습니다.” Android 토스트를 표시한다. 로그인 화면이 전환 중 해제돼도 앱 루트 소유 알림이 동작한다. 빈 기록·취소·인증 실패·저장 롤백·계정 불일치에는 성공 알림이 없고 재로그인·재시작·다른 계정에서는 반복되지 않는다. 기존 소유권 정책·DB 스키마·음성 경로·무료 횟수 규칙을 바꾸지 않았다. 최초 연결 대상이 아닌 남은 Guest 자료의 분리 보존 안내는 유지한다.

실제 출시 완료: `com.justspeak.app` v40, release19, `40 - VERORY first login record connection`, 기존 내부 테스트에 게시했다. Console 실제 상태 “내부 테스터에게 제공됨”/활성, 게시14:56 KST, 검토 “검토되지 않음”. 테스터·국가·판매 설정 변경0. 확인 시각 2026-10-18T15:02:05.201243+09:00. AAB SHA256 `8c164a771682ccac45482a877fc4156be39e378a50b73d2fe26568e38f9afcbb`. 고정 소스383개·번들 로컬 소스180개 일치, 기존 업로드 서명 일치, 새 Android 권한0, 서버/DEV/개인DB·백업·키 포함0.

코드·합성 검증 완료: 관련4묶음106 PASS/실패0, 최종 TypeScript PASS. 실제 SQLite·합성 음성 원본으로 첫 연결 성공/취소/실패/롤백/동시성/계정 전환/재로그인과 알림 순서를 확인했다. DEV Android에서 실제 네이티브 토스트를 확인했으며 미리보기는 소유권 연결·SDK 인증·통신을 하지 않는다. 개인자료 최초 연결을 실기에서 실행한 것으로 보고하지 않는다.

실기 반영 대기: Flip5 설치는 Google Play v39다(2026-10-18 14:59:49 KST 설치 메타데이터). 15:00 KST까지 정상 상세 화면 재진입 후에도 Play 버튼은 “열기”이며 v40 업데이트 버튼이 없다. 배포 반영 지연은 가능성이며 정확한 원인은 미확정이다. 최초 설치 시각 `2026-10-15 07:02:15` 유지. 이 작업에서 Flip5 로그아웃·삭제·재설치·초기화·개인자료 연결/복원·음성 전송·AI·결제·Render 배포·프로덕션/판매 활성화는 하지 않았다. v40 설치·개인자료 첫 로그인은 아직 미실행이다.

근거: `.local-beta/internal-v40-20261018/`의 `release-actual.json`, `candidate-verification.json`, `source-freeze.json`, `phone-latest.json`, Console PNG/텍스트; `.local-beta/first-login-notice-20261018/`의 `tests.json`, `summary.json`, `task-only.diff`, `before/`, DEV 토스트 PNG. 참여 링크 https://play.google.com/apps/internaltest/4700984984265510346 .

## v39 UI 수정·Flip5 업데이트 확인 — 2026-10-18

실제 완료: `com.justspeak.app` v39를 기존 내부 테스트에 출시했다. release18, `39 - VERORY profile and age fixes`, Console “내부 테스터에게 제공됨”/활성, 게시 14:38 KST, 검토 “검토되지 않음”. 기존 테스터·국가 설정을 변경하지 않았다. Flip5 Google Play 업데이트 후 versionCode39, 최초 설치 시각 `2026-10-15 07:02:15` 유지, 프로필 Free/피드백3/3, 작은 새로고침 아이콘 및 조회1회 뒤3/3 정상 복귀, 기존 답변노트7개 목록/일반4탭 진입을 확인했다. 확인 시각 2026-10-18T14:43:41.545746+09:00. Play가 처음에는38을 제공해38→39 순으로 업데이트됐으며 삭제·재설치·초기화는 하지 않았다.

수정: 연령 모달에 네이티브 안전 여백 적용; 프로필 큰 연결/재확인 버튼을 피드백 카드의 접근성 이름이 있는44dp 아이콘으로 대체(동의 화면은 유지); 오류 상태의 명시적 재시도는 거절된 캐시 세션을 재사용하지 않고 서버 세션을 새로 교환한다. 사용자 요청2번은 의견 확인 전이므로 기존 기록 연결 선택창을 유지했다. 추천은 최초 계정에 아직 귀속되지 않은 기록만 원자적으로 연결한 뒤 성공 토스트를 표시하는 방식이다. 다른 계정 소유 자료는 자동 병합하지 않는다.

검증: 관련8묶음128 PASS/실패0, 최종 TypeScript PASS. DEV360dp 및320dp/글자140%에서 연령 창 상단 겹침 해소와 작은 재시도 UI를 실제 렌더링으로 확인하고 에뮬레이터 표시 설정을 복원했다. v39 번들 소스179개/고정 소스382개 일치, 기존 서명 일치, 새 Android 권한0, 서버/DEV/개인DB·백업·키 포함0. AAB SHA256 `d2a1ba2e3ed258825f9c9ff35a34cd20df4d168229c96a4096d92be045e7fbec`.

한계: 최초 화면의 계정 조회 실패 원인은 미확정이다. 서버 공개 준비상태200, 수정 적용 전 v36 재실행만으로도 Free3/3이 복구됐다. 서버 로그 브라우저 접근은 거절돼 우회하지 않았다. 새 로그인/연령 입력을 Flip5에서 반복하지 않았고, 연령 모달 레이아웃은 DEV에서 검증했다. 실제 녹음 전송·AI·결제·복원·개인자료 변경·Render 배포·프로덕션 게시·판매 활성화는 미실행이다.

근거: `.local-beta/internal-v39-20261018/`의 `release-actual.json`, `candidate-verification.json`, `source-freeze.json`, `phone-latest.json`, `phone-ui-history.jsonl`, `play-v39-provided.png`; `.local-beta/profile-feedback-fixes-20261018/`의 `summary.json`, 검사 JSON, 화면 PNG, `task-only.diff`, 수정 전 `before/`. 참여 링크 https://play.google.com/apps/internaltest/4700984984265510346 .

## v38 내부 테스트 출시·실기 확인 대기 — 2026-10-18

실제 완료: 최신 변경을 묶은 `com.justspeak.app` v38을 기존 내부 테스트에 업로드·출시했다. Console의 실제 상태는 “내부 테스터에게 제공됨”, 트랙 활성, 검토 상태 “검토되지 않음”이며 정식 심사 완료/프로덕션 출시로 해석하지 않는다. 출시명 `38 - VERORY login and saved feedback`, release17, 확인 시각 2026-10-18T13:22:15.045160+09:00. 기존 선택 ‘개발자만’2명과 참여 링크 https://play.google.com/apps/internaltest/4700984984265510346 을 유지했고 테스터·국가·판매 설정을 바꾸지 않았다.

포함: 로그인 필수 시작 화면(제목·슬로건·로그인), 말하기/답변노트/단어장 공통 계정·피드백 상단과 조회 중 높이 고정, ‘피드백’ 문구 통일, 로컬 저장 녹음의 명시적 피드백 요청/재시도·결과 복구, 새 백업 복원 시 정규 답변/녹음 연결 유지. 과거 불명확한 ID의 자료를 자동 수정하거나 개인 데이터를 복원하지 않는다. 실제 AI·결제 제한과 계정·기기 허용 목록은 유지한다.

검증: 고정 소스382개/실제 번들 로컬 소스179개 일치, 기존 업로드 서명 일치, 추가 Android 권한0, debuggable/allowBackup=false, 서버/DEV 미리보기/개인DB·백업·키 파일 포함0. AAB SHA256 `c64f94f16659e44c56436b630c5daa773f1bbaf4c7472adaae938bffdbf018b8`, 26,008,834 bytes. 직전 DEV 관련104 PASS/타입 검사와 복원 관련68 PASS에 더해 배포 안전10묶음114 PASS를 확인했다. source-freeze 이후 실제 빌드 코드가 바뀌지 않았음을 재검증했다. 빌드 성공만으로 출시 완료를 선언하지 않고 Console 제공 상태를 확인했다.

실기 대기: 2026-10-18T13:16:38.310035+09:00 읽기 전용 설치 메타데이터에서 Flip5는 Google Play v36, 최초 설치 2026-10-15 07:02:15다. 화면/계층/입력값을 수집하거나 앱 삭제·초기화·재설치/복원을 하지 않았다. 사용자가 Play에서 v38 업데이트 후 인증 입력을 마치고 일반 화면 준비를 알려야 실기 화면을 확인한다. 업데이트 뒤 설치 버전/출처/최초 설치 시각과 기존 자료·일반4탭·프로필/로그인·상단 표시를 확인할 예정이다. 실제 로그인·피드백 전송·결제 검증 완료로 보고하지 않는다. Fold8은 사용하지 않았다.

근거: `.local-beta/internal-v38-20261018/`의 `release-actual.json`, `candidate-verification.json`, `source-freeze.json`, `release-safety-tests.json`, `phone-before.json`, `play-v38-provided.png`, `review-and-status.json`. 후보 AAB는 같은 폴더 `VERORY_v38_login_and_saved_feedback.aab`이며 Flip5에 adb로 설치하지 않는다.

## DEV 출시 전 UI 확인·조회 중 높이 보완 — 2026-10-18

실제 DEV 화면 확인 완료: 첫 로그인 제품 영역의 제목·슬로건·로그인 버튼, Google 아이콘 팝업과 닫기, 말하기·답변노트·단어장의 공통 상단, 프로필 중복 상단 없음, 최근 기본 보기와 검색 키보드 전후 고정 상단. 별도 DEV 표시 미리보기에서 기존 실제 구성요소로 합성 계정 이름/메일·3/0회·조회 중·실패/재시도와 서비스 미연결 피드백 차단을 확인했다. 계정 예시는 `qa@example.invalid`이며 실제 계정/무료 권한/서버 연결이 아니다. 미리보기는 실제 Guest vault를 재분류하지 않고 AccountExperience/인증 제공자를 주입하지 않아 요청 시 로컬 작업/전송보다 앞에서 차단된다. 새 음성/분석 자료를 생성하지 않았다.

확인 중 발견한 문제 수정: 조회 중 작은 스피너로 바뀌면 횟수 표시 높이가 줄어 본문이8dp 움직였다. 공통 상단의 값 영역에 글자 배율을 반영한 최소 높이를 예약했다.360dp/글자100%에서3회/0회/조회 중/실패 모두 `[0,359][720,501]`,320dp/글자140%에서 모두 `[0,424][640,600]`으로 확인했다. 기존 계정·횟수·동의·서버·구매 정책은 변경하지 않았다. 파란 DEV 도구와 상태 전환 버튼은 제품 화면이 아니다.

검증: 관련8묶음 104 PASS, 실패0, 최종 TypeScript PASS. 미연결 미리보기의 요청이 로컬 작업·제공자 호출·성공 콜백을 실행하지 않는 검사도 포함했다. 에뮬레이터 크기1680x2200/밀도320/글자1.0으로 복원했고 마이크 권한false/호스트 음성입력OFF를 유지했다. SDK 실제 로그인·개인 녹음 전송·유료AI·실제 구매/결제·서버/Play 배포·Flip5/Fold8 조회나 조작은 실행하지 않았다. 최신 개발본의 Flip5 실기 확인은 내부 업데이트 후 남아 있다. 의존성/네이티브 변경이 없어 Expo 의존성 검사를 반복하지 않았다.

근거: `.local-beta/pre-release-ui-check-20261018/`의 `summary.json`, `tests.json`, `tests.log`, `final-typecheck.log`, `height-verification.json`, `height-verification-320-large.json`, 각 화면 PNG/JSON. 수정 전 파일은 `before/`, 이번 작업만의 변경은 `task-only.diff`에 보관했다. 사용자용 확인 이미지 사본은 기존 작업 공간 `artifacts/pre-release-ui-check-20261018/`에 있다.

## 복원된 로컬 녹음 피드백 추가 점검 — 2026-10-18

원인 재현: 기존 복원은 녹음과 답변의 ID를 각각 `tr_*`로 새로 만들었다. 그 결과 원본의 `local_learning_<audioId>` 관계가 깨져, 새로 복원한 음성 전용 답변은 엄격한 기존 피드백 준비·실행 검사와 UI 진입 조건을 통과하지 못했다. 합성 백업을 실제 SQLite와 계정별 파일 저장소로 복원하는 검사에서 수정 전 실패를 재현했다.

보완: 원래 ID와 음성 ID가 정규 관계이고, 전사·생성 결과·연습 연결이 없는 미처리 로컬 답변에 한해 복원 시 새 음성 ID에 맞는 새 답변 ID를 매핑한다. 양쪽 ID는 모두 새 값이며, 길이/중복 검사를 통과해야 한다. 모든 외래키는 같은 매핑을 사용한다. 원래 형태가 불명확한 과거 `tr_*` 답변이나 이미 피드백이 있는 답변에는 적용하지 않는다. 소유 계정·실제 파일·ID 일치·영구 제출 기록·파이프라인·UI의 검사를 제거하거나 완화하지 않았다. 이전 자동 승인 거절안은 사용하지 않았다. 운영 코드 변경은 `src/accounts/learningTransfer.ts` 한 파일이다.

코드·합성 검증 완료: 관련9묶음 68 PASS / 실패0 / 제외0, 최종 TypeScript PASS. 정규 로컬 녹음의 복원 후 요청과 같은 행 보완, 원본 파일/최초 이야기/선택 대본/연습 횟수 보존, 저장 실패 후 재시작에서 저장된 결과만 반영, 중복 복원 시 제출 작업 불변, 다른 계정/오래된 세션/다른 녹음으로 바꾼 연결의 차단, 연속 두 번 백업·복원,0회에서 정확한 기존 작업의 결과 확인, 복원 도중 실패의 전체 롤백을 확인했다. 기존 실제 Java 암호화/아카이브·SQLite 통합 합성 검사도 통과했다. 원본 개인 녹음과 실제 AI를 사용한 검증으로 보고하지 않는다.

범위: 이번 코드 이후 정규 로컬 자료를 새로 복원하는 경로를 해결했다. 과거 복원으로 이미 불명확한 ID가 된 음성 전용 자료는 자동으로 추정·재연결하지 않고 보존하며, 이 경로의 직접 피드백 요청은 계속 차단한다. 이미 피드백이 있는 복원 자료의 열람·재생은 그대로다. 개인자료 복원·실기 조회/업데이트·실제 유료 호출·결제·새 서버/Play 배포는 실행하지 않았다. 기존 내부v37에 포함되지 않은 개발본이다. 의존성/네이티브 변경이 없어 Expo 의존성 검사는 재실행하지 않았다.

근거: `.local-beta/restored-feedback-audit-20261018/`의 `before-results.json`(수정 전 재현), `verified-results.json`, `verified-tests.log`, `final-typecheck.log`, `summary.json`, `task-only.diff`. 수정 전 사본은 같은 폴더 `before/`에 보관했다.

## 시작 화면 최소화·저장 녹음 피드백 연결 — 2026-10-18

최신 사용자 요청을 반영했다. 로그인 전 첫 화면의 제품 영역은 VERORY / 기존 슬로건 “Build your speaking repertoire.” / 로그인 버튼만 남긴다. 무료 횟수 설명을 제거하고 기존 Google 아이콘 선택·연령 확인·인증 절차를 그대로 사용한다. 말하기·학습 탭 상단·처리 중 안내·녹음 제출·베타 안내 등의 사용자 화면에 있는 “AI 피드백”을 “피드백”으로 통일했다. AI 처리 안내·전송 동의·제공자·신고 기능과 모델/프롬프트는 유지한다.

3번 구현: 현재 앱에서 녹음만 로컬 저장한 로그인 계정의 답변에 “피드백 받기”를 연결했다. UI가 임의 URI나 질문을 제출하지 않고 현재 계정 소유의 답변 ID로 원본 녹음·질문을 다시 확인한다. 기존 영구 제출 기록(learning_<audioId>)과 ASR/생성 결과 checkpoint·서버 결과 조회를 사용한다. 새 답변 행을 추가하지 않고 같은 로컬 답변을 피드백이 있는 답변으로 원자적으로 보완하며 기존 생성일·최초 이야기·선택된 기준 대본·원본 파일·연습 횟수는 유지한다. DB 저장 실패 시 전체 보완이 롤백되고, 결과가 저장돼 있으면 재시작 후 추가 음성 전송/생성 없이 저장한다. 로컬 반영 직후 제출 완료 표시 전에 종료한 경우도 기존 결과를 읽어 마친다.

새 요청은 기존 동의/계정 검증/서버 한도를 통과해야 한다.0회에서 새 요청은 프로필의 구독 흐름으로 보내며, 같은 작업의 기존 결과 확인은 새 무료 횟수를 부여하지 않고 허용한다. 처리 중·검토 중인 다른 작업이나 미완료 피드백이 있으면 새 요청을 막는다. 숨은 화면·언마운트·계정 변경·연타를 차단하고 성공 시 정확한 같은 답변의 피드백 화면으로 이동한 뒤 상세 자료를 다시 읽는다. 요청 후 성공/응답 유실 모두 서버 잔여 횟수를 다시 조회한다. 상태 조회 실패가 이미 저장된 피드백을 취소하지 않으며, 저장된 결과만 로컬 반영하는 경로는 네트워크 없이 유지한다. Free 월3/유료 총33 정책은 변경하지 않았다.

실제 완료: DEV 전용 에뮬레이터에서360dp/글자100%,320dp/글자140%의 제목·슬로건·로그인 버튼과 학습 탭의 “피드백” 표시를 확인했다. 로그인 시작에는 학습 탭이 없다. 개발 도구의 파란 배너는 제품 화면 요소가 아니다. 마이크 권한false, 호스트 음성입력OFF를 유지했고 에뮬레이터 크기1680x2200/밀도320/글자1.0으로 복원했다.

코드·합성 검증: 전체190묶음2,133 PASS/2의도제외를 확인한 뒤 잔여횟수 갱신·진행 작업 차단을 최종 보완했다. 관련10묶음97 PASS와 TypeScript PASS로 재검증했다. 묶음별 마지막 결과를 합치면190묶음2,134 PASS/2의도제외/미해결실패0이며 실행 전후를 중복 합산하지 않았다. 실제 계정·개인 음성 전송/유료AI·구매·Flip5 조회/업데이트·서버 배포·새 Play 출시는 실행하지 않았다. 이번 개발본은 게시된 내부v37에 포함되지 않았다.

범위와 보류: 원래 로컬 답변/녹음 ID의 일치 검사를 유지한다. 백업 복원으로 ID가 바뀐 음성 전용 자료까지 일반화하려고 검사 완화를 검토했으나 자동 승인 검토가 소유권·잘못된 음성 방어 약화 위험으로 실행을 거절했다. 해당 완화 스크립트는 실행하지 않았고 원래 검사를 유지하는 경로로 구현했다. 백업에서 ID가 재작성된 음성 전용 자료에 대한 피드백 재요청은 이 완료 범위에 포함하지 않는다. 기존 피드백이 있는 복원 자료의 열람·재생은 변경하지 않았다. 실제 AI 제공/결제 제한은 유지하며 AI가 준비되지 않은 계정은 전송하지 않고 안내한다.

근거: `.local-beta/saved-feedback-20261018/`의 `summary.json`, `full-results.json`, `final-related-results.json`, `final-typecheck.log`, `dev-ui-verification.json`, `welcome-slogan-360.png`, `welcome-slogan-320-large.png`. 기존 변경 파일의 이번 작업 전 사본은 같은 폴더의 `before/`에 보관했다.

## 로그인 필수 진입·세 학습 탭 고정 상단 완료 — 2026-10-18

최신 사용자 결정에 따라 Guest 무료AI 제안은 폐기했다. 일반 계정 앱은 로그인 전 전면 시작 화면만 표시하며 학습 탭/계정 서비스를 마운트하지 않는다. 로그인 버튼→기존 Google 아이콘 팝업→기존 연령/인증·자료 연결 절차를 재사용한다. SDK 로그인이 복원되면 기존 계정 자료로 바로 들어가고, 로그아웃 시 시작 화면으로 돌아간다. 이전 로그인 전 자료를 삭제하거나 자동으로 다른 계정과 합치지 않는다. 첫 계정 연결·로그아웃·재로그인의 기존 DB/음성 해시 보존을 검증했다. 무료는 로그인한 Free 계정의 월3회, 유료는 총33회라는 기존 서버 원장을 유지하며 Guest권한/추가무료혜택을 만들지 않았다. DEV의 별도 로컬 capability는 UI 검증과 기존 자료 호환용이며 일반 사용자 Guest 진입이 아니다.

말하기·답변노트·단어장은 본문 스크롤 밖의 같은 계정/잔여횟수 상단을 공유하고 프로필/설정에는 중복 표시하지 않는다. 표시할 일반 화면과 인증된 계정이 준비됐을 때 기존 서버 상태를1회 조회한다. 조회 중 진행 표시, 실패 시—와 작은 재시도, 미동의 시 이용 안내로 이동하는 명시적 버튼을 제공한다. 실패 자동 재시도·숨은 화면 요청·오래된/언마운트된 헤더 콜백·Guest DEV 연결을 막고, 새 동의/로그인/구매/AI를 자동 실행하지 않는다. 프로필과 같은 상태를 사용하며0회와 미확인을 구분한다.

실제 완료: DEV 360dp 로그인 시작/Google 선택 팝업/닫기, 320dp·글자140% 시작 화면, 세 학습 탭/본문 스크롤/검색 키보드의 동일한 상단 좌표, 프로필 중복 없음 확인. 로그인 첫 화면의 상태바 대비도 보완했다. 기존 DEV 마이크 요청은 허용 없이 취소했고 마이크 권한false/PC입력OFF를 유지했다. 기존 에뮬레이터 크기1680x2200/밀도320/글자1.0으로 복원했다. 개인자료나 실제 계정 정보를 새로 가져오지 않았다.

코드·합성 검증: 전체188묶음 실행에서187통과/기존브랜딩소스경로검사1실패를 확인했다. 새 공통 헤더·시작 화면을 검증하도록 경로를 갱신한 뒤 관련10묶음112 PASS로 재검증했다. 묶음별 마지막 결과를 합친188묶음에서2,117 PASS/2의도제외/미해결실패0이며, 수정 전후 중복 사례를 합산하지 않았다. 최종 TypeScript PASS. 로컬 증분 타입 검사 캐시는 `.local-beta/typecheck.tsbuildinfo`에 보관한다. 의존성/네이티브/모델/프롬프트/서버/보안 키는 바꾸지 않았다.

3번의 ‘저장 녹음→AI 피드백’ 직접 액션은 이번에 구현하지 않았다. Guest를 없애도 로그인 사용자가 오프라인/연결 오류로 녹음만 저장할 수 있어 별도 연결 경로는 여전히 유용하다. 기존 AI/결제 제한과 실제 전송 동의 경계는 유지한다. 이번 변경은 개발본이며 기존 내부v37에는 포함되지 않았다. 새 Play 빌드/게시·Flip5 업데이트/화면조회·복원/초기화·실제AI/구매·서버배포는 실행하지 않았다. Flip5 일반 화면 준비 확인 대기는 계속 유지한다.

근거: `.local-beta/login-shared-header-20261018/summary.json`, `full-results.json`, `final-targeted-results.json`, `final-typecheck.log`, `dev-header-layout.json`, `dev-permission.json`, 같은 폴더의 DEV PNG/JSON. 이 기록은 이전 Guest 체험 제안과 화면 준비/검증 대기 기록보다 우선한다.

## v37 내부 출시 실제 완료·Flip5 화면 준비 대기 — 2026-10-18

사용자가 고정된 v37 AAB 업로드·기존 ‘개발자만’2명 대상 내부 출시를 명시 승인했다. 이전 자동 승인 검토 차단은 이 승인으로 해소됐다. 같은 SHA256 bd659dd28d281af53b80a9b747e57f1a2eed81f19a38808ef26966238cde136e 파일1개만 업로드했고 Console에서 실제 versionCode37/arm64-v8a/target36을 대조했다. release16을 저장·출시했고 활성/‘내부 테스터에게 제공됨’/게시2026-10-18 05:04/검토되지 않음을 실제 확인했다. 단순 제출 수락으로 완료 처리하지 않았다. 지원 기기 신규 제외0, 가독화 파일 미첨부 권고1건. 테스터/국가 설정·상품 판매·프로덕션·서버·권한을 변경하지 않았다. 참여 링크는 https://play.google.com/apps/internaltest/4700984984265510346 이다.

05:05:33 KST Flip5 설치 정보만 읽기 전용 재조회한 결과 여전히Play출처v36/최초설치2026-10-15 07:02:15다. 일반4탭 화면 준비 확인은 아직 없어 계층/인증 입력/화면을 조회하거나 촬영하지 않았다. v37 Flip5 업데이트·실기 UI 테스트·휴대폰 스크린샷은 대기다. 설치/삭제/초기화/복원은 실행하지 않았다. `play-v37-provided.png`는 Console 실제 제공 상태이며 Flip5 앱 스크린샷이 아니다. 근거: `.local-beta/flip5-ui-v37-20261018/release-actual.json`, `candidate-verification.json`, `review-and-status.json`, `play-v37-provided.png`.

## Flip5 UI 적용용 v37 후보·출시 전 점검 — 2026-10-18

실제 완료: Flip5 SM-F731N의 com.justspeak.app은 Play 출처v36/최초 설치2026-10-15 07:02:15로 확인했다. 설치 서명CF3129…와 로컬 업로드 서명E7E31A…가 달라 직접 덮어쓰기를 하지 않았다. Console 최고 업로드/내부 제공 버전36, 기존 선택된 ‘개발자만’2명과 참여 링크를 읽기 전용 확인했다. 같은 외부 Firebase 설정·기존 업로드 키·엄격한 검증 모드로 v37을 로컬 빌드했다. 후보 SHA256 bd659dd28d281af53b80a9b747e57f1a2eed81f19a38808ef26966238cde136e, 26,002,158 bytes. 고정 소스377개/실제 포함 클라이언트175개 일치, 새 Android 권한0, debuggable/allowBackup=false, 개인DB/백업/키·서버 소스 포함0이다.

코드·합성 검증: 직전 헤더5묶음56 PASS/TypeScript PASS 후 소스 변경 없이 후보를 생성했다. 추가 출시 안전7묶음86 PASS(서명 래퍼·설치 검증·Guest 실제 파일 보존·프로필·할당량·녹음 진입·피드백 경계). 앞선 전체187묶음 분리 통과와 이번 관련 검증은 실행 범위를 구분한다.

사용자 입력/승인 대기: 자동 승인 검토가 Play ‘새 버전 만들기’를 실행 전에 거절했다. 사유는 Flip5 적용/테스트 요청이 새v37 Play 업로드의 명시 승인까지 포함하지 않는다는 것이다. v37 AAB와 기존 내부 테스터2명에 한정해 업로드·내부 출시 승인을 별도로 요청했다. 초안/업로드/출시0건이며 우회하지 않는다. Flip5 일반4탭 화면 준비 확인도 아직 없어 화면/계층/인증 입력을 조회하거나 촬영하지 않았다. 실제 설치는v36이며 v37 적용·UI 기능 검증·스크린샷은 미완료다. 삭제/초기화/복원/권한 변경/실결제/AI/서버 배포는 실행하지 않았다.

출시 전 코드 검토: (P1) Guest는 현재 로컬 녹음만 가능하므로 원래 기대한 Guest 무료AI3회와 제품 정책/서버 권한/UI를 일치시켜야 한다. (P1) 프로필을 열기 전 말하기 잔여 횟수는—로 남을 수 있어 상태 조회/재확인 동선이 필요하다. (P2) 녹음만 저장한 답변에 로그인 후 같은 녹음의 명시적 AI 요청 동선이 없다. (P2) 질문 소진/제출 복구에서도 계정/잔여 헤더를 유지할 필요가 있다. 후보는 계속 AI/결제 제한 검증판이며 실제 AI·구매/갱신/만료 검증은 일반 출시 전 별도 단계다.

근거: `.local-beta/flip5-ui-v37-20261018/{installed-before,candidate-verification,review-and-status}.json`, `release-safety-tests.log`, `.local-beta/speaking-header-20261018/{targeted-tests,typecheck}.log`. 후보는 같은 폴더의 `VERORY_v37_ui_guest_header.aab`.

## 말하기 상단 계정·피드백 표시 — 2026-10-18

말하기 상단에 SDK 닉네임/이메일 또는 작은 로그인 버튼과 공유된 서버 잔여 AI 피드백 횟수를 표시한다. 미확인 횟수는 —이며 Guest에게 임의의 무료3회를 부여하지 않는다. 아래 중복 횟수·프로필 안내는 제거하고 Guest 녹음/저장을 유지했다. 로그인은 기존 녹음 이탈 보호를 거쳐 프로필의 로그인 선택창을 연다. 계정은 표시용 이름/이메일만 전달하며 Guest vault에는 전달하지 않는다. 새 인증·서버 자동 연결·AI/구매 호출은 추가하지 않았다. 관련5묶음56 PASS, TypeScript 통과. DEV 화면은 기존 권한 창으로 일반 앱이 전면이 아니어서 조회를 중단했다. 마이크 허용/실제 화면 검증은 대기이며 Flip5 업데이트·Play/Render 배포는 하지 않았다.

## Guest 로컬 녹음·저장 복구 — 2026-10-18

말하기에서 Guest도 녹음·재생·녹음 저장 후 답변노트 재열기가 가능하도록 구현했다. AI·전사·무료3회 권한을 Guest에게 새로 부여하지 않으며 단순 녹음으로 연습 완료 횟수를 올리지 않는다. 최초 이야기/대본과 실제 로컬 파일을 보존하고 중복 저장·다른 계정 접근을 차단한다. TypeScript와 고유187묶음의 분리 회귀 검증 완료. 초기 실행기 중단 및 재검증 내역은 [상세 기록](VERORY_GUEST_LOCAL_RECORDING_2026-10-18.md)에 구분했다. DEV 녹음 버튼은 실제 확인했으나 마이크 권한은 사용자 직접 선택 대기이며 실제 녹음·재생 성공으로 보고하지 않는다. Flip5 업데이트·Play/Render 배포 없음.

## UI 간소화 개발본 완료 — 2026-10-17

설정4개 메뉴·짧은 질문 도구·대본/연습 우선 상세·간결한 단어장/결제 도움말을 구현했다. 프로필을 직접 열 때 인증된 상태를 조회하며, 동의 응답/첫 횟수 조회 유실은 같은 계정의 정확한 서버 receipt를 한 번 확인한 뒤 복구한다. 동의 재전송/권한 완화/임의 횟수 지급은 하지 않는다. TypeScript 및 전체186묶음2,100 PASS/2의도제외. 기존 DEV 예시와320dp/글자140%·360dp·840dp 화면 확인 완료. Expo doctor는 네이티브/app.json 병행 구성 경고1건(20/21). Flip5 업데이트·새 Play/Render 배포는 하지 않았다. 이전 v36 실검증 내용은 아래 기록이며 이번 UI가 배포됐다는 뜻이 아니다. [상세 기록](VERORY_UI_SIMPLIFICATION_2026-10-17.md).

## 실제 무료3회·재실행 영속성·RTDN 수신 검증 완료 — 2026-10-17 21:08 KST

사용자가 최초 이용 안내/연령 선택/동의하고 연결을 직접 완료했다. 동의 직후 앱에 일반 연결 오류가1회 표시됐으나 서버 read-only 확인에서 서비스 동의1/연령선언1이 정상 저장돼 있었다. 저장된 receipt의 형식/정책·서비스 version2는 유효했고 폰/서버 초 단위 시간이 일치했다. 정확한 최초 오류 원인은 미확정이며 네트워크/시계 오류로 단정하지 않는다. 재동의 없이 상태 조회를1회 다시 실행하자 연결이 성공했고 프로필에 실제 Free/AI답변3/3회 남음이 표시됐다.

상태 새로고침 후 동일3/3을 확인했다. VERORY만 force-stop→cold launch한 뒤 일반4탭·기존 SDK 로그인 유지와 재동의 없는 재연결 성공을 확인했다. 검증용 빌드는 재실행 시 자동 연결하지 않으므로 재연결 전 카드가 미확인이고 명시적 연결 후3/3이 돌아오는 실제 동작이다. 서버는 계정1/동의1/연령선언1/무료원장계정1/무료기간1/total3/available3이며 갱신시각2026-11-17 20:58:09.099 KST가 동일하게 유지됐다. 재실행 후에도 설치 검증행1개/동일 설치해시/version36/허용된 active session1을 확인했다. 로그아웃·실제 AI 차감·미래 월 갱신·실제 유료33회 지급을 이번 실검증으로 확대하지 않는다.

기존 Pub/Sub push 구독을 읽기 전용으로 재조회해 ACTIVE/기존topic/새 검증서버endpoint와audience/기존OIDC주체/ack30초 일치를 확인했다. Play Console의 com.justspeak.app 수익 창출 설정에서 RTDN OFF/빈topic인 기존 상태를 확인한 뒤, 승인된 projects/verory/topics/verory-play-rtdn과 '정기 결제, 무효화된 구매만 해당'으로 설정했다. Flip5 앱 프로세스 부재를 확인한 상태에서 테스트 알림 버튼을 정확히1회 눌렀고 설정 저장을 실행했다. 성공 toast를 놓쳐 그 자체를 근거로 삼지 않았다. 재접속한 Console에서 체크/topic/선택radio가 유지됨을 실제 확인했다.

Cloud Monitoring의 해당push구독 push_request_count는 전 기준15분0건, 테스트 후2026-10-17 12:04~12:05 UTC(21:04~21:05 KST)에 response_code=ack_204/response_class=ack/int64Value1인 시계열1개였다. 실제 앱종료 상태의 HTTPS204 ACK와 서버의 엄격한 OIDC·body·subscription·package 검증 경로 완료를 확인했다. 추가 테스트 전송0회다. 최종 서버 원장은 테스트 전후 같은 무료기간/3/3,계정1,작업0,구매0,upstream0으로 유지됐다. 폰은 다시 열어 재연결하고 Free3/3 프로필로 돌려놓았다.

Console 재조회 중 ERR_CONNECTION_CLOSED와 오류 data URL 제어 제한이1차 발생했다. 같은 기존 브라우저에서 정상 HTTPS Console 주소로만 새 탭을 열어 저장 유지 확인을 완료했고 보안 경고/URL 제한을 해제하거나 세션을 옮기지 않았다. 오류 탭 닫기는 정책 제한으로 보류했다. 정상 탭만 후속 화면으로 남긴다. 폰 카드 캡처는 PNG 수신 실패로 저장하지 않았으며 실제 카드 표시는 개인정보를 제외한 UI계층과 서버 원장으로 기록했다. Console RTDN 증거 이미지는 계정상단/라이선스키 영역을 제외해 저장·확인했다.

남은 개선: 최초 동의 저장 뒤 일반 오류로 표시된1회 실패의 원인/안전한 상태복구 UX, 일반 출시판의 자동 연결/조회 UX. 남은 실제 출시 검증은 별도 승인된 판매·라이선스 구매/갱신·만료와 실제AI/개인자료 처리 운영이다. 이번에는 상품 monthly-33 월12900원 초안/판매 비활성, 기존 LIVE/내부v36/키/IAM을 유지했고 실제 결제·환불·AI호출·자료복원0회다. 앱/서버 소스를 수정하지 않아 전체 합성검사/빌드/Play게시를 반복하지 않았다.

근거 .local-beta/verification-client-20261017의 free-allowance-verification-summary.json, allowance-first-actual.json, allowance-after-restart-actual.json, allowance-after-rtdn-actual.json, rtdn-test-status.json, rtdn-metrics-before.json, rtdn-metrics-after.json, rtdn-console-saved.png. 비밀값/계정주소/기록원문/음성은 포함하지 않는다.

## 본인 계정·Flip5 등록 및 billing-only 실제 연결 완료 — 2026-10-17 20:50 KST

사용자가 직전 거부 사유를 포함한 구체적 서버 설정·재배포 범위를 명시 승인했다. 승인 후16개 환경변수를 replace=false로 병합 저장했고 성공했다. 이 작업이 배포 dep-db9m1pmq1p3s738or1r0를 자동으로 시작해 중복 trigger는 실행하지 않았다. 동일 commit ccb194d91ac304ffd0c61f899aa83b5e090f31ce의 배포가20:50:44 KST live 완료됐다. 기존 LIVE는 수정하지 않았다.

실제 새 인스턴스에서 readAccountVerificationConfig를 검사해 billing-only/본인 계정1개/Flip5설치1개/staged secrets/AI mock·실행0·키없음/신고OFF를 확인했다. 기존 Auth·Publisher·구독키의 inode24/25/26,0600,런타임소유/단일링크/정규파일 상태가 유지됐다. 건강·준비 검사200, 계정challenge GET405(POST 전용), 인증 없는billing/status401, AI transcribe404다. 구독 판매/키/IAM 변경은0건이다. 테스트 구매 토큰 허용은 설정됐지만 실제/테스트 구매·환불을 실행하지 않았다.

Flip5 기존 로그인 상태에서 프로필→구독하기(안내만)→계정 서비스 연결을 실행했다. 실제 Firebase 사용자 검증·허용목록·Play 설치 증명을 통과해 최초 서비스 이용 안내/연령대 화면으로 이동했다. 서버 read-only 검사에서도 account1/active session1, 모든 계정·설치가 승인 해시와 일치했다. 원문 이메일/UID/JWT/credential은 출력하지 않았다. 동의 전 스냅샷은 service consent0/연령선언0/무료원장0/구매0/AI작업0/upstream0이다.

사용자에게 휴대폰에서 이용 안내를 읽고 본인 연령대를 직접 선택한 뒤 '이용 안내를 확인했어요'→'동의하고 연결'을 누르도록 요청했다. 연령을 임의 선택하거나 최초 동의를 대행하지 않았다. 동의 후 무료3/3 표시·새로고침/재시작 영속성·RTDN 테스트1회는 아직 확인 전이다. 폰 앱 삭제/재설치/초기화/복원·외부 녹음 업로드·결제·유료AI는0회다. 추가 Play 빌드/게시 없이 이미 설치된v36을 사용했다.

근거 .local-beta/verification-client-20261017의 billing-runtime-actual.json 및 갱신된 flip5-registration-readiness.json. 이전 '승인 거부/설정 미적용' 기록은 이번 명시 승인과 실제 성공으로 해소됐고, 최초 이용 안내는 사용자 입력 대기다. 소스 변경이 없어 전체 합성 검사/빌드는 반복하지 않았다.

## Flip5 v36 설치·실제 등록 코드 준비 완료 — 2026-10-17 20:42 KST

사용자가 Play 업데이트 및 일반 화면 준비를 확인했다. Flip5는 versionCode36/Play 출처이며 최초 설치 시각2026-10-15 07:02:15를 유지했다. 인증 입력 화면을 수집하지 않고 정적 메뉴만 골라 프로필→설정→출시 전 연결 확인→계정·기기 등록 정보 준비를 실행했다. 기존 로그인 유지, 등록용64자 해시2개 생성 및 성공 문구를 실제 확인했다. 사용자 원문/이메일/UID/JWT/credential/음성은 출력·파일 저장하지 않았다.

새 Render 서버의 gateway.sqlite를 read-only로 열어 기기 확인 코드와 설치 session_id의 해시가 정확히 일치하는 행1개를 확인했다. version36/package/Play 앱 서명 일치, 미철회/미만료, verified_at2026-10-17T11:42:19.291Z였다. 이는 실제 strict Play 증명 성공이다. 앱의 기존 SDK token refresh는 통과했으나 서버의 Firebase 사용자 토큰 검증/동의/무료 원장은 billing-only 전환 전이라 아직 미실행이다.

본인 계정1개/Flip5설치1개와 기존 private 자격 파일을 사용한 billing-only 제안 설정 검사는 실제 호스트에서 PASS했다. 다만 merge 환경변수 저장이 자동 승인 검토에서 거부됐다. 검토 이유는 billing-only 전환과 테스트 구매 토큰 허용 설정에 대한 명시 승인 부재였다. 거부된 변경을 Dashboard나 Shell로 우회하지 않았다. 설정 저장/신규 배포/허용목록 적용은0건이며 기존 서버는 bootstrap을 유지한다. 실제 구매·환불·유료 AI·판매 활성화는 제안에도 포함하지 않는다. 해당16개 설정 병합 및 같은 서버 코드 재배포에 대한 구체적인 승인 질문을 남겼다.

새 앱 빌드/Play 배포 반복, 원본 데이터 삭제/복원, 키·IAM 변경은 하지 않았다. 서버 bootstrap dep-db9kc68m7kps73dnkc4g/commit ccb194d91ac304ffd0c61f899aa83b5e090f31ce, 기존 LIVE와 월12900원 monthly-33 초안 유지. 근거 .local-beta/verification-client-20261017/flip5-registration-readiness.json. 전체 검사는 소스 변경이 없어 반복하지 않았다.

## v36 내부 테스트 실제 출시 완료 — 2026-10-17 20:15 KST

사용자가 최종 v36 내부 테스트 출시와 Flip5 데이터 유지 Play 업데이트를 명시 승인했다. 기존 빈 초안 release15에 최종 AAB(SHA256 5726c960cde256177a6a0394b017334d302878c414d7df2f6067ff04bbf786ee, 25,996,951bytes)를 업로드했고 Console에서 versionCode36/기존 versionName/arm64-v8a를 확인했다. 차단 오류 없이 가독화 파일 미첨부 경고1개가 있었다. 표시된 모든 폼 팩터에서 지원 기기 추가/제외0이었다. 기존 테스터/국가 설정을 수정하지 않았다.

저장 및 출시와 내부 테스트 게시 확인을 완료했다. Console은 트랙 활성/최신 출시36/내부 테스터에게 제공됨/게시일10월17일 오후8:14/검토되지 않음으로 표시했다. 제출 수락만으로 제공 완료를 판단하지 않았다. 기존 선택된 '개발자만' 목록2명은 checked, 별도 '테스터' 목록6명은 unchecked임을 읽기 전용으로 확인했다. 참여 링크 https://play.google.com/apps/internaltest/4700984984265510346 유지. 프로덕션/구독 판매/서버 배포/RTDN 변경은 없었다.

Flip5의 패키지 메타데이터만 조회했다. SM-F731N/com.justspeak.app/versionCode34/Play 출처(com.android.vending), 최초 설치2026-10-15 07:02:15/최근 업데이트2026-10-16 22:02:02다. 인증 입력 종료 및 Play 상세 화면 준비를 요청했고 아직 사용자 응답 전이므로 화면/계층을 수집하지 않았다. Play 업데이트는 미실행이며 v36 설치/실제 SDK/엄격한 설치 증명/허용목록 등록/billing-only/RTDN 수신은 남아 있다. 데이터 삭제/재설치/초기화/복원/결제/유료 AI0회.

근거 .local-beta/verification-client-20261017/play-v36-release-status.json 및 play-v36-released.png. 게시 결과와 실제 휴대폰 설치 결과를 구분한다. 아래 후보 준비 기록은 출시 전 시점의 이력이다.

## 별도 서버 연결 전용 v36 후보 준비 — 2026-10-17

새 서버만 선택하는 internal-Play opt-in·별도 설치 ID/메모리 proof·SDK/설치 등록 해시 화면을 구현했다. 기존 운영 토큰·AI/결제·학습/복원 경계는 유지했다. 로컬 서명 v36은 SHA256 5726c960cde256177a6a0394b017334d302878c414d7df2f6067ff04bbf786ee로 확정했고 포함 로컬 소스174개·최종 고정 소스·native flags·서명/패키지·버전/데이터 보존 설정을 검증했다. 전체186 suites/2096 PASS/제외2, 마지막 build-wrapper/legacy proof 차단은6 suites/36 PASS. 기존 Google-v28 client config와 서명 키/캐시를 재사용했다. Console 읽기로 최고 업로드34/내부 제공34/36미사용을 확인했고 기존 임시 버전은 보존했다. 실제 Play 업로드·출시/Flip5 업데이트·SDK/설치 허용목록 등록·billing-only·RTDN 알림은 미실행이다. 새 Play 배포는 기존 서버 승인에서 제외되어 후보 검증 후 별도 확인 단계다. 새 키·권한/서버 배포·LIVE/개인자료 변경0건. 상세 docs/VERORY_ACCOUNT_VERIFICATION_CLIENT_2026-10-17.md 및 .local-beta/verification-client-20261017.

## 기존 세 자격 파일 실제 배치·서버 조회·재시작 검증 — 2026-10-17 18:57 KST

사용자가 Publisher JSON과 기존 구독키를 직접 입력·Save only 완료했다. UI에서는 파일 이름3개와 readOnly 상태만 조회했고 내용/clipboard/Show secret은 읽지 않았다. 새 검증 서버의 동일 commit ccb194d91ac304ffd0c61f899aa83b5e090f31ce로 dep-db9kajijnfac73ck99a0를 배포해18:52:50 KST 실제 live를 확인했다. 기존 LIVE는 변경하지 않았다.

실제 Render Linux에서 게시된 배치 함수만 명시적으로 사전 실행했다. 함수 호출의 검사 설정을 billing-only로 전달했으나 서비스 환경변수·실행 listener는 bootstrap 그대로이며 외부 인증/결제/RTDN 경로를 열지 않았다. root 소유 읽기 전용 projection·파일 권한·정확한 주체/4계정 분리·암호화키 형식·기존 값 보존 검사를 모두 통과했다. 전용 폴더0700, 세 실제 파일0600/런타임 소유/단일 링크/비 symlink다. 즉시 재실행에서도 같은 파일 inode를 유지했다. 새 키/새 권한은0건이다.

새 Render 서버 내부에서 기존 Firebase/Integrity 서비스 자격 각각의 OAuth token 발급이 성공했다. 토큰/JSON/개인 키 원문은 반환하거나 저장하지 않았다. 이는 사용자 Firebase SDK 로그인이나 실제 Integrity decode·LICENSED/기기 판정을 수행한 결과가 아니다. 새 서버의 private Publisher 파일을 사용한 실제 Android Publisher GET은18:54:01 KST READ_OK, com.justspeak.app/verory_monthly_33/monthly-33/P1M/대한민국만/KRW12900/nanos0/DRAFT였다. 상품 활성화·주문·구매·환불 API는 실행하지 않았다.

키 영속성을 확인하려고 같은 코드로 dep-db9kc68m7kps73dnkc4g를 한 번 더 재시작했고18:56:16 KST live 완료를 확인했다.18:57:05 KST 새 인스턴스에서 배치 함수를 호출하기 전에 세 기존 파일 inode24/25/26이 먼저 존재함을 확인하고, 재검사 뒤에도 모두 동일하게 유지됐다. Auth2352bytes/Publisher2350bytes/구독키65bytes이며 전부0600이다. gateway.sqlite도 inode14·188416bytes·0600으로 유지됐다. 구독키의 저장된 텍스트 길이는 LF 기준65bytes이며 원문/키 바이트는 기록하지 않았다. /health·/readiness200, account/billing/RTDN/AI 경로404 bootstrap 차단을 확인했다.

남은 실제 검증은 새 origin을 선택하는 별도 connection-only 클라이언트 준비, 본인 기존 SDK 계정 최대2/Flip5 설치1의 허용 해시 등록, 엄격한 Play 설치 증명, billing-only 전환, RTDN Console 설정과 승인된 테스트 알림1회의 OIDC 수신이다. 현재 클라이언트 canary는 기존 LIVE origin만 선택하며 새 서버를 아직 선택하지 않는다. createStagingPlayAccess는 메모리 전용으로 존재하지만 canary의 AI 차단 guard를 그대로 적용하므로 설치 bootstrap 경로 준비가 별도로 필요하다. 현재 앱이 새 검증 서버에 연결됐다고 보고하지 않는다. 기존 LIVE 자격/토큰을 새 서버로 복사해 설치 증명을 대신하지 않는다. 새 내부 Play 배포·폰 업데이트는 아직 실행하지 않았고 이번 서버 구축 승인에서 제외된 범위다.

이번에는 서버/앱 소스·의존성을 바꾸지 않아 합성 전체 검사를 반복하지 않았다. 직전26 suites/274 PASS와 이번 실제 호스트 결과를 구분한다. 기존 branch/HEAD·194개 변경 항목을 보존했다. 기존 LIVE 최신 dep-db6bvdajnfac73d753o0/commit2c7e5c970cdf95a587178ed988dee1d6b2ada609 유지, 판매 초안·휴대폰·원본/백업·복원·구매·AI·UX 수집 변경0건, Play RTDN 테스트 알림 발송0회다. 사용자에게 재입력할 기존 키 파일은 없다. 입력 화면 탭은 하나만 남긴 상태를 유지한다.

Windows 파일 위치 정정: 일반 AppData 경로는 패키지 앱 리다이렉션을 받아 실제 탐색기 경로와 달랐다. 파일 핸들의 최종 경로로 C:\Users\Guiny\AppData\Local\Packages\OpenAI.Codex_2p2nqsd0c76g0\LocalCache\Local\VERORY\account-verification-20261017를 확인하고 탐색기에 실제 두 파일 이름이 표시됨을 확인했다. 파일 이동/추가 복사/재생성은 하지 않았다. 기존 사용자 입력을 반복 요청하지 않는다.

근거 .local-beta/credential-host-verification-20261017의 private-files-before-restart.json, private-files-after-restart.json, publisher-readonly.json, http-after-restart.json, remaining-client-boundary.json, summary.json 및 writable artifacts의 windows-file-location-correction.json. 모든 근거는 경로/건수/크기/참 여부와 상태만 포함한다.

## Render Secret File 호환성 수정·별도 서버 반영 — 2026-10-17 18:06 KST

사용자가 기존 인증 파일을 직접 입력하고 Save only를 완료한 뒤 계속 진행하도록 했다. 같은 commit 재배포에서 Firebase 전용 주체/프로젝트·Integrity와 분리됨을 서버 내부 참 여부만으로 확인했다. 비밀값은 열거나 출력하지 않았다. Render 실제 관리 파일은 root 소유0640·버전 디렉터리0755·/etc/secrets 루트0777·커널 읽기 전용(ro) tmpfs mount이며, 최초의 일반 private-file 검사와 호환되지 않았다.

기존 보안 검사를 유지하는 opt-in 배치 어댑터를 추가했다. billing-only/Render에서만 /proc/self/mountinfo의 정확한 읽기 전용 mount·중첩 mount 없음·root 소유의 지정 버전 경로·단일 실제 파일·권한/크기·inode 변화·4주체 분리를 검사한 뒤 서비스 소유0700 폴더/0600 파일에 배치한다. 기존 키는 동일 바이트일 때만 재사용하며 다른 값/위험 권한이면 중단하고 덮어쓰기·자동 chmod·키 교체를 하지 않는다. 원본 관리 파일은 변경하지 않는다. 임시 파일 정리와 충돌 시 이번 시도에서 생성한 파일만 회수한다. Windows 테스트 환경의 O_NOFOLLOW 부재는 가상 파일시스템 전용 주입으로 해결했고 실제 환경에서 NOFOLLOW 미지원 시에는 계속 실패한다. 실제 ro mount 확인 전까지 단순 0777 예외는 허용하지 않는다.

타입 검사 PASS, 최종 직접 안전성40 PASS, 서버·구독·횟수 회귀26 suites/274 PASS. 초기 테스트 실패와 1차 회귀270 PASS도 별도 근거에 보존했다. 테스트 외부 응답은 합성이며 실제 유료 AI/구매를 실행하지 않았다. 새 산출물 b723c4399ca6b0f34cbd36b53da3f4090d6309b94ff8121f844ddfdf323ad1f8의114파일·모든 소스/파일 해시를 검증했다. 이전 산출물 대비 runtime/config/새 배치 helper/배포 예시·README만 변경됐고 dependency lock과 앱 코드는 동일하다.

기존 private 배포 branch에 commit ccb194d91ac304ffd0c61f899aa83b5e090f31ce로 게시하고 Git tree 바이트·원격 ref·기존 LIVE branch 보존을 검증했다. 새 검증 서버 srv-db9j7ndg1s2s738ts8mg만 고정 commit 빌드값을 갱신해 dep-db9jkpmq1p3s738gjoig를 배포했다.18:06:24 KST 실제 live, Node24.21.0 artifact_runtime_ok와 bootstrap listening 확인. /health·/readiness200, account/billing/AI 경로404. 실제 호스트 artifact 해시가 일치하고 staging은 OFF, 허용목록은 빈 상태다. gateway.sqlite는 inode14·188416bytes·600으로 재시작 전후 동일하게 유지됐다. 이는 사용자 기록 복원이나 실제 SDK·구독·RTDN 성공을 의미하지 않는다.

현재 실제 private 키 배치 자체는 아직 실행하지 않았다. 기존 사용자 입력 Auth 파일은 보존했고, 새 서버 Secret Files에 verory-publisher.json/verory-subscription.hex의 빈 입력 행을 준비했다. 사용자가 기존 로컬 두 파일 내용을 직접 넣고 Done 후 Save only해야 한다. 새 키 생성은0건이다. 이후 승인 SDK 최대2/Flip5 설치1 등록과 billing-only 전환·실제 인증/Integrity/OIDC 수신 검증이 남는다. Play 테스트 알림 발송0회, monthly-33 DRAFT 유지, 실제/테스트 구매·AI·기기·백업/복원·기존 LIVE 변경0건이다. 기존 LIVE 최신 배포 dep-db6bvdajnfac73d753o0/commit2c7e5c970cdf95a587178ed988dee1d6b2ada609를 재조회해 보존을 확인했다.

근거 .local-beta/auth-file-preflight-20261017의 host-projection.json, candidate.json, publication.json, staging-tests.json, server-regression-final.json, http-after.json, summary.json. 사용자 입력 중 화면/입력값 조회는 중지한다.

## 별도 검증 서버 실제 bootstrap 배포 — 2026-10-17 17:38 KST

사용자가 기존 Integrity JSON을 직접 입력했다고 알렸다. 비밀값은 읽지 않고 공개 필드·고정 commit·리전/요금제·1GB 디스크·자동배포Off를 확인했고, 기존 중복 서버가 없음을 조회한 뒤 생성/최초 배포를1회 제출했다. 처음 요금제 접근성 이름 조회는 제출 전 실패했고 공개 radio 텍스트·선택 상태 확인으로 해소했다. 반복 제출하지 않았다.

실제 새 서버 just-speak-account-verification / srv-db9j7ndg1s2s738ts8mg, origin https://just-speak-account-verification.onrender.com . 배포 dep-db9j7o5g1s2s738tsba0은 commit3d3a4169969276121a204e2a50673b907f9c71ee로17:38:23 KST live 완료했다. Singapore/0.5c-512mb/인스턴스1/1GB /var/data, 자동배포·preview OFF를 실제 재조회했다. Linux Node24.21.0의 manifest·native SQLite runtime probe artifact_runtime_ok 및 bootstrap listening 로그를 확인했다. 실제 health/readiness200이며 account/service/status, billing/status, generate-answer는404로 차단된 초기 단계다. 초기 JSON 로딩/서버 시작 성공을 실제 Google Integrity decode·Firebase 로그인·구독 검증 성공으로 취급하지 않는다.

확정된 새 origin으로 projects/verory/subscriptions/verory-play-rtdn-push를 생성하고 ACTIVE/주제/endpoint/audience/OIDC 전용 계정을 재조회했다. ack30초, retention7일, retry10~600초, inactivity expiration없음이다. Play Console RTDN 활성/테스트 알림0회이며 end-to-end OIDC 수신 미검증이다. bootstrap에서 RTDN 경로는 아직 열리지 않으므로 billing-only 준비 전 알림을 보내지 않는다.

기존 LIVE 최신 배포 dep-db6bvdajnfac73d753o0 / commit2c7e5c970cdf95a587178ed988dee1d6b2ada609가 그대로임을 재조회했다. 상품·Play 출시·AI·구매·휴대폰·복원 변경0건, 새 auth/Integrity 키0개다. 원본 작업 branch/HEAD와192개 변경 항목을 보존했다.

다음 사용자 입력은 새 서버 Environment의 준비된 빈 Secret file 창에 기존 LIVE의 verory-auth-verifier.json 내용을 직접 넣고 Done→Save only 하는 단계다. 파일 내용은 열거나 복사·기록하지 않았고 실제 파일 주체/용도도 이름만으로 확정하지 않는다. 이후 private 호스트 권한·정확한 Firebase 주체/4계정 분리·기존 Publisher/구독키를 검증하고, SDK 최대2/Flip5 설치1 허용목록을 등록한 후 billing-only로 전환한다. 파일 권한·영속 재시작·실제 SDK/Integrity/RTDN 검사와 구매는 미확인 또는 제외 상태로 남긴다. 입력 중 UI 조회를 중지한다.

근거 .local-beta/bootstrap-deploy-20261017의 render-verification.json, http.json, push-create.json, push-verify.json, summary.json. 앱/서버 소스·의존성을 바꾸지 않아 전체 테스트/빌드는 반복하지 않았다. Render에서 수행한 실제 빌드/runtime 검사와 과거 합성 회귀 결과를 구분한다.

## Integrity 자격 형식·정확한 수동 입력 위치 재확인 — 2026-10-17

최신 사용자가 배포 전에 기존 LIVE 자격의 형식과 대응 이름만 확인하라고 지시했다. 앞선 ‘입력 후 Deploy까지 누르기’ 안내는 현재 보류하며, 사용자 입력 완료 뒤 안전하게 후속한다. 이번 조회에서 배포/키/권한/설정 변경은0건이다.

기존 LIVE commit2c7e5c9와 현재 소스 playIntegrity.ts124~125, 게시된 compiled playIntegrity.js140/144가 GOOGLE_PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON을 직접 JSON.parse한다. 파일 경로/파일명이 아닌 JSON 원문 전체를 요구하며 keyFile/file-read 방식이 아니다. Play Integrity scope와 decodeIntegrityToken을 사용한다.

기존 Render LIVE Environment 화면에서 Key 입력의 이름만 한정 조회하여 GOOGLE_PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON과 GOOGLE_APPLICATION_CREDENTIALS 존재를 다시 확인했다. Integrity 행의 Copy value/Show secret 버튼 이름만 확인했고 누르지 않았다. 새 생성 탭5에도 같은 Integrity Key가 있다. 사용자가 기존 LIVE의 해당 행 Copy value를 직접 눌러 새 생성 화면 같은 Key의 VALUE에 그대로 붙여넣으면 된다. 추가 감싸는 따옴표/변수명= 접두어/경로를 넣거나 Generate를 누르지 않는다. 기존 LIVE의 Edit/Save나 새 배포는 현재 누르지 않는다. 비밀값을 채팅으로 보내지 않는다.

Secret Files에는 verory-auth-verifier.json 이름이 있으며 표준 mount는 /etc/secrets/verory-auth-verifier.json이다. 내용과 LIVE ADC 값/매핑을 열지 않았으므로 실제 파일 주체/용도를 이름만으로 확정하지 않는다. 이를 Integrity 원본으로 취급하지 않는다. 새 runtime43~47은 Firebase 전용 auth 주체와 Integrity/Publisher/push가 서로 다른4계정인지 검사한다. 관련 단위테스트나 런타임을 변경하지 않았고 전체 검사/빌드를 반복하지 않았다. 근거 .local-beta/billing-resume-20261017/integrity-format-and-handoff.json.

## Billing 연결 확인 후 승인 범위 재개 — 2026-10-17

사용자가 Billing 연결 완료 화면을 제공했고 verory의 billingEnabled=true를 실제 재조회했다. 같은 비용/리소스 승인을 다시 요청하지 않고 기존 approved-scope.json 범위를 이어갔다. 기존 LIVE·Firebase/Integrity 프로젝트·monthly-33 초안은 변경하지 않았다.

실제 완료: projects/verory/topics/verory-play-rtdn 생성(asia-southeast1 저장), Google Play 알림 주체에 해당 topic만 Publisher 부여, Google 관리 Pub/Sub 서비스 에이전트 초기화, 전용 verory-rtdn-push 계정 하나에만 roles/iam.serviceAccountOpenIdTokenCreator 부여. topic/policy/SA policy를 재조회했다. 프로젝트 전체 TokenCreator·새 개인 키·불필요한 actAs는 추가하지 않았다. agent 최초 미생성 및 전파 지연 오류는 기록했고 최종 바인딩은 성공했다. gcloud beta 미설치로 실행 불가였으나 구성요소를 설치하지 않고 공식 Service Usage API를 사용했다.

설정 준비만 완료: 기존 private repo의 codex/account-verification-20261017와 commit3d3a4169969276121a204e2a50673b907f9c71ee 고정 검사를 쓰는 Render 생성 양식을 준비했다. Singapore/0.5c-512mb/1GB /var/data/autoDeploy Off/health /readiness이며 화면 요금7USD+0.25USD/월을 확인했다. bootstrap·허용목록 빈 상태·AI/신고OFF다. 첫 시작은 서비스 이름을 검사하고 Render 실제 주입 service ID/origin으로 대상 메타데이터를 설정하며 기존 LIVE 거부 검사는 유지한다. 비밀값 없는 설정 probe만 통과했고 호스트/실제 자격 검사는 아니다.

사용자 입력 대기: 기존 GOOGLE_PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON을 사용자만 새 생성 양식에 직접 입력·제출하도록 요청했다. 비밀값을 열어 복사하거나 채팅으로 받지 않으며 민감 입력 중 UI 조회를 중지했다. 새 Render 서비스/디스크는 아직 생성·배포하지 않았다. actual assigned origin이 없으므로 push subscription과 Play RTDN 설정/테스트 알림도 미실행이다. 이후 bootstrap 실제 확인, 기존 Auth/Publisher/구독키의 private 호스트 사전검사와 SDK/Flip5 허용목록 등록을 거쳐 billing-only로 진행한다. 실제 구매·AI·복원·Play 출시·상품 활성화는 제외한다.

근거 .local-beta/billing-resume-20261017의 before.json, cloud-actions.json, verification.json, configuration-probe.json, summary.json. 앱 런타임 파일 변경이 없어 전체 회귀/빌드를 반복하지 않았다.

## Google Cloud 프로젝트 역할·Billing 읽기 전용 대조 — 2026-10-17

최신 사용자가 이번 작업을 읽기 전용으로 제한했다. 이전 구축 승인이 있어도 Billing 연결 확인 전 새 배포·RTDN·권한·키·요금제 변경을 진행하지 않는다. 기존 작업 브랜치/HEAD와 사용자 변경을 보존했다.

실제 Cloud 조회: 표시 VERORY = projectId verory / number14422954741 / ACTIVE / billingEnabled=false. 표시 just-speak = projectId gen-lang-client-0212554643 / number887967397232 / ACTIVE / billingEnabled=true. 두 프로젝트를 이름만 보고 중복으로 분류하지 않는다. Firebase Console에서 verory의 com.justspeak.app 등록, Spark, Google 및 이메일/비밀번호 제공자 활성, SHA-1 두 개·SHA-256 두 개를 확인했다. just-speak는 Firebase API와 Firebase label이 없고 Firebase 목록에도 없지만 상세 화면이 ‘프로젝트 부재 또는 권한 없음’으로 표시되어 Firebase 연결 부재를 절대 확정하지 않는다. Firebase REST 상세 조회403은 Console 읽기로 보완했고 권한/범위를 확장하지 않았다.

Play Console의 com.justspeak.app → Google Play로 보호됨 → Play Integrity API 관리 화면에서 연결된 프로젝트는 just-speak /887967397232 한 개, 표시 일일 한도10000을 확인했다. Integrity 연결은 그대로 유지한다. 로컬 Firebase 빌드 검사와 새 계정 서버 issuer는 verory를 요구하며, 승인·게시된 Publisher/push 계정과 RTDN resource path도 verory다. 따라서 남은 RTDN을 위한 추가 Billing 연결 대상은 verory로 확정한다. 기존 결제 계정을 적절히 연결할 수 있으며 새 프로젝트/조직/결제 계정 재구축은 필요하지 않다. https://console.cloud.google.com/billing/linkedaccount?project=verory . 기존 just-speak Billing은 https://console.cloud.google.com/billing/linkedaccount?project=gen-lang-client-0212554643 에서 참조한다. Billing 연결 시 Firebase Spark→Blaze 자동 전환이 발생하므로 사용자가 직접 확인한다.

기존 Render 환경 화면에서 실제 Secret File 이름 verory-auth-verifier.json과 표준 mount /etc/secrets/verory-auth-verifier.json을 확인했다. GOOGLE_APPLICATION_CREDENTIALS 및 GOOGLE_PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON 환경변수 이름도 존재한다. 파일 내용·환경변수 값은 열거나 복사하지 않았다. 별도 Integrity Secret File은 목록에 없으며 기존 공급 방식은 마스킹된 환경변수다. 이는 자격 공급 흔적을 확인한 것이며 JSON의 project_id·키 유효성·실제 ADC 경로 매핑 검증은 남아 있다. 이전 ‘실제 공급 위치 미확인’은 이 파일명/환경변수 존재 확인으로 보완한다. 전용 새 서비스에 자동 공급된 것으로 취급하지 않는다.

현재 verory 인증 검증 주체는 custom role veroryAuthVerifier(firebaseauth.users.get)이고 Publisher/push의 프로젝트 역할은0개다. 기존 firebase-adminsdk의 SDK admin service-agent 및 project TokenCreator 역할도 관찰했으나 변경하거나 새 검증 서비스에 사용하지 않았다. just-speak의 Integrity 계정은 프로젝트 역할0개이며 이 사실만으로 고장으로 판단하지 않는다. 기존 auth verifier 사용자 관리 키2개·Integrity1개는 메타데이터만 읽고 추가 생성/회전하지 않았다. 양쪽 Pub/Sub topic/subscription은 각각0개다. 기존 Render만 한 개이며 전용 검증 서비스는 없다.

이전 완료 결과는 기록을 대조하고 반복하지 않았다: Publisher API/두 주체 존재 재확인, Play 앱 한정4권한 저장,16:37:34 KST Publisher 실제 GET 성공과 verory_monthly_33/monthly-33 P1M KRW12900 DRAFT, 서버113파일 게시 commit3d3a4169969276121a204e2a50673b907f9c71ee. 상품/Play 권한의 이번 새 조회로 확대하지 않는다. 기존 LIVE commit2c7e5c970cdf95a587178ed988dee1d6b2ada609·autoDeploy OFF 유지.

필요한 Cloud 구성은 기존 Firebase 인증·Publisher·Pub/Sub와 최소 OIDC IAM이며 Integrity는 기존 just-speak에 유지한다. 서버는 승인된 별도 Render 서비스로 준비하므로 새 Cloud Run/Functions/GCE/SQL/Storage/Secret Manager는 현재 설계에 필요하지 않다. Pub/Sub는 결제계정 단위 Basic 월10GiB 무료 구간 후40USD/TiB, 보관/외부 전송 비용 별도다. Render 추가 기본비7.25USD/월은 앞선 승인안 추정(서버7+1GB0.25)이며 세금/환율/워크스페이스/빌드/트래픽 별도, 실제 총액 미확정이다. 기존 Gemini 사용량/청구는 미조회이고 AI 호출0건이다. 새 비용을0원으로 보장하지 않는다. 근거 .local-beta/cloud-project-audit-20261017/audit.json. 앱 런타임 변경이 없는 조회/기록 작업으로 테스트/빌드를 반복하지 않았다.

## 승인된 검증 환경 구축 1차 실행 — 2026-10-17

사용자가 직전 제시한 추가 비용·전용 서비스 계정/키·VERORY 앱 권한·RTDN·배포 전용 branch 범위를 명시 승인했다. 같은 범위를 다시 승인 대기로 취급하지 않는다. Cloud Billing 직접 연결 후 유료 자원을 생성한다는 조건은 유지한다. 기존 LIVE와 실제 Flip5/복원 자료는 변경하지 않았다. UX 분석은 출시 후 검토로 계속 보류한다.

**실제 완료:** verory의 Android Publisher API 활성화 및 재조회, 전용 Publisher와 keyless RTDN push 서비스 계정2개 생성, Publisher JSON private key1개·구독 암호화32-byte key1개 생성/검증. 키는 Git·산출물 밖의 현재 사용자/SYSTEM 전용 폴더에만 저장했고 파일 ACL을 확인했다. 키/토큰 원문을 출력하지 않았다. 전용 두 계정에 프로젝트 단위 역할0개, push 사용자 관리 키0개를 실제 확인했다. 광범위 프로젝트 권한은 부여하지 않았다.

Play Console에서 전용 Publisher를 com.justspeak.app 한 앱에만 추가해 활성 상태로 저장했다. 앱 정보 읽기·이에 필수로 종속된 앱 품질 읽기·재무 보기·주문/구독 관리의4개 권한이며, 계정 전체 권한은0개, 관리자/출시/스토어 수정/테스터 변경 권한은 부여하지 않았다. 다른 사용자·다른 앱 권한은 변경하지 않았다. 16:37:34 KST 새 키를 사용한 실제 Publisher GET이 성공했고 verory_monthly_33/monthly-33, P1M, 대한민국만 KRW12900/nanos0, DRAFT를 확인했다. 상품 활성화/주문 변경/구매를 하지 않았다. 카탈로그 조회 성공을 구매·갱신·RTDN 성공으로 취급하지 않는다.

서버 전용 산출물52ce02721eb4add5e5cbd84b3067ce0b7aa2276969d604a6a28a58ea525a64af의113개 파일만 기존 private 저장소의 새 codex/account-verification-20261017 branch에 게시했다. 원격 commit 3d3a4169969276121a204e2a50673b907f9c71ee이며 Git tree의 모든 바이트를 고정 원본과 대조했다. 기존 작업 브랜치/HEAD와 LIVE branch를 바꾸거나 오래된 원격 소스로 덮어쓰지 않았다. 로컬 Windows Node24.15.0에서 manifest·better-sqlite3 실제 memory DB 점검이 통과했지만 Render/Linux 배포 성공을 의미하지 않는다. 실제 유료 Render 서비스/디스크·PubSub는 아직 생성하지 않았다.

**사용자 입력 대기:** 16:39:47 KST에도 Cloud Billing은 false다. 사용자가 https://console.cloud.google.com/billing/linkedaccount?project=verory 에서 사용할 결제 계정/약정을 직접 확인해 연결해야 한다. 같은 승인을 다시 요청하는 단계가 아니다. 기존 Firebase verifier·Play Integrity 서버 자격증명의 실제 공급 위치도 필요하다. 작업 폴더/원래 프로젝트의 최상위 환경 설정에는 이 경로가 없고, 과거 문서의 /etc/secrets/verory-auth-verifier.json은 공급을 확인한 증거가 아니다. 기존 파일 경로나 기존 Render Secret File 이름만 요청했으며 내용을 채팅으로 받지 않는다. 이 역할의 키를 추가 생성하지 않는다. 이후 승인된 최소 IAM·RTDN 테스트·호스트 사전검사/허용목록과 billing-only 연결을 계속한다. AI 결과/신고 키·실제 AI·결제·판매/Play 출시·개인자료 복원/삭제는 승인 범위에 포함하지 않는다.

검증 중 로컬 UTF-8 설정 읽기 오류는 Git 게시 전 수정했다. 첫 API 점검의 URL 경로 오류404도 공식 subscriptions GET 경로로 고쳐 실제 성공을 확인했으며 상품/권한 실패로 보고하지 않는다. 실패 이력은 보존했다. 런타임 앱 소스/의존성 변경이 없어 전체 Jest/TypeScript/Expo를 반복하지 않고 현재 고정 서버 파일·게시 tree·로컬 runtime probe와 실제 Cloud/Play 상태를 검증했다. 근거 .local-beta/account-verification-provision-20261017의 summary.json, approved-scope.json, initial-cloud-actions.json, key-metadata.json, play-permissions-verification.json, publisher-readonly.json, publication.json, final-cloud-verification.json. 비밀 파일과 publish/.git은 증거 사본에 넣지 않는다.

## 출시·운영 검증 재개 및 UX 분석 보류 — 2026-10-17

사용자 지시로 UX 분석은 출시 후 재검토한다. 앞선 최소 이벤트 설계는 참고로 보존하며 수집 코드/SDK/전송/동의창을 추가하거나 활성화하지 않았다. 현재 branch codex/isolated-learning-transfer, HEAD 02c96d3 및 기존192개 변경 항목을 보존했다.

실제 조회 완료: 기존 Render 서비스는 Singapore/0.5c-512mb/1GB/인스턴스1·자동배포OFF, 최신 배포 live/2c7e5c970cdf95a587178ed988dee1d6b2ada609다. 확인된 기존 workspace에는 서비스1개이며 별도 just-speak-account-verification은 없다. get_selected_workspace의 세션 선택 없음 응답은 기존에 지정·승인된 서비스 상세와 그 workspace ID를 사용한 읽기로 해소했고 새 선택/인증/권한 변경은 하지 않았다. 기존 저장소 guinevere-dk/just-speak는 private이며 배포 전용 branch는 아직 만들지 않았다.

16:24~16:25 KST Google Cloud/HTTP 새 실조회 결과: verory의 활성API39개 중 androidpublisher는 미활성, Pub/Sub는 활성이나 topic/subscription 각각0개, 전용 Publisher/push 주체 없음, billingEnabled=false다. HTTP health/readiness는200이지만 새 account/service/status와 billing/status는404/NOT_FOUND다. 서버 건강 검사를 새 계정·구독 준비 완료로 취급하지 않는다. Play 상품/테스터/참여 링크는 이전 확정 기록을 사용했고 이번에 중복 조회하거나 판매·출시 설정을 변경하지 않았다. 과거 Console 주문0건 결과도 이번 실조회로 확대하지 않는다.

로컬 서버 후보 52ce02721eb4add5e5cbd84b3067ce0b7aa2276969d604a6a28a58ea525a64af의 원본113개 해시와 manifest ID가 현재 소스와 일치한다. 이는 앞선183 suites/2043 PASS·제외2개로 검증한 코드·합성 결과이며 실제 Firebase/Publisher/OIDC·계정 삭제/신고 처리 성공은 아니다. 런타임 소스·의존성 변경이 없어 전체 검사/빌드는 반복하지 않았다. 기기/복원·외부 개인자료 전송·새 키/권한/유료 자원·배포·구매 변경0건이다.

다음 실제 단계는 기존 LIVE와 다른 검증 서비스의 bootstrap→본인 계정 최대2/Flip5 설치1 허용목록→billing-only 연결이다. 기존 구체적 승인 범위를 최신 고정 산출물로 갱신했다. 새 Render 서버0.5c-512mb/1GB/인스턴스1의 추가 기본비 추정은 US$7.25/월(서버7+디스크0.25), 세금·환율·빌드/트래픽·계정 플랜 별도다. Pub/Sub는 결제계정 단위 월10GiB basic 메시지 처리 무료 구간이 있으나 초과·보관·외부 전송 등 사용량 비용은 별도이며 총액 상한으로 보장하지 않는다. Cloud Billing은 사용자가 직접 대상 결제계정/약정을 확인해 연결해야 하고, 연결 확인 전 유료 Render/PubSub를 생성하지 않는다.

별도 승인이 필요한 보안 변경은 verory의 Publisher API 활성, 전용 Publisher와 keyless RTDN push 주체2개, Publisher JSON key1개/구독 암호화 key1개, com.justspeak.app에 한정한 주문/재무 읽기·주문/구독 관리, 지정 topic/subscription 최소 IAM와 테스트 알림1회다. 주문/구독 관리 권한에는 환불·취소 능력이 있지만 실제 실행은 제외한다. 기존 인증/Integrity 자격은 승인된 것만 호스트 사전검사 후 사용하며 새 광범위 권한을 추가하지 않는다. 검증된 서버 산출물만 private 저장소의 새 배포 전용 branch에 게시하는 범위도 승인 대상에 포함한다. 기존 작업 폴더/원격 LIVE branch를 덮어쓰지 않는다. AI 결과/신고 키와 실제 AI 실행, 실제/테스트 구매·판매 활성화·Play 게시·개인자료 업로드·실제 계정 삭제/복원은 이번 제안에 포함하지 않는다.

후속 출시 조건: 실제 SDK/설치 인증과 무료 횟수 원장 연결, 승인된 라이선스 구매/RTDN/갱신·만료, 실제 국외 처리/위탁 계약·고지 확정 뒤 AI 연결, 승인된 대상에서 삭제/신고·보관/파기·거래 증빙 운영 확인, 올바른 대상 화면 QA와 최종 내부 Play 후보 검증을 순서대로 남긴다. 새 인증 화면은 사용자가 준비하기 전 수집하지 않는다. 실기기 자료·백업은 계속 보존한다.

근거 .local-beta/release-operations-20261017의 summary.json, cloud-readonly.json, http-readonly.json, remote-metadata.json, candidate-verification.json, next-approval-scope.json. [Render 요금](https://render.com/pricing), [디스크 비용](https://render.com/articles/how-much-does-cloud-application-hosting-cost-for-small-businesses), [Pub/Sub 요금](https://cloud.google.com/pubsub/pricing), [Cloud Billing 조건](https://docs.cloud.google.com/free/docs/free-cloud-features), [Publisher 최소 요구 권한](https://developers.google.com/android-publisher/getting_started).

## 법적 보완 6단계 AI 결과 신고·UX 분석 경계 — 2026-10-17

AiResultSafety는 생성 결과·저장 피드백·과거 연습 분석에서 AI/예시 출처를 구분하고 네이티브 신고 모달을 연다. 사유 선택·내용 포함 기본OFF·2000자 미리보기·명시 전송을 제공한다. 답변/피드백의 허용된 생성 필드만 포함하고 녹음·원문 입력·임의 객체 직렬화는 하지 않는다. mount/열람/닫기만으로 전송하지 않는다. AiReportDraft는 메모리에서 첫 전송 본문을 고정하고 동시 탭/불확실한 재시도를 같은 요청으로 병합하며 정확히 대응하는 서버 접수증이 있어야 성공으로 표시한다. record/reporter/active 변경 시 늦은 응답을 차단한다. 직접 작성 대본은 AI 작성으로 표시하지 않는다.

POST /api/v1/account/ai-report는 기존 설치 증명·계정 세션·현재 Firebase 토큰으로 인증하고 클라이언트의 소유자 지정 필드를 거부한다. AI 이용/품질 연구 동의를 신고 접수 조건으로 쓰거나 AI 횟수를 차감하지 않는다. 단, 온라인 인증·보관·국외 처리 고지는 별도로 확정해야 한다. SqliteAiReports는 전용 ai-reports.sqlite schema1, AES-256-GCM 본문, HMAC 계정 참조/접수ID, 명시적 별도32-byte 키와 최대90일 보관 설정을 요구한다. 계정별 하루10건/보관100건, 동일ID 본문 변경 거절, 변조/키 불일치 거절, 시작·읽기·전송 및60초 타이머 만료 정리, secure_delete/WAL 정리, 삭제 executor 연동을 구현했다. HMAC 계정 참조를 익명화로 취급하지 않는다. listForReview/readForReview는 이미 인가된 운영자 capability이며 공개 관리 HTTP API는 없다. 신고 본문은 사용자 제출 자료이지 모델 원본의 진위 증명이 아니다. 이메일/AI 공급사에 자동 전달하지 않는다.

설정은 클라이언트 aiReportsEnabled와 별도 검증 서버 VERORY_AI_REPORTS_ENABLED=1이 명시적으로 필요하며 기본 OFF다. 서버는 bootstrap에서 활성화를 거부하고 VERORY_AI_REPORT_KEY_FILE의 경로/키 재사용과 90일을 초과한 VERORY_AI_REPORT_TTL_MS를 거부한다. 기존 LIVE 실행 설정과 앱 설치는 변경하지 않았다. 배포 프로필 README에 실제 키/보관·국외 처리 고지·검토 업무·외부 백업/지원 범위·계정 삭제 연결 확인을 남겼다. 접수 구현만으로 콘텐츠 안전성·실제 검토·법적 적합성이 완전히 검증됐다고 선언하지 않는다.

NodeLocalAudioIdentity의 도구/합성 환경 파일 stat은 bigint:true로64비트 장치·inode 값을 보존한다. Number 반올림 충돌을 결정적으로 재현한 회귀검사와 실제 파일 별칭/하드링크 소유권 검사를 함께 통과했다. 기존 전체 검사에서 발생한 VAULT_ACCESS_DENIED의 실제 inode는 미수집이므로 이 결함을 당시 실패 원인으로 확정하지 않는다. Android 영구 녹음·DB는 변경하지 않았다.

### 최소 UX 분석 설계만 준비

아래는 새 수집 동작이 아닌 다음 구현 범위 후보이다. 개별 사용자의 전체 순서·세션 재생은 수집하지 않는다.

| 고정 이벤트 | 허용할 후보 구분 |
| --- | --- |
| screen_view | 미리 정한 화면 enum |
| learning_start | 최초 이야기 / 읽기 / 말하기 |
| recording_end | 고정 흐름 enum, 저장 / 취소 / 실패 |
| answer_shown | 합계 |
| reading_completed | 합계 |
| speaking_completed | 합계 |
| login_result | 성공 / 취소 / 실패 |
| subscription_entry | 미리 정한 진입점 enum |

기기 안의 카운터를 묶은 단계별 집계를 우선 검토한다. 이는 순사용자 수나 정확한 개인별 전환율이 아니며 앱 종료를 확인된 이탈 사건으로 기록하지 않는다. 문장·음성·전사·AI 본문·노트/질문 제목·이메일·계정/기기 식별자·토큰·정확한 시각/위치·결제 상세·화면 캡처는 분석 payload에서 제외한다. 별도 선택 동의 기본OFF/버전 관리/거절 시 기본 기능 유지/철회 시 대기 전송 중단을 검증해야 한다. 품질 연구 동의나 의도적인 안전 신고를 분석 동의로 사용하지 않는다.

구현 전에 허용 payload·최소 보관기간·용량 제한된 대기 큐/파기와 철회 처리, 네트워크 인증/프록시/IP·CDN 로그의 연결 가능성, SDK 자동 수집 여부를 확정해야 한다. ID를 빼거나 해시로 바꿨다는 이유만으로 익명성을 보장하지 않는다. 최종 개인정보 고지와 해당 Play 데이터 보안(앱 활동→앱 상호작용, 분석 목적)을 실제 동작에 맞춰 반영한다. 현재 UX collector/SDK/endpoint/운영 설정 추가0건이다.

전체 최종 회귀는 분할11회 실행으로 중복 없이183 suites/2043 PASS·의도된 제외2개, 실패0을 확인했다. TypeScript·113개 원본/112개 출력 해시 일치 로컬 빌드 PASS. 일괄 검사 중간 종료는 성공으로 세지 않았고 분할 검사 목록/결과의 누락·중복0을 대조했다.

검증 증거: .local-beta/legal-stage6-20261017의 검사 JSON/로그·최종 빌드 해시 대조·manual-review.json·ux-analysis-scope.json. DEV 에뮬레이터 캡처의 대상 불일치로 실제 화면 검증은 중단했으며 원치 않은 화면 내용은 증거에 저장하지 않았다. 실제 기기·운영 신고 접수·검토는 미확인이다.

## Play Console 주문·재무 제공 상태 실제 조회 — 2026-10-17 15:40 KST

사용자의 남은 확인 지시에 따라 기존 in-app browser의 로그인된 Play Console 세션을 재사용했다. 접근 복구 확인이며 새 로그인·계정 전환·자격증명/권한 생성은 하지 않았다. 앱 목록에서 Console 이름 그냥 말해와 패키지com.justspeak.app의 대응을 확인했다. 다른 앱 주문을 대상 앱 증빙으로 쓰지 않았다.

실제 화면 결과:

- 승인 상품verory_monthly_33, 기본 요금제monthly-33은 대한민국/매월 자동갱신/임시 상태로 표시됐다. 활성화 버튼은 누르지 않았다.
- 주문 관리에서 대상 앱만 선택하고 검색어 없이 표시된2008-01-01~2026-10-17 기간을 조회했다. 결과는 주문이 없습니다. 검색어 또는 필터를 변경해 보세요.였다. 이 조건에서 표시된 주문0건이며 전체 과거 거래의 절대적 부재나 테스트 이력 부재로 확대 해석하지 않는다.
- 보고서 다운로드→재무 화면 접근을 확인했다. 처음 다른 앱appId 문맥으로 열린 것을 대상 앱appId로 맞춰 확인했다. 수익/예상 판매실적/대한민국 Play 잔액 차감/Play Pass 수익/인보이스 결제 보고서가 모두 사용 가능한 월별 보고서 없음으로 표시됐다. 실제 파일/내용·다운로드 성공·장기 보존을 확인한 것으로 보고하지 않는다.

구매 확인 이메일·개별 주문/환불 세부자료·재무 파일의 실제 내용 대조는 표본이 없어 미확인이다. 현재 화면만으로 자체 확인서 추가 필요/불필요의 법률적 최종 판정을 내리지 않는다. Play 발급물을 우선 활용하고 부족분만 보완하는 방향은 유지한다. 주문 상세 API 호출·권한 검증이나 Gmail 영수증 조회도 수행하지 않았다. 기존 일반 브라우저의 다른 앱 주문/개인 이메일을 이 작업 증거에 복사하지 않았다. 기록에는 대상 패키지·표시 조건·건수·상태만 남긴다.

판매 활성화·실제/테스트 결제·주문 취소/환불·메일 발송·기기 조작·배포·보안/권한 변경0건. contractDeliveryReady/statutoryRetentionReady와 유료 계정 삭제 제한을 변경하지 않았다. 문서3개 갱신만 했으므로 런타임 검사/빌드는 반복하지 않고 이전 검증 소스의 해시가 그대로인지 확인했다. 대상 주문 조회 화면은 검토용으로 유지했다. 실제 발급물 확인은 기존 적격 주문자료를 확보하거나 별도로 승인된 결제 검증 단계에서 이어간다. 근거 .local-beta/legal-play-console-readonly-20261017/summary.json, console-observations.json.

## Play 영수증·거래 증빙 우선 활용 결정 — 2026-10-17

사용자가 Google Play의 구매확인서 제공을 지적했고 Play 제공 자료를 먼저 활용하는 방향에 동의했다. 별도 이메일/PDF 구매확인서 발급 기능을 필수 개발항목으로 선결정하지 않는다. 계약내용 제공 의무 자체를 면제한 것으로 해석하지 않으며, Play 확인 이메일·주문내역의 실제 제공 내용과 VERORY 거래조건을 대조해 부족분만 보완한다. contractDeliveryReady는 특정 발송 수단을 뜻하지 않는다. 현재 실제 영수증/개별 Console 기록과 제공 시점·보존/재열람 가능성은 미확인이고 해당 플래그를 켜지 않았다.

공식 자료와 현재 코드의 대조 결과:

| 항목 | 우선 활용할 근거 | 확인 결과와 보완 범위 |
| --- | --- | --- |
| 고객의 결제 확인 | Play 확인 이메일·주문내역 | Google 공식 안내상 제공됨. VERORY 실제 발급물의 내용/시점은 확인 전. 별도 발송 기능부터 만들지 않음. |
| 법정 계약정보 | 전자상거래법13조와 Play 결제·상품 화면 | 판매자, 상품 내용, 가격/지급, 공급, 철회/환불, 기술 조건, 분쟁 처리와 약관 확인 방법 등을 해당 거래에 맞게 대조해야 함. 월 총33회·기존 무료 사용분 포함·비이월 등 VERORY 조건이 Play 문서에 모두 담겼다고 단정하지 않음. 구매 전 고지와 구매 후 계약내용 제공은 각각 확인. |
| 결제/갱신/환불 | Orders API와 재무 보고서 | 문서상 주문·상품·금액/통화·시각·서비스기간·환불 사건 등을 제공. 갱신 주문번호의 회차 접미사를 유지하고 정기결제 갱신 취소와 개별 주문 취소/환불을 구분. 우리 앱의 실제 API 권한/자료 확보는 미실행. |
| 회계 대조 | 수익(Earnings) 보고서 | 예상 매출(Estimated sales)을 완전한 회계 기록으로 사용하지 않음. 공식 문서는 회계 용도로 수익 보고서 사용을 안내함. 고객 결제액과 세금/수수료 차감 후 개발자 정산액도 구분. |
| 우리 앱의 계약조건/공급 | 구매 당시 조건 버전·검증된 계정/주문 연결·권한 제공 기록 | 기존 review ticket은 메모리의 일회성 승인이고 영속 계약증빙이 아님. 구독 snapshot과 allowance 원장은 이용권 상태를 보여 주지만 전체 주문·금액·환불·계약정보 제공 증빙을 대체하지 않음. 기록할 최소 연결정보와 내용/시각만 보완 후보로 둠. |
| 불만·분쟁 및 광고 | 실제 문의 처리기록·당시 게시 내용 | Play가 앱 문의 처리와 모든 게시 버전을 보존한다고 가정하지 않음. 관련 기간/목적에 필요한 최소 자료와 열람 경로를 별도 검토. |

보존 구현의 최소 연결 후보는 검증된 주문번호(갱신 회차 포함), 불투명 내부 계정 참조, 패키지/상품/기본 요금제, 실제 결제 금액·통화, 결제/공급/환불 사건 시각·상태, 당시 조건 버전/보존 사본 참조, 권한 제공 시각/기간이다. 목록 전체를 지금 수집하거나 원본 API 응답 전체를 저장하도록 승인한 것이 아니다. 구매토큰·OAuth 자격증명을 장기 문서에 넣지 않으며 카드정보·원문 노트/녹음/AI 본문을 거래증빙으로 복사하지 않는다. 필요한 소비자 연결과 문의 처리 증빙의 범위를 운영·보안 검토 후 확정한다.

장기 재조회 보장과 단기 구독상태 조회를 구분한다. Google 공식 구독 수명주기 문서는 구매토큰의 구독상태 API 조회 유효기간을 만료 후60일까지로 설명한다. 이를 Orders API/재무 보고서 전체의 보존기한으로 확대 해석하지 않는다. Play가 우리 법정 기간 전체에 걸쳐 필요한 자료를 제공/재열람하게 해 준다고 현재 자료만으로 보장할 수 없다. 시행령6조의 기간·이용자 열람/저장·분리 보존 요건에 맞춰 확보/보관 수단을 정해야 한다. 기존 SqliteStatutoryRetention은 검토된 기산일을 받는 독립 보존 후보이며 운영 연결·완전한 이관·키/주기적 파기 확인 없이 statutoryRetentionReady나 유료 계정 삭제를 열지 않는다.

실행 결과: 공식 문서/코드 대조와 기존 문서3개 갱신 완료. 실제 Console/영수증/API 응답 검증·키/권한 생성·실결제·자료 수집/이관·기기 조작·판매/배포0건. 런타임 코드·준비 플래그·DB/정책 변경0건. 문서 변경만 있으므로 테스트/타입/빌드를 반복하지 않고 이번 차이·공식 근거·런타임 무변경을 확인했다. 다음 실증에서는 기존 접근 권한과 기존 주문자료를 우선 활용하고, 새 실결제를 이 확인의 전제로 만들지 않는다. 실제 자료가 없으면 기능별 미확인으로 남긴다. 근거 .local-beta/legal-play-evidence-review-20261017/summary.json 및 evidence-matrix.json.

출처: [Google Play 주문내역/확인 이메일](https://support.google.com/googleplay/answer/2850369?hl=ko), [Play 구독 고지 정책](https://support.google.com/googleplay/android-developer/answer/9900533?hl=ko), [Orders API](https://developers.google.com/android-publisher/api-ref/rest/v3/orders), [월별 재무 보고서](https://support.google.com/googleplay/android-developer/answer/6135870?hl=en), [구독상태 조회 유효기간](https://developer.android.com/google/play/billing/lifecycle/subscriptions), [전자상거래법13조](https://www.law.go.kr/LSW/lsLinkCommonInfo.do?lsJoLnkSeq=1027063329), [시행령6조](https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=1018638379).

## 통신판매업 신고정보 반영·판매자 표시 정보 완비 — 2026-10-17

사용자 제공 공정거래위원회 상세 화면에서 통신판매번호2026-경기송탄-0137, 신고기관 경기도 평택시, 신고일자2026-01-30, 운영상태 통신판매업신고를 판독했다. 상호·대표자·사업자등록번호도 앞선 자료와 일치한다. src/config/support.ts의 공통 판매자 정보와 개인정보/AI·삭제 요청 안내에 신고번호/기관을 반영하고 구독 판매자 검증에서도 대조한다. 기존 문의전화010-5483-0311과 support.dksoft@gmail.com은 유지하며 마스킹된 등록 이메일·전화번호를 추론하거나 문의 연락처로 대체하지 않았다. 화면의 호스트서버 소재지나 신고기관 전화번호를 사업장/문의 연락처로 대체하지 않았다. 첨부 화면 판독이며 독립적인 현재 등록상태 조회는 하지 않았고 이미지를 복사/외부 업로드하지 않았다.

필요한 판매자 표시8개 필드는 사용자 제공 자료로 모두 채웠다. 앞선 문서의 신고번호/기관 입력 대기는 해소됐다. 계약 서면 제공·법정 거래기록 보존 운영 준비 및 별도 보호자 결제 동의 등 남은 출시 조건을 완료로 추정하지 않는다. saleReadiness나 실제 판매를 활성화하지 않았고 코드·합성 검증과 실제 운영/배포 완료를 구분한다. 테스트의 판매 준비 플래그만 합성이며 판매자 필드는 공통 값이다.

관련5 suites/111 PASS, TypeScript와 account-verification 로컬 서버 빌드 PASS(111개 원본 해시 일치). 일반 Node 실행의 일괄2회 및 개별 연결1회는 결과 없이 비정상 종료했고 원인은 미확정이다. JIT 전체 해제 시도는 WebAssembly 비활성화로 HTTP 런타임을 실행하지 못해 연결36 FAIL/2 PASS였으며 성공 집계에 쓰지 않는다. WebAssembly를 유지하고 V8 최적화만 끈 --no-maglev --no-turbofan 실행으로 같은 연결38개가 통과했다. 나머지4 suites/73개는 일반 실행으로 통과했다. 서로 다른 동일 검사를 중복 합산하지 않았다. 실패/중단 이력은 보존했다. 공개 정보·기존 검증 조건 보완에 맞춘 집중 검사이며 전체 테스트/Expo 진단은 반복하지 않았다. 기기/설치·로그인·복원·실결제·운영/Play/보안 설정·배포·판매 활성화 변경0건. 근거 .local-beta/legal-business-registration-20261017/summary.json, business-details.json, 개별 검사 JSON/로그.

## 첨부 사업자등록증명 사업장 주소 반영 — 2026-10-17

사용자 제공 사업자등록증명 이미지에서 사업장 주소 경기도 평택시 고덕국제1로 50, 825동 1502호(고덕동, 호반써밋고덕신도시)를 확인해 공통 사업자 정보와 개인정보/AI·계정 삭제 안내에 반영했다. 구독 판매자 검증은 제공 주소와도 대조한다. 상호·대표자·사업자등록번호는 앞선 사용자 제공 정보와 일치한다. 원본 이미지의 주민등록번호, 발급번호, 접수번호는 전사·기록하지 않았고 이미지를 복사/업로드하지 않았다. 첨부 문서 확인이며 독립적인 증명서 진위 조회는 수행하지 않았다.

통신판매업 신고번호와 신고기관은 여전히 미확인이다. 사업자등록증명의 발급기관인 평택세무서장을 통신판매업 신고기관으로 입력하지 않았다. 문서 발급/접수번호나 앞선 목록 순번을 통신판매업 신고번호로 대체하지 않는다. 주소 추가는 계약서면 제공·거래기록 보존 운영 완료나 판매 활성화 승인이 아니다. 실제 saleReadiness는 설정하지 않았다.

관련4 suites/77 PASS, TypeScript와 account-verification 로컬 서버 빌드 PASS. 빌드 매니페스트 원본 해시 전체 일치를 확인했다. 공개 정보·기존 검증 조건 보완에 맞춘 집중 검사이며 전체 테스트/Expo 진단은 반복하지 않았다. 기기/설치·로그인·복원·실결제·운영/Play/보안 설정·배포·판매 활성화 변경0건. 근거 .local-beta/legal-business-address-20261017/summary.json, business-details.json.

## 공개 대표자·연락처와 첨부 신고 목록 반영 — 2026-10-17

사용자가 제공한 연락처 010 5483 0311을 010-5483-0311로 표시하고, 첨부 공정거래위원회 목록 이미지의 대표자 신동권을 공통 사업자 정보에 반영했다. 개인정보/AI 안내와 앱·외부 삭제 요청 안내에도 같은 대표자·연락처를 표시한다. 기존 상호 디케이 소프트(DK Soft), 사업자등록번호566-63-01071, 브랜드 DKSoft, DKSoft Support팀, support.dksoft@gmail.com은 유지한다. 판매자 정보 검증도 제공된 대표자/연락처와 대조하며 전화의 공백·하이픈 표기는 허용한다.

첨부 화면에는 지역 경기도, 도메인 구글 플레이스토어, 운영상태 통신판매업신고, 신고일자2026-01-30이 보인다. 번호1은 목록 순번이며 통신판매업 신고번호로 쓰지 않는다. 경기도만으로 전체 사업장 주소나 신고기관을 추정하지 않는다. 사업장 주소·통신판매업 신고번호·신고기관은 아직 미확인이다. 공개 검색 결과로 상세 등록자료를 추가 확인하지 못했으므로 첨부 화면 확인과 독립적인 현재 등록상태 조회를 구분한다. 원본 이미지는 수정/업로드하지 않았으며 증거에는 경로/해시와 필요한 표시 항목만 기록했다.

관련4 suites/77 PASS, TypeScript와 account-verification 로컬 서버 빌드 PASS(111개 원본 해시 일치). 공개 정보·검증 조건 보완에 맞춘 집중 검사이며 전체 테스트/Expo 진단은 반복하지 않았다. 미확정 seller/address/report 필드를 채우거나 saleReadiness·판매를 활성화하지 않았다. 기기/설치·로그인·실결제·운영 보존/삭제·외부 자료 업로드·배포·Play/보안 설정 변경0건이다. 근거 .local-beta/legal-business-contact-20261017/summary.json, business-details.json, current-sale-readiness.json.

## 공개 사업자 상호·등록번호 반영 — 2026-10-17

사용자가 제공한 상호는 디케이 소프트(DK Soft), 사업자등록번호는 566-63-01071이다. src/config/support.ts의 공통 법적 상호·등록번호·부분 판매자 정보에 저장하고, 개인정보/AI 안내 및 앱·외부 계정 삭제 안내의 운영자 표기에 반영했다. 기존 브랜드 DKSoft, 담당 DKSoft Support팀, support.dksoft@gmail.com은 유지한다. 구독 판매자 검증은 법적 상호·등록번호와 일치해야 하며 상호만 브랜드명으로 대체하거나 다른 등록번호를 넣으면 준비 완료로 받지 않는다.

이는 사용자 제공 공개 사업자 정보의 반영이며 정부 등록/영업상태 조회를 수행한 것이 아니다. 민원인 성명(상호) 항목을 대표자 개인 성명으로 추정하지 않았다. 대표자 성명·사업장 주소·문의 전화·통신판매업 신고번호/신고기관 또는 확인된 적용 제외 정보는 입력 대기다. 부분 상호/번호 추가로 saleReadiness를 설정하거나 계약 서면 제공·거래기록 보존 운영·보호자 결제 확인을 완료로 바꾸지 않는다.

관련4 suites/77 PASS, TypeScript PASS, account-verification 로컬 서버 빌드 PASS(111개 원본 해시 일치). 공개 표시·검증 조건 보완에 맞춘 집중 검사이며 전체 테스트/Expo 진단은 반복하지 않았다. 기존 의존성·네이티브 설정 변경0. 실제 기기/설치·로그인·거래·운영 보존/삭제·배포·Play/판매/보안 설정 변경0건이다. 근거 .local-beta/legal-business-identity-20261017/summary.json, business-details.json, current-sale-readiness.json. 앞선 단계5 보고서는 당시 이력으로 보존한다.

## 법적 보완 5단계 구독 거래조건·환불·거래기록 보존 준비 — 2026-10-17

subscriptionTerms.ts에 구독 조건 v1을 두었다. 승인 상품 verory_monthly_33/monthly-33, 한국 월12,900원, 자동 월 갱신, 유료 월총33회·무료3회 추가 없음, 무료3회/로컬 연습 선택, 최초/새 무료기간 전환 시 기사용분 포함, 미사용분 비이월, 구매 확인 후 제공을 고지한다. 갱신 취소는 기존 기간 이용 후 다음 결제 중단이며 자동 환불과 구분한다. 별도 환불·법정 청약철회 요청, 분리 가능한 미제공 부분·하자/다른 제공 등 권리를 남기고 일괄 환불 불가·철회권 포기 동의를 넣지 않았다. Google Play와 스픽 공식 취소/환불 안내를 비교했으며 스픽의 자체 전액 환불 보장을 VERORY에 복사하지 않았다.

프로필 구독 조건 확인→가격/조건·판매자 표시→체크→현재 가격이 적힌 Google Play 결제 버튼 순서다. AccountExperience.reviewPurchase는 계정 controller·활성 서버 세션·거래조건 버전·표시 가격/offer에 연결된 일회성 메모리 capability이며 실제 계약·결제·보호자 확인 영수증이 아니다. 닫기·계정 종료·다른 작업/새로고침·가격 변경·재사용을 차단한다. 마지막 UI 경합에서 이전 확인 콜백이 다시 연 화면의 새 확인을 이용하던 경우를 저장된 보강 전 화면에서 실제1 FAIL로 재현하고, 화면 인스턴스 대조 뒤 해당34개 화면 검사를 모두 통과했다. 알려진 로컬 결제 사전확인 실패는 기존 AI/무료 횟수·구매 복원을 막지 않으며 외부 오류는 이 예외로 처리하지 않는다. 무료 횟수 갱신과 취소 구독 이용 종료 날짜도 구분한다.

설정의 구독·결제 영역과 구독 안내에 Google Play 관리·취소/환불/거래내역 및 문의메일 링크를 추가했다. VERORY 로그인·구매 성공·거래조건 동의를 링크 접근의 조건으로 삼지 않는다. 링크 열기·메일 작성은 접수/취소/환불 완료가 아니며 연결 실패에는 문의메일을 표시한다. 과거 SubscriptionSection은 복원/상태/관리만 제공하고 새 구매는 연령·거래조건 확인을 갖춘 프로필 경로로 안내한다. 미성년자 AI 허락을 결제 동의로 쓰지 않으며 법정대리인 동의 없는 계약의 취소 가능성을 안내한다. 실제 보호자 결제 동의 확인 절차 전 새 미성년 결제는 계속 보류하고 문의 경로를 제공한다.

새 독립 legal-records.sqlite schema1의 SqliteStatutoryRetention을 구현했다. 필요한 완료 거래 증빙을 검토된 기산일과 함께 명시적으로 받으며 계약/청약철회·결제/공급60개월, 불만/분쟁36개월, 표시/광고6개월로 보존한다. 진행 중 계약·미해결 분쟁을 임의로 종료했다고 추정하지 않는다. 본문 AES-256-GCM, 소유자 인덱스 HMAC, 승인된 영속32-byte 키 주입, 키 확인 표식, 동일 증빙 멱등/변경 거절, 달력 기반 기한, 시작·읽기·입력/명시적 만료 정리, secure_delete/WAL 정리 실패 보류를 검증했다. 노트·녹음·AI 본문을 자동 이관하지 않으며 HMAC을 익명화로 보장하지 않는다. 새 HTTP 수집 경로·운영 타이머·키 생성은 없다. 거래기록 보존 내용은 미게시 안내v3·삭제 요청/외부 요청 페이지 초안에도 반영했다.

실제 판매자 공개정보(대표자·사업장 주소·전화·사업자등록/신고 또는 확인된 적용 제외)는 사용자 입력 대기다. saleReadiness는 판매자 표시 완비와 계약내용 서면 제공·법정 보존 처리 준비의 명시적 확인을 함께 요구하며 실제 기본값은 미설정/새 판매 닫힘이다. 값 존재는 정부 등록 조회나 법률 검토의 완료를 뜻하지 않는다. 실제 계약 서면 제공·완전한 Play 주문/갱신/환불 증빙 수집·진행 중 자료의 보존·운영 저장소/키/정기 파기·외부 지원/백업/로그 범위 확인은 남는다. 기존 구독/allowance snapshot을 완전한 회계 증빙으로 취급하지 않는다. 실제 이관/외부 보존 범위 확인 전 기존 유료 계정 삭제 차단은 유지한다. 이 독립 저장소만으로 기존 유료 계정의 삭제를 승인하지 않는다.

검증: 전체180 suites/2027 PASS·2 intentional skips 후 마지막 화면 인스턴스 조건1개를 보강하고 동일 이름/개수의 프로필1 suite/34 PASS로 해당 결과만 대체 대조했다. 합산 중복/남은 FAIL0, 단계4 대비 신규24개다. 마지막 타입 검사와111개 원본 해시가 일치하는 account-verification 로컬 서버 빌드 PASS. 첫 전체의 새 고지 항목 기대 목록1건 보정, Node 종료(-1073740791)의 미완료 실행, CLI 정규식 인용 오류의 재현 미수행 실행은 별도 보존하며 성공/제품 재현으로 집계하지 않았다. 실제 보강 전 재현은 저장된 화면과 동일 합성 검사로1 FAIL·33 PASS, 수정 후34 PASS다. Expo19/21은 기존 native 동기화와 패치3종 차이이며 의존성 변경0이다.

완료는 코드·합성 검증/판매 준비다. 실제 기기/설치·로그인·결제·구독 취소/환불·거래기록 이관/계정 삭제·외부 업로드·운영/Play 설정 변경·판매 활성화·배포0건. 학습DB8·소유권metadata3·계정서비스 version2/schema2, 원음·백업·월 가격/총 횟수·모델·프롬프트·보안/canary 기본값은 유지한다. 전체 법률 준수, 게시된 약관, 실제 판매/보존/보호자 확인 완료를 선언하지 않는다. 다음6번은 AI 표시/신고다. 근거 .local-beta/legal-stage5-20261017/summary.json, verification-inventory.json, sale-and-retention-readiness.json, 원본 JSON/로그.

출처: [Google Play 구독 정책](https://support.google.com/googleplay/android-developer/answer/9900533?hl=en), [스픽 취소 안내](https://help.speak.com/ko/articles/8880401), [스픽 별도 환불 요청](https://help.speak.com/ko/articles/5358401), [전자상거래법 제13조](https://www.law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1029561825), [제17·18조](https://www.law.go.kr/LSW/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1031806071), [시행령 제6조](https://www.law.go.kr/LSW/lsSideInfoP.do?docCls=jo&joBrNo=00&joNo=0006&lsiSeq=269055&urlMode=lsScJoRltInfoR).

## 법적 보완 4단계 연령·보호자 진술·미성년 새 결제 경계 — 2026-10-17

일반 프로필 로그인에서 Google 인증 전에 만14세 미만/만14~18세/만19세 이상을 선택한다. 만14세 미만을 선택하면 새 로그인·AI 전송을 진행하지 않고 로컬 연습으로 돌아갈 수 있다. 실제 법정대리인 확인·공급업체 아동 처리 조건이 준비되기 전 온라인 경로는 보류한다. 만14~18세는 보호자와 안내를 읽고 AI 이용 허락을 받았다는 명시적 본인 진술을 요구하며, 같은 무료 월3회를 이용할 수 있다. 만19세 미만 앱 전체 금지는 두지 않는다. 생년월일·신분증·보호자 신원/연락처는 받지 않는다. 사전 로그인 선택은 일시적이며 계정 서비스 동의에서 본인 계정에 다시 확인한다.

`ACCOUNT_SERVICE_VERSION=2`, 연령정책1, 독립 `account-service.sqlite` schema1→2 추가 마이그레이션이다. 기존 동의 행은 보존하고 연령/허락을 추정하지 않는다. 연령대·허락 진술·정책·시각만 기존 불투명 계정에 연결해 동의와 원자적으로 저장한다. 서버도 연령 누락/미만14/허락 없는 청소년/잘못된 필드를 거절한다. `assurance=self_declared`이며 보호자 본인확인 영수증이 아니다. 다른 계정 승계·반복 동의에 의한 즉시 성인 변경·저장 실패 후 부분 동의·닫은 팝업의 늦은 진행을 차단한다. 계정 삭제 시 연령 행도 함께 제거한다. 기존 학습DB8·소유권metadata3·노트·원음·사용 횟수는 유지한다.

미성년자의 새 구독 버튼과 실제 결제창 호출은 5번의 별도 보호자 결제 동의 절차 전까지 보류한다. 기존 구독 상태·구매 복원/검증·기존 유료 이용 권한은 유지한다. 청소년 AI 오답/개인정보 주의 안내를 추가했으며 기존 모델·프롬프트·보안/공유 설정·canary 기본값은 변경하지 않았다. 실제 법정대리인 확인, 합리적 연령 확인과 미성년자 운영 안전 검토, 만14세 미만 제공 시 공급업체 ZDR 등 조건, 5번 결제 동의 및 6번 표시/신고는 남는다.

최종 전체178 suites/2003 PASS·2 intentional skips·0 FAIL, TypeScript PASS, account-verification 로컬 서버 빌드 PASS(109개 빌드 원본 해시 일치). 새 연령 회귀11개와 청소년 무료AI/새 결제 차단 통합1개를 포함한다. 처음 전체 검사에서 네이티브 safe-area 모의 누락2 suites를 보완했고, 녹음 접근1건은 같은 코드의 단독 검사 및 최종 전체 검사에서 통과했다. 해당 최초 실패 원인은 미확정이며 로그를 보존한다. 초기 회귀 fixture의 만료 세션 시각 오류는 수정했으며 이를 제품 재현으로 집계하지 않았다. 별도 저장된 수정 전 클래스·유효한 합성 세션으로 잘못된 연령4종 허용을 재현하고 최종 수정 후 거부를 확인했다.

Expo install check는 기존 패치3종 차이, Doctor는19/21(기존 native 설정 동기화 및 같은 패치 차이)로 경고를 유지한다. 의존성 변경0. 완료는 코드·합성 검증이며 실제 기기/로그인·보호자 본인확인·개인자료 전송·유료AI·결제·계정 삭제·설치/배포·운영/Play 설정 변경0건이다. 전체 법률 준수 또는 운영 고지 확정을 선언하지 않는다. 근거 `.local-beta/legal-stage4-20261017/summary.json`, `age-guardian-readiness.json`, 최종 전체 원본 JSON/로그. 다음은5번 거래조건·환불/보존·미성년 결제 절차, 이후6번 AI 표시/신고다.

출처: [개인정보 보호법 제22조의2](https://law.go.kr/LSW/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1020398521), [OpenAI API 미성년자 지침](https://developers.openai.com/api/docs/guides/safety-checks/under-18-api-guidance), [OpenAI Services Agreement 3.3(c)](https://cdn.openai.com/osa/openai-services-agreement.pdf). 소비자 ChatGPT 연령 규칙으로 API 계약을 대체하지 않는다.

## 운영자·개인정보 문의 담당 확정 — 2026-10-17

사용자 확정 표기: 운영자 `DKSoft`, 개인정보 문의 담당 `DKSoft Support팀`, 문의메일 `support.dksoft@gmail.com`. `src/config/support.ts`의 공통 상수로 정의해 AI 데이터 안내의 문의 항목, 앱 계정 삭제 요청 화면, 외부 삭제 요청 페이지에 같은 표기를 반영했다. 메일 작성 주소와 기존 데이터 처리/권한 규칙은 유지한다. 아직 게시하지 않은 v3 고지 초안의 운영자 표기 보완이며 국외 이전 동의나 공급업체 계약 사실을 새로 확정한 것은 아니다.

필요했던 사용자 공개 운영자/담당자 정보는 해결했다. 실제 공급업체 지역·수탁/재위탁·보관 예외·계약 확인은 앞서 정리한 범위대로 남는다. 관련 기존3 suites/40 PASS, TypeScript PASS, 서버 로컬 빌드 PASS. 문자열/정적 안내 보완에 맞춘 집중 검사이며 전체 테스트·Expo 진단은 반복하지 않았다. 실제 앱 설치·웹 게시·배포·계정/결제/업체 설정 변경0건. 근거 `.local-beta/legal-operator-identity-20261017/summary.json`.

## 국외 처리 고지 작성 결정·문의메일 재확인 — 2026-10-17

사용자가 국외 처리 고지 작성을 위임하고 `support.dksoft@gmail.com`을 공식 문의메일로 재확인했다. 기존 `VERORY_SUPPORT_CONTACT`와 일치하므로 앱 코드 변경은 없다. 필수 AI/호스팅, Google/Firebase 인증, Play 구독, 선택 품질 연구를 별도로 고지하고 처리 항목·요청 시점/HTTPS·목적·보관/거부·권리 문의를 구분한다. 서버 원음 파일 보관 없음/복구 결과 설정 상한24시간/연구 기본OFF 등 기존 승인 범위를 유지하며 새 지역 설정·데이터 공유·비용은 만들지 않는다.

Render `get_service`를 읽기 전용 조회하여 기존 `just-speak-beta-gateway`의 `region=singapore`를 실제 확인했다. 이는 모든 하위처리자/지원/백업의 국가를 보장하지 않는다. Render 공개 DPA는 Render Services, Inc./privacy@render.com을 명시한다. Firebase 공식 문서는 Firebase Authentication의 미국 처리와 삭제 요청 후 live/backup 최대180일 제거를 설명한다. OpenAI 코드의 일반 API 주소만으로 미국 단독 처리를 단정하지 않으며 프로젝트 residency/공유/특례 보관과 실제 계약은 미확인이다. 공급업체 사실을 임의 선택해 고지하지 않는다.

사용자에게 필요한 정보는 공개 운영 주체명(등록 상호 또는 개인 운영 표기)과 개인정보 책임자/실제 담당 부서 표기다. 제공업체 기술 항목은 공식 자료·접근 가능한 실제 설정으로 에이전트가 확인하며 비밀키·암호는 받지 않는다. 현재 안내 확인은 정식 국외 이전 동의로 전환하지 않았고 운영 고지 게시·실제 공급업체 설정 변경·배포0건이다. 실제 계약 국가/수탁자·법적 근거·외부 보관 범위가 확정되기 전에는 운영 고지 완성으로 보고하지 않는다. 결정/출처/남은 항목은 `.local-beta/legal-transfer-policy-20261017/decision.json`.

## 법적 보완 3단계 개인정보 안내·계정별 확인 — 2026-10-17

`AI_DATA_DISCLOSURE_VERSION=3`. 계정 인증·구독 확인, 서비스 결과 복구 보관, 선택 품질 사본, 기기 저장/백업/계정 삭제를 나누고 일반 안내의 별도 초대형 베타50회 조건을 제거했다. 결과 보관은 암호화·설정 상한24시간이며 만료 삭제와 중복 방지 기록을 구분한다. 품질 사본은 완전 익명화를 보장하지 않고 기본OFF·기본180일·서버 철회 확인·반영 미확인을 안내한다. OpenAI API 기본 학습 제외/전사 보관 없음/응답 store:false와 악용 감시 보관 차이는 공식 문서와 기존 코드에서 대조했다. 실제 프로젝트 공유·보관 예외는 조회하지 않았다. 모델·프롬프트·공유 설정은 변경하지 않았다.

`createDisclosureAcknowledgement`는 captured scope를 받고 KV 키/값의 `guest:<opaque profile>` 또는 `account:<opaque profile>`를 대조한다. UID/이메일/토큰/원시 ownerKey를 기록하지 않고 각 IO 전후 활성 세션을 검사한다. 첫 로그인으로 같은 profile을 연결해도 guest 확인을 승계하지 않는다. `DisclosureActionGate`는 시작 시 capability를 캡처하고 저장·재읽기 뒤에만 원래 action을 재개한다. `GatewayTransport`는 캡처한 세션의 확인을 직렬화/네이티브 업로드 전에 확인한다. 기존 공용 확인을 새 계정에 복사하지 않으며 같은 계정 재접근은 유지한다.

`SettingsScreen`은 localOnly에서도 안내와 선택 품질 상태를 보여 주되 beta 가입·billing·개발 서버 도구를 자동 열지 않는다. review에는 KV 읽기/쓰기·action·확인 버튼이 없고 닫기/Android Back을 제공한다. `QualityConsentState.remote_status`는 서비스 반환용 부가 상태이며 DB/백업 형식에 열을 추가하지 않는다. 계정은 기존 scoped repository에 선택만 저장하고 local_only를 반환하며 새 품질 전송 capability는 없다.

기존 설치형 품질 경로는 로컬 선택을 먼저 영속화하여 OFF면 후속 수집을 막는다. 별도로 캡처한 transport의 응답 text/audio가 요청과 정확히 같고 최신 로컬 선택도 같을 때만 confirmed다. 오류/잘못된 응답은 unconfirmed이며 철회/삭제 완료로 표시하지 않는다. 재시작 뒤 로컬OFF를 유지하고 서버 상태는 보수적으로 다시 미확인으로 표시하며 현재 선택을 재시도할 수 있다. UI는 읽기 실패 중 허용 차단/재읽기와 연타·소유자 변경·늦은 응답 차단을 제공한다. 미지원 음성 연구 사전 허용은 제거했다. 설정의 명시적 허용은 첫 선택을 allowed로 기록해 재질문하지 않는다. 피드백의 선택 저장 실패/늦은 업로드 거절도 처리했다.

국외 처리 항목은 초안이며 정식 이전 동의로 사용할 수 없다. 실제 국가·수탁 법인/연락처·목적/기간·근거/거부 절차의 계약·설정 확인은 운영 개방 전 조건이다. 신규 IAM/API 키·provider 설정·AI/품질 수집 권한을 만들지 않았고 현재 canary/운영 경계를 유지한다. 실제 로그인·개인자료 전송·기기/설치·배포·결제·유료AI0건. 학습DB8·metadata3/노트·원음 유지.

최종176 suites/1991 PASS·2 skips·남은 FAIL0: 전체 실행 및 구형 fixture2곳 보정 후 해당2 suites/37 PASS를 경로·테스트 이름/개수로 대조한 결과다. 동적으로 Error stack을 넣는 테스트 이름은 소스 행/열 번호만 정규화했고 원본을 보존했다. 원본 회귀4 FAIL 재현, native KV/vault·전송 직전 차단·실제 SQLite 재열기·선택 상태/화면 경합을 검증했다. TypeScript/서버 로컬 빌드 PASS, Expo Doctor19/21의 기존 경고 유지. 첫 Node 종료(-1073740791), 전체2 fixture 실패, 수정 재검사 로그는 `.local-beta/legal-stage3-20261017/`에 모두 보존한다.

출처: [OpenAI 공식 데이터 처리 문서](https://developers.openai.com/api/docs/guides/your-data), [개인정보 보호법 제28조의8 제2항](https://law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=1033215841). 운영 미확정 항목은 `international-transfer-readiness.json`, 최종 검증 대조는 `verification-inventory.json`이다. 전체 법률 준수나 운영 고지 확정을 선언한 것이 아니다.

## 법적 보완 2단계 계정 삭제·AI 만료 정리 — 2026-10-17

`AccountDeletionSection`을 기존 프로필 설정에 추가했다. mount는 무동작이며 명시적으로 이메일을 작성하거나, `deletionRequestsEnabled`가 켜지고 canary가 아닐 때만 서버 요청한다. 소유 계정 변경/화면 종료 후 늦은 접수 응답과 연타를 차단한다. 요청 화면의 닫기/Android Back은 대기 중에도 제공한다. `accountDeletion.ts`의 공통 안내를 앱과 `accountDeletionPage.ts`의 정적 웹 페이지에 공유한다. 외부 페이지 GET `/account-deletion`은 준비 상태/로그인과 독립적이고 폼·스크립트·추적을 포함하지 않는다. 실제 외부 게시/URL 등록은 미실행이다.

`accountRoutes`의 POST `/api/v1/account/deletion/request`는 설치 인증+Firebase+같은 계정 서버 세션과 정확한 `{confirmed:true}`만 허용하고202/requested로 응답한다. GET `/api/v1/account/deletion/status`는 본인 영수증만 반환한다. 서비스 이용 동의·AI·구독 구매를 삭제 요청 조건으로 삼지 않는다. `account-deletions.sqlite`에는 불투명 계정/요청 ID·상태·시간·작업 lease·인증 삭제 완료 지점만 영속화한다. UID/이메일/토큰/음성/학습 본문은 기록하지 않는다. 요청은 계정별 멱등적이며 pending 요청을 만료로 버리지 않는다.

`AccountDeletionExecutor`는 자동 HTTP 관리 경로나 예약 삭제 작업으로 연결하지 않은 명시적 처리 capability다. 실행 승인, 기존 verory 프로젝트 Firebase capability, 외부 자료·백업·보존 범위 확인이 먼저 필요하다. 유료 allowance/구독 기록이 있으면 계정 차단/인증 삭제 전에 중단한다. 대상 계정 세션 차단→Firebase 인증 삭제→완료 지점 저장→본인 AI·서비스 동의·무료 사용기록·빈 billing 계정·인증 자료 제거→요청 완료 순서이며 실패/재시작 시 재개한다. SDK 권한 생성/초기화나 실제 호출은 하지 않았다. 삭제한 계정의 해시 fence는 인증 DB 트랜잭션 안에서24시간 유지하여 늦은 이전 로그인 응답만 거부한다. 다른 계정의 이미 진행 중인 로그인은 유지한다. 완료 요청 metadata도24시간 뒤 시작/분 단위 정리 대상이며 미해결 요청은 유지한다.

`SqliteAccountAiResults`는 설정된 보관기간(설정 상한24시간)이 끝난 encrypted payload·result ID·SHA256·fingerprint를 비우고 expired marker를 남긴다. 재시작/읽기/최대60초 주기로 정리하며 만료된 작업에 새 provider 호출 권한을 주지 않는다. provider 대기 중 계정이 삭제되면 늦은 결과를 저장하지 않는다. `secure_delete`와 WAL checkpoint/TRUNCATE로 현재 DB/저널을 정리한다. 읽기 작업 때문에 checkpoint가 busy이면 독자를 취소하지 않고 처리 완료를 보류한다. 이전 호스팅 백업·파일시스템 snapshot·외부 export까지 파기했다는 보장은 아니다. accounts/result DB schema1→2는 엄격한 기존 스키마 확인 후 추가 마이그레이션만 수행하며 학습DB8/소유권metadata3은 변경하지 않는다.

최종173 suites/1972 PASS·2 skips·0 FAIL, TypeScript PASS, account-verification 서버 로컬 빌드 PASS. 소유자 격리·중복접수·실패/재개·이전 로그인 경합·동시 작업·SDK 권한 거부·유료 보존 차단·기기 합성 원음 보존·만료 rollback/재호출 차단·읽기 중 WAL 정리 보류를 검증했다. Expo19/21의 기존2개 경고, 의존성 변경0. 실제 인증/삭제·운영 DB·웹 게시·서버 배포·Play 등록·기기/복원·결제/유료AI0건. 근거 `.local-beta/legal-stage2-20261017/`.

정책 확인 출처: [Google Play 계정 삭제 요청 요건](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en), [Firebase 사용자 삭제](https://firebase.google.com/docs/auth/admin/manage-users#delete_a_user). 이 단계의 구현/검증은 전체 법률 준수 또는 운영 삭제 완료의 확인이 아니다. 3번 고지/동의,4번 연령/보호자,5번 거래조건/보존/환불,6번 AI 표시/신고는 남아 있다.

## 법적 보완 1단계 평가자료 철회 삭제 — 2026-10-17

`ClosedBetaStore.withdraw`는 기존 `.immediate()` 트랜잭션 안에서 해당 participant의 `quality_consents`를 제거하여 FK CASCADE로 `quality_cases`/`quality_signals`/`quality_practice_summaries`를 함께 삭제한다. 기존 평가 본문·임시 결과 제거와 참여 철회·토큰 차단도 같은 트랜잭션에 묶인다. 삭제 실패 시 모두 rollback하며 사용량/멱등성 영수증은 유지한다. 학습 DB/네이티브 자료/스키마 버전 변경은 없다.

`QualityStore.participant` 및 `export`는 참여 유지·현재 약관 버전·차단되지 않은 토큰을 검사한다. 기존 버그로 남은 행도 export되지 않고 늦은 재동의/품질 쓰기를 거부한다. 회귀6개는 원본 코드에서 FAIL, 수정 후 통과했다. 다른 소유자 격리·DB 재열기·연타 반복·후속 완료 차단·마지막 단계 실패 rollback·HTTP 완료 상태까지 검증했다. TypeScript 및 전체169 suites/1941 PASS·2 skips·0 FAIL. Expo Doctor19/21의 기존 경고 유지, 패키지 변경0. 근거 `.local-beta/legal-stage1-20261017/summary.json` 및 원본 Jest 결과. 운영 적용·과거 호스팅 잔류자료 정리와 WAL/백업/로그/기존 export 파일의 실제 파기는 미실행이다.

## 전체 재검증·무료 사용/로그인 동선 보완 — 2026-10-17

무료0회 녹음 전 구독 안내, 비로그인 구독→기존 로그인 선택 팝업, 계정무료3 및 로그아웃/재로그인/서버재시작 후0유지 검증. 백업 늦은 상태/음성 변경 경합과 같은 질문 새 답변 Android Back 수정. TypeScript PASS; 전체169 suites 실행 후 테스트용 PowerShell 환경 보정·해당 suite 재검사를 합쳐1935 PASS·2 skips·0 FAIL. Expo Doctor19/21(권장 패치3개 차이·기존 native 설정 경고), 의존성 변경0. 실제 운영AI/인증/결제/개인자료 백업/기기설치/배포0; 기본 Profile는 canary/미설정으로 운영무료AI 실사용은 미검증. [변경·답변·근거](VERORY_FULL_REVALIDATION_2026-10-17.md).

## 4단계 학습 흐름 — 2026-10-17

현재 답변 원문/대본 비교, 실제 읽기0~10 진척·이어하기·말하기 전환, 같은 질문 새 답변 추가/취소, 계정별 백업 저장/재열기 검증 시각·자료/원음 변경 감지를 구현했다. 최초 이야기·기준 대본·기존 답변/연습/원음 유지. 학습DB8 유지, 소유권metadata1/2→3 원자적 업그레이드(구버전 단순 다운그레이드 차단). TypeScript/오프라인 Kotlin·Java PASS. 전체 실행 후 inventory 등록 보완과 해당3 suites 재검사를 합쳐166 suites·1908 PASS·2 skips·0 FAIL; 중복 없는 suite 경로 대조 완료. DEV360dp에서 준비/취소 흐름 확인, 실제 녹음/개인자료 백업·설치·실인증·결제·유료AI·배포0건. 새 네이티브 기능은 호환 앱 설치 후 실제 확인 필요. [변경·검증·한계](VERORY_UX_STAGE4_LEARNING_FLOW_2026-10-17.md).

## 3단계 검색·탐색·상태 안내 — 2026-10-17

검색한 과거 답변 정확히 열기, 폴더 Android Back, 긴 표현 전문 펼치기, 주제별 단어장 검색 범위, 현재 구독/날짜 선택과 구매·복원 진행 표시, 백업 건수/용량 확인·고정 오류 안내를 구현했다. 기존 원본·계정·제출 복구 변경 유지. TypeScript/전체165 suites·1895 PASS·2 skips, 오프라인 Kotlin/Java 컴파일 및 DEV320dp·글자180% 폴더 Back/배치 확인. Flip5·실인증·실결제·유료AI·설치·배포0건. 실제 검색 키보드/장문 픽셀·실파일 공간 부족은 미검증. 다음은4단계 원문 비교·읽기 진척·같은 질문 새 답변·백업 상태. [변경·검증·한계](VERORY_UX_STAGE3_SEARCH_STATUS_2026-10-17.md).

## 2단계 제출·저장 대기 작업 재개 — 2026-10-17

제출 전 계정별 작업을 영속화하고 재시작 후 같은 job으로 결과 조회/저장을 재개한다. 불확실한 이전 전송은 조회만 하고 재전송하지 않으며, 받은 결과는 AI 재호출 없이 저장한다. 녹음 보관/재열기, 현재 계정·파일 소유권 검증, 연타/지연 콜백 차단 유지. 학습DB8·원본 자료는 유지하고 별도 소유권 metadata1→2만 원자적 업그레이드한다. TypeScript/전체162 suites·1857 PASS·2 skips, 강제 프로세스 종료 후 복구 PASS. 기기/실인증/결제/유료AI/배포0건. 기존 백업의 미완료 녹음 미포함·구버전 다운그레이드 제한 및 실제 연동 검증은 [구현·검증·한계](VERORY_DURABLE_SUBMISSION_RECOVERY_2026-10-17.md). 다음은3단계 검색·탐색·상태 안내.

## 첫 로그인 guest 자료 즉시 연결 — 2026-10-17

최신 사용자 요청에 따라 일반 프로필 첫 로그인은 이 설치의 미연결 guest 자료를 해당 계정 소유로 한 번 연결해 즉시 연다. 로그인 전 건수/연결 안내, 로그아웃 후 보호·같은 계정 재접근, 다른/기존 계정과 분리 유지. 기존 원자적 first-account 정책 재사용, 학습 데이터 ID·녹음 URI/바이트·DB schema 유지. TypeScript/전체160 suites·1830 PASS·2 skips. 실계정/기기 설치·배포0건. 이전 아래 항목의 ‘첫 계정도 무조건 분리’ 정책보다 이 요청/구현을 우선한다. [구현·검증](VERORY_FIRST_LOGIN_GUEST_CONNECTION_2026-10-17.md).

## UX 개선 순서·1단계 계정/오류 복구 — 2026-10-17

순서: 계정·오류 복구→제출 작업 재개→검색·탐색·상태 안내→학습 흐름. 1단계는 피드백 오류 재조회/원본 유지 임시 이탈/재개, SDK 통신 실패 강제 로그아웃 방지와 닫힌 재시도 경계, 인증 예외 로그아웃, guest 건수·별도 보관/재접근 안내 구현. 캐시 identity로 자료를 열거나 guest를 자동 합치지 않음. TypeScript/전체160 suites·1823 PASS·2 skips, 오프라인 Android Kotlin 컴파일 PASS. Expo 의존성 up to date/Doctor20·21(기존 경고1). 실계정/Flip5·설치·배포·결제·유료 AI0건. 기존 빈 계정 guest 연결·완전 오프라인 접근은 남은 설계. 다음은 제출 작업 영속 재개. [구현·검증·한계](VERORY_UX_STAGE1_RECOVERY_2026-10-17.md).

## 답변노트 최근 기본·주제 폴더 — 2026-10-17

답변노트 최초 최근 보기/최근 답변순, 주제별은 휴대폰2열/넓은 기본 화면3열 폴더 카드로 변경. 최근 카드는 제목 앞 주제 라벨+답변 N / 최근 MM.DD+읽기 N·말하기 N의 기본2줄(약76.6dp)로 정리, 단위 제거. 최종 TypeScript/관련3 suites/32 PASS, DEV 일반·큰 글자 확인. 폴더명·답변 개수만 표시하며 기존 주제 분류·원본/실제 연습 숫자는 유지. DEV 재시작/폴더 열기·최근 복귀/320dp 큰 글자 확인, TypeScript/관련4 suites/48 PASS. 빌드·설치·실기기·배포0건. [구현·검증](VERORY_NOTES_RECENT_FOLDERS_2026-10-17.md).

## 로그인 선택 팝업·좌우 카드 — 2026-10-17

상단 짧은 로그인 버튼 오른쪽 정렬→둥근 Google 아이콘 선택 팝업. 플랜/AI 횟수 같은 너비 카드 한 줄 배치, 이름 미정 플랜 등록/권한 추가 없음. DEV 휴대폰 비율·320dp 큰 글자·팝업/뒤로가기 확인, Fast Refresh만 사용(설치/배포0건). TypeScript/관련3 suites/20 PASS. 실제 상태 연결과3/4번은 남음. [수정/근거](VERORY_PROFILE_PROVIDER_CARDS_2026-10-17.md).

## 간결한 프로필 UI — 2026-10-16

상단 로그인 버튼↔SDK 닉네임/이메일, 아래 구독 상태·AI 횟수·구독하기로 정리. 상시 설명 제거·로그아웃은 설정으로 이동. 기존 흰/회색/검정 테마 사용. 구독/횟수 실제 미연결은 확인 전/— 표시, 구독 버튼은 월12,900원/총33회 안내만 열며 결제 비활성. DEV 실제 익명/합성 로그인 후 화면·320dp 큰 글자/설정/안내 왕복 확인, 표시 이름 네이티브 로컬 DEV 빌드·업데이트 PASS. TypeScript/전체158 suites/1780 PASS/2 skips/0fail. 실계정·실결제·Flip5·Play·운영 변경0건,3/4번과 묶음 검증은 남음. [변경·검증·미실행 범위](VERORY_PROFILE_COMPACT_UI_2026-10-16.md).

## 프로필·Google 로그인 구조 — 2026-10-16

하단 설정→프로필, 우상단 톱니바퀴→설정, 로그인 전 설정 접근·뒤로가기 구현. 내부 빌드 일반 진입은 백업 준비를 반복하지 않고 기존 SDK 계정/게스트의 로컬 소유 세션을 연다. 첫 계정 자동 guest 연결 금지, 기존 계정 자료 재열기·취소·계정 전환·예전 로그아웃 확인창 보호. DEV 실제 화면/재시작/320dp 큰 글자 확인, TypeScript/전체158 suites/1776 PASS/2 skips/0 fail. Expo Doctor18/21: 온라인 확인2개 제한+기존 native 동기화 경고1개. 새 APK/AAB·Flip5 조작·배포0건. 3/4번(AI 횟수/구독 연결) 개발 후 묶음 검증하며 이전 v35후보1200cb7c는 이 변경을 포함하지 않는다. [구현·실제/합성 검증·한계](VERORY_PROFILE_LOGIN_2026-10-16.md).

## 일반4탭 기능·사용성 실제 DEV 검증 — 2026-10-16

예시 노트2/답변3, 실제 네이티브 읽기1·말하기1 저장·재시작·저장 오디오 재생·출처 왕복·조회 재시도 확인. 작은 화면/큰 글자 버튼 넘침·목록 잘림·저장 성공 후 조회 실패 안내·이동 문구 수정. 전체156 suites/1762 PASS/2 skips. v35 묶음 후보1200cb7c 로컬 서명 검증(이전731b0dba 보존), Play 업로드·기기 조작0건. Flip5 실자료4탭 확인은 묶음 출시 후 남음. [실제 결과·후보·한계](VERORY_FOUR_TABS_FLOW_QA_2026-10-16.md).

## 빠른 로컬 개발 환경 실제 검증 — 2026-10-16

별도 com.justspeak.app.dev / devLocal + localhost Metro 구성, 에뮬레이터 4탭 및 무설치 문구 반영 6.24초 관찰/원복 PASS. 재실행 1.89초(빌드·설치 생략), 전체155 suites/1753 PASS/2 skips, 개발 AAB 생성 거절 확인. Flip5 자료·Play 제공 버전·v35 승인 대기는 유지. [실행 경로와 근거](VERORY_FAST_LOCAL_DEVELOPMENT_2026-10-16.md).

## 복원 자료 유지 일반4탭 구현 및 v35 승인 대기 — 2026-10-16

v34는 실제 내부 제공·Play 설치와 답변노트/녹음 재생 사용자 확인 완료. 이어 같은 소유 세션의 일반4탭·기존 노트 로컬 연습·단어장/설정 복귀 구현, TypeScript/154 suites/1747 PASS/2 intentional skips 및 signed AAB35(SHA731b0dba) 완료. AI·과금·수집 미연결. 빈 release15만 생성; v35 업로드는 자동 승인 검토가 거절해 명시 출시 승인 대기, 현재 제공34/기기4탭 미확인. 기존 데이터·코드 변경 보존. [최신 구현/후보/차단 근거](VERORY_FOUR_TABS_RETURN_2026-10-16.md).

## Approved same-signer backup update and confirmed product decision - 2026-10-14

Runtime9b unchanged. User-approved Flip5 install-r once Success; installed32/transfer-preview, fac signer matched actual previous APK, original firstInstallTime preserved. Launcher ok/process alive; PNG invalid and public labels unconfirmed, no guessed tap/auth/metadata/backup. Device/UI collection stopped for user direct confirmation/input. Prior v29 user-connected Firebase history does not establish current SDK or a newly chosen account. MonthlyKRW12900/free first=first-month3/later monthly3/paid total33 includingfree now commercially approved; Console entries/access still unconfirmed, no activation/newrights/server change. [Exact handoff and next Console draft IDs](VERORY_APPROVED_BACKUP_UPDATE_HANDOFF_2026-10-14.md).

## Single-Flip5 restore alternative and subscription release gates - 2026-10-13

Runtime9b4e49f unchanged; integrated tests/docs c999b63, reinforced publication assertion eedf39b. Real transfer controller + Java cipher/archive/stage + two synthetic SQLite namespaces retain originals and target guest with source access blocked, interrupted publish/full DB reopen/resume and same-open receipt replay. Successful nonempty owner cannot reopen dedicated restore workspace; service-level cold receipt replay is separate. Full149 suites/1718 PASS/2 skips, with Node process-abort retries explicitly preserved; reinforced harness7 PASS and TypeScript PASS. Mock/live readiness and forged paid canary/restart remain closed, no double debit/dispatch. Current APK6a9daacb/AABe7aa3a75 runtime9b remain the only candidate. Flip5 only/Fold8 excluded/no other-phone prerequisite. No new install/auth/personal copy/payment/paidAI/remote/LIVE. Actual Play personal restore/Publisher/RTDN/SDK/SAF/fsync/UI gates remain; keep original Debug. [Evidence and caveats](VERORY_SINGLE_PHONE_READINESS_2026-10-13.md), [current candidate](../artifacts/verification-20261013/single-phone/current-preparation.json), [morning first3](VERORY_MORNING_FIRST_THREE_2026-10-14.md), [full guide](VERORY_USER_ACTION_GUIDE_0530KST_2026-10-14.md).


## Transfer failure review hardening - 2026-10-13

Source9b4e49f: three independently identified P2 concerns fixed; cached identity around forced transfer token, authorized-Google UI with separate first-Firebase-account influence consent/no new-grant fallback, bounded owner-local generated scratch cleanup and atomic audio publication. Four-tab bounds/navigation/keyboard regression added; account reselection clears old counts. Canonical149 suites/1715 PASS/2 skips/0fail, TypeScript and both builds PASS. Debug6a9daacb matches fac signer/prior requested permissions; unsigned AABe7aa3a75 private32 preview. No auth/grant/userbackup/restore/device/payment/paidAI/remote operations. Actual SDK/SAF/kill/fsync/fold and Play/purchase gates remain. [Final proof](VERORY_TRANSFER_FAILURE_HARDENING_2026-10-13.md), [full05:30 guide](VERORY_USER_ACTION_GUIDE_0530KST_2026-10-14.md).

## Isolated backup/restore workspace implementation - 2026-10-13

Source7d579fc: explicit inert Debug/internal-only entry bypasses Main/Commerce/Gateway; separate auth/local-metadata/owner-binding/transfer consent, identity-only revocation, empty-target restore and shared canonical audio proof. All147 repository suites covered/1693 PASS/2 skips/0fail; TypeScript, signed Debug and unsigned internal Play builds PASS. APK2cc409ae matches existing fac signer and requested permissions; AAB3cd5d788 unsigned, preview32 not Console-confirmed. No new device install/auth/userbackup/restore/payment/paidAI/push/publish/LIVE change. Actual Firebase/picker/fold/Play restore/purchase remain parked; fresh Google-only dedicated-route auth missing. [Implementation and exact proof](VERORY_ISOLATED_TRANSFER_IMPLEMENTATION_2026-10-13.md), [05:30 KST operator guide](VERORY_USER_ACTION_GUIDE_0530KST_2026-10-14.md).

## Backup/restore approval plan only — 2026-10-13

No device/data/auth/build execution. Existing backup code requires verified SDK owner and token refresh; normal entry auto-connects canary Gateway and transfer audio reader still lacks proven alias normalization. Proposed original-retaining local encrypted backup/reopen/hash verification first, user-only password/location and explicit auth/binding/temp-file scope; independent Play restore gate and encrypted offline copy next; Debug removal/Play transition requires separate final destructive consent. Publishedv24 lacks restore module; unsigned dd11399 is not new approved Play delivery. [Concrete plan and blockers](VERORY_BACKUP_RESTORE_APPROVAL_PLAN_2026-10-13.md).

## Flip5 reference normalization verified — 2026-10-13

Source5437d24/runtime3a417ee: full143/1671 PASS/2 skips/0 FAIL; typecheck/Debug build PASS. One approved identical-signer/permissions update and one aggregate succeeded, installed APK hashd87e9a04… confirmed. Previous note7/submission7/SQLwordbook18/folder30/sum9850755/max2185178 unchanged. References21 now all confirmed, missing0/unsafe0/all12 reason bins0, sum6151975/max1758587bytes: within audio8MiB/12MiB/1024 caps. No raw paths/content/voice/registry/auth/backup/restore/remote changes; audio-cap proof is not full restore/preservation proof. [Actual verification](VERORY_FLIP5_REFERENCE_UPDATE_2026-10-13.md).

## Source-only reference policy investigation — 2026-10-13

Source3a417ee: reproduced old21-unsafe/30-physical fixture via asymmetric alias processing; normalized only current Context bases with canonical identity proof and unchanged roots/UID/link checks. Added12 pathless numeric reason bins; actual21 cause remains unknown, registry remains excluded, 30vs21 is not data-loss proof. Related5/36 PASS, Java6+9, TypeScript/native compile PASS. No device/APK/aggregate/auth/data/remote operations. [Investigation and minimal next boundary](VERORY_REFERENCE_POLICY_INVESTIGATION_2026-10-13.md).

## Corrected Flip5 metadata update and aggregate — 2026-10-13

Source8abcf66: full143 suites/1669 PASS/2 skips/0 FAIL; typecheck and signed Debug build PASS. One approved same-signer/same-permissions update and one aggregate completed; installed public APK hash13880ecf… exactly matches fix, v32/UID/first-install continuity verified. Actual note7/submission7/SQLwordbook18; allowed recording-folder files30, sum9850755bytes, max2185178bytes. All21 references unsafe, so actual reference bytes/transfer fit remain unknown; reference0 is not empty audio. No retry/normal app/auth/backup/playback/remote changes. [Evidence and limits](VERORY_FLIP5_DIAGNOSTIC_UPDATE_2026-10-13.md).

## Source-only aggregate diagnostics — 2026-10-13

Source `13cdeaa` on separate `codex/offline-metadata-diagnostics`: confirmed Android raw BEGIN→EXCLUSIVE mismatch with OPEN_READONLY/query_only; repaired with API35+ read-only DEFERRED API and no fallback. Actual Flip5 cause remains unverified. Closed type/stage/code envelope excludes paths/messages/stacks/causes; failed inspection stops retry and normal continuation. Related5 suites/34 PASS, Java diagnostics2/stat9, TypeScript/native compile PASS. No new APK/device/auth/user-data/registry operation; LIVE/release2/5 unchanged. [Investigation and prerequisites](VERORY_METADATA_SAFE_DIAGNOSTICS_2026-10-13.md).

## Flip5 offline metadata APK update — 2026-10-13

Explicit11:05UTC approval accepted missing pre-install aggregates. Same-signer/same-permissions v31→v32 `install -r` SUCCESS; unchanged appId/first-install time. Cold offline screen and one inspect tap verified; generic metadata-unavailable returned, so real counts/total/max/cap-fit remain unknown. No retry/normal app/auth/cache helper/backup/playback/delete/remote changes. Package evidence is not full data-preservation proof. [Report](VERORY_OFFLINE_LEARNING_METADATA_2026-10-13.md).

## Offline numeric preview before account restore — 2026-10-13

Debug-only source `5ac80cd`, test-path follow-up `6b6357a`: cold entry defers normal app/auth/registry imports until explicit continuation. Numeric bridge uses fixed existing DB8 readonly SQL and audio lstat/list, distinguishes missing/unsafe/permission failure, and disables default corruption deletion. All142 listed suites /1661 PASS /2 intentional skips /0 FAIL after updating three existing source assertion paths; TypeScript, native policy9, same-signer Debug APK and Release opt-in guard PASS. No device calls or installation; real counts/cap fit and revised installation approval pending. Three synthetic HTML layouts; screenshot browser runtime unavailable. Release2/5 and LIVE unchanged. [Report](VERORY_OFFLINE_LEARNING_METADATA_2026-10-13.md).

## Streamed authenticated backup and memory attribution — 2026-10-13

Source `dd113997db3decb4127e0e6f099176758ce53b82` replaces Native Base64/full-file buffers with VRYTR2 streaming GCM and binary raw audio. Header/index/length/final authenticated, final+EOF before using private noBackup quarantine. Bounded JSON and offset descriptors remain; streamed hashes before atomic audio publication and content/inode checkpoint recovery preserve original SQL preflight and row+receipt commit. Shared submit helper resolves reviewed native teardown executor rejection. Related24, full140 suites/1651 PASS/2 skips, TypeScript, native18+legacy9/7, Debug/unsigned internal builds PASS. Own JVM heap96MiB tests pass 4MiBJSON plus1/12MiB/1024assets; retained delta7.1-7.4MiB versus legacy41-43MiB, not ART/RSS or an appwide64KiB claim. Host native state remains held during real scoped SQL commit; Jest/runtime/SQLite-native boundaries are explicit. Input caps unchanged; actual user-data transfer forbidden pending real QA and authorization. Previous local-transfer branch and v1 artifacts preserved; release2/5 unchanged. [Report and evidence](VERORY_STREAMING_LEARNING_TRANSFER_2026-10-13.md).

## Shared archive codec, synchronized export and backup-only recovery — 2026-10-13

Source `04258176d5eaa958be8bf75864d75cfc9821668e` extracts the actual Android archive create/open/audio validation into a shared Java codec with audio/m4a support. Native ownership/no-follow containment checks stay in Android; open has no source reader. SAF output uses wt/flush/fd.sync/close before success. Production cipher/codec/staging plus scoped SQLite integration restores backup B with original reads/DB ENOENT and zero attempts, closes/reopens both learning DB and registry, suppresses duplicate restore, denies other account/corrupted bytes, and resumes publication/SQL interruption. New3 integrations and related21 PASS; full140 suites/1648 PASS/2 skips; TypeScript PASS. Host SDK/SAF/Android Os/directory-fsync adapters are synthetic, so no actual Android cold-start/durability/playback claim. Whole-buffer memory boundary observed502.62MiB local JVM;12MiB cap remains temporary, actual-user sizes/phone memory unverified. Prior5d source/builds superseded and preserved; LIVE/release gate2/5 unchanged. [Evidence and remaining gates](VERORY_BACKUP_ONLY_RECOVERY_2026-10-13.md).

## Same-account local learning transfer — 2026-10-13

Source `5d0201484d52287c704aa2106eb1f85710b4919d` adds a 16-table logical archive with AES-GCM, encrypted owner metadata, explicit auth/rights exclusions, forced identity checks and generation guards. A single-phone verification compares reopened backup rows and original audio hashes without writing records. Restore SQL preflight rolls back before native file staging; rows and strictly checked receipt commit together in DB8, while the no-backup registry schema remains unchanged. Native generated destinations are reserved before atomic publication and checked for content/inode on resumption. Imported record/completion/audio identities are fresh. Completed split validation:139 suites/1645 PASS/2 skips, Java cipher9/stage7, Debug and unsigned internal builds PASS. Actual SAF/fsync/playback/data-migration QA and new Play publication remain unapproved/unverified. [Scope, limits, evidence and authorization boundary](VERORY_LOCAL_LEARNING_TRANSFER_2026-10-13.md).

## Internal Play canary and guest AI boundary — 2026-10-12

Client/build source `e8922724baa6fc1c4f31ec099c216f7ff8c63aea` introduces a separate native internalPlayRelease opt-in and existing strict Play account-proof flow; revoked/invalid credentials are not reset. Native canary build markers block AI even when auth/vault resources are absent, across all session states. General app guest MOCK behavior remains verified. Existing DPAPI wrapper gains typed internal task/version/config options and retains fingerprint/redaction/environment restoration. Its process tests use an isolated credential-conversion mock, never real key/DPAPI files. Final offline 137 suites/1627 PASS/2 skips/0 FAIL and TypeScript PASS; server/deploy files unchanged. Unsigned preview32 is unconfirmed against Console, no signing/upload/install/deploy/data movement. [Details](VERORY_INTERNAL_PLAY_CANARY_PREPARATION_2026-10-12.md).

## Account UI / synthetic subscription regression v31 — 2026-10-11

Release gate remains **2/5 (actual server connection deferred until tomorrow)**. Independent stage3 mock and stage4 UI work completed at source `d016d0fb0446f471f14c8ddaf11e88a0e3fa863a`: bounded 16/24px account state/form gutters, readable loading/error and Back/keyboard/tap handling, generation-owned subscription operations fixing stalled-A/late-A corruption of B. Debug v31/dev.ui.1 same-signer APK built; existing Google/local ownership and AI-free practice preserved. Typecheck PASS; full offline 131 suites /1594 PASS /2 intentional skips /0 FAIL; Android build and 96-file Gateway package/hash/runtime PASS; offline Expo dependency check PASS. Six clearly labeled synthetic before/after PNGs exist locally; Library prepared helper failed before preparation (API unavailable), so Library save is blocked and no direct fallback was attempted. Authenticated Flip5 preservation/font-scale evidence and exact remaining native/Play/ADC gates are recorded in [the report](VERORY_BEDTIME_UI_SUBSCRIPTION_V31_2026-10-11.md) and [sanitized summary](../artifacts/verification-20261011/bedtime-ui-subscription-v31-summary.json). No actual auth/payment/paid AI/private upload/reset/push/Play/LIVE change.

## Existing-server limited account integration candidate — 2026-10-11

Current **2/5**. User approved evaluation and local implementation of the existing-server option; no new paid staging or operational activation approved. Candidate source `164f1f5ea59ddd6843ebd855601ec4be158447b7` adds explicit opt-in, actual Render service ID validation, SDK-verified account/install hash allowlists (max2 each), isolated canary session/consent/free allowance databases, concurrency1/minute12/headroom1; operating install credentials are read-only and never rotated. Default app endpoint remains absent and checkout off. Typecheck PASS; full offline 129 suites / 1572 PASS / 2 intentional skips / 0 FAIL. Source-pinned 96-file package `58b583e30f76065059066f2ef27ec29b25446243109a877497d186922dfb0844` and Node24/SQLite/hash check PASS. LIVE baseline comparison in server/contracts/deploy/build spans30 files (+2006/-17), not just flags; models/prompts/Integrity/security limits unchanged. No push/merge/LIVE settings/deploy/resource/key/payment/paid AI/private upload/device changes. Actual ADC path, strict existing Play proof, host capacity/current runtime and approved test state retention/deploy scope remain blockers. No disk snapshots, record reset, backup copies or retention changes. [Reviewable cost/isolation/rollback/activation guide](VERORY_EXISTING_GATEWAY_CANARY_APPROVAL_2026-10-11.md); [sanitized evidence](../artifacts/verification-20261011/existing-gateway-canary-summary.json). Prior staging proposal remains an optional fallback; current priority is this existing-server candidate.

## Existing-server limited account integration candidate — 2026-10-11

Current **2/5**. User approved evaluating and locally implementing the existing-server option; no new paid staging or operational activation approved. Candidate source `164f1f5ea59ddd6843ebd855601ec4be158447b7` adds explicit opt-in, actual Render service ID validation, SDK-verified account/install hash allowlists (max2 each), separate canary session/consent/free allowance databases, concurrency1/minute12/headroom1; operating install credentials are read-only and never rotated. Default app endpoint remains absent and checkout off. Typecheck PASS; full offline 129 suites / 1572 PASS / 2 intentional skips / 0 FAIL. Source-pinned 96-file package `58b583e30f76065059066f2ef27ec29b25446243109a877497d186922dfb0844` and Node24/SQLite/hash check PASS. LIVE baseline comparison in server/contracts/deploy/build spans30 files (+2006/-17), not just flags; models/prompts/Integrity/security limits unchanged. No push/merge/LIVE settings/deploy/resource/key/payment/paid AI/private upload/device changes. Actual ADC path, strict existing Play proof, host capacity/current runtime and approved test state retention/deploy scope remain blockers. No disk snapshots, record reset, backup copies or retention changes. [Reviewable cost/isolation/rollback/activation guide](VERORY_EXISTING_GATEWAY_CANARY_APPROVAL_2026-10-11.md); [sanitized evidence](../artifacts/verification-20261011/existing-gateway-canary-summary.json). Prior staging proposal remains an optional fallback; current priority is this existing-server candidate.

## Staging free-only runtime candidate — 2026-10-11

Current 2/5, actual staging still unconnected. Missing consent/allowance runtime mount is resolved by `d2e46397ac6b8f0811c3778ac177a66bc49ca943`: separate `runAccountStaging.js`, strict explicit opt-in and fixed isolated paths; verified account/service/free3 composition; no AI/collection/admin/RTDN/Publisher/results/purge. Typecheck PASS; full offline 127 suites/1562 PASS/2 intentional skips/0 fail. Source-pinned package `d44d433da61c84502dbe97f9dd72f7736b8dcb0410652a31c37d6e83e1a05e72` PASS. LIVE entrypoint unchanged, no key/config transfer/resource/push/deploy/device change. Linux host startup/ACL/ADC/real Integrity remain unverified; approved existing Firebase verifier and separate Integrity secret supply paths remain unknown. Android google-services.json is not either server credential. [Updated source/start/config/cost/credential approval guide](VERORY_FREE_ONLY_STAGING_APPROVAL_2026-10-11.md); [sanitized evidence](../artifacts/verification-20261011/staging-free-only-runtime-summary.json).

## Five-stage release gate; staging approval proposal — 2026-10-11

Current 2/5: local account/server/allowance verification complete, actual staging connection preparation. Stage1 Google/local records complete on Flip5 v30; stage3 actual test purchase/restore/renewal/expiry, stage4 final UI including horizontal spacing, stage5 final Play-install integration/private-test transition remain. Parent's approved workspace inventory at 12:00 UTC returned only LIVE in that workspace; repeated workspace-selection approval is resolved, other workspaces unconfirmed. Proposed separate 512MB Starter-class service+1GB disk is US$7.25/month base estimate, not approved/created. Existing verifier ADC path and strict approved Play install remain unknown. Current source still requires a reviewed staging-only mount/final SHA before deployment. [Exact cost/config/auth/source proposal and completion gates](VERORY_FREE_ONLY_STAGING_APPROVAL_2026-10-11.md).

## Explicit local server account connection — 2026-10-11

Implementation `1fce6c3`: verified account exchange, separate service consent, durable free-only allowance and optional server-verified paid composition; explicit staging origin and memory-only install proof preserve LIVE credentials. Automatic local account ownership and AI-free practice remain intact. Typecheck PASS; final offline 126 suites / 1555 PASS / 2 intentional skips / 0 fail; Gateway package PASS. No endpoint supplied to app, checkout off, no deployment/actual purchase/paid AI. Actual connection awaits an approved non-LIVE staging target/ADC path, approved strict Play install and relevant product/storage decisions. Workspace selection is resolved; its parent-read inventory returned only LIVE, while other workspaces/settings remain unconfirmed. Flip5 remains previous v30. [Implementation/evidence](VERORY_ACCOUNT_SERVER_CONNECTION_2026-10-11.md); [precise administrator guide](VERORY_ACCOUNT_SERVER_CONNECTION_GUIDE_2026-10-11.md).

## Automatic local account entry v30 — 2026-10-11

Owner removed the guest connection wizard. First verified account atomically receives only this installation’s unbound guest profile; later accounts and relogins remain isolated. Cancellation/unverified identities cannot claim, SDK switches invalidate pending writes, and storage failures expose retry. Implementation c432f56; native v30/dev.auth.5 same-signer update and authenticated cold restart preserve 7 visible note cards/6 vocabulary rows without relogin or reconnect. Typecheck, full offline 124 suites/1538 PASS/2 skips/0 fail and Android build PASS. Historical zero-padding modal is explicitly synthetic and saved to Library; real email-containing screen not saved. Spacing remains a separate follow-up; service/legal consent and all release/commerce/security boundaries remain unchanged. No LIVE/Play/push/payment/private upload/deletion. [Exact flow, evidence and remaining boundaries](VERORY_AUTOMATIC_LOCAL_ACCOUNT_V30_2026-10-11.md).

## User-provided Google config and official Flip5 v28 login handoff — 2026-10-11

Validated the exact user-provided updated Android config for verory/project14422954741/package/appID, existing Web OAuth and original Debug signature mapping; original preserved and build copy kept outside Git. No provider403 retry or new key/client/grant/permissions. Google-ready Debug v28 / dev.auth.3 same-signer update, native version/cold startup/four tabs/public Google-enabled UI PASS; 7 notes and 6 visible vocabulary rows preserved. Official Android CredentialSelectorActivity opened; account selection/identifiers/passwords/selector captures were not automated or collected. Human directly chooses their account next; actual Firebase success and staging server authority remain unconfirmed/unconnected. Typecheck/full offline 124 suites/1526 PASS/2 skips/exit0 and Android build PASS. Commerce/LIVE/Play/push/paid AI/private upload/deletion unchanged. [Exact evidence and one-step secure handoff](VERORY_GOOGLE_READY_V28_2026-10-11.md).

## Owner-approved Debug auth/vault activation and Flip5 v27 — 2026-10-11

Existing Firebase Android app Debug SHA-1/SHA-256 registrations succeeded; existing client config was validated outside Git. Explicit Debug-only auth/vault opt-in, strict native gates and Release rejection are implemented at `164db3a`. Google stays disabled because the matched SDK config has no existing Web client; prior provider reads were service HTTP403 and were not retried or bypassed. Provider enablement and real auth success remain unconfirmed. Final v27 same-signer update/cold launch/public forms/native version PASS; 7 notes and 6 visible vocabulary rows preserved; dedicated no-backup registry presence confirmed without content reads. Typecheck PASS; final complete offline Jest 124 suites/1526 PASS/2 skips/0 failures/exit0 (2 workers after two incomplete Windows native terminations); APK and Gateway packaging/runtime PASS. Latest online Expo doctor 19/21: existing non-CNG warning and 3 current patch mismatches, no dependency changes. No LIVE/Play/push/new OAuth/key/permission/payment/private upload/deletion. [Exact implementation, evidence and administrator handoff](VERORY_APPROVED_DEBUG_AUTH_2026-10-11.md).

## Email/Google lifecycle and non-beta service participation candidate — 2026-10-11

Implemented official SDK email signup, explicit verification mail, reload/forced-token verification refresh, reset, sign-in/out and UID-preserving Google credential linking. Unverified email is blocked before local guest ownership connection and by the server SDK verifier before account/service/billing/AI access. General account service acceptance is versioned in a separate owned SQLite file; no beta/research consent is auto-created, no free credits before acceptance, and Integrity/rate/daily/concurrency admission remains mandatory. Free local practice/NoPracticeAI and existing models/prompts are preserved.

Final typecheck PASS; whole offline Jest 123 suites / 1,517 PASS / 2 intentional online-only skips / 0 failures / exit 0. Android offline build and same-signer Flip5 v26 update PASS; native version `1.0.0-beta.5-dev.auth.1`, appId/firstInstallTime preserved, 7 notes and 6 visible vocabulary rows preserved, public login/signup/reset screens and cold relaunch captured. Expo dependencies match; doctor 20/21 with existing native/config sync warning. Actual Firebase signup/mail/Google success and authenticated consent screens are NOT device-verified: client config/provider/OAuth/signature/staging activation needs action-time owner approval. Gates remain disabled; no LIVE/Play/push/payment/private upload/deletion changes. [Implementation, verified evidence and exact approval handoff](VERORY_AUTH_LIFECYCLE_2026-10-11.md).

## Practice policy preserved; allowance scope correction — 2026-10-11

No production code change. Product allowance covers successful new-answer AI feedback; repeated reading/speaking remains local, free and non-AI. Prior wording including recall analysis in the 33-use product was withdrawn; unused legacy/generic branches are not product activation. Synthetic bound free/paid accounts at zero AI balance still complete 10 reads + 2 speaking with no fetch/auth/allowance calls, no extra debit and no analysis rows. Typecheck PASS; related 7 suites/73 PASS; full offline 122 suites/1496 PASS/2 online-only skips/0 failures. Existing successful-order renewal, expiry-extension and duplicate-RTDN protections verified. [Policy correction and evidence](VERORY_PRACTICE_POLICY_CHECK_2026-10-11.md).

## Account activation follow-up and preservation QA — 2026-10-11

Bound-account speaking allowance/preflight now replaces installation beta calls for signed-in scopes; server also rejects account headers on installation research/consent routes. Gates remain disabled. Latest standalone same-signer Flip5 v25 update, native version capture and cold relaunch PASS; 7 note cards and 6 visible vocabulary rows reconfirmed without exporting private content. Whole offline Jest: 121 suites / 1493 passed / 2 intentional online skips / 0 failed; typecheck and offline Android build PASS. Library save confirmed. Read-only Firebase/SA/RTDN inventory and exact current/unknown/missing activation matrix are recorded; provider reads returned 403 and were not retried. New account participation flow remains a launch blocker; no automatic consent or safety bypass. [Current activation matrix and evidence](VERORY_ACCOUNT_ACTIVATION_MATRIX_2026-10-11.md).

## VERORY account AI / billing lifecycle / Flip5 v25 candidate — 2026-10-11

Account-scoped HTTP dispatch now reserves once across ASR + final AI, retains encrypted owned results before durable receipts, and suppresses duplicate/uncertain redispatch. Optional authenticated RTDN handlers requery Publisher and confirm full voided orders without granting from notifications. Candidate free 3 / paid total 33 policy does not stack at first grant, upgrade or resubscribe. Native metadata displays the local development build 25 / dev.accounts.1. Same-signer adb update on Flip5 succeeded; installed first-install timestamp preserved, version/settings screenshots and cold relaunch verified. Private note/audio/vocabulary contents were not inspected; four tab taps checked process survival only. Full offline Jest 121 suites / 1489 passed / 2 online-only skips / 0 failed, plus paid HTTP-lifecycle composition suite 12 passed. Typecheck, APK and Gateway build passed; Expo doctor retains the known non-CNG 20/21 warning. Auth/commerce gates and production mounts remain off pending Firebase/Publisher/RTDN/encryption/retention/launch approvals. No push, Play publication, LIVE configuration/deploy, payment or paid AI. [Implementation, verification and activation requirements](VERORY_ACCOUNT_AI_RELEASE_CANDIDATE_2026-10-11.md).

## VERORY 버전·계정·구독 로컬 통합 — 2026-10-11

`AppBuildInfo` native 모듈로 실제 설치 versionName/code를 제공하고 설정/quality metadata에 적용했다. 기존 계정/vault/Play Billing 9.1.0 통합을 telemetry 코드 위에 재사용했다. 선택적 account billing HTTP handler는 기존 installation Integrity/rate/concurrency와 Firebase account 재검증·동기 fence를 유지한다. 별도 allowances.sqlite 후보 원장은 최초=첫월무료3, 이후기념일무료3, 유료총33, provider renewal evidence·reservation/receipt 멱등성을 구현한다. runGateway/AI dispatch 및 UI feature gate는 활성화하지 않았다. 전체 offline 118 suite/1451 PASS/2 skip/0 fail와 Kotlin compile PASS; Expo doctor non-CNG 경고 1개 및 새 후보 실기기 QA 미검증. [경로·후보 정책·출시 차단](VERORY_ACCOUNT_SUBSCRIPTION_INTEGRATION_2026-10-11.md).

## LIVE Gateway 계측 배포 완료 — 2026-10-11 13:14 KST

사용자 명시 승인으로 기존 Gateway를 검증된 source 2c7e5c9에 수동 고정 revision 배포했다. Render Deploy succeeded / Live, Linux Node 24.21.0 runtime 검사, LIVE mode 시작과 기존 readonly 원장 조회를 확인했다. 실제 artifact f8edcc...는 Windows 로컬 artifact의 git blob/LF 변환 manifest와 정확히 일치한다. 기존 source branch·mode/auth/limits·1 GB disk·Start Command 유지, 새 resource/key/paid AI test 없음. 최근 24시간 원장 0건(mixed_or_unknown), 비용 이벤트 검색은 비어 있어 실제 비용 시계열·지속 감시 활성화는 미확인이다. Play 내부 v24 게시 상태는 유지한다. [배포·운영 읽기·남은 단계](VERORY_INTERNAL_RELEASE_2026-10-11.md).

## Render 실제 읽기 검증 — 2026-10-11 12:38 KST

기존 로그인으로 Logs·Web Shell·실제 readonly 원장 COUNT 읽기에 성공했다. 원장은 최근 24시간 0건(mixed_or_unknown)이며 비용 0원이 아니다. 실제 Gateway는 ea92bd3 / test 환경 / LIVE mode, Node 24.21.0, 기존 1 GB disk다. 최근 7일 비용 이벤트 검색은 비어 있어 비용 freshness·감시 활성화는 미확인이다. 신규 계측 Gateway 교체안은 준비했으며 LIVE 단일 instance 중단 영향에 대한 별도 배포 승인을 기다린다. 최근 Play Integrity UNEVALUATED/PACKAGE_MISMATCH 거절도 관측됐다. [정확한 읽기 증거·배포안](VERORY_INTERNAL_RELEASE_2026-10-11.md).

## VERORY 그래프 검증과 내부 테스트 v24 게시 — 2026-10-11

기존 ai-cost-telemetry 그래프 변경을 보존해 시간별/누적 추정 비용, 호출·실패·재시도·이상 시각, 원화 환율 가정과 원장 관측 표시를 보완했다. 최종 타입 검사 및 관련 12 suite / 113 tests 통과. Play Console의 내부 트랙·최대 업로드 코드 23을 확인해 후보를 24 / 1.0.0-beta.5-play.12로 올렸다. 기존 서명으로 로컬 AAB를 빌드해 내부 트랙 v24 게시를 완료했고 콘솔의 내부 테스터 제공 상태를 확인했다. 허용 전체 84 suite / 861 PASS / 4 기존 실패 / 2 skip, 신규 assertion 실패 0이며 단일 native 종료 재검증 후 미해결 infrastructure failure 0이다. Gateway는 배포하지 않았고 운영 감시는 비활성이다. [AAB·artifact·게시 증거와 정확한 차단 단계](VERORY_INTERNAL_RELEASE_2026-10-11.md). 기존 gcloud Play 403 원인은 ACCESS_TOKEN_SCOPE_INSUFFICIENT. 콘솔은 기존 로그인으로 접근 가능하며 API scope 변경은 수행하지 않았다. Render Logs·실제 원장은 아직 읽지 못했으므로 감시 활성화가 아니다. [운영 점검 방법·그래프 한계](VERORY_AI_CALL_MONITOR_2026-10-11.md).


## VERORY AI 호출 로컬 관측 2026-10-11

정상 제출 live의 가명 비용 이벤트를 읽는 offline 숫자 집계·비공개 HTML 보고서를 추가했다. 정상 2전송, 단계별 자동 재시도 2/실행별 4와 수동 invocation을 구분하고, 종료 unknown·mock 혼합·시간/연결 누락·상충·원장 모드 미확인을 정상/확정 비용으로 바꾸지 않는다. 자동차단·새 공개 endpoint·개인 원문/음성 수집·보존 변경 없음. 타입 검사와 관련 11개 스위트 142개 통과. 안전한 전체 회귀 83개 스위트에서 848개 통과·4개 기존 실패·2개 스킵이며 실행 범위의 신규 실패는 0이다. 인증·개인 오디오 조회 스위트 6개는 제외했다. 현재 운영 Render Logs와 Play 내부 트랙 연결은 GUI MXC 오류 및 기존 Play API HTTP 403으로 미확인이고 게시 완료가 아니다. [범위·정확한 읽기 경로·반복 명령·출시 제약](VERORY_AI_CALL_MONITOR_2026-10-11.md).


## VERORY 비용 계측 후속 수정·검증 2026-10-11

2026-10-11 후속 검토에서 과거 ASR 길이 출처 오인과 혼합 모드 분모 오염을 수정했다. 새 비용 이벤트는 telemetryVersion=2이며 공급사 duration 사용량은 명시적 provider_usage 출처와 duration 타입까지 확인한다. 집계는 live/mock/unknown별 시도·영수증·사용량과 요청 행을 분리하며 모드 누락·충돌을 추정하지 않는다. 타입 검사, 관련 9개 스위트 126개 통과. 인증 파일·과거 개인 오디오를 자동 조회하는 벤치마크 6개 스위트를 제외한 전체는 81개 스위트에서 832개 통과·4개 기존 실패·2개 스킵이다. 기존 ea79d1b9 worktree에서 접근 제한을 건드리지 않는 실패 2개 스위트의 4개 이름·원인을 재현했고 실행 범위 신규 실패는 0이다. 이전 전체 11개 실패 중 나머지 7개는 이번에 재실행하지 않았다. 유료 호출·설치·커밋·push·병합·배포 없음. [변경 근거·실행 범위·검증 기록](VERORY_REQUEST_AI_COST_TELEMETRY_2026-10-09.md).

## VERORY 요청별 AI 비용 계측 최종 검토 2026-10-10

정상 제출은 기존 submissionId에 진단 전용 costTrace를 연결한다. 서버는 소유자/제출/실행/단계/시도 ID의 가명 해시를 기록한다. 집계는 중복·역순에 독립적이며 상충 종료는 unknown/conflicted_units, 누락 값·확인된 값 없는 부분합은 null이다. observedSuccessReceipts는 관측치이며 차감 권한은 기존 성공 원장에 있다. 정상 HTTP 오류 본문은 원래 취소 경로를 유지한다. 캐시·추론은 입력/출력에 중복 합산하지 않는다. 새 DB·외부 수집기·보존 정책, 기존 성공 원장·재시도·차감 변경은 없다. [이벤트 계약·최종 검증·diff](VERORY_REQUEST_AI_COST_TELEMETRY_2026-10-09.md).

## P5-MVP-09E-A accepted foundation (2026-10-01)

The product owner reported real Play v22 (`play.10`) acceptance for existing notes/audio, discovery diversity, restart restoration, answered-family exclusion and exact original-note access. Frozen 09D base `d647e041`; discovery `972fb885`; final source `777c0ef8`. Focused final verification: 15 suites / 110 passed. Earlier full verification: 880 passed / 2 skipped / 11 baseline-reproduced failures; no final full rerun or CI checks. This is scoped acceptance, not exhaustive QA. No tag or merge. [Evidence and limits](P5_DISCOVERY_REVIEW_FOUNDATION.md).

09C quality improvement consent is optional and defaults OFF; AI processing confirmation is a separate gate. Repeated practice is local and requests no ASR, AnswerGeneration or PracticeAnalysis. Optional quality signals can emit nonblocking events. Earlier descriptions of mandatory quality collection and Practice AI below are historical.

## P5-MVP-09D-I transcript preview와 dominant coaching (2026-09-30)

Speaking-hosted modal은 `PREVIEW → COACHING → COMPLETE` phase를 명시적으로 구분한다. 신규 row의 기존 `feedback_reveal_started_at=NULL`을 PREVIEW로 사용하고 `피드백 시작` 성공 시에만 started timestamp를 기록한다. 따라서 preview의 열람·background·process death는 progress 0이나 첫 card 열람으로 취급되지 않으며, 재시작은 preview 또는 저장된 coaching index를 정확히 복원한다. schema는 8로 유지하고 추가 AI 호출이나 Answer Note 우회는 없다.

AnswerGeneration은 atomic correction 전에 단 하나의 dominant task-fulfillment/communication/story-balance 문제가 있는지 판단한다. 있으면 첫 `core_diagnosis`로, 없으면 overall filler 없이 source correction으로 시작한다. opening은 가장 큰 문제를 설명하고 wrap-up은 다음 시도의 실행 계획을 제공하며 verbatim 중복하지 않는다. 새 revision/hash는 `p5-09d-i-ae62f22` / `ae62f22f37b012915f6c32f3f6625a89d5462c9c678087ddeff130a02594c79c`다. 모델, repertoire, fact safety, Quality Signal은 변경하지 않았다.

## P5-MVP-09D-H 앵커 피드백과 우선순위 (2026-09-30)

`feedbackRevealAnchors.ts`는 source match와 semantic category를 독립적으로 해석해 네 anchor mode를 결정하고, presentation에서만 overall → transcript-offset source cards → safe fallback → wrap-up 순으로 배열한다. `TranscriptStage`는 React Native `onTextLayout` line bounds를 source span에 대응시켜 highlight 아래 12dp 간격으로 card top을 계산한다. source와 card가 modal viewport에 함께 들어오지 않을 때만 내부 ScrollView를 이동하며, actual measurement 전에는 기존 보수적 character estimate만 fallback으로 사용한다. `FloatingCoachingCard`는 neutral category pill, English recommendation, Korean explanation, compact progress의 위계를 사용하며 source match가 있을 때 원문을 복제하지 않는다.

AnswerGeneration prompt는 feedback slot을 attention budget으로 정의하고 question fit/core contradiction, meaning clarity, important unnatural spoken English, material story flow, minor polish 순서를 명시한다. 작은 intensifier나 이미 자연스러운 문장의 미세 개선은 더 큰 문제가 남아 있을 때 선택하지 않으며, 목표 개수를 채우지 않는다. revision/hash는 `p5-09d-h-9072212` / `9072212331a0c7425fac9f6add846fa17446299f5ffa267ca00e7f089c2de6c3`다. 저장 schema, Speaking-hosted routing, Quality Signal, repertoire/fact rules, 모델은 변경하지 않았다.

검증은 TypeScript, focused 10개 스위트 97개 테스트, 전체 77개 스위트 844개 통과(2개 스킵), diff 검사, signed Play AAB를 포함한다. sanitized emulator fixture에서 opening/source/fallback/wrap-up anchor, Previous 복원, 큰 글꼴, 320dp compact footer와 bottom-nav safe region을 확인했다. 후보는 `com.justspeak.app` versionCode 20 / `1.0.0-beta.5-play.8`이며 schema 8과 기존 데이터를 변경하지 않는다. 외부 AI 호출, Render 배포, Play 게시는 수행하지 않는다.

## P5-MVP-09D 원자 피드백 reveal (2026-09-28)

`atomicFeedback.ts`는 저장된 AnswerGeneration schema 1.1을 바꾸지 않고 일반 카드는 한 항목, corrections 배열은 원소별 한 항목으로 펼친다. 최대 10개를 importance와 원래 순서로 결정론적으로 고르며 병합하지 않는다. source quote는 exact 후 NFKC/case/whitespace/punctuation-safe match를 시도하고 오직 유일한 span만 반환한다. 실패·중복은 highlight 없음으로 처리하며 서버 결과 validation이나 retry 조건이 아니다.

DB v8 `feedback_reveal_state`는 새 submitted answer의 started/progress/completed를 별도로 저장한다. 학습 기록 transaction이 신규 row를 incomplete로 만들고, v7→v8 migration은 이미 존재하는 모든 row를 completed로 backfill한다. `FeedbackRevealGate`는 새 결과에서 transcript→모든 atomic item→`연습 대본 보기`를 강제하되 back/navigation 이탈은 허용하고 완료로 간주하지 않는다. 완료 또는 legacy row는 기존 Answer Note를 바로 렌더링한다.

`FeedbackSignal`은 저장 전 두 reaction, thumbs-down 임시 modal, 저장 후 compact locked summary, 명시적 edit/cancel 상태를 사용한다. 기존 `saveQualitySignal`의 한 행 upsert와 09C consent/server contract는 변경하지 않았다. confirmation animation은 local save promise 성공 뒤 한 번만 실행하고 hydration에서 replay하지 않으며 reduced motion을 따른다. 자세한 계약은 [P5_FEEDBACK_REVEAL_EXPERIENCE.md](P5_FEEDBACK_REVEAL_EXPERIENCE.md)에 기록한다.

## P5 Play zero-input authorization (2026-09-28)

`PlayIntegrityModule`은 앱 설치별 무작위 `jmi_` 식별자를 앱 전용 SharedPreferences에 보존하고, Gateway가 발급한 256-bit nonce로 classic Play Integrity token을 요청한다. 클라이언트의 `playAccessService`는 로컬 bearer가 없을 때 challenge와 verify 두 요청을 한 번만 실행하고, 성공한 `jmb_` credential을 기존 Keystore AES-GCM 저장소에 넣는다. `GatewayTransport`의 모든 AI/베타 API는 같은 credential 경계를 사용한다.

Gateway는 Google 서비스 계정 JWT로 `playintegrity` OAuth scope를 얻고 `decodeIntegrityToken`을 호출한다. 서버 정책은 nonce/요청 package/freshness, `PLAY_RECOGNIZED`, verdict package, Play App Signing certificate digest, `versionCode >= 15`, `LICENSED`를 검사한다. challenge는 5분·1회성이고 nonce/install ID는 해시만 저장한다. install session은 폐기·만료 가능하며 재검증 시 token만 회전하고 quota와 참여 상태는 유지한다. 폐기된 install은 자동 재발급하지 않는다. `/activate`는 제거하지 않았지만 정상 Play 경로에서 호출하지 않는다.

09B-A 당시 첫 AI 고지/참여 흐름은 역사 기록이다. 현재 09C에서는 AI 처리 확인과 선택적 품질 개선 동의를 분리하며 품질 동의 기본값은 OFF다. 일반 권한 실패 문구는 초대 링크/코드를 언급하지 않는다. 자세한 구현·검증 및 남은 실제 Play 수용 조건은 [09B-A 보고서](P5_PLAY_ZERO_INPUT_AUTH_09B_A.md)를 따른다.

## 현재 Closed Beta 경로 — P5-MVP-09A

- 모델 설정: `src/config/aiModels.ts`; 신규 답변은 ASR → Terra 1-pass → 로컬 transaction → 서버 완료 확인. 정상 경로의 PracticeAnalysis는 제거, 역사 데이터는 유지.
- 참여/총 50회 원장/평가 데이터: `src/server/closedBetaStore.ts` (기존 운영 SQLite additive migration 1). UI 참여 약관과 서비스 AI 처리 안내는 별도 gate.
- 평가 풀에는 정확한 질문/답변/출력/모델 메타데이터와 thumbs/연습 총계만 저장. 음성/인증정보 제외. Settings 철회는 평가 사본 삭제와 접근 종료, 로컬 학습 유지.
- 운영·retention·export·검증은 [09A 문서](P5_CLOSED_BETA_EVALUATION_PIPELINE_09A.md). 공개 출시 선택 동의는 문서만 작성했으며 미구현이다.
- MOCK ON / LIVE OFF. 아래의 Luna/3단계 기술 설명은 해당 역사 체크포인트의 기록이다.

## P5-MVP-07C 따뜻한 말하기·차분한 영어 노트 UI 폴리시 (2026-09-26, PASS)

07B 아키텍처 및 도메인 모델을 유지하면서 "Headspace-like 따뜻함 + Bear-like 텍스트 명료성"을 반영한 시각적 리팩토링을 수행했다.
1. `src/ui/theme.ts`: 크림(`cream` #FAF6EF), 아이보리(`card` #FFFCF7), 테라코타(`accent` #A4402C, `accentSoft` #F8E4D7), 딥 차콜 잉크(`textPrimary` #2D2723, `textSecondary` #685E57) 및 일관된 모서리 곡률(`radii.sm: 8, md: 14, lg: 20, xl: 28, full: 9999`)을 정의했다.
2. `src/ui/primitives.tsx`, `AudioPlayback.tsx`, `RecorderPanel.tsx`, `ChoiceRow.tsx`: 카드 그림자와 보더 일원화, 16개 실제 dB 미터링 막대의 부드러운 높이 곡선 및 액센트 조명, 재생 진행바와 고정폭 숫자 타이포그래피를 적용했다.
3. 화면별 폴리시:
   - 말하기: 질문 카드, 주제 뱃지, 제자리 16바 미터링, 상태별 컨트롤 버튼의 시각적 위계 정돈.
   - 답변노트: 베어 앱 스타일의 명확한 서체와 카드, 검색/필터 칩, 캐러셀 상단 인디케이터, 피드백 구조화 카드, 연습 이력 타임라인.
   - 단어장: 테라코타 표제어, 박스형 사용 예문, 출처 뱃지 및 답변노트 직행 링크.
   - 설정: 3개 논리적 카드 그룹, 주제 선택 그리드, 7회 탭 숨겨진 개발도구.
   - 공통 셸: 하단 4탭 바의 부드러운 액티브 인디케이터 및 Safe Area Inset 조화.

## P5-MVP-07B 학습 UX 재정렬 (2026-09-26, PASS)

루트는 말하기/답변노트/단어장/설정 4개 화면을 유지하고 비활성 화면을 숨긴다. 상세를 열어도 단일 하단 탭 바가 남는다. 명시적 이동은 현재 화면의 비동기 LeaveGuard를 통과하며 native 녹음 pause 뒤 확인창을 띄운다. 취소는 원래 활성 녹음만 resume하고, 수동 paused 상태는 유지한다. Record/Save/Submit은 진행 중 작업을 잠가 연타를 차단한다.

`RecordingDraft`와 `RecorderPanel`이 실제 expo-audio recorder, Document 초안 파일, 저장 파일 소유권, native metering/duration, pause/resume/재녹음/실패 복구를 공유한다. expo-audio Android의 foreground 자동 재개를 피하려고 background에서는 미저장 초안으로 종료하며 자동 집계하지 않는다. 권한 창이 끝난 후 앱이 active라면 시작 중인 녹음을 종료하지 않는다. `AudioPlayback`은 시간·진행·pause를 제공하고 inactive/정리 시 native player를 해제한다.

질문 Family의 노트·최초 이야기·기존 대본 선택 포인터는 유지한다. 스키마 v6은 `submitted_answer_scripts`, `submitted_answer_selections`, `answer_practice_sessions`, `answer_practice_attempts`와 composite FK를 추가해 제출 ID별 대본 및 연습을 분리한다. 유일한 버전 참조로 확인되는 과거 기록만 연결하고 나머지는 이전 질문노트에서 읽는다. 새 제출은 기존 선택 대본이나 연습 횟수를 가져오지 않는다.

07B의 새 정상 연습 경로는 AI 호출 없이 검증된 녹음 종료를 1회로 저장한다. 활성 녹음 중 대본이 한 번이라도 보이면 reading, 계속 숨겼으면 speaking이다. 오디오 ID 기반 멱등 키와 `UNIQUE(session_id,round_number)`를 유지하며 음성/회차/제출 소유권을 원자적으로 저장한다. 예전 10회 세션과 저장 분석은 보존한다. 새 10개 개별 reading은 한 세션을 완성한다. 이 규칙은 본 마일스톤의 명시 요청에 따른 기존 일반 연습 규칙의 확장이다.

단어장은 저장된 구조화 expressions만 결정론적으로 합치고 원문 예문과 모든 제출 출처를 유지한다. 정상 설정의 수동 접속 코드 입력은 버전 7회 탭의 개발 도구로 옮겼다. HTTPS `/activate#ref=…` 일회성 reference는 서버에서 hash/만료/폐기/재사용을 검사하고 임의 설치 session credential을 발급한다. 기존 Android Keystore/no-backup 저장과 AI 인증/quota/고지 경계를 유지한다. 공개 서명 fingerprint가 설정될 때만 assetlinks.json을 제공한다.

사용자 허가 후 Flip5에 동일 서명 debug APK를 데이터 보존 교체 설치해 PRE v5→POST v6, 기존 14개 음성 해시, 실기기 A–P UX, 콜드 재시작을 확인했다. 완료 연습은 읽기 2회·말하기 1회만 추가되고, localhost MOCK 제출 1회에는 Gateway 세 작업만 실행됐다. TypeScript와 56개 스위트(645 통과·2 스킵), Android build가 통과했다. 기존 베타 암호문/상태 파일 및 표준 APK를 복원했다. 운영 verified App Link E2E는 다음 private-beta RC 감사에서 정확한 서명 산출물로 필수 검증한다. 외부 배포·LIVE 활성화는 하지 않았다. 상세한 A–S 결과와 증거는 [07B 보고서](P5_UX_LEARNING_NAVIGATION_REALIGN.md)에 기록한다.

## P5-MVP-07 UI / 반응형 기반 (2026-09-25)

`src/ui/theme.ts`는 색상·간격·글자 위계와 실제 window width/fontScale 기반 배치를 제공한다. `primitives.tsx`의 Screen은 중앙 560dp(Home/Speaking) 또는 680dp(노트/연습/설정) 최대 폭을 적용한다. 좁은 창은 16dp, 일반 창은 24dp 여백이며 주제 항목은 360dp 미만 또는 fontScale 1.3 이상에서 한 열이다. 720dp 미만의 짧은 창에서는 녹음 영역 간격만 줄이고 글자·터치 영역을 유지한다.

앱 루트와 독립 native Modal에만 `SafeAreaProvider`/`SafeWindow`를 둔다. 화면 내부는 safe-area를 다시 적용하지 않는다. 네이티브 상하좌우 inset 값을 그대로 따르고, IME 표시 때 bottom inset을 제외한다. Android edge-to-edge에서 adjustResize만으로 버튼이 가려지는 현상을 확인해 KeyboardAvoidingView의 height 동작과 스크롤을 사용했다. 기본 edge-to-edge/네이티브 설정은 변경하지 않았다.

Feather 아이콘을 expo-font로 번들 로드하며 PageScroll, ScreenHeader, ActionButton, RecordingControl을 공유한다. 경과 시간은 녹음 상태의 실제 경과 시간 표시이며 연습 횟수나 저장 규칙에 관여하지 않는다. 피드백 계약·고지 의미·선택 대본·제출/연습의 도메인 책임은 기존 그대로다. 2026-09-26 Flip5 실기기와 기존 세 화면 폭 에뮬레이터 검증이 완료됐다. [검증 결과 및 데이터 보존 증거](P5_UI_RESPONSIVE_FOUNDATION.md).

## P5-MVP-06B 말하기와 답변노트 책임 (2026-09-25)

resolveSpeakingEntry는 활성 질문의 Family·Variant 일치와 문구 버전을 확인하고 항상 새 답변 진입을 반환한다. 정상 Home 경로는 기존 노트 유무를 조회해 Recall로 바꾸지 않는다. 말하기 화면은 영구 Document 녹음을 제출한 뒤 기존 ASR → 추천 답변 → 텍스트 기반 피드백 파이프라인을 실행한다. 성공한 단일 SQLite 트랜잭션의 question_learning_records.id를 노트 상세에 전달하므로 동일 시각의 과거 결과를 열지 않는다. 실패하면 화면의 녹음을 유지하고 성공 이동을 하지 않는다.

기존 노트의 initial_stories는 유지하고 새 답변의 전사·오디오·AI 결과는 같은 노트의 새 학습 기록으로 누적한다. 추천 답변 버전은 생성하되 기존 note_current_answers 선택은 변경하지 않는다. 노트 상세에서 최근 제출의 질문·원답변·녹음·추천 답변·피드백과 기존 연습 대본·10번 읽기·다시 말하기·기록을 제공한다.

## P5 베타 Gateway 인증·비용 경계 (2026-09-23)

`runGateway.ts`는 환경 파일을 자동 로드하지 않는다. 새 `gatewayServer`는 본문 읽기 전에 개별 Bearer 코드를 인증하고, `BetaStore`의 별도 서버 SQLite에서 SHA-256 해시·폐기 상태·UTC 일일 사용량을 유지한다. 업스트림 직전 IMMEDIATE 트랜잭션으로 ASR/LLM 및 전체 시도 수를 함께 예약한다. 전송한 실패·시간 초과는 차감 취소하지 않는다. 동시성은 업로드부터 완료까지 점유하며 단일 Node 프로세스 운영을 전제로 한다. live는 모든 한도·영속 경로·서버 키·명시적 실행 허가가 있어야 ready다.

Android `BetaCredentialsModule`은 Keystore AES-GCM 키와 no-backup 암호문 파일을 사용한다. 설정의 코드 입력·검증 이후 모든 AI 요청은 `GatewayTransport`가 동일하게 인증하고, 안전한 오류 코드만 한국어로 표시한다. 학습 SQLite·Document 녹음·기존 연습 회차 규칙은 바꾸지 않았다. 전역 2회 검증 한도와 기존 HTTP 테스트는 `verificationGatewayServer`로 분리되어 beta 운영 경로에 적용되지 않는다. [상세 운영 및 로컬 MOCK 실증](P5_MVP_BETA_GATEWAY_SAFETY.md).

## P4 MVP 사용성 정리 (2026-09-23)

화면 전용 `learnerCopy` 모듈이 내부 AI 처리 단계, 오류 종류, 질문 적합도, 보조 여부를 짧은 한국어 문구로 변환한다. 파이프라인 단계와 저장 계약은 그대로 유지하며 기술 코드는 화면에 렌더링하지 않는다. AI가 만든 결과는 `추천 답변`, 사용자가 실제 연습에 선택한 텍스트는 `연습 대본`으로 구분한다.

Home은 기존 질문 선택과 TTS를 유지하고 시작 처리 중 중복 탭만 차단한다. InitialStory와 Recall은 녹음 시작 중 중복 입력을 막고 재녹음처럼 현재 미저장 녹음을 바꾸는 행동에만 확인을 사용한다. Notes는 긴 제목, 로드 오류, 기본 접힘 AI 결과, 연습과 기록의 시각 순서를 정리했다. 주요 버튼은 접근성 label/state와 제한된 testID를 제공한다. [감사·용어·검증 기록](P4_MVP_UX_CLEANUP.md).

## P4 MVP 질문 듣기 (2026-09-23)

Android `TextToSpeech`를 감싼 `QuestionSpeechModule`은 이미 설치된 `isNetworkConnectionRequired=false` 영어 음성만 선택하며 `en-US`를 우선한다. `QuestionSpeechService`와 Home은 현재 선택된 Variant의 `prompt_en`을 그대로 전달한다. 별도 오디오 카탈로그나 파일 영속화가 없어 미래 Variant도 코드 변경 없이 같은 경로를 쓴다.

재생 중 재탭은 stop이다. 질문 전환, 설정·Home 이탈, background, InitialStory/Recall 진입은 stop을 기다린다. `AudioService.startRecording`도 마이크 권한 확인 전에 stop을 호출해 녹음 시작 경계에서 다시 차단한다. 비네트워크 영어 음성이 없거나 TTS 호출이 실패하면 Home에 짧은 오류만 표시한다. [구현·자동 및 실기기 증거](P4_MVP_QUESTION_AUDIO.md).

## P4 MVP 연습 주제 선택 (2026-09-22)

설정은 `ALL_TOPICS`와 `CUSTOM`을 구분한다. 기본 ALL은 당시의 13개 ID를 저장하지 않고 현재 활성 Topic 전체를 뜻한다. CUSTOM만 선택한 안정적 Topic ID를 저장한다. 새 활성 주제는 ALL에 자동 포함되며 CUSTOM에는 사용자가 선택할 때까지 포함되지 않는다. 사라진 ID를 제외한 CUSTOM 집합이 비면 ALL로 복구해 저장한다.

기존 로컬 SQLite의 스키마 v5에서 `topic_preferences` 테이블을 추가한다. Home에 전달하는 활성 Family/Variant 목록만 주제 설정으로 걸러지고, 답변노트·연습 기록 조회에는 적용되지 않는다. 설정을 저장하면 현재 질문이 여전히 유효한 경우 유지하고 그렇지 않으면 유효한 첫 질문으로 바꾼다. 주제 표시 순서·한국어 이름은 저장 ID와 분리돼 있다. 이 기능은 공식 OPIc Background Survey 재현이 아니다. [검증 및 실기기 근거](P4_MVP_TOPIC_PREFERENCES.md).

## P4 MVP 카탈로그 확장 파일럿 (2026-09-22)

질문 데이터는 `src/data/questions/`의 주제별 팩과 합성용 `index.ts`로 구성한다. 기존 `seedData.ts`는 호환 export·명시적 개발용 대본 예시·동기화 진입점만 유지한다. 2차 감사 후 활성 카탈로그는 25개 Family·48개 Variant·13개 Topic이며, Home의 기존 일반 순환 로직을 그대로 사용한다. 과거 여행 경험 Family의 두 질문은 문제 해결과 일반적인 어려운 경험으로 분리했고 기존 Family·Variant ID 및 기록은 비활성 역사 자료로 보존한다.

새 정적 ID는 `fam_<topic>_<answer_intent>` / `var_<topic>_<answer_intent>_<n>`를 명시한다. ID를 배열 순서나 표시 제목에서 생성하지 않는다. 기존 `task_type` 닫힌 열거형을 내부 작성 분류로 재사용·확장하여 별도 중복 필드는 만들지 않았다. `answer_task`는 개별 제시문의 답변 과제를 설명하는 문장이다.

검토된 활성 질문은 `pilot_reviewed` / `production_eligible = 1`이다. 이는 앱 파일럿 편집 검토이며 독립적인 사람 검수·공식 인증이 아니다. 새로 작성한 원문은 `original_app_authored`, 기존 원문과 분리해 재발행한 여행 질문의 출처는 `original_development_fixture` 그대로 보존한다. 동기화는 기존 식별 정보와 출처를 검증한 뒤 검토 상태·사용 가능 여부만 변경할 수 있다. 충돌 시 새 콘텐츠와 검토 변경을 함께 롤백하며 DB 스키마는 v4를 유지한다. [전체 작성·검증 근거](P4_QUESTION_CATALOG_SCALE_PILOT.md).

## P4 MVP 질문 의미와 기록 보존 (2026-09-22)

`QuestionFamily`는 하나의 재사용 가능한 답변 의도이고, `QuestionVariant`는 같은 답변 과제를 묻는 다른 문구다. `topic`은 넓은 분류이므로 대본 조회나 재사용의 키로 사용하지 않는다. 정적 카탈로그의 `answer_intent`·`answer_task`로 의미를 검토하고, `selection_status`로 신규 선택과 과거 증거를 구별한다. 자동 검증은 ID·참조·필수 문구·버전·활성 상태를 검사하며 의미적 동등성 판단은 사람의 콘텐츠 리뷰가 필요하다.

Home은 활성 목록만 순환한다. 기존 공원 Family와 Variant ID는 그대로 남기고, 두 문구는 각각 새 의도의 Family/Variant ID로 제공한다. 기존 공원 노트에서는 최초 이야기의 원래 질문으로 연습할 수 있다. `resolveSpeakingEntry`·`loadRecallQuestionContext`·repository 저장 경계는 Variant의 Family 및 대본의 note 소유권을 확인한다. P2 진입도 공급사 호출 전에 Family 연결을 확인한다. 과거 PracticeAttempt의 Variant·문구·버전·AnswerVersion은 수정하지 않는다.

`syncQuestionCatalog`는 기존 DB를 포함한 매 시작 시 누락된 행을 트랜잭션으로 추가한다. 기존 ID의 Family/문구/버전 변경은 실패시키며, 콘텐츠 추가에 별도 DDL 마이그레이션이 필요하지 않다. 스키마는 v4다. 실물 기기 교체 설치와 SQLite 기록 보존 테스트의 상세 근거는 [P4-02 보고서](P4_QUESTION_FAMILY_VARIANT_INVARIANT.md)를 참조한다.

## P4 MVP 질문 진입 (2026-09-22)

`App`가 세션 중 선택된 질문 Variant ID를 보관하므로 Home이 탭 이동 뒤 다시 생성되어도 질문이 유지된다. 기존 10개 seed variant만 순환한다. `resolveSpeakingEntry`는 Family 노트와 현재 대본을 읽기만 하며, 새 노트는 기존 InitialStory 흐름으로, 기존 노트는 동일 노트의 다시 말하기 흐름으로 보낸다. Home에서 시작한 다시 말하기는 선택 Variant의 ID·영어 문구·버전을 화면과 완료 기록에 사용한다. 자세한 실물 확인 및 오디오 재생 부재는 [P4 검증 기록](P4_MVP_CORE_ENTRY_FLOW.md)에 있다.

## P3 라이브 회상 분석 검증 (2026-09-22)

기존 구현을 변경하지 않고 새 실물 기기 녹음으로 `GatewayAiProvider` → 실제 `gpt-transcribe` → 저장된 RecallTranscriptRaw → 별도 실제 `gpt-5.6-luna` PracticeAnalysis → 저장된 결과 → 콜드 복원을 확인했다. 외부 추론 호출은 ASR 1회와 분석 1회뿐이며, 결과 재열람은 호출을 만들지 않았다. 이 작업의 라이브 허가는 일시적인 서버 프로세스와 작업별 2+2/총 4회 차단 장치에만 적용됐고 종료 후 기본 mock/fail-closed 설정이 유지된다. 식별자·사용량·비용 추정과 관찰 한계는 [P3-03B 보고서](P3_PRACTICE_03B_LIVE_VERIFY.md)에 기록했다.

## P3 회상 분석 확장 (2026-09-22)

`recallAnalysisService`는 저장된 PracticeAttempt ID에서 과거 질문·AnswerVersion·오디오·도움 여부를 조회한다. 현재 대본 포인터를 사용하지 않는다. 전사와 PracticeAnalysis는 별도 호출이며, 전사 성공을 먼저 `practice_attempt_analyses`에 저장한다. 사용자 명시적 시작/재시도만 호출을 발생시키고, 완료 결과의 열람은 호출 없이 복원한다.

DB v4는 분석 계약별 `(practice_attempt_id, analysis_schema_version)` 유일성, 완료 결과/전사 불변 트리거, 동시 실행 소유권 및 오류 단계를 추가한다. 기존 초안 v3 행은 원래 계약 버전 그대로 보존한다. 기존 전사 계약 1.0 성공은 분석 계약 1.1에서도 재사용한다. 새 실물 녹음의 mock multipart ASR·분석 및 콜드 복원 증거는 [P3-03A 보고서](P3_PRACTICE_03A_RECALL_ANALYSIS_OFFLINE.md)를 참조한다. 기본 Jest 회귀 테스트는 외부 fetch를 차단하고 현재 공급사 접근성 테스트를 스킵하며, 그 온라인 검사는 별도 명시적 명령으로만 실행한다.

이 문서는 JM-P0 지시서에 따라 확정된 engineering decision과 데이터 모델, 파일 시스템 아키텍처를 정의한다.

## 1. 기술 스택 결정 (Engineering Decision & Resolved Versions)
- **대상 플랫폼**: Android (P0 내부 검증판)
- **프레임워크**: Expo SDK 57 (`expo@57.0.23`, `react-native@0.86.3`, `react@19.2.3`, `typescript@6.0.3` strict mode)
- **로컬 데이터베이스**: `expo-sqlite@57.0.3` (FOREIGN KEY 활성화, 트랜잭션, 유일성 제약, 부분 고유 인덱스)
- **오디오 녹음/재생**: `expo-audio@57.0.5` (`RecordingOptions.directory = 'document'`를 통해 Document 영구 영역에 직접 녹음)
- **파일 관리**: `expo-file-system@57.0.7` (최신 `Paths`, `File`, `Directory` 객체 API 사용)
- **클라우드 백업 차단**: `android:allowBackup="false"` (app.json 및 AndroidManifest.xml 적용)

## 2. 데이터 관계 및 영속성 규칙
- **InitialStory**: 질문노트당 1개 불변(`initial_stories.note_id UNIQUE`). 사용자의 최초 입력(텍스트/녹음) 원본을 그대로 보존.
- **AnswerVersion**: 연습 대본 버전 관리. 사용자 직접 작성(`user_written`) 또는 개발용 예시(`development_fixture`). 새 대본 추가 시 자동으로 현재 대본을 변경하지 않으며, 명시적 선택을 통해서만 전환.
- **note_current_answers**: 현재 기준 대본 포인터의 SQLite composite FK (`(answer_version_id, note_id) REFERENCES answer_versions(id, note_id)`). 다른 노트의 대본이 잘못 연결되는 현상 원천 차단.
- **PracticeSession**: 대본당 활성 세션(in_progress, paused)은 단 1개만 허용하는 부분 고유 인덱스 적용.
  - reading: target_count = 10
  - speaking: target_count = 1
  - **Composite FK**: `FOREIGN KEY (answer_version_id, note_id) REFERENCES answer_versions(id, note_id) ON DELETE RESTRICT` 및 `UNIQUE(id, answer_version_id)`.
- **PracticeAttempt**: 완료된 연습의 단일 원장(중단/실패 건은 미등록).
  - `UNIQUE(session_id, round_number)`
  - `UNIQUE(idempotency_key)`:
    - 읽기: `"read:<session_id>:round:<round_number>"`
    - 말하기: `"speak:<note_id>:<answer_version_id>:<client_action_id>"` (녹음 완료 시 1회 고정 발급되어 중복 요청 차단)
  - `completion_id TEXT UNIQUE`
  - 실제 질문노트의 InitialStory에서 참조한 유효한 `question_variant_id`, `prompt_snapshot`, `variant_version` 스냅샷 보존(가짜 variant ID 사용 금지).
  - **Composite FK**: `FOREIGN KEY (session_id, answer_version_id) REFERENCES practice_sessions(id, answer_version_id) ON DELETE RESTRICT`. 교차 세션/대본 오염을 SQLite 엔진 수준에서 원천 차단.
  - **Sequential Round Enforcement**: 읽기 연습 시 트랜잭션 내에서 `roundNumber === maxRound + 1`을 엄격히 검증하여 회차 건너뛰기/역순 삽입을 차단.
- **audio_assets**: 독립 메타데이터 테이블. `InitialStory` 및 `PracticeAttempt`에서 non-polymorphic FK로 참조. `INSERT OR REPLACE`를 금지하고 일반 `INSERT`로 무결성 유지.

## 3. 오디오 저장 및 무결성 보장
- 녹음 종료 시 실제 재생 시간(`duration_ms > 0`)과 파일 크기(`File.size > 0`) 검증.
- 화면 이탈 또는 재녹음 시 저장되지 않은 오디오 파일 자동 정리(`deleteFileSafe`).
- SQLite 트랜잭션 실패 시 compensating cleanup(새로 생성된 오디오 파일 삭제) 수행.
- 앱 재시작 시 `reconcileAudioStorage()`를 통해 DB 레코드와 실제 파일 시스템 일치 여부 점검 (파일 누락 시 `state = 'missing'`).

## 4. 앱 게이트웨이 및 AI 파이프라인 아키텍처 (P2 MVP)
- **클라이언트-서버 분리**: 안드로이드 클라이언트는 직접 OpenAI API를 호출하지 않으며, 자체 `App Gateway`(`http://127.0.0.1:3000`)를 통해서만 통신.
- **시크릿 제로 누출**: `OPENAI_API_KEY`는 모바일 APK/JS 번들에 일절 포함되지 않고, 오직 게이트웨이 서버 프로세스의 환경변수로만 로드.
- **Fail-Closed 안전장치**: `OPENAI_UPSTREAM_MODE=live` 및 `OPENAI_LIVE_AUTHORIZED=1` 두 환경변수가 동시에 설정된 경우에만 외부 유료 호출 허용. 미설정 시 결정론적 목(Mock) 데이터로 즉시 차단/fallback.
- **파이프라인 단계**:
  1. ASR (`POST /api/v1/transcribe`): 오디오 멀티파트 전송 $\rightarrow$ `gpt-transcribe` $\rightarrow$ `TranscriptRaw`
  2. AnswerGeneration (`POST /api/v1/generate-answer`): 질문, 전사 텍스트 $\rightarrow$ `gpt-5.6-luna` (Responses API + Strict JSON Schema) $\rightarrow$ `AnswerVersion` (v1 대본, 추천 표현, 코칭 노트)
  3. PracticeAnalysis (`POST /api/v1/analyze-practice`): 질문, 원본 전사본, 연습 발화 $\rightarrow$ `gpt-5.6-luna` $\rightarrow$ `PracticeAnalysis` (질문 적합도, 전사 텍스트 기반 증거 교정, 다음 팁)
- **발음/음향 분석 불변 규칙**: ASR 전사 텍스트 기반 분석만을 수행하며, 발음 점수나 억양/음향 분석 등의 허위 분석(False claims)을 표시하지 않음.

## 5. 제안과 확정의 구분
- **확정된 사항**: 위 1~4항의 로컬 저장, 10회 읽기 + 1회 말하기 집계 규칙, composite FK 무결성, 멱등성 보장, 백업 비활성화, App Gateway를 통한 외부 AI 공급사 분리 및 Live E2E 실증.
- **제안/미확정 사항**: 이용권 요금(12,900원 등), 질문은행 대량 확보, V2 온디바이스 음성 구절 추적, 프로덕션 클라우드 인프라(AWS/GCP) 프로비저닝.



## 2026-10-17 계정 AI·구독 화면 연결

새 프로필과 말하기에 계정별 공용 서비스 연결을 추가했다. 무료 월 3회 / 유료 총 33회, 승인된 monthly-33 요금제, 구매 복원 후 allowance 갱신, 계정 전환 응답 차단을 로컬 HTTP·SQLite로 검증한다. 현재 root의 연결 검증용 빌드 제한과 localOnly 연습은 유지하며 실제 AI·결제·운영 배포는 미실행이다. 상세 범위/운영 준비/최종 실행 결과는 [계정 AI·구독 연결](VERORY_ACCOUNT_AI_SUBSCRIPTION_2026-10-17.md)을 따른다.


## 2026-10-17 실제 운영·Play 준비 조회

읽기 전용 실조회에서 Render live는 기존 `2c7e5c9`, 새 account-service/billing API는 404였다. 승인된 상품 `verory_monthly_33/monthly-33`·한국 월12,900원은 저장돼 있으나 임시/활성 기본 요금제0개이며 RTDN은 꺼져 있다. 기존 서비스 계정2개는 VERORY 앱 권한과 전체 앱 계정 권한이 없다. 라이선스·내부 테스터는 모두 기존 개발자만2명. 외부 변경·실결제·AI 호출은0건. [실제 준비 검증 보고서](VERORY_OPERATIONAL_READINESS_2026-10-17.md) 참고.


## 2026-10-17 독립 계정·구독 검증 서버 준비

기존 LIVE와 다른 실행 파일·private 저장소·허용 목록을 사용하는 서버와 전용 배포 프로필을 작성했다. SDK/동의/무료3·유료 총33/Publisher/RTDN/앱 종료 후 ACK 재시도는 오프라인 합성으로 검증했으며 전체159 suites / 1,805 PASS / 제외2개, TypeScript·패키지·공식 Blueprint 스키마 통과. Expo Doctor는20/21로 기존 native/app.json 경고1개다. 기존 LIVE와 휴대폰은 변경하지 않았다. 실제 Google Cloud는 Publisher API 미활성, RTDN 리소스0, billing 연결OFF라 새 비용/전용 SA·키·최소 권한 및 직접 결제 연결이 필요하다. 고정 산출물 `f53cb728`은 로컬 준비 결과이며 실제 배포·AI·결제 성공이 아니다. [완성 범위·새 승인 대상](VERORY_ACCOUNT_VERIFICATION_PREP_2026-10-17.md)을 따른다.


## 2026-10-20 피드백 확인·운영 조회 복구

거절된 설치 인증의 캐시를 조건부 갱신하고, 멈춘 Play 인증의 시간 제한과 늦은 응답 차단을 추가했다. 계정 HTTP 요청은 순서대로 처리하며 관리자 조회는 공통 계정 작업 슬롯을 사용한다. 관리자 조회 실패로 피드백 상태나 잔여 횟수의 검증 시각을 바꾸지 않는다. 읽기 세션만 한 번 자동 복구하며 동의·결제·AI 요청은 재전송하지 않는다. Android MainActivity의 density 구성 변경 처리를 추가했다.

전체 210 suites / 2,369 PASS / 2 SKIP 이후 마지막 보강의 관련 5 suites / 50 PASS를 교체 집계하면 2,373 PASS / 2 SKIP / 실패 0이다. 최종 TypeScript 검사, 로컬 Android manifest 처리와 JavaScript 번들 생성, 번들 원본 대조가 통과했다. Expo Doctor는 기존 경고로 19/21이다. 사용자 DB·녹음 변경, 유료 모델 호출, 서버 소스 변경은 없다.

실제 폴드 전환 재현과 운영 비용 조회 원인은 미확인이다. Render workspace 선택 답변을 기다리고 있으며 Chrome의 Play Console 제어 연결이 시간 초과되어 새 서명 릴리스 빌드·업로드·배포는 하지 않았다. 기존 v67 AAB에는 이 수정이 없다. 검증·정확한 변경 패치·읽기 전용 비용 진단은 채팅 작업 폴더 artifacts/fold-recovery-20261020에 보관했다.


## 2026-10-20 v68 Alpha 검토 요청

사용자가 운영 현황 전체 조회 실패와 Render workspace를 확인했다. 승인된 서비스 로그에서 증상 시각의 RATE_LIMITED 11건과 정상 Play 설치 인증을 확인했다. 서버는 기존 244040f... Live이며 설정을 바꾸지 않았다. 시작 표지의 기존 한 줄에도 고정된 재확인 안내를 전달하도록 보강했다.

최종 검증은 210 suites / 2,375 PASS / 2 SKIP / 실패 0, TypeScript 통과다. 로컬 서명 v68 AAB는 444개 동결 파일과 번들 소스 195개, 아이콘 30개, 서명·권한을 검증했다. SHA256은 7dfd86f41da7f2ba042e0cb91899c3a827e457cd22a5ebc5735d1835f8c6684a이다. Alpha 트랙 release 3에 새 v68만 업로드·저장하고 검토를 요청했다. 2026-10-20 07:37 KST 게시 개요는 검토 중 변경사항과 빠른 검사 실행 중이다. 아직 테스터 제공 완료로 판단하지 않는다. 내부 테스트 v65와 프로덕션은 변경하지 않았다. 실제 폴드 전환·관리자 운영 조회는 승인된 v68에서 기기 확인이 남는다.

상세 검증과 검토 요청 증빙은 채팅 작업 폴더 artifacts/fold-recovery-20261020의 play-publication.json, candidate-verification.json, v68-review-requested.png에 있다. 앞선 2,373개 집계와 연결 대기 기록은 이전 시점이며 현재 상태는 이 기록을 따른다.


## 2026-10-20 1.0.1(69) 버전 표시·테스트 업데이트 복구

Play Console 최신 상태를 직접 조회해 v68 Alpha가 07:56 KST부터 테스터 제공 중임을 확인했다. 앱 설정은 versionName의 prerelease 부분을 숨겨 모든 배포가 1.0.0으로 보였다. 기본 버전도 오래된 1.0.0-beta.5-dev.canary.1/code32였다. 버전 소스 세 곳(app.json, src/config/appVersion.ts, android/app/build.gradle)을 1.0.1/code69로 일치시켰다. 전용 서명 검증 클라이언트의 긴 canary suffix만 제거하고 격리 변형·인증·AI opt-in·서명·허용 정책을 유지했다. 서명 정보를 읽기 전에 세 소스와 Console 확인 코드의 일치를 검사한다. 설정에는 앱 정보·업데이트 메뉴와 실제 설치된 버전·빌드 번호를 표시한다. 조용한 foreground 업데이트 검사 cooldown은 6시간에서 10분으로 줄였고 수동 확인은 대기 없이 재확인한다. 주기 타이머는 추가하지 않았다.

전체 210 suites / 2,379 PASS / 2 SKIP / 실패 0, TypeScript 통과. Expo install --check는 기존 patch mismatch 3개, Doctor는 기존 native/app.json 동기화 및 patch mismatch 경고로 19/21이다. 의존성 변경은 없다. 로컬 서명 AAB 69(1.0.1)은 동결 파일447개, 실제 번들 소스195개 일치, 기존 아이콘30개 동일, 신규 권한0, 기존 업로드 서명 일치를 확인했다. SHA256: 68867141868c356503961f0fcb93562fb906a5b495c78d60e70ad4c0ad2973a6.

기존 내부 테스트는65, Alpha는68로 달랐다. Google 공식 문서상 내부 테스트에 opt-in한 계정은 open/closed 업데이트 대상이 아니므로 동일69 AAB를 기존 내부 트랙 release43에 출시했다. 14:53 KST 내부 테스터에게 제공됨을 확인했다. 테스터 허용 목록과 기존65 라이브러리는 보존했다. 동일 AAB를 Alpha release4로 승급해 100% 출시안을 저장하고 검토 요청을 전송했다. 14:55 KST 게시 개요는 검토 중/빠른 검사 실행 중이다. 관리형 게시가 켜져 있으므로 Alpha는 승인 후 별도 게시가 남으며 제공 완료로 보고하지 않는다. 프로덕션 출시는 없다. 사용자 휴대폰의 설치 빌드는 답변 대기 상태이고 실제 업데이트 설치는 확인하지 않았다.

Render 기존 서비스 srv-db9j7ndg1s2s738ts8mg에 비밀값을 읽지 않고 중요 버전 기준68, notifyAll=0 두 공개 정책 변수만 merge했다. 자동 배포 dep-dbbft7mq1p3s73cfq600은 기존 commit244040f...로 Live이고 health/readiness/policy 모두200, importantVersionCode68/notifyAllfalse를 공개 GET으로 확인했다. 내부65에서 실제 Play가69를 제공하면 중요 업데이트 대상이지만,65에는 앱 내 업데이트 기능이 없으므로 첫 갱신은 Play 스토어에서 확인한다. 68에서69로의 일반 표시 개선은 자동 알림 대상이 아니고 수동 확인 가능하다. DB·음성 초기화, 재설치 유도, 유료 AI 호출, 외부 클라우드 빌드는 하지 않았다.

이후 변경을 포함한 매 배포는 사용자 버전도 1.0.2,1.0.3 순으로 올리고 Console에서 확인한 더 큰 빌드 코드를 세 소스에 함께 반영한다. 실제 설치 메타데이터를 우선하며 출시 상태는 캐시된 페이지가 아니라 새로 읽은 Console에서 확인한다. 검증·변경 패치·Play 증빙은 채팅 작업 폴더 artifacts/version-clarity-20261020의 candidate-verification.json, checks.json, release-observation.json 및 v69-internal-available.png/v69-alpha-review-requested.png에 있다.


## 2026-10-20 구독 활성화 1.0.2(71) 후보 — 판매 적용 승인 대기

사용자가 구독을 열고 내부 테스트로 올리도록 지시했다. 최신 원본에 별도 서명 native billing opt-in을 추가했다. 정확한 기존 계정 서버 origin·서명 검증 클라이언트·명시 플래그와 서버 계약기록 API가 모두 있어야 구매를 연다. 기존 검증 빌드와 다른 origin은 계속 닫힌다. 등록된 판매자·가격 확인·조건 확인·미성년자 결제 제한·계정/Play 검증·중복 차감 방지는 유지한다. 무료 월3/유료 총33은 바꾸지 않는다.

기존 구독키에서 domain-separated 파생키를 만들어 별도 subscription-sales.sqlite에 서버 확인 구매의 계약/공급 기록을 암호화한다. 원음·Firebase UID·구매토큰·이메일은 이 기록에 넣지 않는다. 이용 종료 후5년까지 필요한 계약 기록을 보존하며, 재조회가 보존 기한을 연장하지 않는다. 본인 계정의 최근12개 계약을 인증된 읽기 전용 경로로 다시 열 수 있다. 기록 저장 성공이 유료 원장 반영/ACK보다 먼저다. 무료 AI 연결은 상품/계약기록 조회 실패 때문에 차단하지 않는다. 거래기록 조회 중 컴포넌트가 사라지지 않도록 마지막에 보강했다.

검증: 전체211묶음2388PASS/기존온라인2SKIP 후 마지막UI·버전2묶음51PASS를 같은 파일 경로 결과와 대체 대조해 중복 없이2389PASS/2SKIP/FAIL0. 마지막 TypeScript PASS. Expo install --check는 기존expo/asset/sqlite patch mismatch3개, doctor19/21로 기존native-sync와patch 경고다. ProfileApp의 기존 double-CR/EOF 공백이 newline 정규화 후 diff --check에 표시되며 기능 오류는 아니다. 기존 개인 DB·녹음·키·클라우드 자원은 바꾸지 않았다.

로컬 최종 AAB는1.0.2/code71, SHA256 d3531245328bdf5ed050761ae998864195127fa754299f911475268b023a4eef,26216088bytes.455개 소스 동결/실제번들198개 앱소스 일치/기존 업로드서명/아이콘30개픽셀 일치/개인파일0/새권한0을 확인했다. 앞선70은 미출시이며 마지막UI보강 전 후보여서 현재 출시안에서만 제외했다. 최종 Play 업로드/초안/출시 상태는 작업공간 progress.json과 console-observation.txt를 따른다. 내부 테스터 제공 완료로 아직 기록하지 않는다.

서버 산출물3906d6d35f9e436dc37fe57290ab57284a790d28e6b83d7fcaa19ea69143404d의 구독 관련실행파일8개와artifact.json만 기존 비공개배포브랜치에9db551f0f18b10c3bf2deab1ca97e2f97dcab5f1로 게시했다. 전체원격트리 일치 확인. 기존 Render 서비스srv-db9j7ndg1s2s738ts8mg의 Build Command만 새커밋으로 고정했다. 자동배포OFF와 현재Live244040f...는 유지한다. 실제 판매활성은 아직 아니다.

차단: Render MCP의 VERORY_SUBSCRIPTION_SALES_ENABLED=1 및 일일ASR/LLM한도3→33 merge를 자동 승인 검토가 프로젝트의 유료API/자원활성화 금지와 추가 유료이용 위험을 이유로 거부했다. 우회하지 않았다. 사용자에게 월12900원판매·기존OpenAI비용발생·설치별33/전체일48한도에 대한 구체 승인을 요청했고 답변 대기다. 승인 후 같은MCP경로로 설정 적용→정확한9db551f...배포Live/새receipts인증경로 확인→Play기본요금제활성화→71내부테스터출시를 완료해야 한다. 새키/유료자원 생성은 없다. 실제 결제·AI 호출0건이며 실제 구매→33회반영 E2E는 미검증이다.

증거: 이 대화 작업공간 C:/Users/Guiny/Documents/ChatGPT/just-speak/artifacts/subscription-open-20261020/{progress.json,candidate-verification.json,source-freeze.json,final-tests.json,full-tests.json,final-ui-tests.json,server-publication.json,changes.patch,final-adjustment.json}. 최종 상태가 갱신되면 이 승인대기 기록보다 실제progress/release 기록을 우선한다.


후속 Play 확인(같은 작업): 1.0.2/code71 업로드를 완료하고 내부 트랙4700984984265510346 release44에71만 포함한 초안을 저장했다. /releases/44/review에서 마지막 ‘저장 및 출시’ 전 검토 화면을 확인했다. 기존R8가독화파일 경고1개/지원기기감소0/기존69·Alpha·프로덕션 유지. 70은 라이브러리에 보존하고 출시안에서만 제외했다. 테스터에게 제공된 상태는 아니다. 서버 판매 설정은 자동 승인 검토 거부 후 구체 사용자 승인 대기이며, 설정변경/새배포/Play기본요금제활성화/실결제는 진행하지 않았다. 최종progress.json 및 release-observation.json에 이 상태를 저장했다.


2026-10-20 구독 오픈 최종 완료: 사용자의 ‘승인한다’로 월12,900원 판매 및 기존 OpenAI 사용 비용/일일 ASR·LLM 한도33 적용을 명시 승인받았다. 앞선 자동 승인 검토 거부는 해소되었으며 같은 Render MCP 설정 경로로 적용했다. 기존 서비스 srv-db9j7ndg1s2s738ts8mg에서 commit9db551f0f18b10c3bf2deab1ca97e2f97dcab5f1 / deploy dep-dbbiutgm7kps73f55m1g가 18:08 KST Live. /health200, /readiness200, 인증 없는 /api/v1/billing/receipts401 확인. 실행 컨테이너 읽기 전용 점검으로 salesEnabled=true, phase=ai-approved, profile=closed-beta, admission=play-licensed, dailyASR33/dailyLLM33/global48, 전용 거래 SQLite의 일반파일·0600·단일링크·schema1·integrity=ok·검증시점0행 확인. 계정 월간 무료3/구독 총33은 그대로 유지.

Play verory_monthly_33/monthly-33 기본요금제를 활성화했으며 대한민국 월KRW12,900 확인. 내부 트랙4700984984265510346 release44에 1.0.2/code71만 최종 저장 및 출시했고 18:14 KST 콘솔 ‘내부 테스터에게 제공됨’을 확인했다. 70은 라이브러리에 보존, Alpha/프로덕션은 변경하지 않았다. 최신 테스트는211스위트2389PASS/2기존온라인SKIP/0FAIL, 타입 검사PASS. 기존 Expo patch 불일치/doctor19/21은 별도 잔존. 실기기 설치·실결제→구독33회 반영 E2E는 미실시이며 실제 구매·AI호출0회. 키/유료자원 생성·개인 음성/로컬DB 초기화 없음. 증거: 작업 폴더 artifacts/subscription-open-20261020/activation-verification.json, progress.json, release-observation.json 및 v71-internal-available.jpg. 이 항목은 앞선 ‘초안/승인 대기’ 상태의 후속 완료 기록이다.


## 2026-10-20 구독 카드·피드백 단일 전송 UI 수정 (아직 미배포)

사용자가 1.0.2(71) 구독 승인을 확인했고, 제공한 기기 스크린샷에 유료 잔여32/총33이 표시됐다. 에이전트가 실결제를 반복한 것은 아니다. 기존 기록의 결제 E2E 미실시는 에이전트 독립 검증 범위이며 이 사용자 확인과 구분한다.

프로필 구독 시 월KRW12,900/AI답변총33회 카드가 먼저 나오고, 카드 선택으로 정확한 상품·가격·계정에 묶인 review ticket만 준비한다. ‘구독하기’ 한 번으로 기존 Google Play 결제를 호출하며 별도 긴 약관 화면·체크박스 단계는 제거했다. 자동결제·취소 경로·무료 이용분 포함/이월 없음·구독 없이 무료3회/로컬연습은 짧게 직접 표시한다. 전체 구독 조건·판매자·환불/청약철회 권리는 펼쳐 볼 수 있으며 본인 거래기록/구매복원/도움말은 아래에 유지한다. 기존 구독자는 구매 대신 Google Play 관리 버튼을 보여 준다. 가격 변경/닫기/새로고침/계정 변경/연타에 대한 ticket 검증과 미성년자 새 결제 제한을 유지한다.

말하기의 녹음 완료 화면, 저장 녹음 피드백, 처리 복구에서 전송 직전 별도 ‘AI 처리 전 안내/안내 확인 후 계속’ 모달을 없앴다. 녹음·질문→매일오픽서버/OpenAI·복구결과암호화1시간·선택품질개선별도 안내를 요청 버튼 앞에 직접 표시하며, 자세한 안내는 읽기 전용으로 연다. 사용자가 해당 피드백 버튼을 눌렀을 때만 현재 계정 범위 확인 기록을 영구 저장·재조회한 뒤 동일 요청을 한 번 실행한다. 화면 표시/자세히 읽기는 저장·전송하지 않는다. 저장 실패/계정 무효화/백그라운드/중복탭 시 전송 차단과 각 전송의 재확인은 유지한다. 설정의 안내 열람 및 기존 기본 게이트는 그대로다.

검증: TypeScript --noEmit PASS, 집중5스위트80PASS, 전체 212스위트/2394PASS/2SKIP/0FAIL. Expo install --check의 기존patch3개와 doctor19/21(native config sync/patch mismatch) 잔존, 의존성 변경 없음. 전체 테스트는 원본 scratch에 합성자료를 쓰는 권한이 필요해 제한 모드 실패 후 허용된 같은 명령으로 완료했다. 실제 AI/구매/유료자원/키 생성0, 사용자 녹음·로컬DB 초기화 없음. 실제 RN소스 합성 미리보기 preview.html 생성 및 Chrome DOM 확인. 브라우저 캡처 응답 시간 초과로 스크린샷은 확보하지 못했으며 실기기 배치·결제 재검증은 미실시다. 이 수정은 아직 빌드 업로드/배포하지 않았고 내부 테스트 제공 버전은1.0.2(71)이다. 증거는 대화 작업공간 artifacts/subscription-ux-20261020/{verification.json,changes.patch,full-tests.json,targeted-tests.json,preview.html}.


2026-10-20 구독 버튼·문구 후속 정리(미배포): 사용자 요청으로 구독 카드의 주 혜택을 ‘피드백 30회 추가’, 보조 설명을 ‘무료3회 포함·매월 총33회’로 변경했다. 가격/총량/원장 계산은 그대로다. 구독 약관·거래기록·복원·도움말·새로고침·문의와 AI 처리 안내/닫기 버튼을 기존 ActionButton의 회색 배경·동일 높이/모서리/글꼴로 통일했고 구매는 검정 주 버튼으로 유지했다. 닫기·새로고침 아이콘에도 배경을 줬다. 홍보 제목·중복 설명·카드선택 지시문·무료갱신일·긴 클릭 설명을 제거하고, 핵심 안내는14px/행간22로 정돈했다. 자동갱신/취소/이월없음/무료대안과 전체 펼침약관·판매자·환불 권리 및 데이터 전송 안내는 유지했다. 결제 및 전송 게이트 로직은 변경하지 않았다.

최종 TypeScript PASS 및 기존 관련4스위트72PASS/0FAIL. 직전 전체212스위트2394PASS/2SKIP 결과와 이번 집중 검사 범위를 구분하며, UI 문구/스타일만 바꾼 이번 후속 작업에서 전체 검사나 Expo 진단을 반복하지 않았다. 의존성·사용자 DB·음성·서버·Play·키·유료자원 변경 없음. 실제 소스 합성 미리보기 HTML과 Chrome DOM으로 문구를 확인했고 스크린샷은 브라우저 캡처 시간 초과로 확보하지 못했다. 실제 기기 배치 검증은 남는다. 이번 수정도 미배포이며 내부 제공 버전은1.0.2(71)이다. 증거: 대화 작업공간 artifacts/subscription-buttons-20261020/{verification.json,changes.patch,tests.json,typecheck-final.log,preview.html}.


2026-10-20 구독 안내 통합·말하기 하단 링크(미배포): 사용자 요청에 따라 구독 주 화면의 약관/거래기록/복원/도움말/새로고침을 ‘구독 안내’ 링크 하나 안으로 모았다. 안내 화면은 별도 모달을 겹치지 않고 같은 시트 안에서 이동하며 약관·판매자, 계약·거래기록, 구매복원·상태확인, 도움말을 연다. 펼침 안내는 한 항목씩 보이고 복원 진행 상태와 오류 시 명시적 재시도를 유지한다. 안내 진입은 구매 review ticket을 무효화하고 구매·복원은 시작하지 않는다. 안내 조회 중 거래기록 컴포넌트는 계정 작업 busy 전환에도 유지한다. 가격·월총33·30추가·자동갱신·취소·무료대안 요약은 주 화면에 유지한다.

녹음 패널 앞에 붙였던 AI 설명 블록과 큰 안내 버튼을 제거하고 말하기 탭 PageScroll 아래의 작은 링크 ‘AI 처리 안내·녹음·질문→OpenAI’로 옮겼다. 저장녹음·복구 화면도 안내를 하단으로 옮겼다. 피드백 버튼은 별도 안내/확인 페이지로 자동 이동하지 않고 해당 요청을 직접 진행한다. 상세 안내는 링크를 직접 누를 때만 읽기 전용으로 열고, 열람/닫기는 확인기록 저장·AI 요청을 하지 않는다. 실제 피드백 요청 탭에서만 기존 현재계정 확인기록의 저장·재조회·전송검사를 수행한다. 링크 문구에 전송 정보와 대상을 직접 남겨 숨겨진 문구만으로 확인을 처리하지 않는다. 기본 disclosure gate/계정격리/백그라운드 취소/중복전송 차단과 로컬 음성 보존은 유지한다.

최종 TypeScript PASS, 관련 10스위트/132PASS/0FAIL(서로 다른 테스트 경로만 합산). 직전 전체 회귀 검사와 이번 집중 검사 범위를 구분한다. UI 이동과 안내 표시만 바꿨고 의존성/Expo/서버/Play/키/유료자원 변경이나 실제 AI/구매 호출은 없다. 원본 소스 기반 합성 preview.html과 Chrome DOM을 확인했으며 실제 Android 배치 검증은 미실시. 내부 제공은 여전히1.0.2(71), 이번 수정은 미배포다. 증거는 대화 작업공간 artifacts/subscription-guide-20261020/{verification.json,changes.patch,tests-final.json,additional-tests.json,typecheck-final.log,preview.html}.


2026-10-20 첨부5102 재생줄 피드백 정정·구독 펼침 아이콘 제거(미배포): 사용자가 지칭한 버튼은 InitialStoryScreen의 실제 녹음 재생줄 ‘피드백’(speaking-submit)이다. 이전 합성 미리보기는 질문/재생줄 대신 ‘말하기를 마쳤어요/피드백 받기’ 패널을 임의로 만들어 중간 화면처럼 보이게 한 표현 오류였다. 해당 합성 패널을 제거하고 실제 InitialStoryScreen→RecorderPanel→AudioPlayback 컴포넌트 소스로 질문·듣기·다시녹음·피드백과 맨 아래 AI 처리 안내 링크를 재현했다. 녹음 메타데이터와 네이티브 효과만 합성 fixture이며 실제 기기 캡처나 재생 가능한 사용자 녹음으로 표시하지 않는다.

기존 수정본 실행 경로는 이미 사진의 speaking-submit→InitialStoryScreen.submit→현재계정 안내 확인/저장·runAnswer→learning pipeline으로 직접 연결되며 별도 피드백 시작 화면은 없다. onStorySaved 이후 저장된 결과 열람은 결과 화면이고, 별도 AI 처리를 다시 시작하는 화면이 아니다. 기본 처리·오류·계정·중복 차단 로직은 이번에 바꾸지 않았다. 실제 제품 코드 변경은 구독 안내의 약관/복원/도움말 버튼 앞 chevron3개 제거뿐이며 펼침 동작·접근성 expanded 정보는 유지했다.

TypeScript PASS, 실제 재생줄 onSubmit 호출/InitialStoryScreen 파이프라인·하단 안내·구독 UI 기존4스위트85PASS/0FAIL. 미리보기 DOM에서 ‘피드백’ 버튼과 하단 링크, chevron 미표시를 확인했다. 브라우저 스크린샷은 여전히 캡처 시간 초과여서 확보하지 못했다. 실제 AI·결제 호출0, 사용자자료/의존성/서버/Play 변경 없음. 내부 제공은1.0.2(71) 그대로이며 이번도 미배포. 증거: 대화 작업공간 artifacts/feedback-button-20261020/{verification.json,changes.patch,tests.json,typecheck.log,preview.html,preview-dom.txt}.


2026-10-20 미리보기 아이콘 정정·20:51 재설정 메일 조사: 앱 Icon/Feather 원본은 volume-2/eye/play 등을 이미 올바르게 지정했다. 에이전트 합성 HTML 렌더러가 미지원 아이콘을 모두 대각선 화살표로 대체한 오류를 고쳤다. 설치된 실제 Feather.ttf/glyphmap을 임베드하고 알 수 없는 이름은 실패하도록 변경했다. Chrome에서 글꼴 로드와 각기 다른 codepoint를 확인했다. 구독 안내 링크는 아이콘 없이 텍스트를 유지한다. 제품 소스 변경 및 재배포 없음.

사용자가 test.dksoft@gmail.com을 명시했고 첨부5104의 발신자 표시는 noreply@verory.firebaseapp.com, 제목은 비밀번호 재설정, 수신시각20:51이다. 원문 헤더/DKIM 검증은 미실시다. 재설정 링크/코드는 열거나 별도 기록하지 않았다. Cloud Logging 20:40~21:00KST의 GetOobCode/SendOobCode/ResetPassword 조회 결과0이었고 Identity Platform config GET200으로 monitoring.requestLogging.enabled=false를 확인했다. 따라서 기록 부재는 요청 부재의 증거가 아니며 요청 주체는 미확인이다. 로깅 설정은 바꾸지 않았다. 기존 소스에서 명시적 재설정 폼 제출 및 키보드 Done 외 자동 발송 경로는 발견되지 않았다. 이번 작업 실제 재설정 요청/메일발송/비밀번호 변경0.

Play 현재 검토 중 없음. 제출4 Alpha1.0.1(69)는10월20일14:55 제출,15:17 출시준비이며 관리형 게시 대기다. 내부 제공은1.0.2(71) 그대로다. 20:51메일을 Google심사/자동테스트에 귀속할 근거는 확보하지 못했다. Play/인증/서버 변경 없음. 미리보기 렌더러만 고쳐 앱 테스트는 반복하지 않았다. 증거: 대화 작업공간 artifacts/reset-mail-icons-20261020/{verification.json,activity-logging-config.json,icon-verification.json,browser-font-check.json,play-submission-4-dom.txt,preview.html}.


2026-10-20 가입자 연동 AI 호출 제한 배포 완료: 사용자가 비정상 OpenAI 호출 방지와 유료 가입자 수에 따른 자동 한도 확장을 요청했다. 기존 closed-beta 판매 서비스에만 VERORY_ADAPTIVE_AI_LIMITS_ENABLED=1을 명시 적용했다. 무료 풀48 API시도/UTC일과 유료 풀(검증된 활성 유료 계정 수×132시도/UTC일)을 분리한다. 132는 월33피드백×음성인식/최종생성2단계×실패여유2의 운영 상한이며 월 무료3/유료총33 원장은 변경하지 않았다. 중복 구매·기기는 계정 한 명으로 집계하고, pending/hold/expired/revoked/다른 상품은 제외한다. 취소됐지만 만료 전인 상태 및 grace는 기존 실제 권한 정책과 일치한다. 재검증 도중 verified 플래그나 로그아웃만으로 구독 계약 자체를 없애지 않는다. 이 집계는 용량 계산만 수행하며 모든 실제 유료 요청은 기존 새 Play 검증/월 원장/계정 참여 권한을 별도로 통과해야 한다.

실제 전송 직전 SQLite immediate 트랜잭션에서 무료/유료 풀·계정별 단계 한도(무료6/유료66)·계정 전체 기기 합산12회/분을 확인하고 증가시킨다. 재시작으로 횟수가 초기화되지 않는다. 당일 유료 용량은 관측한 최대값을 유지하여 만료/환불로 줄어든 구독자 때문에 이미 소진된 몫이 다른 가입자를 막지 않게 하며 UTC 자정에 새 날의 현원으로 다시 계산한다. 기존 설치별1/전체3 동시성, 입력크기·시간·출력제한·암호화 결과복구·멱등성·모델 고정·비밀키 경계는 유지했다. 명확한 전송 전 제한 실패는 사용분을 반환한다. OpenAI 자체 조직/프로젝트 RPM·TPM/크레딧/사용량 한도를 올리는 변경은 하지 않았으며, 키를 탈취해 이 게이트웨이 밖에서 호출하는 경우까지 차단하는 정책은 아니다.

TypeScript PASS, 전체213스위트/2402PASS/2SKIP/0FAIL. 기본 검사 외부망 차단 하에 합성 HTTP/SQLite로 무료 고갈-유료 격리,33회 몰아서 사용,유료 인원 즉시 증가,단계/총량 초과,다중기기,재시작,자정,철회/실패 정산을 검증했다. 로컬 account-verification 산출물 d2eb48da861b50c967f55c0751e7c4c07797f7b7f84b8adcdc2bdc87353a7a46을 현재서버9db551f와 비교해 서버8개와 env예시만 바뀐 것을 확인했고 GitHub 바이트 동일성을 검증했다. 게시 스크립트의 텍스트 줄바꿈 정규화로 첫 tree 검사에서 중단됐으나 브랜치 변경 전이었으며, 원시 바이트 보존으로 수정 후 검증 완료했다. 최종 commit5a070321a4d1e3a4421f56f86cf3ae08693a4232 / deploy dep-dbbmk5pjfumc7387ilk0가22:18:54KST Live. 기존 Render 서비스 srv-db9j7ndg1s2s738ts8mg의 고정 빌드 커밋과 env3개(자동한도1/ASR66/LLM66)만 변경하고 다른 변수/자원/키는 유지했다. Web Shell 읽기 전용 실행 설정+SQLite집계에서 adaptive=true,66/66,free48,동시성3,산출물 해시 동일 확인. 검증 시 활성 유료집계0이며 실제 결제/구독 변경이나 AI호출을 수행하지 않았다. /health 및 /readiness200. SSH는 시간 초과되어 검증 근거로 쓰지 않았다. 서버만 배포했고 앱 내부테스트는1.0.2(71) 그대로이며 앞선 UI 수정 미배포 상태다. 증거: 대화 작업공간 artifacts/adaptive-ai-limits-20261020/{verification.json,changes.patch,full-tests.json,server-publication.json,live-config-verification.json,render-live.png}.

인증 요청 로깅은 아직 미활성: 사용자는 로그 과금 가능성 및 이어서 Identity Platform 업그레이드를 승인했다. 기존 verory subtype=FIREBASE_AUTH에서 logging PATCH는400/OPERATION_NOT_ALLOWED(activity logging can only be enabled in GCIP)로 거절됐다. 기존 _Default30일 보관과 신규 Identity Toolkit 요청에만 적용되는 관련 메서드 제외필터는 준비·읽기 확인했다. 인증/로그 업그레이드 완료를 허위 보고하지 않는다. 콘솔 Blaze/현재MAU13/무료구간을 확인했고 되돌릴 수 없다는 최종 ‘새로운 인증으로 업그레이드’ 버튼을 사용자에게 직접 누르도록 안내·핸드오프했다. 업그레이드 후 logging PATCH+GET으로 true 확인하는 후속 단계가 남는다. 메일/암호/키/기존 로그인 방법 변경0. 재설정 링크를 열거나 원문을 저장하지 않았고, 향후 메타데이터만 조회하는 read-reset-activity.py를 마련했다. 증거는 artifacts/reset-mail-icons-20261020/{logging-enabled-verification.json,upgrade-handoff.png,read-reset-activity.py}.


2026-10-20 인증 기록 후속 완료(위 대기 상태 해소): 사용자가 핸드오프한 최종 버튼을 직접 완료한 뒤 콘솔에서 Authentication with Identity Platform을 확인했다. 에이전트가 업그레이드 최종 버튼을 대신 누르거나 별도 키/로그인 정책을 변경하지 않았다. 이후 승인된 logging PATCH가 성공했고 GET 읽기로 projectSubtype=IDENTITY_PLATFORM/requestLoggingEnabled=true, 기존 _Default 보관30일/관련 GetOobCode·ResetPassword·SetAccountInfo 필터 일치를 확인했다(활성화 시작22:25:59KST). 구독자 연동 AI 제한과 인증 요청 로깅 모두 완료이며 사용자 추가 업그레이드 작업은 남지 않는다. 활성화 이전 메일 요청은 소급 복구하지 못한다. 실제 메일/비밀번호 변경/AI 시험 호출0, 이후 메일 수신 시각과 로깅된 요청 종류·IP·클라이언트 메타데이터를 대조할 수 있으나 IP/클라이언트만으로 사람이나 심사자를 확정하지 않는다. 증거: artifacts/reset-mail-icons-20261020/{logging-enabled-verification.json,logging-enabled.png,reset-activity-metadata.json}, artifacts/adaptive-ai-limits-20261020/verification.json.


2026-10-20 인증 이메일 브랜드 정리 요청(제공업체 제한으로 미적용): 사용자가 verory 발신 주소 대신 매일 오픽 브랜드를 명확히 보이게 해 달라고 요청했다. 공식 Firebase 문서와 실제 Console에서 기본 주소 noreply@verory.firebaseapp.com, 템플릿 언어ko, 비어 있는 발신자 이름을 확인했다. 공개 설정의 Public-facing name은 이미 ‘매일 오픽’으로 설정되어 있어 %APP_NAME%은 그 이름을 사용한다. 기본 인증 제목은 ‘매일 오픽의 이메일을 인증하세요.’, 재설정 제목은 ‘매일 오픽의 비밀번호 재설정’으로 치환되며 기본 본문에도 앱 이름/팀이 들어간다.

인증 템플릿의 발신자 이름을 매일 오픽, 제목을 [매일 오픽] 이메일 주소를 인증해 주세요로 저장 시도했지만 Firebase가 ‘현재, 이 프로젝트에서는 이메일 템플릿 업데이트를 사용할 수 없습니다…Firebase 지원’ 경고로 거절했다. 인증 본문은 원래 disabled여서 임의 우회 편집하지 않았다. 재설정은 별도 정상 편집 항목이므로 이름/제목/HTML본문을 한 번 저장 시도했으나 같은 프로젝트 제한으로 거절됐다. 준비한 재설정 첫 문장은 ‘안녕하세요. 매일 오픽입니다.’, 제목은 [매일 오픽] 비밀번호 재설정 안내다. 업데이트 API로 제한을 우회하거나 서비스/프로젝트를 교체하지 않았다. admin config GET의 관련 템플릿 필드만 기록해 시도 전후 동일함을 확인했다. 따라서 변경 성공/새 발신자 적용이라고 보고하지 않는다.

발신 도메인 자체 교체에는 보유 도메인을 Firebase에 등록하고 TXT/CNAME 소유·메일 인증을 해야 한다. 사용자 보유 도메인 선택·DNS·SMTP·유료자원·키·로그인 정책·프로젝트 ID·앱/서버 배포 변경은 없다. 실제 인증/재설정 메일 발송·실제 링크 열기0, 템플릿 수신 테스트는 미실시다. Firebase 지원 제한해제 문의를 프로젝트ID·브랜드·경고문만 포함한 초안으로 준비했으며 외부 지원팀 전송은 별도 사용자 지시 전에는 하지 않는다. 증거: 대화 작업공간 artifacts/email-branding-20261020/{verification.json,email-config-before.json,email-config-observation.json,intended-templates.json,firebase-support-request.txt,template-update-blocked.png}.


2026-10-20 비공개 테스트 1.0.3(72) 소스 확정: 사용자가 커밋·푸시와 비공개 테스트 업로드를 명시 요청했다. 실제 최신 개발 저장소 codex/isolated-learning-transfer의 누적 앱/서버/테스트 변경을 함께 보존한다. Play Console 최신 업로드71/Alpha 제공68·승인대기69/내부 제공71을 확인한 뒤 미사용72로 app.json, appVersion.ts, Android Gradle의 1.0.3/72를 일치시켰다. 구독 카드 가격·추가30회/총33회·직접 결제 연결, 하나로 모은 구독 안내와 펼침 아이콘 제거, 실제 녹음 재생줄 피드백 직접 실행·말하기 하단 AI 처리 안내가 포함된다. 서버 가입자 연동 제한과 인증 요청 로깅은 이미 적용되어 있고 Firebase 메일 템플릿 변경은 제공업체 제한으로 미적용 상태다.

최신 기능 소스 전체213스위트2402PASS/2SKIP/0FAIL 기록을 유지하고, 이번 버전 변경 뒤 TypeScript PASS 및 버전/서명 빌드 게이트2스위트16PASS를 추가 확인했다. Expo 진단은 기존과 같은 패치3개 불일치(expo57.0.23/asset57.0.17/sqlite57.0.3)와 네이티브 설정 동기화 안내로19/21이며 의존성을 변경하지 않았다. 비밀키/개인DB/오디오/Firebase설정/로컬빌드 산출물을 커밋에서 제외했고 스테이징된 파일의 개인키·토큰 패턴 검사0건이다. 기존 외부 업로드키·기존 공개 Firebase클라이언트 설정을 재사용하는 로컬 arm64 서명 빌드를 준비했다. 이 기록 시점에는 아직 새 AAB 업로드/검토 제출 완료를 뜻하지 않는다. 증거: 대화 작업공간 artifacts/closed-v72-20261020/{checks.json,final-tests.json,staging-audit.json,source-freeze.json}, artifacts/adaptive-ai-limits-20261020/full-tests.json.


2026-10-20 비공개 테스트 1.0.3(72) 서명 빌드·업로드 후속: 소스 commit89ca3d576110f8afb8e30c16f9788d8b2645d879를 origin/codex/isolated-learning-transfer에 푸시하고 원격 해시 일치를 확인했다. 첫 로컬 네이티브 빌드는 Windows Ninja 260자 경로 제한으로 중단됐으며, 기존 C:/Temp/verory-account-candidate-native 짧은 캐시 경로 옵션으로 소스/키 변경 없이 다시 빌드해 성공했다. 서명 AAB SHA256=0287ed0c458c7f3cde8557e782d4b6e88086c363b46a0ee5b18496964ca98821, package=com.justspeak.app, version1.0.3/code72, debuggable=false, 기존 업로드 인증서 일치. 동결한 소스1333개 및 번들에 포함된 앱 소스198개·중요파일42개·아이콘30개를 원본과 비교했고 새 권한/개인DB/오디오/비밀서명자료 포함0건이다. 실제 기기 설치/실제 결제/AI 호출은 이번 검증에서 수행하지 않았다.

Chrome 기존 탭의 파일선택 전달이 지연됐고 새 탭에 같은 Alpha 초안을 복구하자 업로드가 정상 작동했다. 확장 권한을 에이전트가 변경하지 않았고 추가 사용자 설정은 필요하지 않았다. 기존 Alpha 비공개 트랙(4699491195921726534)에 새72 AAB와 한국어 출시 노트를 저장했고 Google 사전 검사를 통과했다. 검토 전송 접수 확인=False. 현재 Play 상태: 업로드·사전 검사 완료 / 검토 전송 접수 미확인 / 사용자 최종 버튼 실행 대기. 테스터 제공 확인=False. 최종 전송 확인 버튼을 자동 입력/브라우저 기본 입력으로 실행해도 제출 전 화면으로 돌아와 접수를 확인하지 못했으므로, 열린 확인창을 사용자에게 직접 실행하도록 핸드오프했다. 검토 중/출시 준비와 실제 테스터 제공을 구분하며 업로드만으로 검토 접수·배포 완료라고 기록하지 않는다. 기존 테스터/국가/프로덕션·공개테스트/내부71 설정은 변경하지 않았다. Firebase 메일 템플릿 브랜드 수정은 제공업체 제한으로 계속 미적용이며 준비한 지원 문의는 보내지 않았다. 증거: 대화 작업공간 artifacts/closed-v72-20261020/{candidate-verification.json,build-identity.json,build-success.log,play-result.json,play-result-dom.txt,play-result.png}.


2026-10-21 비공개 테스트 검토 접수 확인: 사용자가 최종 전송 버튼을 직접 완료했다고 알렸다. Play Console에서 Alpha ‘매일 오픽 1.0.3 (72) 구독·피드백 흐름 개선’이 ‘검토 중인 변경사항’에 표시되는 것을 확인해 이전 접수 미확인/핸드오프 상태를 해소했다. 아직 승인 또는 테스터 제공 완료를 뜻하지 않으며 기존 관리형 게시 설정을 유지한다. 사용자가 메일 문구 변경은 일단 보류하도록 지시했으므로 템플릿 재시도·지원 문의·도메인 변경은 진행하지 않는다. 앱/서버 소스·AAB·의존성·사용자자료 변경은 없고 배포 상태 문서만 갱신한다. 증거: 대화 작업공간 artifacts/closed-v72-20261020/{play-result.json,play-review-confirmed-dom.txt,play-review-confirmed.png}.


## 단어카드 스프링 제거·화면 맞춤 보완 — 2026-10-22 (미배포)

사용자 요청으로 2026-10-21의 스프링/상단 고정 축/겹친 종이 표현을 제거했다. 정답 공개·다음 문제에 독립 카드가 위로 이동하며 살짝 기울어지는 280ms 모션을 적용하고 카드 영역 안에서 잘라 상단 제어를 덮지 않게 했다. 버튼과 누적 횟수 문구는 어렵네 / 쉽네다. 기존 easy/hard 저장값과 누적/3회 졸업/재학습/멱등성은 유지한다.

카드 모드는 바깥 목록 스크롤에서 분리해 남는 높이에 맞춘다. 정답 공개 전부터 하단 평가 공간을 글자 배율에 맞춰 확보하고 검색은 아이콘으로 접는다. 실제 줄 높이를 측정해 글자를 기본26/18에서 최소18/14까지 맞추며 시스템 글자 배율은 보존한다. 최소 크기로도 넘치는 긴 내용/큰 글자/작은 화면만 본문 스크롤을 허용하고 문제 전환마다 맨 위로 복귀한다. 선택한 주제는 가시 영역 중앙으로 이동한다.

검증: 주요 UI 변경 후 전체224묶음/2495 PASS/2 기존 skip/0 FAIL. 이후 텍스트 측정이 높이 측정보다 먼저 오는 경우를 보강해 최종 단어장3묶음/20 PASS와 소스 범위 TypeScript PASS를 확인했다. 두 실행의 건수를 합산하지 않는다. 기본 tsc는 다른 작업의 dist/beta-gateway 생성물 변경 때문에 실패해 프로젝트 설정을 바꾸지 않고 별도 tsconfig로 실제 TS 소스를 검사했다. Expo 의존성 오프라인 PASS, Doctor는 기존 native/app.json 동기화 안내1건으로20/21이다.

이번 수정의 에뮬레이터 시각 재검증은 미완료다. 전용 읽기 전용 AVD/합성 DB/실제 공통 헤더와 하단 탭 크기의 화면을 준비했지만 메모리/부팅 지연과 화면 밖 창의 캡처·입력 위치 문제로 중단했다. 이전 스크린샷을 새 수정의 증거로 쓰지 않는다. 다른 기능 소스·개인 자료·녹음·서버·버전·빌드·배포는 변경하지 않았다. 근거: 대화 작업공간 artifacts/vocabulary-refinement-20261022/{README.md,changes.json,validation-summary.json,source-full-tests-final.json,final-target-tests.json}.


## 단어카드 시각 재확인 — 2026-10-22

단어장만 별도 읽기 전용 Android16/API36 에뮬레이터와 전용 합성 DB에서 재확인했다. 실제 단어장 컴포넌트/공통 헤더와 정식 하단 탭 크기를 사용했다. 기본 글자360×780dp·320×640dp 및 글자150%의360dp에서 짧은 카드와 평가 버튼이 함께 보였고, 정답 공개 전후 카드 경계 유지·스프링/고정축 제거·상단 제어를 덮지 않는 실제 위쪽 넘김을 네이티브 녹화로 확인했다. 긴 예문은360dp에서 전체 표시,320dp에서는 최소 글자 크기를 유지하며 본문만 스크롤됐고 평가 후 새 문제 시작 위치로 복귀했다.

남은 P1:320×640dp·글자150%에서 공통 헤더 및 언어/외운 표현 영역이 줄바꿈되며 카드 본문이 사라지고 횟수만 보인다. 평가 배너가 추가 높이를 사용하므로 전체 앱의 정확한 경계 검증과 구분하되, 본문 최소 읽기 공간을 보장하는 보완이 필요하다. 이번 시각 작업에서 수정하지 않았다. 실제 폰/가로모드/프레임률은 검증하지 않았다. 제품 소스4개는 평가 전후 해시 동일, 다른 기능·개인DB/음성·버전·배포 변경 없음. 근거는 대화 작업공간 artifacts/vocabulary-visual-recheck-20261022/{REPORT.md,result.json,flip-detail.mp4,source-audit-final.json}.


## 단어카드 작은 화면·큰 글자 본문 보완 — 2026-10-22

320dp·글자150%에서 본문이 사라지는 P1을 보완했다. 단어장 아래의 실제 가용 높이를 측정해 카드 공간이 부족하면 목록복귀/현재주제/설정 한 줄 상단으로 접는다. 검색·한 줄 가로 주제·영어/한글 먼저·외운 표현은 안전영역/키보드를 처리하는 별도 카드 설정에서 조작하고 학습으로 복귀한다. 일반화면은 기존 가로 주제·언어 제어를 유지한다. 작은 카드 여백을 줄이고 시스템 글자 배율·가독성 최소 크기·예외 본문스크롤·고정 평가 공간을 보존한다. 검색창을 펼친 동안 키보드 높이 변화로 입력창이 교체되지 않게 했다.

실제 전용 Android16/API36 에뮬레이터에서320×640dp·글자150%의 짧은 영어 문제/한글 정답/평가 버튼·설정/주제/언어 변경·긴 한영 본문 끝까지 스크롤·다음 문제 맨위 복귀·위로 넘김을 확인했다. 360dp·글자100% 기존 상단도 확인했다. 합성7표현/별도SQLite만 사용했고 평가 배너가 추가된 독립 화면이므로 전체 앱 통합/실기기 성능 검증으로 확대하지 않는다. 마지막 검색키보드 가드는 자동검사로 검증했고 이후 에뮬레이터가 종료돼 해당 키보드 동작의 기기 재확인은 미수행이다.

검증: 최종 단어장3묶음/23 PASS, 소스범위 TypeScript PASS, Expo 의존성 오프라인 PASS, Doctor 기존 native/app.json 안내로20/21. 주요 변경 후 전체226묶음/2518 PASS/2 skip을 확인했지만 이후 최종 전체 실행은2532 PASS/2 skip/4 FAIL이다. 실패4건은 설정/문항 카탈로그로, 동시 변경된 두 소스 및 그대로인4개 테스트 해시를 확인했다. 작업 시작 시점 설정/카탈로그 사본에 최종 단어장을 적용한 대조에서는 같은4묶음/52 PASS다. 전체 통과로 표기하거나 실행 건수를 합산하지 않는다. 다른 기능은 수정하지 않았다.

제품 변경은 단어장 화면2개와 관련 화면 테스트1개. 공통 헤더/개인DB·음성/복습 스키마·3회 졸업/서버/버전/빌드·배포 변경 없음. 근거는 대화 작업공간 artifacts/vocabulary-compact-20261022/{REPORT.md,validation-summary.json,source-final-tests.json,feature-final-tests.json,baseline-control-tests.json,concurrent-source-comparison.json,source-audit-final.json}.
