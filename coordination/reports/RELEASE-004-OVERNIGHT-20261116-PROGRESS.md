# RELEASE-004 — 2026-11-16 6시간 출시 준비 진행 기록

- 직접 지시: 사용자가 잠든 동안 6시간 남은 준비를 진행하고 내부 테스트에 올릴 수 있도록 준비한다.
- 시작: 2026-11-16 06:42:53 KST. 종료 기준: 12:43 KST.
- 상태: REVIEW 마감. 최종 결과는 RELEASE-004-OVERNIGHT-20261116-RESULT.md를 따른다. 작업용 자동화는 종료 시 정지한다.
- 기준: 협업 `ff7ef3e8fe35d49b2f4ae5e8c8b37c7be12a528b`, 서버 후보 `753e4bf80ebe4db99e2e0b5e23b48afb050e6bee`.
- 보존: 기존 미추적 첨부/다른 작업 파일, 동결 앱88/runner/server, 기존 실패·빌드 증거.

## 병렬 구현

1. 비용: 공식 청구의 기존 누적 비용을 신규 관리 원장에 보수적으로 대사하는 명시적 승인 경로. 자동 HOLD 해제 없음.
2. 복구: 동일 OS 사용자만 접근하는 Unix socket 운영 제어, 정확한 서비스·소스·artifact·instance·boot 결속.
3. 복구: 모든 writer 중단 증거를 요구하는 readonly SQLite backup API 캡처, 메모리 내 키 암호화 및 전송 후 검증.
4. 앱: 동결 v88의 고지 변경을 보존하면서 후속 관리자 v2를 분리해 준비. 서버 후보 전체를 앱88 위로 병합하지 않는다.

## 현재 직접 확인

