# RELEASE-004-PUBLIC-CAPACITY-15 — RESULT

**REVIEW / ISOLATED_MOCK_ASR_CANDIDATE_ONLY / PARSER_RUNTIME_NOT_PROVEN**

2026-11-10 KST. Codex 세션 모델은 GPT-6.1 Sol이다. 권장 추론 수준 High의 실제 적용 여부는 세션에서 확인할 수 없었다.

| 항목 | 값 |
| --- | --- |
| 협업 브랜치 | `codex/isolated-learning-transfer` |
| 원격 READY 기준 | `8eb46ed2b12f01f28ab64a1177d6946809991f30` |
| 구현 커밋 | `4948480cf79c318d1f5f636c77cc929ce0949018` |
| 제출 근거 | [정규화 검증 기록](RELEASE-004-PUBLIC-CAPACITY-15-VALIDATION.json) |
| ChatGPT 판정 | 대기 |

## 오디오 검증과 비용

Account 비용 후보의 새 전사 요청에 서버 측 검증 어댑터를 연결했다. 기존 byte/MIME/`ftyp` 검사에 더해 `ftyp`, `moov`, `mdat`의 범위와 중복을 확인한다. 합성 파서가 보고하는 모든 track과 참조가 자체 완결이어야 한다. 단일 `mp4a` 오디오 track의 sample timing과 timescale을 BigInt로 대조하고 180초를 넘으면 거부한다. 타이밍 sample 수와 청크의 sample 수가 같고 청크가 `mdat`를 중첩이나 빈 구간 없이 모두 덮어야 한다. 선언된 track duration은 sample timing과 일치해야 한다. 파일 크기와 헤더의 duration만으로 길이를 인정하지 않는다.

앱의 녹음 타이머는 그대로 사용한다. 서버 측 sample timeline보다 짧게 신고한 요청은 거부한다. 길이 상한과 비용은 클라이언트 타이머와 독립적으로 집행한다. 합성 파서에 바이트 사본만 주고 원본 SHA-256과 파서 사본을 대조한다. 고객 예약 및 dispatch 경계에서 원본 SHA-256과 길이, MIME, 파일명, 서버 모델을 다시 확인한다. fake ASR은 최초 업로드와 바이트가 같은 파일을 받는다.

파서 응답 대기는 기본 2초, 설정 상한 5초다. 취소를 전달하고 늦게 돌아온 결과는 사용하지 않는다. 동기 CPU 작업을 강제 중단하거나 OS에서 파서를 격리하는 계약은 아니다. 파서 미설정과 운영 환경은 전사 전에 503을 반환한다. 합성 fixture는 BMFF 외부 box 형태, JSON 검사 근거, 더미 sample bytes로 구성했다. 실제 AAC 디코딩이나 독립 M4A 파서의 검증 결과는 없다.

인증, 동의, 입장 및 최신 구매 권리와 maintenance를 다시 확인한 뒤 고객 예약, 영속 비용 예약, 결과 claim, fake ASR 순서로 진행한다. 1초 전사도 서버 정책의 초당 요율에 180을 곱한 전액을 예약한다. 요청·일·월·동시성 상한을 기존 비용 원장이 집행한다. 이미 보관한 전사 결과는 재검사·재호출·재예약 없이 복구한다. 고객 권리와 비용 원장은 서로 다른 트랜잭션이다.

## 공급자 사용량 계약

