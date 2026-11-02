# TASK-028 — 승인 후 구현 초안과 보안 검토

**NO_REGISTRATION / NO_DISPATCH.** 이 보고서의 YAML과 JSON은 검토용 원문이다. 활성 workflow를 등록하지 않았으며 보안 조건 전체 통과를 선언하지 않는다. 승인된 redirect 경계를 현재 표준 도구로 강제하지 못해 실제 취득·빌드 전에 중단한다.

- 기준 지시/승인 커밋: `c7968189285801c3b2edf903dc05d3d32a3bdeec`, 2026-11-02 Asia/Seoul.
- [TASK-028 지시서](../tasks/TASK-028.md) · [승인 기록](TASK-028-AUTHORIZATION.md) · [누적 결과보고서](TASK-028-RESULT.md).
- 앱 source: `859b9c3e84fd6a8897b5c440f212b876206637fb`, parent `8a4ebac45b89e2ea0da99bde130b595c8e1298ef`.
- 기본 브랜치 `p1-ai-quality-spike` 확인 SHA: `bbe6075cb5134ac173442c5f17fcd02e749ccae5`. 이번 변경 없음.
- 협업 브랜치에는 보고서만 보존한다. 아래 코드 블록은 `.github/workflows` 파일이나 기본 브랜치의 실행 가능한 등록물이 아니다.

## 구현 내용과 무결성

| 초안 | bytes | SHA256 |
|---|---:|---|
| task028-debug-aab.yml | 53,788 | `7ddc3c137ac05f9edb687a8b0fc3059ebc9b72a63289ef14354f20a2e0150bf8` |
| TASK-028-CI-INPUTS.json | 108,958 | `4c694d2697d437e0e7b93a00d1cab0823578280824bdf4a6ed48749f3de4fceb` |

로컬 보존 경로는 `<WORKSPACE>/artifacts/task-028-ci-implementation/`다. 뒤의 두 코드 블록은 이 파일들의 UTF-8 원문을 그대로 보존한다. 원문 마지막 LF까지 포함한 해시이며 코드 fence와 설명은 제외한다.

명시된 공개 입력은344개 경로/343개 Git blob, 원시3,949,993bytes다. 앱 import/type/asset 참조와 Android Debug·적용된 안전 정책·Firebase disabled helper 범위만 포함했다. 전체1,672개 tracked 파일을 복제하지 않는다. source의 파일 mode/type/blob ID/SHA256/bytes, parent 계보, 상대 import 참조, 민감 패턴을 대조했다. 비밀 패턴 검사는 보조 검사이며 모든 비밀의 부재를 수학적으로 증명하지 않는다. 실제 Linux 빌드 완결성은 미검증이다.

lock은 Git 원시 LF 표현433,393bytes/SHA256 `d9a7cb89994d393af1c22658a085881f1473d3aa5c35416b1813799d106fb9ce`와 승인된 Windows CRLF 표현444,941bytes/SHA256 `5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997`를 구분했다. LF11,548개·CR0개인 원시 blob의 LF→CRLF만 적용하면 승인된 bytes와 해시에 정확히 일치한다. JSON 의미·역변환 bytes·Git blob 정체성도 일치한다. 이는 이 한 파일의 명시적인 checkout 표현 규칙이며 승인 SHA 대체나 저장소 lock 수정이 아니다. 그 외 파일은 원시 bytes 그대로다. 이 규칙을 사용한 실제 CI materialization은0회다.

workflow 초안은 단일 수동 job/60분, repo·ref·run number/attempt 고정, contents:read, 고정 source·manifest·action SHA, 불필요 blob 감사, 새 환경·도구·디스크 제한, 기능 flag OFF, Debug 호출/키 최대1회, AAB 실물 검사,100MiB/1일 artifact 최대1회 구조를 담았다. 소스 토큰을 가진 첫 단계가 종료된 후 별도 빌드 단계가 시작되도록 수정했다. 부모 프로세스의 환경에서 토큰을 읽을 수 있는 문제를 단순 환경변수 삭제로 해결했다고 주장하지 않는다. 일반 hosted runner와 공급망의 잔여 위험은 남는다.

## 실제 읽기 전용 사전 확인

2026-11-02 KST의 GitHub 웹 UI와 연결 도구로 다음을 확인했다. 계정/보안/과금 설정은 저장하거나 변경하지 않았다.

- GitHub Free, 표시 billing cycle November1–29. Actions 포함 compute **$0 사용/$12 포함**, 저장공간 **0GB 사용/0.5GB 포함**. 현재 metered usage$0.
- account 범위 Actions 예산 **$0/$0, Usage blocked**. 공유 저장과 관련된 Packages 예산도$0/Usage blocked. 포함량과 차단 상태를 확인했지만 실제 실행 청구 결과는 없다. 이후 실행 전에는 다시 확인해야 하며 timeout/요율만으로$0를 증명하지 않는다.
- 저장소 private, push/admin 권한 확인, 기본 브랜치 protected=false. rulesets API는 private Free 기능 제한403이었고 보호 해제를 시도하지 않았다.
- Actions 허용, 기본 token 읽기 권한, 외부 repo 접근 없음, 로그/artifact 기본90일. 초안 자체 permissions는 contents:read만이다. 기존 `.github` 경로 없음, Actions run0, 해당 기본 커밋의 status 목록 없음, Webhooks 등록 없음.
- 설치된 Render 연결을 발견하여 등록이 배포를 촉발하는지만 읽기 전용 metadata로 확인했다. 이 저장소의 두 서비스 모두 **autoDeploy=no / trigger=off / previews=off**, 각각 별도 계정 검증·릴리스 브랜치에 연결되어 있다. 환경 비밀·운영 로그·DB·health를 읽거나 설정/배포를 변경하지 않았다. Cursor/Codex 연결도 설치 목록에서 확인했으며 자동 CI 실행 증거는 없었다.

