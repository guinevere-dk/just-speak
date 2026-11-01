# STORAGE-AUDIT / REVIEW — 2026-11-01

사용자 직접 지시의 첫 조사 및 지속 정책 수립 결과. **기존 파일 삭제 0, 확보 0 bytes. 최초 정리안 승인 전 중단한다.** TASK-026 REVIEW 및 출시 차단 조건은 유지하며 다음 개발 TASK를 시작하지 않았다. 이 문서는 로컬 REVIEW 자료이며 원격 커밋·푸시 완료를 주장하지 않는다.

## 측정 기준

- 기준 폴더: `<WORKSPACE>`, branch `codex/isolated-learning-transfer`, 시작 HEAD `b745b959f0fe51d174671b3647c0c392c3f00461`. 시작 Git 상태 clean.
- `npm run workspace:check` 통과: 1.1.9(88), release82 ancestor=true.
- 실측: **2026-11-01 19:19:12~19:20:22 KST**. 원시 metadata (`STORAGE-AUDIT-20261101-METADATA.json`, 로컬 전용·Git 제외), [측정 스크립트](../../scripts/storageAudit.cjs).
- 아래는 **논리 파일 크기**다. 1GiB=1,073,741,824bytes. sparse AVD·하드링크·압축·allocation 때문에 실제 디스크 점유/삭제 후 여유와 다를 수 있다. 총량은 비중첩 원본 root + opbuild root만 합산했다. 부모/자식 행을 재합산하지 않는다.
- 313,894개 파일 metadata, 읽기 오류 0. 링크/정션 145개를 순회하지 않았고 hardlink 152개는 경로별 논리 크기에 포함했다. 외부 링크 대상은 조사하지 않았다. 사용자 데이터/키/Firebase/DB의 **내용은 열지 않았고**, 새 전체 해시도 수행하지 않았다. 실시간 순차 스캔이며 원자 스냅샷은 아니다.
- 원시 JSON·본 보고서 등 이번 조사 산출물은 측정 종료 뒤 생성됐으므로 아래 기준 총량에 포함되지 않는다. 나중에 소량의 문서 증가가 발생해도 측정을 반복하지 않는다.
- 별도 C: 볼륨 관찰: Used 460,427,309,056 / Free 49,967,054,848bytes. 프로젝트 총량과 별개이며 프로젝트 밖 OS/앱 데이터가 포함된다.

## 전체 및 격리 공간

| 대상 | bytes | 현재 용량 | 파일 수 |
|---|---:|---:|---:|
| <WORKSPACE> | 35,292,791,108 | 32.869GiB | 174,927 |
| <OPBUILD> | 11,024,473,168 | 10.267GiB | 138,967 |
| **비중첩 합계** | **46,317,264,276** | **43.136GiB** | **313,894** |
| <OPBUILD>\myopic-297568d6 — TASK-017 | 5,423,503,089 | 5.051GiB | 69,039 |
| <OPBUILD>\myopic-e091cb37 — TASK-018 | 5,600,970,079 | 5.216GiB | 69,928 |

직전 동일 범위의 신뢰할 실측 기준이 없어 **이전 TASK 대비 증가량은 계산 불가**다. WORKSPACE의 중앙 정리 전달값 약25.71GiB는 범위/시점이 달라 비교하지 않는다. TASK-018 단일 root는 기존 보고 5,600,970,079bytes와 현재 metadata 총량이 같다. 이것을 전체 내용의 불변 검증으로 보지 않는다.

## 용량 상위 20개 디렉터리

공개본은 로컬 절대 경로 대신 <WORKSPACE>/<OPBUILD> 별칭을 사용한다. 원시 JSON에는 파일 수도 있다. 부모/자식이 중첩된 **디렉터리 순위**이며 합산 금지.

