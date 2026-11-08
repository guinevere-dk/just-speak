# RELEASE-004-PUBLIC-CAPACITY-10 — REVIEW

2026-11-08 KST. **PARTIAL / PRODUCTION_NO_GO / AAB_READY=false**. 조사·설계·합성 검증 한정.

**500명 정상 무료 이용의 추정 기초비는 월9.3~10.6만원이지만, 월16만원은 스트레스와 미사용 유료권 공급까지 보장할 예산이 아니다.** 초기 운영 안전자금은 **8개월320만원＋기존/신규 미사용 횟수권 제공 충당금**을 권고한다. 실제500명 공급능력·현재 인원·단가분포는 아직 미검증이다. 예산을 올렸다고 서비스 제공 권리가 자동으로 충족되는 것은 아니다.

## 기준 교정 및 실제 변경

- 최신원격 `0e9a02e007bab01b70926130077c7f8df197071c`로 clean/ff-only 동기화(기존09 뒤2커밋), CURRENT의10 READY와 지시서167줄을 읽었다. AGENTS/PROTOCOL·판매전환·07/08/09 보고서를 대조했다.
- **내부 승인500명·월무료3회·기간없는5/15/30회 비구독상품**으로 계산했다. 09의1000명/월33회 구독 매출 전제는이번에폐기했다. 구독inactive는이번사용자확정정책이며, 실시간Play재조회/상품변경을했다는뜻은아니다.
- 실제제품소스 변경0. 후보 `e040fe2240a8167e478e4b2b7ac23bcada154d6b`, 앱88/기존runner/server·증거 보존. 추가된CJS는공식보고서아래 조사계산/합성fixture이며제품에서import하지않는다.
- 필수산출물: [COSTS240행](RELEASE-004-PUBLIC-CAPACITY-10-COSTS.json), [API MATRIX](RELEASE-004-PUBLIC-CAPACITY-10-API-MATRIX.md), [WAITLIST DESIGN](RELEASE-004-PUBLIC-CAPACITY-10-WAITLIST-DESIGN.md).
- 재현자료: [비용계산기](RELEASE-004-PUBLIC-CAPACITY-10-COST-MODEL.cjs), [합성fixture](RELEASE-004-PUBLIC-CAPACITY-10-SYNTHETIC.cjs), [합성결과](RELEASE-004-PUBLIC-CAPACITY-10-SYNTHETIC-RESULT.json), [비밀제외운영관측](RELEASE-004-PUBLIC-CAPACITY-10-OBSERVATIONS.json).
- 조사·합성증거 커밋 **`b760f81cfc83ee2d175bceb1c7429f13dc770ac6`**. 제품 구현 SHA는 기존e040fe2 그대로이며 조사prototype을제품통합구현으로표시하지않는다.
- 최종 비용·6개월이연/무기한미사용 의무숫자 확장 커밋 **`dec71b175ff006b8338bbdc23d5045bc0c66ee69`**. JSON각240행에즉시/6개월후/미사용잔액3가지 timing 산출이포함된다.

## 운영·코드 감사

