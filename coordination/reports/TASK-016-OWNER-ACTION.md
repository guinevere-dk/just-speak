# TASK-016 — 다음 실제 실행의 분리된 승인

**NEXT_STEP_KIND=NEEDS_EXPLICIT_PATH_AND_COPY_APPROVAL.** 이번에는 아래 A~E 어느 실제 단계도 수행하지 않았다. 예시 `C:\b\t16`은 문자열 테스트 값이며 승인된 위치가 아니다.

| 단계 | 소유자가 결정할 내용 | 먼저 준비할 증거와 중단 조건 |
| --- | --- | --- |
| A 실제 경로 | 소유자가 새 짧은 경로를 직접 지정하고 기존 파일 보존 원칙 승인 | exact path·조상/alias/link/ACL·충돌 검사를 별도 허용해야 한다. 기존 root 충돌은 중단, 자동 삭제/재사용 없음 |
| B 공개 source/dependency | 고정 source SHA와 정확한 공개 파일 manifest의 읽기·복제 범위 승인 | 각 파일 SHA/크기/출처·단일 링크·독립 신원·asset/플랫폼 optional/native ABI 분류 필요. 최대50,000파일/1GiB·여유3GiB는 제안 상한일 뿐 실측/승인이 아님. 민감/생성물 분류 불가면 복제0 |
| C 도구 입력 inventory | 필요할 때 특정 Gradle cache/SDK/JDK의 제한된 read-only 범위 승인 | 전체 HOME 탐색·cache 복제·다운로드/설치 자동 허용 아님. offline 버전/출처/쓰기 경계를 확인 못하면 중단 |
| D native1회 | 승인된 입력/새 root에서 지정 variant/task1회의 native 실행 승인 | 표준 Node/Expo resolve, settings/autolinking/codegen/CMake, 모든 mutable cache/output 계약과 source 보존 먼저. dry-run 성공만으로 실행 금지 |
| E 민감/외부 동작 | Firebase 입력, 서명키 사용, 실기기, Play 업로드/게시, 운영 배포, 실거래를 각각 별도 승인 | 공개 정책 fingerprint/package 바인딩·버전88 최신 확인·비식별 검증 결과 필요. 키/DPAPI/계좌/고객 정보는 Git/채팅에 요구하지 않음 |

A 승인은 B~E를 허용하지 않는다. B도 검토되지 않은 설치본 전체나 npm install/postinstall을 승인한 것이 아니다. source473개·설치 dependency28,708개를 이번 테스트 helper로 복제해서는 안 된다. 기존 ee29... 후보는 한 번 사용한 증거로 보존하며 재사용·정리하지 않는다.

후속 지시에는 A의 실제 경로와 B의 검토 가능한 manifest·입력 한도를 먼저 구체화해야 한다. 필요 정보는 **경로 계획과 승인 범위**이지 비밀값이 아니다. 이번 문서는 승인 요청 패키지이며 대화에서 승인받았다는 기록은 없다.

매일 오픽 고유의 개인정보 시행일/기존87 고지·미성년 구매·유료 탈퇴/잔여분/보존, 실제 Firebase/ARM64 signed AAB·실기기·Play 구매/환불/RTDN/AI, Render 구 Live 대비 신규 코드·Linux runtime·전체 writer fence/독립 backup/같은 키·외부 구매/삭제 watermark는 별도 출시 조건이다. **SIGNED_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false**.
