**출시상태: NO-GO / 11월 11일 납기 초과**

# LAUNCH-RECOVERY-02 — 공식 POM 불일치 원인·해결·예산 검토 / REVIEW

2026-11-14 KST. 기준 원격 `050a4ef68323e18924be6265cfb1beb8e2afd87d`와 로컬 clean/fetch/ff-only 일치, workspace check 통과. 사용자가 이번 검토에서 **실제 Gradle 재실행과 새 해시 신뢰 적용을 명시적으로 보류**했다. 원격 지시서의 과거0/3 표기는 승인 당시 기록이며, 실제 누적은 추가1/3·이전PhaseA1/1이다.

**원인 확인: 공식 저장소별로 다른 POM 바이트가 게시돼 있는데, 사전 수집기의 Portal 우선 순서가 실제 Expo 포함 빌드의 Central 우선 순서와 달라 한쪽만 고정했다.** strict 검증이 실제 차이를 정상적으로 거부했다. 파일 손상이나 악성 변조를 확인한 것은 아니다. 두 공식 파일의 의존성 선언은 같지만 파일 전체는 다르다.

이번 실제 Gradle **0회**, 신뢰 정책·실행 manifest·원본/캐시 수정0, 삭제0, 서명/AAB/기기/Play/Render/실AI/결제0. 실제 graph 없음, AAB_READY=false, 모든 HOLD 유지. 기존 실패 증거와 승인 횟수·누적 사용량은 초기화하지 않았다.

## 공식 배포본과 실제 실패 바이트 대조

정확한 대상은 `org.jetbrains.kotlin.plugin.serialization:org.jetbrains.kotlin.plugin.serialization.gradle.plugin:1.9.24`의 `.pom` 한 개다.

