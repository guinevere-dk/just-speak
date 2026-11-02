# TASK-028 R2 최소 workflow 변경 및 실행 전 검증

2026-11-03 KST. 요청 모델 GPT-6 Astra / Ultra; 확인 가능한 실제 모델 GPT-6 Astra. 최신 지시 커밋 `b7e30ae56af609654fdf7f9bb3b9d3771d7716f5`의 REWORK 및 [R2 승인](TASK-028-R2-AUTHORIZATION.md)을 적용했다. 기존 R1 및 CMake 초안 기록은 보존한다.

## 등록 범위와 재구성

기본 브랜치 `p1-ai-quality-spike`에서 **기존 `.github/workflows/task028-debug-aab.yml` 한 파일만** 수정했다. 등록 커밋 **`70d25af9c569f5d7f52d8dd9f64a16d196e339d2`**, 단일 부모 **`f09490205aeaff90438b8f08040acb50096432f7`**, tree `fdf4435ebb43f0b703793c74ba77c6f55e60da08`. GitHub Git Data API로 기존 tree에 파일 하나만 지정했고 parent·변경 파일1개·blob을 확인한 뒤 expected SHA를 사용해 일반 fast-forward 등록했다. force=false. 원격 등록 파일은 로컬 최종 후보와 base64 디코딩 기준 정확히 같은 bytes이며 INPUTS Git blob도 불변이다.

[재구성·검증 소스](TASK-028-R2-VALIDATE.py)는 보존 R1 YAML과 [검토된 문자 그대로의 diff](TASK-028-CMAKE-DRAFT.md)에서 CMake 초안을 재구성한다. 원본·patch·중간 초안 SHA를 모두 확인했다. 그 뒤 아래 승인된 변경만 적용하며 역치환 시 기존 CMake 초안과 바이트 동일함을 검사한다.

1. CMake stdout 전체100bytes SHA `90cd757f403ff8f205a0b6a5c35cb226381cfdf7aedd87b2ca34df02bb51ef99`와 정확한 `cmake version 3.22.1-g37088a8` 첫 줄, 빈 stderr, 비링크·정확한 경로. 기존 metadata revision/exit0/재실행 차단 유지.
2. YAML job 조건과 **driver 내부 prepare 조건 모두** run_number2로 변경, attempt1 유지.
3. 새 [계정 비용 증거](TASK-028-R2-PREFLIGHT.json)의 SHA·확인 시각, 등록 부모 f094902 고정.
4. 변경된 driver에 따라 prefix2개와 full driver SHA 사용처3개를 재계산. 그 외 동작·source·INPUTS·lock·서명 정책은 동일.

| 바인딩 | 실제 값 |
|---|---|
| R1 YAML SHA256 | d950726b6c493b53d7564baa4913eaa8f08b116612f940d77bb43b3a7e6c2714 |
| 검토 CMake patch SHA256 | 97b3de080ae2ffa08dda0612e71adf1161254010333a5ec5e78d8e662700f503 |
| 재구성 CMake 초안 SHA256 | 46bda29d4b78f4ef20c783c3372ea27bec27de22cbae483b315fb833de85bd23 |
| 최종 YAML / bytes | 14bc9a1b18d14eb0db68c275d41a84af87aea18ae15c0b7f37719f78b624cbf1 / 58,867 |
| 최종 Git blob | bdb868615d963f3d3e3d3084561571c9bd1259e5 |
| driver / bytes | 4b88fc33c07ec379a1465a16635787e6279a1af470230881809eea10d7eefa98 / 46,262 |
| chunk1 prefix | 0a9414989e64099fcbcfd90f63e589b9c22fe36fce42de2986bdfa82821a6ee3 |
| chunk1+2 prefix | 4a4bc3ad3ba95d7e3505ff26bb5f08038a8e89c1dd3af9157673071626db9c69 |
| 전체 R2 patch SHA256 | 8d760ecd93b369a2b7532fc1087b36ea107edd529d6c1d5b163760f1a0c08ba9 |
| billing evidence SHA256 | c5491bd3ce6b9940a90bd8ce56971ca34fe8c4590a69845b5bf71e061f5976da |
| billing checked UTC | 2026-11-02T22:25:21Z |

## 검증과 한계

