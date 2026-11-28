# PC 복구 키 준비

`scripts/recovery/preparePcRecoveryKeys.ps1`는 서비스의 기존 키·DB·환경값을 읽지 않고 신규 snapshot 암호화 키와 wrapping 키를 각각 CSPRNG 32byte로 준비한다. 두 키는 서로 달라야 한다. 이 단계의 generation은 **백업에 아직 결속되지 않은 준비용 식별자**다.

검토된 실행 명령은 일반 사용자 PowerShell 7에서 다음과 같다. 인자나 환경값으로 키·경로를 전달하지 않는다.

```powershell
pwsh -NoProfile -NonInteractive -File scripts/recovery/preparePcRecoveryKeys.ps1
```

CLI 대상은 새 `C:\MyOPIcRecoveryKeys\pc-<UTC시각>-<난수식별자>\recovery-keys.json` 한 파일이다. root가 이미 있으면 재사용·덮어쓰기·권한 변경 없이 거부한다. 파일에는 version, purpose, generation, mode와 두 Base64 키가 포함된다. Base64는 암호화가 아니며, 이 파일은 Windows ACL로 보호하는 평문 JSON이다. **이 JSON 자체가 비밀 파일**이다. Git·보고서·채팅·클립보드 로그에 본문이나 키/파일 해시를 남기지 않는다. 파일 경로와 크기만 사용자에게 알린다.

기존 private directory 도구로 current user/SYSTEM/Administrators만 허용한 protected DACL을 생성 시점부터 적용한다. 기존 조상과 신규 디렉터리 handle은 delete 공유를 허용하지 않아 사용 중 경로 rename을 막는다. 파일은 CreateNew/FileShare.None으로 열고 DACL·소유권·실제 Windows link count를 확인한 후 키를 생성·기록하고 `Flush(true)`한다. 저장 내용은 동일 handle과 OPEN_REPARSE_POINT/share0 재열기에서 다시 검사한다. reparse·hardlink·교체·권한 이상은 거부한다.

이 경계는 동일 사용자나 관리자에 대한 OS 격리가 아니다. 다른 프로세스 접근·동기화가 없는 로컬 보관 조건을 운영자가 유지해야 한다. 가변 byte 배열은 종료 시 지우지만 .NET의 immutable JSON/Base64 문자열까지 완전히 zeroize한다고 주장하지 않는다. 실패 시 빈 파일·부분 또는 완전한 JSON이 남을 수 있으며 자동 삭제·재시도하지 않는다. **파일 존재만으로 준비 성공을 판정하지 않고 성공 반환 영수증을 별도로 확인한다.**

폰으로 해당 파일을 별도 복사하고 보관 확인을 받는 절차는 아직 실행하지 않는다. `phoneCopyVerified=false`, `backupReady=false`다. 아직 서버 키 envelope, 암호화 백업, PC 수신, 격리 복원이 수행된 것도 아니다. PC 복사본은 폰 보관 확인 후에도 별도 삭제 승인 없이 삭제하지 않는다.

dot-source 합성 API는 저장소 `artifacts` 하위 신규 fixture와 고정 가짜 32byte 두 개만 사용한다. production mode는 dot-source에서 거부한다. 합성 영수증은 `keysGenerated=0`, `keyMaterialCount=2`로 구분한다. 테스트는 기존 사용자 파일을 삭제하지 않고 성공·실패 fixture를 보존한다.
