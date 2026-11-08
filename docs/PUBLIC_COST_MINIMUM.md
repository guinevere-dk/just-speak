# PUBLIC-COST-CLOSURE-08 후속: 최소 출시 비용 방어

2026-11-08 KST / 검토 후보, 운영 미적용. `PUBLIC_COST_CLOSURE=false`, `PRODUCTION_NO_GO`.

## 결정

**전용 OpenAI 프로젝트의 enforced monthly spend limit + AI를 호출하는 계정 서버 1개 + 기존 영속 SQLite 예산 + 모든 재기동의 HOLD/수동 재개**를 권고한다. 별도 witness 서비스를 출시 선행 조건으로 새로 만들지 않는다. 그러나 실제 계정의 한도·키 격리와 단일 writer/복구 관문은 아직 UNKNOWN이다. 이 대체 통제를 증명하기 전에는 08의 witness, PUBLIC 필수 정책, 구 Gateway 차단을 제거하거나 우회하지 않는다. 이번 후보는 공식 계수 어댑터와 패키징 회귀만 실행 가능하게 개선했으며 단순 구조를 운영에 연결하지 않았다.

이는 금액 한도를 절대 한 푼도 초과하지 않는 보증이 아니다. 공급자의 지연·키 유출에 따른 잔여 위험은 별도다. 무중단 자동 복원/다중 writer가 필요한 단계가 되면 독립 권한 저장소를 다시 검토한다.

## 공식 근거와 실제 설정의 구분

| 항목 | 공식 문서 확인 | 이 프로젝트의 실제 상태 |
|---|---|---|
| 조직·프로젝트 월 지출 한도 | 둘 다 hard enforcement 지원. alert만으로는 차단하지 않음. 적용 범위/오류코드가 구분됨 | 설정값·enforcement ON·한도 소유자 UNKNOWN |
| 적용 지연 | 추적 지출 전파 중 소액 초과 가능. 정량 최대 지연/초과 보증은 확인 못함 | 운영 실측 안 함 |
| 키 분리 | 프로젝트 전용 service account와 제한된 endpoint 권한 지원 | 운영 key의 project/공유 여부 UNKNOWN; 키 본문 읽지 않음 |
| 선불·auto recharge | 잔액 소진도 지연 가능. recharge limit은 사용액 cap과 다름 | 결제 형태/auto recharge UNKNOWN |