공식 전사 응답에서 `usage`는 선택 필드다. duration 형태는 `type: duration`과 초 단위 `seconds`를 제공한다. 토큰 기반 형태도 별도로 존재한다. [OpenAI 전사 API](https://developers.openai.com/api/reference/resources/audio/subresources/transcriptions/methods/create)

공개 `gpt-transcribe` 요율은 음성 분당 USD 0.0045이며 180초 산술값은 USD 0.0135다. 이번 SQLite 시험은 기존 합성 정책의 초당 1 단위를 사용했다. 프로젝트별 호환성, 실제 과금과 반올림, 운영 정책 요율은 미검증이다. [OpenAI gpt-transcribe 모델 문서](https://developers.openai.com/api/docs/models/gpt-transcribe)

| 합성 사용량 | 내부 통계와 비용 처리 |
| --- | --- |
| 예상 모델·duration 타입·양의 유한 초가 검증 길이와 정확히 일치 | `MATCHED`와 합성 초만 기록. 180초 예약액 유지 |
| 선택 필드 누락 | `MISSING`. 수치 미기록. 180초 예약액 유지 |
| 다른 모델, 타입, 값, 0, NaN, 초과, 증거 출처 불일치 | `INCONSISTENT`. 수치 미기록. 원래 예약을 unknown/HOLD로 유지 |
| 공급자 호출 결과 불명 | 비용 및 기존 고객 예약 유지, 비용 HOLD |

비교는 명시적으로 주입된 `MOCK_ASR_USAGE`에만 적용한다. 수치 비교는 허용 오차 없이 보수적으로 수행한다. 모의 영수증은 서버 내부 symbol로 전달하며 클라이언트 응답과 보관 결과 JSON에 나타나지 않는다. 통계에는 음성, 원문, SHA, 계정·요청 식별자를 넣지 않는다. 사용량 불일치 자체는 이미 검증된 전사 결과의 복구를 막지 않으며 자동 비용 환급도 수행하지 않는다.

## 검증 결과

| 시험 | suite | 통과 | 실패 | 제외 |
| --- | ---: | ---: | ---: | ---: |
| ASR 증거, 비용 원장, CAPACITY-14 토큰 계수와 PUBLIC 경계 | 4 | 101 | 0 | 0 |
| Account Gateway HTTP와 SQLite | 1 | 83 | 0 | 0 |
| 입장, AI 정산, 계정 삭제, 회차권 및 구매 복구 | 5 | 116 | 0 | 0 |
| Gateway, 검증 runtime, maintenance, 저장 금지와 비밀 경계 | 6 | 91 | 0 | 0 |
| 합계 | 16 | 391 | 0 | 0 |

짧은 파일과 180초 경계, 과소신고, VBR 형태 청크, 손상·절단·범위 초과·중첩, 다중 track, 외부 참조, MIME·magic·용량, 전송 바이트 결합을 검증했다. HTTP 시험은 parser 대기 중 로그아웃, 탈퇴, 동의 철회, 세션 만료, 환불, maintenance, 취소 및 타임아웃을 주입했다. 가입 PENDING, 무료 횟수 고갈, 요청·일·월 한도와 경합 거부, retained 전사와 재시작 HOLD도 포함했다. 월 무료 3회와 5/15/30회권, 기존 RTDN 및 `monthly-33` 비활성 계약을 유지했다.

최종 집계에는 이전 시도를 합산하지 않았다. 초회는 테스트 타입 오류와 현지화 메시지 단언 오류가 있었다. 수정 후 집중 실행 한 건은 2개 suite 통과 출력 뒤 exit 1로 끝나 최종 요약과 JSON을 남기지 않았다. 종료 원인은 미확정이다. ASR 단독 실행에서는 MIME·magic·용량 거부가 등록 전에 일어나는 것을 확인해 기존 미등록 상태를 검사하도록 세 단언을 고쳤다. 최종 4개 그룹 모두 exit 0이다. TypeScript noEmit, workspace:check, Git diff 검사 및 제출 파일의 민감정보 패턴 검사를 통과했다.

## 운영 관문과 보존

출시 전 가장 짧은 다음 검증은 독립적으로 검토한 서버 M4A 파서를 선택하고, 실제 형식의 합성 AAC corpus 및 손상·외부 참조·타이밍 불일치 샘플로 같은 입력 어댑터 계약을 증명하는 것이다. 실제 `gpt-transcribe` 응답과 요율, Terra 계수, 운영 writer/키/권한·복구, checkout gate 및 누락된 product mode의 legacy live 경계는 별도 P0다. CAPACITY-14 Terra payload parity와 Account `practice_analysis` 503 보호를 유지했다.

실제 OpenAI 계수·전사·생성, FFmpeg/ffprobe, Android 빌드, 서명, 기기, 운영 DB·비밀·결제·배포 작업은 모두 0회다. 동결된 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf`, 08 `e040fe2240a8167e478e4b2b7ac23bcada154d6b`를 대조했다.

저장공간 종료 점검은 이 TASK의 로컬 원시 시험 JSON 6개, 209,735 bytes만 확인했다. 이번 작업에서 새 격리 빌드 사본을 만들지 않았다. 기존 캐시 및 원본의 같은 범위 증분은 별도 계측하지 않았다. 로컬 시험 출력은 보존할 검증 증거로 분류하고, 저장공간 정책에 따른 별도 삭제를 실행하지 않았다.

**PRODUCTION_NO_GO / AAB_READY=false / PUBLIC_COST_CLOSURE=false.** Signed AAB 0/1과 release graph 0/1 미소진. TASK-026/028과 Track B HOLD. REVIEW 제출 뒤 원격 SHA를 대조하고 종료한다.