| 순위 | 실제 경로 | bytes | GiB |
|---:|---|---:|---:|
| 1 | <WORKSPACE>\.local-beta | 18,655,319,273 | 17.374 |
| 2 | <WORKSPACE>\artifacts | 8,883,759,128 | 8.274 |
| 3 | <WORKSPACE>\.local-beta\ux07b | 5,666,916,638 | 5.278 |
| 4 | <WORKSPACE>\.local-beta\ui-audit | 5,621,543,562 | 5.235 |
| 5 | <OPBUILD>\myopic-e091cb37 | 5,600,970,079 | 5.216 |
| 6 | <OPBUILD>\myopic-297568d6 | 5,423,503,089 | 5.051 |
| 7 | <WORKSPACE>\.local-beta\ui-audit\avd | 5,060,703,451 | 4.713 |
| 8 | <WORKSPACE>\.local-beta\ui-audit\avd\JustSpeakUiQa.avd | 5,060,703,318 | 4.713 |
| 9 | <WORKSPACE>\.local-beta\ux07b\avd | 4,947,325,940 | 4.608 |
| 10 | <WORKSPACE>\.local-beta\ux07b\avd\JustSpeak07B.avd | 4,947,325,811 | 4.608 |
| 11 | <WORKSPACE>\.local-beta\rc-audit | 4,772,130,636 | 4.444 |
| 12 | <WORKSPACE>\.local-beta\rc-audit\avd | 4,452,136,276 | 4.146 |
| 13 | <WORKSPACE>\.local-beta\rc-audit\avd\JustSpeakRcFresh.avd | 4,452,136,140 | 4.146 |
| 14 | <WORKSPACE>\artifacts\task-008-visual-9d97f826 | 4,130,748,225 | 3.847 |
| 15 | <WORKSPACE>\artifacts\task-008-visual-9d97f826\fresh.avd | 4,076,614,806 | 3.797 |
| 16 | <WORKSPACE>\artifacts\task-007-visual-311ee69f6a8b42a9a138cdfd98e2d571 | 4,034,434,687 | 3.757 |
| 17 | <WORKSPACE>\artifacts\task-007-visual-311ee69f6a8b42a9a138cdfd98e2d571\fresh.avd | 4,023,530,742 | 3.747 |
| 18 | <WORKSPACE>\node_modules | 3,759,204,579 | 3.501 |
| 19 | <WORKSPACE>\android | 3,652,499,383 | 3.402 |
| 20 | <OPBUILD>\myopic-297568d6\gradle-home | 3,552,356,913 | 3.308 |

## 캐시·임시물과 주요 원인

경로명 기반의 비중첩 기술 분류다. **A/B/C 판정이나 삭제 허가가 아니다.** node_modules 내부 생성물은 dependencies에 먼저 넣었으므로 cache 합계에는 제외돼 있다. AVD는 cache로 분류하지 않았다.

| 기술 분류 | bytes | 설명 |
|---|---:|---|
| cache | 7,190,152,687 | .gradle/gradle-home/.cxx/.expo/.cache/Metro/npm 경로 |
| temporary-named | 58,185,329 | temp/tmp/scratch 경로; 보존 파일 포함 가능 |
| **cache + temporary-named** | **7,248,338,016 (6.751GiB)** | 요청한 캐시·임시물 집계; 삭제 가능량 아님 |
| build-other | 5,285,207,420 | outputs를 제외한 build 경로; generated/진단/fixture 포함 |
| build-outputs | 224,260,859 | outputs 경로만, 다른 위치의 APK/AAB는 제외 |
| dependencies | 5,718,351,698 | 전체 범위 node_modules 경로 |
| git-recovery | 244,429,954 | .git/.workspace-archive/backups 경로 |
| other | 27,596,676,329 | AVD·자료·소스 등 나머지 |

cache+임시+build-other는 12,533,545,436bytes다. 이 확장 합계에도 보존 증거가 섞여 있어 일괄 삭제 불가다.

주요 원인은 QA용 독립 AVD, TASK별로 다시 취득한 Gradle 배포/라이브러리와 native 변환물, 원본 및 격리 공간의 의존성/빌드 중간물이다. 상위 순위의 서로 다른 AVD 5개만 합해 22,560,310,817bytes이며 기존 AVD 보존 지침을 적용한다. 과거 증가량을 새로 측정한 것은 아니다.

