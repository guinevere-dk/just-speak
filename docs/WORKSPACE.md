# 작업 폴더와 배포 소스

2026-10-27 현재 계정·AI 코칭 서버는 기존 서버 커밋 `4e1b54c6ebf53bd7ef6f347be3e65441c829563e`를 유지하고 Node24.22.1로 재빌드·배포했다. `dep-dbfu8uh42hec73d11e2g`는08:39:15KST Live, artifact_runtime_ok·health/readiness200이다. 운영 버전은 서비스 환경변수가 최우선이며 고정 산출물 안의 과거 .node-version은 그대로다. 향후 생성용 로컬 템플릿은24.22.1로 갱신했다. 후속21:16:32KST 운영 인스턴스의 기본 fetch·node:https에서 문제 인증서2종 CERT_REVOKED 및 정상Google 인증서200으로6검사 PASS를 실측했다. 사용자는 폴드8에서 로그인·코칭 잔여횟수 모두 정상을 확인했다. 에이전트가 읽은 Flip5의 구형43판 메타데이터와 폴드8 사용자 보고의 구분은 [보안 적용 기록](releases/node-security-20261027.json)을 따른다.

최신 앱 소스는 2026-10-26 비공개 Alpha에 검토 전송한 1.1.8(87), `5a22872d21263f33bdcb90e1b5164101fa03e68b`다. 07:54 KST 기준 Google 자동 빠른 검사 중이며 승인·테스터 제공 전이다. 관리형 게시 유지로 승인 후 최종 게시가 남는다. [87 출시 기록](releases/1.1.8-87.json)을 따른다. 현재 Alpha는[1.1.7(86)](releases/1.1.7-86.json)가10월26일06:58부터 테스터에게 제공되며, 내부 테스트는[1.1.5(84)](releases/1.1.5-84.json)가 제공 중이다. 이번87 작업은 서버·상품·내부 트랙·개인 데이터를 변경하지 않았다. 아래82 기록은 통합·복구 기준 이력으로 보존한다.

## 단일 기준

2026-10-25부터 개발·검증·릴리스 준비는 `C:\Users\Guiny\Documents\ChatGPT\just-speak`에서 수행한다. 작업 시작 명령은 `npm run workspace:check`다. 소스 경로·v82 계보·Expo/Android/앱 표시 버전을 읽기 전용으로 검사한다. 현재 브랜치는 `codex/isolated-learning-transfer`다.

이전 `C:\Users\Guiny\Documents\Codex\2026-10-11\task-2\just-speak`는 81 시점의 보존 사본이다. 최신 82는 현재 폴더 안의 `artifacts/question-bank-release-20261025/candidate`에서 완성돼 원격 배포 브랜치로 푸시됐다. 이번 통합은 해당 Git 이력을 현재 폴더로 가져왔다. 원래 폴더를 이동한 최초 결정 사유는 확인되지 않았고, 10월 19일 기록에는 이미 두 소스를 병행한 상태가 명시돼 있다.

이전 폴더의 `AGENTS.md`와 `WORKSPACE_ARCHIVED.md`에는 현재 기준 경로를 표시했다. 원래 AGENTS 내용은 `.workspace-archive/20261025/legacy-location/AGENTS.md`에 보존했다. 이전 폴더의 코드·Git 이력·DB·설정은 수정하지 않았다.

`artifacts` 안의 `candidate/work/before`와 `.workspace-archive`는 작업 원본이 아니다. Android의 짧은 경로 빌드 사본도 수정 원본으로 삼지 않는다. 빌드 사본에는 이 폴더의 검증된 소스를 복사하고 소스 커밋·빌드 인자·산출물 해시를 기록한다.

## 1.1.3(82) 출처

| 항목 | 기준 |
|---|---|
| 앱 실행 소스 | `9ffb7109bd5d50e702fc337ae5aded1dd5c47947` |
| 검증·배포 문서 포함 통합 기준 | `075d7bb3cb5d5ed72bab7a1a4230b88173a95a9a` |
| 앱 원격 브랜치 | `codex/isolated-learning-transfer` |
| 서버 산출물 | `cef148a479f044328eb87596509ff4dd36461867` |
| 서버 원격 브랜치 | `codex/account-verification-20261017` |
| AAB SHA256 | `8c6db81a43c8725998179561e3648b653c1147add67579773abc12cc7534a600` |
| 앱 표시 버전 | `1.1.3(82)` |

통합 전 GitHub의 두 원격 브랜치가 위 커밋과 동일함을 읽기 전용 확인했다. 앱 동결 소스 444개, 서버 소스 155개, 서버 payload 154개 및 AAB 해시를 대조했다. 실행 소스 이후 문서 포함 커밋까지의 변경은 문서 2개·역사적 검사 2개다. 현재 폴더의 문제은행 503문항 작업은 이미 82에 포함돼 있다.

사용자는 2026-10-25에 82까지 배포됐다고 확인했다. 저장된 Console 관찰은 검토 전송 접수 시점이며, 이번 폴더 통합에서 Play 상태를 다시 확인하거나 배포하지 않았다. 서버는 위 커밋의 Live 기록을 보존한다.

