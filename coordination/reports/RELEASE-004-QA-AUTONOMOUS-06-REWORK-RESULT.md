# RELEASE-004-QA-AUTONOMOUS-06 REWORK — REVIEW

**QA_APK_READY / REVIEW.** 시도2에서 JS/Hermes 내장 ARM64 QA Debug APK를 생성하고 실제 파일을 검증했다. 시도3은 사용하지 않았다. 기기 설치/실행은 하지 않았으며 정식 AAB·출시 검증은 별개다.

- 최신 REWORK 기준 `1cc8c1bf800ce4a42c030c2fa7b94d49e9eab4eb`, clean fetch/ff-only.
- 구현 커밋 **`b014e93d91cd65c145c8dd0b02df938d92597a26`**, 협업 브랜치 `codex/isolated-learning-transfer`.
- 이전 구현 `e99e97be3ff73793b8451b5ad5c01982901228ab`와 첫 결과 `b639b02856bdf5aad657a575eb940373dd11a1ca` 보존.
- 모델 GPT-6 Astra / 사용자 지정 XHigh. 별도 추론 수준 실행 ID 미노출, 하위 모델/에이전트 사용0.
- 구조화 검증: [REWORK-VALIDATION](RELEASE-004-QA-AUTONOMOUS-06-REWORK-VALIDATION.json).

## 검증한 APK

로컬 보존 위치: **`C:/b/q06-99bc944/android/app/build/outputs/apk/qaDebug/app-qaDebug.apk`**. APK·QA key·원시 로그를 Git에 올리지 않았다.

| 항목 | 실제 바이너리 검증 |
|---|---|
| bytes / SHA256 | **59,689,501** / **`6c6a5d9689bb42dfa726dc116c58f4048dffc5ac6ed4c5bbea68416163cbc7f6`** |
| package / versionCode | **com.justspeak.app.qa / 88** |
| versionName / label | **1.1.9.qa / My OPIc QA 88** |
| Debug / 서명 | aapt `application-debuggable`, apksigner verify 성공 |
| 인증서 SHA256 | **`2643e2b373b40097790ff6a184d172ef3db5ad56b40ef18e0518711db4f84116`** — 재개 전 QA06 임시 key의 공개 cert와 APK signer가 일치. 운영 키 아님 |
| JS/Hermes | APK `assets/index.android.bundle` **3,000,916bytes**, HBC magic **`c61fbc03c103191f`** |
| bundle SHA256 | `c5875462f0af7895138e6ba15536a62c0514b0dcfa2b3f5239ab61c60cbb1440` |
| native ABI | **arm64-v8a만**, `.so`17개, Hermes library 포함 |
| 키 파일 포함 | APK에 `.jks/.keystore/.p12/.dpapi` 없음 |

기존 `verify_apk.py`가 SDK aapt/apksigner, 새 QA06 key의 **공개 cert export**, ZIP/Hermes/ABI 검사를 수행했다. 소스 문자열만으로 위 바이너리 결과를 판정하지 않았다. 별도로 생성 BuildConfig는 `VERORY_QA_STANDALONE=true`, AI/billing/verification/internal-canary/localFastDev/metadata/transfer flags=false였다. BuildConfig 확인을 실제 로그인/AI/결제 사용 성공으로 바꾸지 않는다. **기기/ADB/설치/앱 실행0**, 오프라인 녹음·재시작 보존·기능 E2E는 NOT_RUN.

## 재개 gate와 로그 개선

`run-attempt.ps1`은 시도2/3만 받도록 변경했다. 신규 `rework-budget.ps1`은 첫 receipt/marker의 아래 고정 hash와 `NETWORK_RECEIVE_GOAL`, `PLAY_ISOLATED_CHILD_CANCELLED`, 자손0, exitCode=null, marker=false,239.9406551초,2,269,203,209bytes를 모두 확인한 경우에만 이번 REWORK 예외를 적용한다. 다른 abort/failure를 전역 허용하지 않는다.