프로젝트 marker(package.json + App.tsx) 폴더는 628개: 기준본1, opbuild2, .local-beta/play-candidates의 과거 후보1, TASK-013 아래 합성 repository/candidate624다. **628개의 실제 전체 복사본이 아니다.** 내용 동일성 재해시는 하지 않았다. TASK-013 fixture는 검증 증거로 보존한다. 과거 후보는 6,753,648bytes이며 기준 개발본으로 사용하지 않는다. 과거 외부 Documents/Codex 폴더는 이번 요청 범위가 아니므로 추가 조사하지 않았다.

## 대상별 등급 및 정리 검토안

| 대상 | 현재 용량 | 분류 | 예상 확보 용량 | 삭제 위험 |
|---|---:|:---:|---:|---|
| <OPBUILD>\myopic-297568d6\gradle-home | 3,552,356,913bytes / 3.308GiB | B | 현재 확정0 / 조건부 최대3.308GiB | 기존 TASK cache 보존 기록·offline 재빌드 필요성 미해소. 재취득은 Gradle9.3.1/선언 저장소의 별도 다운로드 승인 필요 |
| <OPBUILD>\myopic-e091cb37\gradle-home | 3,547,902,151bytes / 3.304GiB | B | 현재 확정0 / 조건부 최대3.304GiB | 동일. cache 안의 daemon/검증 관련 자료를 먼저 제외해야 함 |
| <OPBUILD>\myopic-297568d6\node_modules | 979,547,897bytes / 0.912GiB | B | 0 (보류) | 실제 native 생성물 포함; 고정 입력/환경 재현성 검토 전 보존 |
| <OPBUILD>\myopic-e091cb37\node_modules | 979,547,940bytes / 0.912GiB | B | 0 (보류) | 동일; 재설치/재빌드는 별도 승인 |
| <WORKSPACE>\node_modules | 3,759,204,579bytes / 3.501GiB | B | 0 (현재 설치본 보존) | 현재 개발·검증에 사용되는 설치본 |
| <WORKSPACE>\android\build | 2,899,737,806bytes / 2.701GiB | B | 0 (보류) | task-007 fixture/진단/보고서 참조 가능. C 증거 분리 전 일괄 삭제 불가 |
| <WORKSPACE>\scratch | 12,029,998bytes / 11.473MiB | B | 0 (용도 미확인) | 기존 파일은 A로 소급하지 않음 |
| <WORKSPACE>\.local-beta | 18,655,319,273bytes / 17.374GiB | C | 0 | AVD·과거 QA/서명/릴리스/사용자 자료 혼합; 통째 삭제 금지 |
| <WORKSPACE>\artifacts | 8,883,759,128bytes / 8.274GiB | C | 0 | AVD·공식 보고 참조 fixture/partial/검증 입력 혼합. 개별 용도 입증 없는 정리 금지 |
| <WORKSPACE>\.git | 150,066,906bytes / 143.115MiB | C | 0 | Git 이력·태그·미커밋 상태 보호 |
| <WORKSPACE>\.workspace-archive | 79,189,575bytes / 75.521MiB | C | 0 | 복구 번들/스냅샷 |
| <WORKSPACE>\coordination | 4,145,863bytes / 3.954MiB | C | 0 | 공식 작업 기록; 측정 이후 새 보고서는 별도 증가 |
| <OPBUILD>\myopic-297568d6\android\app\build\outputs\apk\devLocal\app-devLocal.apk | 56,415,059bytes / 53.802MiB | C | 0 | TASK-017 실기기 QA 미완료. mtime도 과거 기록과 일치; 이번 재해시 없음 |
| <OPBUILD>\myopic-e091cb37\android\app\build\outputs\bundle\debug\app-debug.aab | 28,239,394bytes / 26.931MiB | C | 0 | TASK-018 검증 산출물. 원시 로그·Debug 키·실패 자료도 보호 |
| 이번 TASK의 삭제 가능한 A등급 | 0bytes | A | 0 | 새 보고서/스크립트는 유지할 공식 결과물로 C. 임시 중복본을 만들지 않음 |

opbuild **전체 root의 삭제는 제안하지 않는다**. 내부 C등급 산출물·로그·키가 남아 있고 검증/실기기 QA가 완료되지 않았다. 별도 공간으로 보존 자료를 복사하는 행위도 이번에 수행하지 않았다.

