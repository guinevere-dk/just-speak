# RELEASE-004 — 2026-11-16 출시 준비 결과

상태: **REVIEW / INTERNAL_TEST_AVAILABLE / PARTIAL / PRODUCTION_NO_GO**. **v89(1.1.10)이 2026-11-16 08:49 KST 기존 내부 테스터에게 제공됐다.** 운영 비용통제·전체 백업/복구와 소유자의 실제 앱/구매 검증은 남아 있다. 자체 최종 PASS 판정을 하지 않는다.

## 지시와 범위

사용자가 2026-11-16 06:42:53 KST부터 6시간 동안 남은 준비를 진행하고 내부 테스트까지 준비하도록 직접 지시했다. 기존 무제한 빌드·수신 승인을 적용하되 시도당20분·작업공간10GiB·최소 여유8GiB+128MiB·증거 보존 조건은 유지했다. Production/Alpha·테스터 명단·Render 배포·운영 DB/키 백업/복원·실결제·추가 유료 AI·유료 자원·삭제는 수행하지 않았다. 기존 비밀번호 관리자에 복호화 키를 별도 보관한다는 사용자 선택은 유지하며 실제 키 생성/보관은0이다.

기준 협업 SHA `ff7ef3e8fe35d49b2f4ae5e8c8b37c7be12a528b`, 서버 후보 `753e4bf80ebe4db99e2e0b5e23b48afb050e6bee`. 모델 이름/추론 수준은 런타임에서 독립 확인하지 않았으므로 새 지정 모델로 전환했다고 주장하지 않는다.

## 내부 테스트와 앱 후보

