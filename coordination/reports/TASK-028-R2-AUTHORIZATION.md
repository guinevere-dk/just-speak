# TASK-028 R2 — 사용자 추가 승인: 최소 CMake 수정 + Linux CI 추가 1회

- 기록일: **2026-11-02 KST**
- **OWNER_APPROVED_TASK028_R2_CONDITIONAL_SINGLE_DISPATCH**
- 사용자 명시 승인: “TASK-028 R2를 승인한다. 기존 workflow 한 파일의 CMake 검사·run_number 2·새 비용 증거와 커밋 바인딩만 최소 수정하고, 추가 청구 $0와 기존 보안 조건을 확인한 뒤 Linux 수동 CI 추가 최대 1회를 실행해. 실패 시 재시도 없이 중단해.”
- R1 GitHub Actions run 41445402317은 이미 1회 소진됐다. 이번은 **별도 R2 수동 CI dispatch 최대 1회**, R1 rerun/세 번째 CI/자동 retry를 허용하지 않는다.
- 선행 검토: [CMake draft](TASK-028-CMAKE-DRAFT.md), [regression](TASK-028-CMAKE-REGRESSION.py), [TASK-028 RESULT](TASK-028-RESULT.md), 검토 원격 SHA b93df25b903e7885e44063382925377b4cd15963. 정상1/부정20=21 합성 테스트 PASS이며 실물 Debug 빌드 성공이 아니다.
- 이전 두 사용자 승인서 [TASK-028-AUTHORIZATION](TASK-028-AUTHORIZATION.md), [TASK-028-NETWORK-RISK-AUTHORIZATION](TASK-028-NETWORK-RISK-AUTHORIZATION.md)는 보존. R2도 승인된 공개 HTTPS 의존성·residual egress risk를 수용하되 NETWORK_EGRESS_ENFORCEMENT_NOT_IMPLEMENTED를 사실대로 표시한다.

## 정확히 승인하는 기본 브랜치 변경

1. 기본 브랜치 **p1-ai-quality-spike**의 **기존 .github/workflows/task028-debug-aab.yml 한 파일만** 변경. 예상 원격 기준 HEAD f09490205aeaff90438b8f08040acb50096432f7. 이 SHA가 달라졌으면 무조건 수정하지 말고 변동을 보고하고 STOP. 전체 브랜치 병합·다른 Git 파일·앱/lock/기존 CI-INPUTS 수정 금지.
2. 허용 diff는 (a) 실제 R1 CMake stdout 전체100bytes SHA256 90cd757f403ff8f205a0b6a5c35cb226381cfdf7aedd87b2ca34df02bb51ef99 및 정확한 3.22.1-g37088a8 첫 줄, stderr empty, exit0, metadata revision/path 체크; (b) 파생 driver/chunk YAML SHA 수정; (c) github.run_number == 2 및 run_attempt == 1; (d) **현재 다시 실측한** GitHub Actions 추가 청구$0 billing evidence SHA·timestamp; (e) 정확한 새 등록 부모를 요구하는 TASK028_REVIEWED_BASE_SHA만. 임의 guard 제거·StartsWith 문자열 완화 금지.
3. 원 R1 YAML SHA256 d950726b6c493b53d7564baa4913eaa8f08b116612f940d77bb43b3a7e6c2714, CMake ignored 초안 SHA256 46bda29d4b78f4ef20c783c3372ea27bec27de22cbae483b315fb833de85bd23와 공개 보고의 diff SHA256 97b3de080ae2ffa08dda0612e71adf1161254010333a5ec5e78d8e662700f503를 대조해 실제 등록될 새 workflow를 조립한다. 반드시 YAML/Python driver AST/파생 해시/보안 단위 검증·CMake21개 회귀 검증 재수행.
4. 기존 승인 공개 INPUTS SHA256 4c694d2697d437e0e7b93a00d1cab0823578280824bdf4a6ed48749f3de4fceb (**344 paths / 343 Git blobs**) 변경 금지. CI 고정 앱 소스 SHA 859b9c3e84fd6a8897b5c440f212b876206637fb, lock CRLF SHA256 5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997도 불변.

## 두 번째 CI dispatch GO 조건

1. GitHub Actions run 목록을 read-only 확인하여 기존 R1 run #1/attempt1 한 번만 있고 새로운 run의 기대 번호가 #2임을 독립 확인. unexpected runs, workflow 설정 변경, branch drift, 자동 실행·다른 트리거 발견 시 STOP. workflow_dispatch 수동만, ubuntu-24.04 표준 x64, **단일 job 최대60분**, Gradle :app:bundleDebug **최대 1회**. matrix·기존 R1 rerun·R2 rerun·OS/size fallback·추가 dispatch 금지.
2. **직전 실제 계정에서** compute 포함 credit/사용액, Actions·Packages 스토리지 공유량, 초과 사용 **Usage blocked**·계정 Actions/Packages 예산을 읽기 전용으로 재확인. 사용자 **추가 청구 $0** 조건을 증명할 수 없으면 **NO_DISPATCH**. R1의 비용 SHA/시각을 새 증거로 쓰지 말 것; 결제/예산·요금제 변경 불허.
3. 기존 보안 동일: contents:read, 비밀 없는 고정 Git blob 최소 전송, build child에 repo 토큰/PAT/OIDC/개인/Firebase/Play 키 미제공, 공식 action full SHA pin, 공개 HTTPS/npm lock SRI/Gradle9.3.1 ZIP SHA, 공개 Maven/SDK NDK27.1/CMake3.22.1만 허용. 잔여 egress 위험은 수용됐으나 방화벽이 구현된 것은 아니다.
4. runner Node/npm·JDK17/21·SDK·메모리·디스크 전제 및 기존 초기 free12GiB/진행 free2GiB/증가10GiB 상한 유지. network/비밀/도구·과금 예외는 절대 임의 완화하지 않는다.
5. 성공 시 새 disposable Android Debug 키 최대1개와 **Debug AAB**만: package com.justspeak.app/1.1.9(88), debuggable, Hermes/ARM64·서명 인증서/sha·bytes 실측 검증. Release 서명/Play 업로드/실결제·운영·실기기 금지. 정제 private artifact 최대100MiB/보존1일/업로드 최대1회.
6. R2가 실패하거나 사전검사 NO_GO라면 **자동 재시도 없이 STOP**. CI R1과 R2 횟수를 각각 기록. workflow 등록 SHA·실제 R2 run/job URL·결과·billing 새 근거·Debug key/AAB/Gradle/업로드 수를 [TASK-028 RESULT](TASK-028-RESULT.md)의 별도 후속 이력에 보존하고 CURRENT REVIEW로 push, 원격 SHA 확인 후 중단. TASK-029 발행 금지.

## 변하지 않는 범위

- TASK-026 BLOCKED/HOLD 유지, Windows native 시험/C:\b ACL·로컬 후보·캐시 복사 금지. 이전 보존 파일 삭제·강제 rebase/reset/clean/force push 금지.
- **SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH**.
