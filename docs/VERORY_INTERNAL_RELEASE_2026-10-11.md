# VERORY 내부 테스트 실행 기록 — 2026-10-11

Google Play **내부 테스트 게시 완료**. 기존 Render 인증으로 Logs·readonly 원장 읽기에 성공했고 승인된 LIVE Gateway 교체 배포도 **완료**했다. 실제 비용 이벤트 데이터·지속 감시는 **미확인**이다. 최신 배포·원장·artifact 증거는 문서 마지막 절을 따른다.

기존 `codex/ai-cost-telemetry` worktree의 시작 HEAD 5b37cfeda3af80ac582aeacd565f9e72a470e526와 미커밋 그래프 9파일을 이어서 검토했다. 원래 Documents checkout의 소스·미커밋 자료는 reset/덮어쓰기하지 않았다. 모델·프롬프트·재시도·차감·계정 삭제·보존 정책도 변경하지 않았다.

## 실제 내부 게시

| 항목 | 확인 결과 |
| --- | --- |
| package | com.justspeak.app |
| 기존 트랙/업로드 최대 코드 | 23 / 1.0.0-beta.5-play.11, 기존 내부 테스터에게 제공 중 |
| 새 versionCode / versionName | **24 / 1.0.0-beta.5-play.12** |
| 최종 콘솔 상태 | **내부 테스터에게 제공됨**, 트랙 활성, 최신 출시 버전 24 |
| 콘솔 게시 시각 | 2026-10-11 11:56 Asia/Seoul |
| 검토 표시 | 검토되지 않음 (내부 테스트 콘솔 표시) |
| release ID | 12; internal track ID 4700984984265510346 |
| 소스 commit | 2c7e5c970cdf95a587178ed988dee1d6b2ada609 |
| 고정 AAB | .local-beta/review-release/VERORY-internal-v24-2c7e5c9.aab |
| 크기 | 55,044,018 bytes |
| AAB SHA-256 | 22737B0903D0CF22906E4EC9226DB1AE2ABDB65E3E210DE176CE2B25273B21ED |
| 기존 업로드 certificate SHA-256 | E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0 |
| debuggable | false |

