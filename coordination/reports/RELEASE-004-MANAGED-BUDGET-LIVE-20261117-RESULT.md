# RELEASE-004 — 자동 예산 운영 연결 준비 결과

- 상태: **REVIEW / DEPLOYMENT_BLOCKED_BY_CONFIGURATION**
- 사용자 승인: “좋아 운영서버에 배포해”. 가입·구매 기반 자동 한도 조정 후보를 운영 Account 서버에 연결하는 범위다. 배포 승인을 다시 요구하지 않는다.
- 판정 시각: 2026-11-17 KST.
- 소스 브랜치: `codex/managed-budget-live-20261117`.
- 읽기 전용 점검 도구: `742d5b5d788c330ff782552e2a6a6657508d04f6`.
- 구현 커밋: `6c3a100f5460327df8eea21f5003dc516e63fe90`.
- 서버 산출물 브랜치: `release/account-managed-budget-20261117`, 커밋 **`e070fde59ba363937a70cf569260d6bdb8c0f016`**. 일반 push 후 동일 원격 SHA 확인.
- **운영 배포·환경변수 쓰기·한도 변경·AI/결제 호출은 실행하지 않았다. 자동 증감은 아직 운영에 적용되지 않았다.**

구조화 요약: [EVIDENCE.json](RELEASE-004-MANAGED-BUDGET-LIVE-20261117-EVIDENCE.json).

## 고정된 배포 후보

패키지 SHA256은 `322c1a7a43ec380010a7f5478d5e20269d62f510a149ae96f3058ed0a8457177`이며, 182파일/1,812,192bytes다. 운영 `4e1b54c`를 단일 부모로 둔 artifact 전용 커밋에 24추가/36수정/0삭제를 담았다. 모바일 소스·사용자 입력 혼입은 없다. 모든 artifact Git blob이 검증 패키지와 바이트 단위로 일치한다. 소스 manifest의 182개 입력은 Git 소스와 CRLF→LF 정규화 후 모두 일치한다(원시 바이트 동일10, 줄바꿈 차이172). 두 종류의 동일성을 혼동하지 않는다.

현재 운영 build 명령의 SHA는 여전히 `4e1b54c`다. 다음 명령은 **필수 관문 완료 후 적용할 후보**이며 이번에 Render 설정에 저장하지 않았다.

```sh
test "$(git rev-parse HEAD)" = e070fde59ba363937a70cf569260d6bdb8c0f016 && npm ci --omit=dev --omit=optional --ignore-scripts --no-audit --no-fund && node check.cjs
```

시작 경로는 기존 `app/src/server/runAccountVerification.js`를 유지한다. 자동 예산 및 기준선 socket의 환경변수는 검증 뒤 별도로 켜야 한다. 순수 설정 checker의 exit2/NOT_APPROVED를 배포 성공으로 해석하지 않으며, 이 checker를 무조건 실패하는 build 후속 명령으로 잘못 연결하지 않는다.

## 실제 운영 확인

Render 플러그인 조회와 승인된 Account 전용 Web Shell 연결은 정상 작동했다. 다른 브라우저 탭이나 비밀값 원문은 열람하지 않았다. Shell은 service ID와 현재 SHA를 먼저 대조했고, 환경값의 존재 여부 및 고정된 비민감 enum만 출력했다. `printenv`, 비밀 파일 출력, 사용자 DB 조회는 없었다.

| 항목 | 실제 관측 |
|---|---|
| Workspace | 이전에 승인한 `tea-dapqba8473hc73bt7u30` |
| Account | `srv-db9j7ndg1s2s738ts8mg`, `4e1b54c6ebf53bd7ef6f347be3e65441c829563e`, live `dep-dbfu8uh42hec73d11e2g` |
| Gateway | `srv-dapr62s9v7es739l8ejg`, `2c7e5c970cdf95a587178ed988dee1d6b2ada609`, live `dep-dbsi66mk1f9s739c2tbg` |
| Account 실행 환경 | Linux, Node `v24.22.1` |
| 인스턴스·디스크 | 서비스별 1 instance, 기존 1 GB `/var/data` 디스크. 변경 없음 |
| 자동 배포 | 두 서비스 모두 OFF. 기존 build 명령이 운영 SHA에 고정돼 있음 |
| Account OpenAI 입력 | `OPENAI_API_KEY`, `OPENAI_COSTS_ADMIN_KEY`, `OPENAI_COSTS_PROJECT_ID` 존재. 이번 조회는 권한·키 귀속 재검증이 아님 |
| Account 운영 화면 | `VERORY_OPERATIONS_ENABLED=1`, admin identities 설정 존재 |
| 결제 모델 | `credit-packs` |
| 자동 예산 | `VERORY_MANAGED_AI_BUDGET_ENABLED` 미설정 |

