# 운영 연결과 첫 실제 복구 검증 — 2026-11-16

> **후속 사용자 선택 정정 — 2026-11-16:** 기존 비밀번호 관리자는 없다. 최신 선택은 **암호화 백업은 PC, 새 백업 복구키는 폰에 별도 보관**이며, 우선 새 로컬 키 파일을 PC의 별도 private 폴더에 준비하고 위치를 알려 달라는 지시를 받았다. 아래 이전 기록의 “기존 비밀번호 관리자” 전제는 이 선택으로 대체한다. 이 정정 시점의 폰 전달·재열람 확인은 **0회**다. 새 백업용 키 준비는 기존 서비스 키 변경이나 실제 백업·복원 성공을 뜻하지 않으며, 폰 보관과 안전한 전달 확인 전에는 독립 키 보관 완료로 판정하지 않는다.

사용자 직접 지시 “운영연결이랑 실제 복구증거를 진행하자”의 후속 실행안이다. 기존 PC 암호문 보관·비밀번호 관리자 별도 키 보관 선택을 유지한다. 현재는 **PARTIAL / 운영 미배포 / 실제 백업·복원 0회**다. 후보 코드와 합성 복원을 실제 운영 복구 성공으로 표시하지 않는다.

## 실제 확인한 운영 간극

| 항목 | 관측 / 남은 조건 |
|---|---|
| Account | 운영 SHA `4e1b54c6ebf53bd7ef6f347be3e65441c829563e`, Node24.22.1/ABI137/x64. ai-approved·credit-packs·operations 활성, managed budget 비활성 |
| 비용 설정 | inference/admin/project 입력은 존재. owner identity, managed 정책 JSON, 인프라 JSON, Render read-only token, Gmail OAuth는 없음. 값 존재만으로 권한·프로젝트 귀속을 검증했다고 하지 않음 |
| Gateway | 운영 SHA `2c7e5c970cdf95a587178ed988dee1d6b2ada609`, Node24.21.0. live mode·live authorization·inference key 존재, managed 비활성. **독립 유료 경로를 닫는 운영 증거가 없음**. 실제 요청0 |
| FFmpeg | `/usr/bin/ffmpeg` 5.1.9-0+deb12u1, 버전 명령 exit0. SHA256 `0dafc1360bb07743f76abeb1e4ae16b0aaa1331e9041a0e8d6a8524111dc0cbb`. 최초 관측이며 독립 공식 배포 대조·공유 라이브러리·동일 adapter 디코딩 미검증 |
| PC | 신규 `C:\MyOPIcBackups\server` 생성. 현재 사용자/SYSTEM/Administrators만 허용하는 DACL 재확인, 비민감44bytes probe만 존재. 기존 ACL 변경0, DB/키 수신0. 동기화 제외는 소유자 확인 필요 |
| 전송 | 기존 SSH에 BatchMode·엄격한 host 검증으로 1회 연결 시도, port22 연결 timeout. 호스트 신뢰/키 등록/다른 포트 우회0. 브라우저 전용 Shell은 정상 |
| 키 보관 | 보관 방식은 확정. 제품·보관 항목·해당 PC 외 복구 가능 여부 및 실제 비밀 전달 경로 미확정. 제품명만 사용자에게 질문했으며 비밀번호/키 원문을 요청하지 않음 |

## 먼저 백업한 뒤 서버를 바꾸는 순서

1. 보관함 제품과 안전한 키 생성·전달 경로를 확정하고, PC private root 아래 **새 generation**을 생성한다. 최초 폴더 초기화 명령은 기존 폴더를 재사용하지 않으므로 다시 실행하지 않는다. 기존 root는 읽기 전용 ACL 검증만 한다.
2. 기존 source SHA를 보존하는 [cold HOLD 전용 진입점](ACCOUNT_RECOVERY_COLD_HOLD_ENTRYPOINT.md)을 검토한다. 최신 비용 서버를 먼저 배포해서 원본 DB를 이행하는 방법은 쓰지 않는다. cold HOLD는 business runtime·DB·키를 열지 않으며 운영 활성화를 허용하지 않는다.
3. 정비창에 정확한 service/deploy/artifact를 고정해 maintenance-only 전환을 수행하는 실행안을 확정한다. 두 서비스의 이전 프로세스 종료, 현재 인스턴스, 외부/백그라운드 writer, 진행 중 결제·AI 작업 상태를 확인한다. Render의 단일 디스크 인스턴스 규칙만으로 논리적으로 미정산 작업이 없다고 주장하지 않는다. **cold HOLD 도입 자체도 실제 배포와 중단을 수반하므로 아직 실행하지 않았다.**
4. 전체 보존 목록을 확정한다. metadata helper는 미분류3파일/2폴더의 이름을 노출하지 않고 개별 타입·크기·권한을 확인할 수 있지만 용도를 해결하지는 않는다. private 목록 수신 또는 운영자 식별 없이 unknown을 제외하지 않는다. 데이터 복호화 키만 별도 봉투에 포함하고 Firebase/Play/API 자격증명을 통째 복사하지 않는다.
5. 전체 writer 정지와 정확한 원본 목록에 결속한 readonly SQLite backup API로 새 독립 사본을 만든다. 사본 hash/schema/count 기준선을 별도로 보존하고 암호화한다. 원본 checkpoint/VACUUM/삭제·빈 DB 교체는 하지 않는다.
6. 인증된 전송으로 암호문과 비민감 완료 영수증을 PC에 수신한다. SSH 장애가 해소되지 않으면 Render가 문서화한 Magic-Wormhole 등 별도 인증 전송을 구체적으로 검토한다. 아직 설치·전송하지 않았으며 일반 공개 다운로드 서버를 열지 않는다.
7. 별도 비운영 검증 환경에서 **새** 출력에 복원한다. `restoreEncryptedSnapshot`은 외부 baseline/receipt digest, 전체 GCM/파일 hash, 실제 SQLite integrity/FK/schema/table counts를 검증한다. 성공 반환과 그 반환 digest의 독립 보존이 모두 있어야 완료이며 marker만으로 완료 처리하지 않는다. Windows 실제 ACL adapter/OS 격리는 아직 연결되지 않아 synthetic mode로 운영 데이터를 복원하지 않는다. Linux owner/mode도 OS 격리 자체는 아니다.
8. 실제 사본에서 기존 구매 잔액·무료 월 전환·AI 비용/미정산·삭제 보존과 후보 이행을 검증한다. 그 뒤 단일 Account 예산 권한을 연결하고 기존 공식 비용 기준선을 대사한다. Gateway의 독립 유료 경로는 차단하고, 사용자 명시 재개 전 AI HOLD를 유지한다.