## Git 밖에 있는 필수 항목

Git에 보존된 것은 코드·정적 자료·공개 설정·검증 이력이다. 아래 항목은 Git 완전성만으로 삭제 가능하다고 판단하면 안 된다.

- 업로드 서명 키와 DPAPI 암호: 기존 `Documents/Codex/private-signing/just-speak-play` 외부 보관 위치 유지. 내용을 Git이나 로그에 넣지 않는다.
- Firebase Android 클라이언트 설정: 서명 스크립트가 저장소 밖의 파일을 요구한다. 82의 실제 입력 경로는 보존한 `build-client-input.json`을 따른다. 임시 경로여도 검증된 대체 보관 전에는 삭제하지 않는다.
- 서버의 공급자 키·암호화 키·서비스 자격 증명·영구 DB 및 사용자의 Document 녹음: 통합·정리 대상이 아니다.
- SDK/JDK 및 사용자 컴퓨터 설정: 설치·설정은 별도 환경이다. `android/local.properties`는 Git 제외한다.

82의 빌드 인자는 `InternalPlayCanary`, `TransferWorkspace`, `AccountVerificationClient`, `AccountAiVerification`, `AccountBilling`, 버전 코드 82와 `arm64-v8a`다. 외부 설정·서명 입력 및 기록과 함께 사용해야 하며, 이미 사용한 버전 코드를 새 출시용으로 재사용하지 않는다.

## 보존과 복구

- 통합 전 현재 폴더의 Git 원래 HEAD는 `d647e041e5ecea3374751b931ed0f9b004d3b24b`다.
- 사용자 변경과 신규 소스를 보존한 로컬 브랜치: `archive/workspace-before-v82-20261025`, 커밋 `4a9e87840a3e9d62dcfc6893e593b00e78f8b9d2`.
- 서버 보존 브랜치: `archive/server-v82-20261025`.
- `.workspace-archive/20261025/workspace-before.zip`과 `snapshot.json`에는 통합 전 파일 내용·SHA256이 있다. 삭제된 파일 상태도 기록했다.
- 같은 폴더의 `workspace-all-refs-before.bundle`, `workspace-preserved.bundle`, `release-v82.bundle`, `server-v82.bundle`은 검증된 독립 Git 복구 번들이다. v82 후보 Git은 외부 object 저장소를 참조했으므로 번들로 그 의존성을 끊었다.
- 오래된 미추적 작업 산출물은 처음 보관 영역으로 이동했고, 사용자의 후속 삭제 요청에 따라 중복 사본·빌드 결과·이전 의존성 캐시를 정리했다. 최초 이동 목록은 `cleanup-result.json`, 최종 삭제 결과와 보존 항목은 `artifacts/workspace-consolidation-20261025/deletion-result.json`을 따른다. 삭제 후에는 과거 산출물 경로가 존재한다고 가정하지 않는다.

복구가 필요하면 번들을 별도 폴더에 clone해서 필요한 파일을 대조·복사한다. 현재 작업 폴더를 `reset --hard`하거나 `clean -fd`하지 않는다. 보존 브랜치를 원격에 무조건 푸시하지 않는다.

## 정리 범위

테스트가 읽는 `artifacts/benchmark`·`artifacts/p1b-stage2`와 Git 추적 자료는 유지한다. 배포에 포함되지 않은 코드도 개발·검증 경로가 사용할 수 있으므로 `AppMain`, `src/dev`, 테스트·벤치마크 코드를 임의 제거하지 않는다. 중복 산출물은 배포 소스·복구 이력과 대조한 뒤 승인된 범위에서 삭제하고, TypeScript/Jest가 검사할 범위를 실제 소스·테스트로 한정한다. DB·음성·서명·외부 설정·복구 번들은 일괄 삭제 대상에서 제외한다. 링크는 순회하지 않는다.

## 중앙 디스크 정리 전달 및 정기 관리 — 2026-11-01

**후속 정책 우선:** [STORAGE_POLICY.md](STORAGE_POLICY.md)의 A/B/C 분류와 최초 승인 전 삭제 금지가 아래 종전 자동 정리 허용 범위를 제한한다. [STORAGE-AUDIT / REVIEW](../coordination/reports/STORAGE-AUDIT-20261101-RESULT.md)는 신규 실측 기준이다. 기존 파일은 A로 소급하지 않으며 B는 매번 승인, C는 보존한다. 아래 중앙 정리 수치는 역사적 전달 기록으로 유지한다.

사용자 전달문에 따르면 중앙 정리에서 C: 여유 공간이19.48GiB에서52.37GiB로32.89GiB 증가했다. 다른 앱의 활동이 포함될 수 있어 프로젝트별 실확보량으로 분배하지 않는다. just-speak 대상의 직전 분석 크기는 약25.71GiB였으며 이번 채팅에서 재측정하거나 추가 삭제한 수치가 아니다.