조직 cap은 다른 프로젝트도 영향을 받으므로 다른 앱 예산을 침범하지 않는 배분을 먼저 확인한다. 프로젝트 cap, 조직 cap, OpenAI가 정한 usage tier는 서로 다르다. 한도 도달 오류는 `project_spend_limit_exceeded`/`organization_spend_limit_exceeded`이고, 월 주기나 한도 변경 뒤 다시 허용될 수 있다. 서버 HOLD는 공급자 월 초기화만으로 풀지 않는다. [OpenAI Spend limits](https://developers.openai.com/api/docs/guides/spend-limits), [프로젝트·service account·키 권한](https://help.openai.com/en/articles/9186755-managing-projects-in-the-api-platform), [선불 지연](https://help.openai.com/en/articles/8264644-setting-up-and-managing-prepaid-api-billing).

설정은 변경하지 않았다. 과거의 ‘프로젝트 budget은 항상 soft’라는 검색 요약 대신 현재 공식 본문을 기준으로 판단했다. 프로젝트 키는 다른 프로젝트와 분리되지만 그 프로젝트의 다른 키/Playground 호출까지 서버 예산이 통제하는 것은 아니다. 전용 프로젝트에 다른 소비자가 없다는 확인이 필요하다.

## 구조 비교

| 관점 | 08 독립 witness | 권장 최소 구조 |
|---|---|---|
| 추가 비용 | 별도 durable store/서비스·운영자·장애 대응 필요, 실제 견적 UNKNOWN | 새 상시 witness 서비스 0개. 기존 계정 서버/디스크 사용, FFmpeg CPU·저장 여유 실측은 필요 |
| 요청 경로 | SQLite 변경과 독립 head 동기 ACK, 매번 전체 상태 hash | 한 서버에서 선예약 transaction 후 provider 호출. 공급자 cap은 별도 최후 방어 |
| 복잡도 | 동기 callback으로 원격 durable ACK 요구, 네트워크·ACK 손실·복원 순서 문제 | 배포/재시작 때 AI 일시 중지, 담당자가 비용 대조 후 재개. 가용성보다 안전한 중지 선택 |
| 오래된 DB | rollback되지 않은 witness head와 digest가 다르면 자동 거부 | 매 기동마다 메모리 admission CLOSED. 원장 복원만으로 키 사용 불가. 최신 공급자 집계/미정산분과 대조 전 재개 금지 |
| 다중 writer | 실제 직렬화 witness가 있어야 안전; 현재 인터페이스·합성만 존재 | 인스턴스1·worker1·키 소유자1. 중복 인스턴스가 없다는 배치 증거 필요; SQLite를 전역 분산 cap으로 부르지 않음 |
| 장애/잔여 위험 | witness 자체 rollback, 원자성 실패, 전체 원장 hash 비용 | 운영자 잘못된 재개, 지연 청구·키 유출·정책 변경. provider cap은 즉시성/절대 초과액 보증 없음 |

08에서 줄일 부분은 매 요청 전체 원장 hash, 별도 witness의 동기 원격 transaction, 자동 stale-DB 복구를 위한 분산 프로토콜, 자체 tokenizer 필요성이다. **고객 구매/사용 원장과 전역 비용 원장 통합은 이번 단순화에 포함하지 않는다.** 두 원장 간 실패 시 과예약은 남기되 자동 환급/재전송으로 비용 한도를 되살리지 않는다. 고객 잔액 보존을 이유 없는 DB 이관과 맞바꾸지 않는다.

## 최소 요청·복구 흐름

1. 기존 Gateway는 독립 live 호출을 계속 거부. 향후 별도 승인된 배포에서 Gateway의 provider key도 제거하고 양쪽 시작점/라우트를 대조한다. 계정 서버만 전용 project key 사용, 허용 모델/endpoint 최소화.
2. 인증·동의·무료3/유료총33·멱등성·가입 속도 검사 → 음성 검증/전체 입력 계수 → 일·월 최대비용과 동시성 선예약 → 공급자 호출1회. 오류에 자동 재시도/다른 key 우회 없음.
3. 예산 JSON 누락/손상/만료, unknown outcome, provider 한도 오류, 실사용량 초과는 HOLD. 실패에도 예약 금액은 유지, 확정 종료만 slot 해제. 로그에는 텍스트·음성·키가 아닌 집계/오류코드만.
4. 모든 프로세스 시작은 **DB의 running 값과 무관하게** CLOSED. 일반 재시작도 동일. 승인된 제어 경로가 현재 프로세스의 새 nonce에 바인딩된 재개를 받기 전에는 AI 불가. 오래된 DB나 env flag만으로 자동 재개 불가. 복원은 writer 정지→AI key 비활성/분리→복원→대조→수동 재개 순서. 이 경로는 아직 구현·운영 입증 전이므로 witness 제거 금지.
5. 대조는 독립된 공급자 비용/최근 지출과 로컬 예약·미정산을 비교한다. 공급자 관측이 지연되거나 미정산이 남으면 HOLD 유지. 안전한 상한을 모르면 현재 기간 예산을 전부 소비한 것으로 잡고 자동 재개하지 않는다. 원장 행을 삭제하거나 고객 횟수를 차감해서 복구하지 않는다.
6. 출시 초기 동시성1, 자동 retry0 권고. 서버 월 예산 M ≤ 프로젝트 한도 P, 일 예산 D ≤ M. P와 실제 감당 가능 금액 사이에 여유를 두되, 미공개 propagation 지연을 임의의 숫자로 ‘보장’하지 않는다. 80/100% 및 provider 차단/unknown 알림과 모바일 집계 조회면 충분하며 새 관제 서비스는 만들지 않는다.

## M4A: 새 decoder 없이 FFmpeg

권장 구현은 서버 전용 신뢰된 FFmpeg 실행 파일 하나다. 공식 서명된 소스 또는 신뢰하는 배포판의 서명된 패키지에서 고정 버전·해시·build configuration을 기록한다. 출처 미확인 PATH 바이너리나 자동 최신 다운로드를 사용하지 않는다. 이번에는 설치/디코드 실행을 하지 않았다. [공식 배포·서명](https://ffmpeg.org/download.html).

원본 앱 M4A/사용자 녹음은 그대로 보존하고 요청별 제한된 임시 입력에서만 실행한다. FFprobe의 duration/클라이언트 신고값만으로 승인하지 않는다. 별도 비권한 worker에 키/env/사용자 디렉터리를 주지 않고 네트워크를 막는다. `-protocol_whitelist file,pipe`, MOV/M4A demuxer, 첫 audio stream, mono PCM16/16kHz 출력, `-nostdin -xerror`, threads1을 사용하되 프로토콜 옵션만으로 OS 파일/네트워크 격리가 됐다고 주장하지 않는다. [FFmpeg protocols](https://ffmpeg.org/ffmpeg-protocols.html), [FFmpeg CLI](https://www.ffmpeg.org/ffmpeg.html).

초안 명령(미실행, 고정 바이너리/격리 검증 후):

```text
<PINNED_FFMPEG> -nostdin -hide_banner -loglevel error -xerror -threads 1 -protocol_whitelist file,pipe -f mov -i <PRIVATE_REQUEST_INPUT> -map 0:a:0 -vn -sn -dn -ac 1 -ar 16000 -c:a pcm_s16le -threads 1 -f s16le pipe:1
```

부모가 입력 bytes, wall timeout, PCM bytes, stderr, 자손 종료를 강제한다. 제안 한도는 기존 요청 크기 상한 유지·180초·PCM5,760,000bytes·stderr4KiB·wall10초다(성능 실측 후 확정). 종료0/EOF/완전한 sample/한도 이내일 때만 길이=`bytes/32000`을 승인한다. **`-t 180`으로 잘라 성공한 결과를 원본≤180초의 증거로 쓰지 않는다.** 초과/손상/timeout/추가 stream·외부 참조 등 모호한 입력은 거부. 공급자에는 검증한 canonical PCM/WAV만 보내서 검증본과 과금본이 달라지는 문제를 막는다. 원본 재저장·삭제 없음. 정상 M4A, 위조 duration, tail, 긴 무음, 다중 stream, 잘린 파일, 외부참조, timeout/자손0 시험이 P0 종료 증거다.

## Terra 입력: 공식 계수 우선

`POST /v1/responses/input_tokens`는 입력 구조를 계수하며 생성하지 않는다. 공식 도움말은 무료·일반 inference quota 미소비를 명시한다. system/user/schema까지 전달하고 출력은 별도1200토큰 상한으로 예약한다. 자체 tokenizer는 필수가 아니다. plain text나 ‘글자/4’는 전체 요청/한국어/schema를 보증하지 못한다. [공식 계수 가이드](https://developers.openai.com/api/docs/guides/token-counting), [계수 API 계약](https://developers.openai.com/api/reference/resources/responses/subresources/input_tokens/methods/count), [비용·전체 입력 설명](https://help.openai.com/en/articles/4936856-understanding-and-counting-tokens).

이번 `OpenAiInputTokenCounter` 후보는 기존 meter와 같은 입력 검증 함수를 사용한다. 고정 URL/모델·구조, redirect 금지, timeout≤5초, 동시≤2, 응답≤4KiB, retry0, 오류 본문 미노출, 잘못된 count 거부다. 출력 제어 `max_output_tokens/store`는 계수 endpoint로 보내지 않고 input/model/reasoning/text만 보낸다. runtime에 자동 연결하지 않았고 **실제 Terra+schema 호환/지연/권한은 미시험**이다. 계수도 사용자 텍스트를 공급자에 보내므로 기존 개인정보 동의/보존 조건을 그대로 적용한다.

대안은 공급자가 보장한 모델 전체 context 상한/최고 요율을 매 요청 예약하는 것이다. 네트워크1회는 줄지만 과예약이 커지고 무료 요청 가용성이 급격히 낮아진다. 08의272K 정책값을 실제 입력이 반드시 그 이하라는 증거로 쓰면 안 된다. UTF-8 byte 수에 임의 상수를 붙이는 추정도 채택하지 않는다. **공식 계수 성공 → 해당 count와 최대 출력 선예약**을 선택하며, 계수 실패 시 유료 생성도0이다. 실제 정책가격은08의 보수적 요율을 유지하되 출시 시점 공식 요율·모델 계약을 다시 바인딩한다.

## P0 종료 및 남은 최소 단계

| 단계 | 종료 증거 | 현재 |
|---|---|---|
| 1. 단일 비용 권한 운영 계약 확정 | 전용 project/key 소유자·project/org hard enforcement·금액·타 소비자 없음·Gateway 키 없음·instance/worker1·중단 책임자. 비밀을 제외한 읽기 전용 증거 및 변경 승인 | UNKNOWN / 최우선 |
| 2. 후보 통합 1회 | FFmpeg 신뢰·격리/음성 matrix, 공식 count의 Terra/schema 호환, 재기동 nonce HOLD/오래된 snapshot·중복writer·미정산·한도 오류·경보 합성 시험. 이후에만 witness 대체 검토 | 미완료; 현재 guard 유지 |
| 3. 검토된 배포·출시 관문 | 실제 목표 Linux/Node24.22.1 artifact/native check·정지/복구 훈련, Play 상품 월12,900원/무료3/총33·기존 구매권 보존 전환·환불/RTDN·삭제/백업·법률고지·앱 E2E 확인. 운영 배포/유료 호출/Play는 별도 명시 승인 | 이번 작업 금지, NO_GO |

패키징6개 합성 회귀는 별도 해결했다. 이는 전체 출시 P0가6개 모두 끝났다는 뜻이 아니다. Windows 로컬 Node24.15.0에서 기존 native module을 사용한 결과이며 목표 Linux/Node24.22.1 신규 설치나 배포를 대신하지 않는다. 기존 앱·구매/개인정보 DB·무료3/유료총33·₩12,900·Gateway 차단은 변경하지 않는다. 가입 제한과 전체 지출 예산은 신규UID 악용의 총비용을 억제하지만 같은 사람 식별을 보장하지 않으며 추가 개인정보 수집도 하지 않는다.