- 첫 receipt SHA256: **`a895880897d75240a1aadd91b739a4ea806e63d770a3894d94098c7c67574922`**.
- 첫 attempt marker SHA256: **`96bdfeeb8e94d5cbf87dc88292722c313ff3fe5e1ec66711d07830ab09ec9a68`**.
- QA key receipt SHA256: `124d9185848b8dcef85c08137ef5688ceef0639d687499eebacde26d29aec8fd`.

시도1 재호출·시도4·미래 marker 선존재·이전 receipt 누락/변조·성공 후 재시도·불확실한 종료·추가 abort/failure는 거부한다. 시도2 완료 receipt/marker에도 integrity hash를 남겼다. 누적 시간·수신량을 이전 receipt에서 더하고, 사전 gate와 실행 중 monitor가 동일한 **8GiB** 값을 사용한다. 카운터 reset/어댑터 변화도 계속 거부한다.

stdout/stderr는 **동일한 Job 안의 cmd/Gradle**에서 해당 시도 전용 새 파일로 직접 기록하도록 했다. 파일을 create-new로 예약하며 이전 로그를 덮어쓰지 않는다. Job helper 원본·kill-on-close/자손 종료 코드는 그대로다. 각 stream4MiB 관측 중단을 추가했으며 파일 상한은 monitor 주기 사이 초과 가능한 관측 기준이다. 이 변경은 강제 종료 합성 시험에서도 두 stream과 자손0을 보존했다. 이번 성공 로그 hash:

- stdout `d6022b409c0662b117dff92f48894997615e20aeb096368f385055d20bc03cc9`
- stderr `3ecf827479ca76a6a3e9f3adf1dbd1e30cb8b2b00c9d98d24aada341580e5b8c`

## 시험과 실행

| 검증 | 결과 |
|---|---|
| `test-rework.ps1` | **26 PASS**, Gradle0. 재개 승인·receipt/marker 변조·순서·8GiB/60분/10GiB/free8GiB 경계·종료 불확실·카운터 reset/어댑터 변경, 실제 Job 아래 정상/timeout cmd+Node 로그 보존 |
| 시험 중 교정 | 첫 fixture에서 부동소수점 누적 시간의 exact equality가 정상 합계를 거부했다. 시간 합계 비교에1µs 허용 오차만 적용한 뒤26개 통과. bytes/hash/첫 고정 시간은 완화하지 않음. 실패 fixture도 보존 |
| `test_guard.py` | 실제 Groovy callback **24 PASS**(23+합성 secret1). Gradle 실행 시험과 구분 |
| 실제 앱 graph | `QA06_MAIN_GRAPH_ACCEPTED` 관측. 이후 JS export, QA manifest/resources, ARM64 CMake/native, APK packaging 성공 |
| Gradle 시도2 | **exit0, BUILD SUCCESSFUL in 8m 50s**,185 actionable tasks(157 executed,28 up-to-date) |
| 정적/workspace | PowerShell parse·diff check PASS, `npm run workspace:check` PASS(canonical/1.1.9/88/v82 계보) |
| 종료·입력 | Job 종료 후 자손0. 공개 source464파일 hash·원본/명시4개 QA patch 일치 |

실제 호출은 `run-attempt.ps1 -Attempt 2` 한 번이다. 요청 task는 **`:app:assembleQaDebug`**. 기존 no-daemon/no-configuration-cache/max-workers2/ARM64/SDK·JDK 자동 다운로드false/QA06 key/root-bound guard/10개 feature property=false를 유지했다. 전체 명령은 커밋의 실행기와 새 `gradle-attempt-2.json`에 보존한다. Gradle help/version/tasks/dry-run 호출0. 신규 Gradle 시도3과 새 key 생성은0이다.

| QA06 시도 | 상태 | 경과시간 stopwatch | 호스트 수신 delta | 남은 자손 |
|---|---|---:|---:|---:|
| 1 — 이전 기록 그대로 | 수신2GiB 관측 중단, 정상 exit 미확보 |239.9406551초|2,269,203,209bytes|0|
| 2 — 이번 REWORK | **성공 exit0** |538.4855339초|3,613,427,783bytes|0|
| 3 | **미사용** |0|0|해당 없음|
| 누적 | **2/3 사용** |**778.426189초**|**5,882,630,992bytes**|0|