현재 가장 먼저 필요한 외부 정보는 **선택한 비밀번호 관리자 제품명과 해당 보관함 접근 가능 여부**다. 이것만 확보하면 운영 준비가 전부 끝난다는 뜻은 아니다. writer/전송/격리와 다음 정책·인증 입력은 작업자가 계속 닫아야 한다.

## 비용 연결에서 새로 구현한 것과 아직 연결할 것

[로컬 비용 운영자](AI_BUDGET_LOCAL_OPERATOR.md)는 실제 AccountSessionService와 소유자 검증을 재사용하며 같은 예산 writer에 정확한 준비/대사 요청을 전달한다. caller가 임의 actor 객체를 만들어 승인한 것으로 처리하지 않는다. 늦게 끝난 인증/Costs 작업은 timeout 후에도 BUSY를 유지하고 후속 쓰기를 거부한다.

이 API를 호출하는 같은 프로세스의 운영 명령 전달 경로 및 전체 writer fence 연결은 아직 필요하다. 별도 Shell에서 두 번째 runtime을 열어 같은 DB에 쓰는 방식은 금지한다. 기존 앱89는 계속 기존 v1 읽기 화면을 사용할 수 있다. 새 앱 빌드나 이미 성공한 인증서 조사는 필요하지 않다.

운영 정책에는 전체 월 상한·무료 월 예산·일 한도·동시성·여유율, 유효 요율/환율, KST cutover, 시험 예산이 필요하다. 과거 월20만원/25% 제안은 승인 금액이 아니며 자동 적용하지 않는다. 현재 공급자 $20 설정 및 상위 조직 한도도 실제 연결 직전 다시 대조한다. 기존 키를 덮어쓰거나 새 secret 값을 보고서에 넣지 않는다.

Gateway에 단순히 live authorization만 끄면 기존 `/readiness` 상태에도 영향이 있을 수 있다. 원본 SHA의 health/readiness·AI 차단 경로를 함께 검증하고 설정/중단 범위를 검토한 뒤 적용해야 한다. `mock`으로 바꿔 가짜 AI 결과를 제공하는 방식은 사용하지 않는다.

## 운영 변경 전 검토할 구체 값

- 양 서비스의 현재 배포/rollback SHA, maintenance artifact SHA와 public dependency 증거, 고정된 generation/전체 inventory SHA.
- PC 신규 generation 경로·private ACL·동기화 제외, 비밀번호 관리자 보관/복구 영수증, 안전한 암호문 전송과 새 격리 복원 대상.
- 소유자 입회 정비 시작/종료 시간. 이전 제안은30분 정비창/10분 HOLD 목표였으며 아직 확정된 시간이 아니다. timeout이나 불확실성은 자동 재개/강제 종료로 우회하지 않는다.
- 관리 예산·알림·단일 권한·Gateway 차단 설정, 기존 원장 이행 결과, 복원 이후 HOLD와 수동 재개 절차.

새 유료 자원·Play 변경·실결제·추가 유료 AI·운영 데이터 삭제/덮어쓰기는 포함하지 않는다. 첫 세대는 부분 실패까지 보존하며 자동 정기 삭제를 활성화하지 않는다. [Render 디스크 문서](https://render.com/docs/disks)는 디스크 부착 서비스의 배포 중단과 네이티브 DB 백업 필요성을 설명한다. [배포 문서](https://render.com/docs/deploys)와 [health checks](https://render.com/docs/health-checks)를 확인했으며 단순 deploy live를 데이터 복구 합격으로 간주하지 않는다.
