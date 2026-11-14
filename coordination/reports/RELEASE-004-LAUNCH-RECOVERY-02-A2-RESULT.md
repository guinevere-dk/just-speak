**출시상태: NO-GO / 11월 11일 납기 초과**

# LAUNCH-RECOVERY-02 — POM 해결·a2 실제 실행 / REVIEW

2026-11-14 KST. **PARTIAL — 승인된 POM 불일치는 해결했고 실제 진단을 한 번 실행했다. 다음 공개 의존성 3개의 checksum 미등록으로 중단되어 Release 그래프는 아직 없다.** 엄격한 검증을 유지했으며 관측 cache를 새 신뢰로 채택하지 않았다. a3는 HOLD, AAB_READY=false, PRODUCTION_NO_GO다.

- 지시/승인 기준: `7fcfe6005d6571d35efb542df5e26cdb2d98afba`. 깨끗한 canonical 작업 폴더를 fetch/ff-only 동기화했다.
- 구현: `39dad9fe0c80c093c55889a7fc76984251c12229`. 실행 계획은 이 커밋의 검사기/실행기에 결속했다.
- [실행 증거](RELEASE-004-LAUNCH-RECOVERY-02-A2-EVIDENCE/execution-summary.json) · [실제 영수증](RELEASE-004-LAUNCH-RECOVERY-02-A2-EVIDENCE/graph-launch-receipt-sanitized.json) · [미등록 3파일](RELEASE-004-LAUNCH-RECOVERY-02-A2-EVIDENCE/next-missing-inputs.json) · [증거 색인](RELEASE-004-LAUNCH-RECOVERY-02-A2-EVIDENCE/review-evidence-index.json).

## 실제 수정과 검증

`scripts/launch_recovery02/pom_alternative.py`는 기존 실행 XML·manifest 및 공식 두 POM의 정확한 SHA에 묶인 순수 변환기다. 임의 좌표·cache·새 hash를 받아 신뢰하는 일반 가져오기가 아니다. Kotlin serialization marker 1.9.24의 기존 Portal SHA를 보존하고 승인된 Central SHA 하나만 `also-trust`로 추가한다. 다른 XML 바이트는 역치환으로 원문과 일치하고, 모든 기존 artifact/pin은 동일하다.

| 항목 | 전 → 후 |
|---|---|
| component / artifact | 317 / 809 → 동일 |
| checksum / 검토된 대안 | 811 / 2 → **812 / 3** |
| 제거·교체한 기존 checksum | **0** |
| 이전 정책 SHA256 | `68853dac3da641ec3cd3419379c4638bbf93c7bab32fd8d74a14b4019e1f6036` |
| 새 정책 SHA256 | `4ee2bd7c194b4c41414ed0e2d63306592a8f5da0db0ebc78ce0587e4072799ea` |
| 새 trust manifest SHA256 | `b879ee01365dfb4d269a8dc7c166616a0ed38e5461c844b61cb2d795e904f33a` |

[정책 변경 증거](RELEASE-004-LAUNCH-RECOVERY-02-A2-EVIDENCE/policy-amendment.json) · [새 XML](RELEASE-004-LAUNCH-RECOVERY-02-A2-EVIDENCE/verification-metadata-a2.xml). Manifest의 cache status/metrics는 과거 관측의 보존이며 이번 cache 전체 재검사 결과가 아니다.

`graph_launch.py`와 `run-graph.ps1`에는 기존 승인 파일을 바꾸지 않는 a2 추가 승인 결속을 구현했다. 원래 네트워크 baseline과 a1 표식/영수증을 보존하며 정확한 새 POM 정책, a2 한 번, a3 HOLD, 누적120분, 호출 최대20분, 진입12GiB, 실행 중8GiB+128MiB를 확인한다. 준비·봉인 후 대기·PS 검사 시간을 계속 차감한다. 호출 표식은 원자적으로 한 번만 만들고 Job으로 자손을 종료한다. 기존 strict 검증·두 task guard·공개 입력 제한은 유지한다.

최종 관련 시험 **435 PASS / 0 FAIL / 0 제외**: launch_recovery02 202, public_closure 71, aab88_candidate 27, hosted_graph 10, hosted_graph02 125. 실제 PowerShell 함수와 합성 링크/시간·공간·과거 영수증·a3 거부·제3 checksum/다른 좌표/정책 완화 거부를 포함한다. 초기 제한 환경에서 정션 권한 오류/2건 제외가 있었으며 해당 묶음을 승인된 실행 환경에서 재검증해 모두 통과했다. `npm run workspace:check`, `git diff --check`도 통과. [시험 기록](RELEASE-004-LAUNCH-RECOVERY-02-A2-EVIDENCE/related-tests.json).

