# VERORY v32 제한 연결 후보 — 2026-10-12

현재2/5. 사용자가 12:16 UTC에 기존 서비스 한 곳의 계정/로그인 연결 제한 배포·검증을 조건부 승인했다. 대상은 본인의 테스트 계정1개와 테스트 기기1개이며 최종 테스트·실제 disk 여유·접근 제한을 확인하기 전에는 활성 배포하지 않는다. 새 키/권한/유료 AI/실제 결제/새 자원은 포함하지 않는다. 11:09:09 UTC `dep-db6bvdajnfac73d753o0`가 기존2c7e5c9로 live된 사실과 stable branch 정렬을 재확인했으며 키 등록을 다시 요청하지 않는다.

## 고정 후보와 검증 완료

앱/서버 후보 source **`346c6ac7c3b8719950a97c2edab660d9b246a06d`**, 로컬 branch `codex/account-subscription-integration`, 버전 **32 / `1.0.0-beta.5-dev.canary.1`**. 뒤의 문서 커밋과 구분한다.

- App root에 기존 canary descriptor를 실제 공급하는 경로를 추가했다. native Debug+vault+독립 canary boolean 모두 참일 때만 고정 origin을 선택한다. 기본/Release는 닫혀 있고 opt-in은 server endpoint 선택만 한다. SDK 검증·실제 기존 Play proof·서버 allowlist는 그대로 필수이다.
- 서버 canary는 정확히 **identity hash1개 + install session hash1개**만 허용한다. 두 번째 또는 중복 항목은 startup/composition에서 거절한다. user 입력 UID/email이나 client 구매 표시로 권한을 주지 않는다.
- 연결 확인용 모드의 동의 문구를 수정했다. 결제/복원 Store를 초기화하지 않고, 검증된 무료3 표시까지 완료돼도 **AI gateway binding을 만들지 않는다**. speaking preflight와 transport가 token fallback·disclosure·native file open/upload·network 전에 실패한다. 기존 local reading/speaking 연습과 기록은 유지한다.
- 한 번의 host metadata 확인 helper를 추가했다. credential bytes·DB·token·network를 읽지 않고 지정 secret file의 access/stat boolean, 실제 mount의 filesystem 수치, 공개 runtime 조건만 반환한다. 개인 identity/strict proof가 검증됐다고 표시하지 않는다.

