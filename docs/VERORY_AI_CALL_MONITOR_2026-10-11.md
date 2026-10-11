# VERORY AI 호출 관측 — 2026-10-11

## 범위와 현재 운영 연결

관측/알림 전용의 로컬 CLI와 비공개 HTML 요약을 추가했다. 정상 제출의 ASR/답변 생성만 비용 관측 범위로 사용하며 mock/unknown과 다른 live 단계는 별도 진단이다. 자동차단, 모델/프롬프트/재시도/한도 변경, 신규 공개 endpoint, 사용자 원문·음성 수집, 원장 스키마·보존정책 변경은 없다. 공급사 청구서는 연결하지 않으며 확정 통화 비용은 null이다.

실제 비용 이벤트의 기존 sink는 `runGateway.ts` → `gatewayServer.ts`의 stdout이다. 기존 Render 서비스 `just-speak-beta-gateway` (`srv-dapr62s9v7es739l8ejg`)의 **Logs**에서 `beta_upstream_attempt_started`, `beta_upstream_attempt`, `beta_success_receipt`를 읽는다. 이 서비스 ID는 저장소의 기존 배포 기록이며 현재 Console 조회로 재확인한 ID는 아니다. source code와 과거 배포 기록으로 경로를 확인했지만, 이번 실행에서 운영 비용 로그를 직접 읽지는 못했다. 실제 runtime mode와 최신 배포 commit도 미확인이다.

기존 성공 차감 원장은 `/var/data/just-speak/gateway.sqlite`의 `beta_feedback_receipts`이며 `completed_at` 구간의 COUNT만 조회한다. 테이블에는 upstream mode가 없으므로 결과는 `mixed_or_unknown`이다. 이 값을 live 비용 분모나 개별 API 시도의 실제 차감 증거로 쓰지 않는다. 사용자 DB 파일을 다운로드하거나 개인 식별·대본·음성 행을 조회하지 않는다.

GUI는 `MXC launcher: cannot locate required Windows platform directory: HRESULT 0x80070003`로 실패했다. 기존 공식 gcloud 활성 인증을 확인했지만 기존 권한 그대로 수행한 Play API 접근은 HTTP 403이었다. 새 키·로그인·scope 요청, 내부 트랙 변경·게시가 없었다. 현재 Play Internal 버전은 미확인이며 소스의 `versionCode 23` / `1.0.0-beta.5-play.11`은 후보 정보다. 실제 트랙 조회 없이 업로드 적격성을 단정하지 않는다.

## 오탐 방지 기준

- 정상 제출은 ASR+생성 2전송이다. 자동 재시도를 포함해 기본 단계별 2/실행별 4까지는 이 기준으로 이상 처리하지 않는다. 수동 재시도는 새 invocation이며 제출 전체 누적 4회 초과만으로 이상 처리하지 않는다.
- 클라이언트 신고 trace는 가명 연결 증거이며 조작 가능하다. 기준 초과는 **관측상 의심**, 연결 누락은 **연결 미확인**이다. 정책 위반을 확정하거나 호출을 차단하지 않는다.
- gateway dispatch ID 기준으로 시작/종료를 합치고 중복·역순을 멱등 처리한다. 같은 논리 시도의 다른 실제 전송은 별도 API 시도다. 종료·identity 충돌은 마지막 값으로 덮지 않고 결과/사용량 미확인으로 둔다.
- 기간은 **전송 시작 cohort**다. 같은 전송의 늦게 도착한 종료/영수증을 현재 보이는 범위에서 대사한다. 청구서 기간 또는 차감 완료 기간과 같다고 가정하지 않는다.
- 실패율 분모는 알려진 정상 제출 live 종료 성공+실패뿐이다. 종료 누락·상충·unknown outcome과 mock/unknown mode는 분모에서 제외한다.
- 급증은 현재 구간보다 앞서 끝나는 겹치지 않은 동일 길이/출처/version의 완전한 비교 구간과 충분한 live 기준 표본이 있어야 의심으로 표시한다. 기준이 없으면 안내다.
- 영수증 없는 API 시도는 유예기간 이후에도 **관측 영수증 없음**이다. 실제 원장 미차감이나 공급사 접수·청구를 확정하지 않는다. 로그 범위 미확인이면 안내 수준이다.
- 마지막 로컬 점검, 마지막 데이터, 마지막 live 제출 시간을 구분한다. 무활동/누락/단절/오래된 snapshot은 정상 또는 회복으로 표시하지 않는다. 수동 snapshot은 지속 연결을 증명하지 않는다.
- 과거 ASR의 client duration은 `legacy_client`; version 2 + `provider_usage` + `duration` 조건을 만족하는 공급사 사용량만 provider units다. 사용량 완료와 통화 비용 확정은 별개다.

