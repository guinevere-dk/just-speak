# RELEASE-004-PUBLIC-CAPACITY-16 — RESULT

- 상태: **REVIEW / PARTIAL — 실제 AAC 컨테이너 후보 검증, 운영 승인 아님**.
- 기준 SHA: `a5ed46af2d22ead1a6215b571fe89f5a39239f3a`.
- 구현 SHA: `49e2b85e3406a9df75e689c238d5cdaee429c1c7`.
- 권장 모델: GPT-6 Astra / High. 실제 모델은 세션 GPT-6 Astra, 실제 추론 강도의 독립 계측 자료는 없음.
- 원격 clean 상태를 확인하고 3개 원격 커밋을 ff-only 동기화했다. 기준 작업 폴더에서만 구현했고, 08 보존 worktree는 수정하지 않았다.

## 구현과 증거

기존 JSON moov mock과 별도로 `m4aContainer.ts`를 구현했다. 서버 Buffer만 읽는 제한 파서이며 외부 프로세스·네트워크·파일 읽기 의존성이 없다. `NODE_ENV=test` 검문과 기본 OFF를 유지했다. `M4A_CONTAINER_TIMELINE`과 `MOCK_ASR_TIMELINE`을 구별해 기존 비용 권한에 연결했다. Account route의 예약·권리 재검증 순서 자체는 바꾸지 않았다.

| 항목 | 구현/검증 |
| --- | --- |
| nested box | ftyp/moov/trak/mdia/minf/stbl, mdhd/hdlr/stsd/mp4a/esds와 AAC-LC 설정 검사 |
| 시간 | stts 표본 합과 mdhd 일치, 코덱 sample rate와 timescale 일치. LC 프레임 1024, 마지막 1개만 짧은 delta 허용 |
| 범위 | stsz, stsc, stco/co64 교차 대조. 정확히 하나의 audio track, self-contained dref, mdat 연속·전체 커버리지. BigInt offset/시간/합계 |
| 거부 | 두 번째/hidden track·video, 외부 ref, edts/elst, moof, encryption, 알 수 없는 codec/box, zero/extended/overflow box, 미참조·중복/범위초과 chunk |
| 호환 | 실제 fixture의 free/encoder metadata/roll group/VBR 수용. 합성 정상 co64/여러 chunk/constant size도 시험 |
| 자원 | 입력 16MiB, box 512, table 65,536 entries, free box 16KiB, udta 4KiB. 동기 파서이며 OS 수준 CPU 선점/강제중단은 입증하지 않음 |
| 요청 경계 | 원본 SHA→고객 예약→180초 비용 선예약→result claim→fake ASR 유지. parser copy 변조·권리 변경·취소 시 새 호출/비용 0 |
| 공급자 사용량 | MOCK_ASR_USAGE만 처리. 미보고 시 180초 유지, 불일치/불확실 결과 HOLD. 실제 provider 사용량/반올림 허용치 승인 없음 |

변경 파일: accountAsrEvidence.ts, accountCostAuthority.ts, 신규 m4aContainer.ts; creditPackGateway.test.ts, 신규 m4aContainer.test.ts/realM4a.ts; tests/fixtures/capacity16의 generator/README/receipt/합성 M4A. 앱 UI·DB schema·정책·실 provider adapter는 변경하지 않았다.

## 실제 fixture 진입 관문

기존 저장소 fixture는 생성/재사용 이력 근거가 부족해 사용 근거로 삼지 않았다. 기존 파일을 보존하고, 기존 설치된 WinGet Gyan FFmpeg/ffprobe 8.1.1로 440Hz 250ms 수학적 톤을 새로 생성했다. 사용자 녹음이나 제3자 매체를 사용하지 않았으며 프로젝트 시험·재배포에 사용할 수 있는 합성 입력이다.