새 a2 공개 입력 15,288파일/304,927,017bytes를 물리 복사하고 기존 공유 도구는 재사용했다. 기존 compiled cache는 복사하지 않았다. 총39,031입력/3,860,903,489bytes를 Python에서 SHA 검증한 뒤 PS에서 다시 대조했다. 첫 봉인 시 새 정책 상위 폴더가 없어 실패했지만 Gradle 전이었다. 그 폴더만 생성하고 먼저 만들어진 두 파일의 정확한 바이트 일치를 확인해 이어갔다. 덮어쓰기·삭제·Gradle 재시도는 없었다. [준비](RELEASE-004-LAUNCH-RECOVERY-02-A2-EVIDENCE/staging-summary.json) · [수정 이력](RELEASE-004-LAUNCH-RECOVERY-02-A2-EVIDENCE/preparation-corrections.json).

## 실제 실행과 다음 차단

PS 감독 시작 **13:02:00 KST**, 종료 **13:04:36 KST**. 감독156,711ms(사전검사85,393ms), Gradle 로그는 **1m 2s**다. 감독 시작을 Java 시작 시각으로 해석하지 않는다.

요청은 `:app:veroryPublicClosureProbe` 하나, 대상은 `internalPlayReleaseRuntimeClasspath`, `--dependency-verification=strict`를 유지했다. 도구/환경/전체 인수는 [명령 증거](RELEASE-004-LAUNCH-RECOVERY-02-A2-EVIDENCE/execution-command.json)에 있다. 계획 SHA는 `f4dac5a5e6c9b233c841489843840acedeb9510a1e007309b10c08c29e835e89`, manifest는 `fc5298b78467dd849a845bce04ec5ea46e56aa7b38d1e771b911e8d56c12f1f7`, 실제 실행기 SHA는 `e69a3c3eff845677a0a2da31aca1b9cefc4c63f949889b4e4f9472d8f70be38e`다.

실제 cache의 marker POM은 승인된 Central SHA `b24f5df7…`와 일치하며 이전 marker 검증 오류를 넘어 Expo/RN 포함 플러그인의 `compileKotlin` 단계로 진행했다. [해결 관측](RELEASE-004-LAUNCH-RECOVERY-02-A2-EVIDENCE/accepted-pom-observation.json). 이후 두 플러그인 configuration에서 아래 미등록 입력을 strict 검증이 거부했다.

| 좌표·파일 | 크기 | 실제 관측 SHA256 — **아직 신뢰하지 않음** |
|---|---:|---|
| org.jetbrains.kotlin:kotlin-serialization-compiler-plugin-embeddable:2.1.20 JAR | 556,989 | `e696506710d2c48d017cc89ccc1ea49101799577092b7021feada95ff62fd57f` |
| 같은 좌표 POM | 1,235 | `025d6b071e7d7cf3ec7a79f0d3fe477bd61dbde8abf596d89f8d432f7c019825` |
| com.google.code.gson:gson-parent:2.8.9 POM | 4,676 | `b16e026e63427c1972ad0fc68703ec379b1576e411ba49c32fa9a31ab0bbcffb` |

보존된 HTML 표에는 Kotlin 두 파일의 `Checksums are missing from verification metadata`가 있고, stderr에는 Gson parent 실패도 있다. 세 파일 모두 고정 manifest/XML에 없음도 확인했다. 따라서 **이번 오류는 이전 POM의 등록 hash 불일치와 구별되는 미등록 checksum**이다. 관측 hash는 공식 원문/독립 배포자와 새로 대조하지 않았으며 신뢰 정책에 추가하지 않았다. 실패 이후 다운로드·재실행0, a3 미시작이다.

종료는 **exit1 / abort=null / 감독 오류=null / root 종료true / 잔여 자손0**. graph task 진입 표식0, runtime graph 없음. 기존 graph 검사기는 입력 부재로 **NOT_RUN_NO_GRAPH**, component/edge/variant/constraint/unresolved 수는 UNKNOWN이다. 실제 Android APK/AAB build/sign은0이며 포함 플러그인 컴파일 시도와 구분한다. CMake/native 앱 빌드 문제는 이번에 시험하지 않았다.

## 시간·수신·저장 및 보존

기존의 **작업 구간 wall time 누적 방식**을 유지했다. 새120분을 부여하거나 과거 차감을 되돌리지 않았다. a1 누적3,209,132ms에 a1 종료→POM REVIEW commit 전체 구간1,836,055ms(올림)를 차감했다. REVIEW 종료 후 대기한09:58:14→12:45:00 KST는 중단 구간으로 명시했다. 별도 승인 저장공간 정리는 graph 준비가 아니며 이번 graph TASK의 삭제는0이다. 이번 준비는 실제 첫 작업보다 이른12:45:00부터 전부 포함했다. **날짜를 넘긴 전체 달력시간과 동일하다고 주장하지 않는다.** [구간·원래 baseline 결속](RELEASE-004-LAUNCH-RECOVERY-02-A2-EVIDENCE/budget-accounting.json).

