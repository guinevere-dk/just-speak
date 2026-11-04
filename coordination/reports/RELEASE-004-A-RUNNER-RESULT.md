# RELEASE-004-A-RUNNER — 격리 서명 실행기 소스 수정 결과

작성일: 2026-11-04 KST. 상태: **REVIEW / SOURCE_PATCH_ONLY**. **WRAPPER_PATCH_TESTED=true (합성 범위만), AAB_READY=false**. 실제 빌드·서명 승인 사용 없음. ChatGPT 검토 대기이며 자체 PASS 판정이 아니다.

## 기준과 분리

- 지시/승인 기준 협업 커밋: `683e47abdb224c47c024005ea9001e32c4a95f9d`.
- 작업 지시: [RELEASE-004-A-RUNNER](../tasks/RELEASE-004-A-RUNNER.md), [사용자 승인](RELEASE-004-A-RUNNER-AUTHORIZATION.md).
- 코드 브랜치: `release/isolated-play-signing-20261104`. 앱88 기준 `0e632c59d775e072936044d5dce247ae74fb8cc2`에서 별도 managed worktree를 사용했다.
- 구현 커밋: **`7c97e82c1f1623a3f141a647ab0c8f903c2b6c55`**. `git push origin HEAD:refs/heads/release/isolated-play-signing-20261104` 성공 후 `git ls-remote --heads`의 동일 SHA를 확인했다.
- 원본 `release/minimal-88-20261103`과 서버 `release/account-p0-completion-20261104`는 변경하지 않는다. 협업 브랜치에는 보고서와 CURRENT만 반영한다.
- 지정 모델은 GPT-6 Astra / Ultra. 구현·테스트 작성·독립 보안 검토를 해당 모델로 위임했다. 상위 세션의 모델을 변경했다고 주장하지 않는다.

## 수정 범위

변경 파일은 아래 5개로 한정했다.

| 파일 | 변경 |
|---|---|
| `scripts/buildAndroidPlayBundle.ps1` | 명시적 격리 옵션, 선행 공개 검사, 자식 환경/로그 분기. 기존 기본 호출은 보존 |
| `scripts/playIsolatedPreflight.ps1` | 공개 입력·source·경로·Node/Maven graph·Gradle ZIP·tool metadata 검사와 제한된 출력 수집 helper |
| `tests/security/internalPlayBuildWrapper.test.ts` | 기존 7개 회귀 보존, 파서 및 격리 경로/부정/로그 검증 |
| `tests/security/androidSigning.test.ts` | 기존 인증서 구분 및 Gradle/Firebase/서명 검증 코드 보존 확인 |
| `tests/helpers/playIsolatedFixture.ts` | 가짜 키·모의 Gradle·공개 입력 fixture와 보호 입력 접근 계측. 제품 코드에는 테스트 우회 없음 |

격리 모드는 명시적 Gradle home·공개 manifest·source SHA·manifest SHA를 요구한다. 공개 입력과 source/경로/출력/환경 검사가 완료되기 전에 키·DPAPI·Firebase 내용을 읽지 않도록 한다. 일반 기존 호출의 기본 경로, Play 인증서 및 Gradle/Firebase 검증 정책은 보존한다.

공개 manifest는 검토자가 별도로 검증·승인해야 할 입력이다. SHA를 전달하는 행위 자체가 의존성의 공개성·완결성에 대한 독립 증명은 아니다. 실제 Node/Maven 전체 입력은 아직 준비되지 않았으며 이전 공개 의존성 manifest를 완전한 실행 승인으로 취급하지 않는다.

새 옵션은 `IsolatedGradleUserHome`, `PublicDependencyManifest`, `ExpectedSourceSha`, `ExpectedManifestSha256`이다. 하나라도 명시하면 격리 모드이며 빈 값을 전달해 기본 경로로 빠질 수 없다. 새 모드의 고정 공개 영역은 해당 checkout의 `artifacts/release-004-isolated/{gradle,tools,native}`와 `public-dependencies.json`, `node_modules`다. 이 작업에서 실제 빌드용 영역을 채우지 않았다. source SHA는 이후 확정된 코드 HEAD와 검토된 manifest 양쪽에 바인딩해야 한다.