- [fixture 생성·재사용 조건/명령](../../tests/fixtures/capacity16/README.md), [고정 생성 코드](../../tests/fixtures/capacity16/generate.cjs), [독립 도구 영수증](../../tests/fixtures/capacity16/receipt.json).
- 파일 3,176 bytes, SHA-256 `d386b1035e258ef55015ad2577f08799ee3e14a04386059bdd78ed631bc22c61`.
- native AAC-LC mono 48kHz, 64kbit/s, 실제 VBR 13 samples. 독립 ffprobe에서 stts 기간 13,024 ticks 및 sample offset·크기 확인.
- FFmpeg `-xerror -err_detect explode`로 PCM 13 frames 디코딩, exit 0. 음향 재생·청취는 하지 않았다. 생성과 독립 검증 도구는 같은 FFmpeg 배포본이므로 서로 다른 두 codec 구현으로 교차검증한 것은 아니다.
- 새 패키지/실행파일 설치·다운로드 0. 기존 pure JS/TS 의존성에서 채택할 검증된 전용 parser가 확인되지 않아 신규 의존성 없이 제한 후보를 구현했다.
- 기존 실행파일 SHA는 receipt에 **로컬 관측값**으로 기록했다. WinGet 경로·README·버전·공식 배포 경로를 확인했으나 실행파일의 독립 배포자 checksum 대조/공급망 보증으로 과장하지 않는다. 기존 빌드 README는 GPL v3, upstream 239f2c733d; 실행파일은 Git에 포함하지 않았다.
- [FFmpeg 공식 다운로드](https://www.ffmpeg.org/download.html)가 연결하는 [Gyan 배포처](https://www.gyan.dev/ffmpeg/builds/)와 [고정 MOV demuxer 구현](https://raw.githubusercontent.com/FFmpeg/FFmpeg/n8.1.1/libavformat/mov.c)을 참고했다. 외부 구현 코드를 복사하지 않았다.

| 증거 등급 | 이번 확인 범위 |
| --- | --- |
| mock | 기존 CAP15 391건 회귀 보존; JSON moov는 실제 M4A로 재명명하지 않음 |
| 실제 형식 M4A | 신규 fixture의 실제 nested 구조·표본 테이블 검사, 합성 HTTP + 실제 임시 SQLite 연결 |
| 독립 디코딩 | 신규 초단편 1개에서 성공. 변형/장시간 입력은 구조 회귀이며 독립 디코딩 증거가 아님 |
| 실제 OpenAI | **0회 / NOT_PROVEN**. 공급자 청구·사용량 정확도 및 운영 권한은 미검증 |

## 타이머·패딩 및 180초 경계

250ms source → 컨테이너 271.333333ms → 디코딩된 PCM 277.333333ms로 서로 다르다. 기존 strict reportedMs 비교는 250/271ms를 거부하고 272ms 이상을 수용한다. 정상 인코더 지연으로 거부될 수 있다는 사실을 재현했으며, 임의 허용 오차를 추가하거나 앱 타이머를 변경하지 않았다. 비용은 입력 timer와 관계없이 최대 180초를 예약한다.

독립 디코딩에 마지막 프레임 패딩이 남는 것을 확인해 `sampleCount*1024 <= timescale*180`도 검사한다. 따라서 48kHz의 179.999/180초 테이블이 실제 LC 프레임 경계에서 180초를 넘으면 거부한다. 구조 변형 32kHz에서는 179.999/180초 허용, 180.001초 초과 거부를 시험했다. 이것은 장시간 AAC decoding PASS가 아니다.

**한계 재현:** mdat payload를 손상해도 일관된 표본 테이블은 통과할 수 있음을 명시 시험했다. 컨테이너 검사는 AAC bitstream 유효성·sample 안의 실제 codec 행동·공급자 청구 보증이 아니다. 이번 malformed box/시간 과소신고 회귀에서 비용 우회 성공 0건을 임의 오디오 전체에 대한 보증으로 확대하지 않는다.

## 검증

정규화 기록: [VALIDATION](RELEASE-004-PUBLIC-CAPACITY-16-VALIDATION.json). 최종 선택은 서로 겹치지 않는 4개 그룹뿐이다.

| 최종 그룹 | suites | PASS | FAIL/제외 |
| --- | ---: | ---: | ---: |
| 실제 컨테이너·모의 ASR·입력 계수·비용·PUBLIC 경계 | 5 | 159 | 0/0 |
| HTTP/SQLite gateway | 1 | 103 | 0/0 |
| 권리·환불·삭제·복구 원장 | 5 | 116 | 0/0 |
| 서버·maintenance·비밀/응답 최소화 | 6 | 91 | 0/0 |
| **합계** | **17** | **469** | **0/0** |

- 새 parser corpus 58건 + 새 실제 fixture HTTP 20건, 기존 391건 보존.
- TypeScript 최종 exit0, workspace:check exit0 (v1.1.9/88, release82Ancestor=true), diff --check exit0.
- HTTP에서 원본 동일 SHA/바이트, 180 선예약, retained restart 재파싱/재호출0, PENDING, 세션 revoke/탈퇴/동의/만료/환불/maintenance, timeout/disconnect, duplicate, parser copy 변조, 일·월·요청 한도 및 usage 불일치를 검증했다. 동시성/RTDN·PUBLIC live 거부/무료3·5/15/30회권/monthly-33 INACTIVE/practice_analysis 차단 기존 회귀도 유지했다.
- 기존 테스트 로그의 일부 live 라벨은 로컬 loopback 모의 서버/허용 여부 검사다. 실제 OpenAI 호출은 없다.
- **초회 실패 보존:** parser 초기 두 번과 gateway 초기 한 번은 Buffer generic 타입 검사 오류로 suite 시작 전 실패했다. 명시적 Buffer 타입으로 수정했다. gateway 101 PASS/2 FAIL은 유효하지 않은 일/월 test policy, 다음 102 PASS/1 FAIL은 다음 날 테스트가 정책 유효기간을 넘긴 오류였다. 유효한 정책·실제 선행 비용 소진·충분한 만료기간으로 수정 후 최종 통과했다. 기존 guard를 느슨하게 하지 않았다.
- 첫 full tsc exit1도 같은 테스트 타입 오류이며 최종 exit0. 모든 13개 원시 Jest JSON은 덮어쓰지 않고 보존했다.

## 남은 차단 원인과 최소 검토 범위

1. **최우선: 컨테이너 증거를 실제 요청의 codec/공급자 과금 보증으로 사용할 수 없음.** 실제 bitstream 유효성·생산 인코더 호환·공급자 시간/반올림과 요율 증거가 별도로 필요하다. 파서는 test-only 상태로 유지한다.
2. 실제 기기 M4A는 edit list/다른 합법적 metadata/codec 모양을 가질 수 있다. 현재 알 수 없는 입력은 안전하게 거부한다. 정상 파일에서의 reportedMs/priming 호환 정책도 미확정이다.
3. 동기 JS bounded loop는 프로세스 격리·CPU 강제선점 보증이 아니다. 이 후보의 표본 상한과 작은 corpus 통과를 hostile input 전체에 대한 자원 보증으로 취급하지 않는다.
4. 기존 Terra 실 계수/schema·요율, cost owner/project cap·키/RBAC·legacy/live 기본값·출시 정책 P0는 그대로다.

다음 검토는 이 제한 parser의 보증 범위와 실제 인코더/공급자 증거 확보 조건을 확정하는 데 한정해야 한다. 이번에는 운영 parser 연결·실 API 호출·추가 TASK 발행을 하지 않는다.

## 보존·저장공간·종료

- 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` ref 불변 확인. 08 후보는 미수정.
- 기존 dev fixture SHA `24c86866cace586962de563683db0b3aecd2fe1dcf93e3985a9623325add3f1f` 전후 동일. 운영 DB·녹음·키·기기·기존 cache 접근/수정 없음.
- 이번 원시 Jest JSON 13개 401,889 logical bytes는 ignored artifacts에 로컬 보존한다. Git에는 상대경로·집계·SHA만 올린다. 코드/fixture 후보 10개 전체 논리합 118,508 bytes는 중간 측정이며 기존 수정 파일 본문을 포함하므로 신규 증가량으로 주장하지 않는다.
- 새 fixture·테스트·영수증·보고서는 보존 C등급. task artifact만 metadata/해시 확인, 전체 재귀 스캔 없음. 추가 저장공간 정리/기존 자료 삭제 0. 기존 회귀의 자체 임시 합성 SQLite teardown은 테스트 내부 한정이다. 볼륨 확보량 주장 없음.
- 비밀값·개인 절대경로 검사에서 공개 후보 일치0; raw 로그/로컬 경로는 Git에 넣지 않았다.
- **PRODUCTION_NO_GO / PUBLIC_COST_CLOSURE=false / AAB_READY=false**. signed AAB0/1·release graph0/1 미소진. TASK-026/028·Track B HOLD.
- CURRENT는 REVIEW로 제출한다. 일반 push 후 최종 원격 SHA는 사용자 응답에서 대조 보고하고 중단한다. PASS/REWORK는 ChatGPT가 결정한다.