기본 임시 임계값은 `src/server/costMonitor.ts`에 있다. 실패율 25%/known terminal 20개, 누락 사용량 25%/종료 5개, 영수증 유예·오래된 데이터 기준 15분, 급증 3배/기준 20호출이다. `--thresholds`로 숫자 JSON을 지정할 수 있으며 제품 제한과는 연결되지 않는다.

## 비밀 없는 반복 실행

설치된 의존성만 사용한다. `.env`를 로드하지 않으며 네트워크 클라이언트를 만들지 않는다. CLI는 선택한 비용 이벤트 JSONL을 표준입력에서 메모리로만 읽고 원시 이벤트를 파일로 저장하지 않는다. 저장 결과에는 숫자·운영 시각·고정 판정만 있으며 가명 ID, 공급사 request ID, 사용자 원문이 없다.

합성 데모:

```powershell
node -r ts-node/register scripts/costMonitor.ts --demo --coverage complete --json .local-beta/ai-monitor-demo.json --html .local-beta/ai-monitor-demo.html
```

운영 snapshot은 기존 비공개 Render Console의 Logs에서 위 3가지 이벤트만 선택한 JSONL을 공급한다. 자동 refresh 연결이 확보된 것은 아니다. 아래 `$selectedCostJsonLines`는 그 세 종류 JSON 객체 문자열의 메모리 목록이며, 원문/전체 로그를 별도 export 파일로 보존하지 않는다.

```powershell
$selectedCostJsonLines | node -r ts-node/register scripts/costMonitor.ts --from 2026-10-11T00:00:00.000Z --until 2026-10-11T01:00:00.000Z --coverage unknown --json .local-beta/ai-monitor-summary.json --html .local-beta/ai-monitor-summary.html
```

로그 유실·범위를 실제로 확인하기 전 `--coverage complete`를 쓰지 않는다. 최신 생성 시각은 기존 비용 이벤트의 `eventTimestamp`에 기록한다. 오래된 영수증에 시간이 없으면 기간 귀속을 추정하지 않는다. 최대 입력 수/행 길이를 제한하며 잘못된/다른 이벤트 입력은 저장하지 않고 버린 행 수만 남긴다.

Gateway artifact 배포 후 **기존 비공개 Render Shell**에서 기존 원장의 숫자 집계만 읽는 명령:

```sh
node app/scripts/costLedgerSummary.js --from 2026-10-11T00:00:00.000Z --until 2026-10-11T01:00:00.000Z
```

readonly/fileMustExist와 SQLite query_only를 사용하고 SQL은 `SELECT COUNT(*) AS count FROM beta_feedback_receipts WHERE completed_at >= ? AND completed_at < ?`뿐이다. JSON 한 줄을 위 snapshot 메모리 입력에 포함할 수 있다. 모드 provenance가 없어 결과를 live라고 바꾸지 않는다. 이 운영 명령은 이번 실행에서 실제 원장에 실행하지 않았다.

모니터는 Render 대시보드에 지속 로그인하거나 알림 서비스를 생성하지 않았다. 지속 운영 감시를 시작하려면 기존 지원 경로의 Logs 읽기 연결부터 복구해야 한다. 비용 이벤트 sink·일시적 메모리 집계·로컬 숫자 보고서 외의 수집 저장소는 없다.

## 검증과 다음 최소 작업

