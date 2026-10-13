# VERORY 5d02014 독립 검토 자료

고정 구현: 5d0201484d52287c704aa2106eb1f85710b4919d
기준: e7f9cbe01314931084107bc4e801b1b2ed458f32
전체 구현 차이: 파일14개, +846/-4. 앞선 3b060e0 및 5d02014 두 커밋을 모두 포함한다.
기존 e892272 내부 Play 소스/자료는 보존했으며 이번 후보는 로컬 분기에만 있다.

## 구성과 검증 범위
- 전체 원문 unified diff, 변경한14개 파일의 고정 소스, 관련 소유권/저장소/DB/fixture 문맥, 정제한 검증 보고서와 결과 JSON.
- API키·인증토큰·개인 음성·실제 학습 기록·사용자 DB·키스토어·APK/AAB·원격 자격증명·.git·환경파일은 포함하지 않았다. 소스의 합성 비밀번호/토큰/음성 바이트 문자열은 테스트 fixture이며 실제 자격증명이 아니다.
- 암호화된 아카이브는 issuer/UID를 내부에 넣는다. 이것은 구현 설명이며 이 검토 자료에는 실제 사용자 UID나 아카이브가 없다.
- 문맥 스냅샷을 포함한 리뷰 묶음이며 저장소 전체/독립 실행 프로젝트는 아니다. 기준 저장소에 diff를 적용하면 테스트를 실행할 수 있다. 외부 실제 설정이나 운영 권한은 가져오지 않는다.
- TypeScript PASS. 완료한 분리 검사: 주138suite/1642PASS/2skip, 합성 PowerShell7 wrapper1suite/3PASS. 합계139suite/1645PASS/2skip. 새 transfer 테스트18개. production Java cipher9/stage7 PASS. Debug 및 unsigned internal 빌드 PASS. 단일 검사 실행의 PS5 wrapper 실패와 이후0xC0000409 종료는 원인 미확인 상태로 보고서에 명시했다.

## 8MiB/12MiB 제한의 근거와 메모리 적재
이 값은 출시 상품 기준이나 측정된 Flip5 메모리 상한이 아니다. 전체 적재 방식에 임시로 둔 보수적 실패 한도이며, 실제 Android 근접 한도/최대 heap/GC 계측은 아직 없다. 이 한도 안에서도 OOM이 없다는 보장은 하지 않는다.

네이티브 read()는64KiB 단위로 읽지만 ByteArrayOutputStream에 전부 누적하고 toByteArray로 복사한다. export frame은 각 녹음을 Base64 문자열로 만들어 JSONObject에 모두 보유하며, 전체 JSON을 UTF-8 byte[]로 만든 뒤 Cipher.doFinal로 일괄 암호화한다. 암호문 전체도 byte[]로 보유한 다음 선택한 문서에 쓴다. import 역시 암호문 전체를 읽고 복호화 byte[]/JSON/Base64를 보유한다. 복원 시 각 녹음을 다시 decode하고 새 파일로 쓴다. 따라서 end-to-end 스트리밍 구현이 아니다.

raw audio12MiB는 Base64만16MiB다(4/3 팽창). 논리 JSON은 export UTF-8 4MiB 한도, 인증 plaintext 전체는24MiB다. UTF-16/런타임 문자열, growing buffers, toByteArray, JS/native bridge, Cipher와 ByteBuffer 복사본 및 parse/decode 임시 객체 때문에 peak heap은 훨씬 커질 수 있으며 단순 합계로 확정할 수 없다. 파일당8MiB는 개별 read/decode 임시 객체를 제한하고 전체12MiB는 Base64/JSON 누적을 제한한다. 정확히8/12가 최적이라는 실측 근거는 없다.

실제 녹음 크기를 조회하지 않았다. 어떤 실제 자료가 한도를 넘는지, 대부분의 사용자에게 충분한지는 미확인이다. 한도를 제품의 최종 제한으로 확정하지 않는다. 더 큰 자료를 지원하려면 원본을 줄이거나 버리는 대신, 승인된 후속 작업으로 binary/streaming v2 형식과 인증/완결성/재시작 검증을 구현해야 한다.

## 초과·손상·부분 쓰기 처리
exportFile은 frame 생성과 모든 size 검증, 전체 암호화가 성공해야 파일 선택창을 연다. 개별8MiB/합계12MiB/최대 행·JSON·cipher 한도를 넘으면 reject한다. 원본 DB/audio에 UPDATE·DELETE·truncate를 하지 않는다. 일부 녹음을 버려 성공이라고 처리하지도 않는다. 한도 초과로 만들어진 외부 백업은 없다.

