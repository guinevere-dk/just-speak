# TASK-028 — CMake 검사 수정 초안·오프라인 회귀검증

2026-11-02 / GPT-6.1 Sol. 요청 추론 수준 High. 상태: 검토용 초안, R2_OWNER_APPROVAL_REQUIRED / NO_DISPATCH.

## 근거와 범위

최신 지시 commit `cfdb1a9459622f2e56c6255ddfa37c5eadc4c1dc`으로 clean fetch/ff-only 동기화했다. 기본 branch `p1-ai-quality-spike` HEAD는 `f09490205aeaff90438b8f08040acb50096432f7`, 등록 workflow blob은 `5f286e4ae82210eed9e1d139ea1866eb58788042`로 확인했다. 읽기 전용 GitHub 조회로 등록 객체를 확인했고 로컬 R1 원문 SHA256도 대조했다. 기본 branch 수정·CI dispatch·의존성 다운로드·도구 설치는0이다.

기존 승인서2개(AUTHORIZATION/NETWORK-RISK-AUTHORIZATION) 및 R1 증거를 확인했다. 지시서의 '3개 승인서' 표현과 달리 현재 TASK-028 승인 파일은 이2개만 존재하며 R2 추가 승인은 없다. 새 실행 권한을 추정하지 않았다.

기존 R1의 정확한 stdout SHA256은 `90cd757f403ff8f205a0b6a5c35cb226381cfdf7aedd87b2ca34df02bb51ef99`다. 아래 UTF-8/LF 재구성은 마지막 LF까지 **100bytes**, 같은 SHA다. runner 원문 복구가 아니라 기존 저장 해시와 재구성 바이트의 대조다.

```text
cmake version 3.22.1-g37088a8

CMake suite maintained and supported by Kitware (kitware.com/cmake).
```

기존 첫 줄 equality는 이 접미사를 거부했다. R1의 실제 CMake exit0 및 stderr empty SHA도 기존 JSON에서 확인했다. 이전 RESULT의 당시 UNKNOWN 기록은 수정하지 않고 이번 추가 분석으로 갱신한다. 실제 Gradle/AAB 성공 여부는 여전히 미검증이다.

## 최소 수정과 보존 경계

ignored 로컬 초안 `artifacts/task-028-cmake-draft/task028-debug-aab.yml`만 만들었다. stdout 전체 SHA와 정확한 첫 줄을 함께 확인하고 stderr가 비어 있는지 검사한다. 기존 SDK metadata revision3.22.1/파일 존재 및 실제 run helper의 exit0·재시도 차단 검사는 유지한다. 지정 경로 존재·비심볼릭 링크·정규 해석 경로 동일성을 추가 검사한다.

driver literal 변경에 따른 chunk1+2 prefix 해시1곳과 전체 driver 해시3곳만 기계적으로 갱신했다. 역치환으로 **CMake 블록 및 파생 해시4곳 외 전체 YAML이 R1과 바이트 동일**함을 검증했다. source/344경로·343blob/INPUTS/lock, secrets/token, HTTPS·네트워크 위험 수용 및 통제 미구현, disk/billing/Gradle guard는 동일하다. run_number1·기존 부모·과거 billing pin도 유지한 초안이며 현재 실행 가능한 R2 workflow가 아니다.

- R1 YAML SHA256: `d950726b6c493b53d7564baa4913eaa8f08b116612f940d77bb43b3a7e6c2714`
- 초안 YAML SHA256: `46bda29d4b78f4ef20c783c3372ea27bec27de22cbae483b315fb833de85bd23`
- 초안 driver SHA256: `b094773df250fcee3d6f23dc1a168d812713c8671e04c2366112db4b80c25be8`
- chunk1+2 SHA256: `d739da671708a83d5170cf2533024868ce909a304ecb9ea89c83048d6c99d11b`
- 아래 diff UTF-8/LF SHA256: `97b3de080ae2ffa08dda0612e71adf1161254010333a5ec5e78d8e662700f503`

```diff
--- a/.github/workflows/task028-debug-aab.yml
+++ b/.github/workflows/task028-debug-aab.yml
@@ -568 +568,5 @@
-              require(run('cmake-version', [str(cmake), '--version'], env=child_env).decode().splitlines()[0] == 'cmake version 3.22.1',
+              require(not cmake.is_symlink() and cmake.resolve() == sdk.resolve() / 'cmake/3.22.1/bin/cmake',
+                      'CMAKE_PATH_DRIFT')
+              cmake_stdout = run('cmake-version', [str(cmake), '--version'], env=child_env)
+              require(digest(cmake_stdout) == '90cd757f403ff8f205a0b6a5c35cb226381cfdf7aedd87b2ca34df02bb51ef99'
+                      and cmake_stdout.split(b'\n', 1)[0] == b'cmake version 3.22.1-g37088a8',
@@ -569,0 +574 @@
+              require((root / 'logs/cmake-version.stderr').read_bytes() == b'', 'CMAKE_STDERR_UNEXPECTED')
@@ -597 +602 @@
-          if not driver.is_file() or driver.is_symlink() or hashlib.sha256(driver.read_bytes()).hexdigest() != '415d5cc564620336f7c6e8f8369870241a98425c3af9717026cc09e21112aeb7':
+          if not driver.is_file() or driver.is_symlink() or hashlib.sha256(driver.read_bytes()).hexdigest() != 'd739da671708a83d5170cf2533024868ce909a304ecb9ea89c83048d6c99d11b':
@@ -819 +824 @@
-          if hashlib.sha256(data).hexdigest() != '590349f3bcceeeb24cc444cdff609fd31aab91049f5c00953d5de9de3aa226b3':
+          if hashlib.sha256(data).hexdigest() != 'b094773df250fcee3d6f23dc1a168d812713c8671e04c2366112db4b80c25be8':
@@ -832 +837 @@
-          if not driver.is_file() or driver.is_symlink() or hashlib.sha256(driver.read_bytes()).hexdigest() != '590349f3bcceeeb24cc444cdff609fd31aab91049f5c00953d5de9de3aa226b3':
+          if not driver.is_file() or driver.is_symlink() or hashlib.sha256(driver.read_bytes()).hexdigest() != 'b094773df250fcee3d6f23dc1a168d812713c8671e04c2366112db4b80c25be8':
@@ -843 +848 @@
-          if not driver.is_file() or driver.is_symlink() or hashlib.sha256(driver.read_bytes()).hexdigest() != '590349f3bcceeeb24cc444cdff609fd31aab91049f5c00953d5de9de3aa226b3':
+          if not driver.is_file() or driver.is_symlink() or hashlib.sha256(driver.read_bytes()).hexdigest() != 'b094773df250fcee3d6f23dc1a168d812713c8671e04c2366112db4b80c25be8':
```