시도2 marker 시각은 UTC2026-11-07 12:44:20.923→12:53:21.221(KST21:44→21:53)이며 시각 차이540.298초에는 marker/계측 부대 작업이 포함된다. Gradle 자체8m50s, launcher stopwatch538.486초를 구분한다. 전체 시간60분/호출당30분 이내다. 수신 관측은 누적8,589,934,592bytes 이내이며 잔여2,707,303,600bytes를 추가 실행 권한으로 사용하지 않았다.

계측은 여전히 **호스트 전체 IP interface delta**다. 다른 프로세스·다중 어댑터 중복 가능성이 있으며 Gradle 전용 다운로드 bytes는 **UNKNOWN**이다. 일반 프로세스 IO read counters는 disk/network를 분리하지 못하므로 더 낮은 수치로 대체하지 않았다. 관리자 권한/추가 설치 없이 신뢰할 per-process 네트워크 증거는 확보하지 않았다. 공유 Windows의 OS 파일/egress 차단·hard quota를 주장하지 않는다.

## 보존·저장공간·한계

기존 QA06 root `C:/b/q06-99bc944`를 재사용하기 전에 root/부모·cache metadata의 link/reparse0, 공개 source hash464개, QA key 파일 hash·공개 cert, 이전 claim/prepared/preflight/attempt1/receipt1/key receipt/daemon log7개 hash를 확인했다. 종료 후 다시 모두 일치했다. QA05의7개 증거 hash와 key metadata도 전후 동일하며 QA05 key 본문은 읽지 않았다. source/서명 guard/기존 evidence를 수정해 재개하지 않았다.

| 저장 관측 | 결과 |
|---|---|
| root 전→후 |1,650,062,034 → **5,461,517,385bytes**, 최종69,983파일/reparse0 |
| root 논리 증가 |3,811,455,351bytes. 기존 검증 cache/source 재사용, 전체 재복사0 |
| 별도 canonical 증거 |종료 감사 직전80파일/22,503,673bytes. 원시 fixture/복사 manifest 포함, root와 합해10GiB 이내 |
| C: 여유 전→후 |45,944,979,456 → **32,255,348,736bytes**, free8GiB 기준 이상 |
| 볼륨 전체 감소 |13,689,630,720bytes. root 논리 증가와 차이가 크며 다른 작업/OS 변화를 포함할 수 있다. 전부 이 빌드가 쓴 bytes로 귀속하거나 전체 host storage를10GiB 이하라고 주장하지 않음 |
| 삭제/비용 |삭제0·기존 파일 복구0·유료 자원 활성화0 |

APK/QA key/로그/receipt/hash/공식 보고는 C등급으로 보존한다. cache/중간물도 후속 QA 참조 가능성이 있어 이번 자동 삭제 대상에서 제외했다. 기존 공간·다른 앱·사용자 자료를 전수 탐색하거나 삭제하지 않았다. 새 원시 로그/keys/개인 절대경로는 공개 보고에 싣지 않고 hash·비식별화 결과만 기록한다.

앱88 **`0e632c59d775e072936044d5dce247ae74fb8cc2`**, frozen signing runner **`b48b187cc959e177dea71d8363c3daacdee7bfad`**, 서버 **`8d31ca303c7ab3cc40b910c667c013d537d5f9bf`** ref 불변. 운영 P12/비밀번호/DPAPI/Firebase/DB/녹음 접근0, 기기/ADB/설치·Play/Render·실구매/유료 AI·CI0. 정상 host의 이번 QA native/Hermes 빌드 성공은 기존 제한 Windows 프로세스 문제나 Play release 경로 전체 해결을 뜻하지 않는다.

**QA_APK_READY=true**, **AAB_READY=false / PRODUCTION_NO_GO**. QA05 1/1·QA06 2/3은 별도로 기록하며, 기존 SELECTION-04 release graph0/1·signed AAB0/1은 미소진, TASK-026/028·Track B HOLD 유지. REVIEW 제출 후 중단하고 다음 TASK/배포를 자동 시작하지 않는다.