| 구분 | 크기·SHA256 | 대조 결과 |
|---|---|---|
| [공식 Plugin Portal POM](https://plugins.gradle.org/m2/org/jetbrains/kotlin/plugin/serialization/org.jetbrains.kotlin.plugin.serialization.gradle.plugin/1.9.24/org.jetbrains.kotlin.plugin.serialization.gradle.plugin-1.9.24.pom) | 707bytes / `e15425b74ed3c48d6aee0f21deef4c4399e96d5e25677bf155954d3816116482` | 과거 공식 취득 원본·기존 policy의 expected와 byte-for-byte 동일 |
| [공식 Maven Central POM](https://repo.maven.apache.org/maven2/org/jetbrains/kotlin/plugin/serialization/org.jetbrains.kotlin.plugin.serialization.gradle.plugin/1.9.24/org.jetbrains.kotlin.plugin.serialization.gradle.plugin-1.9.24.pom) | 1,509bytes / `b24f5df79d10a8df52b0c7fc2766ec4907ab8c3cefe2b95082c95f3f870a0327` | 실패한 a1의 실제 cache POM·HTML actual과 byte-for-byte 동일 |

각 공식 `.sha1`도 해당 원문과 일치했다. Portal SHA1 `e199c4bb3d1ea4fa6f461ec3aa2603f4c3d03f27`, Central SHA1 `040930f37982202c22187650c87dbc41dc304697`. 같은 서버의 checksum은 독립 배포자 서명 검증이 아니다. PGP 검증은 하지 않았고, SHA256은 취득 원문을 직접 계산한 값이다.

Portal의 `.sha256` 요청은 HTTPS303으로 Central의 같은 경로로 이동한 뒤404였다. 따라서 강한 공식 SHA256 sidecar를 확보했다고 하지 않는다. 이미 관측한404 URL을 중복 요청하지 않는 수집기 가드가 최초 취득을 멈췄으며 원래 영수증을 보존했다. 두 POM은 이미 확보됐고, 아직 요청하지 않은 Central `.sha1` 한 건만 후속 취득했다. **HTTP6요청, 성공 본문2,296bytes, 동일 URL 재시도0**. redirect/404 body·TLS·전체 호스트 통신량은 이 본문 합계와 다르다. [최초 영수증](RELEASE-004-LAUNCH-RECOVERY-02-POM-REVIEW-EVIDENCE/official-acquisition.json) · [완료 영수증](RELEASE-004-LAUNCH-RECOVERY-02-POM-REVIEW-EVIDENCE/acquisition-completion.json).

## 전체 XML 차이와 원인 경로

| 항목 | 비교 |
|---|---|
| modelVersion / GAV / packaging | 둘 다 4.0.0 / 동일한 정확한 좌표·버전 / pom |
| 직접 의존성 | 둘 다 단 하나 `org.jetbrains.kotlin:kotlin-serialization:1.9.24`; 추가 scope/type/optional/exclusions 없음 |
| Central에만 있는 내용 | name, description, url, licenses, developers, scm — 설명·라이선스·개발자·소스 저장소 정보 |
| 형식 | XML 선언, 공백/들여쓰기, schemaLocation의 http/https 차이 |
| 해석·실행에 영향을 줄 추가 선언 | parent, properties, dependencyManagement, profiles, build, plugins/extensions, repositories/pluginRepositories, relocation 등 없음 |

비교 도구는 제한된 literal marker POM 구조만 읽으며 DTD/entity·중복 필드·표현식·추가 해석 선언을 거부한다. schema URL을 가져오거나 플러그인을 실행하지 않는다. **동일한 직접 선언의 증거이며, 전이 의존성/Gradle variant/실제 release graph/전체 플러그인 무해성의 증거가 아니다.** [재현 가능한 원문](RELEASE-004-LAUNCH-RECOVERY-02-POM-REVIEW-EVIDENCE/official-pom-bytes.json) · [비교 결과](RELEASE-004-LAUNCH-RECOVERY-02-POM-REVIEW-EVIDENCE/pom-content-comparison.json).

1. 기존 `maven-bootstrap-audit-driver.py`의 `repositories()`는 `*.gradle.plugin`을 **Portal→Central** 순서로 조회한다. `obtain()`은 첫 성공에서 반환하므로 해당 좌표의707bytes Portal 파일만 공식 pin으로 채택했다.
2. 고정된 `expo-modules-autolinking`의 `android/expo-gradle-plugin/settings.gradle.kts`는 **mavenCentral→google→gradlePluginPortal** 순서다. `expo-autolinking-plugin-shared/build.gradle.kts:4`가 serialization1.9.24를 요청한다. 이 두 공개 소스의 SHA는 실행 전 manifest와 동일하다.
3. 실제 Gradle 실패는 repository=`MavenRepo`, actual=`b24f…`를 기록했다. 지금 공식 Central 파일과 바이트가 동일하므로 **저장소별 POM 표현 차이 + 사전 pin 수집 순서 불일치**가 오거부를 설명한다. 당시 HTTP/TLS 경로 기록이 없으므로 실제 회선의 출처까지 독립 증명했다고 하지는 않는다.

[원인·경계 기록](RELEASE-004-LAUNCH-RECOVERY-02-POM-REVIEW-EVIDENCE/root-cause-and-solution.json). 이전 보고서의 “mismatch이면 중단” 판단은 당시 기준에서 정확했다. 이번 확인은 그때 실패를 누락 checksum으로 바꾸거나 중단 조건을 소급 해제하지 않는다.

## 권장 해결책 하나 — 정확한 POM의 검토된 대안 해시만 추가

**별도 검토 승인 후, 현재811개 checksum을 모두 보존하고 해당 POM에 Central SHA256 한 개만 대안으로 추가하는 방안**을 권고한다. 현재 생성기와 strict 검사기는 정확한 `(group,module,version,filename)`에 대한 두 해시 허용을 이미 지원한다. [Gradle 공식 문서](https://docs.gradle.org/current/userguide/dependency_verification.html)의 `also-trust` 방식도 저장소별 메타데이터 차이를 검토한 뒤 사용하는 방식이다. 문서는 현재 버전의 설명이며 이번에 Gradle9.3.1을 재실행해 검증한 것은 아니다.

| 선택지 | 판단 |
|---|---|
| 해당 POM 한 파일의 두 SHA256 허용 | **권고.** 소스·저장소 우선순위·버전 변경 없이 알려진 차이만 한정 수용. 기존 pin 보존 |
| 포함 빌드의 저장소 순서/독점 필터 변경 | 선택 결과가 달라질 수 있고 원본/공개 의존성 source patch 범위가 커짐. 이번 문제의 최소 변경으로 선택하지 않음 |
| 기존 hash 교체·일괄 신뢰·검증 비활성화·관측 cache 자동 신뢰 | 부적절. 다른 bytes/좌표까지 신뢰하거나 기존 검증 근거를 잃게 됨 |

현재 `amend_policy_with_official_jar`는 JAR 보완용이므로 POM을 억지로 통과시키지 않는다. 승인 후 필요한 최소 구현은 **현재809-artifact XML·manifest의 SHA를 입력으로 고정한 POM 한 건의 증분 보완 및 대응 reviewedHashAlternatives 결속**이다. 기존 생성기/검사기의 대안 검증을 재사용하되 오래된 전체 정책을 다시 생성하지 않는다. 이 증분 구현과 승인 시간 결속도 이번에는 하지 않았다.

후속 적용의 검증 조건:

- 실제 실행한 현재809-artifact 정책을 기준으로 한다. 과거805개 생성 자료로 재생성해 최근 JAR pin을 잃지 않는다.
- 단일 좌표·POM 파일·두 공식 원문/SHA·취득 증거·공개 source declaration을 결속한다. 기존317component/809artifact/811hash/대안2건에서 **예상317/809/812/대안3건**만 허용한다.
- 기존 pin 변경·삭제0, 다른 파일 차이0을 검사한다. 제3 해시·다른 좌표/버전/파일·미검토 대안은 계속 거부한다. unknown artifact와 새로운 mismatch도 계속 중단한다.
- `--dependency-verification=strict`, verify-metadata, 두 task guard, 비밀 제외, 원자적 실행 표식·Job 자손 종료를 유지한다. `also-trust`는 정확한 바이트 허용이며 다운로드 출처를 강제하는 네트워크 정책이 아니다.
- **이번에는 XML·trust manifest·allowlist·실행 plan 어디에도 새 해시를 적용하지 않았다.** 이 문서의 값은 검토 근거이며 실행용 신뢰 자료가 아니다.

현재 정책 SHA는 계속 `68853dac3da641ec3cd3419379c4638bbf93c7bab32fd8d74a14b4019e1f6036`이다. 양쪽 공식 출처 확인/동일 출처 SHA1 및 XML 비교만으로 독립 publisher PGP 검증 부재나 전체 공개 closure 미검증을 해소한 것으로 표시하지 않는다.

## 필요한 실행 예산 — 제안만, 현재 변경 없음

[예산 근거](RELEASE-004-LAUNCH-RECOVERY-02-POM-REVIEW-EVIDENCE/budget-review.json). 기존 종료 영수증은 누적 **53분29.132초**, 당시 남은 상한 **6분30.868초**다. 이후 준비 차감 전 값이다. 이전 Python 전체 봉인은 약331.734초(영수증 파일 시각 기반 근사), PS preflight93.799초, 종료 여유60초를 합치면 **8분05.533초**로 이미 잔액을 넘는다. 새 source 복사와 Gradle 시간은 아직 포함하지 않은 계산이다.

2026-11-14 **09:50:34 KST** 실측: C: 여유 **9,173,958,656bytes(약8.54GiB)**, 원래 승인 baseline 이후 물리 호스트 수신 **2,175,937,578bytes**, 8GiB까지6,413,997,014bytes. 이는 전체 호스트 사용량이며 이번2,296bytes POM 취득량으로 해석하지 않는다. 하위 검토의 앞선 일반 권한 CIM 조회는 실패했지만, 메인 승인된 읽기 전용 조회에서는 동일 adapter 집합·counter 유효성을 확인했다. 실행 직전에는 다시 검증해야 한다.

fresh a2 source/control 최소304,927,017bytes를 복사하면 현재8GiB+128MiB 조기 중단선 위 여유는144,879,319bytes뿐이다. 이전 a1 root 증가338,365,152bytes보다 작다. 이는 다음 사용량 예측 보장이 아니라 현재 여유가 불안정하다는 근거다. 공유 도구는 재검증 후 기존 한 벌을 유지하고, a2 source/control/mutable은 새로 준비한다. 실행된 a1과 compiled cache/로그/plan은 보존하며 재봉인·복제로 대체하지 않는다.

**단일 권고안(미승인):** 전체 누적 시간 상한을 **60→120분(+60분)**으로 늘리되 과거53분29.132초와 이 검토/후속 준비에 귀속되는 시간을 모두 승계한다. 새120분을 부여하지 않는다. 기존 남은2회 중 **다음 a2 한 번만**, Gradle 자체최대20분, a3는HOLD. 복사/검증8~12분 추정과 원인/정책 검토·승인 결속·종료 여유를 함께 확보한다. 실제 graph 완료 시간은 미확보라 보장하지 않는다. 90분(+30분)은 이번 검토와 후속 검증 시간까지 포함하면 빠듯할 수 있어 선택하지 않았다.

- 호스트 수신 누적8GiB·신규 batch root 누적10GiB·실비0원 상한은 **증액0**. root는 이전4,216,479,049bytes이며 다음 root/cache 증가도 같은10GiB에 합산한다.
- 진입 전 C: 여유 **최소12GiB**를 안정 확보하고 진행 중8GiB 및128MiB 조기 중단 여유를 유지한다. 현재 관측 기준 추가약3.46GiB가 필요하다. 이번 검토는 추가 삭제를 승인하지 않는다.
- 현재 실행기에는60분이 고정돼 있다. 따라서 사용자 승인 후에도 기존 approval 파일을 덮어쓸 수 없다. 원래 승인 SHA·누적 이력·120분 상한·a2 한 번·나머지 한도 불변을 묶는 별도 승인 증거와 최소 runner/합성 회귀를 먼저 준비해야 한다.
- 원래 네트워크 baseline 유지, counter reset/adapter 변경/자손 잔류/미완료 receipt/새 checksum mismatch 시STOP. 조건 미충족이면 호출0. AAB·서명·기기·운영·Play는 계속 제외한다.

이는 실행 승인 요청 초안이며 **현재 적용/실행 권한을 의미하지 않는다**. 새 자동 TASK를 발행하지 않는다.

## 검증·보존·출시 관문

이번 검토에서 **70 PASS/실패0/제외0**: 실제 두 POM/위조·추가 의존성·DTD·중복/부모/저장소 등 비교12건 + 기존 strict_policy28건 + maven_policy30건. 검토용 재현 도구를 공개 증거 디렉터리에서 다시 실행해12건 통과했다(별도12건을70에 중복 합산하지 않음). 제품 코드·실행기·실행 정책 변경0이며 전체 앱425개 시험을 새로 실행했다고 주장하지 않는다.

공개 증거 색인의 byte 수·SHA는 Git blob의 UTF-8/LF 기준이다. Windows 작업파일 CRLF 정규화와 공식 POM 원문 해시는 구분했으며, JSON 안의 원문을 복원한 SHA도 동일함을 확인했다.

재현: `python -B coordination/reports/RELEASE-004-LAUNCH-RECOVERY-02-POM-REVIEW-EVIDENCE/compare_poms.py`. 이 도구는 공개 JSON의 원문을 읽고 테스트/비교만 출력하며 파일 작성·다운로드·Gradle/정책 생성이 없다.

현재 source/control8개를 이전 실행 바인딩과 대조해 모두 동일했다. 과거 공식 Portal원문과 현재Portal, 실패cache와 현재Central 각각 전체 바이트가 동일했다. [보존 검증](RELEASE-004-LAUNCH-RECOVERY-02-POM-REVIEW-EVIDENCE/source-policy-preservation.json). 수 KB 검토 증거만 새로 생성했으며 대규모 전수 스캔/해시·추가 정리0. 원시 취득 기록/초기 중복차단 영수증은 로컬 보존, 공개 자료는 출처·내용·해시와 비식별 자원 기록이다.

동결 app/runner/server, 기존 실패 증거·캐시·키/P12/비밀번호/DPAPI/Firebase·사용자 DB/녹음 보존. 추가 Gradle1/3·이전PhaseA1/1·AAB서명0/1 유지. **L1~L5 BLOCKED, L6 UNKNOWN, 해제0/6.** 최우선 P0는 여전히 실제 Release graph/서명 Internal 앱88 후보 부재다. 불일치 원인과 최소 해결책은 확인했으나 정책/실행 승인은 보류 상태다. 실제 graph·전체 closure·서명·기기/운영/Play 관문이 남아 출시일은 미산정. REVIEW 푸시·원격 SHA 확인 후 종료한다.