## 검증

실행 명령: `python coordination/reports/TASK-028-CMAKE-REGRESSION.py` — **21통과/0실패(정상1, 부정20)**. 기존 PyYAML만 사용했고 설치는 없다.

검증기는 초안 YAML에서 literal driver를 조립·AST 파싱하고 **실제 run helper와 실제 metadata/CMake 검사 AST만 추출**한다. 파일·심볼릭 링크·subprocess는 메모리 모델로 대체했다. 전체 driver/main/build 실행, 실제 native 프로세스·SDK/CMake/Gradle 호출은0이다. exit1 시험도 실제 run helper를 mock Popen으로 실행해 거부 경로를 확인했다.

| 범위 | 기대 및 결과 |
|---|---|
| 기존 해시와 동일한100bytes, exit0, stderr empty, revision3.22.1 | 허용 |
| 3.22.2 / 3.22.10 / 3.23.1 / 다른 suffix / 접미사 없는3.22.1 | 거부5개 |
| 추가 출력 / 마지막 LF 제거 / CRLF / 손상 byte / invalid UTF-8 / 빈 stdout | 거부6개 |
| stderr / exit1 | 거부2개 |
| metadata revision3.22.2 / 3.22.10 / package.xml 없음 | 거부3개 |
| 해석 경로 외부 / symlink / binary 없음 / 기존 실행 log | 거부4개 |

Python run5개 AST/조립 driver AST와 SHA 확인 통과. run 길이16,256/16,782/14,609/422/420자로 모두21,000자 미만이다. 실제 작성 Bash0개로 Bash parser 해당 없음. workspace 검사·문서 링크·diff·민감정보 검사도 수행한다. 앱 코드가 없어 TypeScript/Jest/Expo 진단은 수행하지 않는다. 메모리 모델은 실제 Linux 파일시스템/동적 실행 검증을 대체하지 않는다.

## 후속 승인 후에만 검토할 계획

등록 부모 후보는 현재 기본 HEAD `f09490205aeaff90438b8f08040acb50096432f7`지만 등록 직전 다시 확인해야 한다. R2 명시 승인 후 기존 workflow 한 파일에만 이 CMake diff, run_number2/attempt1, 새 비용 증거 SHA/실행 직전$0 재확인, 새 검토 부모 바인딩을 검토한다. 과거 billing 증거를 재사용해 GO로 간주하지 않는다. 기존 source/INPUTS/HTTPS 위험·비밀 경계는 유지하며 권장 Astra/Ultra 보안 검토 및 별도 승인 없이는 등록·실행하지 않는다.

이번 신규 실제 CI/source 전송/설치/의존성 다운로드/Gradle/Debug key/ACL/기존 파일 삭제는 전부0이다. R1 CI1회 소진·Gradle0/키0/AAB0 기록 유지. 추가 실행 승인을 요청하거나 대기하며 작업을 계속하지 않고 보고 후 중단한다. TASK-026 BLOCKED/HOLD, TASK-029 미시작, SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH.

## 저장공간

기존 초안/R1 artifact·logs·보호 입력을 보존했다. 신규 로컬 초안 생성 목록의 metadata만 확인했고 대규모 스캔/전수 해시/삭제/확보는0이다. 아래는 이번 새 ignored 파일만의 크기이며 기존 공간과 혼합하지 않는다. 공식 보고서·회귀검증 소스와 초안은 C등급 검토 증거로 보존한다.

```json
[
  {
    "path": "artifacts/task-028-cmake-draft/cmake-only.patch",
    "bytes": 2211,
    "sha256": "97b3de080ae2ffa08dda0612e71adf1161254010333a5ec5e78d8e662700f503"
  },
  {
    "path": "artifacts/task-028-cmake-draft/prepare_draft.py",
    "bytes": 3184,
    "sha256": "d4125af96c57838f3f92401376e006811f8d391cc339e2ab0e020a3c1af49610"
  },
  {
    "path": "artifacts/task-028-cmake-draft/task028-debug-aab.yml",
    "bytes": 58867,
    "sha256": "46bda29d4b78f4ef20c783c3372ea27bec27de22cbae483b315fb833de85bd23"
  }
]
```