| 항목 | 상태 | 확인 사실 / 남은 경계 |
|---|---|---|
| 두서비스배치 | VERIFIED | Account4e1b54c6ebf53bd7ef6f347be3e65441c829563e,Gateway2c7e5c970cdf95a587178ed988dee1d6b2ada609. MCP/UI재확인,각0.5CPU/512MB×1·1GB /var/data·autoDeploy off |
| 디스크실점유 | VERIFIED(표시값) | Account**2.2MB**,Gateway**0.6MB**:11월8일10:33/10:34UTC Disk Usage tooltip. 반올림시점값이며정확한bytes/DB별크기아님. [Account](https://dashboard.render.com/web/srv-db9j7ndg1s2s738ts8mg/disks), [Gateway](https://dashboard.render.com/web/srv-dapr62s9v7es739l8ejg/disks) |
| disk API | VERIFIED / UNKNOWN | GETdisk-usage/disk-capacity공식문서확인. MCP metricTypes enum에disk없어UI로조회. 직접API정확byte값은미취득,권한확대/키열람0 |
|24시간실부하 | VERIFIED |11월7일12:00~8일12:00UTC·hourly25점. Account maxCPU0.00039465core/RAM96,563,200bytes,Gateway0.00028903core/RAM59,142,144bytes. HTTP count반환합9/6,bandwidth반환합0.46406/0.00354MB. 라벨/샘플집계이며모든billing트래픽/AI실사용으로해석안함. latency배열빈값→실제p95 UNKNOWN |
| snapshot | VERIFIED / UNKNOWN | 양서비스각7개날짜의snapshot메타데이터표시(11월2~8일). 복원실행/SQLite일관성/독립외부백업·책임자는UNKNOWN |
| 실제approved수·paid잔액·billing profile | UNKNOWN | 운영DB/행·env값조회금지준수. 과거판매문서의5계정/구독만료이력은현재인원증거아님 |
|500명원자승인/대기 | FAILED(제품) | 현재제품에전역정원/대기권한통합없음. 합성singleDB패턴만검증 |
| OpenAI cap |09증거유지 | 조직enforced$15·projectcap없음. 이번OpenAI설정화면/키/관리API호출0,현재값변경없음. 실제프로젝트키연결UNKNOWN |
| 공통비용/기동HOLD | FAILED(운영) |07/08미배포·Gateway독립paid가능경로잔존. FFmpeg/counter/기동HOLD/수동복구/알림미통합 |
|16만원/500명공급 | ESTIMATED / FAILED(보장) | 정상가정은가능,2x·3x/환율·유료이연의무에서초과. 현조직$15로월무료1500회도계획상부족 |

이번에는Render의비밀이없는Disk페이지만탐색했고Environment·Shell·고객로그·DB·이전거부필드구조를조회하지않았다. MCP는메타데이터/집계metrics만사용했다. Render Monitor/OpenAI Docs 지침 적용,기존승인워크스페이스재사용.

### 권리·AI 실행 경로

| 이번 확정 판매 정책 / 코드 catalog | 지급 | 가격 | 만료 |
|---|---:|---:|---|
|verory_coaching_5|5회|2,900원|없음|
|verory_coaching_15|15회|6,900원|없음|
|verory_coaching_30|30회|11,900원|없음|

구독monthly-33은INACTIVE로제외했다. 위표는지시서와creditPacks.ts/판매전환문서의일치이며이번실시간Play상품조회가아니다. 현재승인자수/미사용paid잔액을정확히검증하려면운영자의비밀제외집계가필요하다. 운영DB실조회가필요한경우는별도명시승인을요청해야하며이번에는조회하지않고UNKNOWN으로남긴다.

Firebase token verifier는매요청 `verifyIdToken(raw,true)` 및aud/issuer/uid/revoked/email_verified를검사한다. 하지만인증UID는서비스승인자또는고유한사람을증명하지않는다. 현재계정exchange/ledger연결앞에정원권한이없으므로로그인과무료지급분리가후속P0다.

`SqliteCreditPackLedger`는별도credit-packs.sqlite에서account/purchase/recovery/job원장을영속화한다. 월무료3회는UTC가입기념일경계에서갱신,구매5/15/30회는만료없음. free잔여를우선예약하고그뒤구매권을FIFO로예약한다. job(account_id,job_id)PRIMARY KEY와fingerprint/result receipt가중복을막는다. reserve→정상결과complete/settle(commit)일때완료차감,확정실패/미전송release와unknown보류를구분한다. 공급자에서처리된실패/timeout비용은고객횟수release와별개다.

Play구매는서버Publisher검증·account binding·purchase_ref유일grant·consume/recovery를거치고RTDN/voided환불은revocation/debt로반영한다. 환불은이미쓴비용을되돌리지않고free사용과신규UID남용을통합budget에서별도통제해야한다. billingLifecycle/creditPackLedger·09의고정배포소스를근거로감사했으며실제거래·DB행은안봤다. [판매기준](../../docs/CREDIT_PACK_SALES_ROLLOUT_2026-10-25.md).

| 유료진입점 | 모델/API | 두서비스관계 |
|---|---|---|
| Account transcribe |gpt-transcribe /audio/transcriptions|계정·설치·권리원장,후보비용gate미배포|
| Account generate-answer |gpt-5.6-terra /responses,output1200|같은코칭의두번째과금단계|
| Account analyze-practice |Luna|현재account composition명시거부|
| Gateway transcribe/generate-answer/analyze-practice |ASR/Terra/Luna|설치토큰/BetaStore의별도경로. 현재운영은계정공통금액예산을공유하지않음|
| 관리자 operations/status→organization/costs |청구조회GET|추론아님,실제조회권한/집계UNKNOWN|
| 새 input_tokens·benchmark/검증도구 |후보계수·명시실행보조도구|runtime외부 또는미연결. 같은key사용처·실행여부UNKNOWN,이번실행0|

**새정책과08후보의추가충돌:** e040의publicCostConfig는subscription및판매0을요구하고기존credit-packs.sqlite의구독자동전환을거부한다. 이guard를끄거나구독전환해서공개횟수권정책을맞추면안된다. 후속은**PUBLIC credit-packs분기를안전하게추가**해기존구매권·무료3·테스트구매거부·비용gate를유지해야한다. 월총33을공개요금모델로재사용하지않는다.

## 합성 부하와 저장공간

새임시DB와loopback만사용했다. Node24.15.0/Windows호스트의 **조사prototype**으로실제Render0.5CPU/Linux성능을측정한것은아니다. 결과에 `RESEARCH_PROTOTYPE_NOT_PRODUCT_CAPACITY`를명시했다.

승인499명·두로컬Writer·동시2/10/100요청에서최종500/신규1·동일UID양서버재요청·정상close/reopen멱등성확인.19assert통과(승인15+부하4). 별도Render disk두개를같은SQLite처럼쓰면안되므로현재운영정원보장미완료다. oldsnapshot/crash·결제race·가입통지/누출전체는설계및후속시험범위이며시험했다고보고하지않는다.

| 모의동시수 | 요청수 | p95 ms | parent peak RSS bytes | SQLite busy | WAL누적 bytes |
|---:|---:|---:|---:|---:|---:|
|1|10|41.25|92,860,416|0|255,472|
|5|50|47.29|93,724,672|0|1,417,312|
|10|100|53.63|95,916,032|0|3,757,472|
|30|300|61.02|98,332,672|0|10,815,032|

모의upstream25ms지연·1KiB receipt DB쓰기만,오디오decode/실제provider·제품인증·전체원장아님. busy0은이부하/호스트에서만관측. RSS는부하부모프로세스이고승인Worker메모리합계아님. WAL자동checkpoint를꺼worst-growth를관찰했으며위WAL은동시수별독립최대가아닌누적이다. WAL/긴reader/디코딩시간·제품권리보호를측정하기전500명동시접속PASS불가. 월1500회는평균50회/일일뿐burst상한아님. 초기paid dispatch동시1·bounded대기/입장거부·멱등성우선권고.

메모리 민감도 예: 요청당 오디오·base64·decoded PCM 등16MB를가정하면30개만으로480MB이며현재계정기준RSS약97MB를더하면512MB를넘는다. 이16MB는실측아닌가정이지만가벼운모의API p95가전체음성파이프라인의메모리안전성을증명하지못함을보여준다. FFmpeg자식peak·동시body수신상한까지포함한Linux제품부하가후속조건이다.

| 합성자료 | 행수 | checkpoint후 파일bytes |
|---|---:|---:|
|월무료1개월 journal proxy|1,500|2,121,728|
|8개월|12,000|16,855,040|
|12개월|18,000|25,276,416|
|대기자500|500|147,456|
|대기자2000|2,000|540,672|
|대기자10000|10,000|2,658,304|

row당1KiB payload·유일ID/uid index의**대체모델**이며실제전체제품schema row크기로사칭하지않는다. 거래추가시 `1500+월사용paid credits`로선형확장하되index/저장page·실내용크기실측필요. 계정/설치/교환/세션,credit_accounts/purchases/recoveries/revocations/jobs,allowances/subscriptions,AI flows/stages/settlements/expiration,budget/operations,quality/consent 및신고DB가별도라journal하나만으로전체용량을판정하지않는다.

원시음성/입력본문은accountAiResults에저장안하며전사/생성결과는암호화후TTL≤24시간삭제(미정산표시/식별자는남음). aiReports는사용자가의도적으로제출한excerpt≤2000문자·최대90일·사용자100건한도. **Gateway qualityStore는동의한question/transcript/AI output text를최대64KiB/case·기본180일보관**할수있다. 음성bytes/credential은거부하지만‘서버에는본문아무것도없음’이라고할수없다. 실제활성/TTL/opt-in/로그보존은UNKNOWN,앱Document녹음은서버disk산정과분리한다.

저장권고를다음처럼조건부계산했다(GB=10^9bytes·목표점유≤70%,작업가정):

- **Account 정상:**12개월proxy×4(다중단계·index여유)+500×8KiB metadata+대기10000 proxy+신고50MB+WAL128MiB+decode5.76MB+backup2×120MB=**537,837,696bytes**. 최소ceil(bytes/0.7GB)=**1GB**,현재유지가능은ESTIMATED. backup·새paid권리/최대신고가이계산을넘으면다시산정.500×100×8KiB신고 envelope로상향하면약897MB가되어**2GB**필요,1→2GB+$0.25/월. 실제소모율이낮다고증설확정하지않음.
- **Gateway 정상:**현0.6MB근사+6개월9000 textcases×8KiB×2(index여유)×3(live+backup2)+WAL128MiB=**577,185,728bytes**→**1GB**계획.64KiB상한으로늘면**3,673,761,728bytes**→**6GB**(+5GB=$1.25/월). 품질case수의별도총량한도가미입증이라6GB도절대한계보증아님. 공개전quality ingest의실활성·총량/보존계약부터확정,기존자료삭제로공간확보금지.
- 이번최소권고는**두1GB유지조건검증을먼저**,account상한신고/백업정책을열면2GB,Gateway최대textingest계약을허용하면6GB로수동재검토다. 사용률50/60/70%경보·WAL/TTL실패검출·임시파일bounded·독립일관backup을조건으로한다. 장기reader로WAL이128MiB를넘지않는다는보증은없어관측/중지설계가필요하다.

Rendersnapshot은매일·7일표시지만SQLite온라인일관백업및외부재해복구를대신하지않는다. DB본문/실복구/다운로드0. [공식disk제약](https://render.com/docs/disks).

## 500명 비용·월16만원·예비금

최신공식원가:ASR$0.0045/분·Terra입력$2/M/출력$12/M,cachewrite1.25배를입력전체에보수적용. [ASR](https://developers.openai.com/api/docs/models/gpt-transcribe), [Terra](https://developers.openai.com/api/docs/models/gpt-5.6-terra). 실제평균/p95음성·입출력tokens·실패율·무료/paid관측은UNKNOWN이다.120초/2000입력/1200출력가정의$0.0284,추가처리10%계획포함$0.03124를임시사용한다. Luna개방0. 09계산기를비례축소한확정값이아니다.

월무료의무는**유료전환자도포함한500×3=1500회**다. 구매전환0/1/3/5/10%×세상품및동일비율기대mix,FX1400/1600,Playfee15/30%,공급자1/2/3배240행계산. 구매자당그달1상품구매는가정이며매월반복결제/구독매출보증없음. VATgross/1.1·수수료·환불/부정거래3%(2+1계획)차감,actual15%자격/세무·정산내역UNKNOWN. [Play수수료안내](https://support.google.com/googleplay/android-developer/answer/112622) 본문취득timeout이었고자격추정없이30%민감도도적용했다.

고정기초$19.5=서버2×$7+disk2×$0.25+외부백업/경보충당$5. 실제청구서아님. workspaceHobby가정이며Pro면+$25,account1c-2g $25상향시+$18(양쪽+$36). [Render공식목록가](https://render.com/pricing), [공식계획가격예](https://render.com/articles/set-up-self-hosted-github-actions-runners-on-render). 전송1MiB/시도·Hobby포함5GB·초과$0.15/GB가정. [전송근거](https://render.com/docs/outbound-bandwidth). 합성데이터와현재disk로DB용량확장월액은작아도권한/중단·백업조건은남는다.

Google/email Auth는계획MAU500~10,500에서Tier1무료범위가정(실제같은billing account합산/SMS·제품UNKNOWN),RTDN PubSub messagebasic처음10GiB무료이후$40/TiB·보관/전송별도다. [Auth](https://cloud.google.com/identity-platform/pricing), [PubSub](https://cloud.google.com/pubsub/pricing). 모든Firebase/Cloud요금0입증아님. 새SMS·Functions·관제유료서비스는개설안함.

|무료100%·매출0|AI USD/월|FX1400 전체KRW|FX1600 전체KRW|FX1600·8개월+25%|
|---|---:|---:|---:|---:|
|정상|46.86|92,904|106,176|1,061,760|
|2x과금|93.72|158,508|181,152|1,811,520|
|3x과금|140.58|224,152|256,174|2,561,737|

**16만원판정:**정상/Hobby/작은text·청구추가없음이면25%여유포함132,720원(FX1600)으로가능.2x이상·Pro추가·FFmpeg증설·긴음성/큰input/이연paid몰림이면부족하다. 초기안전월투입예산은**약40만원**을권고한다. 실측전16만원한도로500명무료+모든paid공급을약속할수없어**NO_GO**다.

낙관적예:전환10%·그달1pack·FX1600·수수료30%·정상사용시5/15/30권만판매하면각월순유입약89,505/212,959/367,277원,월총비용118,672/143,664/181,152원. 단일cohort미사용권제공기금(25%·FX1600)15,620/46,860/93,720원을따로잠근뒤기존무료·고정비도차감해야증원재원이다. 순매출이양수인행에서도미래순현금·의무를무시해승인자를자동늘리지않는다. 낙관적월매출8개월반복은아직입증안됐으므로매출0예비금을우선한다.

구매즉시사용:그달paid사용원가를월비용에반영. **6개월후사용**:판매월은무료사용원가만발생하지만net proceeds에서paid의무escrow를잠그고7개월차무료1500+이연사용을같이조달한다. 매월판매한cohort가모이면6개cohort의기금이쌓여야한다. 미사용잔액은만료없으므로6개월/12개월이지나도부채를수익/증원재원으로해제안한다. 실제사용/환불/chargeback에맞춰ledger와충당금을대사한다.

**상한권고(설정안함):서버일$6·월$150,동시paiddispatch1,project enforced월$165,org의이앱몫$180＋기타앱별승인예산.** 현재조직enforced$15·projectcap없음은09상태로유지. 실제적용에는소유자배분·별도승인이필요하다. 이것은free1500의3x원가약$140.58를담는초기계획이지paid무제한공급보증아니다. 전환10%·30권즉시소진·3x이면AI약$281.16이므로**추가재원/별도수동cap·용량승인전판매/증원불가**,기존잔액권리는보존한다. 큰입력정책최대액에예약하면예산을더일찍소진할수있어실제계측전권리보장선언금지.

**초기8개월권고320만원＋미사용paid제공충당:** `(project계획165+고정/Cloud/백업/알림충당30)×FX1600×8×1.25=3,120,000원`을320만원으로올림. 월390,000원의funding envelope이며인건비/마케팅/법률/기존환불부채는추가다. 과거1000명600만원/500명218만원은확정값으로채택안했다. 원가·지연초과액·용량미확정이므로절대상한보증아님. account수직증설시8개월여유금+288,000원,Proworkspace면+400,000원. 실제추가비Δ원/월은예비금에10Δ추가.

**추가100명:**매월무료300회반복의무,기본$9.372/월(환율1400/1600에서13,121/14,995원),3x·1600이면44,986원/월,8개월+25% **449,856원**추가. 신규정원만허용하고이자금을적립하지않는증설은금지한다.

비용80%도달→소유자경보·신규신청pending/신규판매보류→paid의무·현재진행작업점검→신규AI중지 순서. 이미확정한유료잔액/결과는보존하고서비스지연·환불/CS정책으로대응한다. 타key우회/자동cap상향/고객DB삭제로비용을맞추지않는다.

## 남은P0·후속1건·종료

1. PUBLIC credit-packs/단일admission500/대기·기존paid재진입·checkout race미구현.500UID=500사람아님. 실제approved/잔액UNKNOWN.
2. Gateway독립유료경로와운영공통금액cap미적용. FFmpeg/count/영속budget·매기동HOLD·수동재개·알림미통합.공급능력과판매권리동시보장불가.
3. 실제요청p95·가격계약/잔액·상품/청구·quality저장총량·Linux제품부하/일관외부복구미검증. 월16만원공급보장실패.

**후속한건제안(미발행/미착수):‘공개횟수권 정책의 단일 승인·비용 권한 통합 및 비운영 인수검증’**. 기존08 PUBLIC credit-packs분기,원자membership/대기·유료권리재진입,기존FFmpeg/count/budget/HOLD/알림경계를함께검증한다. 후보guard/witness는대체통제검증전유지. 정원500/예산실제설정·배포·유료호출은별도승인이다. API존재/변경조건은MATRIX,누출방지·공정성/이메일/남용은WAITLIST문서에분리했다.

재현: `node coordination/reports/RELEASE-004-PUBLIC-CAPACITY-10-COST-MODEL.cjs <NEW_COSTS_JSON>` 및 `node coordination/reports/RELEASE-004-PUBLIC-CAPACITY-10-SYNTHETIC.cjs <EXISTING_NODE_MODULES> <NEW_EVIDENCE_ROOT>`;기존출력덮어쓰기거부. npm workspace:check PASS,비용240행/무료1500유지/예비금산술assert PASS,합성19assert PASS. 제품소스변경없어기존301회귀·TS/Android빌드는재실행안함. 증거코드구문·JSON·diff·민감정보검사수행.

운영env/DB/고객행·키·실AI/결제·새자원·정원설정·설치/빌드/서명·Play/배포·복원/삭제0. 이번새합성영역48,371,772bytes·보고서8파일243,230bytes(이연숫자표/종료문구추가전metadata)를측정,전체캐시/과거증거scan없음. 새증거C등급보존,baseline없어증가량/확보량주장없음. 일반push/remote SHA대조후REVIEW로종료. signed AAB0/1·별도graph0/1·TASK-026/028·Track B HOLD,다음TASK자동발행/착수없음.