단, 문서 저장 중 I/O 실패에는 이미 선택한 외부 파일의 부분 bytes가 남을 수 있다. 이 파일을 자동으로 지우지 않는다. 실패를 성공으로 표시하지 않으며 재개방시 GCM 태그/크기/모든 audio hash를 확인해 불완전 백업을 거부한다. export의 flush 응답만으로 매체의 fsync/완전성까지 증명하지 않는다. 삭제 전 원본 비교 버튼으로 파일을 다시 읽어야 하며 실제 Android 문서 공급자/전원 종료 durability 검증은 별도다.

import는 전체 cipher 인증과 모든 아카이브 audio 검증, rollback-only 실제SQL preflight가 끝나기 전 학습 행이나 복원 audio를 쓰지 않는다. 파일 materialization 이후 DB 실패 시 학습 행과 receipt는 모두 rollback한다. 새 private stage/temp 파일은 남을 수 있지만 원본이나 기존 행을 삭제·덮어쓰지 않는다. stage와 owner reservation으로 동일 계정 재개를 지원한다. 완료 receipt는 DB와 같이 commit해 반복 복원과 파일 재복사를 막는다.

## 원본 파일이 없어도 복원 가능한지 확인할 다음 합성 경로
이번 요청에서 실제 파일 삭제·기기 설치·사용자 크기 조회는 하지 않았다. 다음 검증은 현재 완료했다고 주장하지 않는다.

1. 합성 원본 A: 같은 fake owner의 notes/expressions/audio와 DB8 seed를 만든다. production cipher로 새 백업 B를 만들어 disk에 저장한다. B는 원본 A와 다른 경로에 둔다. 기대 row/count/audio SHA는 미리 고정한다.
2. A 파일은 그대로 보존한다. 테스트 어댑터에서 A의 경로·DB·recording access를 전부 ENOENT 또는 명시적 source-read trap으로 바꾼다. 원본 객체/Native opened cache도 참조하지 못하게 재초기화한다. 실제 삭제 대신 원본이 없거나 새 앱에서 접근 불가한 상태를 만든다.
3. 비어 있는 별도 target C를 새 marker/owner session으로 시작한다. 복원 입력은 B의 bytes와 같은 synthetic verified owner뿐이다. B 복호화→archive validation→SQL preflight→production stage state machine→scoped SQL restore를 실행한다. C의 새 UUID audio만 출력하고 A 읽기0회, 원본URI 입력0회를 검사한다. host fake SDK/SAF 부분은 명확히 분리하고 실제 Android 테스트에서는 동일 계약을 계측한다.
4. 기대 count/text/expression/feedback/audio SHA와 regenerated entity/completion/file IDs를 대조한다. target C를 reopen해 데이터를 다시 읽고, B를 재복원해 추가0건/재복사0회를 확인한다. owner B·잘못된 비밀번호·truncation/태그/길이/내용 변조·복사/DB 중단도 함께 검증한다.
5. 이 합성 결과도 실제 Play restore 성공이나 사용자 원본 삭제 허가를 대신하지 않는다. 실제 경로는 복원 기능 포함 Play 후보 준비→승인된 같은 signer Debug update→선택한 외부 로컬 백업/재개방 원본 비교→별도 이전 승인→새 Play의 fresh verified same account/empty vault 복원→실제 내용/재생/cold restart 검증이다. 현재 Play와 보존 e892272에는 복원 기능이 없다.

현재 소스상 복원 경로는 restoreLocalLearning→prepareImport(decrypt/preview)→previewTransfer→materializeImport(archive의 Base64만 사용)→restoreTransfer다. captureTransfer/verifyImportSources는 복원 경로에 호출되지 않는다. 원본 의존성은 원본비교 기능에만 있다. source path는 portable AUDIO:id로 제거됐으며 원본 설치/registry/token/권한은 복원하지 않는다. 이것은 코드와 분리 테스트 근거이며 실제 원본 부재 Android E2E의 대체 증거는 아니다.

## Library 상태
이전 Library 준비 단계가 실제 불가로 중단된 기록과 재시도·우회 금지 지시를 유지했다. 이번에 이전 업로드 경로를 재시도하거나 direct upload로 우회하지 않았고 push도 하지 않았다. 이 묶음은 로컬 검토 산출물이며 새 Library 저장 ID는 없다. 현재 도구 목록 노출만으로 저장 가능/완료라고 판단하지 않는다.
