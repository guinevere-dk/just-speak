# Account 비용 설정 사전검사

검토된 Account 후보 패키지의 루트에서만 다음 준비 명령을 사용한다. 이 문서 작성·합성 검증은 운영 환경 조회나 배포 승인이 아니다.

```text
node checkManagedBudgetDeployment.cjs --validate-runtime-config
```

이 도구는 실제 Account 시작 경로와 같은 `accountVerificationPreparation`의 순수 parser와 초기 교차 결속을 사용한다. Account 설정, 관리자 owner/project 형식, managed 정책·요율 구조·무료 전환 날짜를 다시 구현한 별도 허용 규칙으로 대체하지 않는다. 공급자 SDK, 서버, DB를 생성하지 않고 보호 파일이나 환경값 원문을 출력하지 않는다. 공개 JavaScript 모듈은 실행을 위해 읽는다.

`PURE_RUNTIME_CONFIGURATION=VERIFIED`는 **초기 순수 설정 계약** 통과만 뜻한다. 비밀 파일의 존재·권한, 실제 UID/프로젝트 귀속, 현재 단가 승인, FFmpeg 실행·공유 라이브러리, 영속 디스크, 원장 이행, Gateway 차단, 운영 대사·수동 재개는 검증하지 않는다. 따라서 기존 `FULL_RUNTIME_CONFIG_VALIDATION`과 해당 운영 증거는 계속 `UNKNOWN`, `deployment=NOT_APPROVED`, 종료 코드2다. 별도 바인딩 검사에서 현재 요율 기간 등이 실패할 수도 있다.

인수 없는 기존 명령은 계속 존재·형식 검사만 수행하며 새 순수 검사는 UNKNOWN이다. 강한 모드에 필요한 고정 compiled module이 없거나 잘못된 응답을 내면 실패한다. 임의 module 경로·자동 다운로드·설정 변경·서버 시작은 지원하지 않는다. 이 도구를 실행하기 전 대상 패키지 전체 manifest 검증을 기존 절차로 완료해야 한다.

서버 시작 경로의 기존 runtime/DB 보존 규칙은 유지한다. 잘못된 정책이나 구형 DB를 빈 DB·기본 정책으로 교체하지 않는다.