고정 브랜치·clean HEAD·기준88 대비 허용 파일 외 변경, 숨겨진 index 상태, Git 실행 필터/include, 교체 객체, 현재 디렉터리 실행 파일, 외부 환경 주입을 검사한다. PowerShell의 알려진 기본 모듈 경로는 cmdlet 사용 전에 해당 호스트 내장 Modules만 남기고 종료 시 복원한다. Windows PowerShell 5의 npm lock 빈 루트 키는 크기/깊이 제한이 있는 dictionary 파서로 보존한다.

소스 루트·상위 경로, 검사한 공개 입력 트리와 보호 입력의 link/reparse는 계속 거부한다. 모든 tracked source leaf의 독립성까지 증명한 것은 아니다. 예외는 OS에서 얻은 정확한 `System32/cmd.exe`의 Windows servicing hardlink뿐이다. 이 파일도 모든 상위 경로와 leaf의 reparse를 거부하고 검토된 manifest SHA를 대조한다. OS 실행 파일은 격리 payload 바깥의 명시적 신뢰 의존성이다. OS 실행 파일 복사나 링크 생성은 하지 않았다.

새 자식 환경은 상속값을 지운 뒤 허용 목록과 검증된 도구 경로만 설정한다. wrapper가 수집하는 stdout/stderr는 스트림당 1MiB로 제한하고 공개 로그에는 고정 exit/result code만 남긴다. 이는 OS 접근 차단이나 자손 프로세스 전체 격리를 뜻하지 않는다.

## 합성 검증

최종 코드와 테스트 tree를 검증한 뒤 위 구현 커밋으로 보존했다. 실제 키·DPAPI·Firebase 대신 명시적인 가짜 바이트만 사용하고, 모의 Gradle 배치 파일은 실제 Gradle/Java를 호출하지 않는다. fixture의 Git 응답과 공식 배포본 pin 대체, link 메타데이터 가정은 테스트용 복사본에만 적용했다. 제품 실행기에는 테스트 우회 인자를 추가하지 않았다.

| 최종 검사 | 결과 |
|---|---|
| `ps5-final-02`: 두 security Jest suite, Windows PowerShell 5 | **89 passed / 0 failed / 0 skipped**, 2 suite 통과 |
| `ps7-final-02`: 동일 suite, PowerShell 7 | **90 passed / 0 failed / 0 skipped**, 2 suite 통과. PS5·PS7 parser 두 행 때문에 1개 많음 |
| TypeScript `--project <EVIDENCE>/tsconfig.targeted.json --noEmit` | 직접 변경한 테스트/fixture 3개 strict 검사 통과. 앱 전체 타입 검사는 실행하지 않음 |
| 기준 workspace의 `npm run workspace:check` | 협업 브랜치·1.1.9(88)·v82 ancestor 통과 |
| `git diff --check`, stage 후 `git diff --cached --check` | 통과 |
| 기준88 대비 앱/Android/의존성/asset diff 및 허용 파일 목록 | 제품 파일 변경0, 실행기/직접 테스트 5개만 변경 |
| 추가한 행·신규 파일의 민감정보/개인 절대경로/삭제 명령 검사 | 검사 패턴 발견0. 가짜 password/token은 synthetic임을 코드에 명시 |
| 독립 GPT-6 Astra / Ultra 소스 검토 | 초기 발견 사항 보완 확인. 아래 실제 실행 차단 사유는 유지 |

두 shell의 합계는 **179회 테스트 실행**이며 서로 다른 179개 기능을 의미하지 않는다. 최종 Jest 명령은 기존 설치본의 `jest/bin/jest.js --config <EVIDENCE>/<run>/jest.config.json --runInBand --no-cache --runTestsByPath tests/security/internalPlayBuildWrapper.test.ts tests/security/androidSigning.test.ts --testTimeout=60000 --json --outputFile <EVIDENCE>/<run>/jest.json`이다. `<EVIDENCE>`는 기준 workspace의 Git 제외 경로 `artifacts/release-004-a-runner-tests-20261104`다. 테스트 rootDir은 신규 runner checkout, TEMP/cache는 실행별 신규 경로이며 패키지 설치·링크는 사용하지 않았다.