| 측정 | 결과 |
|---|---|
| 실행 종료 누적 시간 | **6,222,748ms = 103분42.748초 /120분**. 이후 검토·보고 시간은 별도 최종 관측 기록에 가산 |
| 원래 baseline 이후 호스트 수신 | 시작3,663,997,647 → 종료**3,778,854,445bytes /8GiB** |
| 감독 구간 호스트 수신 증가 | 114,856,798bytes. Gradle 전용 다운로드량과 동일시하지 않음 |
| batch 전체 논리 bytes | 시작4,530,865,304 → 종료**4,943,787,148 /10GiB** |
| C: 여유 | 시작16,766,578,688, 관측 최저/종료**16,357,752,832bytes**. 진입12GiB와 실행 중8GiB+128MiB 충족 |
| 비용 | 새 유료 자원·유료 API 활성화0, 보고 비용0원 |
| 횟수 | 이번 a2 **1회**, 추가 batch 누적 **2/3**, a3 HOLD. 이전 Phase A **1/1**, 별도 AAB/서명 **0/1** |

13:11:42 KST [후속 관측](RELEASE-004-LAUNCH-RECOVERY-02-A2-EVIDENCE/final-resource-observation.json)에서 실행 종료 후 검토425,548ms를 더한 누적은 **6,648,296ms /110분48.296초**다. 호스트 누적 수신3,806,131,191bytes, 여유16,354,164,736bytes, 추가 실행0이다. 최초 외부 관측기의 PS7 날짜 재변환에서 UTC offset이 손실된 계산 오류는 원시 출력을 로컬 보존하고 원본 ISO8601 시각으로 수정했다. 실제 PS5 감독 영수증·실행 한도 계산에는 변경이 없다.

공유 Windows에서 파일/네트워크 접근과 자원 한도는 관측·중단 방식이며 OS 격리/강제 quota가 아니다. 공개 플러그인의 임의 호스트 파일 접근이 불가능하다고 증명하지 않는다. 키/P12/DPAPI/Firebase/사용자 DB·녹음을 의도적으로 읽거나 입력/환경에 전달하지 않았다. 원시 로그·어댑터 ID·절대경로는 로컬 보존하고 공개 증거에는 제외했다. 공식 HTTPS/같은 출처 checksum은 독립 publisher PGP 검증과 다르다는 기존 한계도 유지한다.

앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, frozen runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` 참조가 동일하다. 원래 승인/a1 정책·manifest·시작표식·영수증 5개 해시와 새 a2 control 7개를 종료 후 재확인했다. 기존 캐시·실패 증거·사용자 자료 보존, 추가 삭제0. 새로운 실패 a2와 로그는 후속 검토 증거이므로 보존한다. 테스트 Python bytecode는 로컬 개별 Git 제외로 보존했다. [보존 확인](RELEASE-004-LAUNCH-RECOVERY-02-A2-EVIDENCE/preservation.json).

## 출시 관문과 최소 후속 범위

- **L1 BLOCKED→BLOCKED:** POM 오거부 해결·435시험·실제 a2 진전. 그러나 release graph/전체 closure/정식 서명 Internal88은 없다.
- **L2~L5 BLOCKED→BLOCKED, L6 UNKNOWN→UNKNOWN**, 해제0/6. 이번에 운영/Play/실기기/실결제/유료 AI 검증은 하지 않았다.
- **단일 최우선 P0:** L1의 실제 Release graph와 서명 Internal88 후보 부재. 가장 가까운 차단은 **새로 드러난 공개 bootstrap 입력3개의 출처·무결성 검증 및 한정 정책 승인**이다.
- 최소 후속 선택지 하나: 위 **3파일만 공식 Maven Central 원문·제공 checksum/메타데이터로 대조한 뒤**, 기존812pin을 보존한 증분 정책을 검토하고 **보류된 a3 한 번**을 승인하는 묶음이다. 원래 누적 사용량을 승계하며 필요한 시간만 증액해야 한다. 제안은 **누적150분(+30분), a3 최대20분**, 나머지8GiB/10GiB/12GiB진입/비용0/strict·보호 경계 유지다. 신규 오류 자동 신뢰나 추가 호출은 포함하지 않는다. 이 제안은 **미승인·미적용**이다.
- graph가 확보돼도 전체 의존성 완결/무결성·native 환경·정식 서명 AAB 생성과 내부 QA/운영/Play 관문은 별도로 남는다. 실제 후보와 E2E/외부 심사 근거가 없어 새 출시일을 산정하지 않는다.

본 제출은 REVIEW다. TASK-026/028·Track B HOLD 및 AAB_READY=false/NO_GO 유지. 다음 TASK를 만들거나 실행하지 않는다.
