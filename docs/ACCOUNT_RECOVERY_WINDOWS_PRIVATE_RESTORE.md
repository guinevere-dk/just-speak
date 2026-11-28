# Windows private 복원 후보

`invokeWindowsPrivateRestore.ps1`는 PC 암호문을 **새 로컬 출력**에 복원하는 검증 후보다. 실제 운영 데이터 검증에는 명시적 `windows-private` 모드만 사용한다. 기존 `linux-private` 보호 조건은 유지하며 `synthetic-only`는 저장소 artifacts의 가짜 키·합성 DB 시험 전용이다.

최소 실행환경은 기존 Windows x64, PowerShell 7, Node 24, better-sqlite3와 TypeScript다. 설치·다운로드·앱 서버·HTTP listener·provider 호출은 없다. 현재 후보 시험은 기존 Node 24.15.0/SQLite 패키지 13.0.3으로 수행했다. 다른 실행기·모듈을 자동 취득하거나 대체하지 않는다. 실행 전 검토한 도구·dependency·요청 명세의 커밋/해시를 외부 실행 기록에 고정해야 한다.

```powershell
pwsh -NoProfile -NonInteractive -File scripts/recovery/invokeWindowsPrivateRestore.ps1 `
  -RequestFile <승인된-로컬-명세.json> -TrustedRequestSha256 <명세의-독립-검증-SHA256> `
  -ExecutionMode windows-private
```

요청 JSON은 `generation`, `directory`, `outputDirectory`, `root`, `keyFile`, `baseline`, `trustedBaselineSha256`, `trustedReceiptSha256`, `limits`만 포함한다. 키 본문은 포함하지 않는다. baseline은 캡처 시 외부에 별도 보존한 정확한 파일 hash/bytes·SQLite schema hash/table counts여야 하며, 복원할 암호문에서 새로 만들어 신뢰하지 않는다.

실제 모드의 경로는 다음으로 고정된다. generation은 새 키 준비 세대와 일치해야 한다.

- 암호문: `C:\MyOPIcBackups\server\<generation>`
- 키 입력: `C:\MyOPIcRecoveryKeys\<generation>\recovery-keys.json`
- 신규 복원: `C:\MyOPIcRestoreChecks\<generation>`

wrapper는 새 복원 부모를 private DACL로 만들거나 기존 private 부모만 검증한다. 이미 존재하는 세대 출력은 거부한다. 조상·부모 디렉터리의 delete-share를 차단한 handle을 유지한다. 별도 native metadata helper는 디렉터리의 protected DACL, 파일 owner/상속 DACL, no-follow file handle, reparse와 link count를 확인한다. Node의 mode bits만으로 Windows private 경계를 통과시키지 않는다. 추가 SQLite 설정은 connection-local `temp_store=MEMORY`이며, 원본 DB 변경·checkpoint·VACUUM·migration은 없다.

키는 private ACL/no-follow로 읽고 새 자식의 stdin에만 전달한다. 명령행·환경값·임시 파일·출력으로 키를 전달하지 않는다. 자식 환경은 고정 Windows 경로만 허용하고 기존 OpenAI/Render/Firebase 환경값을 복사하지 않는다. 출력은 안전한 결과·영수증 hash 또는 고정 실패 코드다. DB 파일·키 파일 본문, schema·row 내용은 출력하지 않는다. 가변 키 버퍼는 지우지만 immutable JSON/Base64 문자열의 완전한 메모리 제거는 보장하지 않는다.

이것은 **운영 원본과 분리된 private 파일 복원**이며 독립 OS sandbox가 아니다. 동일 사용자/관리자에 의한 동시 ACL·파일 변경을 모두 차단하지 않는다. 네트워크 호출 코드가 없고 앱 runtime도 시작하지 않지만 OS egress 차단은 구현하지 않았다. 따라서 결과는 `WINDOWS_ACL_VERIFIED_NOT_OS_ISOLATION`, `osIsolation=false`, `networkOsEnforced=false`를 유지한다. 엄격한 OS 격리/egress 차단이 승인 조건이라면 이 후보로 실행 조건을 대신 충족했다고 판정하지 않는다.

전체 인증과 실제 SQLite integrity/FK/schema/count/hash 대조 후에만 성공을 반환한다. 실패·중단 산출물은 삭제하지 않는다. marker만으로 성공을 인정하지 않고, 성공 반환과 반환 receipt digest를 외부에 독립 보존한 증거가 모두 필요하다. 시간 제한 시 자식 트리 종료를 요청하지만 Job Object sandbox/호스트 crash에 대한 프로세스 수명 격리를 주장하지 않는다. 폰 키 보관·독립 복구 확인과 운영 전체 writer fence는 별도 증거이며 이 후보가 자동 승인하지 않는다.

이번 구현·시험은 artifacts 내부 합성 SQLite/고정 가짜 키만 사용했다. 실제 키·DB·운영 경로 접근 및 실제 복원은 0이다.
