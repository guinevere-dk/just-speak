# RELEASE-004 — PC·휴대폰 보관 준비 결과

- 상태: **REVIEW / PC_KEY_PREPARED / PARTIAL**.
- 구현: `codex/account-recovery-01` / **dce8f74e77ac32aba5490a67a616c008a7c9d9a3**.
- 사용자 선택: 기존 비밀번호 관리자는 없으며 외부 사이트 대신 PC·휴대폰에 분리 보관한다. “컴퓨터 보관시키고 위치 알려줘”, 이어 “해야할걸해라” 지시로 새 백업용 키의 PC 준비를 진행했다.
- [구조화 증거](RELEASE-004-PC-PHONE-KEY-PREP-EVIDENCE.json) · [코드](https://github.com/guinevere-dk/just-speak/commit/dce8f74e77ac32aba5490a67a616c008a7c9d9a3) · [휴대폰 전달 안내](https://github.com/guinevere-dk/just-speak/blob/dce8f74e77ac32aba5490a67a616c008a7c9d9a3/docs/ACCOUNT_RECOVERY_PC_PHONE_HANDOFF.md).

## 실제 PC 저장 완료

2026-11-16 **11:05:30 KST**, 검토된 CLI를1회 실행해 아래 파일을 신규 생성했다.

`C:\MyOPIcRecoveryKeys\pc-20261116t020530-451a828b\recovery-keys.json`

- 실제 파일1개, **295bytes**, 신규 폴더2개.
- 서로 다른 새 CSPRNG32byte 키2개: snapshot 암호화용·서비스 데이터 키 봉투용 wrapping key.
- 생성 시점부터 현재 사용자/SYSTEM/Administrators만 허용하는 private DACL. 기존 권한 변경0.
- CreateNew·FileShare.None·디스크 flush·handle identity·실제 link count1·재열람 내용 일치 검증 PASS.
- 재열기에서는 OPEN_REPARSE_POINT를 사용해 링크 추적을 거부한다. 생성 후 별도 metadata/디렉터리 ACL 확인도 PASS.
- 키·키/파일 해시를 출력하지 않았다. 실제 키 파일은 Git·보고서에 포함하지 않는다. 이 파일은 **Windows 권한으로 보호한 평문 JSON**이며 Base64는 암호화가 아니다. 같은 사용자·관리자에 대한 OS 격리는 아니다.

이는 **새 백업용 키 준비**다. 운영 서버의 기존 키를 읽거나 교체한 것이 아니다. 준비 generation은 실제 백업에 아직 결속되지 않았다. 성공 반환 영수증을 별도 보존했고 파일 존재만으로 성공 처리하지 않았다.

기존 암호문 보관 폴더는 `C:\MyOPIcBackups\server`다. 이곳에는 기존44bytes 확인용 probe만 있으며 **실제 서버 백업 파일은 아직 없다**. 휴대폰 복사·재열람 확인도0회다. PC에 키가 있다는 사실을 독립 키 보관 완료로 표시하지 않는다.

## 구현·검증

| 항목 | 결과 |
|---|---|
| PS7 키 준비 합성 시험 | **27 PASS / 0 FAIL**. fixed fake keys만 사용, 실제 생성과 구분 |
| 경계 시험 | 기존 경로/파일 보존·모드/경로 거부·같은 키/손상/역할 뒤바뀜 거부·실제 hardlink/부모 junction/동일 inode symlink 거부·ACL/출력 비밀 차단 |
| 독립 검토 | 재열기 leaf symlink 문제 발견 후 native no-follow 수정 및 실제 회귀로 해결. 최종 추가 blocker 없음 |
| PowerShell 구문·diff·명시 파일 민감정보 검사 | PASS |
| 정본 workspace | `npm run workspace:check` PASS, `ec3c6e7c9520bb7a5c199ee621b9e2eaad165765`, 1.1.9(88) |
| cold 운영 loader factory | Account/Gateway 두 역할의 실제 production factory 생성·HOLD 호출 거부 PASS. runtime/native/env/DB 접근0. Windows 공개 입력 검증이며 Linux CLI 실행 아님 |

합성27시험의 원시 결과는 해당 실행 도구의 JSON 출력으로 보존돼 있다. 별도 raw JSON 파일이 있는 것처럼 해시를 만들지 않았다. 코드 파일 SHA256은 `f77c67d22d8d0230b6fca825abfe3ef416738a67c71fc912d1bf661b8bacab45`, 시험 파일 SHA256은 `834f04850777df12f7da8f77084ce82f16fa05fd7f2ad5fc27c2fccb218466d1`이다.

cold factory 보충 검증은 기존 helper `c5c8c3cd79c98d97d5dcebb804d680d05a3c92d5`를 사용한 공개 메모리 패키지다. 새 키 구현이나 Linux 실행 증거와 혼동하지 않는다. 원시 증거 SHA256 `f7f7e9c04ad0a0709525c8cd23266c6ab5d72c0974c64829105d36f4f30e43e2`.

## 서버 전송 도구 준비와 자동 승인 거부

기존 SSH timeout을 반복하지 않고 Render가 공식 지원하는 [Magic-Wormhole 전송](https://render.com/docs/disks#magic-wormhole)을 확인했다. 현재 PC의 Python3.13.6/pip25.2/venv는 있으나 해당 Python과 PATH에는 클라이언트가 없다.

공개 `magic-wormhole==0.24.0` 및 필수 wheel을 프로젝트 전용 venv에만 준비하는 실행안을 작성했다. 기존 Python/PATH/cache를 변경하지 않으며 공식 PyPI/file-host만 사용하고 환경의 pip 설정·프록시·개인 index를 제외한다. wheel 전체 공식 digest/크기를 대조한 뒤 `--no-index --require-hashes`로 로컬 설치하고 버전·도움말까지만 확인한다. 실제 전송 세션·서버 명령·DB/키 전송은 이 준비 범위에 포함되지 않는다.

**자동 승인 검토가 실제 실행을 CreateProcess 이전에 거부했다.** 정확한 사유:

> This executes a PyPI download and installs packages into a new venv, but the current retained user instructions explicitly prohibit installation/downloads at this stage.

따라서 **venv 생성·wheel 다운로드·설치·전송 모두0회**이며 우회·재시도0이다. 현재 세션의 범위가 반영되지 않았다는 추정은 사실로 단정하지 않는다. 구체적인 다운로드·설치 범위에 대한 사용자 확인을 요청했다.

실행안의 안전한 독립 부분은 완료했다: Python 구문 검사와 공개 URL/HTTPS/TLS/proxy/오프라인 요청 거부의 **17개 합성 시험 PASS**, 실제 네트워크 호출0. 이는 함수 경계 검사이며 OS 네트워크 격리나 실제 pip 호환성 증거는 아니다. 최초 PyPI 해시 대조도 코드 안전성 자체를 보증하지 않는다.

준비 스크립트와 거부 원본 영수증은 `artifacts/wormhole-client-20261116-110432-40568`에 로컬 보존한다. main wheel의 공식 SHA256은 `312d7d55cba76fe443fd207b1e006d12b7c56699961ed6dce46bed765945e712`다. 실제 패키지는 아직 취득하지 않았다.

## 다음 실행과 보존

1. 소유자는 위 **recovery-keys.json 한 파일**을 휴대폰의 잠금으로 보호한 공간에 별도 복사한다. 키 내용·사진을 채팅에 보내지 않는다. PC 사본은 자동 삭제하지 않는다.
2. 전송 클라이언트의 좁은 다운로드·설치 승인을 받은 뒤 실제 준비하고 공개 합성 자료로 경로를 검증한다. 승인 전에 같은 실행을 다시 시도하지 않는다.
3. 전체 보존 목록·writer 정지·정비창·안전한 키 전달·새 격리 복원 조건을 닫은 뒤 실제 운영 백업→PC 수신→휴대폰에서 회수한 키로 복원→운영 비용 권한 연결 순서로 진행한다. 현재 코드와 준비만으로 운영 DB에 진입하지 않는다.

이번 변경 영역 metadata: 합성 fixture4개 root, 일반 파일경로19개/논리3,528bytes, reparse4개는 순회하지 않았다. 실제 키295bytes는 복구 자료 C등급이다. 신규 공개 준비 스크립트·시험/실패 증거도 보존하며 **기존 파일 삭제0**이다. 볼륨 여유 변화는 다른 작업이 포함되므로 이 작업의 실제 확보량으로 주장하지 않는다.

이번 운영 DB·기존 보호 키 파일 접근·Render 배포/설정 변경·유료 AI·실결제·Android/Play·휴대폰 조작·신규 CI·기존 파일 삭제0. 이전 동결 원본과 미커밋 사용자 자료 보존.

**PHONE_COPY_VERIFIED=false / BACKUP_READY=false / RESTORE_READY=false / PUBLIC_COST_CLOSURE=false / PRODUCTION_NO_GO.** REVIEW 제출이며 최종 PASS 아님. TASK026/028 및 Track B HOLD, 다음 TASK 자동 발행0.