합성 검증은 정상 2전송, 자동 재시도 단계별 2, 여러 수동 invocation, 중복/역순/늦은 종료·영수증, 상충 종료, 모드 혼합, unknown 분모 제외, legacy ASR, 부족한 급증 표본, mock freshness, 다른 live 단계의 사용량 분리, 비밀/ID의 결과 비노출과 readonly 메모리 원장 집계를 포함한다.

최종 실행 수치·commit/push·Gateway artifact·signed AAB 상태는 이 문서 끝의 실행 기록에 남긴다. 현재 접근으로 배포를 완료했다고 주장하지 않는다. 다음 최소 작업은 GUI 지원 실행 환경 복구 → 기존 계정으로 Render mode/deployed revision/Logs 및 Play Internal 현재 버전 확인 → 검증된 immutable Gateway artifact 선택과 내부 AAB 게시 → 유료 테스트 호출 없이 신규 운영 이벤트의 mode/version/source 및 실제 연결 확인이다. Production/공개 rollout, 새 자격증명/권한 요청, 보존/계정 삭제 차단 영역은 범위 밖이다.

## 실행 기록

- 최종 타입 검사 통과. 관련 11개 스위트 142개 통과. 모니터/원장 합성 검증 16개 포함.
- 안전한 전체: 83개 스위트, 848개 통과·4개 기존 실패·2개 스킵. 동일 ea79d1b baseline에서 재현한 4개 실패 이름과 일치한다. docs/피드백_Sample.md 누락 1개 및 CRLF/LF 문자열 assertion 3개다.
- 단일 Jest 프로세스의 Windows native 종료(-1073740791) 때문에 스위트를 각각 새 프로세스로 격리해 최종 집계했다. 최종 격리 실행의 infrastructure failure는 0이다. 검증 범위 신규 실패 0. 인증 파일/과거 개인 오디오를 자동 조회하는 벤치마크 6개 스위트는 제외했다.
- 급증 기준은 현재 구간보다 앞서 끝난 동일 길이/출처/version의 완전한 구간만 비교하며 시간 provenance 미확인·겹침은 안내다. 사용량은 완료/부분/미확인/무결성 오류/충돌, client duration만 있는 ASR을 나누어 표시한다.
- 실제 공급사 AI 요청, 새 유료 빌드/서비스, 새 로그인/키/scope 요청 0.
- Library 합성 보고서: libfile_649c525d561c8191b4d796436116b999, /verory-ai-monitor-demo.html, version 1. 저장 성공. Windows의 os.setxattr 미지원 때문에 로컬 xattr 기록만 실패했고 ID/version 매핑은 실행 작업 폴더 JSON에 보존했다.
- 최초 AAB는 CMake/Ninja의 Windows 260자 object 경로 제한으로 실패했다. 저장소의 기존 veroryNativeBuildStagingDirectory 옵션으로 짧은 native staging 재시도를 준비한다. 현재 Play 버전/업로드 적격성은 미확인이다.
- 기존 19파일 diff는 모니터 추가 전 비용 계측 수정 증거로 보존한다. 최종 전체 구현은 이 브랜치 커밋을 기준으로 검토한다.


## 그래프와 API 접근 후속 기록 — 2026-10-11

시간별 USD 사용량 기반 추정 비용(ASR/생성), 구간 내 알려진 누적 합계, live 전송·알려진 실패·자동/수동 재시도 추이, 이상 시각/이유의 정적 SVG 보고서를 추가했다. 개인 원문·음성·ID는 출력하지 않는다. 누락/단절 시간은 null과 선의 단절로 보존하며 비용 0이나 정상으로 채우지 않는다. unknown 결과는 실패율 분모에서 제외한다. 시간 미확인 로그가 있으면 시간별 급증의 신뢰 판정도 내려간다.