## 계산 및 REVIEW 판단

- 현재 논리 총사용량: **46,317,264,276bytes / 43.136GiB**.
- 즉시 자동 삭제 가능한 확정 용량: **0bytes**. 최초 승인 전이고 A 5조건을 모두 만족하는 대상도 없다.
- 승인 후 추가 확보량으로 확정한 용량: **0bytes**. 기존 보존/참조/미사용 조건을 해결하지 않고 수치를 확정하지 않는다.
- 추가 B 검토의 우선 범위: 두 gradle-home **7,100,259,064bytes / 6.613GiB**. 이는 실제 측정한 후보 전체 크기의 **상한**이며 아직 안전한 삭제 목록이나 보장 확보량이 아니다. 기존 보존 계약의 검토·필수 증거 제외·offline 재취득 영향·프로세스 미사용 확인을 거쳐 구체적인 하위 목록으로 다시 제안해야 한다.
- 현 단계 정리 후 예상 사용량: **46,317,264,276bytes / 43.136GiB** (삭제0 기준).
- 두 cache 전체가 별도 검토/승인으로 실제 정리 가능해지는 가정의 산술값: 46,317,264,276 − 7,100,259,064 = **39,217,005,212bytes / 36.524GiB**. 증거 제외 시 잔존량은 이 값보다 크며 실제 디스크 여유는 sparse/hardlink/다른 프로세스 때문에 이 산술값과 다르다. 승인 없이 이 시나리오를 실행하지 않는다.

## 지속 운영 반영과 영향

[STORAGE_POLICY](../../docs/STORAGE_POLICY.md)에 A/B/C·5조건·경로/프로세스/참조 안전장치·종료 점검·차등 metadata·증거 보존·격리 재사용 기준을 작성하고 AGENTS/WORKSPACE에서 연결했다. 매 TASK 생성물의 소유/보존 사유/다음 검토 조건을 남기고 전체 복사를 기본값으로 삼지 않는다. 일회용 scratch와 공식 증거를 생성 단계부터 분리한다. 기존 테스트의 fixture 생성 정책 변경은 별도 개발 TASK로 검토한다.

기존 매일10:00 KST heartbeat(id=automation)의 일정/대상 채팅/ACTIVE는 유지하고 prompt만 새 정책에 맞췄다. 최초 승인 기록 전 조사만 하며 B는 매번 승인, C는 보호한다. 새 정기 작업은 생성하지 않았다. 불변 상태면 알림 없이 종료하도록 유지했다.

기존 격리 공간 재사용은 일반 정책이지만 TASK-026의 승인된 C:\b 신규 leaf/one-shot/무다운로드 조건을 대체하지 않는다. CURRENT 상태는 수정하지 않았고 TASK-026을 재개하지 않았다. 실서명/Play/서버/개인DB/녹음/키 설정/의존성/빌드 소스 변경0, 빌드/설치/다운로드0이다.

검증은 workspace:check, scanner 실제 metadata 실행(읽기 오류0), Node 문법 검사, 집계 일치 검사, git diff --check와 변경 범위 확인이다. 앱 동작 변경이 없어 TypeScript/Jest/Expo 진단을 새로 실행하지 않았다. 로컬 보고서·정책 검토와 첫 구체적 정리안 승인 대기에서 중단한다.

## 공개 통합 주석 — 2026-11-01

이 문서의 실행·Git 상태는 각 조사 시점의 역사적 기록이다. 최초 감사와 정밀 조사는 삭제0건이며, 이후 별도 승인된 정리는 STORAGE-CLEANUP-P1-PILOT-RESULT.md의 파일1건뿐이다. 이번 통합에서는 삭제·복원·AVD/빌드를 실행하지 않았다. <WORKSPACE>는 기준 저장소, <OPBUILD>는 기존 격리 빌드 영역이다. 원시 JSON과 pilot 실행 스크립트는 원본 그대로 로컬에 보존하고 개별 Git 제외한다. 공개본의 로컬 증거는 GitHub에서 열 수 없으며 독립 재검증에는 로컬 보존본이 필요하다.