원시 JSON/로그는 로컬 경로를 포함하므로 Git에 올리지 않고 위 증거 영역에 보존했다. 최종 `jest.json` SHA256은 PS5 `03297c3d021101fa9323d9ae3c3d217b495f1084bbd820a967aa2f53cb17bf93`, PS7 `cc696bf716e328a2f1926dedb0afaf2e65578e0b9d2b5e194ac12409a2ef7b1d`다. 요약·저장공간 측정은 같은 영역의 `final-validation.json`에 보존했다.

필수 부정 사례는 격리 옵션 누락/명시적 빈 값, 다른 SHA/branch/dirty/숨김 index/제품 변경, 상대·탈출·UNC·owner home 경로, reparse/hardlink, 잘못된 manifest/hash/출처/Gradle cache slot, Node 루트·전이 edge와 Maven edge 누락, ZIP와 추출 파일 불일치, 출력 충돌, Git/module/JVM/Node 환경 주입을 포함한다. 각 사례의 **해당 거부 코드**, 보호 입력 내용/해시/복호화0, fake Gradle0을 확인했다. 공개 사전검사 거부 사례는 보호 경로 메타데이터 접근도0이다. 보호 파일의 동일 경로 여부를 확인하는 사례만 메타데이터 조회를 허용하며 내용/해시/복호화는0이다.

정상 합성 사례는 가짜 키 hash2·가짜 credential content1·가짜 복호화1 이후 fake Gradle이 **의도적으로 exit2**로 종료한다. 정확한 격리 home·5개 selector·88·ARM64·offline 인자를 확인하고, 두 raw stream의 가짜 password/token/email/path가 terminal/공개 로그에 없음을 검증했다. oversized stdout은 고정 `PLAY_ISOLATED_CHILD_OUTPUT_LIMIT`로 중단했다. 실 AAB 생성·서명 후 검증에 도달한 시험은 아니다.

초기 실행 기록도 덮어쓰지 않았다. probe01은 테스트 전용 ts-jest 설정의 Expo extends 탐색 오류로 테스트0개였고, probe02~05는 fixture/새 gate, PSModulePath 초기화, OS cmd hardlink, PS5의 빈 JSON root key 문제를 확인하는 과정에서 실패했다. probe06의 정상 합성·parser 2개는 통과했다. 최초 전체 PS5의 87/89 결과 중 실패2는 PowerShell module autoload가 테스트 해시 계측 함수를 덮어쓴 문제였다. 복사본의 호출을 고유 계측 이름으로 바꿔 정확한 hash2 기대값을 유지한 뒤 최종 89/89로 검증했다. 첫 PS7 전체90/90도 보존했고 같은 최종 계측으로 다시90/90을 확인했다.

실제 Windows 계정의 USERPROFILE은 가장하지 않는다. 테스트 도구는 기존 공개 설치본을 읽기 전용으로 사용하고 새 fixture·TEMP·Jest cache만 작업별 격리 경로에 기록한다. 기존 소스/캐시/보호 파일에 대한 삭제·교체·링크를 수행하지 않는다.

## 실제 실행 및 남은 차단

| 항목 | 횟수/상태 |
|---|---|
| 실제 Gradle/Java/native 앱 빌드 | 0 |
| 실제 Play 키·DPAPI·보호 Firebase 내용/해시 읽기, 복호화 | 0 |
| AAB 서명·keytool/jarsigner·기기 설치 | 0 |
| 다운로드·CI·Play/Render 변경·유료 AI·실구매 | 0 |
| 원본 앱/캐시/보호 입력 변경·기존 파일 삭제 | 0 |
| 기존 AAB 실행 승인 | 0/1 미소진 |
| 실제 AAB_READY | false |
| 트랙 B / TASK-026 / TASK-028 | HOLD 유지 |

전체 Node 전이 의존성, Maven React Android/Hermes/Foojay 및 공개 전이 의존성, 실제 Firebase 바인딩과 native toolchain/로그 경계의 운영 검증은 미완료다. 합성 테스트 성공은 실제 빌드·서명 가능 판정이 아니다. 신규 빌드·서명·설치 또는 다음 TASK를 시작하지 않는다.