요금은 OpenAI 공식 모델 문서의 공개 standard 스냅샷이다. gpt-transcribe $0.0045/분; gpt-5.6-terra 입력/캐시읽기/캐시쓰기/출력 $2/$0.2/$2.5/$12 per 1M; gpt-5.6-luna $0.2/$0.02/$0.25/$1.2 per 1M. 입력 >272K에는 입력 2배·출력 1.5배. 확인 시각 및 로컬 적용 시작은 2026-10-11T02:03:19Z, 적용 끝은 2026-10-12T02:03:19Z이며 이후 재검증 전에는 금액을 미확인으로 둔다. 공식 변경 효력일은 문서에서 확인되지 않아 null이다. 계약/tier/지역/세금/공급사 청구서 대사는 하지 않았다. 정확한 invoice로 표시하지 않는다. FX 가정이 없어 KRW는 표시하지 않는다. 모델·단위·요금·날짜가 미확인인 부분은 이유별 숫자를 남기고 알려진 부분 합계와 분리한다.

공식 근거: [GPT-Transcribe](https://developers.openai.com/api/docs/models/gpt-transcribe), [GPT-5.6 Terra](https://developers.openai.com/api/docs/models/gpt-5.6-terra), [GPT-5.6 Luna](https://developers.openai.com/api/docs/models/gpt-5.6-luna). 공개 문서의 가격 확인만 수행했으며 유료 AI API 호출은 0이다.

합성 CLI는 결정론적 시뮬레이션 시각 2026-10-11T12:00Z와 9시간을 기본으로 사용하며 SYNTHETIC/데모로 표시한다. 실제 운영 확인 시각과 혼동하지 않는다. 모니터 source는 수동 operator_snapshot이며 지속 연결을 의미하지 않는다.

후속 접근 진단에서 Render CLI/connector와 프로세스 RENDER_API_KEY/RENDER_API_TOKEN은 확인되지 않았다(값은 읽거나 출력하지 않았다). 따라서 Render API 인증 없는 접근을 시도하지 않았으며 실제 Logs 읽기·실제 runtime mode·deployed revision·운영 freshness는 계속 미확인이다. 공개 health 응답은 비용 소스 연결 근거로 쓰지 않는다. 공식 읽기 경로는 GET https://api.render.com/v1/logs, 기존 ownerId와 검증된 service resource, 시간 범위, type=app 및 세 비용 event text 필터다. 기존 인가된 API 인증이 필요하며 새 키/권한 추가는 사용자 승인을 기다린다. [Render Logs API](https://api-docs.render.com/reference/list-logs).

Play의 이전 HTTP403은 원본 Google code/status/reason을 보존하지 않아 원인을 특정할 수 없다. 계정·프로젝트 CLI metadata 조회와 임시 Play edit 생성/삭제를 통한 안전 오류 재조회는 자동 승인 검토에서 거절됐다. 각각 인증정보 조회 금지 및 읽기 전용 범위 밖 외부 부작용이라는 이유였다. 우회/재인증/권한 확장 없이 사용자 승인을 요청했다. 현재 Internal versionCode를 읽지 못했으므로 v23 AAB 적격성·버전 중복을 단정하거나 업로드하지 않았다. API disabled/package mismatch/app permission/OAuth scope 중 어떤 원인인지 아직 판정 불가다.

검증: 설치된 의존성으로 타입 검사 PASS; 관련 5개 오프라인 suite 58개 PASS(새 그래프 테스트 10개). 전체 83 suite 회귀는 이번 후속에서 반복하지 않았다; 이전 5b37cfe의 848 PASS/4 기존 실패/2 skip은 그 revision의 기록이다. Chrome headless의 새 인증 없는 임시 프로필로 desktop 1280px 및 mobile 390px를 렌더링하고 가로 overflow 없음과 합성/단절 표기를 확인했다. 개인 브라우저 GUI/프로필은 접근하지 않았다. 새 관측 automation, 운영 감시 활성화, Gateway deploy, Play 게시, 유료 호출은 없다. 이전 1시간 작업창은 연장하지 않았다.

## 승인된 내부 테스트 후속 작업 — 2026-10-11

원래 Documents 작업 폴더는 보존하고 기존 `codex/ai-cost-telemetry` worktree의 5b37cfeda3af80ac582aeacd565f9e72a470e526 및 미커밋 그래프 9파일을 이어서 검토했다. 같은 모델의 공식 문서를 재조회해 공개 요금 스냅샷을 확인했다. 모델·프롬프트·재시도·차감·보존·계정 삭제 정책은 변경하지 않았다.

그래프의 단계 초과 표식도 request/invocation/logical attempt 연결이 모두 있을 때만 생성한다. 정상 2호출, 여러 수동 invocation, 중복 로그가 폭주 표식이 되지 않는 회귀를 추가했다. 실제 원장의 mixed_or_unknown 숫자는 live 성공 영수증 로그와 별도로 표시하고 조회 시각과 stale 상태를 남긴다. 개별 호출에 원장 차감이나 청구를 귀속하지 않는다.

`--usd-krw`는 선택적인 운영자 환율 가정이다. 예시 1400은 시장 환율 조회값이 아니며 합성 데모에만 명시적으로 사용했다. 옵션이 없으면 원화는 미확인이다. USD 비용이 미확인이면 환율을 넣어도 원화를 0으로 채우지 않는다. 공식 요금 출처 링크를 화면에 표시하며 외부 자산·스크립트는 CSP로 차단한다. 원문·음성·식별자 저장은 추가하지 않았다.

기존 gcloud 인증으로 승인된 임시 edit 생성 요청을 수행한 실제 응답: HTTP 403, code=403, status=PERMISSION_DENIED, googleapis.com reason=ACCESS_TOKEN_SCOPE_INSUFFICIENT. edit가 생성되지 않아 폐기할 edit도 없다. 토큰·키와 원본 오류 본문은 출력/저장하지 않았다. API 활성화·app permission·package 적격성은 이 403만으로 판정하지 않는다.

기존 Play Console 로그인은 정상 접근했다. `com.justspeak.app`, 내부 트랙 활성, `23 (1.0.0-beta.5-play.11)` 내부 테스터 제공 중과 모든 App Bundle 목록의 최대 versionCode 23을 확인했다. 기존 v23 후보는 중복이므로 app.json과 native 버전을 `24 / 1.0.0-beta.5-play.12`로 올렸다. 최종 빌드·게시 결과는 [내부 출시 실행 기록](VERORY_INTERNAL_RELEASE_2026-10-11.md)을 따른다.

Render의 프로세스 RENDER_API_KEY/RENDER_API_TOKEN 및 CLI는 제공되지 않았고, 기존 Dashboard는 로그인 화면이었다. 자동 승인 검토가 로그인 버튼 클릭을 불확실한 인증 동작으로 거절했다. 사용자의 직접 기존 로그인 완료 전까지 Logs/실제 원장/배포 revision/runtime mode를 읽었다고 주장하지 않는다. 공개 health는 운영 계측 증거로 사용하지 않았다. 신규 인증정보/외부 전송/유료 AI 테스트/감시 automation을 만들지 않았다.

### dot 반복 점검의 현재 경계

운영 읽기에 아직 성공하지 않아 감시 활성화 상태가 아니다. 현재 확보된 반복 경로는 **기존 인가된 비공개 Render Console**에서 해당 서비스 Logs의 세 이벤트를 시간 범위별로 선택한 메모리 JSONL을 기존 CLI stdin에 전달하는 수동 snapshot이다. 전체 로그·DB·사용자 오디오를 export 파일로 저장하지 않는다. snapshot만으로 지속 연결이나 범위 complete를 주장하지 않는다.

```powershell
# 설치된 Node/ts-node, 실제 운영 비용 이벤트의 메모리 목록이 필요하다.
# from/until은 확인한 운영 구간으로 바꾸며 --demo를 넣지 않는다.
$selectedCostJsonLines | node -r ts-node/register scripts/costMonitor.ts --from 2026-10-11T02:00:00.000Z --until 2026-10-11T03:00:00.000Z --coverage unknown --json .local-beta/ai-monitor-summary.json --html .local-beta/ai-monitor-summary.html
# 원화 추정이 필요할 때만 --usd-krw <운영자 가정>을 추가한다.
```

안전한 원장 읽기는 기존 인증된 Render Shell에서 `costLedgerSummary`의 SELECT COUNT(*)만 수행한다. 해당 스크립트가 배포된 revision인지 먼저 확인한다. 로컬 source에 파일이 있다는 이유로 운영에 있다고 가정하지 않는다. DB readonly/fileMustExist/query_only와 completed_at 반열린 구간 조건을 유지한다. modeScope=mixed_or_unknown이며 live 비용 분모에 쓰지 않는다.

기존 API 인증이 이미 제공되는 환경에서는 공식 [Logs API](https://api-docs.render.com/reference/list-logs)의 GET /v1/logs, ownerId, 고정 검증된 resource=srv-dapr62s9v7es739l8ejg, type=app, 세 비용 이벤트 text 필터, startTime/endTime을 사용한다. hasMore/nextStartTime/nextEndTime 페이지 경계를 확인하고 원시 응답은 메모리에서 처리한다. owner/service identity 확인과 실제 200 로그 읽기 전에 연결 활성화로 보고하지 않는다. 토큰을 명령행·stdout·보고서에 넣지 않는다. 지속 읽기에 새 자격증명 또는 로그인 재사용 지원이 필요하면 별도 승인 단계다. 인증 없는 API 호출이나 브라우저 세션 추출은 사용하지 않는다.

보고 생성 시각(lastCheckAt), 마지막 데이터(lastDataAt), 마지막 live 제출(lastLiveDataAt)을 각각 확인한다. 기준 15분을 넘은 데이터는 stale이며 unknown coverage/빈 구간/모드 미확인을 정상으로 바꾸지 않는다. 서비스가 성공 응답을 반환해도 이벤트가 없으면 운영 비용 연결은 미확인이다.

화면 검증: In-app Browser desktop 1280×1000 및 mobile 390×844; 실제 viewport의 scrollbar 제외 clientWidth/scrollWidth는 각각 1265/1265, 375/375이며 보이는 그래프 3개. 합성/관측 없음/비용 미확인/단절 표기를 확인했다. `.local-beta/review-graphs/demo.html`, disconnected.html, desktop.jpg, mobile.jpg는 비공개 로컬 증거이고 합성 화면은 실제 운영 데이터가 아니다.

최종 내부 게시 결과: v24 / 1.0.0-beta.5-play.12, 내부 테스터에게 제공됨, 2026-10-11 11:56 KST. 최종 관련 12 suite / 113 PASS; 허용 전체 84 suite / 861 PASS / 4 기존 실패 / 2 skip, 신규 assertion 실패 0. Windows native 종료 1건은 해당 12-test suite를 별도 프로세스로 재실행해 PASS/exit 0을 확인했다. 남은 infrastructure failure 0. Gateway artifact는 오프라인 검증까지만 완료했고 운영 배포·운영 데이터 읽기·감시 활성화는 미완료다. 실제 게시 증거와 source/AAB/artifact SHA는 내부 출시 실행 기록을 따른다.

## Render 인증된 실제 읽기 검증 — 2026-10-11 12:38 KST

이전 로그인 차단은 사용자의 직접 기존 로그인으로 해소됐다. 기존 service `srv-dapr62s9v7es739l8ejg`의 Logs와 Web Shell 읽기에 실제 성공했다. deployed revision `ea92bd3a7cd99d7453113dc47365f683d8777efe`, Node 24.21.0, test 환경 / LIVE mode, 기존 `/var/data` 1 GB disk를 확인했다. 새 비용 계측은 아직 미배포다.

readonly 원장 COUNT는 from `2026-10-10T03:35:54.376Z`, until/checkedAt `2026-10-11T03:35:54.376Z`에서 0건이었다. 이는 실제 mixed_or_unknown 원장 숫자이며 비용 0원 또는 live 비용 분모가 아니다. Application Logs의 24시간·7일 `beta_upstream` 검색은 No matching logs다. 비용 coverage unknown / lastDataAt null / 지속 감시 비활성을 유지한다. 실제 원장 집계를 반영한 비공개 보고서는 `.local-beta/render-read/summary.json`과 `summary.html`이다. 원시 운영 로그·개인 행·DB 파일은 보존하지 않았다.

현재 배포에 compiled ledger script가 없으므로 기존 Web Shell에서 manifest-selected artifact의 `better-sqlite3`만 직접 require하고 DB를 readonly/fileMustExist/query_only로 열어 기존 COUNT 쿼리만 수행했다. 환경 전체 출력이나 process secrets 조회는 하지 않는다. dot은 기존 로그인된 Console의 Logs 검색 및 Web Shell에서 같은 숫자 집계를 재실행할 수 있다. 자동 수집/API 인증은 아직 없으며 브라우저 세션·토큰을 추출하지 않는다. 인증이 만료되면 사용자 직접 기존 로그인으로 복구한다.

운영 로그에는 12:33–12:34 KST Play Integrity UNEVALUATED / PACKAGE_MISMATCH 거절이 관측됐다. 공급사 AI 비용 이벤트가 아니므로 비용 폭주/실패율에 넣지 않는다. 보안 verdict 정책을 바꾸지 않는다. 현재 LIVE 서비스의 계측 교체안·짧은 중단 영향·정확한 source/artifact는 [출시 후속 실행 기록](VERORY_INTERNAL_RELEASE_2026-10-11.md)의 최신 절을 따른다.

현재 legacy 배포에서 실제 성공한 원장 반복 명령 (기존 인가된 Render Web Shell 전용; node/compiled artifact/better-sqlite3/기존 disk 필요):

```sh
node -e 'const fs=require("fs"),path=require("path");try{const root=fs.readFileSync("dist/beta-gateway-selected","utf8").trim(),Database=require(path.resolve(root,"node_modules/better-sqlite3")),db=new Database("/var/data/just-speak/gateway.sqlite",{readonly:true,fileMustExist:true}),until=new Date().toISOString(),from=new Date(Date.now()-86400000).toISOString();db.pragma("query_only = ON");const row=db.prepare("SELECT COUNT(*) AS count FROM beta_feedback_receipts WHERE completed_at >= ? AND completed_at < ?").get(from,until);console.log(JSON.stringify({event:"cost_monitor_ledger",count:row.count,from,until,checkedAt:until,modeScope:"mixed_or_unknown"}));db.close();}catch{console.log("READ_DIAGNOSTIC_FAILED");process.exitCode=1;}'
```

로컬 monitor CLI의 from/until을 이 JSON의 값과 정확히 맞춘다. compiled script가 검증 배포된 이후에는 앞서 기록한 `node app/scripts/costLedgerSummary.js --from ... --until ...` 명령을 사용한다. 두 방식 모두 새 DB/개인 행 조회/AI 호출이 없다. `.local-beta/render-read/actual-summary.jpg`에서 실제 원장 0건과 비용·호출·신선도 미확인 표기를 확인했다. 원장 snapshot 조회 시각은 12:35:54 KST이며 15분 이후 오래된 조회다.

## LIVE Gateway 계측 배포 후 반복 점검 — 2026-10-11 13:14 KST

사용자 명시 승인으로 기존 Gateway를 source 2c7e5c9에 수동 고정 revision 배포했다. Console Deploy succeeded / Live, Linux Node 24.21.0 runtime/hash 검사, mode=live 시작, 기존 /var/data와 readonly 원장 조회를 검증했다. 실제 호스트 artifact f8edcc301e9ed2f4d83d6c658162194f706ca237b8d8e5645e73d22f32bae233은 로컬 056e5f...를 같은 git blob source와 LF payload로 재계산한 manifest와 정확히 일치한다. 자세한 deploy ID/시각/digest는 [실행 기록](VERORY_INTERNAL_RELEASE_2026-10-11.md)을 따른다.

배포된 CLI의 **기존 인가된 Web Shell** 반복 명령이다. Web Shell 기본 작업 디렉터리는 ~/project/src이고 artifact 선택 파일이 그 아래에 있으므로 먼저 artifact root로 이동한다. from/until은 확인할 실제 UTC 구간으로 바꾼다.

```sh
cd "$(cat dist/beta-gateway-selected)" && node app/scripts/costLedgerSummary.js --from 2026-10-10T04:14:27.243Z --until 2026-10-11T04:14:27.243Z
```

Shell에 다시 접속해 repository root에 있을 때만 위 cd를 실행한다. 이미 artifact root면 node 부분만 실행한다. SELECT COUNT(*)만 읽으며 환경 전체·keys·tokens·개인 행을 출력하지 않는다. 실제 성공 결과: count=0, modeScope=mixed_or_unknown, checkedAt=2026-10-11T04:14:27.332Z. 공급사 요금·live 차감 분모·개별 차감 여부와 별도다.

비용 Logs는 service 고정 ID의 Application Logs에서 beta_upstream(started 포함)와 beta_success_receipt를 각각 검색한다. 이번 배포 뒤 Last hour 검색은 둘 다 No matching logs다. coverage complete/연결 정상/0원으로 바꾸지 않는다. 새로운 실제 로그가 생겼을 때만 세 allowlisted 이벤트 JSON을 임시 메모리 목록으로 CLI stdin에 전달하고 from/until을 원장 구간과 일치시킨다. root .env나 새 API 키를 읽지 않는다. 개인 음성·원문·원시 로그 파일은 저장하지 않는다. token/session 추출이나 신규 외부 전송 없이 기존 Console 인증을 반복 사용하며 로그인 만료는 사용자 직접 기존 로그인으로 복구한다.

`.local-beta/render-read/post-deploy.json` / post-deploy.html은 실제 원장 숫자를 반영한 비공개 보고서다. lastCheckAt=2026-10-11T04:14:56.092Z, 비용 lastDataAt/lastLiveDataAt=null, actual ledger checkedAt=2026-10-11T04:14:27.332Z. 15분 뒤 오래된 원장 snapshot이다. source=disconnected는 **비용 이벤트 입력 미확보**이며 Render 계정/원장 접근 성공과 구분한다. 비용 시계열·지속 감시는 아직 활성화 확인이 아니다. 합성 demo는 운영 데이터로 섞지 않는다.

현재 새 자격증명·권한·자동 schedule·수집 저장소 없이 기존 인증 기반 수동 운영 읽기만 가능하다. 실제 자연 발생 정상 제출의 provider telemetryVersion=2와 eventTimestamp/live mode/usage를 관측하면 수동 snapshot을 갱신한다. paid AI test/자동 차단/모델·프롬프트·정책 변경은 없다.

운영 Linux 모니터 CLI 연결 검증도 성공했다(2026-10-11 13:18 KST). 새 Web Shell의 repository root에서 다음과 같이 실행하면 전체 raw log/DB 파일 없이 원장 숫자만 직접 집계한다. 비용 이벤트 없이 원장만 pipe하므로 비용 source=disconnected / lastDataAt=null / observation_incomplete가 정상적인 결과이며 비용 0원을 뜻하지 않는다.

```sh
cd "$(cat dist/beta-gateway-selected)" && node app/scripts/costLedgerSummary.js --from 2026-10-10T04:14:27.243Z --until 2026-10-11T04:14:27.243Z | node app/scripts/costMonitor.js --from 2026-10-10T04:14:27.243Z --until 2026-10-11T04:14:27.243Z --coverage unknown
```

실제 결과 ledger checkedAt=2026-10-11T04:18:01.530Z, lastCheckAt=2026-10-11T04:18:01.531Z, count=0/mixed_or_unknown/stale=false, 비용 lastDataAt/lastLiveDataAt/confirmedCurrencyCost=null. 이 조회도 15분 뒤 stale이다. 새 snapshot에서는 from/until을 변경하고 ledger와 비용 시작 cohort가 다른 의미임을 유지한다. 로컬 actual post-deploy 화면 desktop/mobile의 가로 overflow 없음을 확인했고 화면 파일은 .local-beta/render-read/post-deploy.jpg / post-deploy-mobile.jpg다.