삭제된 것은2026-09-30/2026-10-11 과거 사본의 node_modules·Android 컴파일 중간 파일·프로젝트별 Gradle/C++ 캐시와 일부 의존성 연결 자체다. 공용 Gradle caches, wrapper/dists, 종료된 daemon 로그도 중앙 정리에서 제거됐다. 현재 기준 폴더의 소스·node_modules·설정·테스트 자료, 과거 소스/Git/미커밋 변경, build/outputs의 APK/AAB, 키/Firebase·DB/녹음·복구 번들·AVD는 보존됐다고 전달받았다. 전달문의 전후 검증 통과는 중앙 정리의 보고이며 여기서 전체 파일을 다시 조사한 결과는 아니다.

과거 사본은 의존성 재설치/재빌드가 필요할 수 있고 다음 Android 빌드는 Gradle 배포본·라이브러리 다운로드가 필요할 수 있다. 기존 offline cache나 과거 사본의 실행 가능성을 전제로 승인하지 않는다. 현재 설치본을 오래된 사본으로 교체하지 않으며 이번 전달이 설치/다운로드/native 실행 권한을 새로 부여하지 않는다.

사용자의 후속 지시에 따라 **매일10:00(Asia/Seoul)** 이 채팅의 정기 점검을 설정했고, 대용량 검증/빌드 종료 때도 같은 기준을 적용한다. 정리 대상은 workspace 안의 작업이 끝난 재생성 가능한 미사용 캐시·중간 산출물뿐이다. 자료가 없거나 판정이 불확실하면 삭제하지 않는다. 실행 중인 빌드/테스트/Gradle/IDE 작업과의 충돌을 배제할 수 없을 때도 해당 대상을 건너뛴다.

1. AGENTS와 CURRENT/활성 지시서, 보고서·복구 기록을 읽어 보존 범위를 먼저 확인한다. 정기 점검은 새 작업 실행이나 CURRENT 상태 변경을 수반하지 않는다.
2. 제한된 metadata부터 확인해 대상·크기·재생성 방법·미사용 근거를 로컬 기록한다. 파일 내용을 광범위 탐색하지 않는다. 현재 node_modules와 원본 설정은 보존하며 통째로 정리하지 않는다.
3. 소스/Git/미커밋 파일·테스트 입력/증거·APK/AAB/build outputs·AVD·키/Firebase·DB/녹음·backup/복구 번들, benchmark/p1b-stage2, 보고서가 참조한 raw log/fixture·보존 candidate는 제외한다. 폴더 이름이cache/build/artifacts이거나 Git에서 무시된다는 사실만으로 삭제할 수 없다.
4. 재귀 삭제 전 정규 절대 경로가 의도한 workspace 하위이고 보존 파일·link/reparse/hardlink 경계를 포함하지 않는지 확인한다. 확인할 수 없으면 건너뛴다. PowerShell LiteralPath로 대상만 삭제하며 다른 shell로 경로 문자열을 넘겨 삭제하지 않는다. git clean/reset --hard는 사용하지 않는다.
5. 삭제 전후 HEAD·Git 변경 목록과 보호 입력 상태를 비교하고, 대상별 성공/실패·삭제 bytes 및 디스크 여유 변화는 구분해 기록한다. 필요 시 hash로 보호 상태를 대조한다. 정리로 설치/빌드·배포를 자동 시작하지 않는다.

이 정기 작업은 외부 과거 사본·공유 Gradle/SDK/JDK·다른 프로젝트를 탐색/정리하지 않는다. 일일 작업은 변화가 없으면 조용히 종료하고, 실제 정리 결과·실패·사용자 판단이 필요한 항목이 있을 때 알린다. 이번 지침 반영에서는 새 삭제를 실행하지 않았다.

새로 생성되는 artifacts는 기본 Git 제외다. 기존 추적 자료는 계속 버전 관리하며, 새 재사용 테스트 입력은 `tests/fixtures`에 둔다. 필요한 배포·감사 메타데이터만 내용 검토 후 명시적으로 추적한다. 과거 산출물의 일회성 스크립트에는 이동 전 경로가 남아 있을 수 있으므로 재사용 시 보관 목록을 확인한다.

모니터링 초안은 미완성 보관 자료이며 제품에 연결하지 않았다. 폴더 통합과 상품 실험 기능 구현은 별도 변경이다.

## 저장공간 감사·승인 pilot 통합 — 2026-11-01

[최초 감사](../coordination/reports/STORAGE-AUDIT-20261101-RESULT.md)와 [정밀 조사](../coordination/reports/STORAGE-AUDIT-02-RESULT.md)는 삭제0건이다. 이후 [승인 pilot](../coordination/reports/STORAGE-CLEANUP-P1-PILOT-RESULT.md)에서 RAM 파일1건(저장량2,684,420,096bytes)을 정리했다. 볼륨 여유 관측 증가는2,685,038,592bytes이며 전부를 정리 효과로 단정하지 않는다. 원시 JSON·pilot 스크립트는 로컬 보존 및 Git 개별 제외이며 공개 보고서의 경로는 별칭이다. 이번 통합에서 추가 삭제·복원·빌드는 실행하지 않는다. 나머지 정리는 미승인이다.