특히 다음 실행 차단 사유를 유지한다.

1. **P1 — 자손 프로세스 종료 미보장:** timeout/출력 제한 시 직접 프로세스만 종료한다. Java 등 자손이 비밀 환경을 가진 채 남지 않는다는 보장은 없다. 이번 최소 소스 수정에서 TASK-026 계열 native 격리 실행기를 새로 구현하지 않았다. 실제 실행 전에 별도 해소·검증이 필요하다.
2. **의존성 증명 한계:** manifest의 전체 출처·Gradle/plugin root는 외부 검토에 의존한다. helper는 선언된 Node/Maven edge와 파일을 대조하고 parent 및 일부 해석 불가 형태를 거부한다. 모든 BOM·동적 버전 의미까지 해석하거나 거부하는 일반 Gradle resolver는 아니다. 복잡한 버전 해석·전체 root와 완결성은 별도 검토가 필요하며 실제 공개 closure는 미완료다.
3. **Firebase 및 native 미검증:** 선행 검사는 서로 다른 외부 파일의 경로 메타데이터까지만 확인한다. 실제 project/package/OAuth 검사는 기존 Gradle 정책에 남아 있으며 이번에는 보호 내용을 읽지 않았다. 도구가 자체 생성하는 로그·파일의 전체 쓰기 경계도 실증하지 않았다.

기존 upload certificate `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0`, `com.justspeak.app`, `1.1.9(88)`, 다섯 selector, ARM64와 offline/no-daemon/no-configuration-cache 조건을 유지했다. 앱 기능·개인정보 고지·Gradle 정책·dependency lock·Android metadata는 기준88과 동일하다. 현재 공개/운영 출시는 계속 NO_GO다.

## 보존과 저장공간

이 작업의 managed worktree와 합성 fixture·검증 로그는 후속 검토 증거(C등급)로 보존한다. 기존 캐시/과거 산출물은 재귀 조사하거나 삭제하지 않았다. 새로 만든 영역만 metadata로 측정했고 reparse를 따라가지 않았다. 아래는 2026-11-04 12:40:57 UTC 측정이며 측정 receipt 자체를 쓰기 전 수치다.

| 신규 영역 별칭 | 파일 수 | 논리 bytes | 보존 |
|---|---:|---:|---|
| NEW_RUNNER_WORKTREE | 14,507 | 53,544,601 | 코드·합성 fixture 포함, 원본 앱88와 별도 checkout |
| FIXTURES_SUBSET_OF_WORKTREE | 13,056 | 20,534,266 | 위 worktree에 포함된 부분집합. 중복 합산 금지. `artifacts/release004-runner/{test-fixtures,fx}` |
| JEST_AND_STATIC_EVIDENCE | 164 | 3,479,561 | 기준 workspace의 위 EVIDENCE 경로. 초기 실패/최종 결과 모두 보존 |

측정 범위의 skipped reparse는0이다. 신규 runner checkout의 실제 `node_modules`는 없으며, fixture 내부의 작은 가짜 패키지만 생성했다. 기존 canonical 테스트 도구는 읽기 전용으로 사용했다. 기존 캐시·공개 staging·서명 입력의 용량은 이 작업에서 다시 측정하지 않았다.

**삭제 파일0·삭제 bytes0.** C: 여유 공간은 테스트 전 57,857,130,496bytes에서 측정 시 62,862,258,176bytes로 바뀌었다. 다른 작업의 변화가 포함될 수 있으며 이 작업의 확보량으로 해석하지 않는다. 이 before 값은 managed worktree 생성 전 기준도 아니다. 기존 동일 범위의 전후 실측은 없으므로 전체 작업의 물리 할당량/확보량 증감은 판정하지 않는다. 원시 증거와 실패 fixture의 자동 정리·재사용은 하지 않는다.

**SOURCE_PATCH_ONLY / AAB_READY=false / BUILD_SIGN_INSTALL=0 / PRODUCTION_NO_GO / TASK-026 HOLD / TASK-028 HOLD.**