공식 [GitHub 예산 설명](https://docs.github.com/en/billing/concepts/budgets-and-alerts)을 대조했다. 이번 결론은 실제 화면의 포함량·사용 차단 관측이며 일반 요율 추정이 아니다. 이 기록으로 나중의 계정 상태까지 보증하지 않는다.

## 검증과 남은 차단 사유

검증 범위는 **정적 검사**다. YAML1.2 중복 key/구조, 내장 Python AST, 인용 heredoc 외곽 구조, 단일 trigger/job/timeout, token 단계 분리, SHA/입력/정책 바인딩, 결과 경로·용량·보존 제한을 검사했다. 공개 입력 전체를 immutable Git 객체와 독립적으로 다시 대조했다. Bash parser가 없어 전체 Bash 문법 검사는 미실행이며 Linux·Gradle/Groovy·npm 설치·SDK·AAB 검증의 실제 실행 결과도 없다.

초기 검토에서 발견한 토큰 수명, 등록 커밋 parent 확인, 업로드 전 보고서의 횟수 표현 문제는 수정했다. 최종 원문을 독립 검토했고 추가 정적 결함은 발견하지 못했지만, **아래 transport 조건은 여전히 미충족**이다.

- npm의 lock URL와 SHA512 검증은 설치 도중 redirect되는 호스트 제한과 다르다. npm10.9.9 CLI의 공개 설정에서 이를 강제할 옵션을 확인하지 못했다. [고정 버전 설정 정의](https://raw.githubusercontent.com/npm/cli/v10.9.9/workspaces/config/lib/definitions/definitions.js), [npm 설정](https://docs.npmjs.com/cli/v10/using-npm/config/).
- Gradle9.3.1은 자체 Apache HTTP client를 사용한다. repository URL 검사와 HTTPS 검증은 redirect 호스트 allowlist가 아니다. 내부 maxRedirects 기본값이 있으며 현재 connector가 해당 제한을 외부 설정으로 제공한다는 근거가 없다. Java URLConnection 전역 flag로 해결됐다고 쓰지 않았다. [connector](https://raw.githubusercontent.com/gradle/gradle/v9.3.1/platforms/software/resources-http/src/main/java/org/gradle/internal/resource/transport/http/HttpConnectorFactory.java), [HTTP 설정](https://raw.githubusercontent.com/gradle/gradle/v9.3.1/platforms/software/resources-http/src/main/java/org/gradle/internal/resource/transport/http/DefaultHttpSettings.java), [HTTP client](https://raw.githubusercontent.com/gradle/gradle/v9.3.1/platforms/software/resources-http/src/main/java/org/gradle/internal/resource/transport/http/HttpClientConfigurer.java), [redirect 검증](https://raw.githubusercontent.com/gradle/gradle/v9.3.1/platforms/software/resources/src/main/java/org/gradle/internal/verifier/HttpRedirectVerifierFactory.java).
- sdkmanager 공식 옵션의 proxy/no_https 설정은 승인된 redirect 호스트만 허용하는 기능이 아니다. [공식 옵션](https://developer.android.com/tools/sdkmanager).

따라서 `TRANSPORT_ENFORCEMENT_IMPLEMENTED=False`를 환경변수/수동 입력으로 우회할 수 없는 실행 전 차단으로 두었다. 소스 취득 단계와 빌드 단계 모두 취득/의존성 실행 전에 중단한다. billing 변수도 실행용 GO로 열지 않았다. 이는 보안 구현 완료가 아니라 **미충족 조건을 숨기지 않는 초안**이다. 자체 proxy/firewall·새 격리 기반을 즉석에서 도입하거나 승인 범위를 넓히지 않았다.

재개에는 승인된 취득·redirect 경계를 실제로 검증할 방법과 해당 구현의 재검토가 필요하다. 사전 검증한 npm cache·SDK archive를 offline로 사용하는 방향만으로는 아직 고정되지 않은 fresh Maven/plugin graph까지 해결되지 않는다. 실행 가능한 안이 확인되기 전에는 이 원문을 활성 workflow로 등록하거나 차단 상수를 바꾸지 않는다.

공식 upload action은 [actions/upload-artifact v7.0.2 commit](https://github.com/actions/upload-artifact/commit/cf430e030ddbb5b0abf93d22962f4752f3646cd9)으로 고정했다. action의 runner 제공 Node24와 앱 빌드용 Node22는 구분한다. 실제 action 취득·실행은0회다.

## 검토용 workflow 원문 — 활성 등록 아님

```yaml
name: TASK-028 single Debug AAB

# Local review draft. Registration and dispatch require a separate Phase-0 PASS.
# This constant remains BLOCKED until real, recent account evidence is reviewed.
# No source checkout action, installation action, cache action, or reusable workflow.
on:
  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: task028-single-approved-debug-aab
  cancel-in-progress: false

jobs:
  debug-aab:
    if: >-
      github.event_name == 'workflow_dispatch' &&
      github.repository == 'guinevere-dk/just-speak' &&
      github.ref == 'refs/heads/p1-ai-quality-spike' &&
      github.run_attempt == 1 && github.run_number == 1
    runs-on: ubuntu-24.04
    timeout-minutes: 60
    env:
      TASK028_BILLING_GATE: BLOCKED_PRECHECK
      TASK028_BILLING_EVIDENCE_SHA256: ''
      TASK028_BILLING_CHECKED_UTC: ''
      TASK028_REVIEWED_BASE_SHA: ''
    steps:
      - name: Preflight and exact input transfer; credentials end with this step
        id: source
        shell: bash
        env:
          TASK028_SOURCE_TOKEN: ${{ github.token }}
          TASK028_WORKFLOW_SHA: ${{ github.workflow_sha }}
          TASK028_WORKFLOW_REF: ${{ github.workflow_ref }}
        run: |
          set -euo pipefail
          set -o noclobber
          cat > "$RUNNER_TEMP/task028-driver.py" <<'PY'
          import base64, datetime, hashlib, json, os, pathlib, re, shutil
          import signal, stat, subprocess, sys, time, urllib.parse, urllib.request
          import xml.etree.ElementTree as ET, zipfile

          REPO = 'guinevere-dk/just-speak'
          BRANCH = 'p1-ai-quality-spike'
          SOURCE = '859b9c3e84fd6a8897b5c440f212b876206637fb'
          PARENT = '8a4ebac45b89e2ea0da99bde130b595c8e1298ef'
          INPUTS = 'coordination/reports/TASK-028-CI-INPUTS.json'
          INPUTS_SHA = '4c694d2697d437e0e7b93a00d1cab0823578280824bdf4a6ed48749f3de4fceb'
          ENTRIES_SHA = 'f12f01c5623a8e761d0ef9e07233e8d0b8b2e3624dc257110b0379db7bb55082'
          LOCK_RAW_SHA = 'd9a7cb89994d393af1c22658a085881f1473d3aa5c35416b1813799d106fb9ce'
          LOCK_SHA = '5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997'
          GRADLE_SHA = 'b266d5ff6b90eada6dc3b20cb090e3731302e553a27c5d3e4df1f0d76beaff06'
          BUNDLETOOL_SHA = 'a73341a7945abcb0e6b8971c7b1b2801bd765006447ca0d2437a4260d572ceac'
          MODE = sys.argv[1] if len(sys.argv) == 2 else 'INVALID'
          # Stock npm/sdkmanager/Gradle redirect policy is not proven enforceable.
          # This is an implementation blocker, not an approval checkbox or environment override.
          TRANSPORT_ENFORCEMENT_IMPLEMENTED = False
          GIB = 1024 ** 3
          started = time.monotonic()
          root = None
          public = None
          mount_baselines = {}
          events = []
          report = {
              'task': 'TASK-028', 'status': 'BLOCKED_PRECHECK', 'sourceSha': SOURCE,
              'inputsSha256': INPUTS_SHA, 'entriesSha256': ENTRIES_SHA,
              'signedPlayAab': False, 'playUpload': False, 'productionGo': False,
              'counts': {'manifestFetches': 0, 'gitMetadataFetches': 0,
                         'gitBlobRequests': 0, 'gradleBundleDebugInvocations': 0,
                         'debugKeyGenerations': 0, 'sdkInstallInvocations': 0,
                         'npmCiInvocations': 0, 'artifactUploadInvocationsAtReportWrite': 0},
              'artifactUploadOutcome': 'Recorded separately by the one downstream official upload step',
              'networkEnforcement': 'Reviewed endpoints and repository guards; NOT an egress firewall',
              'wireTransferBytes': 'UNKNOWN: local payload bytes exclude transport/retries',
              'commands': [], 'downloads': [], 'checks': {},
          }

          class Stop(Exception):
              pass

          def require(value, code):
              if not value:
                  raise Stop(code)

          def digest(data):
              return hashlib.sha256(data).hexdigest()

          def filehash(path):
              h = hashlib.sha256()
              with open(path, 'rb') as stream:
                  for chunk in iter(lambda: stream.read(1024 * 1024), b''):
                      h.update(chunk)
              return h.hexdigest()

          def event(code):
              require(re.fullmatch(r'[A-Z0-9_]+', code), 'INVALID_EVENT_CODE')
              events.append({'code': code, 'elapsedSeconds': round(time.monotonic() - started, 2)})
              print(code, flush=True)

          def diskcheck():
              require(time.monotonic() - started < 55 * 60, 'TRIAL_TIME_LIMIT')
              used = 0
              remaining = []
              for device, (path, baseline) in mount_baselines.items():
                  free = shutil.disk_usage(path).free
                  require(free >= 2 * GIB, 'DISK_FREE_BELOW_2_GIB')
                  used += max(0, baseline - free)
                  remaining.append(free)
              require(used <= 10 * GIB, 'NEW_DISK_USAGE_ABOVE_10_GIB')
              report['diskPeakDeltaBytes'] = max(report.get('diskPeakDeltaBytes', 0), used)
              if remaining:
                  report['diskMinimumFreeBytes'] = min(report.get('diskMinimumFreeBytes', min(remaining)), *remaining)

          def cleanenv(extra=None):
              # A child receives no GitHub/Actions token, secret, npm credential, or user config.
              e = {
                  'PATH': os.environ['PATH'], 'LANG': 'C.UTF-8', 'LC_ALL': 'C.UTF-8',
                  'HOME': str(root / 'home'), 'TMPDIR': str(root / 'tmp'),
                  'TEMP': str(root / 'tmp'), 'TMP': str(root / 'tmp'),
                  'CI': 'true', 'EXPO_NO_DOTENV': '1', 'EXPO_NO_TELEMETRY': '1',
                  'EXPO_OFFLINE': '1', 'GRADLE_USER_HOME': str(root / 'gradle-home'),
                  'ANDROID_USER_HOME': str(root / 'android-home'),
                  'NPM_CONFIG_CACHE': str(root / 'npm-cache'),
                  'NPM_CONFIG_USERCONFIG': str(root / 'home' / 'empty.npmrc'),
                  'NPM_CONFIG_GLOBALCONFIG': str(root / 'home' / 'empty-global.npmrc'),
                  'NPM_CONFIG_REGISTRY': 'https://registry.npmjs.org/',
                  'NPM_CONFIG_UPDATE_NOTIFIER': 'false',
                  'METRO_CACHE_ROOT': str(root / 'metro-cache'),
                  'GIT_CONFIG_NOSYSTEM': '1', 'GIT_CONFIG_GLOBAL': os.devnull,
                  'GIT_TERMINAL_PROMPT': '0', 'GIT_LFS_SKIP_SMUDGE': '1',
              }
              if extra:
                  e.update(extra)
              return e

          def run(label, argv, env=None, cwd=None, output_limit=8 * 1024 * 1024):
              diskcheck()
              require(re.fullmatch(r'[a-z0-9-]+', label), 'INVALID_COMMAND_LABEL')
              out = root / 'logs' / (label + '.stdout')
              err = root / 'logs' / (label + '.stderr')
              require(not out.exists() and not err.exists(), 'COMMAND_RETRY_FORBIDDEN')
              before = time.monotonic()
              with out.open('xb') as stdout, err.open('xb') as stderr:
                  p = subprocess.Popen(argv, cwd=cwd, env=env or cleanenv(),
                                       stdout=stdout, stderr=stderr, start_new_session=True)
                  try:
                      while p.poll() is None:
                          diskcheck()
                          require(out.stat().st_size + err.stat().st_size <= output_limit, 'RAW_LOG_LIMIT')
                          time.sleep(1)
                  except BaseException:
                      os.killpg(p.pid, signal.SIGTERM)
                      try:
                          p.wait(timeout=5)
                      except subprocess.TimeoutExpired:
                          os.killpg(p.pid, signal.SIGKILL)
                          p.wait()
                      raise
              report['commands'].append({'label': label, 'exit': p.returncode,
                  'elapsedSeconds': round(time.monotonic() - before, 2),
                  'stdoutSha256': filehash(out), 'stderrSha256': filehash(err)})
              require(p.returncode == 0, 'COMMAND_FAILED_' + label.upper().replace('-', '_'))
              return out.read_bytes()

          class NoRedirect(urllib.request.HTTPRedirectHandler):
              def redirect_request(self, req, fp, code, msg, headers, newurl):
                  return None

          opener = urllib.request.build_opener(NoRedirect())

          def get(url, *, token=None, hosts=None, limit=1024 * 1024, label):
              # Never follow an unreviewed redirect; credentials never follow a redirect.
              for hop in range(6):
                  diskcheck()
                  parsed = urllib.parse.urlparse(url)
                  require(parsed.scheme == 'https' and not parsed.username and not parsed.password,
                          'DOWNLOAD_URL_REJECTED')
                  require(parsed.hostname in hosts and parsed.port in (None, 443), 'DOWNLOAD_HOST_REJECTED')
                  headers = {'User-Agent': 'TASK-028-reviewed-debug-build'}
                  if token:
                      require(parsed.hostname == 'api.github.com' and hop == 0, 'TOKEN_REDIRECT_FORBIDDEN')
                      headers.update({'Authorization': 'Bearer ' + token,
                                      'Accept': 'application/vnd.github+json',
                                      'X-GitHub-Api-Version': '2022-11-28'})
                  request = urllib.request.Request(url, headers=headers)
                  try:
                      response = opener.open(request, timeout=60)
                  except urllib.error.HTTPError as error:
                      if error.code in (301, 302, 303, 307, 308):
                          require(not token, 'AUTHENTICATED_REDIRECT_FORBIDDEN')
                          target = error.headers.get('Location')
                          require(target is not None, 'REDIRECT_TARGET_MISSING')
                          url = urllib.parse.urljoin(url, target)
                          continue
                      raise Stop('HTTP_FETCH_FAILED_' + label.upper()) from None
                  with response:
                      require(response.status == 200, 'HTTP_STATUS_REJECTED')
                      chunks, size = [], 0
                      while True:
                          chunk = response.read(1024 * 1024)
                          if not chunk:
                              break
                          size += len(chunk)
                          require(size <= limit, 'DOWNLOAD_SIZE_LIMIT')
                          chunks.append(chunk)
                          diskcheck()
                  data = b''.join(chunks)
                  report['downloads'].append({'label': label, 'finalHost': parsed.hostname,
                                               'payloadBytes': len(data), 'sha256': digest(data),
                                               'redirectCount': hop})
                  return data
              raise Stop('TOO_MANY_REDIRECTS')

          def prepare():
              global root, public
              require(os.environ.get('GITHUB_EVENT_NAME') == 'workflow_dispatch', 'EVENT_REJECTED')
              require(os.environ.get('GITHUB_REPOSITORY') == REPO, 'REPOSITORY_REJECTED')
              require(os.environ.get('GITHUB_REF') == 'refs/heads/' + BRANCH, 'BRANCH_REJECTED')
              require(os.environ.get('GITHUB_RUN_ATTEMPT') == '1' and os.environ.get('GITHUB_RUN_NUMBER') == '1',
                      'SINGLE_RUN_LIMIT')
              require(os.environ.get('TASK028_WORKFLOW_REF') == REPO + '/.github/workflows/task028-debug-aab.yml@refs/heads/' + BRANCH,
                      'WORKFLOW_REF_REJECTED')
              workflow_sha = os.environ.get('TASK028_WORKFLOW_SHA', '')
              require(re.fullmatch('[0-9a-f]{40}', workflow_sha) and workflow_sha == os.environ.get('GITHUB_SHA'),
                      'WORKFLOW_SHA_REJECTED')
              report['workflowSha'] = workflow_sha
              report['runId'] = os.environ.get('GITHUB_RUN_ID')
              report['runUrl'] = 'https://github.com/' + REPO + '/actions/runs/' + report['runId']
              # An input checkbox cannot establish billing evidence. These constants are reviewed before registration.
              require(os.environ.get('TASK028_BILLING_GATE') == 'ACCOUNT_EVIDENCE_VERIFIED', 'BILLING_EVIDENCE_UNVERIFIED')
              evidence_sha = os.environ.get('TASK028_BILLING_EVIDENCE_SHA256', '')
              require(re.fullmatch('[0-9a-f]{64}', evidence_sha), 'BILLING_DIGEST_MISSING')
              checked = datetime.datetime.fromisoformat(os.environ['TASK028_BILLING_CHECKED_UTC'].replace('Z', '+00:00'))
              require(checked.tzinfo is not None, 'BILLING_TIMEZONE_MISSING')
              age = (datetime.datetime.now(datetime.timezone.utc) - checked).total_seconds()
              require(0 <= age <= 7200, 'BILLING_EVIDENCE_EXPIRED')
              require(re.fullmatch('[0-9a-f]{40}', os.environ.get('TASK028_REVIEWED_BASE_SHA', '')), 'REVIEWED_BASE_MISSING')
              report['billingEvidence'] = {'sha256': evidence_sha, 'checkedUtc': checked.isoformat(),
                                           'ageSeconds': round(age), 'additionalChargeLimitUsd': 0}
              require(TRANSPORT_ENFORCEMENT_IMPLEMENTED, 'TRANSPORT_BLOCKED_UNREVIEWED_REDIRECTS')
              require(os.environ.get('RUNNER_ENVIRONMENT') == 'github-hosted' and os.environ.get('RUNNER_OS') == 'Linux'
                      and os.environ.get('RUNNER_ARCH') == 'X64', 'RUNNER_REJECTED')
              require(os.uname().machine == 'x86_64', 'RUNNER_ARCH_REJECTED')
              osrelease = pathlib.Path('/etc/os-release').read_text()
              require('ID=ubuntu' in osrelease and 'VERSION_ID="24.04"' in osrelease, 'RUNNER_IMAGE_REJECTED')
              require(len(os.sched_getaffinity(0)) == 2, 'RUNNER_CPU_REJECTED')
              memory = int(re.search(r'^MemTotal:\s+(\d+) kB', pathlib.Path('/proc/meminfo').read_text(), re.M)[1]) * 1024
              require(7 * GIB <= memory <= 8.5 * GIB, 'RUNNER_MEMORY_REJECTED')
              report['runner'] = {'os': 'ubuntu-24.04', 'cpuCount': 2, 'memoryBytes': memory,
                                   'imageVersion': os.environ.get('ImageVersion', 'UNKNOWN')}
              task_parent = pathlib.Path(os.environ['RUNNER_TEMP']).resolve()
              root = task_parent / 'task028'
              require(not root.exists(), 'FRESH_TASK_ROOT_REQUIRED')
              root.mkdir(mode=0o700)
              public = root / 'public'
              for folder in ['public', 'logs', 'home', 'tmp', 'gradle-home', 'android-home', 'npm-cache', 'metro-cache', 'tools']:
                  (root / folder).mkdir(mode=0o700)
              for name in ['empty.npmrc', 'empty-global.npmrc']:
                  (root / 'home' / name).write_text('', encoding='utf-8')
              sdk = pathlib.Path(os.environ.get('ANDROID_HOME', '')).resolve()
              require(sdk.is_dir() and sdk != pathlib.Path('/'), 'ANDROID_HOME_MISSING')
              for path in [root, sdk]:
                  device = path.stat().st_dev
                  if device not in mount_baselines:
                      free = shutil.disk_usage(path).free
                      require(free >= 12 * GIB, 'INITIAL_DISK_BELOW_12_GIB')
                      mount_baselines[device] = (path, free)
              report['diskInitialFreeBytes'] = [value[1] for value in mount_baselines.values()]
              node = shutil.which('node')
              npm = shutil.which('npm')
              require(node and npm and shutil.which('git'), 'BASE_TOOLS_MISSING')
              require(run('node-version', [node, '--version']).decode().strip() == 'v22.23.4', 'NODE_VERSION_DRIFT')
              require(run('npm-version', [npm, '--version']).decode().strip() == '10.9.9', 'NPM_VERSION_DRIFT')
              jdks = {}
              for major, expected in [('21', '21.0.13'), ('17', '17.0.21')]:
                  value = os.environ.get('JAVA_HOME_' + major + '_X64')
                  require(value, 'JDK_' + major + '_MISSING')
                  jdk = pathlib.Path(value).resolve()
                  require((jdk / 'bin' / 'java').is_file() and (jdk / 'release').is_file(), 'JDK_INVALID')
                  version = re.search(r'^JAVA_VERSION="([^"]+)"', (jdk / 'release').read_text(), re.M)
                  require(version and version[1] == expected, 'JDK_' + major + '_VERSION_DRIFT')
                  jdks[major] = jdk
              require((jdks['21'] / 'bin' / 'keytool').is_file() and (jdks['21'] / 'bin' / 'jarsigner').is_file(),
                      'SIGNATURE_TOOLS_MISSING')
              platform_props = sdk / 'platforms/android-36/source.properties'
              build_props = sdk / 'build-tools/36.0.0/source.properties'
              require(platform_props.is_file() and build_props.is_file(), 'SDK_PLATFORM_OR_BUILD_TOOLS_MISSING')
              require(re.search(r'^AndroidVersion.ApiLevel\s*=\s*36\s*$', platform_props.read_text(), re.M), 'SDK_API_DRIFT')
              require(re.search(r'^Pkg.Revision\s*=\s*36.0.0\s*$', build_props.read_text(), re.M), 'BUILD_TOOLS_DRIFT')
              for binary in ['aapt2', 'zipalign']:
                  require((sdk / 'build-tools/36.0.0' / binary).is_file(), 'BUILD_TOOLS_INCOMPLETE')
              sdkmanager = sdk / 'cmdline-tools/latest/bin/sdkmanager'
              require(sdkmanager.is_file(), 'SDKMANAGER_MISSING')
              event('PREFLIGHT_PASS')

              token = os.environ.pop('TASK028_SOURCE_TOKEN', '')
              require(token, 'SOURCE_TOKEN_MISSING')
              workflow_metadata = json.loads(get('https://api.github.com/repos/' + REPO + '/git/commits/' + workflow_sha,
                  token=token, hosts={'api.github.com'}, limit=2000000, label='workflow-commit-metadata'))
              require(workflow_metadata.get('sha') == workflow_sha and
                      [p.get('sha') for p in workflow_metadata.get('parents', [])] == [os.environ['TASK028_REVIEWED_BASE_SHA']],
                      'WORKFLOW_REVIEWED_PARENT_MISMATCH')
              manifest_url = 'https://api.github.com/repos/' + REPO + '/contents/' + INPUTS + '?ref=' + workflow_sha
              report['counts']['manifestFetches'] += 1
              response = json.loads(get(manifest_url, token=token, hosts={'api.github.com'}, limit=2000000, label='input-manifest'))
              require(response.get('type') == 'file' and response.get('path') == INPUTS and response.get('encoding') == 'base64',
                      'INPUT_MANIFEST_RESPONSE_INVALID')
              raw_manifest = base64.b64decode(re.sub(r'\s+', '', response['content']), validate=True)
              require(digest(raw_manifest) == INPUTS_SHA, 'INPUT_MANIFEST_HASH_MISMATCH')
              manifest = json.loads(raw_manifest)
              require(manifest['schemaVersion'] == 1 and manifest['source']['repository'] == REPO
                      and manifest['source']['commit'] == SOURCE and manifest['source']['parent'] == PARENT, 'INPUT_MANIFEST_PIN_MISMATCH')
              entries = manifest['files']
              encoded_entries = (json.dumps(entries, ensure_ascii=False, indent=2, separators=(',', ': ')) + '\n').encode()
              require(digest(encoded_entries) == ENTRIES_SHA, 'ENTRIES_DIGEST_MISMATCH')
              require(len(entries) == 344 and len({e['path'] for e in entries}) == 344, 'INPUT_COUNT_MISMATCH')
              require(len({e['gitBlobSha1'] for e in entries}) == 343, 'BLOB_COUNT_MISMATCH')
              source = root / 'source'
              source.mkdir()
              gitdir = root / 'source.git'
              auth = base64.b64encode(('x-access-token:' + token).encode()).decode()
              git_env = cleanenv({'GIT_CONFIG_COUNT': '3',
                                 'GIT_CONFIG_KEY_0': 'http.https://github.com/.extraheader',
                                 'GIT_CONFIG_VALUE_0': 'AUTHORIZATION: basic ' + auth,
                                 'GIT_CONFIG_KEY_1': 'http.followRedirects', 'GIT_CONFIG_VALUE_1': 'false',
                                 'GIT_CONFIG_KEY_2': 'protocol.version', 'GIT_CONFIG_VALUE_2': '2'})
              run('git-init', ['git', 'init', '--bare', str(gitdir)], env=git_env)
              git = ['git', '--git-dir=' + str(gitdir)]
              for key, value in [('remote.origin.url', 'https://github.com/' + REPO + '.git'),
                                 ('remote.origin.promisor', 'true'), ('remote.origin.partialclonefilter', 'blob:none'),
                                 ('gc.auto', '0'), ('maintenance.auto', 'false')]:
                  run('git-config-' + key.replace('.', '-'), git + ['config', key, value], env=git_env)
              report['counts']['gitMetadataFetches'] += 1
              run('git-metadata', git + ['fetch', '--no-tags', '--depth=1', '--filter=blob:none',
                    '--no-recurse-submodules', '--no-auto-maintenance', 'origin', SOURCE], env=git_env)

              def census(allowed):
                  # Enumerate every stored object, including unreachable/delta-base objects; never walk missing objects.
                  check_env = dict(git_env, GIT_NO_LAZY_FETCH='1')
                  data = subprocess.run(git + ['cat-file', '--batch-all-objects', '--batch-check=%(objectname) %(objecttype) %(objectsize)'],
                                        env=check_env, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=False)
                  require(data.returncode == 0, 'GIT_OBJECT_AUDIT_FAILED')
                  blobs = set()
                  for line in data.stdout.decode('ascii').splitlines():
                      oid, kind, size = line.split()
                      require(kind in ('commit', 'tree', 'blob'), 'UNEXPECTED_GIT_OBJECT_TYPE')
                      if kind == 'blob':
                          blobs.add(oid)
                  require(blobs == allowed, 'UNEXPECTED_OR_MISSING_GIT_BLOB')
                  return len(blobs)

              census(set())
              commit = subprocess.run(git + ['cat-file', 'commit', SOURCE], env=dict(git_env, GIT_NO_LAZY_FETCH='1'),
                                      stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=False)
              require(commit.returncode == 0, 'PINNED_COMMIT_MISSING')
              require(re.findall(rb'^parent ([0-9a-f]{40})$', commit.stdout, re.M) == [PARENT.encode()], 'SOURCE_PARENT_MISMATCH')
              tree = subprocess.run(git + ['ls-tree', '-rz', SOURCE], env=dict(git_env, GIT_NO_LAZY_FETCH='1'),
                                    stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=False)
              require(tree.returncode == 0, 'SOURCE_TREE_UNAVAILABLE')
              tree_map = {}
              for record in tree.stdout.split(b'\0'):
                  if record:
                      meta, name = record.split(b'\t', 1)
                      tree_map[name.decode('utf-8')] = meta.decode('ascii').split()
              require(len(tree_map) == 1672, 'SOURCE_TREE_COUNT_MISMATCH')
              requested, blobs = set(), {}
              for item in entries:
                  name = item['path']
                  parts = pathlib.PurePosixPath(name).parts
                  require(parts and not name.startswith('/') and '\\' not in name and not any(p in ('.', '..') for p in parts),
                          'INPUT_PATH_REJECTED')
                  require(item['type'] == 'regular-file' and item['gitMode'] == '100644', 'INPUT_TYPE_REJECTED')
                  require(tree_map.get(name) == ['100644', 'blob', item['gitBlobSha1']], 'INPUT_TREE_MISMATCH')
                  oid = item['gitBlobSha1']
                  if oid not in blobs:
                      require(re.fullmatch('[0-9a-f]{40}', oid), 'BLOB_ID_INVALID')
                      report['counts']['gitBlobRequests'] += 1
                      # Standard Git lazy fetch for one explicitly approved blob. No checkout, archive, or fallback.
                      data = subprocess.run(git + ['cat-file', 'blob', oid], env=git_env,
                                            stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=False, timeout=120)
                      require(data.returncode == 0, 'ALLOWLISTED_BLOB_FETCH_FAILED')
                      requested.add(oid)
                      census(requested)
                      require(hashlib.sha1(b'blob ' + str(len(data.stdout)).encode() + b'\0' + data.stdout).hexdigest() == oid,
                              'BLOB_GIT_ID_MISMATCH')
                      blobs[oid] = data.stdout
                  raw = blobs[oid]
                  require(len(raw) == item['bytes'] and digest(raw) == item['sha256'], 'RAW_BLOB_HASH_MISMATCH')
                  value = raw
                  if 'materialization' in item:
                      require(name == 'package-lock.json' and item['materialization'] == {
                          'transform': 'lf-to-crlf', 'bytes': 444941, 'sha256': LOCK_SHA}, 'TRANSFORM_NOT_ALLOWLISTED')
                      require(b'\r' not in raw and len(raw) == 433393 and digest(raw) == LOCK_RAW_SHA, 'LOCK_RAW_PIN_MISMATCH')
                      value = raw.replace(b'\n', b'\r\n')
                      require(value.replace(b'\r\n', b'\n') == raw and len(value) == 444941 and digest(value) == LOCK_SHA,
                              'LOCK_AUTHORIZED_REPRESENTATION_MISMATCH')
                  destination = source.joinpath(*parts)
                  destination.parent.mkdir(parents=True, exist_ok=True)
                  with destination.open('xb') as stream:
                      stream.write(value)
                  destination.chmod(0o644)
                  diskcheck()
              require(census(requested) == 343 and sum(e['bytes'] for e in entries) == 3949993, 'FINAL_BLOB_AUDIT_MISMATCH')
              require(sum(p.stat().st_size for p in source.rglob('*') if p.is_file()) == 3961541, 'MATERIALIZED_BYTES_MISMATCH')
              report['checks']['source'] = {'paths': 344, 'storedBlobs': 343, 'rawBytes': 3949993,
                  'materializedBytes': 3961541, 'rawLockSha256': LOCK_RAW_SHA, 'materializedLockSha256': LOCK_SHA,
                  'extraBlobDetection': 'PASS; audit detects excess transfer after receipt, not prevention'}
              # No credential persisted in .git; discard source auth before executing downloaded dependencies.
              git_env.clear()
              auth = token = None
              blobs.clear()
              event('EXACT_SOURCE_INPUTS_VERIFIED')
              (root / 'inputs.json').write_bytes(raw_manifest)
              report['status'] = 'SOURCE_PREPARED'
              state = {'schemaVersion': 1, 'report': report, 'events': events, 'started': started,
                       'sdk': str(sdk), 'jdks': {key: str(value) for key, value in jdks.items()},
                       'mountBaselines': [[device, str(path), free] for device, (path, free) in mount_baselines.items()]}
              (root / 'prepared-state.json').write_text(json.dumps(state), encoding='utf-8')
              with open(os.environ['GITHUB_OUTPUT'], 'a', encoding='utf-8') as output:
                  output.write('source_ready=true\n')

          def build():
              global root, public, report, events, started, mount_baselines
              # The prior shell/Python processes have exited. No source token enters this step.
              require(not any(os.environ.get(name) for name in ['TASK028_SOURCE_TOKEN', 'GITHUB_TOKEN', 'GH_TOKEN',
                          'ACTIONS_RUNTIME_TOKEN', 'ACTIONS_ID_TOKEN_REQUEST_TOKEN']), 'BUILD_STEP_CREDENTIAL_ENV_REJECTED')
              require(TRANSPORT_ENFORCEMENT_IMPLEMENTED, 'TRANSPORT_BLOCKED_UNREVIEWED_REDIRECTS')
              root = pathlib.Path(os.environ['RUNNER_TEMP']).resolve() / 'task028'
              public = root / 'public'
              state = json.loads((root / 'prepared-state.json').read_text())
              require(state['schemaVersion'] == 1 and state['report']['status'] == 'SOURCE_PREPARED', 'PREPARED_STATE_REJECTED')
              report, events, started = state['report'], state['events'], state['started']
              mount_baselines = {device: (pathlib.Path(path), free) for device, path, free in state['mountBaselines']}
              sdk = pathlib.Path(state['sdk'])
              sdkmanager = sdk / 'cmdline-tools/latest/bin/sdkmanager'
              jdks = {key: pathlib.Path(value) for key, value in state['jdks'].items()}
              require(sdk == pathlib.Path(os.environ['ANDROID_HOME']).resolve(), 'SDK_PATH_CHANGED')
              require(all(path == pathlib.Path(os.environ['JAVA_HOME_' + major + '_X64']).resolve()
                          for major, path in jdks.items()), 'JDK_PATH_CHANGED')
              source = root / 'source'
              raw_manifest = (root / 'inputs.json').read_bytes()
              require(digest(raw_manifest) == INPUTS_SHA, 'PREPARED_MANIFEST_CHANGED')
              entries = json.loads(raw_manifest)['files']
              npm = shutil.which('npm')
              require(npm is not None, 'NPM_MISSING_IN_BUILD_STEP')
              diskcheck()

              child_env = cleanenv({'JAVA_HOME': str(jdks['21']), 'ANDROID_HOME': str(sdk), 'ANDROID_SDK_ROOT': str(sdk),
                                    'PATH': str(jdks['21'] / 'bin') + os.pathsep + os.environ['PATH'],
                                    'TASK028_ROOT': str(root), 'TASK028_SOURCE': str(source)})
              lock_path = source / 'package-lock.json'
              lock = json.loads(lock_path.read_bytes())
              require(filehash(lock_path) == LOCK_SHA, 'LOCK_BEFORE_NPM_MISMATCH')
              urls = set()
              for name, package in lock['packages'].items():
                  if not name:
                      continue
                  url = urllib.parse.urlparse(package.get('resolved', ''))
                  require(url.scheme == 'https' and url.hostname == 'registry.npmjs.org' and not url.username
                          and not url.password and url.port is None and not url.query and not url.fragment, 'NPM_ORIGIN_REJECTED')
                  require(re.fullmatch(r'sha512-[A-Za-z0-9+/]+={0,2}', package.get('integrity', '')), 'NPM_INTEGRITY_REJECTED')
                  urls.add(package['resolved'])
              require(len(urls) == 765, 'NPM_URL_COUNT_MISMATCH')
              report['counts']['npmCiInvocations'] += 1
              run('npm-ci', [npm, 'ci', '--ignore-scripts', '--no-audit', '--no-fund'], env=child_env, cwd=source)
              require(filehash(lock_path) == LOCK_SHA and lock_path.stat().st_size == 444941, 'LOCK_AFTER_NPM_MISMATCH')
              event('NPM_FROZEN_INPUTS_VERIFIED')

              gradle_zip = get('https://services.gradle.org/distributions/gradle-9.3.1-bin.zip',
                  hosts={'services.gradle.org', 'downloads.gradle.org', 'github.com', 'release-assets.githubusercontent.com'},
                  limit=150 * 1024 * 1024, label='gradle-distribution')
              require(digest(gradle_zip) == GRADLE_SHA, 'GRADLE_DISTRIBUTION_HASH_MISMATCH')
              zip_path = root / 'tools/gradle-9.3.1-bin.zip'
              zip_path.write_bytes(gradle_zip)
              gradle_zip = None
              with zipfile.ZipFile(zip_path) as archive:
                  for entry in archive.infolist():
                      parts = pathlib.PurePosixPath(entry.filename).parts
                      require(parts and parts[0] == 'gradle-9.3.1' and '..' not in parts and not entry.filename.startswith('/'),
                              'GRADLE_ZIP_PATH_REJECTED')
                      require(not stat.S_ISLNK(entry.external_attr >> 16), 'GRADLE_ZIP_LINK_REJECTED')
                  archive.extractall(root / 'tools')
              launcher = root / 'tools/gradle-9.3.1/bin/gradle'
              require(launcher.is_file(), 'VERIFIED_GRADLE_LAUNCHER_MISSING')
              launcher.chmod(0o755)
              diskcheck()

              needed = []
              for package, relative, version in [('ndk;27.1.12297006', 'ndk/27.1.12297006', '27.1.12297006'),
                                                  ('cmake;3.22.1', 'cmake/3.22.1', '3.22.1')]:
                  props = sdk / relative / 'source.properties'
                  if not props.is_file():
                      needed.append(package)
                  else:
                      require(re.search(r'^Pkg.Revision\s*=\s*' + re.escape(version) + r'\s*$', props.read_text(), re.M),
                              'NDK_CMAKE_VERSION_DRIFT')
              if needed:
                  # Exact package install only; never blanket sdkmanager --licenses or platform/JDK/Node installs.
                  report['counts']['sdkInstallInvocations'] += 1
                  sdk_out = root / 'logs/sdk-install.stdout'
                  sdk_err = root / 'logs/sdk-install.stderr'
                  with sdk_out.open('xb') as out, sdk_err.open('xb') as err:
                      p = subprocess.Popen([str(sdkmanager), '--sdk_root=' + str(sdk)] + needed,
                          env=child_env, stdin=subprocess.PIPE, stdout=out, stderr=err, start_new_session=True)
                      try:
                          p.stdin.write(b'y\n' * 20)
                          p.stdin.close()
                          while p.poll() is None:
                              diskcheck()
                              require(sdk_out.stat().st_size + sdk_err.stat().st_size < 8 * 1024 * 1024, 'SDK_LOG_LIMIT')
                              time.sleep(1)
                      except BaseException:
                          os.killpg(p.pid, signal.SIGTERM)
                          p.wait(timeout=5)
                          raise
                  report['commands'].append({'label': 'sdk-install', 'exit': p.returncode,
                                             'stdoutSha256': filehash(sdk_out), 'stderrSha256': filehash(sdk_err)})
                  require(p.returncode == 0, 'SDK_EXACT_PACKAGE_INSTALL_FAILED')
              for relative, version in [('ndk/27.1.12297006', '27.1.12297006'), ('cmake/3.22.1', '3.22.1')]:
                  props = sdk / relative / 'source.properties'
                  require(props.is_file() and re.search(r'^Pkg.Revision\s*=\s*' + re.escape(version) + r'\s*$', props.read_text(), re.M),
                          'NDK_CMAKE_POSTINSTALL_MISMATCH')
                  metadata = sdk / relative / 'package.xml'
                  require(metadata.is_file(), 'SDK_PACKAGE_METADATA_MISSING')
                  report.setdefault('sdkPackages', []).append({'package': relative, 'version': version,
                      'sourcePropertiesSha256': filehash(props), 'packageXmlSha256': filehash(metadata),
                      'verification': 'Official sdkmanager install validates repository archive checksums; metadata recorded, no independent pre-pinned archive SHA256'})
              require((sdk / 'ndk/27.1.12297006/toolchains/llvm/prebuilt/linux-x86_64/bin/clang').is_file(), 'NDK_CLANG_MISSING')
              cmake = sdk / 'cmake/3.22.1/bin/cmake'
              require(cmake.is_file(), 'CMAKE_BINARY_MISSING')
              require(run('cmake-version', [str(cmake), '--version'], env=child_env).decode().splitlines()[0] == 'cmake version 3.22.1',
                      'CMAKE_RUNTIME_VERSION_DRIFT')
              event('PUBLIC_TOOLS_VERIFIED')

              guard = root / 'task028-guard.gradle'
              guard.write_text(r'''
          import groovy.json.JsonOutput
          import java.security.MessageDigest
          def taskRoot = new File(System.getenv('TASK028_ROOT')).canonicalFile
          def sourceRoot = new File(System.getenv('TASK028_SOURCE')).canonicalFile
          def allowedHosts = ['dl.google.com','maven.google.com','repo.maven.apache.org','repo1.maven.org',
                              'plugins.gradle.org','plugins-artifacts.gradle.org','www.jitpack.io','jitpack.io'] as Set
          def checkRepository = { repository ->
              if (!repository.hasProperty('url')) throw new GradleException('TASK028_UNKNOWN_REPOSITORY')
              def uri = repository.url
              if (uri.scheme == 'file') {
                  def path = new File(uri).canonicalFile.toPath()
                  if (!path.startsWith(new File(sourceRoot,'node_modules').canonicalFile.toPath()))
                      throw new GradleException('TASK028_LOCAL_REPOSITORY_REJECTED')
              } else if (uri.scheme != 'https' || !allowedHosts.contains(uri.host) || uri.userInfo || !(uri.port in [-1,443])) {
                  throw new GradleException('TASK028_REPOSITORY_REJECTED')
              }
          }
          gradle.beforeSettings { settings ->
              settings.pluginManagement.repositories.all(checkRepository)
              settings.dependencyResolutionManagement.repositories.all(checkRepository)
          }
          gradle.beforeProject { project ->
              project.repositories.all(checkRepository)
              project.buildscript.repositories.all(checkRepository)
          }
          gradle.taskGraph.whenReady { graph ->
              if (gradle.parent == null) {
                  if (gradle.startParameter.taskNames != [':app:bundleDebug'])
                      throw new GradleException('TASK028_SINGLE_DEBUG_REQUEST_REQUIRED')
                  def app = gradle.rootProject.project(':app')
                  def names = graph.allTasks.findAll { it.project == app }*.name
                  if (!names.contains('bundleDebug') || names.any { it.toLowerCase().contains('release') } ||
                      names.findAll { it.toLowerCase().contains('devlocal') }.any { it != 'preDevLocalBuild' })
                      throw new GradleException('TASK028_TASK_GRAPH_REJECTED')
                  def flags = ['veroryDevelopmentAccountAuth','veroryDevelopmentAccountCanary',
                      'veroryInternalPlayAccountCanary','veroryInternalPlayAccountBilling',
                      'veroryInternalPlayAccountAiVerification','veroryInternalPlayAccountVerificationClient',
                      'veroryLocalLearningTransferPreview','veroryInternalPlayTransferWorkspace',
                      'veroryLocalLearningMetadataPreview','veroryInternalPlayUnsignedPreview']
                  if (flags.any { app.findProperty(it) != 'false' } || app.findProperty('veroryFirebaseConfigFile') ||
                      app.findProperty('veroryInternalPlayVersionCode')) throw new GradleException('TASK028_FLAGS_REJECTED')
                  def result = [requested:gradle.startParameter.taskNames, appTasks:names.sort(),
                      flags:flags.collectEntries { [(it):app.findProperty(it)] }, bundletool:[]]
                  // Read the classpath already resolved to load AGP; do not create/resolve a new configuration.
                  def configuration = gradle.rootProject.buildscript.configurations.findByName('classpath')
                  if (configuration == null || configuration.state.toString() != 'RESOLVED')
                      throw new GradleException('TASK028_EXISTING_CLASSPATH_UNAVAILABLE')
                  def visited = [] as Set
                  def found = []
                  def locate
                  locate = { dependency ->
                      def id = dependency.moduleGroup + ':' + dependency.moduleName + ':' + dependency.moduleVersion
                      if (visited.add(id)) {
                          if (dependency.moduleGroup == 'com.android.tools.build' && dependency.moduleName == 'bundletool') found.add(dependency)
                          dependency.children.each { locate(it) }
                      }
                  }
                  configuration.resolvedConfiguration.firstLevelModuleDependencies.each { locate(it) }
                  if (found.size() != 1 || found[0].moduleVersion != '1.18.1')
                      throw new GradleException('TASK028_BUNDLETOOL_VERSION_UNAVAILABLE')
                  visited.clear()
                  def collect
                  collect = { dependency ->
                      def id = dependency.moduleGroup + ':' + dependency.moduleName + ':' + dependency.moduleVersion
                      if (visited.add(id)) {
                          dependency.moduleArtifacts.each { artifact ->
                              def file = artifact.file.canonicalFile
                              if (!file.toPath().startsWith(new File(taskRoot,'gradle-home').toPath()) || !file.name.endsWith('.jar'))
                                  throw new GradleException('TASK028_RUNTIME_ARTIFACT_REJECTED')
                              result.bundletool.add([coordinate:id, path:file.absolutePath, bytes:file.length(),
                                  sha256:MessageDigest.getInstance('SHA-256').digest(file.bytes).encodeHex().toString()])
                          }
                          dependency.children.each { collect(it) }
                      }
                  }
                  collect(found[0])
                  new File(taskRoot,'graph.json').text = JsonOutput.toJson(result)
              }
          }
          ''', encoding='utf-8')
              key = root / 'disposable-debug.jks'
              require(not key.exists(), 'DEBUG_KEY_ALREADY_EXISTS')
              report['counts']['debugKeyGenerations'] += 1
              run('generate-debug-key', [str(jdks['21'] / 'bin/keytool'), '-genkeypair', '-keystore', str(key),
                  '-storetype', 'JKS', '-storepass', 'android', '-keypass', 'android', '-alias', 'androiddebugkey',
                  '-keyalg', 'RSA', '-keysize', '2048', '-sigalg', 'SHA256withRSA', '-validity', '365',
                  '-dname', 'CN=Android Debug,O=Android,C=US'], env=child_env)
              key.chmod(0o600)
              flags = ['veroryDevelopmentAccountAuth','veroryDevelopmentAccountCanary',
                       'veroryInternalPlayAccountCanary','veroryInternalPlayAccountBilling',
                       'veroryInternalPlayAccountAiVerification','veroryInternalPlayAccountVerificationClient',
                       'veroryLocalLearningTransferPreview','veroryInternalPlayTransferWorkspace',
                       'veroryLocalLearningMetadataPreview','veroryInternalPlayUnsignedPreview']
              command = [str(launcher), ':app:bundleDebug', '--no-daemon', '--no-configuration-cache',
                  '--no-problems-report', '--max-workers=2', '--console=plain', '-I', str(guard),
                  '-Duser.home=' + str(root / 'home'), '-Djava.io.tmpdir=' + str(root / 'tmp'),
                  '-Porg.gradle.java.installations.auto-download=false', '-Porg.gradle.java.installations.auto-detect=false',
                  '-Porg.gradle.java.installations.paths=' + str(jdks['17']) + ',' + str(jdks['21']),
                  '-Pandroid.builder.sdkDownload=false', '-PreactNativeArchitectures=arm64-v8a',
                  '-PhermesEnabled=true', '-PveroryDebugKeystoreFile=' + str(key)] + ['-P' + f + '=false' for f in flags]
              require(report['counts']['gradleBundleDebugInvocations'] == 0, 'GRADLE_RETRY_FORBIDDEN')
              report['counts']['gradleBundleDebugInvocations'] += 1
              report['status'] = 'BUILD_STARTED'
              run('gradle-bundle-debug', command, env=child_env, cwd=source / 'android', output_limit=32 * 1024 * 1024)
              report['status'] = 'AAB_NOT_VERIFIED'
              require(filehash(lock_path) == LOCK_SHA, 'LOCK_AFTER_BUILD_MISMATCH')
              for item in entries:
                  path = source / item['path']
                  expected = item.get('materialization', item)
                  require(path.is_file() and not path.is_symlink() and path.stat().st_size == expected['bytes']
                          and filehash(path) == expected['sha256'], 'SOURCE_MUTATED_DURING_BUILD')
              graph = json.loads((root / 'graph.json').read_text())
              require(graph['requested'] == [':app:bundleDebug'] and all(v == 'false' for v in graph['flags'].values()),
                      'GRAPH_EVIDENCE_REJECTED')
              report['checks']['graph'] = {'appTasks': graph['appTasks'], 'flags': graph['flags']}
              event('SINGLE_DEBUG_BUILD_COMPLETED')

              aab = source / 'android/app/build/outputs/bundle/debug/app-debug.aab'
              require(aab.is_file() and not aab.is_symlink() and 0 < aab.stat().st_size < 100 * 1024 * 1024, 'AAB_MISSING_OR_TOO_LARGE')
              classpath, tools = [], []
              seen = set()
              for artifact in graph['bundletool']:
                  path = pathlib.Path(artifact['path']).resolve()
                  require(path.is_relative_to(root / 'gradle-home') and path.is_file() and path.suffix == '.jar', 'TOOL_PATH_REJECTED')
                  require(path.stat().st_size == artifact['bytes'] and filehash(path) == artifact['sha256'], 'TOOL_HASH_CHANGED')
                  require(artifact['coordinate'] not in seen, 'AMBIGUOUS_RUNTIME_COORDINATE')
                  seen.add(artifact['coordinate'])
                  classpath.append(str(path))
                  tools.append({k: artifact[k] for k in ['coordinate', 'bytes', 'sha256']})
                  if artifact['coordinate'] == 'com.android.tools.build:bundletool:1.18.1':
                      require(artifact['sha256'] == BUNDLETOOL_SHA, 'BUNDLETOOL_KNOWN_HASH_MISMATCH')
              require('com.android.tools.build:bundletool:1.18.1' in seen, 'BUNDLETOOL_MISSING')
              decoded = run('bundletool-manifest', [str(jdks['21'] / 'bin/java'), '-cp', os.pathsep.join(classpath),
                  'com.android.tools.build.bundletool.BundleToolMain', 'dump', 'manifest', '--bundle=' + str(aab), '--module=base'], env=child_env)
              xml = ET.fromstring(decoded)
              ns = '{http://schemas.android.com/apk/res/android}'
              app = xml.find('application')
              uses_sdk = xml.find('uses-sdk')
              require(xml.get('package') == 'com.justspeak.app' and xml.get(ns + 'versionName') == '1.1.9'
                      and xml.get(ns + 'versionCode') == '88' and app is not None and app.get(ns + 'debuggable') == 'true'
                      and uses_sdk is not None and uses_sdk.get(ns + 'targetSdkVersion') == '36', 'AAB_MANIFEST_MISMATCH')
              native = []
              with zipfile.ZipFile(aab) as archive:
                  names = archive.namelist()
                  require(len(names) == len(set(names)), 'AAB_DUPLICATE_ENTRIES')
                  require(archive.testzip() is None, 'AAB_ZIP_INTEGRITY_FAILED')
                  require('base/assets/index.android.bundle' in names, 'JS_BUNDLE_MISSING')
                  js = archive.read('base/assets/index.android.bundle')
                  require(js[:8].hex() == 'c61fbc03c103191f', 'HERMES_MAGIC_MISMATCH')
                  for name in names:
                      if name.endswith('.so'):
                          require(name.startswith('base/lib/arm64-v8a/'), 'NATIVE_ABI_MISMATCH')
                          header = archive.read(name)[:64]
                          require(header[:5] == b'\x7fELF\x02' and header[5] == 1
                                  and int.from_bytes(header[18:20], 'little') == 183, 'NATIVE_ELF_MISMATCH')
                          native.append(name)
                  require(native and any('libhermes' in n for n in native), 'HERMES_NATIVE_LIBRARY_MISSING')
              build_config = source / 'android/app/build/generated/source/buildConfig/debug/com/justspeak/app/BuildConfig.java'
              require(build_config.is_file(), 'DEBUG_BUILD_CONFIG_MISSING')
              text = build_config.read_text()
              for flag in ['VERORY_OFFLINE_LEARNING_METADATA','VERORY_TRANSFER_WORKSPACE','VERORY_LOCAL_FAST_DEV',
                           'VERORY_INTERNAL_PLAY_ACCOUNT_CANARY','VERORY_ACCOUNT_VERIFICATION_CLIENT',
                           'VERORY_ACCOUNT_AI_VERIFICATION','VERORY_ACCOUNT_BILLING']:
                  require(re.search(r'boolean\s+' + flag + r'\s*=\s*false\s*;', text), 'FEATURE_FLAG_NOT_OFF')
              verified = run('jarsigner-verify', [str(jdks['21'] / 'bin/jarsigner'), '-verify', '-strict',
                  '-keystore', str(key), '-storepass', 'android', str(aab), 'androiddebugkey'], env=child_env)
              require('jar verified' in verified.decode('utf-8', errors='replace').lower(), 'JAR_SIGNATURE_NOT_VERIFIED')
              exported = run('keytool-export-debug-cert', [str(jdks['21'] / 'bin/keytool'), '-exportcert',
                  '-keystore', str(key), '-storepass', 'android', '-alias', 'androiddebugkey'], env=child_env)
              certs = run('keytool-aab-cert', [str(jdks['21'] / 'bin/keytool'), '-printcert', '-rfc', '-jarfile', str(aab)], env=child_env)
              certificates = re.findall(rb'-----BEGIN CERTIFICATE-----\s*(.*?)\s*-----END CERTIFICATE-----', certs, re.S)
              require(len(certificates) == 1, 'AAB_SIGNER_COUNT_MISMATCH')
              actual_cert = base64.b64decode(re.sub(rb'\s+', b'', certificates[0]), validate=True)
              require(actual_cert == exported, 'AAB_DISPOSABLE_CERT_MISMATCH')
              report['checks']['aab'] = {'sha256': filehash(aab), 'bytes': aab.stat().st_size,
                  'package': 'com.justspeak.app', 'versionName': '1.1.9', 'versionCode': 88,
                  'targetSdk': 36, 'debuggable': True, 'manifestSha256': digest(decoded),
                  'hermesMagic': js[:8].hex(), 'jsBundleBytes': len(js), 'nativeLibraries': native,
                  'certificateSha256': digest(exported), 'signingType': 'DISPOSABLE_DEBUG',
                  'bundletoolRuntime': tools, 'allRequestedFeatureFlagsOff': True}
              for name in ['npm-cache', 'gradle-home']:
                  files = [p for p in (root / name).rglob('*') if p.is_file() and not p.is_symlink()]
                  report.setdefault('localCacheEvidence', {})[name] = {'files': len(files), 'bytes': sum(p.stat().st_size for p in files),
                      'meaning': 'Local cache footprint, not exact network download count or wire bytes'}
              diskcheck()
              shutil.copyfile(aab, public / 'debug.aab')
              report['status'] = 'DEBUG_AAB_SMOKE_PASS'
              event('DEBUG_AAB_SMOKE_PASS')

          exit_code = 1
          try:
              require(MODE in ('prepare', 'build'), 'DRIVER_MODE_REJECTED')
              if MODE == 'prepare':
                  prepare()
              else:
                  build()
              exit_code = 0
          except Stop as error:
              report['stopCode'] = str(error)
              if report['status'] == 'BUILD_STARTED':
                  report['status'] = 'BUILD_FAILED'
              elif report['status'] != 'AAB_NOT_VERIFIED':
                  report['status'] = 'BLOCKED_PRECHECK'
              event('STOP_' + str(error))
          except BaseException as error:
              # Never serialize arbitrary exceptions: URL/credential/config values can appear in them.
              report['stopCode'] = 'UNEXPECTED_' + type(error).__name__.upper()
              report['status'] = 'AAB_NOT_VERIFIED' if report['counts']['gradleBundleDebugInvocations'] else 'BLOCKED_PRECHECK'
              event('STOP_UNEXPECTED_ERROR')
          finally:
              os.environ.pop('TASK028_SOURCE_TOKEN', None)
              report['elapsedSeconds'] = round(time.monotonic() - started, 2)
              report['events'] = events
              if public is not None and not (MODE == 'prepare' and exit_code == 0):
                  (public / 'verification.json').write_text(json.dumps(report, ensure_ascii=True, indent=2) + '\n', encoding='utf-8')
                  (public / 'sanitized.log').write_text('\n'.join(e['code'] for e in events) + '\n', encoding='utf-8')
                  expected = {'verification.json', 'sanitized.log'} | ({'debug.aab'} if report['status'] == 'DEBUG_AAB_SMOKE_PASS' else set())
                  files = list(public.iterdir())
                  safe = ({p.name for p in files} == expected and all(p.is_file() and not p.is_symlink() for p in files)
                          and sum(p.stat().st_size for p in files) <= 100 * 1024 * 1024 - 65536)
                  if safe:
                      with open(os.environ['GITHUB_OUTPUT'], 'a', encoding='utf-8') as output:
                          output.write('upload_ready=true\n')
                  else:
                      print('ARTIFACT_ALLOWLIST_REJECTED', flush=True)
                      exit_code = 1
              print('TASK028_RESULT=' + report['status'], flush=True)
          sys.exit(exit_code)
          PY
          python3 "$RUNNER_TEMP/task028-driver.py" prepare

      - name: One Debug build and AAB verification without source credentials
        id: trial
        if: ${{ steps.source.outputs.source_ready == 'true' }}
        shell: bash
        run: |
          set -euo pipefail
          python3 "$RUNNER_TEMP/task028-driver.py" build

      - name: Upload one reviewed private artifact for one day
        if: ${{ always() && (steps.source.outputs.upload_ready == 'true' || steps.trial.outputs.upload_ready == 'true') }}
        # Official upstream v7.0.2; runner-provided Node24 is the action runtime, not an installed build tool.
        uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9
        with:
          name: task028-debug-aab-evidence
          path: |
            ${{ runner.temp }}/task028/public/verification.json
            ${{ runner.temp }}/task028/public/sanitized.log
            ${{ runner.temp }}/task028/public/debug.aab
          if-no-files-found: error
          retention-days: 1
          compression-level: 0
          include-hidden-files: false
          overwrite: false
```

## Public input manifest

```json
{
  "schemaVersion": 1,
  "status": "DRAFT_INPUT_ALLOWLIST_NOT_REGISTERED",
  "task": "TASK-028",
  "source": {
    "repository": "guinevere-dk/just-speak",
    "commit": "859b9c3e84fd6a8897b5c440f212b876206637fb",
    "parent": "8a4ebac45b89e2ea0da99bde130b595c8e1298ef",
    "sourceReadMethod": "git ls-tree and git cat-file immutable objects only; no worktree or ignored input bytes"
  },
  "summary": {
    "trackedFilesAtSource": 1672,
    "allowedPaths": 344,
    "uniqueGitBlobs": 343,
    "rawGitBytes": 3949993,
    "materializedBytes": 3961541,
    "groupCounts": {
      "root": 7,
      "android": 82,
      "assets": 6,
      "src": 248,
      "scripts": 1
    },
    "allGitModes": "100644",
    "symlinks": 0,
    "submodules": 0,
    "unresolvedRelativeImports": 0
  },
  "entriesDigest": {
    "algorithm": "sha256",
    "sha256": "f12f01c5623a8e761d0ef9e07233e8d0b8b2e3624dc257110b0379db7bb55082",
    "bytes": 96727,
    "canonicalization": "UTF-8 JSON.stringify(files, null, 2) followed by one LF; files sorted lexicographically by path; each entry fields in insertion order path,type,gitMode,gitBlobSha1,bytes,sha256,optional materialization; materialization fields transform,bytes,sha256"
  },
  "rawEntriesDigest": {
    "algorithm": "sha256",
    "sha256": "3752b93d54f9715d25f5bc9617c2a25cfaa98916329bdf01a48fd2208bb35b1c",
    "canonicalization": "Same as entriesDigest after omitting the package-lock.json materialization property"
  },
  "selection": {
    "rootFiles": [
      "index.ts",
      "App.tsx",
      "AppMain.tsx",
      "app.json",
      "package.json",
      "package-lock.json",
      "tsconfig.json"
    ],
    "sourceRule": "Conservative transitive literal relative import/export/require closure from index.ts, App.tsx and AppMain.tsx; includes type imports; does not evaluate app code",
    "sourcePathCount": 248,
    "androidRules": [
      "android/app/src/main/**",
      "android/app/src/debug/AndroidManifest.xml",
      "android/app/*.gradle",
      "android/build.gradle",
      "android/settings.gradle",
      "android/gradle.properties",
      "android/signing-policy.json",
      "android/play-upload-signing-policy.json",
      "android/app/proguard-rules.pro"
    ],
    "assetRule": "Literal referenced assets in source closure and relative paths in app.json",
    "helperFiles": [
      "scripts/firebaseAndroidClientConfig.cjs"
    ],
    "helperClosure": "firebaseAndroidClientConfig.cjs requires only Node fs/path/crypto builtins and emits disabled-only XML when --input omitted; no external Firebase config supplied",
    "publicBoundaryExceptions": [
      {
        "path": "src/server/accounts/contracts.ts",
        "reason": "Public shared account DTO types imported type-only by src/accounts/serverAccountClient.ts; no server implementation or environment input"
      },
      {
        "paths": [
          "android/signing-policy.json",
          "android/play-upload-signing-policy.json"
        ],
        "reason": "Public certificate fingerprints/aliases parsed unconditionally by applied signing guards; contains no private key or password; Release tasks remain prohibited"
      },
      {
        "paths": [
          "android/app/dksoft-signing.gradle",
          "android/app/play-upload-signing.gradle",
          "android/app/internal-play-canary.gradle",
          "android/app/local-fast-development.gradle"
        ],
        "reason": "Applied configuration and safety guards required even for Debug; inclusion does not authorize Release/devLocal execution"
      }
    ]
  },
  "materializationPolicy": {
    "default": "Raw Git blob bytes without EOL or other content transformation",
    "onlyException": "package-lock.json: replace every LF byte with CRLF after verifying raw blob SHA1/SHA256/bytes; confirm no input CR byte; verify exact authorized materialized SHA256/bytes; reverse conversion must byte-match raw source",
    "rationale": "Authorized checksum is exactly the Windows core.autocrlf=true checkout representation of the immutable source blob. Preserve both hashes explicitly; no dependency or JSON change.",
    "lockGitNormalizedSha1": "2cf9b7b3409e377cb1671ca71374fd2f0bf86704",
    "checksRequired": [
      "Verify source commit and parent before materialization",
      "Verify all requested blob IDs are allowlisted; stop for any extra blob",
      "Verify each raw blob type/mode/SHA1/SHA256/bytes",
      "Verify materialized lock authorized SHA256/bytes before npm ci and after npm ci",
      "All other materialized files byte-match raw blob SHA256/bytes",
      "Do not broaden allowlist, normalize other files, fall back to full checkout, or use ignored/local inputs"
    ]
  },
  "excluded": {
    "topLevelTrees": [
      "artifacts",
      "coordination",
      "deploy",
      "docs",
      "tests"
    ],
    "rootFiles": [
      ".env.example",
      ".gitignore",
      "AGENTS.md",
      "README.md",
      "index.local.ts",
      "jest.config.js"
    ],
    "androidPaths": [
      "android/.gitignore",
      "android/app/src/debugOptimized/AndroidManifest.xml",
      "android/app/src/devLocal/AndroidManifest.xml",
      "android/gradle/wrapper/gradle-wrapper.jar",
      "android/gradle/wrapper/gradle-wrapper.properties",
      "android/gradlew",
      "android/gradlew.bat"
    ],
    "unreachableSrcFiles": 119,
    "allUnlistedPaths": "Denied, including unreferenced server/benchmark/dev code, test evidence, keys/keystores, private Firebase/client config, DB/recordings, prior archives, node_modules and caches"
  },
  "npmLockAudit": {
    "lockfileVersion": 3,
    "nonRootEntries": 876,
    "uniqueTarballUrls": 765,
    "allowedOrigin": "https://registry.npmjs.org",
    "allTarballIntegrity": "sha512",
    "invalidOriginOrMissingIntegrityCount": 0,
    "installCommand": "npm ci --ignore-scripts --no-audit --no-fund",
    "hasInstallScriptFlag": [
      "node_modules/@firebase/util",
      "node_modules/fsevents",
      "node_modules/protobufjs"
    ],
    "dependencyList": "Use the pinned package-lock.json as exact URL and integrity allowlist; no duplicate URL list in this manifest"
  },
  "secretReview": {
    "scannedPaths": 344,
    "patterns": [
      "privateKey",
      "githubToken",
      "googleApiKey",
      "awsAccessKeyId",
      "jwt"
    ],
    "findings": 0,
    "limitations": "Heuristic token scan and public helper/config review, not proof of universal absence of secrets. Filename allowlist and immutable input boundary remain mandatory."
  },
  "validation": {
    "readOnlyAnalysis": true,
    "localBuilds": 0,
    "dependencyDownloads": 0,
    "appSourceEdits": 0,
    "ciDispatches": 0,
    "draftManifestOnly": true
  },
  "files": [
    {
      "path": "App.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "a434e3be2a0368784dd000f095aa7508d31c25bb",
      "bytes": 1639,
      "sha256": "e6e37e77f980f0120ad565c023cc5c8bdca9620d676e9d04788a4dba6d9a7092"
    },
    {
      "path": "AppMain.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "1cf7367523136772ab91c771bd89343e221b66ff",
      "bytes": 34226,
      "sha256": "365d6d61a45dc6dd47441253f0366cc17ed02fc046b1a2cf1df366e2397c3300"
    },
    {
      "path": "android/app/build.gradle",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "e0d3ba788ead6337c6572f19b0f287ad9047a996",
      "bytes": 9602,
      "sha256": "3d361d6cd3b442d8da5a0a81a42d95f2f753b1a77a5424fd38f138f4f031bd54"
    },
    {
      "path": "android/app/dksoft-signing.gradle",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "9e8f24c6ceea87af4c8f446e2c9fc2108c5ff318",
      "bytes": 3198,
      "sha256": "8884adb0f3085a73561cdd43a636f6981df6910fb537dcb9e1700f8008871ca4"
    },
    {
      "path": "android/app/firebase-client-config.gradle",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "ef45612e1b0e57eb3ee48fad3a9c737f19595c13",
      "bytes": 5634,
      "sha256": "0f9239f741255ecadfdcd632547aa102248ba93745326a9d659d31d31d43610a"
    },
    {
      "path": "android/app/internal-play-canary.gradle",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "d141bd802d26a3bfab56ae6f3486adf4ead1c2e5",
      "bytes": 4012,
      "sha256": "48d598b2fd2ff5489a56694c4b560d7691552022095e993bcfb46013696f3ac2"
    },
    {
      "path": "android/app/local-fast-development.gradle",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "f5db59ba2470f5ce35aeb783b651a44fa9c98888",
      "bytes": 2913,
      "sha256": "e3e7559e1d30020349d82bcf4696f5f030128ea11ca826f494c5d547b19ad537"
    },
    {
      "path": "android/app/offline-learning-metadata.gradle",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "d78c744ed8b6e91ae6a1a327b7987907a97581ce",
      "bytes": 1012,
      "sha256": "4fd1637287620306b34c3a827d7cd81702c9883c77fbf453bd6765d8b6406e82"
    },
    {
      "path": "android/app/play-upload-signing.gradle",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "c74cda7c4eb6f8960a9b904d7b47412f2988e5c6",
      "bytes": 3568,
      "sha256": "53e9bae0d7ccb1cd733a05d4b45977f00990b5603d5006d76748f0de4002a16d"
    },
    {
      "path": "android/app/proguard-rules.pro",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "551eb41da24268637f6d9ceb38ea1b5359bf734d",
      "bytes": 562,
      "sha256": "8bd4d7b69a1d78e8322b459b5e8d48234adce7481df04da34c0140d52ffb367a"
    },
    {
      "path": "android/app/src/debug/AndroidManifest.xml",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "3ec2507bab7c58dda1f8467f9137b02bdbd87b50",
      "bytes": 374,
      "sha256": "fb1795032c764d975376e1612ab7022058eca2268a45efbe731a47a5d3ac0f60"
    },
    {
      "path": "android/app/src/main/AndroidManifest.xml",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "52924bc05a3a814c1037d406d5d4bbf3055fa75b",
      "bytes": 2857,
      "sha256": "2a7633ef3e5329b9bc73664dce743e6be98201a8562f0f0e1322e3c4bf43a9e2"
    },
    {
      "path": "android/app/src/main/java/com/justspeak/app/AccountAuthModule.kt",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "111c1c3aa08a6e6b37e6cef279cd47855753e028",
      "bytes": 20193,
      "sha256": "deee45beea2c3c3f528bd92e233e2f5584c43cc8ff6fd636ed4f822d1626f439"
    },
    {
      "path": "android/app/src/main/java/com/justspeak/app/AccountVaultModule.kt",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "0952fb254644cbaeb3b85d8ed50e2ff8b25ee641",
      "bytes": 17836,
      "sha256": "45022304e779b73611b8f4d0cf639e8c63bd9ca4fc0692167054937eca3caf5e"
    },
    {
      "path": "android/app/src/main/java/com/justspeak/app/AppBuildInfoModule.kt",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "d8df5d0ee97b4c2734958722ce8ecc687aecaa52",
      "bytes": 3244,
      "sha256": "aa0b59405e7ae1e7647c09234391a8235b32fc053f9d8389da4d9282bf6cefd5"
    },
    {
      "path": "android/app/src/main/java/com/justspeak/app/BetaCredentialsModule.kt",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "6bcd08385a479faf9ae55c54b0dc1b2e8a8a5b5f",
      "bytes": 3907,
      "sha256": "9e9637920aa3d0a4e606f73afe578d4ceeb61a87d6cec9ee65fd438bdfd5686c"
    },
    {
      "path": "android/app/src/main/java/com/justspeak/app/LearningArchiveCipher.java",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "655a9205c3644c07f275c654876b172657f4eae6",
      "bytes": 2087,
      "sha256": "3da53a8e12453bfd07b8a629b15614e5d390f038a3617629b45988ce96dd6788"
    },
    {
      "path": "android/app/src/main/java/com/justspeak/app/LearningBackupDocuments.java",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "25088968cd93962496d110d2d2d203f05f7727f0",
      "bytes": 3116,
      "sha256": "0f298c01b6c4a7dbddcd38e82f17d1d9f5123397bb88036f54d80b0e1ea8d2cf"
    },
    {
      "path": "android/app/src/main/java/com/justspeak/app/LearningMetadataDiagnostics.java",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "13eb93e0bc2e704385fc266251da4308b8e733ff",
      "bytes": 1534,
      "sha256": "94348f1f4d1e658d67b6185e4dd8017ca5e4c6df0f95d616cc571fa706dcfdce"
    },
    {
      "path": "android/app/src/main/java/com/justspeak/app/LearningMetadataFiles.java",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "e994672039e0bdc7ae3869b547681c18f14b7d13",
      "bytes": 5550,
      "sha256": "5c52f406b5c97cccf959d3fe21cbdae645e1fb14aae71d03d6db3214df9c7cd0"
    },
    {
      "path": "android/app/src/main/java/com/justspeak/app/LearningMetadataModule.kt",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "5c7d718a27d4ee44decc0d080d3304e7f3ccb53f",
      "bytes": 10714,
      "sha256": "e97bab6084f1356b1cd71f1f9535058b07b13ad1cb6e4723b15252e0fb357123"
    },
    {
      "path": "android/app/src/main/java/com/justspeak/app/LearningMetadataQueries.java",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "278bbfe8a6e952fdb68463f8e49c900853e6e897",
      "bytes": 2583,
      "sha256": "13fc5f36473b42170f263d4e34f871debdb2c954d555ec3118623309f1a7a6b3"
    },
    {
      "path": "android/app/src/main/java/com/justspeak/app/LearningMetadataReferencePaths.java",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "af27293e85581ef08e05a8627b06e6c245cee202",
      "bytes": 2373,
      "sha256": "c47320288401ab2e01b5f645a4ce2c113fbc3f06ce3fa829660d1fb6908951e9"
    },
    {
      "path": "android/app/src/main/java/com/justspeak/app/LearningStreamingArchive.java",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "2d08f32d827a6163b3a979f0f4a8239f6f410acf",
      "bytes": 7350,
      "sha256": "1329412ba1821913e5ecb6c2cd692748d24886f04d61d5049d7f8fa90aee4de3"
    },
    {
      "path": "android/app/src/main/java/com/justspeak/app/LearningStreamingAudioStage.java",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "9e6b97a4617a10e766c54f952dc17186ba93ba55",
      "bytes": 887,
      "sha256": "07fc0beffb726f8b451f66c719eb47033f98ec24a80ee548e1826f0e666fdaac"
    },
    {
      "path": "android/app/src/main/java/com/justspeak/app/LearningStreamingCipher.java",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "4f0efa325a79bf89057c16e0aa84148f4b935222",
      "bytes": 5139,
      "sha256": "10e8dc922bf980659784d43534849234b4e0c2903f8c872099f23f74f524aaa1"
    },
    {
      "path": "android/app/src/main/java/com/justspeak/app/LearningTransferArchiveCodec.java",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "272523799b94de8ef5cac2efe718870d0a901965",
      "bytes": 5864,
      "sha256": "3b2c41cc29b525a97fa46a1eed2ed2182e5311285a8e7e7db4ce9e229bbdebda"
    },
    {
      "path": "android/app/src/main/java/com/justspeak/app/LearningTransferAudioStage.java",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "527c20f3690acefa1d3cdc9cf6d5781780c0a381",
      "bytes": 1212,
      "sha256": "2bbb2dfec6bd0e0d4575ff8c8e0d10acdc7536b73cf07a0452d607f5a130ad8f"
    },
    {
      "path": "android/app/src/main/java/com/justspeak/app/LearningTransferFailure.java",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "502864d0eeee3bcd5b925ab92693c3b4dabf72ad",
      "bytes": 850,
      "sha256": "1b2a21792baa0f8cb6558855e022874cd38eb34c9f6be953dabc9ede3ec540e4"
    },
    {
      "path": "android/app/src/main/java/com/justspeak/app/LearningTransferModule.kt",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "ebc43178112eb01c871aa4e6f7943074d43b1586",
      "bytes": 22247,
      "sha256": "d836415dd6b3ae7f0ef713b20cc504e33b8a6264b0894e7561d68df4b85fdd16"
    },
    {
      "path": "android/app/src/main/java/com/justspeak/app/LearningTransferOwnerKey.java",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "5c93fc8d5ea983f90d3199fbb752f8511daced31",
      "bytes": 852,
      "sha256": "a9afa11371ec42f54e91472b651d119ea049d7bb406bb96f278abff3109549ff"
    },
    {
      "path": "android/app/src/main/java/com/justspeak/app/LearningTransferScratch.java",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "28c9823175b0aa22c60f15f217f87b0f25ac8c4f",
      "bytes": 1386,
      "sha256": "8b012628de688fc5e3ee1c3315a76d10c8c49268520460702b0be68fb886c9db"
    },
    {
      "path": "android/app/src/main/java/com/justspeak/app/MainActivity.kt",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "6475651c1be50e7de52605bcd7f0d44b82b2c16e",
      "bytes": 2187,
      "sha256": "9beb68b9986897d75a737fd6d3109ef484f6018aeadab1676fdf517b34114e6e"
    },
    {
      "path": "android/app/src/main/java/com/justspeak/app/MainApplication.kt",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "871bca63dbbdf9976d06fd16172f85ffbe9dec3e",
      "bytes": 1657,
      "sha256": "d76741e64c46a099cb0bb2ab82c036202b0933d9a928c202158f50628b079418"
    },
    {
      "path": "android/app/src/main/java/com/justspeak/app/PlayBillingModule.kt",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "d8134962d216db12ea1dcf6209c3873c38aa136a",
      "bytes": 15463,
      "sha256": "bdfe9f29d846418e4415634523c0ea46b657921c6684c377546ff6fe80a6583f"
    },
    {
      "path": "android/app/src/main/java/com/justspeak/app/PlayBillingPackage.kt",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "344e1d0c454569746cbca24f0a320c9956a8f490",
      "bytes": 620,
      "sha256": "305d4509b15ffe0a3f1cef38cc45eee53896f5f20633e25496c14ef8e073aeb3"
    },
    {
      "path": "android/app/src/main/java/com/justspeak/app/PlayIntegrityModule.kt",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "ce6f0cbdb545cb1205340bbec055b0f7ac9d5ae4",
      "bytes": 2698,
      "sha256": "dfa741975974234b12382da66eec7b8e1eafc750e5101c008e51e64ab833308a"
    },
    {
      "path": "android/app/src/main/java/com/justspeak/app/PlayUpdatesModule.kt",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "911db90f6d0d4358b7258e3d9f92a49890e5ad91",
      "bytes": 4746,
      "sha256": "a653b10226b14cea494432fc9659af18cb79c515134f2aed58b3c0844f1093d8"
    },
    {
      "path": "android/app/src/main/java/com/justspeak/app/QuestionSpeechModule.kt",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "9d762ca682846cde5da21ddd8f54014f597e5275",
      "bytes": 6454,
      "sha256": "f329f9e9439932d28a1a3e8ceb89c80f662e7e4837350a615104693000d96ab9"
    },
    {
      "path": "android/app/src/main/java/com/justspeak/app/QuestionSpeechPackage.kt",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "adb51f73b49a7f54906500216a79e38f1de848f8",
      "bytes": 803,
      "sha256": "f480c37faa16ef1b970e68b19b2e5178df4ae8365e6409371b7e11553f428b14"
    },
    {
      "path": "android/app/src/main/res/drawable-hdpi/splashscreen_logo.png",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "cf598ad49bed5ca15a9d15f5b15e95ab523d27a3",
      "bytes": 32129,
      "sha256": "901e2b4062bd62e45afb227fc22c577a5722a19cf2d2ca520fd8b68dd1d969c2"
    },
    {
      "path": "android/app/src/main/res/drawable-mdpi/splashscreen_logo.png",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "1dd8276e7d2bee65de6be9425d7bc3d939cea736",
      "bytes": 17260,
      "sha256": "9a093bc1a10818482cf700447c912ac2f88b86efaa30435658c96b720b1e216b"
    },
    {
      "path": "android/app/src/main/res/drawable-xhdpi/splashscreen_logo.png",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "53cf377ad0cb57ed5db56e2bf526ca41c98c1419",
      "bytes": 54944,
      "sha256": "5f8a10c2f4ddd642e9c25a1f69d5a0dd45560716f6a19e75aaa74e4b19e13b7d"
    },
    {
      "path": "android/app/src/main/res/drawable-xxhdpi/splashscreen_logo.png",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "736662bb07306a6e19add27bca11891c9ad52118",
      "bytes": 115333,
      "sha256": "41f4d5b13fa3c04e55dada7c0dba79812ff523e32654029a2cba69b6aaeaff2a"
    },
    {
      "path": "android/app/src/main/res/drawable-xxxhdpi/splashscreen_logo.png",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "8290af32b353488334afc2e1bebb17ddb25d5c08",
      "bytes": 196921,
      "sha256": "d3c905c84306bd9879617b4110ce97dcce687d1070a042560bfba213e91309fd"
    },
    {
      "path": "android/app/src/main/res/drawable/ic_launcher_background.xml",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "883b2a080f3a9981ce0fdc780f34f24ede704236",
      "bytes": 245,
      "sha256": "51fca95679d075ddbe2b9fe7ad2efb5ef545c5770a9ad6cafe8bf610c18c67be"
    },
    {
      "path": "android/app/src/main/res/drawable/rn_edit_text_material.xml",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "5c25e728ea2ce7724bd9ef08c87ce7ee89c77103",
      "bytes": 1917,
      "sha256": "738e3aaad53180caba1419a6d5db8465a0742662fe59a4bbaf05f1061cbc3390"
    },
    {
      "path": "android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "9764d2aa972b19a53007c1be05cb0ba746f1943d",
      "bytes": 334,
      "sha256": "4695650219221a8a70d9aa16e683ddfc6587c52ebb465aa43508c94bc9fd6d34"
    },
    {
      "path": "android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "9764d2aa972b19a53007c1be05cb0ba746f1943d",
      "bytes": 334,
      "sha256": "4695650219221a8a70d9aa16e683ddfc6587c52ebb465aa43508c94bc9fd6d34"
    },
    {
      "path": "android/app/src/main/res/mipmap-hdpi/ic_launcher.webp",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "f7d3fd62519fbb12163765dafa289e936f9f50aa",
      "bytes": 3156,
      "sha256": "85b967f51eb1c4818c3cdece87c62adbfd5eeff386e8012df0af5176c87d8067"
    },
    {
      "path": "android/app/src/main/res/mipmap-hdpi/ic_launcher_background.webp",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "5397b64286ede2b511b70a2ea81b7daf7f668f28",
      "bytes": 44,
      "sha256": "92f74cb5c83cd2d8ac84cce3265272bee0fea92f3a8ae2439873fcb6e0c2f97a"
    },
    {
      "path": "android/app/src/main/res/mipmap-hdpi/ic_launcher_foreground.webp",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "60dc31ecd22c034c11829e7621ea2ca690feae24",
      "bytes": 6724,
      "sha256": "8df684a4c2c8956d5b22caea43920070d1e9fdd868e7ffdc335ed081997b906f"
    },
    {
      "path": "android/app/src/main/res/mipmap-hdpi/ic_launcher_monochrome.webp",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "fb06d1ba724af4507e513cce7c038880f5807d77",
      "bytes": 2692,
      "sha256": "3a55a082be3783ef26085ebd78ee6af69980088800cd2be25bdda65afd3aaccd"
    },
    {
      "path": "android/app/src/main/res/mipmap-hdpi/ic_launcher_round.webp",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "6c33e701b01adbe5d2fcbe1a5a80f3e2bca47e98",
      "bytes": 3928,
      "sha256": "70dc11a41345cd6365a42cf15db88eb11f8c10c4e52a02d0ad0506e4e83613e3"
    },
    {
      "path": "android/app/src/main/res/mipmap-mdpi/ic_launcher.webp",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "a4e9ed3068114687165fdaec536350521a03a4be",
      "bytes": 1828,
      "sha256": "7857f7daf582103e6999057fe5266bc1da8adfba92b262d1ec15bdc32a914510"
    },
    {
      "path": "android/app/src/main/res/mipmap-mdpi/ic_launcher_background.webp",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "0c0efc22e2ee566d48434f8c0a002fc259f66d43",
      "bytes": 44,
      "sha256": "772eefec24e025b2fd077819288bb42409eef8756c491449e267a3975825e9cc"
    },
    {
      "path": "android/app/src/main/res/mipmap-mdpi/ic_launcher_foreground.webp",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "fb3c2227644de981e538aac7c9f8f8718f68040a",
      "bytes": 3850,
      "sha256": "da622687712724e0ae4c53a5ace5ce38545af723f7678a58ec984ad3e5cbff47"
    },
    {
      "path": "android/app/src/main/res/mipmap-mdpi/ic_launcher_monochrome.webp",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "5d885d21c08ad58752503dee61294ae44cb36176",
      "bytes": 1610,
      "sha256": "5a8e7fa07c7b4a5fbcfe7fec7d32ac57faa89a31ce0003b7aa94f2e65bca5e07"
    },
    {
      "path": "android/app/src/main/res/mipmap-mdpi/ic_launcher_round.webp",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "c05b69874fa5da4b66e922689515ab7dfd6608d7",
      "bytes": 2618,
      "sha256": "75a872d0bf088e726d63eb6d4748051ebde8e4bb8e57c81b9c2e19ce53b8cfaa"
    },
    {
      "path": "android/app/src/main/res/mipmap-xhdpi/ic_launcher.webp",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "edbf6b2ce111dc47cd103744718c956b93cd11d6",
      "bytes": 4690,
      "sha256": "a8c3a31554df8d51ad5438b326be393369c8ea4f15bebbe9378002e1deb531f9"
    },
    {
      "path": "android/app/src/main/res/mipmap-xhdpi/ic_launcher_background.webp",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "c18f09ee331ecc2ac3662cfb9f93a10c7c26624c",
      "bytes": 46,
      "sha256": "afdf5600efa2e3aeeae05f522066f39873ec29208e5f353f1a4ed05a9099ddd8"
    },
    {
      "path": "android/app/src/main/res/mipmap-xhdpi/ic_launcher_foreground.webp",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "3c56af2e8f31aa602aebf8cc661ad449a544e462",
      "bytes": 10472,
      "sha256": "664da0518df4e401f203db48128750d8fa391857cf01f79aed147b5acf021a40"
    },
    {
      "path": "android/app/src/main/res/mipmap-xhdpi/ic_launcher_monochrome.webp",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "576e82e59eea700118450693adf6051904ff2298",
      "bytes": 3814,
      "sha256": "51f46dc9a984bb1db430baca2c3d36df3c9342cf558cd5e434c47c9adfaf8c9a"
    },
    {
      "path": "android/app/src/main/res/mipmap-xhdpi/ic_launcher_round.webp",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "6751ca7384683ac5b0dfeca25aa251f29d0fc597",
      "bytes": 5676,
      "sha256": "d94d7f9f969d073ab4643e17bc36e464e437403db719ed084bedc83068d772d6"
    },
    {
      "path": "android/app/src/main/res/mipmap-xxhdpi/ic_launcher.webp",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "ecc6d46490ac9d4065ef03a96b4268fb943b8fc0",
      "bytes": 8306,
      "sha256": "d739994da032bd322247a11c1fd11274a24cfcb5db0ec4346f9704564d77a548"
    },
    {
      "path": "android/app/src/main/res/mipmap-xxhdpi/ic_launcher_background.webp",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "2491cb07cf470770efe6fd308efd9246c5fb2f9b",
      "bytes": 52,
      "sha256": "a525e41cee2e5ee4fdc48ff64d46799526318f9655f2f1fb4e4632befd66fa30"
    },
    {
      "path": "android/app/src/main/res/mipmap-xxhdpi/ic_launcher_foreground.webp",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "abc96a9632318c27233790de02c191bc5a8a2486",
      "bytes": 18520,
      "sha256": "58e3a9517b8521ab41daea0b7e2bc0d70cb4004ea70c0cce53375356b296c622"
    },
    {
      "path": "android/app/src/main/res/mipmap-xxhdpi/ic_launcher_monochrome.webp",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "f79205f76b49f3e97f8999ddf8a23c70b6919d85",
      "bytes": 6528,
      "sha256": "7d6fd2a6a6e119a02ffe2c3d22ada2a95d5afbe963eb3a6e82adfdf4e93b7694"
    },
    {
      "path": "android/app/src/main/res/mipmap-xxhdpi/ic_launcher_round.webp",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "b2ff73fa99fba966e879f5fe8844ea8fe8e4feb0",
      "bytes": 9866,
      "sha256": "feb4ec58545cf8d77f20e93ac9123c17144dbc143c548b0463a1d9de0e33dd27"
    },
    {
      "path": "android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.webp",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "99fde0b03f173d959ad3940ec0bb69a33dc56b10",
      "bytes": 13192,
      "sha256": "41282783d5328b207d8b4760e708dd288134e1e014ccada4edd80501e4d1d897"
    },
    {
      "path": "android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_background.webp",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "7fa0ebc77e4e818b05889c6c34bdf70294161637",
      "bytes": 52,
      "sha256": "3659aed901643c2b08c06d84d3331df8d952170c06920dab78013f92569a4685"
    },
    {
      "path": "android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_foreground.webp",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "b070e73676848b5c9510193f7f838c67c8b7d7dd",
      "bytes": 30370,
      "sha256": "a6512fedfb69195ac4b35a84561a9a14f7b2e9783f944ff1673b2f0bd4f6c2fc"
    },
    {
      "path": "android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_monochrome.webp",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "0650951844c23ab3b638c41c545e910e1d55f85b",
      "bytes": 9310,
      "sha256": "9426cf2b9c473a2b63ff41b50f0d0a9e70a7882769df1e6950935327c9bbd650"
    },
    {
      "path": "android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_round.webp",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "00fc8db251e6894912508870ee07789f4d17f018",
      "bytes": 15174,
      "sha256": "b485d1caed4a0f9716d999cafa8663706c475d8c9ccfa91ffb272c8ec8a9ac8e"
    },
    {
      "path": "android/app/src/main/res/values/colors.xml",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "61827d3c101e419ff9491ca9ca3519ff9af711c7",
      "bytes": 172,
      "sha256": "69069f792d9310fab23390978a73643eedbc9f046406f4f6e82068cb0e967063"
    },
    {
      "path": "android/app/src/main/res/values/strings.xml",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "1d75fb9bae842c5c8f6bddb6c74864833305efe2",
      "bytes": 74,
      "sha256": "4e9a8e8762e1f8896b481b660560e70003a37d441d36e9ed031f5e58e1148c1f"
    },
    {
      "path": "android/app/src/main/res/values/styles.xml",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "eaf64280c5be1a6ee09566c6b53c267064bd0e3f",
      "bytes": 597,
      "sha256": "b49f11b528f21d1690a07f9b582289b42cc1d55698c4eb00c252ec98e466e051"
    },
    {
      "path": "android/app/src/main/res/xml/network_security_config.xml",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "bdd8df57a92d08331d62eb51b29ea7b6fe5fe802",
      "bytes": 402,
      "sha256": "83e1b37035cbd8ec0e13a02a6b25179f1f7232657a3422f36ea885d36fb36b61"
    },
    {
      "path": "android/app/transfer-workspace.gradle",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "526bd8e31aa0bb23e70a402e2bec4a2b35b21e02",
      "bytes": 1577,
      "sha256": "8197a934ea0dd781367801873495def9227e8a105a265a31b3d6a8dafd2a0016"
    },
    {
      "path": "android/build.gradle",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "0554dd156c12f9be47224be2fe763937962a4fb2",
      "bytes": 556,
      "sha256": "bdb916d3fe7085c9e9f3bb45bd5eacb97f5d2c5a2b2af965642f7d904739ca68"
    },
    {
      "path": "android/gradle.properties",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "a16c21f2526aa08db4688e8f9038e53469d5be08",
      "bytes": 2567,
      "sha256": "d02b52da10bf3abb24279fd102df47694b8130a6b7fe6110cc47a9476ac8673c"
    },
    {
      "path": "android/play-upload-signing-policy.json",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "f14d02db9558440f6c34722d949579e991e60238",
      "bytes": 196,
      "sha256": "0f233e2f97951659eb42571c03384a5f61c84ec975e1f85c3fd79287161de5e1"
    },
    {
      "path": "android/settings.gradle",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "0665a990f4e0ace3511fe12c9fe43b98fdeb5121",
      "bytes": 1266,
      "sha256": "f9f11ccf33de131b8451dc5de8be3b1336e83db488327d7f96edf7a57d0f97d1"
    },
    {
      "path": "android/signing-policy.json",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "ca45a6a04870e0c0a6f4ece0f9641cf1f9bccbcf",
      "bytes": 187,
      "sha256": "7138ebc0fd7c5c944e3cc714194bc90d8a8f2f5217a41bac778b75691cf1eb73"
    },
    {
      "path": "app.json",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "b9d210d61e45ba261dbbec8c27b6e01eb9b717f2",
      "bytes": 1274,
      "sha256": "df26afb2ff76d6e591fb8d1a1619bebb44c42d55e6cb3212a02ddc70afbca1f3"
    },
    {
      "path": "assets/android-icon-background.png",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "a63295294a31d152374c9ced0b87fc50a77f0baf",
      "bytes": 23053,
      "sha256": "837e9a3637fe75dfe2f8ffb5998c146fb64d12bfc3014bf86352c2e5049e3cee"
    },
    {
      "path": "assets/android-icon-foreground.png",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "ec383a06a302f12f8d112a817425173627a5b3cd",
      "bytes": 245842,
      "sha256": "6b215bbc7fb1cc723e3ba005da07534f9aca50974de1750e41200d413efdb660"
    },
    {
      "path": "assets/android-icon-monochrome.png",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "b457bb846922bb523fcea54a7c4fdb2da3998e16",
      "bytes": 65446,
      "sha256": "b4d6552e35493b91b648bfd6245e22c1ab3d1c255e6b6674b752a3cc53c8a8ba"
    },
    {
      "path": "assets/auth/google-g.png",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "cd6d16acd67bbfda71f8252edc769921c5a521a1",
      "bytes": 33661,
      "sha256": "d1ce9c2af0b10a7333abc99bc706f9a6a199e5b65bf3e3009624f076b8638e6a"
    },
    {
      "path": "assets/brand/speaking-mark.png",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "231183fef0855b25fec75fc6da5d5047fbff95ac",
      "bytes": 214025,
      "sha256": "307e5e33c66445ec816f06d96e7fd96a83d3a49f750550928458a14094a35bd6"
    },
    {
      "path": "assets/icon.png",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "44cdba1fd3eaf4a54a0b922cecf48644a35ddf9d",
      "bytes": 471112,
      "sha256": "3869416eb784f2d499d6d763d57dd5dc220512d7d32569179db999a3691e8524"
    },
    {
      "path": "index.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "1d6e981ef6c4ea336e6fe8f3fbce9487221a075c",
      "bytes": 307,
      "sha256": "5c157f4d44972d9c84415e1e4bda595b3abcd8cf733f8a9cd20935bec3eccc42"
    },
    {
      "path": "package-lock.json",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "2cf9b7b3409e377cb1671ca71374fd2f0bf86704",
      "bytes": 433393,
      "sha256": "d9a7cb89994d393af1c22658a085881f1473d3aa5c35416b1813799d106fb9ce",
      "materialization": {
        "transform": "lf-to-crlf",
        "bytes": 444941,
        "sha256": "5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997"
      }
    },
    {
      "path": "package.json",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "0a90eac75fc701125358d4c7882c917e80f361f2",
      "bytes": 1863,
      "sha256": "08ed041f358bdce9369659ad025828a0ead5780235984e357df5a9317f7cb81a"
    },
    {
      "path": "scripts/firebaseAndroidClientConfig.cjs",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "215b7d62471cb093de38fe49e57fbc153ba4b4bb",
      "bytes": 7101,
      "sha256": "339b5f6417f5103d8af0fcea676a5155495fc9b9345c1b8c1bd67fe739067095"
    },
    {
      "path": "src/accounts/AccountAppBoundary.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "31fa93f1aa4d152ffdbe85f8e4983d710b58b144",
      "bytes": 6034,
      "sha256": "5ce68fc0a3b9e174d5115f842805cbaa5ba432f4e6e652900fe68c086850753e"
    },
    {
      "path": "src/accounts/accountCanaryDevelopment.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "4cb1775bf5befbb2e84e72f177acab09abce0165",
      "bytes": 1017,
      "sha256": "6db9c8ac273675155823030cba1c9811364d1fbee5780efeae84d4178fb6c086"
    },
    {
      "path": "src/accounts/accountCommerceClient.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "062b41e61bc70048aab587774021736d954874ca",
      "bytes": 10509,
      "sha256": "086bbda2e5c929c5ee810b1f6b692bd25d0d552ba841559c42f736ac1f32c82c"
    },
    {
      "path": "src/accounts/accountExperience.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "df4cc2e77cb65e95597367c278ae389b1047f827",
      "bytes": 22662,
      "sha256": "3f9de4f9235caf811678ab5e18dd653a0816a246ae04eecad192f3988512b225"
    },
    {
      "path": "src/accounts/accountOnboarding.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "f67b05382baf1ef54b71e3d5198dc781214b9d28",
      "bytes": 3457,
      "sha256": "21d6544e45b315b6679ae7bbf6d24188b0a1070072af5725982e349237346177"
    },
    {
      "path": "src/accounts/accountRestoration.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "3405e06daea3d840b325fe516f9d434d8b9eec23",
      "bytes": 499,
      "sha256": "1934c1a1763db1263da4f85c8d500389064e6ecee71c5e8395328691d8347bd6"
    },
    {
      "path": "src/accounts/accountServerConnection.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "af1ea2d72f35beeff4d5b64863f9f40c1a26498a",
      "bytes": 5984,
      "sha256": "5b81235c80c859adf88057d45d43f476c52b145cfd6b2328b314615fa432aa62"
    },
    {
      "path": "src/accounts/accountVerificationClient.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "89bbd2061f22e74f5da0517b9d129f003a7062d4",
      "bytes": 3381,
      "sha256": "cca6b08925562b23ac1b797efe1dd47aeda6cf578ce4296e511cb15f4bb7cdf8"
    },
    {
      "path": "src/accounts/authProvider.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "30de66069f9bf88ba38f054833ffac348f85406f",
      "bytes": 2090,
      "sha256": "83c069035e2bd7c4e9de6bfaa40d707c7f2f0d84ae106cd6c6d00d215a45b77b"
    },
    {
      "path": "src/accounts/contracts.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "e31aa744465d2a615badd438643fc2b2498fdae3",
      "bytes": 2057,
      "sha256": "a57e7ba85891cadd6e2ab55aca4fffd2c5f9e87635f076f29d45065ca44ada6a"
    },
    {
      "path": "src/accounts/emailPasswordPolicy.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "cf0dde0004f18b5a27fe6bc47d8bdbf28da51fc4",
      "bytes": 525,
      "sha256": "980c227ee8611a41ce8444ade7e306596f472044e6917c63bea2674388eb5cc7"
    },
    {
      "path": "src/accounts/existingGatewayCanaryEndpoint.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "1849e0dfc43597aa630f622faffda9e4dc592b9c",
      "bytes": 1067,
      "sha256": "2c867164bbd87d07c6d9f129d039ca2c4e642b76e865ef100391ab9d525ebc1d"
    },
    {
      "path": "src/accounts/firebaseAuthProvider.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "2706c886ee3b6f3954666533cab6b9d5b25732d9",
      "bytes": 10579,
      "sha256": "381c554ae1cedffd418af6b390ed2ef3b2ec38858ad14507778f998629203b98"
    },
    {
      "path": "src/accounts/gatewaySession.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "9e839735a0b3a9cca1f51ba623fd6e39f48b3b02",
      "bytes": 2368,
      "sha256": "03d86e1966742d9e617f73859c8d91e2db4df2e7f99f2f60ff535c9912f7496f"
    },
    {
      "path": "src/accounts/learningAccess.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "7f2faa14b9fbfd0a78723df7f63f7c616a45092c",
      "bytes": 2989,
      "sha256": "6f81e2ea1da8bee166cbb4acaef9c6f7e25b1a1992e5f51a13958c14f7abef38"
    },
    {
      "path": "src/accounts/learningMetadata.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "9b4d91b8a1e1b7ea99c5c92a18ad07fb87ab0a52",
      "bytes": 4690,
      "sha256": "04f68123fcaafbbb2a291e7988cdbab3a6e19c6e0704375c11d0e0c0b04ae7d0"
    },
    {
      "path": "src/accounts/learningMetadataDiagnostics.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "67f919eef4d88b33f5399897a4be8b55fd9716ee",
      "bytes": 2844,
      "sha256": "fc1d0dd2f5d8cc0e6bb034978483c12bf7b1d98afd45b4bef2dedeb1a37952ac"
    },
    {
      "path": "src/accounts/learningTransfer.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "6f87055dfd71d82f9d9b22585fd9d8d6f70a2bba",
      "bytes": 15975,
      "sha256": "507e4141d4f9fbc9fca245a4dad3987053a4c96d349680df15905eedd3d53a3c"
    },
    {
      "path": "src/accounts/learningTransferService.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "2c51a0d16693777d073109c04a9400ee06ce08e2",
      "bytes": 12727,
      "sha256": "d19be62b05f0b9f91c6d63117772ac8d6aaa208de87c9c9879092e5a078df167"
    },
    {
      "path": "src/accounts/localVaultCoordinator.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "f59555f06e7b790164f6d2663c948ceb21decb32",
      "bytes": 6570,
      "sha256": "0c00f8d81cd135446e38e85ea24d097bafc2f30add11ca50f2604e0b1d8172cd"
    },
    {
      "path": "src/accounts/localVaultRegistry.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "84c109f909fce2bfe59d6750dc8a8e2751ee5ae5",
      "bytes": 17790,
      "sha256": "7f8a335d926e00c59eeabcc1230d393af6f22468451c814e930122712094cae3"
    },
    {
      "path": "src/accounts/nativeVaultRecording.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "a929205b81de2172b96b062443309fa9e5ce30d6",
      "bytes": 7310,
      "sha256": "69af5e474b2e659d318f23917095567db95f52f7dc6fb40156a33a4110629287"
    },
    {
      "path": "src/accounts/nativeVaultStorage.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "20b571b49df0b77ebabaec1cb935678cd89ccb17",
      "bytes": 6129,
      "sha256": "a9a74ebcc56cf334be2625bd8c26bb0bc56cc2576a4a13652f6c75bf53d7a9f0"
    },
    {
      "path": "src/accounts/serverAccountClient.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "4d14ff4e0c08d8a8402aecafd2886c7be802278a",
      "bytes": 10959,
      "sha256": "75d632acea5ca79a2dad3d6b71c4ba975b0f933994e5a2f81d26d5033f2f93a5"
    },
    {
      "path": "src/accounts/transferWorkspaceController.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "4b77e916315460455912aa81c7e538082af461c9",
      "bytes": 9030,
      "sha256": "65680873a51ffbc7d6bfcb2fa00b697bcc2681162ef42b94fc61d6456475dbc7"
    },
    {
      "path": "src/accounts/transferWorkspaceNative.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "776f605baf8a3a739a0b7ddc436166748603f39a",
      "bytes": 2169,
      "sha256": "97e7cd6e41f9e6e3b9257396b0de92e9903c69df24e8d8b4ed1bcf220ab38066"
    },
    {
      "path": "src/accounts/vaultAccountController.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "2ad7d1c35dd9363ce0a67309c51e1232e8727256",
      "bytes": 13724,
      "sha256": "afb0b13e9365988c979d1b7fb4a5da949349b83797247fef2d3a650fcb45ec46"
    },
    {
      "path": "src/ai/adapters/aiProvider.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "41e578f8c0dc531fafb700fdebe924ac1edacc04",
      "bytes": 1676,
      "sha256": "dfb27a8d0def36be1a905aa539fb96e865de08a0819f4574c8baaa7b7192af68"
    },
    {
      "path": "src/ai/adapters/fakeAiQualityProvider.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "5788bf47cec9e5acf8a12014fc828360e8b6d252",
      "bytes": 11344,
      "sha256": "5d6fe50bda3b85d4d255348562a92b21ee93578272f8ed935c42af3ca374f981"
    },
    {
      "path": "src/ai/adapters/gatewayAiProvider.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "ffec6bde2b33134c84742e5fb2126cda1b83e619",
      "bytes": 3712,
      "sha256": "47813f654f1886cf6e9d82b02ef3404453d78973b4dd5b332a5192259bfd00bc"
    },
    {
      "path": "src/ai/adapters/gatewayTransport.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "3e36c27dde7c57a1fdfd0343b349a29cef7b8cd3",
      "bytes": 7761,
      "sha256": "62ef45033b33fba64a7d7b8906408ace8c72611f8bf8f0fe341992895f6cc271"
    },
    {
      "path": "src/ai/contracts/answer-generation.v1.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "adc12772d864165a64532df6bf686228ef7729c1",
      "bytes": 20583,
      "sha256": "2330a107d482aba104ae51ec9b67aa0caa442d8c68b2e85f935af20be8804fe5"
    },
    {
      "path": "src/ai/contracts/common.v1.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "1f5edc13c7540b83e44328431e02ce8ce14b1aa5",
      "bytes": 1422,
      "sha256": "b052fe83d308023f8db88bb8ce79fae36aaacddc98fc7d8a84dc76fd52d27569"
    },
    {
      "path": "src/ai/contracts/costTrace.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "84a59fa70f127ca76ed9f4f6376f05b904b73d7c",
      "bytes": 1338,
      "sha256": "5fb484c561d7011df928fa82f15a326ae73853036df4c56a7e0ffa0df4512d98"
    },
    {
      "path": "src/ai/contracts/gatewayError.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "50a3bee784439cd6104717e108cadd1796805133",
      "bytes": 5426,
      "sha256": "f43ef4fed96b237c2552fe4fa93a6214129aeef7cc8488eb1a1708ae551b075f"
    },
    {
      "path": "src/ai/contracts/index.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "66dfaddf18d6f8d60206474897a62a033dde5d2c",
      "bytes": 307,
      "sha256": "ca1c9190b7cc3c03ca7343490ad6e407a59265029b89955aae35608a4852a755"
    },
    {
      "path": "src/ai/contracts/practice-analysis.v1.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "59ec7cdb9621b09d32850caca0eec80e3e4f4433",
      "bytes": 11937,
      "sha256": "40fdb276fa4e8c0a0dd5dc3411633de0806e14cba35e98f9277b28582b993e01"
    },
    {
      "path": "src/ai/contracts/telemetry.v1.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "616eaa7c310ed19d7bd98bd2255021c3505e1716",
      "bytes": 5070,
      "sha256": "bc4cf384c39f35648f01092860e4c0cb4402b2de596eb6a55a81121df9be6820"
    },
    {
      "path": "src/ai/contracts/transcript.v1.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "2bea53d6d2ca64198db030d4008f65332b7bf178",
      "bytes": 3360,
      "sha256": "3961d29796c14a95bd1169f9ad3f606bffe1a8676d2f74dce3cc3566ff9eaa0b"
    },
    {
      "path": "src/ai/contracts/transcription.v1.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "a9788f841ff6bc21d93a73f7299ee9e3dcfe5239",
      "bytes": 3542,
      "sha256": "1e57ecf6a2c760b8fa837e2838a32c1acceab13111344c026eb6077e67ba1d1d"
    },
    {
      "path": "src/commerce/billing/allowancePolicy.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "0001120d732b07c0b365647bd3769e79191e5471",
      "bytes": 2614,
      "sha256": "610efd97e948fadfc3518460f34b723634028286e71f8ec74575c14dc4b0203e"
    },
    {
      "path": "src/commerce/billing/approvedProduct.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "4f37156dd9cb6c1a7c2b63aaab695e7e7753c3e6",
      "bytes": 822,
      "sha256": "5f75090881094fcc6f54bb00a3724102c385bc7f200135511046cfd64fd2b310"
    },
    {
      "path": "src/commerce/billing/billingPresentation.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "1a995375ad08f1ccfcb9ef9b240fa16924740416",
      "bytes": 1315,
      "sha256": "ec22bdcb4b373f9a944e561853266efa12f0637e9cef848ac2b01df42a34c113"
    },
    {
      "path": "src/commerce/billing/contracts.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "e96bc31571950a2a449383b1f4357223acebca65",
      "bytes": 3070,
      "sha256": "28653301fda4e56e985b0009d669c0f4c964f592e48df50e8b58f4622fe9ba54"
    },
    {
      "path": "src/commerce/billing/creditPackClient.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "5f3dd25c49366de0633ee3970da20d9c34d2422b",
      "bytes": 6956,
      "sha256": "5c98d59569dc11d64720f176ce4c443fe25329b4e4defda7ae8f290948f2ee69"
    },
    {
      "path": "src/commerce/billing/creditPacks.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "2b420096e63837a35b1ee8a9891a66a5d6ab8a5e",
      "bytes": 2471,
      "sha256": "95773d770704e8eeccf2003332e20c63ad04970ef9c7906835df5375ea8893f4"
    },
    {
      "path": "src/commerce/billing/subscriptionClient.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "7da38778c2118b32ddead0e8cb2c69f5de9ea72e",
      "bytes": 11126,
      "sha256": "fa97508da8efa1a77d2d1da68816081e88336140dc89170887c489bf79f68504"
    },
    {
      "path": "src/commerce/foundation/entitlements.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "367f4f30aa8d2fead504ad468fca93be83e74a70",
      "bytes": 5338,
      "sha256": "49696ac5c940ce9fed09a147663d9402be4a34190fb744ac03ce0ab556334406"
    },
    {
      "path": "src/commerce/foundation/identity.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "7488c72be33a6c43231f4a75f71a98fc900e1432",
      "bytes": 1525,
      "sha256": "22a4bf1916320cd761c97705a991e936411303063d03f5aa15c4db79177ed2e4"
    },
    {
      "path": "src/config/accountAge.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "db21e2ffc8dbbc28e02e6069e14f4c4da6db9213",
      "bytes": 2500,
      "sha256": "43a356143ff16010df3aa7c4195b91e364d5fdcf60fb15ad5cf177aa8b1dbb97"
    },
    {
      "path": "src/config/accountCanaryBoundary.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "8415f82da23cb2d1acf3f7476899011c75dee4e4",
      "bytes": 791,
      "sha256": "b440638a88703d390bcc3b99f7cefe2c4a5b7f152befe31d1f765461be014e3e"
    },
    {
      "path": "src/config/accountDeletion.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "93675b218d50fe55ef76a488ea72143a85682879",
      "bytes": 2337,
      "sha256": "b6376207738bfc1401d5a289eda44cb46d4a7846fb186e0d8cad7f14e03bd401"
    },
    {
      "path": "src/config/accountDevelopment.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "8ebb396e2f83fe32fb6fc4f9b0d49c540bf67e22",
      "bytes": 1973,
      "sha256": "f5a722fe4263ed8a493e69358bcc0a908f484c714775de7773b9a9409d89554f"
    },
    {
      "path": "src/config/accountService.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "ae7248ab98e9c0da05df7344d183940dcf9da929",
      "bytes": 1300,
      "sha256": "586b8e32c7cfe034fbe6278ef443ea38b837aaed3aa2b27c6186c4dec8dbcd3e"
    },
    {
      "path": "src/config/accountVerificationClient.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "8ac45fa84a5600bfc73511dcb805cb8a7c155318",
      "bytes": 1572,
      "sha256": "2041d9c885ec873ade61aaf2aff6e1ff6458a206cae87d0aef7b52d88b057cc1"
    },
    {
      "path": "src/config/adminMonitor.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "b34d745e6a01fb8d86d3f4af5fd990cc528d49dd",
      "bytes": 3083,
      "sha256": "dc13ec3c54d9c2bd54a2a04b2b722b75f60d8a1d69af60d7590f400174602ce3"
    },
    {
      "path": "src/config/aiDataDisclosure.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "28986f05b5b4ea5b718da197ec62be79cf587cb4",
      "bytes": 7917,
      "sha256": "a117bf9da2c980f006531fcfee907aafaf4cc03fa5c248e6df3aedb4e35c6843"
    },
    {
      "path": "src/config/aiModels.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "e8db20bfbe2088da9edd80de00ad0e441f2c41a3",
      "bytes": 284,
      "sha256": "b14974e1a0692254df24ba2ab135edfba461ba02720a020b00bd16fe64eef203"
    },
    {
      "path": "src/config/aiSafety.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "2ab577e10d1a71c99cecae95592ab551f5225271",
      "bytes": 2513,
      "sha256": "c5bbd39522e362330e80401d4a664e9730a80e1218916dd2d032122c929e9602"
    },
    {
      "path": "src/config/appUpdate.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "0e6ab12c810b50b96afea84dbc1475e7102a376e",
      "bytes": 670,
      "sha256": "eb3dc5d814c5b1398979356d09d18ff8600629ff6b07d9fa7b88f6d023ccfdf5"
    },
    {
      "path": "src/config/appVersion.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "8e89040e9bff0646c2c9a3fa71b516f4d0f7e274",
      "bytes": 1344,
      "sha256": "ae2d5db4cda0189cb9171c543e0d49d8cf5582e3b1d1523347e9f49a8bc99006"
    },
    {
      "path": "src/config/betaActivation.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "5d0b59ae01b0d6fbcbac290113b314c4565374f3",
      "bytes": 635,
      "sha256": "1d9128ba770b3a5087e11deb095ba63e236222799f632e83c95a2d63aae65c62"
    },
    {
      "path": "src/config/brand.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "7cb7c7b1d624d697b4a486ff5787bca360347ff7",
      "bytes": 299,
      "sha256": "576042a52112f577376634c2bce91ef548ba4b7a271c97531bce00ce2e75aa65"
    },
    {
      "path": "src/config/closedBeta.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "a583240154a738b05ac128cb2c361444b4d4aaa6",
      "bytes": 1516,
      "sha256": "f38859bd769b4f7b9a84d436160fec83b73fdc9a20b72f7603380c0de7283b7e"
    },
    {
      "path": "src/config/gateway.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "180e7bfbc9a427f4f0b36d1c5c3584e8da4fd594",
      "bytes": 1347,
      "sha256": "1a6eea799c4f732bd54b6376ea8c216b6e4748d2a78905cb60d437c687b05b89"
    },
    {
      "path": "src/config/networkHost.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "3f7552bfc7b4de43d798e577aeda4f2fccb3badc",
      "bytes": 633,
      "sha256": "673ccee27ec2920c0d30dd780d19f3dd1a03a99ddd0153b7cdbfe559ad4b850f"
    },
    {
      "path": "src/config/privacyPolicy.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "882e6de406d8f6a4ba02a97749d5b8a956b9fcf8",
      "bytes": 8476,
      "sha256": "b6e2264d05ab1be043cb1b53a8a4d75f43fe4b55763bf778a1b07d4d8f5c6dfe"
    },
    {
      "path": "src/config/qualitySignal.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "56f831562416bcf2c1686ae966ad6d293db11540",
      "bytes": 1664,
      "sha256": "af4f850518d5cf4fe4606097f1d77618c5749fc17dbcae7a4ea2d79afaacf287"
    },
    {
      "path": "src/config/statutoryRetention.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "1aea42e17c72c74833e45b933606c6e015ae0fa1",
      "bytes": 1633,
      "sha256": "d85580023e145217158d93e954eba036988394bc82cb81703c35fc38f1469007"
    },
    {
      "path": "src/config/subscriptionContract.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "99bd0ca98bda113fae96deb5ebe55d4b0d14af25",
      "bytes": 3013,
      "sha256": "a0035fde3a5ae3cda9122368f753529dc84cce19bb68733fc4b4c37ee7100fef"
    },
    {
      "path": "src/config/subscriptionReceipts.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "b5a7bb7bc182941e599bf70e9f20f7d7086a218d",
      "bytes": 788,
      "sha256": "c219e31e5a124350550098de05391093bfae80782c1ee5b801c22c947f3012d9"
    },
    {
      "path": "src/config/subscriptionTerms.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "94348dc093ff301b99af7321f7a4f3eb5f972a42",
      "bytes": 3555,
      "sha256": "b07040322afa8aed142a33975d81f17fb471962b0fb38d7ea4d67c1a45f36d19"
    },
    {
      "path": "src/config/support.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "40b11f585c6e86400f76a77c0cd07b01c50bc9b3",
      "bytes": 2109,
      "sha256": "6ea90caaf55ac3839d82048ab884e95ff641c29cc3b563fb13d88e487e5fceef"
    },
    {
      "path": "src/data/answerFamilyGroups.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "f29be327a0875ace61a3ca69d1cdea12805e9dcc",
      "bytes": 3596,
      "sha256": "2e9a7c19a178fbdbbf7d4be66bb6225234ea12845fb59b3209ffffc7927e4dfe"
    },
    {
      "path": "src/data/answerFlowHints.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "c61ae28bc70c62ed691e73b0b0919638cfe0ef36",
      "bytes": 65283,
      "sha256": "493c803f0a81693ec7466ed6307014ea684f06d2134abc87fba98ad3c9856b98"
    },
    {
      "path": "src/data/answerLearning.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "519097cb83a235aed0bb89a0cccbe5933a5119a6",
      "bytes": 16211,
      "sha256": "ce3f70af7858b1f304436f0f0c9731104ea0d0581ff6f5e26bc5d85110baf38a"
    },
    {
      "path": "src/data/answerOwnershipSchema.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "8e06046f3c5ac379290c2d4847cad68a327989ae",
      "bytes": 3205,
      "sha256": "e961ccac7565baeaa30290a9250c64892d6ea8a015b6fcf03574fcac59e8f36f"
    },
    {
      "path": "src/data/database.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "0744995cb661948518aec2fdf0d507f8f19b1d85",
      "bytes": 2172,
      "sha256": "8dd612ad47ed1fa68f8ebece9ee30fa3775a6ee5db0e7b85093f3dd65979fca8"
    },
    {
      "path": "src/data/databaseInterface.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "82e43e833f865f1921681d970c2f13d4eadd2deb",
      "bytes": 384,
      "sha256": "67c1ec830340cbe5b83347a4832988f4f9a02369823892c039df3d7d8f5cdf63"
    },
    {
      "path": "src/data/feedbackRevealSchema.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "4e62776e4aba0bbb930983141c5fbd091e20580a",
      "bytes": 400,
      "sha256": "d40e3071cf841628e24a2c3ad7723e4dcad3239ac404a85853042624d107e201"
    },
    {
      "path": "src/data/localSpokenAnswer.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "6c982e3a35f6f80624c9350f5280b23cccfe50b5",
      "bytes": 3232,
      "sha256": "c6802f12e43dd8955f168206b24c124bb2c1a5c99b5157c04f66e89a9ae751ce"
    },
    {
      "path": "src/data/migrations.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "3dceb2790ee6037f9bce27417cb6dcb985ad1068",
      "bytes": 9610,
      "sha256": "f87ebf9fc365d1a2431391b89cdc73bf7cc27b99ffc84d2ab0832c4713c4710d"
    },
    {
      "path": "src/data/opicSurvey.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "8f6941dd897ae7907e10b6322261bc6b9262a6eb",
      "bytes": 4714,
      "sha256": "182b3ab0868639d97b8aec681142cef3b28979e87cb7e3493197d265244e443b"
    },
    {
      "path": "src/data/opicSurveyOptions.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "350c0c1bcb9fcc495f1c49a60f561572635b1eb4",
      "bytes": 7159,
      "sha256": "2a550c01c47eafc5a753251bfda430a430829872de6a044f35b154d6cb6f54aa"
    },
    {
      "path": "src/data/practiceCatalog.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "a647f3685eb0c8d90f7ed2b6ca11be22bcd112c2",
      "bytes": 531,
      "sha256": "caee0378c31b21a2b66729e50fc289b5617554b0cbd803fe02a2b2de7ef600ce"
    },
    {
      "path": "src/data/practiceGoals.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "3be955d007aaa25a6dcd39dda264c63a79b05b24",
      "bytes": 3734,
      "sha256": "962a3134a3fb8895989d6443f423d650d7ee783fb9287dd2f1d2b3acfb74fd83"
    },
    {
      "path": "src/data/qualitySignalSchema.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "56a052c1aee31cf43215a2c4fe615192e2e06ad9",
      "bytes": 2031,
      "sha256": "466a388d38f54d26e28b22068d63a1b2da9cc94b0ae11f562b03bb1dac2bb73f"
    },
    {
      "path": "src/data/questionDiscovery.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "b6538ce3859ae25add07e617607b1866dd84d09d",
      "bytes": 773,
      "sha256": "0a1e3f647495a84ed357895e108b4db8c0a8b07cf1a21efa0e643d4b266c8f0a"
    },
    {
      "path": "src/data/questionPresentation.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "1227d3b75397deae5e2d26c592844cf92efede1b",
      "bytes": 3096,
      "sha256": "189f1eaaf80a0cf66dd380717ab32dfc5586127274d84c05b903693b30dc1c4f"
    },
    {
      "path": "src/data/questionProvenance.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "c17f812bdae8b978ced028c406c361b7f14eb142",
      "bytes": 1851,
      "sha256": "faf39463acae3660d73b86494bd5dcf1712a325d3f1c1a760d3db107936e5bf6"
    },
    {
      "path": "src/data/questionSources.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "8abcfcbf3812fdd32baacffb3276015786a04fc0",
      "bytes": 234,
      "sha256": "a4d5ec33b44c99e7267ab1c720bdbf018935a311b86a02ba41b58f817db1e3d1"
    },
    {
      "path": "src/data/questions/cafes.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "c5c980cd0e01eb6ad55990ff2581feb30d9679b8",
      "bytes": 3594,
      "sha256": "abf71ae0cf490e6969bc2441c971a8bfc66e7f7bdda689f494a4dd63b12d5204"
    },
    {
      "path": "src/data/questions/celebrations.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "bf3e4b77438aa0d353e6cf978948b0a23639c93d",
      "bytes": 5527,
      "sha256": "c958ce109d3a8a3d83efbd2516eb2f9280670fdb7ec6f9fa3bced05fce38476c"
    },
    {
      "path": "src/data/questions/clothing.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "9d366d64d58e3f018c967fad24a0b455ac074063",
      "bytes": 5486,
      "sha256": "5ed096aa565771e5805b4332474581bf3373fbf3b618a50c627615ab3da9b68b"
    },
    {
      "path": "src/data/questions/cooking.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "88a6049e5ffd88131fe86a8d8052ef3353cee2c5",
      "bytes": 5008,
      "sha256": "d25e4a8dc65d9e2edba41c1150a676babc4ad24f9635871e4d9300f3ee6bec49"
    },
    {
      "path": "src/data/questions/environment.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "ec8ac03c754d34ac24372130d6c418a18e37ed69",
      "bytes": 5657,
      "sha256": "50112679b7ba83e296e1f81506e247e894ef809d89c5f84bad14c68ae98e1a29"
    },
    {
      "path": "src/data/questions/exercise.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "0b35dd2aa91970ac0cbcb7397d279c99f92815c0",
      "bytes": 3844,
      "sha256": "de2abaed855b6c4b53585f5e14518beb51bb06aba45a58fbaf5094ef4d0f7894"
    },
    {
      "path": "src/data/questions/freeTime.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "a65e3a5b96bd75af38e621cf45f921ebd1072e78",
      "bytes": 6875,
      "sha256": "3d84ae5526305b18ae4f38155b1e58923f44679f7cd9ebe6644c607b28130ce2"
    },
    {
      "path": "src/data/questions/health.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "ff58ce5bd178f11921e591b359d0cfc3e8dead09",
      "bytes": 5584,
      "sha256": "4e9da176a3a4dca35a7b120b8b5f03ac80004c1a6e8ecf9369f6ee8487416dac"
    },
    {
      "path": "src/data/questions/home.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "06a25f45f01e4dc2ca6384f588b5dfc5e0b8138a",
      "bytes": 5594,
      "sha256": "3c26fba3ddc24995c3074e76d5d993ccf6de3b4dd27eaf9d0db06502af6f7fa3"
    },
    {
      "path": "src/data/questions/index.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "8df911b6df0a043e38a7c99f649f065e63d8af9f",
      "bytes": 2240,
      "sha256": "2d8b9b22b519fab60b0204778a706ce3ecf83fc1b762c5767dc33b9f6ddd0319"
    },
    {
      "path": "src/data/questions/media.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "d9168c12bed55a8c234776f842490c1f7be1abfc",
      "bytes": 5673,
      "sha256": "6c3adedc5eee751a2d1d2162abe63950ef7c06f447ca83e292077311c28ff804"
    },
    {
      "path": "src/data/questions/movies.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "89c95bb01e106be6c56b5f99cbce56252318fecb",
      "bytes": 5413,
      "sha256": "937a66b20d013e1514e191f113873f72cda84f428f099d3fc164ee928cb60358"
    },
    {
      "path": "src/data/questions/music.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "97e45af4b2d1b73d44d2d29bfad75096cfe5191e",
      "bytes": 4914,
      "sha256": "9093929b2170a3eff0a9c3959b93db77969460211d9583bdc3f531f27272cf7e"
    },
    {
      "path": "src/data/questions/neighborhood.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "cb164f27d0239d5cfda1f4718f2be25dae230e7c",
      "bytes": 7442,
      "sha256": "de07dfc870f069e41b9576b237d9f5f19ec6ae1a867cea3eff9dfa44aba9d02a"
    },
    {
      "path": "src/data/questions/pack.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "9b57c6ba0810e3d572fece96b97f1aec7e1b2ca9",
      "bytes": 1102,
      "sha256": "01f7066bfbcd3651b6d250ea0e452e4be59d3c822da4405226a45a1efd8f09ca"
    },
    {
      "path": "src/data/questions/park.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "debcc0d0c1322c13fb12b0a858419a0db311003c",
      "bytes": 5296,
      "sha256": "0b74004062631f033d1f9182187eca35f5fd28c17f84e6622bb7de8402a199be"
    },
    {
      "path": "src/data/questions/people.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "1c4474aeaac21ec8f51bc3f52f30edbf29e984d1",
      "bytes": 5075,
      "sha256": "5c7a92d85f45a15c23714aa325402e6b7796406204e5372fff81fecfee959767"
    },
    {
      "path": "src/data/questions/publicServices.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "aeb0ba0f5f376b5154c1533354d473a6e060dfc6",
      "bytes": 5538,
      "sha256": "492acc8994c141377ee66fd8301b43390bc7a4f659d905f415f0789dcc609a8b"
    },
    {
      "path": "src/data/questions/reported.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "cd598c13f6da7558f299182988501066c00144d6",
      "bytes": 24731,
      "sha256": "a5a6010e4ec9654e27e0a311aa3a4883bba9fa41b4372e11ddb472831c9dc164"
    },
    {
      "path": "src/data/questions/reportedBatchFive.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "aabe2f83ffda70e66e8b5f8cc851023a679bbd7b",
      "bytes": 715,
      "sha256": "2b74ea9dc490fc7effaa1d398929a40019ae8bbb3fca0502319e42bb2cbd22f1"
    },
    {
      "path": "src/data/questions/reportedBatchFiveActivities.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "849b1384a13ceef903d2e0e6acb76b93e8ec1c49",
      "bytes": 26268,
      "sha256": "d8bb41249122e127209f4e97bda3df8777ea5a5591a96054f471bb81a64a9421"
    },
    {
      "path": "src/data/questions/reportedBatchFiveLife.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "1e5d798d14b0383e45c2c9d5e069477f995e6c77",
      "bytes": 21060,
      "sha256": "babf7c3de3a3cfecbb092e9e89ef117cffa5ce67ab06df0d6c884f5e6b9573f1"
    },
    {
      "path": "src/data/questions/reportedBatchFiveSociety.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "bd5be53e1ebd50353f74754fd6f681d1ec4c3ddd",
      "bytes": 27410,
      "sha256": "8f42c5d5c2c72ef67a3578256c04c6a6f6eeb4c8d2af2ae5a68aee95608c7a2d"
    },
    {
      "path": "src/data/questions/reportedBatchFour.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "71bb29f725720c772e9931ef7cb2aea6e152ad0a",
      "bytes": 736,
      "sha256": "f0be53e43a8efad818fd938631571cbc946312f17c714c41513b057aa91f391a"
    },
    {
      "path": "src/data/questions/reportedBatchFourActivities.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "b0223fcf6da6fab7d8c59e14a8cabceed8129f5d",
      "bytes": 22576,
      "sha256": "5d1345e86fc8887f3603c65def61df1f3a7747bf47979409f069e5683d8df665"
    },
    {
      "path": "src/data/questions/reportedBatchFourLife.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "caaf18ab2781b4fe25a8b395e40abebc29a7ea56",
      "bytes": 22695,
      "sha256": "b0d69f4bc609a87e5f007d72f4c065c3c1c38352740340b1a30043983aef666d"
    },
    {
      "path": "src/data/questions/reportedBatchFourSociety.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "1da734fb4ed1605bba7cd92b0af495681e26ce68",
      "bytes": 38741,
      "sha256": "53941303f09865a6dbbc03fe25b87b5f49b9f1e813e7c37ac9859f07ff3ba3d0"
    },
    {
      "path": "src/data/questions/reportedBatchThree.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "e03f3c280a36711e73892c94bc084385693cbd8a",
      "bytes": 18042,
      "sha256": "7ef2915540ae35001c36ac486bb20a8d0c2f55d14b924cc04a18b9e0736de34b"
    },
    {
      "path": "src/data/questions/reportedBatchTwo.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "16128ab312c08a9dc8459aa9976e4243279662ba",
      "bytes": 30173,
      "sha256": "241b0c1d3966db85e4174c8001d400bb46dfaefc540c5740e74804d2fe700187"
    },
    {
      "path": "src/data/questions/restaurants.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "56e3850070e9c24690277b0891d01dfbf82d2a99",
      "bytes": 5342,
      "sha256": "c5d67c0fef98fe3bcdb4fb6b4703542109f74fc2ca33b6e22c1f1af79dbdeb29"
    },
    {
      "path": "src/data/questions/shopping.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "e129a0abed3803bf612fef613a0d5a8e9de0a114",
      "bytes": 5188,
      "sha256": "5a638bc39d9f1e4f65f06dcf2621efdab887094047599a91e6fc3ee960735b81"
    },
    {
      "path": "src/data/questions/sources.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "12a45a9d61eb48be5d1283c9e9c7dac038983512",
      "bytes": 26945,
      "sha256": "cfba56638bd66ac94d17124ce0689d07b7d995e20ae13eb4cf5484b0f7769589"
    },
    {
      "path": "src/data/questions/sports.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "eadf2a79823405d5c5c52b0bd1a61d9c3e86629c",
      "bytes": 5381,
      "sha256": "e9b7ec0c6892403f074e1eea561689ae34d0ab51d767fc561128ecbc3614b159"
    },
    {
      "path": "src/data/questions/study.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "7e78b0af3803526b75c367696b7df2e6034db42b",
      "bytes": 5139,
      "sha256": "cb82ca463e51a7540722bd4d96c08aa756b21e92222842c4a7c41ccb5cf1cfbc"
    },
    {
      "path": "src/data/questions/technology.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "2543e0dff23135d98a9bd96743740f85cce5f835",
      "bytes": 7101,
      "sha256": "dc217420e47948aaa26797aaf5bfba2ce2e1f2c789072774d5b45dd9cfbf66eb"
    },
    {
      "path": "src/data/questions/transportation.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "d848301d5a92891e7ca52549867ad8ed13f2f1d3",
      "bytes": 5403,
      "sha256": "085ca379a8df564e72b3e2f69b8605ce422ad04368ceabd0b14a5667b239de2d"
    },
    {
      "path": "src/data/questions/travel.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "b55846cc5860305f6ab79dda0601d7781f972b42",
      "bytes": 14246,
      "sha256": "998e301de4d2786c1213b9682a2d866aa86d9a90659ff605f5eb301d974ab2d8"
    },
    {
      "path": "src/data/questions/weather.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "bcd2dfa88b538044e5c5d1fe6961d70d92a3a058",
      "bytes": 2678,
      "sha256": "2d9edd70a313eab9c5007f880f2cd613443f5d24ee083905e7a9b55191fd8ac6"
    },
    {
      "path": "src/data/questions/work.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "a0e29a4d3c5235343d3d1a7c066c32b0a0134171",
      "bytes": 5408,
      "sha256": "53bcdec69d4028106c7ad6f12b85d6f237dbfd75bfc5104e12b5be3ed64f6f17"
    },
    {
      "path": "src/data/recallAnalysisSchema.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "24ae9145a1b1766b87b511313468f8faf13b3328",
      "bytes": 2248,
      "sha256": "431e378e4a0fdaee4e01c8820f34167487fb0b0b517a3af3c6714b69926ec355"
    },
    {
      "path": "src/data/reportedSurveyQuestions.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "7e21560b7b395eb5f8032c5b76af1c38662e6ef2",
      "bytes": 3728,
      "sha256": "217aa0d8d18c398d72e30f19ea107a153be4247674394c327875b04d20642da3"
    },
    {
      "path": "src/data/repository.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "8ed5e19ce6900be401fbd31294716bb032627b00",
      "bytes": 32691,
      "sha256": "80b19fdec69924b5a08c641e0580b9f3f210ece7617d80576d9fcdd8f908ab13"
    },
    {
      "path": "src/data/schema.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "2be40688a02f79f9a6f8e995a8a664cd814261f2",
      "bytes": 6476,
      "sha256": "1c9e9d362a299e590d02b62b70ff4da4ae6087717aa3af5560d4c2eb90c6593e"
    },
    {
      "path": "src/data/scopedLearningRepository.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "91d1646e1cd1c525b5d69687272580c13a47f55d",
      "bytes": 40483,
      "sha256": "7e1f403c4f9173c0c1dddfcb570bb99333595854f244a52cdcc037513e164629"
    },
    {
      "path": "src/data/seedData.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "f2d8d57610059f3ee3eb0b3d4ad50acff374210f",
      "bytes": 2715,
      "sha256": "b5a04cc4f400de4679cf15e75f8cfc467504c6b20859aed1be722a0f52018ddd"
    },
    {
      "path": "src/data/surveyQuestions.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "da1112b2d1c8dc6e78939354b0868255a5df5e82",
      "bytes": 6011,
      "sha256": "7c1bd669a79d763f0d7fdb44a4a9bb2827acaadee4e3261b6d0a00000e5b6cf0"
    },
    {
      "path": "src/data/syncQuestionCatalog.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "868e8ceb27349e137611bc2fdd54c4902bbfeec3",
      "bytes": 2419,
      "sha256": "2d51681bc634e002ecd1555ed9ce96748d394810c1a0f695e98250f94628a093"
    },
    {
      "path": "src/data/topicPreferences.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "f6c68ad5302a27a4975dfa630c68ed38627d7fda",
      "bytes": 2248,
      "sha256": "01d83054b2ec0e5d760fbb69c40f9a51fbf70f80054028c286ed4886776926d0"
    },
    {
      "path": "src/data/topics.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "6087ac3e9b10c8926bbf980b3ad7e6c4c991846e",
      "bytes": 3123,
      "sha256": "023d1eb6af3ac8e764c6ce8b1feec465c1c9599183675e55f5ba94fea790bdfe"
    },
    {
      "path": "src/data/vocabularyStudy.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "3ccb3cb338ed09bb546f5558c2f2911f58cf07f7",
      "bytes": 4918,
      "sha256": "beaefcc100176ef5dc0109570b306b74924110b378c78070b32200b64dd6469d"
    },
    {
      "path": "src/domain/opicSurvey.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "e11b905d6ae41184fa78ab2c47612763733ee326",
      "bytes": 5127,
      "sha256": "ec57eb30bc06af80099b4fe6cde3406e5c644a78a3afe338a1192ea7f4546e43"
    },
    {
      "path": "src/domain/practiceGoal.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "6c48111ccb18e457eb13823aa0b42e894b7a8ca8",
      "bytes": 4540,
      "sha256": "bcab3354fffb387b10cf6bfdf51245ebd9c53ca1713d5d2c4bf580d2f690d9a9"
    },
    {
      "path": "src/domain/practiceRules.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "a9a105977f7d2dfc32ef5c623b3c260b4f758855",
      "bytes": 2913,
      "sha256": "acb4e74f7d630c43f71518975666821a6f5059c4187853db92794ff44392b86f"
    },
    {
      "path": "src/domain/questionCatalog.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "b15388f1ba5a0353364226cbbf44bc27473d8249",
      "bytes": 5028,
      "sha256": "b16a078f5ff93c1ac474433b43825253e18e58ef7f9d1cc89823fc2a316d633b"
    },
    {
      "path": "src/domain/questionDiscovery.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "5c0b50d60c32d4641593e2d5490495b907e87557",
      "bytes": 5031,
      "sha256": "098de69179e36af94913d77f67a96fa7c933fb02d773a897eeeddd3731bab2b6"
    },
    {
      "path": "src/domain/topicPreferences.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "6814d823996fbb8817257c831ae62b47652d42f4",
      "bytes": 3536,
      "sha256": "6a3da0ec6251648df87e89c3ef2a853876aa0dc77f3aed0ed390e79aeb803829"
    },
    {
      "path": "src/domain/types.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "6a7327fdaad6a9fb17e7ac45c41b6eaaf2129913",
      "bytes": 5021,
      "sha256": "1d57b569b16f081d690f191be1eed39542cce7bdc134c6bc261b5f558446eb80"
    },
    {
      "path": "src/features/billing/SubscriptionReceiptList.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "d23cde7a7262cda073ec2904c81d31167050695b",
      "bytes": 1833,
      "sha256": "85eb77cbc6bbaafaf99a66d218340d9b5501dd19ac1ae2ff16e74d224b513486"
    },
    {
      "path": "src/features/billing/SubscriptionSection.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "27271dc5bdf3ce32514f8f2acc48d082f5c04ec5",
      "bytes": 5875,
      "sha256": "d25d38985b95ecbb2c4f2fecc11ab12d761814fd10e66bfce34187563635388c"
    },
    {
      "path": "src/features/billing/SubscriptionTerms.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "7f0c1445b614913364031e9ef89db7f2c74f3272",
      "bytes": 2444,
      "sha256": "95247b510066c111acbdaa2b2bfb5bb8ba9d789c068251a6d347815d12190939"
    },
    {
      "path": "src/features/expressions/ExpressionsScreen.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "ba48da15b39e394d6fe1131af11568e0c2149bb1",
      "bytes": 23652,
      "sha256": "344fbee7cfb843f5530fdfa19476116b208331ce97d5269d3b784dd8d0c9b403"
    },
    {
      "path": "src/features/expressions/VocabularyCard.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "aa63edf9852252569ed797047dfae6f4288af061",
      "bytes": 12207,
      "sha256": "087ef90feb06eec37cb799d5583e5db8ab80d561e96529911372c744870f25c5"
    },
    {
      "path": "src/features/goals/PracticeClassPicker.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "45532103f1051d3bd5de1a4878aa1389a631a3fe",
      "bytes": 11138,
      "sha256": "f806d4a86bc0577c3087f61353ddb3f752afc32491a4370d34c7a664281ea724"
    },
    {
      "path": "src/features/goals/PracticeGoalContext.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "269dfd39793a042776b60e80509d825172d7fde8",
      "bytes": 2074,
      "sha256": "a59be2f434eaf1997d8390f9004f5bd6e7705768dc433d72b4d1baeca0d1da8f"
    },
    {
      "path": "src/features/goals/PracticeGoalLabel.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "0b72bc66ea15bab54622e15a95566038b1d11b82",
      "bytes": 1946,
      "sha256": "644f6e6abf4133f6f3ece742251fbcf5219308dbc579e300f418d3a8213d050a"
    },
    {
      "path": "src/features/home/resolveSpeakingEntry.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "31f2743fcde3eebe379950ef410e2b5816882b4d",
      "bytes": 1075,
      "sha256": "ddfa9415cc360f9266ff451b96eb6a53a035301b1118eef30383e164564565fb"
    },
    {
      "path": "src/features/notes/AiResultSafety.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "dee0a1d7c6d6ca1237e474d9beb0036da8874cf8",
      "bytes": 7159,
      "sha256": "bdb07a7754813c7f0eb91a61f0ebe08140fcee80ddbe4d19f16210c44719b278"
    },
    {
      "path": "src/features/notes/FeedbackContent.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "82b56a27ee907244dcb57a53e1b951a909fd5c31",
      "bytes": 24469,
      "sha256": "0ec6e383179e5b653e5d37978f3c6decc3dd89220e5e9ca6bd15f7a4026bf596"
    },
    {
      "path": "src/features/notes/FeedbackSignal.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "9850b752be1be26d9dcafba66c8fe5f96b1b86db",
      "bytes": 10886,
      "sha256": "c74fde02c96d34dc56cf8bdf5fccd4425a6eaf2442a6a82a5b32ed8f3fcd552b"
    },
    {
      "path": "src/features/notes/FloatingCoachingCard.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "dfdaedf43108830cbc00d4fcaa9604447d947df5",
      "bytes": 5850,
      "sha256": "e80910d25a4dbb5c3075b65396c0135e0a7ddaea5b4d6679705124549f846251"
    },
    {
      "path": "src/features/notes/NoteDetailScreen.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "e2939ec8630917f8c5fd1e2ff7ad6ed932e94c27",
      "bytes": 23430,
      "sha256": "3fd44d66c41eca4b112db5693868149a2fc1cbf3f4a80e60963c26317bd446df"
    },
    {
      "path": "src/features/notes/NotesListScreen.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "426abab431d2db1e21d6383e9ffd1a5c52f23b80",
      "bytes": 19040,
      "sha256": "b1bb74d51c74a185d3feb2f797fa6c70b76ba8c1c2623522f676091ebdf4a101"
    },
    {
      "path": "src/features/notes/PracticeHistory.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "d8802ceb9c5e657b242ad6f51066a59221bd102c",
      "bytes": 9588,
      "sha256": "a8d43dc1cc5d836451b231eb7e4fe54799472b4964f9810e3ff3f251c8535d64"
    },
    {
      "path": "src/features/notes/SavedRecordingFeedback.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "4fa8c671162e7ef5d758e86a45795888e3e9309b",
      "bytes": 4498,
      "sha256": "acd1263455d9dde6ff7a2620751e284d54216e05b6bb5a6cd9f10c5b9e53040d"
    },
    {
      "path": "src/features/notes/StoredSubmissionList.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "4bbf21a91ebaddb0bdf91aeca2e86322d4a1fa96",
      "bytes": 1270,
      "sha256": "7d9157338ee901f871284f8b589ff7702050089b46b3f447d83894e06cc276cd"
    },
    {
      "path": "src/features/notes/TranscriptStage.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "bc1d14c971fd39a1f77be6c15653ff7f61417633",
      "bytes": 7763,
      "sha256": "d6356904a884a0a508fe05d61d2ec21525152330562596a0339b658495b41d8d"
    },
    {
      "path": "src/features/notes/atomicFeedback.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "d165990cd373a5cd1d3e4ba00617d050d2882b4b",
      "bytes": 4783,
      "sha256": "401e9452b77bbacdb466ea684c4c886f328035ee92c985cf2f60082099a24ec6"
    },
    {
      "path": "src/features/notes/feedbackRevealAnchors.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "af6e5b7ad8ff708a2082f2ef90defef7c1a4fb7e",
      "bytes": 2710,
      "sha256": "e6df08e9e2dbd0c0da4078dbeb5d3180c0e53c9d2e97c1d3add24a10d49da679"
    },
    {
      "path": "src/features/notes/feedbackRevealLayout.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "678ce44b7df9496958582545c6b3c852b099bf9f",
      "bytes": 6723,
      "sha256": "bb703054afe9c68c70be6bc08fac3e208cda74176e224589d4b1e26ab5e4c112"
    },
    {
      "path": "src/features/practice/AnswerPractice.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "3257252961d01d6e8958961dd2fc95285f9bc6a6",
      "bytes": 9257,
      "sha256": "3dfe992de282101687854fa024ec1d21dfcab215e8c739625144eba564282b5a"
    },
    {
      "path": "src/features/practice/recallQuestion.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "e65deb225222ccea6a220a7ff6ae821ef54bde2b",
      "bytes": 2033,
      "sha256": "e127b2b9ec945d644798e67cebf896974cbf45c328cdae24b4d93e0eb6df7337"
    },
    {
      "path": "src/features/profile/AccountAgeForm.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "e79b8cfba9ed8b530c1467be8f54e69848531f6c",
      "bytes": 3838,
      "sha256": "2dc87640a39fe7a8d3d4c9e07736cdf5e8949a6e43bf71f452cbcd08a8ade66e"
    },
    {
      "path": "src/features/profile/AccountAgeSettings.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "93b516f68662667dc15a0e4f2afcaeef23c5d660",
      "bytes": 3308,
      "sha256": "14e4b37e013f8bfbdd8c78067de685e0b51f08148c6bffc193e904fbf66db724"
    },
    {
      "path": "src/features/profile/AccountEnrollmentBoundary.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "033be76ebfdd862d0420b5618c420c877561af26",
      "bytes": 5592,
      "sha256": "7136f2a3dc3212f82b706bdd6444476646217a3237cffac8978647186a320df3"
    },
    {
      "path": "src/features/profile/AccountServiceGate.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "39221493690be4a535db1d48f18861590bd0181e",
      "bytes": 1417,
      "sha256": "d05ba8a37172f3d4a76de65d60cba0a0f3eb9985c025ff9420b3433692f23215"
    },
    {
      "path": "src/features/profile/AccountServiceNotice.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "f514ffaeb6bd326efbfe6384c702feacd612f26e",
      "bytes": 2620,
      "sha256": "745ad0fa603cf1872472d39bd4dfef22c1ea918d0e702fcad5f0eb260fbb72a8"
    },
    {
      "path": "src/features/profile/AccountStatusHeader.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "b250f49798f8d5bdc8576fe4d5c8f2ccfeecbe88",
      "bytes": 4768,
      "sha256": "e758b2eff1a1dd4047b292b5bba6de76a940370f549e7defadb4ef9cae3ee757"
    },
    {
      "path": "src/features/profile/AgeEligibility.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "a1f781e18daf1114af398f8d72304e9b1ada37fa",
      "bytes": 3128,
      "sha256": "8bc5c5e247938c158fa7823ac1a832f69f6552db15bb765d2809475e3a96db41"
    },
    {
      "path": "src/features/profile/CreditPackMembershipSection.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "3e119b1f93c5cda1d57b767baafebf4cd9306890",
      "bytes": 15094,
      "sha256": "d98579d2bcf61566523ae6f7e7ea847e341febc31df3ce48e7f76d24c91903b2"
    },
    {
      "path": "src/features/profile/EmailLoginDialog.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "fc8f643630dfc47420c21c9d813d404c852fec69",
      "bytes": 7753,
      "sha256": "fe5d2b1f0aac1efc613a8436f68489ec8f63b9a4514294d0c1934baf2687503d"
    },
    {
      "path": "src/features/profile/LoginProviderDialog.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "2860995c7edf6049df9f50e07fc0d76c43c55631",
      "bytes": 2424,
      "sha256": "646830004c18395fe6704aac70268f7951936b4c4b15b0af112e89b8a8888e72"
    },
    {
      "path": "src/features/profile/LoginStartScreen.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "580cfd7d0b904b7bc1571474bdc69721ea34ede2",
      "bytes": 1023,
      "sha256": "97c6cd9942ee8c52b6c90b91410059741f42794304548a3891053fa4b189c578"
    },
    {
      "path": "src/features/profile/ProfileAccountSection.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "40bd2a9b451cfb158174dd6a765e02cef9225446",
      "bytes": 8347,
      "sha256": "4ae6f52258f1597abd3d91242cc28b2e0cc2fbf3dcde611e5e43bf8df1c07d0b"
    },
    {
      "path": "src/features/profile/ProfileApp.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "562ca6f8cf279fcb5d257df66763eb7436c93a10",
      "bytes": 4105,
      "sha256": "fc5324264a89a21a0039393965b0e0d9781a9649fbd49929408374fd7ff693b4"
    },
    {
      "path": "src/features/profile/ProfileMembershipSection.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "8e16ef2567134d3d35e97b2d0adbab8f0291d76e",
      "bytes": 17848,
      "sha256": "9ed11c9b5ea8d164a1d09e8ab18edf8fbc9df7f6490375a3a4f71c9b9ae7936e"
    },
    {
      "path": "src/features/profile/ProfileScreen.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "e408d76a787bca59d4fdbe6a51a28bec7454d2cf",
      "bytes": 1791,
      "sha256": "1f4b9f64f1f8da05acb1431c82c32086f31bdf84338eb2937f924b61b3f939b9"
    },
    {
      "path": "src/features/profile/ProfileServices.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "cdb15b48852175e4d3b832da32c4018c93b1ae79",
      "bytes": 3039,
      "sha256": "fe482d8786bb2f6f870b4260937d93d62f85e235c4f0fc85f8946a25ff3010a5"
    },
    {
      "path": "src/features/profile/StartupCover.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "158703cbeeb225122936de4b5c737330f8e7cde6",
      "bytes": 4083,
      "sha256": "0fca9a383ecdd2527fa2a2436c76f07df802ebe8e3a3b132fd6da20e39676ebd"
    },
    {
      "path": "src/features/profile/useVisibleAccountStatus.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "d358bbd5428166b2d49f799909842a030f09d3f8",
      "bytes": 1298,
      "sha256": "ad865550bb76d2a767a07f559215bde2c308a47afdc18cbbe07a2eaa314e2bf4"
    },
    {
      "path": "src/features/settings/AccountBackupScreen.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "667d62aca3c7103d97807a54d39acebf69ceff32",
      "bytes": 1112,
      "sha256": "fe21e759faf7aeefae2883a3c7fd5d0d3d713324282a2f516c1a5335e710d43b"
    },
    {
      "path": "src/features/settings/AccountCommerceSection.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "62bc2d6b5f5efbe95c699b0c6d62e630c1161443",
      "bytes": 7858,
      "sha256": "b3b12ae8727ff406f4d43242c9cf559078b9337c2838680d4550b61354066cf6"
    },
    {
      "path": "src/features/settings/AccountDeletionSection.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "7105a1a8fa7c8313f2dbb5af64767039b5928c62",
      "bytes": 6920,
      "sha256": "1604d240b8ce0ffa91d624e41540b08388b633ae0f23a28f09bf271448b1e494"
    },
    {
      "path": "src/features/settings/AccountSection.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "292e36e789894f8947dbfa152767b7fa7a2eea73",
      "bytes": 11760,
      "sha256": "3f86591601a36faea33339ef92de3a241a3eda164b992c1900d25de84e8d4de3"
    },
    {
      "path": "src/features/settings/AdminMonitorSection.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "91bcf628a30f2dada58db2a7e0a40d01a746e2a6",
      "bytes": 7242,
      "sha256": "114129987326aff5cf79200f809fca95ef216796197aea8084ab5f8a639f61b8"
    },
    {
      "path": "src/features/settings/AiDataDisclosure.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "c602f9f38c220c7567e36b3f79d37d3b77bb2dea",
      "bytes": 4816,
      "sha256": "3ec9c9b52ebe5e1fc7bf0dd0a35c1c6e4ab4974dbbd7d8dc6a43e0e1cb4d7632"
    },
    {
      "path": "src/features/settings/AppUpdateBoundary.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "c0b0ae19dae686f9d21bdae85a4fae7d34612d5b",
      "bytes": 1306,
      "sha256": "9e42df13cc9ebe4ff0c27b7c6a72526c525c6b52ceef82958146a6586a6174dd"
    },
    {
      "path": "src/features/settings/AppUpdateSection.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "34c385479aefc532e1cd71e079f90b49d7ecef73",
      "bytes": 4918,
      "sha256": "4456d9ba6671a7fda7c9bbd6ea7fb0d0712e52f9a4e7ad01317ecad604584aa6"
    },
    {
      "path": "src/features/settings/BetaAccessSection.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "4eaaeb971173c31343726da30f0d7be94214620b",
      "bytes": 3590,
      "sha256": "d24df54b8970dd3fc9bc30f5d3f1c69b465ff673d0c8a58a73494ff912e565b7"
    },
    {
      "path": "src/features/settings/BetaParticipationSection.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "7d46a7ffd3eeddfb27b6c1538ee2e096f86aa46d",
      "bytes": 3938,
      "sha256": "643977f60c35ee3149f197271aa855d36120d86abae28683d860e52b3344a45b"
    },
    {
      "path": "src/features/settings/LearningTransferSection.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "3b7fdc8ff1ffd507cb7cd8b756ac3fe3b876263a",
      "bytes": 14279,
      "sha256": "b4274f64fb08e595bef964b342102e7c57949d63bfdacee43a60f7f53811350e"
    },
    {
      "path": "src/features/settings/OfflineLearningMetadataScreen.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "c393a3c17ac2a9954ff52e5b68b3a6156007476b",
      "bytes": 5733,
      "sha256": "17e72c66dce7bdc5ed6ad802d71711781ccd1ec4c29bf8aafd2720f33fc24dbe"
    },
    {
      "path": "src/features/settings/PrivacyPolicyNotice.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "56f85e73429e43ab11eb9e43a354b60737a1df79",
      "bytes": 1236,
      "sha256": "0f8386d1bc75e4b5fee546a3f1e7c2250b4a887461f8517e387abf5bb685be23"
    },
    {
      "path": "src/features/settings/QualityImprovementSection.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "b032304803d429cb41fe56e5c0f21722e021557a",
      "bytes": 4289,
      "sha256": "6ff913c3917c9e5ba4a9b5a1e1e5f6e3a653b4829fb3eb22767f1ade0dac0975"
    },
    {
      "path": "src/features/settings/SettingsMenu.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "2e76793440add18f3ef42d31b6fc340a79b3c160",
      "bytes": 1488,
      "sha256": "ed5aa8f7c86ad0f181760ba00e648243c5834aa0b22587538468b87486f51c12"
    },
    {
      "path": "src/features/settings/SettingsScreen.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "d8ad325d9249179db46ab1c6eda0e46d2d91fb9a",
      "bytes": 9007,
      "sha256": "4b9270871244bc5a3e8db3123dbc9c5a3e7061dede195df96cedf72a78d1a60e"
    },
    {
      "path": "src/features/settings/useBetaActivation.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "6dd71c38b02c1a1f8bd26fa55859d9777d16fd83",
      "bytes": 1764,
      "sha256": "b57a689a6a3dbc8ba2b53867fef21a16edfd9d9edc556531ab4d9cc7fd4308f8"
    },
    {
      "path": "src/features/story/AnswerFlowHint.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "9e0c1a249c787cdbaf833946f4ee8d735d2bf90b",
      "bytes": 5103,
      "sha256": "68f71e713a88673a4763591491478102a6591d748092a1351d1cb20decd42b12"
    },
    {
      "path": "src/features/story/FeedbackBugReport.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "6213b194ecb76e33385afdbc58519031be048a00",
      "bytes": 3346,
      "sha256": "58d9948ff4c5713024e650473f1f2d55c3dc41fe63bc8db04254b8583c18d7a5"
    },
    {
      "path": "src/features/story/InitialStoryScreen.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "cf0285f27c71b5cd451033b4356c7798c1f05c69",
      "bytes": 20300,
      "sha256": "831ca04a381efc4c0994f45250a6acc6d2314cd38430738d5440906da57fc24a"
    },
    {
      "path": "src/features/story/SpeakingFeedbackRevealModal.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "c32d03d6da7c4510c84e9e498053aef7f3d5bf61",
      "bytes": 15096,
      "sha256": "8898a2f396829c057615f6ecb554dc112be81300cf54bb0c78d5f41c5a2f26d7"
    },
    {
      "path": "src/features/story/SubmissionRecoveryPanel.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "358e3f1590462ee02c858496e25164faa33fa881",
      "bytes": 5687,
      "sha256": "781c17a90851982e5f22cc54f0db3a63b729ef9ce584daeb3c87e35d917d68c2"
    },
    {
      "path": "src/features/story/feedbackFailure.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "250ded0ca9c654ceddc132798f8cfb8ccbd773e0",
      "bytes": 2286,
      "sha256": "9acd877f6e145022e7b58c688def6973fd2a5dbb8474492a1470c3fc78d20663"
    },
    {
      "path": "src/features/story/speakingSubmission.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "d4bc8c7df3ddecc91496b9d3afb1e43a5e068d6a",
      "bytes": 602,
      "sha256": "5e00729d0c63fcf1e81be127ef4290269ce757e4fc172a2eb96e325fede1fe03"
    },
    {
      "path": "src/features/story/submissionStatus.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "7ea923ec7d536d4687fc7d89ccc3a354e4791129",
      "bytes": 605,
      "sha256": "33208937f66b797e254dc2e525dae34eae8d937a865c5af0c5988fb2a667f6e5"
    },
    {
      "path": "src/features/survey/SurveyEntry.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "06d188294e74970628853d518bfcfa5eb120379d",
      "bytes": 1363,
      "sha256": "df8ec566933af4cefc38230b4754067cf304fa431e2d40b528b45d4cac688457"
    },
    {
      "path": "src/features/survey/SurveyScreen.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "370b168a261552b3c627a0b7b4f9d87348460c12",
      "bytes": 12741,
      "sha256": "20920caaaa64a1add16e045e77055074c34e507e22714f9815de7dbf8152e60d"
    },
    {
      "path": "src/features/ux/learnerCopy.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "e4a6cf768343692f009f200b56e06a6322875c3f",
      "bytes": 2655,
      "sha256": "e6598e3ae054f170b26bbbd4c3f807f2d34b1cddee660989bc7621d0858dcd9d"
    },
    {
      "path": "src/server/accounts/contracts.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "ca4a2052ce6bb7ffb84f9d9b7e2c846f007093a5",
      "bytes": 1022,
      "sha256": "9d47e37bd3db21abfec3e52a38fc06036fbb38fd095f983300148d1a112ba89b"
    },
    {
      "path": "src/services/aiDataDisclosure.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "5307a0e9c11eadc6e64bf6aa38ad3c5f0b63763a",
      "bytes": 6619,
      "sha256": "5c60e14b7edcfed265f80438f74da6eaade55878a3faa441c0e365a8d0964f27"
    },
    {
      "path": "src/services/aiReportDraft.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "0f42efa1e992a675d501e89e916106db23addd39",
      "bytes": 1206,
      "sha256": "55ec7ef02430fddceeca74fcb4914895f22c50278527fce296786ac031691894"
    },
    {
      "path": "src/services/appUpdateService.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "7637355db6b7c99947fe506981a1a412a2b37f56",
      "bytes": 7112,
      "sha256": "bde5066a263ae6d5c8fad72418a56a2c33008e37c1f7ba66283f9cfd3337bad6"
    },
    {
      "path": "src/services/audioService.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "e8a6b05c7dda864cdb2ea61e9002412129c64278",
      "bytes": 11436,
      "sha256": "21d98df7b32b496f9baa45ec77111d48504fda5831f72ce66b8c4d0c8b022da4"
    },
    {
      "path": "src/services/backupState.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "c630dba25ef212bb014b4a249de3a694354d3372",
      "bytes": 2812,
      "sha256": "37220f94001f02adf349b68eda6258a99218ed1f023b26a1286ad685ef5d1af0"
    },
    {
      "path": "src/services/betaAccessService.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "ecb88b3b086c187b341b3c0a019993651141af10",
      "bytes": 597,
      "sha256": "17774385add9f6a068ae3fc538a6df5d351047f55064c897e4301a3633fe572b"
    },
    {
      "path": "src/services/betaActivationService.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "c12d2c67eddbe81e9d4838dced44a176e6ce2387",
      "bytes": 1843,
      "sha256": "f7ec3d2c81bc7696495aac6c23c76645ec001c63829bbdf7d4f15fe07fff5932"
    },
    {
      "path": "src/services/betaCredentialStore.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "b8dfbd57c22f70a1df33db766dc496ddf0ae9ec5",
      "bytes": 1449,
      "sha256": "6c93000ca9da2010a8761044ca5ab678cad7a8098c8427e2626acfa36fe0d195"
    },
    {
      "path": "src/services/betaParticipationService.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "081bcb8ed8cc9d172a6f4441d2d4614c1298b777",
      "bytes": 4752,
      "sha256": "911c73af10996f674e3f7a08169f3372193997c5cc19e078735c6050f184da63"
    },
    {
      "path": "src/services/feedbackRevealService.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "ac055d64aaae04f160af1fa7394f4a0d01806235",
      "bytes": 5667,
      "sha256": "dc29b4c892c9e4a2014e4d28bdb3b29205d94ed1c2fe6aeac61f50bc76fbfde3"
    },
    {
      "path": "src/services/fileStorage.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "95669787ddc6d79f6801777d19660cf6ab2afd33",
      "bytes": 1285,
      "sha256": "b635c81eba65b526cdf2b3b30856d279afa680a56fb1f38c4f45ee03e76cfd33"
    },
    {
      "path": "src/services/learningPipelineService.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "054e83a7caad9ccb94a89ad3307dc37d79f25c25",
      "bytes": 22039,
      "sha256": "dd6e60d20f298182aee1115ec186bc491c0977e2400b80f1a1786ce3cbc4b3a0"
    },
    {
      "path": "src/services/notePlayback.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "ef9ef8ee667d051d548894e4c490e2b648224e83",
      "bytes": 5300,
      "sha256": "9d0c9aaf46e9c4f1188f475ed2db6829e09c4c57da412c10902f190aa26234c3"
    },
    {
      "path": "src/services/playAccessService.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "2f592a519224256dde3be09f144f8d229cb54219",
      "bytes": 9121,
      "sha256": "cf0fac400711dc6fd6b6278ea1f046e599ffaca913d109d55057def672270625"
    },
    {
      "path": "src/services/qualitySignalService.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "b5805cb7a4dab478038b69d00566acf5ef6e9cc6",
      "bytes": 10324,
      "sha256": "ac190b612df19b7751383f5e6a23e7a1198fe7e4ed1574281bcabac83b015cb3"
    },
    {
      "path": "src/services/questionDiscoveryState.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "db744f0fcbe5f12f483f8219241f6b0d0299df5f",
      "bytes": 4649,
      "sha256": "8afafc27c08648b394dff32b13ffc9eacbcd0cc86aa1e3c602d559a34cef59e6"
    },
    {
      "path": "src/services/questionSpeechService.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "fc179b8a9af511bc5e7254085ecb91087355f53d",
      "bytes": 2069,
      "sha256": "f244c5e9b7479bc5193a22e40a8a8e95665afca51489c23393ba7870a730cfb3"
    },
    {
      "path": "src/services/recallAnalysisService.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "4f8943b3def1f59a6f9d56d56507c8edac6007d1",
      "bytes": 9353,
      "sha256": "63dbb4cc32736a5621599174ac49f80ac36ceb8edd3bc247d4a9736efc10e06b"
    },
    {
      "path": "src/services/recordingDraft.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "eca7493af157e6e0b81a2e58755ed763f39a6917",
      "bytes": 8043,
      "sha256": "5467c8f0b9a5eeb71a9af088fb2683542ea68678407eb7deb4aca444a2a8d800"
    },
    {
      "path": "src/services/speakingAllowanceService.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "2c60dad4c12bb3efb7e25fbb3a7ee7ba4ca71468",
      "bytes": 1761,
      "sha256": "a3c35de8ab2bb364e26b52aac66a996494784af2854382299b19b195103f220c"
    },
    {
      "path": "src/services/submissionJournal.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "1d567a01258cb098d95944912648a7b3809a5b61",
      "bytes": 9376,
      "sha256": "8e4fd653017951977c18c2f77421585ce132076c8e9b5afeee6e333f408251de"
    },
    {
      "path": "src/services/submissionRecoveryService.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "7c87f5de25effb860469f30947eee50ed2226f1a",
      "bytes": 1618,
      "sha256": "ed55d137a76b5351d04aa296c9b759df941b70fba63d402632880d0796f2d52d"
    },
    {
      "path": "src/services/updateRecordingGuard.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "f43b0bebd2a25b70f525c62a02c8944ea20b7f27",
      "bytes": 871,
      "sha256": "5ff7345da732c630100e4a6c59105561bcc6c973d93fdc23f020ea3db5e16b20"
    },
    {
      "path": "src/ui/AudioPlayback.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "53aa2c810ac159d956b5af62b89fbbfda54c4ad7",
      "bytes": 5199,
      "sha256": "1a556b3dc5f91c8a5be32b028242acad0a03ad432d91be1c865a0d162fb0469f"
    },
    {
      "path": "src/ui/QuestionMetadata.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "974c8db9fa8596d65796329e0aeceb582c9268bf",
      "bytes": 2966,
      "sha256": "05ae415a4a2d121ea18c27970d33e7f98007cb90463ad4caf55fdc4eadfce6f6"
    },
    {
      "path": "src/ui/RecorderPanel.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "602dea77ff84f3bdb4a97422e44a669cec60e081",
      "bytes": 13292,
      "sha256": "0eb97b2ab4e015cc2060ba68c6465766f10b4d461f4904b3700745c9d39f51a4"
    },
    {
      "path": "src/ui/primitives.tsx",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "699c478386c900c87d2271a07be0c5e2ef7a3d29",
      "bytes": 7706,
      "sha256": "98f9b49842a35f670ba929a0f3446f24aeb98fb9dd734f93ff734bb049c8f391"
    },
    {
      "path": "src/ui/theme.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "5cd466d01482db4a8d776c7a445e848df2807e5e",
      "bytes": 1462,
      "sha256": "879063b6325bf3ff3c38345d145570f83e0f5baf292044a6d0f62b65677211dd"
    },
    {
      "path": "src/ui/useRecordingDraft.ts",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "3d3ffe047bb9cd193216aff4e3636b91cc46ff07",
      "bytes": 2541,
      "sha256": "f82ffaa67564343c7641cce4bcab1a6130e0f9bfe73c338d2a03d957866d23f8"
    },
    {
      "path": "tsconfig.json",
      "type": "regular-file",
      "gitMode": "100644",
      "gitBlobSha1": "448c9c507681dc12b2fb2c5edeed27f1a5f03652",
      "bytes": 371,
      "sha256": "1a558315af3f08284d857a20552fc92c9b9cc6ce0031d99ba874d094069df32a"
    }
  ]
}
```
