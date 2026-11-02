# TASK-027 결과보고서 — 독립 CI 타당성 문서 검토

- 상태: **REVIEW**. Codex 최종 PASS/REWORK 판정 없음.
- 타당성 판정: **FEASIBLE_CONDITIONAL**. 실제 CI 실행 승인이나 빌드 성공 판정이 아니다.
- 조사일: 2026-11-02, Asia/Seoul.
- 지정 모델·추론: GPT-6 Astra / Ultra.
- 저장소·브랜치: guinevere-dk/just-speak / codex/isolated-learning-transfer.
- 조사 시작/동기화 기준 SHA: `859b9c3e84fd6a8897b5c440f212b876206637fb`.
- 설계 문서 구현 커밋: **`9d3185ab2fb935a3b6e630766cfa022f0ef0759c`**.
- 지시서: [TASK-027](../tasks/TASK-027.md).
- 상세 분석·최소 승인서 초안: [TASK-027-CI-FEASIBILITY](TASK-027-CI-FEASIBILITY.md).

## 결과와 권장안

**GitHub-hosted 표준 Linux ubuntu-24.04의 단일 수동 Debug 시험을 새 승인 후 진행하는 안 하나를 권장한다.** Windows hosted runner, TASK-026 보류, TASK-018 로컬 성공 방식과 가능성·복잡도·보안·자원·비용·승인 범위를 비교했다. 다른 안으로 자동 전환하지 않는다.

TASK-018 성공 source와 조사 기준 source 사이의 주요 앱·Android·lock 입력 diff는 없었다. 이는 Linux 성공 증명이 아니다. 과거 최종 Gradle 성공은8m30s였고 전체 invocation은2회였으므로, cold CI 1회 성공이나 오프라인 성공 근거로 사용하지 않았다. 과거 raw AAB/cache/키를 열거나 재사용하지 않았다.

저장소는 private이고 기본 브랜치는 p1-ai-quality-spike다. workflow_dispatch 등록에는 기본 브랜치의 최소 문서 외 변경 승인과 실행자의 write 권한이 필요하다. 현재 요율의60분 compute 정가 예시는 Linux $0.36/Windows $0.60이지만 실제 plan·잔여 credit·저장량·과금 차단은 UNKNOWN이다. 초안은 **추가 청구$0**, 단일 job60분, Gradle 호출 최대1회, artifact 합100MiB/1일을 제안하며 계정의 실제 조건 확인 전 dispatch를 허용하지 않는다.

## 수행 범위와 파일

1. AGENTS·PROTOCOL·CURRENT·TASK-027과 선행 TASK-017/018/025/026의 필요한 지시·공개 보고, 저장공간 정책을 읽었다. 시작 작업 트리는 깨끗했고 fetch 후 로컬/원격 SHA와 이력이 일치했다.
2. tracked source/lock/wrapper/Gradle guard를 정적으로 검토했다. 공식 GitHub·Gradle·Android·npm·Node 문서와 runner image 목록의 확인 날짜·링크·불확실성을 설계 문서에 기록했다.
3. Node/npm·JDK·SDK/NDK/CMake·RN/Hermes 조건, wrapper checksum, 공개 다운로드 후보 및 공급망·로그·artifact 노출을 분석했다. 기존 Windows 격리 실행기는 사용하지 않았다.
4. 명시적인 **DRAFT / NOT_APPROVED** 승인서에 후속 파일·source SHA·입력 전송·다운로드/라이선스·횟수·예산·Debug 키·artifact·중단 범위를 담았다. 실제 workflow와 CI 입력 JSON은 만들지 않았다.
5. 이번 변경은 다음 세 문서뿐이다.

| 파일 | 변경 |
|---|---|
| [TASK-027-CI-FEASIBILITY.md](TASK-027-CI-FEASIBILITY.md) | 비교·의존성·비용·보안·권장안·최소 승인서 초안 신규 작성 |
| [TASK-027-RESULT.md](TASK-027-RESULT.md) | 조사·실행0회·검증·미해결 보고 신규 작성 |
| [CURRENT.md](../CURRENT.md) | TASK-027 REVIEW 및 보고 링크·구현 SHA 갱신 |

