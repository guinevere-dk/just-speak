# RELEASE-004 후속 최소 승인서 초안

**DRAFT / NOT_APPROVED / 실행 지시 아님.** 사용자 검토를 위한 범위 제안이다. 새 TASK를 발행하거나 READY를 부여하지 않는다. 현재 AAB_READY=false, 기존 AAB 시도 0/1, 트랙 B와 TASK-026/028 HOLD를 유지한다.

## 권장하는 다음 단계 하나

`release/isolated-play-signing-20261104`의 `7c97e82c1f1623a3f141a647ab0c8f903c2b6c55`에서 **실행기 수명 관리와 공개 입력 검사 계약만 최소 보완하고, 실제 비밀 없는 합성 시험으로 재검토**한다. 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, 버전·의존성 lock·서명 정책·인증서는 그대로 보존한다. CI 신설·앱 기능 개발·원본 앱에 병합은 포함하지 않는다.

## A. 새 승인이 필요한 소스 수정·합성 검증

승인 대상으로 제안하는 파일 범위:

- 기존 `scripts/playIsolatedPreflight.ps1`의 프로세스 호출과 공개 입력 검증.
- 연결이 꼭 필요한 경우에만 `scripts/buildAndroidPlayBundle.ps1`의 해당 호출부.
- Job Object 호출을 위한 **신규 소형 Windows interop helper 한 파일** 및 직접 회귀 fixture/tests. C# 소스와 Windows 기본 API만 사용하고 새 패키지·서비스·설치기는 도입하지 않는다. 실제 helper 이름·diff는 구현 후 검토한다.
- 위 helper 때문에 필요한 source-diff 허용 목록만 정확한 파일 이름으로 갱신한다. 포괄적인 경로 허용이나 원본 앱 변경을 허용하지 않는다.

구현 계약:

1. Windows 10+에서 비상속 Job에 `KILL_ON_JOB_CLOSE`를 설정한다. `STARTUPINFOEX / PROC_THREAD_ATTRIBUTE_JOB_LIST`를 통한 생성 시 Job 배정과 `CREATE_SUSPENDED`를 사용하고, 소속 확인 후 재개한다. 배정 실패·중첩 Job 비호환·지원 API 부재이면 **자식 실행 없이 STOP**한다. 별도의 생성→배정 사이에 supervisor가 죽어 미배정 자식이 남는 방식을 완료로 인정하지 않는다.
2. 상속 handle은 명시적인 표준 입출력 handle만 허용한다. Job handle과 보호 파일 handle은 자손에게 넘기지 않는다. breakaway를 허용하지 않고, `taskkill`·PID 이름 검색·전체 프로세스 열거 후 일괄 종료·비격리 fallback을 사용하지 않는다.
3. timeout·출력 상한·취소·supervisor 강제 종료·직접 자식 정상 종료 뒤 남은 자손을 다룬다. 명시 종료에서는 Job 종료 요청 후 유한 시간 내 active process 0과 보유 process handle 상태를 확인한다. 단순 종료 요청 성공이나 notification 하나를 완료 증거로 삼지 않는다.
4. 가짜 Gradle→가짜 Java→추가 자손, 양쪽 출력 포화, timeout, supervisor crash, 시작/Job 배정 실패, 자손의 handle 상속·breakaway 시도, 정상 부모 종료 후 잔존 자손을 PS5/PS7에서 검증한다. 시험 프로세스는 식별된 fixture만 사용하고 자체 만료 watchdog을 둔다. 기존 raw 증거는 보존한다.
5. Node 검사에서는 고정 lock의 optional peer가 **없어도 되는 의미**를 반영한다. 설치된 항목의 버전·SRI와 필수 edge 검사, 중복·추가 파일 거부는 유지한다. OS/CPU optional package의 제외는 Windows x64 선택 근거와 정확한 목록으로 검토하며, 단순 검사 생략으로 해결하지 않는다.
6. Hermes는 RN/Gradle plugin의 검증된 메타데이터로 실제 선택 좌표를 바인딩한다. 현재 정적 예상은 `com.facebook.hermes:hermes-android:250829098.0.17`이다. 기존 검사기의 `com.facebook.react:hermes-android:0.86.3`를 그대로 강제하지 않는다. 실제 release 해석과 일치하기 전에는 closure 완료를 선언하지 않는다.
7. 실제 Node engine 하한, JDK·SDK·NDK·CMake 선택을 고정 소스와 대조한다. 합성 version 문자열 통과를 실제 도구의 호환성 증거로 사용하지 않는다. 앱 의존성이나 toolchain 선택을 임의로 변경하지 않는다.