다음 5개 입력은 실제 프로세스 환경에 없었다. 저장된 값이 아직 재배포되지 않았다는 추측으로 PASS 처리하지 않았다. 같은 서비스의 Environment 화면도 읽기 전용으로 확인했다.

1. `VERORY_OPERATIONS_OWNER_IDENTITY_SHA256`
2. `VERORY_MANAGED_AI_BUDGET_JSON`
3. `VERORY_MANAGED_INFRASTRUCTURE_JSON`
4. `RENDER_READONLY_API_TOKEN`
5. `VERORY_BUDGET_GMAIL_OAUTH_JSON`

이는 OpenAI가 Gmail이나 Render 토큰을 요구한다는 뜻이 아니다. **현재 후보 구현이 실제 인프라 비용 조회와 경보 연결을 시작 조건으로 묶고 있다는 뜻**이다. `accountVerificationPreparation.ts`의 `MANAGED_BUDGET_BINDING_REQUIRED`를 우회하거나 가짜 입력으로 대체하지 않았다. 관리자 키만으로는 이 설정들이 자동 구성되지 않는다.

고정 공개 도구 경로의 metadata 조회에서는 `/usr/bin/ffmpeg`가 293,288 bytes의 일반 파일이고 leaf symlink가 아님을 확인했다. 나머지 두 승인 경로에는 없었다. 이 관측은 실행 파일 SHA·상위 링크 경계·공식 출처·공유 라이브러리·AAC 디코딩 검증을 대신하지 않는다. 실제 FFmpeg 실행 0회.

고정 커밋의 공개 점검 도구를 GitHub raw에서 가져와 해시 대조 후 메모리에서 실행하려던 별도 시도는 `MANAGED_PREFLIGHT_STOP`으로 종료됐다. 원시 오류를 출력하지 않아 실패 단계/HTTP 원인은 UNKNOWN이다. 해당 전체 helper의 실제 실행 성공으로 계산하지 않는다. 앞뒤의 짧은 presence/metadata 조회는 별도로 성공했다. 이 시도에서 GitHub 자격증명은 전달하지 않았고 재시도/다운로드 저장은 없었다.

## 실제 구현한 개선

- 오래된 비용 구간을 갓 동기화한 것으로 표시한 응답을 거부한다. `syncedAtMs`뿐 아니라 `periodEndMs`도 15분 안이어야 한다. 기존 코드의 방어 누락이며 운영에서 실제 악용됐다고 주장하지 않는다.
- 현재 비용을 새 managed 장부에 연결하는 **같은 runtime의 기준선 전용 UNIX socket**을 구현했다. status/prepare/정확한 승인 digest reconcile만 가능하다. 기준선은 증가만 하고 결과는 HOLD다. 재개·한도 변경·이용권 수정은 지원하지 않는다.
- 새 private directory 0700/socket·descriptor 0600, service/instance/source/artifact/boot 결속, generation/revision/sequence/만료, 프레임 상한, 비차단 파일 열기·링크 거부를 적용했다. 시간 초과 뒤에도 실제 await 종료까지 BUSY·추적을 유지하고 늦은 쓰기를 거부한다.
- 같은 OS UID의 배포 운영 권한과 Firebase 앱 소유자 인증을 구분했다. 기존 owner HTTP/API 보호를 유지한다. 전체 writer 정지나 독립 OS 격리로 주장하지 않는다.
- 공개 경로만 제한적으로 검사하는 사전점검 도구와 합성 시험을 추가했다. 비밀 원문·raw 오류를 출력하지 않는다.
- 구버전 emitted 코드에서 후보 emitted 코드로의 실제 SQLite schema 이행을 **합성 자료**로 검증했다. 기존 구매·예약·환불 부채·암호화 행·삭제 기록·출처 UNKNOWN을 보존했다. 다음 KST 월초 전환 및 재시작 HOLD를 확인했다.

절차: [AI_BUDGET_DEPLOYMENT_CONTROL.md](../../docs/AI_BUDGET_DEPLOYMENT_CONTROL.md).

## 검증 결과

