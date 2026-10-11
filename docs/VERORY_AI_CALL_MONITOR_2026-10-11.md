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