**A 승인은 키·DPAPI·실제 Firebase 접근, Gradle 실행, AAB 서명, 설치 권한을 포함하지 않는다.** 구현 후 CODE REVIEW에서 중단한다. Job은 프로세스 수명 관리이며 비밀·파일·네트워크 격리 전체를 보장하지 않는다. 생성 시 Job 배정 API와 지원 조건은 [Microsoft 문서](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-updateprocthreadattribute), Job 수명·상속 한계는 [Job Objects 문서](https://learn.microsoft.com/en-us/windows/win32/procthread/job-objects)를 따른다.

## B. 이미 승인된 공개 입력 준비와 그 한계

기존 [공개 의존성 승인](RELEASE-004-A-PUBLIC-DEPS-AUTHORIZATION.md)의 정확한 lock·공식 HTTPS·검증된 해시·새 격리 경로 범위는 재승인 대상이 아니다. 기존 3,911파일을 재다운로드하지 않고, 이번 RN 980파일 복구도 이미 완료됐다. 기존 캐시와 두 격리 자료 영역은 보존한다.

다음 준비는 공개 의존성 목록과 버전·SRI·공식 SHA가 확정된 항목만 대상으로 한다. 실행 가능한 단일 Node root와 Gradle metadata/cache 구조를 완성할 때도 실제 결과의 파일별 해시·출처·소스 SHA를 기록해야 한다. 설치/lifecycle 스크립트나 credential 요구, 미고정 artifact, 승인 밖 도구 다운로드가 필요해지면 STOP한다. Foojay marker의 SHA-256 확인 실패는 미확정 상태로 남기며 다른 출처나 checksum 없는 파일로 대체하지 않는다.

현재는 실제 release variant·autolinking·전이 POM/BOM/module graph가 완결되지 않았다. **정적 증거만으로 닫을 수 없어 Gradle resolution이 필요하면**, 실행할 공개 전용 source copy·정확한 명령·추가 실행 코드·네트워크 대상·파일 쓰기 경로·상한·비밀 없는 실행 조건을 먼저 제출하고 **별도 승인**을 받아야 한다. 이 초안은 `dependencies`, `help`, `--dry-run` 등 어떤 Gradle 호출도 승인하지 않는다. configuration도 코드를 실행할 수 있으므로 무해한 읽기 전용 검사로 취급하지 않는다.

## C. 별도 승인이 필요한 실제 Firebase 적합성 확인

원본 보호 파일을 지금 읽거나 복사하지 않는다. 필요한 경우 운영자가 지정한 **기존 파일 한 개**만 읽는 별도 승인서를 작성한다. 경로는 비공개 기록에서 정확히 지정하며 공개 문서에는 올리지 않는다. 파일·부모 링크 경계, 최대 64 KiB, 읽기 전후 동일성, 고정 validator/source SHA를 확인한 뒤 동일한 bytes를 메모리에서 검사한다. 키·DPAPI·서명키 접근과 설정 writer 호출은 포함하지 않는다.

공개 결과는 프로젝트·package·app ID·필수 web OAuth의 로컬 검사 boolean, 검증 코드 SHA, opaque receipt ID만 허용한다. 파일만 확인한 단계에서는 Android OAuth/인증서의 현행 관계를 `bindingChecked=false`로 남긴다. 별도 승인된 권위 있는 등록 자료와 비교하기 전에는 binding 일치 판정을 내리지 않는다. 실제 값·파일 경로·파일 해시는 비공개로 보관한다. 이후 사용 시 동일 입력 bytes와 코드 SHA를 다시 바인딩하며 과거 boolean만 재사용하지 않는다.

파일 모양 검사는 API key 소유·제한, OAuth 현행 등록·활성화, 실제 서명 인증서와 Android client 관계를 증명하지 못한다. 필요하면 정확한 Firebase/Cloud/Play 계정·앱·읽기 전용 화면을 별도 승인한다. 앱 서명 인증서와 업로드 인증서는 구별하고, SHA-256에서 SHA-1을 유추하지 않는다. 이번 작업은 콘솔에 접근하지 않았다.

## D. 실제 서명 전 별도로 닫아야 하는 환경·로그 조건

Job을 도입해도 실행 중 자손이 받은 비밀 환경변수는 보인다. Gradle이 생성하는 Node/compiler/native 자손에게 불필요한 signing 변수가 전달되지 않는지, 도구가 자체 파일·daemon log·crash dump에 기록하는지 합성 canary로 검사해야 한다. 출력 캡처 상한과 문자열 지우기만으로 파일·네트워크 노출 또는 managed-memory 소거를 보장하지 않는다.

실제 실행 전에는 쓰기 경로·상속 환경·private 로그 보존/접근 경계가 검토돼야 한다. 빌드 후 Gradle cache/history는 보호 입력 경로·파생값을 포함할 수 있으므로 공개 cache로 재분류하거나 전체 manifest를 Git에 올리지 않는다. 현재 사용자 ACL 변경·광범위 OS 격리 변경도 승인하지 않는다.

**A 코드 보완 → 독립 검토 → 공개 closure/보호 입력·출력 게이트 확인** 순서를 권장한다. 이후 실제 빌드·서명 재개는 별도 명시 지시가 있어야 한다. 기존 AAB 0/1은 이 준비·합성 검증으로 소진되지 않는다. 트랙 B, TASK-026/028, Play 게시, Render 배포, 실구매·유료 AI는 계속 HOLD/금지다.