| 검증 | 결과 |
|---|---|
| 관련 TypeScript/Jest 13파일 | 최종 378 PASS |
| 구버전 원장 이행 | 11 PASS, 최종 13.125초 |
| 읽기 전용 파일/비밀 경계 도구 | 26 PASS |
| TypeScript | `node node_modules/typescript/bin/tsc --noEmit` exit 0 |
| 정본 workspace | `npm run workspace:check` PASS, `b269fe2d18119163ff9ebf325a9a80a9ae74cbb4`, v88 정본. 내부 배포 v89와 구분 |
| staged diff/비밀 패턴 | PASS. 개인 절대경로·실제 키 패턴 발견 0 |
| 독립 코드 검토 | 구체적 차단 사항 없음 |

중복 합산하지 않은 관련 시험은 **415 PASS**다. 전체 저장소 시험을 모두 실행했다는 뜻은 아니다. 최초 `--runTestsByPath`는 현재 Jest 설정상 tests를 찾지 못해 실행 0이었다. 올바른 `--testMatch` 실행의 12개 HTTP 시험은 샌드박스 localhost `EACCES`로 실패했고, 그 두 파일만 권한 검토 후 같은 합성 localhost 경로로 다시 실행해 12/12 통과했다. 실제 외부 AI/결제 요청은 없었다.

Linux native UDS probe는 공개 코드만 포함하도록 생성·소스 pin 대조·독립 검토까지 완료했다. 실제 Linux 실행은 **아직 0회**다. 기존 다른 Linux 복구 시험을 이번 제어의 실행 증거로 재사용하지 않았다.

## 배포 전 남은 순서

1. 소유자가 인증해야 하는 Render 조회용 권한과 Gmail send-only OAuth 연결을 준비한다. 비밀값은 Account 서비스에 직접 등록하며 채팅/Git/로그에 남기지 않는다. Render key 이름만 `READONLY`라고 해서 실제 권한이 제한됐다고 간주하지 않는다.
2. 기존 관리자 1명의 검증된 identity와 owner 설정을 결속한다. 최신 실제 서비스/디스크 요금표, OpenAI 단가·환율·기존 조직 USD15 상한 안의 정책, 정확한 linked alert를 검증해 두 JSON을 구성한다. 조직 상한을 자동으로 올리지 않는다.
3. 고정 Linux FFmpeg 출처/해시/디코딩과 새 UDS 합성 실행을 검증한다. 최신 일관된 백업의 복원본에서 실제 원장 이행을 확인한다. 이전 성공한 백업/복원 증거는 보존하되 최신 DB 이행 완료라고 과장하지 않는다.
4. 검증된 서버 패키지만 기존 서비스의 별도 배포 브랜치로 연결해 HOLD 배포하고, 정확한 deploy ID/live/readiness를 확인한다. 공식 비용을 대사한 뒤 소유자 재개와 자동 한도 영수증을 확인한다.

현재 가장 먼저 필요한 외부 입력은 **운영 비용 조회·경보의 인증 연결**이다. 기존 키를 교체하거나 누락된 credentials를 임의 생성하지 않았다. 배포 자체는 이미 승인됐으며, 이후 중단 이유를 “배포 승인 미확보”라고 바꾸지 않는다.

## 보존과 실제 실행 횟수

- 운영 deploy/환경변수 쓰기/한도 변경/AI·결제 요청/메일 전송/DB 읽기·변경/백업 재캡처/기기/Play 변경: 모두 0.
- 기존 Account/Gateway 운영 SHA, 사용자 데이터, 개인키·암호 파일, 복구 번들, 실패 증거 보존.
- 후보·시험·패키징 산출물은 후속 배포 검증 자료로 보존한다. 기존 캐시/자료 삭제 0. 이번 종료 작업에서 전체 디스크 재귀 스캔이나 전수 해시는 반복하지 않는다.
- 이번 생성 목록의 8개 범위만 metadata 측정: 693파일/8,908,463bytes, 링크 건너뜀0. 합성 이행 증거2개·native probe·검증 영수증·artifact 준비 및 패키지3개를 포함한다. 전체 workspace 증가량이나 볼륨 실확보량은 아니며, 같은 범위의 직전 측정이 없어 증가량 비교 불가다. 모두 후속 참조 증거로 보존, 삭제/확보0.
- TASK026/028·Track B HOLD 유지, 다음 TASK 자동 시작 0. **자동 비용 연동 운영 PASS 또는 공개 출시 GO를 선언하지 않는다.**

Render 동작 참고: [배포](https://render.com/docs/deploys), [환경변수](https://render.com/docs/configure-environment-variables), [API key 권한](https://render.com/docs/api). 스키마 이행 뒤 Render 코드 rollback이 기존 디스크 데이터를 되돌리지 않는다는 점을 별도로 유지한다.