## 이번 실제 실행 횟수

아래 수치는 **TASK-027 이번 작업만**의 횟수이며 과거 TASK-018/026 기록을 덮어쓰지 않는다. 공식 문서 열람과 문서 Git 동기화·커밋·push는 허용된 조사/보고 작업이다.

| 행위 | 횟수 |
|---|---:|
| workflow 파일 생성·수정·활성화 | 0 |
| CI dispatch·재실행·cloud build | 0 |
| 의존성/도구 다운로드·설치 | 0 |
| Windows 제한 child/native 합성 시험 | 0 |
| Gradle·Java·앱 빌드 | 0 |
| C:\b ACL 변경·새 root·앱/캐시 복사 | 0 |
| Debug/Release 키 생성·서명 | 0 |
| artifact·Play·Firebase·운영 업로드/배포 | 0 |
| 과금 활성화·요금제·계정 설정 변경 | 0 |
| 기존 파일 삭제·복구 | 0 |

## 검증과 한계

- `npm run workspace:check`: **PASS**, 정확한 workspace/브랜치,1.1.9(88), release82Ancestor=true. 설계 커밋 이후 재확인했다.
- TASK-018 source와 조사 source의 App.tsx/src/assets/android/index.ts/app.json/package/lock/Babel/Metro/TS/Firebase 공개 helper diff: **없음**.
- lock 정적 집계:876 non-root entries,765 unique 공개 HTTPS tarball URL·SHA512, 누락0. 실제 다운로드/설치 수 또는 실행 안전성을 검증한 결과는 아니다.
- wrapper JAR SHA와 공식 Gradle9.3.1 checksum 일치. ZIP은 다운로드하지 않았으며 공식 ZIP SHA만 기록했다.
- 문서 상대 링크·변경 범위·민감한 사용자 절대경로/자격증명/개인 SID 검사 및 `git diff --check`: 통과. 비용·의존성·보안 관점의 독립 읽기 전용 검토에서 중대한 오류 없음; 정확한 RN engine 범위·manual dispatch 권한·입력 명세 예외를 반영했다.
- 문서 전용 작업이므로 TypeScript/Jest/Expo/Gradle/native 테스트는 실행하지 않았다. 선행 TASK의 테스트 수를 이번 실행 결과로 재사용하지 않았다.

미해결 조건은 공개 입력 allowlist·digest·Git blob 전달 경계, 고정 action SHA/실제 YAML, npm ignore-scripts 설치의 빌드 완결성, fresh Maven graph/전송량, 정확한 image 도구·디스크/메모리, 실제 계정 quota·과금 차단이다. 12/10/2GiB 공간 기준은 새 승인용 제안이며 실측 peak가 아니다. Node/npm 버전 불일치·SDK 누락·입력/비용/공간 불명확 시 자동 설치/우회/재실행하지 않는 조건을 명시했다.

## 저장공간·중단 경계

새 빌드/cache/fixture/임시 작업공간을 만들지 않았다. 변경된 세 문서 metadata만 확인했으며 전체 workspace 재귀 스캔·전수 해시·정리를 하지 않았다. 공식 coordination 보고서는 C등급 보존 대상이다. 기존 TASK-017 APK/raw log, TASK-018 AAB/raw log/Debug 키 및 TASK-026 fixture/cache 증거는 접근·변경·삭제하지 않았다. 이번 삭제 bytes=0, 확보 공간=0이며 볼륨 여유 변화는 측정하지 않았다.

설계 문서 커밋과 이 RESULT/CURRENT 커밋을 분리한다. 일반 push 후 원격 SHA 대조는 최종 응답에 기록하고 REVIEW에서 중단한다. TASK-026은 **BLOCKED/HOLD**, PASS 아님. 새 Windows 시험·CI 실행·TASK-028 시작은 허용되지 않는다.

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH.**