`python coordination/reports/TASK-028-R2-VALIDATE.py` 통과. 기존 21개 case 정의를 그대로 사용하고 입력 경로·예상 YAML SHA만 최종 R2 후보에 맞춰 메모리에서 바꿨다. 정상1/부정20 **21통과·실패0**. driver 내부 실행 번호 비교식도 AST에서 추출해 2만 허용하고 1/3/02/빈값을 거부하는 **5개 통과**. YAML, authored Python5개 및 조립 driver AST·해시·각 run21,000자 제한 통과. 결과는 [VALIDATION](TASK-028-R2-VALIDATION.json)에 보존한다. 전체 driver/main/native 프로세스·실제 CMake·빌드는 이 로컬 합성 검증에서 실행하지 않았다.

독립 보안 검토자가 전체 driver, 최종 diff와 실제 실행 전 prefix/full SHA guard를 읽기 전용 검토했다. 승인 외 변경과 추가 확정 차단 사유 없음. 이 검토는 모든 동적 환경에서의 성공을 보증하지 않는다. 기존 보존 R1 YAML/INPUTS와 로컬 PyYAML이 필요하며 검증기는 새 evidence 경로만 exclusive write하므로 기존 경로가 있으면 재실행/덮어쓰기하지 않는다.

- manual workflow_dispatch만, run2/attempt1, 단일 ubuntu-24.04 표준 job·60분, contents:read, matrix/reusable workflow/cache/checkout action 없음.
- 공개 입력344경로/343blob 및 source `859b9c3e84fd6a8897b5c440f212b876206637fb` 불변. INPUTS SHA `4c694d2697d437e0e7b93a00d1cab0823578280824bdf4a6ed48749f3de4fceb`, Git blob `7417a335b95b56752fdb8205b943e5ab6a1a1455`; 원격·로컬 원본 Git blob 일치. lock raw/CRLF pin 불변.
- source token은 prepare 단계에서만 사용, build child와 분리. secrets/vars/PAT/OIDC 참조 및 알려진 자격증명/개인 로컬 경로 패턴 없음. 패턴 검사는 완전한 비밀 부재 증명으로 확대하지 않는다.
- 공식 upload-artifact action full SHA 고정, 공개 HTTPS/npm lock SRI/Gradle ZIP pin/SDK NDK27.1.12297006·CMake3.22.1만, 기존 JDK/Node/npm·디스크 초기12GiB/진행2GiB/증가10GiB 가드 유지.
- Debug key 최대1개·Gradle bundleDebug 최대1회·artifact100MiB/보존1일/업로드1회, Debug manifest/Hermes/ARM64/certificate 검증 유지. Play·Release·Firebase·운영 비밀 금지.
- **NETWORK_EGRESS_ENFORCEMENT_NOT_IMPLEMENTED**. 기존 승인 HTTPS 리디렉션 및 잔여 통신 위험을 수용하며 방화벽 구현으로 주장하지 않는다.
- 실제 계정 Free 포함 compute $0.02/$12, Actions storage0/0.5GB, Packages storage0/0.5GB·transfer0/1GB. Actions·Packages billable$0, 계정 예산 각각$0/Usage blocked. 60분 단가 추산 대신 실제 계정 증거로 확인했고 설정은 변경하지 않았다. 화면 저장량은 반올림될 수 있다.
- GitHub default token READ·외부 workflow 접근 OFF·Webhooks0, 기존 Render 서비스2개 autoDeploy/previews OFF·다른 source branch 재확인. 이전 승인된 workspace 기록과 일치하는 연결 metadata만 조회했으며 서버/설정/비밀/로그/DB를 조작하지 않았다.

등록 직전 R1 run1/attempt1 한 건, 원격 default f094902를 확인했다. 등록 후 원격 exact bytes와 INPUTS 불변을 재검증했다. 실제 dispatch 직전 비용과 기존 run 수를 다시 읽었고 [별도 직전 기록](TASK-028-R2-PREDISPATCH.json)에 남긴다. 실행 결과는 [TASK-028-RESULT](TASK-028-RESULT.md)의 후속 R2 절에 기록한다.

TASK-026 BLOCKED/HOLD, TASK-029 미시작. 앱 소스 변경이 없어 TypeScript/Jest/Expo 진단은 수행하지 않았다. workspace:check 및 diff 검사 통과. 로컬 설치·빌드·삭제0; 기존 보호 증거는 보존한다.