[확인한 내부 트랙](https://play.google.com/console/u/0/developers/5516672297480411452/app/4973768779653733615/tracks/4700984984265510346?tab=releases). `.local-beta/review-release/play-internal-v24.jpg`와 identity.json에 비밀 없는 게시 증거를 보존했다. App Bundle 준비와 게시를 구분하여 기록했고, v23 후보는 업로드하지 않았다. 신규 Play scope/키·권한 변경 없이 기존 Console 로그인으로 수행했다. 공개 출시나 기존 사용자 edit 삭제는 하지 않았다.

Play 업로드·검증이 새 AAB를 정확히 24/play.12로 인식했다. 전화/태블릿 등 지원 기기의 감소·증가는 0이다. 비차단 경고 1개는 R8/proguard 가독화 파일 부재이며 이 작업에서 난독화 설정을 바꾸지 않았다. 실제 Play 기기의 설치·LIVE AI 실행은 이번 작업에서 수행하지 않았다. 유료 AI 테스트는 0이다.

짧은 로컬 빌드 절차:

```powershell
$env:ORG_GRADLE_PROJECT_veroryNativeBuildStagingDirectory='C:\Temp\v24telemetry'
./scripts/buildAndroidPlayBundle.ps1
```

기존 성공한 native staging 옵션과 외부 DPAPI upload-signing wrapper를 사용했다. offline Gradle, JAR 서명, 기존 certificate policy, package/version/debuggable 검증을 통과했다. immutable AAB 복사본 hash도 원본과 일치한다. client bundle 검사에서 발급된 sk-proj/sk-svcacct/jmb 패턴 없음, root .env 파일 0, 기존 HTTPS Gateway URL 존재를 확인했다. EAS·유료 클라우드 빌드·새 인증정보 생성 없음.

## Gateway와 운영 연결

Gateway artifact `056e5f2a23ed25ea74650ca99866588bcd9189f6a02db0944132a53aec437ac7`, 70 files, sourceRevision=2c7e5c970cdf95a587178ed988dee1d6b2ada609. 로컬 Node 24.15.0 / better-sqlite3 13.0.3 / payload hash / 메모리 SQLite 검사를 통과했다. Render Linux/Node 24.21.0 환경의 빌드·실행 검사는 미실행이다. `dist/beta-gateway/<artifactId>` 준비와 운영 deploy를 구분한다.

기록상 기존 대상은 just-speak-beta-gateway / srv-dapr62s9v7es739l8ejg / Singapore / 단일 instance / 기존 /var/data/just-speak/gateway.sqlite다. 과거 배포 문서는 mobile repository의 p1-ai-quality-spike branch 직접 배포를 기록하며, artifact 준비 runbook은 별도 private artifact repository 및 immutable commit 수동 배포를 설명한다. 현재 적용된 repo/branch/build/start command·runtime mode·deployed revision·기존 disk·다른 서비스와의 공유 여부를 인증된 콘솔에서 확인하지 못했다. 따라서 어느 절차도 임의로 선택하거나 운영에 배포하지 않았다.

실제 Render Logs·차감 원장은 아직 읽지 못했다. RENDER_API_KEY/RENDER_API_TOKEN 또는 CLI가 제공되지 않았고 기존 Dashboard가 로그인 화면이다. 자동 승인 검토가 로그인 버튼 클릭을 불확실한 인증 동작으로 거절했고 사용자의 직접 기존 로그인 완료를 기다린다. 기존 인증 기반 읽기 외에 새 키/권한/외부 전송을 만들지 않았다. 공개 health 200을 운영 계측 근거로 사용하지 않았다. **운영 감시 비활성; 마지막 실제 운영 데이터 시각 미확인**이다.

현재 Play API의 안전한 실제 오류는 HTTP403/code403/PERMISSION_DENIED/ACCESS_TOKEN_SCOPE_INSUFFICIENT/googleapis.com이다. 임시 edit 생성 요청이 거부되어 새 edit는 생성되지 않았다. API enabled/app permission/package 문제까지는 이 응답으로 판단할 수 없다. 사용자는 이후 scope 추가 재인증을 승인했지만 Console 접근이 성공해 추가 인증 범위 변경을 실행할 필요가 없었다.

남은 정확한 단계: Render 기존 계정 직접 로그인 → 해당 service identity/현재 mode/revision/repo/build/start/disk/테스트 영향 확인 → 기존 Logs의 실제 비용 이벤트와 readonly 원장 COUNT 읽기 → 대상이 확정된 기존 VERORY 테스트 Gateway에 검증 artifact의 승인된 수동 배포 절차 적용 → 유료 테스트 호출 없이 운영에서 발생하는 새 이벤트의 source/mode/version/freshness 재확인. 지속 읽기에 기존 인증 지원이 없어서 새 자격증명·권한 확대·새 외부 전송이 필요하면 해당 단계만 별도 승인받는다.

## 최종 검증

| 검사 | 결과 |
| --- | --- |
| TypeScript --noEmit | PASS |
| 관련 회귀 | 12 suite / 113 PASS / 0 fail / 0 skip |
| 허용 범위 전체 | 84 suite / 861 PASS / 4 기존 실패 / 2 skip |
| 신규 assertion 실패 | 0; 기존 4개의 이름·정규화 원인 모두 저장된 baseline과 일치 |
| Native 프로세스 종료 | practiceAnalysisDiagnostics 1건, 같은 소스의 단독 재실행 12 PASS / exit 0; 최종 미해결 infrastructure failure 0 |
| 제외 | stage1Runner, targetedRetestPrep, qwenRetest, localApiEnv, durableAudioExport, stage2Runner 6 suite (기본 인증파일/과거 개인 오디오 접근) |
| Expo install --check | PASS; offline validation 신뢰도 경고 |
| Expo doctor | 20/21; 기존 non-CNG native/app.json 동기화 경고 1개 |
| diff --check | PASS |
| 모바일/데스크톱 그래프 | 390×844 / 1280×1000; 가로 overflow 없음, 보이는 SVG 3개, 합성/누락/단절/원화 가정 표기 확인 |
| 미실행 | 유료 AI 테스트, 실기기 Play v24 설치/E2E, Render Linux deploy/runtime/로그/원장 검증 |

기존 실패는 feedbackRevealPolish09E의 320/411/840 레이아웃 문자열 assertion 3개와 tests/server/blindFeedbackComparison08H.test.ts의 docs/피드백_Sample.md reference document 부재 1개다. 실제 UI 신규 실패로 분류하지 않는다. 이전 전체 963 PASS/11 fail 기록을 이번 전체 실행 결과로 주장하지 않는다.

그래프의 공식 요금·시간 구간·원화 가정·영수증/원장 구분과 dot의 안전한 반복 명령·필요 환경·15분 freshness 경계는 [모니터 점검 방법](VERORY_AI_CALL_MONITOR_2026-10-11.md)의 승인된 후속 작업 절을 따른다. 현재 반복 경로는 기존 인증된 Console에서 선별한 메모리 JSONL의 수동 snapshot이며 지속 자동 감시 연결이 아니다.

화면 증거: .local-beta/review-graphs/demo.html, desktop.jpg, mobile.jpg는 **합성 데모**다. disconnected.html/disconnected.jpg는 현재 운영 데이터를 확보하지 못한 상태이며 0원/정상으로 표시하지 않는다. 이 로컬 증거는 Git에 원시 이벤트·음성·비밀정보를 새로 저장하지 않는다.

## Render 기존 로그인 후 읽기 검증 — 2026-10-11 12:38 KST

사용자가 직접 기존 Render 로그인 완료를 알린 뒤 같은 Dashboard에서 기존 프로젝트·서비스·Logs·Web Shell·Disk를 읽었다. 이전 로그인 차단은 해소됐다. 새 인증정보·권한·외부 전송은 만들지 않았다.

- 현재 서비스: `just-speak-beta-gateway` / `srv-dapr62s9v7es739l8ejg`, Singapore, `0.5c-512mb`, Web Shell의 단일 instance `f4rhq`. 프로젝트에는 서비스 1개가 표시된다. Console environment 이름은 Production이지만 실제 프로세스는 `BETA_ENV=test`, `OPENAI_UPSTREAM_MODE=live`, 기존 live authorization=true다.
- 실제 deployed source: `ea92bd3a7cd99d7453113dc47365f683d8777efe`, deploy `dep-dauci8lg1s2s73cdiup0`; 원격 `guinevere-dk/just-speak`, branch `p1-ai-quality-spike`. 준비 runbook의 별도 artifact repository 방식이 아니라 현재 Console에 설정된 원본 저장소 고정 revision 빌드 방식이다.
- Node 24.21.0, 기존 1 GB disk `/var/data`, 실제 DB `/var/data/just-speak/gateway.sqlite`. 배포된 artifact에 `costLedgerSummary.js`는 아직 없다.
- 기존 Web Shell에서 artifact의 better-sqlite3를 사용해 DB를 `readonly:true,fileMustExist:true`로 열고 `query_only = ON` 후 `SELECT COUNT(*) AS count FROM beta_feedback_receipts WHERE completed_at >= ? AND completed_at < ?`만 실행했다. 성공: **0건**, 구간 `2026-10-10T03:35:54.376Z` 이상 `2026-10-11T03:35:54.376Z` 미만, checkedAt `2026-10-11T03:35:54.376Z`. 모드 provenance가 없는 `mixed_or_unknown` 실제 원장 숫자다. 비용 0원·live 성공 수·개별 차감 대사로 해석하지 않는다. 개인 행/DB 파일/원문/음성을 읽거나 저장하지 않았다.
- 운영 Application Logs 읽기도 성공했다. 최근 24시간 및 7일의 `beta_upstream` 검색은 `No matching logs`다. coverage는 unknown이고 비용 마지막 데이터 시각은 null이다. 빈 검색을 0원/정상으로 바꾸지 않는다. 새 계측의 started/version-2/receipt 스트림은 아직 배포되지 않았다.
- 실제 최근 로그 2026-10-11 12:33:09–12:34:49 KST에는 Play Integrity Google decode 성공 후 `UNEVALUATED`, versionCode=null, appPackageMatch=false, certificateMatch=false, `PACKAGE_MISMATCH` 거절이 보인다. request package/nonce/timestamp 검사는 성공했다. 앱 설치 경로·Google verdict의 정확한 원인은 이 로그만으로 확정하지 않는다. v24 게시 여부와 별개의 실제 기기 인증 문제다. 보안 검사 완화나 새 유료 AI 호출은 하지 않는다.
- `.local-beta/render-read/summary.json` / `summary.html`은 합성 아닌 실제 원장 집계를 반영한다. 비용 그래프는 데이터 미확인으로 남긴다. 지속 비용 감시 활성화는 아직 아니다.

### 검토 가능한 Gateway 교체안

기존 LIVE 테스트 Gateway를 source `2c7e5c970cdf95a587178ed988dee1d6b2ada609`으로 수동 고정 revision 배포한다. 이미 생성·검증한 artifact ID는 `056e5f2a23ed25ea74650ca99866588bcd9189f6a02db0944132a53aec437ac7`이다. 현재 운영 revision 대비 server diff는 비용 trace/usage 진단과 보고서이며 모델 설정·prompt·runGateway·원장/재시도·보존 구현은 변경되지 않았다. runtime dependency lock, source policy, 기존 인증과 disk를 유지한다. 새 서비스·유료 플랜·새 키를 만들지 않는다.

현재 Build Command의 첫 고정 SHA만 `ea92bd3...`에서 위 `2c7e5c...`로 바꾸고 기존 공식 Console의 Manual Deploy → Deploy a specific commit에 동일한 전체 SHA를 지정한다. 기존 source branch는 유지해 일반 최신 branch 배포가 고정 SHA 검사를 통과하지 못하도록 한다. Start Command는 `umask 077 && cd "$(cat dist/beta-gateway-selected)" && exec node app/src/server/runGateway.js`를 유지한다. 배포 시 실제 Linux build/runtime check, artifact ID/sourceRevision/hash, gateway_listening mode, readonly 원장 동일 구간 COUNT를 재확인한다. 유료 AI 테스트 대신 자연 발생 비용 이벤트를 확인한다.

기존 disk가 있는 단일 LIVE instance 교체이므로 짧은 서비스 중단과 진행 중 요청 중단 가능성이 있다. 이전 실행 승인은 Play 내부 게시를 명시했고 실제 LIVE Gateway 교체는 별도 승인으로 확정한다. **현재 이 교체안은 실행하지 않았다.** 실패 시 기존 `ea92bd3...` 고정 build SHA와 기존 성공 revision을 복구하며 DB rollback/초기화는 하지 않는다. Play Integrity 거절을 해결하는 배포로 주장하지 않는다.

## 승인된 LIVE Gateway 교체 배포 완료 — 2026-10-11 13:14 KST

사용자가 준비된 기존 LIVE Gateway 계측 배포를 명시 승인했다. 기존 인가된 Console에서 Build Command 첫 고정 SHA만 2c7e5c970cdf95a587178ed988dee1d6b2ada609으로 바꾸고 Manual Deploy → Deploy a specific commit에서 동일한 전체 SHA/commit title을 선택해 실행했다. source branch p1-ai-quality-spike, Start Command, 기존 mode/auth/limits/disk/플랜은 그대로다. 새 credential·scope·resource·유료 AI 테스트·public Play rollout 없음.

| 실제 운영 검증 | 결과 |
| --- | --- |
| service / deploy | srv-dapr62s9v7es739l8ejg / dep-db5go2o473hc73b3q420 |
| sourceRevision | 2c7e5c970cdf95a587178ed988dee1d6b2ada609 |
| Console 상태 | **Deploy succeeded / Live** |
| Console 배포 시작 / duration | 2026-10-11 13:09:47 KST / 1m13s |
| 실제 시작 / live log | 13:10:53 gateway_listening, mode=live; 13:11:00 service live |
| runtime / compiler | Linux Node 24.21.0 / TypeScript 6.0.3 |
| 운영 artifact ID | f8edcc301e9ed2f4d83d6c658162194f706ca237b8d8e5645e73d22f32bae233 |
| files / payload digest | 70 files / 41ea84a715e77e8312fc49aed0926dbdc09ce1a20ad6211b26678919aca981f0 (manifest.files JSON SHA-256) |
| 빌드·실행 검사 | npm ci + artifact_runtime_ok; 새 Web Shell에서도 check.cjs PASS |
| 실제 mode / 환경 | LIVE / BETA_ENV=test / 기존 live authorization=true |
| 기존 자원 | 0.5c-512mb / 기존 1 GB /var/data / 기존 gateway.sqlite; 새 instance mpnww |
| 동일 원장 구간 재조회 | 2026-10-10T03:35:54.376Z–2026-10-11T03:35:54.376Z, COUNT=0 일치; checkedAt=2026-10-11T04:11:59.123Z |
| 최신 24시간 원장 | 2026-10-10T04:14:27.243Z–2026-10-11T04:14:27.243Z, COUNT=0, checkedAt=2026-10-11T04:14:27.332Z |
| 비용 로그 검색 | 배포 후 Last hour beta_upstream / beta_success_receipt 각각 No matching logs |

운영 artifact ID와 Windows 로컬 056e5f...의 차이를 조사했다. 동일 sourceRevision의 git blob(LF) source hash와 로컬 payload의 CRLF→LF만 반영해 manifest를 재계산하자 **f8edcc... 전체 ID와 payload digest가 운영 결과와 정확히 일치**했다. payload 줄바꿈 차이 파일은 betaStore.js, closedBetaStore.js, qualityStore.js, serverOpenAiAdapters.js 4개다. 소스/model/prompt/정책 변경을 추가한 것이 아니다. 원래 immutable 로컬 artifact는 수정하지 않았다.

새 compiled costLedgerSummary.js를 실제 운영 Web Shell에서 실행해 readonly/fileMustExist/query_only 숫자 조회에 성공했다. 같은 디스크·DB 경로와 구간 COUNT를 확인했으나 모든 개인 행의 hash 보존을 별도로 검증했다고 주장하지 않는다. DB 파일/개인 행을 다운로드하거나 reset/restore/백업하지 않았다. health 200만으로 계측 성공을 주장하지 않는다.

배포 성공 증거: `.local-beta/render-read/gateway-deployed.jpg`. 실제 원장 반영 보고서: `post-deploy.json`, `post-deploy.html`, 보고 생성 2026-10-11T04:14:56.092Z. 원장은 mixed_or_unknown이며 live receipt·비용 분모·invoice와 별도다. 비용 마지막 데이터/lastLiveDataAt은 null이고 coverage unknown이다. empty input의 disconnected는 비용 이벤트 입력이 확보되지 않았다는 뜻이며 Render 기존 로그인·원장 읽기 성공과 구분한다. **계측 배포와 운영 읽기 경로는 확인, 실제 비용 시계열·지속 감시 활성화는 아직 미확인**이다.

최종 source runtime 코드는 이전 검증한 2c7e5c9 그대로다. 최종 코드 타입 검사/관련 113 PASS/허용 전체 861 PASS·4 기존 실패·2 skip/신규 실패0 기록을 유지하며 이번 단계의 새 Linux runtime/hash/원장 읽기를 추가한다. 모바일 Play v24를 재빌드/재게시하지 않았고 기존 내부 테스트 24 / 1.0.0-beta.5-play.12는 유지한다. 실제 Play 설치·LIVE E2E는 미실행이다.

남은 정확한 확인: 기존 정상 테스트 사용에서 자연 발생한 beta_upstream_attempt_started/attempt와 beta_success_receipt를 기존 Console로 읽고 telemetryVersion=2 / live / provider units / eventTimestamp / invocation을 확인한 뒤 개인 식별자를 출력하지 않는 CLI stdin 집계를 갱신한다. 유료 시험 호출을 임의로 만들어 연결을 증명하지 않는다. 이전 Play Integrity UNEVALUATED/PACKAGE_MISMATCH 거절의 실제 기기 설치/라이선스 원인은 별도 확인 대상이며 보안 완화로 해결하지 않는다. 자동 수집/새 credential 없이 현재 기존 인증의 수동 반복 읽기만 확보됐다.

추가 검증(13:18 KST): 운영 Linux에서 compiled costLedgerSummary stdout을 compiled costMonitor stdin에 직접 pipe해 기존 원장 → 모니터 집계 연결을 실행했다. count=0, mixed_or_unknown, ledger checkedAt=2026-10-11T04:18:01.530Z, lastCheckAt=2026-10-11T04:18:01.531Z, lastDataAt/lastLiveDataAt/confirmedCurrencyCost=null, verdict=observation_incomplete를 확인했다. 위 동일 구간이며 합성 이벤트는 없다. 운영 CLI로 이 상태를 정상/0원으로 바꾸지 않는 것까지 검증했다.

실제 원장 snapshot 화면을 desktop 1280×1000 및 mobile 390×844에서 확인했다. clientWidth/scrollWidth 1265/1265 및 375/375, 보이는 SVG 각각 3개로 가로 overflow 없다. 비용/호출/실패율/이상 시각은 미확인, 실제 원장만 0건/mixed_or_unknown/조회 시각을 표시한다. `.local-beta/render-read/post-deploy.jpg`, post-deploy-mobile.jpg는 **실제 원장 집계·비용 미관측** 화면이며 synthetic 화면이 아니다. 잠시 사용한 미리보기는 명시적 127.0.0.1만 bind하고 보고서 한 파일만 제공했으며 검증 뒤 종료했다.