- 기존 서명 v88(1.1.9)을 **1회 업로드하여 06:58 KST 내부 테스터 제공**. 기존 내부84 이후 release54. AAB26,418,882bytes, SHA256 `80b534b4d660add400126467368bd3aeb502eafbcab3a4f8debcc3412d0e7742` 재확인. 재빌드/재서명0. [내부 트랙](https://play.google.com/console/u/0/developers/5516672297480411452/app/4973768779653733615/tracks/4700984984265510346?tab=releases).
- 관리자 v2 앱은 별도 `release/internal-admin-89-20261116`, **0981bf78fd55dea8c6f3a46e98c14842216666aa**, **1.1.10(89)**. 동결88의 고지·서명정책·의존성·lockfile을 유지하고 선택한 관리자 앱 코드와 버전만 반영했다. 서버가 budgetAdmin capability를 제공하지 않으면 v1 읽기 전용으로 돌아간다. 이메일만으로 관리자 권한을 부여하지 않는다.
- 앱 관련12 suites/190 PASS/0 FAIL/0 SKIP, 전체 TypeScript PASS. 시험 JSON SHA256 `7df32aa276e8b7a02dfceb4c17fe2d4230c1842eeac0d586e6932137a5096041`. UI180초 자동 중단, 실제180.250초 원본 보존 및 중복중단 방지를 확인했다. 실제 사용자 기기 QA·구매·AI E2E는 수행하지 않았다.
- 신규 빌드 공개 준비31,753파일/1,696,338,902bytes. 기존 성공88 작업공간을 수정하지 않고 검증된 공개 입력만 새 root에 복사했다.
- R1은 PS5 JSON 배열 해석의 `V89_INPUT_COUNT`로 wrapper/Gradle/서명/비밀입력0에서 중단. 원본 실패 영수증 SHA256 `ceb97ee058995de97aace88a33954e5271df2cf92ada7f56fa366a90da144a49`. PS5/PS7 31,751행 회귀를 통해 수정했다.
- R2 계약SHA256 `f9ed3034f88d42e3f17a275df953b8cd5bf19016ff609d0313e2b0c956d974db`. 공개 파일 재복사0, 새control4파일. 실제 Gradle1회는9분21초/282tasks executed로 성공했지만 wrapper 후검사는 PS5의 unquoted `-J-Duser.language=en` 인자 분리로 실패했다. 기존 영수증의 WRAPPER_FAILED와 null 호출 필드는 보존한다. 올바른 argv의 독립 공개 검증과 후속 영수증으로 실제 결과를 결합하며 다시 빌드하지 않는다.

### v89 독립 실물 검증

**SIGNED_AAB_ARTIFACT_VERIFIED / POST_FAILURE_AAB_ARTIFACT_VERIFIED**. 실제 AAB26,437,077bytes, SHA256 `b93fc58012b3825d6d02196092e37973078269395c054a8f49bedc383c5d9b19`. 신규 빌드1회·후속 재빌드0, 독립검증에서 개인키/암호/Firebase원본/Gradle/서명/기기접근0. canonical의 신규 `artifacts/internal-admin-v89-signed-20261116/Maeil_OPIc_v89_1.1.10_internalPlayRelease_signed.aab`에 같은 byte를 보존했다.

- package `com.justspeak.app`,89/1.1.10,min24/target36,debuggable/testOnly/allowBackup=false.
- ZIP1546개 CRC전부읽음, payload1543개 모두기대인증서서명/unsigned0, ARM64만17native libraries, Hermesbytecode3,041,112bytes. 공개Firebase리소스6개가Alpha87과일치(본문비출력).
- upload signer `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0`. jarsigner strict exit4와self-signed/chain/timestamp/JarInputStream 경고보존, 무경고PASS아님.
- 현재source/Node29,360파일·이전공개31,351파일 SHA 및 동결refs3개불변. 실패R2receipt SHA `a918e7a044c54003770b10701f3d66e7d820c3401606a7d150c6855e749ae563` 보존.
- 실제artifact검사receipt SHA `0077cf00a8f1c53d1833e12bf580c6c1f3c1d4dd1c05fb44aa75548e6f594543`. [실물·실패보존증거](RELEASE-004-OVERNIGHT-20261116-AAB-EVIDENCE.json).
- `AAB_READY=false`는 전체 출시/기기/서버 관문 미해제를 뜻한다. 실제 AAB가 없다는 뜻이 아니다. 내부 트랙 제공은 사용자의 이번 직접 지시 범위에서만 진행한다.

## 비용 통제 후보의 진전

기존 운영 비용을 신규 장부에서0으로 시작하는 위험을 줄였다. 실제 Costs reader가 읽은 프로젝트/월/관측시각/금액을 준비한 뒤 정확한 불변 영수증에 승인하는2단계 대사를 구현했다. 승인 대기 중 새 조회·다른revision·재시작·만료면 이전 승인을 재사용하지 않는다. 월 비용과 보수적 당일 비용 바닥만 가산하고 구매 잔액·무료 횟수·환불 부채는 쓰지 않는다. 미정산0·HOLD·동기화idle·세대·owner·project·기간을 검사하며 HOLD를 자동 해제하지 않는다.

Account의 `budgetMaintenance`는 같은 runtime 내부의 비열거·동결된 로컬 포트다. HTTP route·공개 snapshot·앱 응답에 포함하지 않는다. 동일 reader/원장과 현재binding을 사용한다. 실제 사람/인스턴스 승인 callback은 아직 운영에 연결하지 않았다. 이 포트의 존재 자체가 관리자 인증을 보증하지 않는다.

| 검증 | 결과와 한계 |
|---|---|
| 비용 분리 최종시험 |13 suites/234 PASS/0 FAIL/0 SKIP, JSON SHA256 `7d8a4a6531820e032d40443b4302744b6390a58c0ad189ff11a75bd98417f44b`|
| Account 로컬 유지관리 연결 |신규19 + 기존 runtime/config48 + HTTP admin7 =74개, TypeScript PASS. 이전234와 겹치는 회귀를 전체 합계로 더하지 않음|
| 초기 실패 보존 |loopback EACCES 및 native exit -1073740791/빈 로그 실행은 PASS 수량에서 제외. 제한/실행 프로파일을 구분한 좁은 재검증 결과만 채택|
| 운영 한도 |이전 실제429/project_spend_limit_exceeded 및 cap/경고$20 복원 증거 유지. 이번 provider/API 한도 변경·유료 모델 호출0. 공식 최신 청구액과 조직/프로젝트 가용액은 여전히 UNKNOWN|

무료 KST 월3회·무기한 구매 횟수권·기존 정산/삭제 기록·UI180초와 약간 초과한 실제 원본 보존 정책을 변경하지 않았다. 과거 월 총33/12,900원 메타데이터를 현행 구매 계약으로 새로 활성화하지 않았다.

## 배포 전 순수 설정 검사

최종 설정 구현 **db20ed488b2ad497291daaa45e3ebd51b307b2c2**는 실제 Account의 순수 parser/초기 교차검사를 재사용한다. 패키지에 포함된 고정 `checkManagedBudgetDeployment.cjs --validate-runtime-config`로 owner/project 형식·정책·요율 구조·무료 전환 날짜·초기 binding을 검사한다. 임의 모듈 경로를 받지 않고 값 대신 고정 공개 코드만 출력한다. 기존 runtime 전체의 eager SDK import를 없앴다는 뜻은 아니다.

**Jest9파일/208 PASS, Node11 PASS, TypeScript PASS**. 여러 실행 stdout의 파일별 최종 집계이며 단일 raw JSON은 없다. 신규 시험의 최초 NODE_ENV 타입 오류를 수정한 뒤22시험이 통과했다; 최초 실패를 최종 통과 수량에 더하지 않는다. 앞선 비용·runtime 회귀와 겹치므로 전체 합계에 누적하지 않는다. 미커밋 패키지의179 payload SHA/합성 CLI2회 검증을 먼저 수행했고, 최종 커밋에 결속한 패키지는 별도 영수증으로 기록한다. 초기 순수 검사만 VERIFIED가 될 수 있으며 `FULL_RUNTIME_CONFIG_VALIDATION=UNKNOWN`, `deployment=NOT_APPROVED`, exit2는 유지한다. 실제키권한·FFmpeg·DB·영속마운트·공급자 호출은0이다.

최종 커밋에 결속한 패키지 검증도 완료했다. Account `c25a459861211d0c3797ed09c1b9617fb81e95bfcba952630f2e212a634c5010`(180파일/1,774,217bytes), Gateway `63d3a2fdd71de6345d572773f3f91241b0513881aebb0520b0400af51db2c914`(178파일/1,752,733bytes). 각 manifest·commit blob·개별payload SHA 및 standard `:memory:` SQLite check PASS, Account 강한CLI 합성정상/실패2회 확인. clean install·실제Linux FFmpeg·전체AI-approved runtime 또는 운영환경 검증이 아니다. [최종 패키지 증거](RELEASE-004-OVERNIGHT-20261116-FINAL-PACKAGE-EVIDENCE.json), SHA256 `340b9019d7e10b23e2c8b926e58a6c54c199c507030f1e33d684e83c8a6afd37`. 이전4b패키지증거도 보존한다.

[실행 범위와 한계](https://github.com/guinevere-dk/just-speak/blob/db20ed488b2ad497291daaa45e3ebd51b307b2c2/docs/AI_BUDGET_CONFIG_PREFLIGHT.md).

## 백업·복구 후보의 진전

실제 운영 자료를 열기 전 경계를 구현했다. 정확한 source/artifact/service/instance/boot 및 순번에 결속한 같은 OS uid 전용 UNIX0600 제어, cold HOLD와 명시적 활성화, timeout 뒤 실행 중 작업이 있으면 writer를 닫지 않는 동작, 외부 신뢰 manifest 전체 SHA 및 링크/파일 집합 검증을 추가했다.

readonly SQLite backup API는 전체 writer 중단 영수증과 정확한 목록을 요구한다. 원본 live DB 단순 복사·VACUUM·checkpoint·정리는 하지 않는다. 합성 키의 AES-256-GCM 봉투, 세대/AAD/해시 검증, 메모리 clear 및 합성 PC 사본 대조를 구현했다. 실제 보관함과 인증된 외부 PC 전송·전체 운영 fence는 아직 연결되지 않았다.

- 확대 로컬16 suites/320 PASS/0 FAIL/5 SKIP, JSON SHA256 `36ad0b54486f2fe8e987f2ec29d8456054e81cf22bc5cec052c021bf9727a391`. 뒤에 승인만료1건을 추가한 launcher18시험 PASS. 중복 수량을 합산하지 않는다.
- Account 원본120파일의 실제 본문 차이0(51raw같음/69CRLF정규화같음). 유지관리 변경9파일을 제외한111compiled JS LF동일. 운영의30일 refund sweep AST SHA `74a2069ca1195d6a053a89ce397a076687d8442fbde3203f42b3650fc9fd839b` 보존.
- [Linux 수동 CI](https://github.com/guinevere-dk/just-speak/actions/runs/43772997188) **1회/attempt1 성공**, 자동retry0. 실제 UNIX socket·sameuid·재시작HOLD·변조거부·SQLite backup·암호문/키 대조. Account cold-HOLD만, Gateway 원본mock runtime만 실행했다. actual AI-approved Account 또는 운영복구의 PASS가 아니다.
- workflow `15e70ef0869d001838d7219dedb1da8004735e33`는 기본 브랜치에 승인 작업 전용 신규1파일만 추가했다. protected=false, rulesets조회403(플랜미지원)을 성공으로 오인하지 않았다. 기존 workflow/보호정책 변경0. 준비job만 read checkout/persistfalse, 실행job permissions{}·checkout없음·공개artifact만 수신.
- Node24.15.0/ABI137, 실제 native SQLite, 실행runtime는 별도 network/PID/mount namespace·비root·readonly입력·256MiBtmpfs·180초 경계다. 준비단계 공개 다운로드의 완전한 네트워크 bytes/절대저장peak는 UNKNOWN. runtime 외부요청0/의도적canary차단1.
- CI job14초+15초,전체37초. 포함compute$0.50→$0.52/$12,할인$0.52,관측billable**$0**. 계정Actions예산$0/Usageblocked 유지,설정변경0. 확정청구서가 아닌 UI관측이다. Node20선언Actions가host에서Node24로실행된경고2건을 보존한다.
- [Linux 안전 증거](RELEASE-004-OVERNIGHT-20261116-LINUX-EVIDENCE.json), [패키지 증거](RELEASE-004-OVERNIGHT-20261116-PACKAGE-EVIDENCE.json), [운영 조회](RELEASE-004-OVERNIGHT-20261116-RENDER-EVIDENCE.json).

## 실제 운영 관측과 남은 출시 조건

Account live `4e1b54c6ebf53bd7ef6f347be3e65441c829563e`, Gateway live `2c7e5c970cdf95a587178ed988dee1d6b2ada609`; 각1instance/512MB/0.5CPU/영속disk1GB/자동배포off. 두 `/readiness`07:22:31KST HTTP200/ready. 24시간지표의Gateway502한건 원인UNKNOWN. health성공은 새후보 운영 적용이나 부하 안정성 증거가 아니다. 환경변수본문/키/DB/개인녹음 조회0.

최우선 P0는 **기존 운영 비용·금전 원장을 보존한 단일 Account 비용 권한의 안전한 운영 연결**이다. 후보와 합성검증은 진전했지만 운영 적용은 아직 없다.

1. 전체 AI-approved runtime/실제Linux FFmpeg·영속디스크·공식Costs·owner/instance승인·Gateway독립유료호출OFF를 검증한다. 새 후보를 바로 배포하지 않는다.
2. 전체보존목록·모든writer·기존데이터키세대·보관함·PCprivateACL·인증전송을 연결하고 소유자입회정비에서 암호화백업/격리복원을 검증한다. **승인만 남은 상태가 아니다.** 실제키생성·전송·백업·복원0.
3. 운영전환 범위/되돌리기를 검토한 뒤 후보연결 및 기존비용대사/HOLD해제. 이후 사용자가 예정한 내부기기·결제·한도연동시험을 수행한다. Production공개는 별도판정이다.

**PUBLIC_COST_CLOSURE=false / BACKUP_READY=false / RESTORE_READY=false / PRODUCTION_NO_GO**. TASK026/028·Track B HOLD. 새TASK 발행0.

## 구현 커밋 구분

- 앱89: `0981bf78fd55dea8c6f3a46e98c14842216666aa` / 별도앱브랜치.
- 복구 control/capture: `c5c8c3cd79c98d97d5dcebb804d680d05a3c92d5`.
- 비용 대사: `8e970a87a5402fed56dc277439a8330a3b31ad54`.
- Linux workflow/probe: `ce64a6e1373bb25799ed70a5a81f24fa30a55f57`, 실행당시 helper `c5c8c3c`.
- 로컬 유지관리/이전 artifact guard까지: `4b7b6c9ee742730861e2e0754375ce73faf3e24d`.
- 실제 빌드 후 독립검증 코드: `819099beb3db6cd952e609cd13e300dffc7b8e75`, Python40 PASS. 미래 wrapper 생성의 JVM 옵션 quote만 수정했고 이미 사용한 wrapper는 불변이다.
- 서버 순수 사전검사: `db20ed488b2ad497291daaa45e3ebd51b307b2c2`.

## 내부 배포 최종 확인

- **v89 업로드1회/내부 출시1회**, release55, 08:49 KST `내부 테스터에게 제공됨` 직접 확인. [실제 release55](https://play.google.com/console/u/0/developers/5516672297480411452/app/4973768779653733615/tracks/4700984984265510346/releases/55/details).
- Play는89(1.1.10)/min24/target36/ARM64를 수락했다. 지원기기 증감0, 난독화 mapping 없음 경고1/출시차단오류0. 새 key/app signing 변경0, 기존 내부v88 이력보존, 다른트랙/테스터목록변경0.
- 이번 전체는 기존v88 재사용업로드1 + 신규v89업로드1이다. 최신 내부제공은89다. Play 제공상태는 실제기기 업데이트완료나 E2E통과를 뜻하지 않는다.
- [내부테스트 확인순서](../../docs/INTERNAL_TEST_89_HANDOFF.md). 새서버후보 미배포이므로 v89에서도 기존서버의 v1읽기전용 fallback이 예상동작이다. v2자동한도 기능이 운영에 적용됐다고 안내하지 않는다.

## 최종 보존·검증·종료

- 정본 `npm run workspace:check` PASS(v88/기준경로/계보). 격리후보의 exit1은 정본경로 guard이며 정본성공과 분리한다. TypeScript/해당시험/diff 검사 통과.
- 대상소스와 새보고서의 비밀키PEM·인증URL·API키형식·개인절대경로 검사. 검출3곳은 기존 배포콘텐츠의 개인경로 **금지 정규식1** 및 **합성키 시험2**이며 실제비밀값아님. 원시로그·9개사용자첨부·기존별도pilot3파일은 stage하지 않는다. 보존입력·원본refs3개불변.
- 저장공간은 변경영역의 크기/영수증만 확인하고 정리삭제0. R2 root시료peak4,955,078,070bytes;08:50KST C여유20,722,323,456bytes. 전체볼륨변화는 root크기/삭제확보량과동일하지않다. 호스트수신16,756,667bytes는관측하한이며 다른트래픽포함가능, 무제한수신승인하의계수한계를보존한다. 기존/실패캐시·AAB·검증입력은보존한다.
- 구현·새앱·defaultworkflow와 협업보고의 커밋을 구분한다. 최종보고 커밋 자신의 SHA를 본문에 사후삽입하지 않는다. 일반push후원격SHA를별도로대조한다.
- 6시간한도 안에서 내부배포·후보검증까지 마쳤다. 추가 운영 단계는 소유자 입회와 검토된 연결·보존 조건이 필요해 시작하지 않는다. 이 작업용 반복자동화만정지하고 새TASK는발행하지않는다.
