# RELEASE-004 — 백업 수신 도구 설치 REVIEW

**REVIEW / CLIENT_PREPARED_NO_TRANSFER.** 사용자 “설치 허용할게. 니가 설치해”의 명시 승인으로 이전 설치 금지 차단을 해소하고, Magic-Wormhole **0.24.0**을 프로젝트 전용 Python 환경에 설치했다. 이전 자동 승인 거부 기록은 보존했으며 이번 새 승인을 받아 실행했다.

앱·서버 코드 변경은0이다. 복구 후보 `a9b22adea4a5b29e4551796b6ab9ba5a15c32ea1`와 직전 보고 `3d3d1ce2399b4284b2e45db48332342b52f6b316`을 보존한다. [전체 패키지 출처·해시·검증 영수증](RELEASE-004-BACKUP-TRANSFER-CLIENT-EVIDENCE.json).

## 실제 설치와 검증

- 실행: `python -I artifacts/wormhole-client-20261116-110432-40568/prepare.py`, **1회 성공**, 2026-11-16 12:01:26–12:02:01 KST, **34.702초**. 기존 installer/guard SHA를 실행 전에 대조했다.
- 위치: 후보 worktree의 `artifacts/wormhole-client-20261116-110432-40568/venv`. 실행 파일은 `Scripts/wormhole.exe`이며 해당 경로를 명시해서 사용한다. 시스템 PATH 등록·전역 Python 변경·시스템 패키지 공유0.
- Python **3.13.6**, `include-system-site-packages=false`. 공개 wheel **32개 / 19,038,905bytes**를 공식 `pypi.org`, `files.pythonhosted.org` HTTPS에서 취득했다. 원시 네트워크 전체 수신량은 별도 계측하지 않았으므로 이 파일 바이트와 같다고 주장하지 않는다.
- main wheel 고정 SHA256: `312d7d55cba76fe443fd207b1e006d12b7c56699961ed6dce46bed765945e712`. 모든 wheel의 공식 버전별 PyPI metadata와 파일명·SHA256·크기·yanked 여부를 대조했다. source build·기존 cache 사용·임의 버전 우회0.
- 검증 후 `--no-index --require-hashes --only-binary=:all:`로 **오프라인 설치**, `pip check` exit0, `wormhole --version`의 **magic-wormhole 0.24.0**, `--help`의 send/receive 확인이 모두 통과했다.
- 별도 설치 후 metadata 대조에서 고정32개 distribution의 버전이 모두 일치했다. 기본 venv의 pip25.2를 더해 총33개이며 추가 예상 밖 package0. 두 실행 파일은 일반 파일임을 확인했다.
- requirements lock SHA256: `69e2db675a4ee18321d3e2f15fae1f4a63238a8e8905b8cb6adddc4a3aa3b564`.
- 원시 설치 영수증 SHA256: `5d359acb9fc13e84fb84bd36fd8d71dac84e0b7be4ba4c2d6be5e74ce3d0c09e`.

공식 배포본 해시 대조는 독립 소스 코드 감사나 OS 네트워크 강제 격리 증거가 아니다. TLS·host·proxy guard와 깨끗한 child 환경은 유지했다. 설치 후 도구 실행 확인은 실제 전송 성공과 구분한다.

## 보존과 남은 단계

설치 폴더 한정 metadata 측정: **4,008파일 / 93,052,390bytes**, 직전 준비 파일14,783bytes 대비 논리 증가93,037,607bytes. 링크 순회0, 삭제0. wheelhouse·lock·installer·영수증과 전용 venv는 후속 백업에 필요한 입력이므로 보존한다. 전체 드라이브 재귀 조사나 재해시는 하지 않았다.

실제 전송 세션·서버 명령·운영 DB/보호 키/기존 PC 키 읽기·실제 백업·복원·Render/Play 변경·유료 AI는 모두0이다. PC 키/백업 목적지, 기존 미커밋 자료와 앱·서버 소스는 보존했다. 정본 `workspace:check`는 `70a5cbafe3956713871b3e15f675eae694721564`에서 PASS였다.

**전송 도구 설치 차단은 해소됐다.** 다음은 비민감 합성 전송과 서버의 기존0.12.0 호환 확인 후, 실제 목록·키 결속을 검증한 암호화 백업 수신·별도 복원이다. 현재 `BACKUP_READY=false / RESTORE_READY=false`와 기존 공개 배포 HOLD는 유지한다. 이번 설치를 실제 복구 성공으로 판정하지 않는다.