- v88 기존 서명 AAB: 26,418,882 bytes, SHA-256 `80b534b4d660add400126467368bd3aeb502eafbcab3a4f8debcc3412d0e7742` 재확인. 재빌드/재서명 없음.
- Play 내부 테스트: 기존 v84 다음으로 **v88(1.1.9)을 1회 업로드하고 내부 테스터 제공 완료**. 2026-11-16 06:58 KST, release54. 다른 트랙·테스터 명단 변경0. [실제 내부 트랙](https://play.google.com/console/u/0/developers/5516672297480411452/app/4973768779653733615/tracks/4700984984265510346?tab=releases).
- 관리자 v2 앱 후보: `release/internal-admin-89-20261116` / `0981bf78fd55dea8c6f3a46e98c14842216666aa`, 버전1.1.10(89). 관련12파일190시험 PASS, TypeScript PASS, 원격SHA 일치 확인. 원본v88·고지·의존성 보존. 이 시점 v89 실제 빌드/업로드0이며, 구형 서버에서는 v1 읽기 전용으로 동작한다.
- Render 읽기 전용: Account `4e1b54c6ebf53bd7ef6f347be3e65441c829563e` / `dep-dbfu8uh42hec73d11e2g`, Gateway `2c7e5c970cdf95a587178ed988dee1d6b2ada609` / `dep-dbsi66mk1f9s739c2tbg`, 모두 live. 각 인스턴스1·영속 디스크1GB. 새 관리 예산 후보의 운영 배포 완료 증거가 아니다.

## 실행 경계

- 사용자 요청에 따른 매일 오픽 내부 테스트만 준비한다. Production/Alpha/테스터 권한/상품 설정 변경 없음.
- Render 배포·운영 DB/키 백업·운영 복원·실결제·새 유료 AI·유료 자원·삭제는 수행하지 않는다.
- 비밀번호 관리자 보관 방식은 결정됐지만 실제 복호화 키 생성·보관은 아직 하지 않았다.
- 운영 준비 완료, 비용 통제 운영 적용, 백업 복구 완료를 합성 시험만으로 선언하지 않는다.
- 마지막에 정확한 테스트·업로드 결과 및 남은 운영 관문을 REVIEW로 기록한다.

## 중간 검증 한계

- 확대 서버 합성 시험의 첫 실행은 제한 환경의 loopback `EACCES`로 실패했고 결과 JSON이 생성되지 않았다. 재시도 프로세스는 종료코드 `-1073740791` 및 빈 로그로 끝났다. 이를 제품 회귀 PASS로 계산하지 않는다. 프로필을 비활성화한 좁은 검증으로 실행 환경과 실제 코드 실패를 분리 중이다.
- SQLite 사본·키 봉투·전송 검증은 합성 데이터에 한정한다. 실제 비밀번호 관리자 보관, 원격 전송, 운영 DB/키 백업·복원은 0회다.

## 07:53 KST 후속 진행

- 서버 후보 `8e970a87a5402fed56dc277439a8330a3b31ad54` 일반 push·원격 SHA 일치. 복구·v89 공개 준비 도구·비용 대사를 별도 커밋으로 보존했다.
- 비용 최종 분리 검증은 **13 suites / 234 PASS / 0 FAIL / 0 SKIP**다. 초기 제한환경 실패와 native 비정상 종료를 합격 집계에 포함하지 않는다. 원본 결과 JSON SHA256 `7d8a4a6531820e032d40443b4302744b6390a58c0ad189ff11a75bd98417f44b`.
- 복구 확대 검증 **16 suites / 320 PASS / 0 FAIL / 5 SKIP**. 이후 승인 만료 회귀 1건을 추가한 launcher18시험이 통과했다. 중복 시험 수량을 더하지 않는다. Linux 제외 항목은 새 일회용 합성 실행으로 별도 확인할 준비 중이다.
- v89 공개 staging: **31,753파일 / 1,696,338,902bytes**, 새 작업공간만 생성. 사전검사와 실제 준비 계약 SHA256 `7525694a28185e1aa8235ea02e0475ff092cf7d49913d8868131ec0c241aa751` 일치. 다운로드·비밀 입력 읽기·Gradle 모두0.
- **07:52:32 KST** v89 R1 launcher는 공개 manifest 개수 검사에서 `V89_INPUT_COUNT`로 중단했다. wrapper0·Gradle0·서명0, 비밀 입력 열기 전 거부다. Windows PowerShell5의 JSON 배열 감싸기 문제를 합성 재현했고 수정 및 별도 R2 증거 계약을 준비한다. R1 계약·manifest·실패 영수증은 덮어쓰지 않는다.
- GitHub Actions 읽기 전용 확인: 현재 사용 $0.50가 포함 할인 $0.50로 상쇄돼 billable $0, 포함 compute $12 중 약 $11.50 잔여. 계정 Actions 예산 $0 및 `Usage blocked`를 확인했다. 설정 변경0. 기본 브랜치는 API에서 protected=false; rulesets API는 private 무료 플랜 미지원403이므로 조회 성공으로 기록하지 않는다.
- 운영 두 서버 `/readiness`는 **07:22:31 KST** 각각 HTTP200/ready. Gateway 지표의 502 1건은 원인 UNKNOWN이며, 새 비용통제 후보 배포 완료나 부하 검증 증거가 아니다.

## 08:28 KST 후속 진행

- 실제 Linux 복구 제어 합성 검증은 수동1회(run43772997188) 성공. 두 job14초/15초, 전체37초. 실행 후 포함 사용 $0.52 / $12, 할인 $0.52, **추가 청구 $0** 화면 확인. 최종 청구서가 아닌 관측값이며 예산 설정 변경0.
- 실제 SQLite backup API·same-UID Unix0600 제어·재시작 HOLD·변조 거부·키 봉투 합성 검증. 운영 Account runtime/실제 writer fence·비밀번호 관리자·PC 외부 전송 완료로 확대하지 않는다.
- 신규 Account `budgetMaintenance`는 trusted local port로만 제공하며 HTTP/UI에 노출하지 않는다. 승인 callback의 실제 운영자/instance 연결은 남아 있다.
- 서버 최신 후보4b7b6c9의 패키지2개 manifest/SQLite memory runtime check PASS. Windows 결과이며 실제 운영 배포 또는 새 비용 runtime의 Linux 종합 검증과 구분한다.
- v89 R2 wrapper는713.766초 뒤 exit1로 종료했지만, 보존된 Gradle 로그에 **BUILD SUCCESSFUL in9m21s /282tasks executed**가 있다. AAB26,437,077bytes 생성. wrapper 후처리 원인을 조사하며 독립 public artifact 검증을 준비한다. 실패 영수증을 성공으로 고치지 않으며 재빌드하지 않는다. 자손0·보호입력불변 true. 시료 기준 rootpeak4,955,078,070bytes,종료시C여유15,100,469,248bytes.

## 08:50 KST 최종 실물·내부 제공

- v89 AAB26,437,077bytes /SHA256 b93fc58012b3825d6d02196092e37973078269395c054a8f49bedc383c5d9b19 독립서명·manifest·ARM64·Hermes검증 완료. source/Node29,360 + 기존공개31,351파일·원본refs3개불변. 기존실패receipt보존,추가build/sign0.
- Play release55 **08:49 KST 내부테스터제공** 확인. v89업로드1회,다른트랙/테스터변경0. v88release54이력보존.
- 최종서버구현 db20ed488b2ad497291daaa45e3ebd51b307b2c2 원격일치. 두커밋결속패키지standardmemorycheck와합성CLI정상/거부성공. 순수config추가219시험은분리stdout집계이고이전수량과합산하지않는다.
- 운영비용통제/백업복구/실기기E2E는미완료. PUBLIC_COST_CLOSURE=false/BACKUP_READY=false/RESTORE_READY=false/PRODUCTION_NO_GO. 지금부터증거선별REVIEW제출만하며새실행을시작하지않는다.