최종 TypeScript PASS. 변경 후 전체 offline **134 suites /1,605 PASS /2 intentional online-only SKIP /0 FAIL /32.861s**. 이전 source 검증을 그대로 성공으로 재표시하지 않았다. 실제 Gradle graph에서 canary만 켜고 auth를 끈 Debug dry-run이 실행 전 거절됨을 확인했다. 명시적 auth+canary Debug Android build PASS(1m32s), generated bool=true, native32 버전과 기존 certificate SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c` 일치. **APK는 아직 설치하지 않았다**. Flip5의 연결/VERORY focus만 읽었으며 기존 Google 세션/설정/기록에 조작을 하지 않았다.

Gateway package **96 files / `373aa9220f8804725e31738bc49ffa76cffc870542ce8a5f38c6970379cecccc`**, exact source346c6ac, Node24.15.0/SQLite/manifest hash check PASS. Linux 배포 artifact/runtime은 미검증이다. 기존 models/prompts/Play Integrity/일반 quota/성공 차감 규칙을 바꾸지 않았다.

## 현재 실제 실행 상태

실행 중인 로컬 검증/빌드 명령은 없다. source와 패키징까지 완료했다. **원격 push/운영 config/원장/배포/실제 인증 연결/AI/결제는 수행하지 않았다.** Render 현재 branch `release/live-baseline-20261011`, auto-deploy Off, build guard와 live source `2c7e5c970cdf95a587178ed988dee1d6b2ada609`다. 기존 source에는 새 계정 경로가 없으므로 secret file 등록만으로 실제 인증 연결 완료가 아니다.

## 필요한 읽기와 값 — 한 묶음

1. 실제1GB disk 사용/여유. 현재는 configured capacity만 확인했다. filesystem statfs와 Render quota usage를 대조해야 하며 값0/추정으로 대신하지 않는다.
2. `/etc/secrets/verory-auth-verifier.json`에 대해 **readable/regular boolean**만 확인한다. 키 bytes/JSON/key ID/token을 출력하거나 다시 입력할 필요가 없다. Google에서의 실제 권한 동작은 첫 승인된 SDK 검증으로 확인해야 한다.
3. 공개 runtime의 exact service/source, live mode, global concurrency≥2, general account gate가1이 아닌지, emulator absence를 확인한다. secret env 전체를 조회하지 않는다.
4. **본인 Firebase SDK UID**의 `SHA256(JSON.stringify(['https://securetoken.google.com/verory', uid]))` 하나와 **본인 기기에 대한 유효한 기존 `beta_play_install_sessions.session_id`의 SHA256** 하나가 필요하다. email/Google OAuth subject/Debug signing hash/native installation ID hash를 잘못 넣지 않는다. Google 로그인이 성공했다거나 Debug APK가 설치돼 있다는 사실만으로 strict Play proof를 인정하지 않는다. 기존 bearer/키를 읽거나 재bootstrap·회전·정책 완화하지 않는다. 선택/유효성 metadata만 확인하고 실제 hash/UID를 Git/Library/이 문서에 남기지 않는다.

현재 위 ownership/strict proof와 allowlist의 검증된 실제 값은 확보되지 않았다. 따라서 source346c6ac를 open canary로 배포할 수 없다. 부모가 제공된 plugin/기존 권한으로 읽을 수 있는 값은 비밀 없는 metadata로 요청한다. host shell 경로가 없다면 사용자가 기존 Render Shell에서 아래 generator의 출력 **한 번**을 직접 실행해 필요한 host boolean/bytes만 전달하는 절차다. 파일 업로드나 새 CLI/key가 필요 없다.

```powershell
node scripts/accountCanaryHostPreflight.cjs --print-shell-check
```

출력된 `node <<'VERORY_HOST_CHECK' ...`는 현재 기존2c7e5c9 host에서 실행하도록 만들어진 공개 command이다. helper가 hostReady=true를 반환해도 ownership/strict proof는 별도이며 `ownedIdentityAndStrictInstallProofVerified=false`를 유지한다. 접근 거절은 contents read/다른 경로로 재시도하지 않는다. standalone text는 로컬 ignored `scratch/canary-v32-one-host-check.txt`에도 준비돼 있다.

## 조건 충족 후 기존 승인 내 실행

모든 필수 증거와 자기 계정/기기 hash1개씩이 확정되면, 별도 신규 승인을 반복 요청하지 않고 기존 조건부 승인 범위에서 후보 ref를 source346c6ac로 새로 게시하고 exact source build guard와 branch를 정렬한다. 기존 user branch를 덮어쓰지 않는다. Native app build option은 **`-PveroryDevelopmentAccountAuth=true -PveroryDevelopmentAccountCanary=true`**이며 기존 승인된 client config/Debug signer를 재사용한다. Root endpoint selection이 default로 꺼져 있으므로 기존v31 앱으로 완료했다고 보고하지 않는다.

서버의 정확한 canary config 항목은 기존 `VERORY_ACCOUNT_CANARY_ENABLED=1`, target service ID, root `/var/data/verory-account-canary`, identity/install SHA256 JSON 각**1개**, 승인된 기존 ADC pointer이다. `RENDER_SERVICE_ID`를 덮어쓰지 않고 기존 mode/Integrity/quota/retention을 유지한다. 현재 서비스 변경 도구와 CLI가 없고 기존 browser MXC 오류는 반복하지 않았다. 이 실행 경로가 해결되지 않으면 **새 source branch/guard + 위 제한 config**의 사용자 직접 작업이 필요하다. marker만 설정하고 sourceguard를 기존2c7e5c9로 둔 채 배포하면 실패하므로 진행하지 않는다.

저장은 별도 `accounts.sqlite`(issuer/raw UID/install/session hash·시각), `account-service.sqlite`(동의 version·시각), `allowances.sqlite`(무료3 기간/잔여)와 sidecar이다. 계정 auth admission의24h 지난 만료/종료 이력 각128개 제한 정리는 기존 후보 동작이며 identity/동의/무료 원장·기기 학습 자료를 초기화하지 않는다. 조건부 승인 범위의 제한 계정 연결·동의·무료 표시만 실제 확인하고 new AI/voice/purchase를 실행하지 않는다.

새 서버/플랜/disk를 만들지 않는다. 공유0.5CPU/512MiB/1GB host의 실제 여유와 cold SDK load는 확인 필요이며 build minutes/전송 포함량 초과까지 비용0으로 보장하지 않는다. disk 서비스 교체는 짧은 중단을 포함하고 기존 shutdown은5초 제한이다. 이상 시 현재 성공 baseline deploy **`dep-db6bvdajnfac73d753o0`** source2c7e5c9로 복귀한다. artifact 보존 여부와 설정 정렬을 확인해야 하며 rollback이 저장된 최신 service config나 disk/새 계정 원장 상태를 자동으로 되돌리지 않는다. whole disk snapshot 복원/DB 삭제·초기화를 하지 않는다.

전체 단계는1 Google/local 유지, **2 실제 제한 연결 조건 대기**,3 실구독/RTDN 대기,4 최종 logged-out IME/접힘 native UI 대기,5 Play 통합 대기다. 부모가 관리하는 새8h 창은2026-10-12 13:18:55–21:18:55 UTC(22:18:55–다음날06:18:55 KST)이며, worker의 현재 완료/보류 결과와 전체8h 모니터링을 구분한다.
