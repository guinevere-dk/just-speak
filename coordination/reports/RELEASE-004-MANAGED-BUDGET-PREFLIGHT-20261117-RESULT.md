# RELEASE-004 — 자동 예산 배포 전 검증 후속 결과

상태: **REVIEW / PREFLIGHT_PROGRESS**. 인증·정책 연결 대기. 배포 승인은 이미 있으며 추가 승인을 이유로 중단한 상태가 아니다. 이번 단계에서 native Linux 제어·FFmpeg 디코딩·보존된 복원본의 사본 이행을 확인했다. **자동 예산 운영 연결, HOLD 배포, 공식 비용 기준선 대사, 소유자 재개는 아직 완료되지 않았다.** 새 TASK를 시작하지 않는다.

판정일은 2026-11-17 KST다. 이번 helper 구현 커밋은 `cd51072a02158bf8e1662451e99a56ce5daeb155`이며, 운영 후보 소스 `6c3a100f5460327df8eea21f5003dc516e63fe90`와 서버 artifact `e070fde59ba363937a70cf569260d6bdb8c0f016`는 변경하지 않았다. artifact SHA-256은 `322c1a7a43ec380010a7f5478d5e20269d62f510a149ae96f3058ed0a8457177`다. 운영 Account는 `4e1b54c6ebf53bd7ef6f347be3e65441c829563e`, Gateway는 `2c7e5c970cdf95a587178ed988dee1d6b2ada609`를 유지한다.

[구조화 증거](RELEASE-004-MANAGED-BUDGET-PREFLIGHT-20261117-EVIDENCE.json). [이전 보고서](RELEASE-004-MANAGED-BUDGET-LIVE-20261117-RESULT.md)는 당시의 관측 기록으로 보존한다. 그 보고서의 native 실행 0회·DB 접근 0회는 이번 후속 실행까지 포함한 누적값이 아니다.

## 이번에 확인한 결과

| 검증 | 결과와 범위 |
|---|---|
| 실제 Linux UDS 제어 | native worker 1회, **28 checks PASS / 328 ms / exit 0**. Node v24.22.1, 빈 child 환경. 합성 기준선 쓰기 1회, 운영 기준선 쓰기·보호 입력 읽기·provider 호출 0 |
| 실제 FFmpeg | native worker 1회 안에서 version 1회와 decode 1회 완료. **디코딩 시험 1 PASS / 전체 555 ms / exit 0**. 고정 후보의 공개 모듈 4개와 3,176-byte 공개 음원 사용. 48 kHz·1채널·13,312 frames, 원본 fixture 불변 |
| 실제 복원본 사본 이행 | **1회 PASS**. 원본 DB 11개를 잠가 해시 확인 후 reference/candidate 각 11개로 분리. 복구 키 3 family 사용, 원본 불변 확인. 같은 고정 시각의 구버전 처리와 비교하여 권리·구매·영수증·미완료 작업을 보존하고 재시작·구버전 재개방 거부 확인 |
| 새 이행 helper 합성 시험 | 서로 다른 **28개 PASS = Node 9 + Windows wrapper 19**. Node 최초 8 PASS/1 환경 SKIP 뒤 해당 junction만 1 PASS/0 SKIP(2,838.6454 ms); wrapper 전체를 재실행해 19 PASS/0 SKIP. 중복 재실행을 추가 시험 수로 세지 않음 |
| 기존 관련 시험 | **415 PASS 유지**. 이번 보고서 작성 때문에 재실행하거나 숫자를 바꾸지 않음. 전체 저장소 시험 완료라는 뜻이 아님 |
| 최종 소스 점검 | root가 정본 workspace check PASS(`3e76…`, v88), staged diff·비밀/개인경로 scan PASS를 확인. 정본 v88과 내부 후보 v89를 구분 |

이행한 schema는 credit-packs 1→3, account-ai 2→3, account-deletions 1→3, subscriptions 1→2다. 나머지 일곱 DB는 바이트 불변을 확인했다. 기준 시각은 epoch ms `1794876075994`, KST 월초 전환은 `1796050800000`(2026-12-01 00:00 KST)으로 고정했다. 만료로 정리되는 행은 같은 시각의 구버전 결과와 비교했으며, 모든 원시 행이 무조건 남는다는 주장을 하지 않는다. 새 managed budget DB나 서버 runtime은 시작하지 않았다. 운영 DB를 새 schema로 이행했다는 뜻도 아니다.

## FFmpeg 출처와 검증 한계

공식 Debian HTTPS 다운로드 페이지와 InRelease → Packages → deb 체크섬, 패키지 control 및 정확한 실행 파일 멤버를 대조했다. 패키지 `7:5.1.9-0+deb12u1`은 1,821,764 bytes/SHA `2ba8ead87657c123ce6de2de5ecdbc1fb4ead9a4b317b85b8ec41e16c890fe01`, 실행 파일은 293,288 bytes/SHA `0dafc1360bb07743f76abeb1e4ae16b0aaa1331e9041a0e8d6a8524111dc0cbb`이며 서버의 고정 바이너리와 일치한다.

**GPG Release 서명은 검증하지 않았고 공유 라이브러리 출처도 독립 검증하지 않았다.** 공식 HTTPS 메타데이터·패키지 내용 일치와 공개 fixture의 실제 디코딩 성공을 각각 확인한 것이다. 모든 사용자 녹음이나 모든 codec의 호환성을 확인한 것은 아니다. OS sandbox 또는 OS 수준 네트워크 차단으로 표현하지 않는다.

## 인증·설정 상태와 남은 순서

조회용 Render 토큰의 **SaveOnly 저장은 사용자 완료 진술(USER_ACKNOWLEDGMENT)**로 기록한다. 저장 완료 UI를 직접 확인한 증거는 아니다. 제공된 권한 화면에서는 Services configuration Read·Monitoring Read, Environment/Secrets OFF와 나머지 권한 OFF를 확인했다. 토큰 원문은 기록하지 않았으며 실제 key GET·API 권한·후보 runtime 연결은 아직 검증하지 않았다. Gmail API는 활성화됐지만 **OAuth client/token 연결은 미완료**이며 send-only 연결과 실제 경보 수신도 아직 확인하지 않았다. 이 상태를 환경변수 쓰기 전체 0회로 표현하지 않는다.

최우선 P0는 인증과 owner·정책·인프라 바인딩을 완성하는 것이다. 이후 최종 설정을 비밀값 출력 없이 검증하고, 변경 없는 서버 artifact를 startup HOLD로 배포하여 정확한 deploy/readiness를 확인한다. 같은 runtime에서 공식 비용 기준선을 대사한 뒤에도 HOLD를 유지하고, 소유자 재개와 자동 한도·경보 영수증을 확인해야 한다. 자동 예산 운영 PASS나 공개 출시 GO는 아직 선언하지 않는다.

| 관문 | 이번 변경 |
|---|---|
| L1 | 내부 v89 상태 유지 |
| L2 | 내부 QA 상태 유지 |
| L3 | 내부 구매 QA 상태 유지 |
| L4 | 자동 예산 운영 미연결 유지. native UDS·FFmpeg 검증 완료 추가 |
| L5 | 보존된 복원 스냅샷 사본의 이행 검증 완료. 최신 live 백업이라는 주장 없음 |
| L6 | 사용자가 확인한 Play 자격 상태 유지 |

후속 인계는 후보 브랜치의 [인증 연결 절차](https://github.com/guinevere-dk/just-speak/blob/cd51072a02158bf8e1662451e99a56ce5daeb155/docs/MANAGED_BUDGET_CREDENTIAL_HANDOFF.md), [최종 설정 체크리스트](https://github.com/guinevere-dk/just-speak/blob/codex/managed-budget-live-20261117/docs/MANAGED_BUDGET_CONFIG_CHECKLIST.md), [같은 runtime의 기준선 제어](https://github.com/guinevere-dk/just-speak/blob/6c3a100f5460327df8eea21f5003dc516e63fe90/docs/AI_BUDGET_DEPLOYMENT_CONTROL.md)를 따른다. 이 도구와 안내는 후보 브랜치에 보존하며 협업 브랜치에는 결과·증거·현재 관문만 반영한다.

## 실제 효과와 보존

원격 presence/metadata 조회는 실제 수행했고 전체 호출 횟수는 이 문서에서 새로 추산하지 않는다. 실제 native 제어 worker 1회, FFmpeg worker 1회(version 1/decode 1), PC private 복원본 사본 이행 1회를 수행했다. PC 원본 DB 파일 11개의 읽기 검증과 복구 키 사용이 있었으므로 모든 DB/키 접근이 0이라고 기록하지 않는다. 원격 운영 DB 읽기·변경, PC 원본 DB 변경은 없었으며 결과는 공개 영수증으로만 보고했다.

운영 deploy·AI/provider·결제·메일 전송·Play 변경·한도 변경·백업 재캡처·기존 파일 삭제는 0이다. 사용자 credential staging과 Gmail API 활성화는 별도 실제 설정 진행으로 기록했다. 공개 보고서에는 키 원문·개인 식별값·DB 내용·개인 절대경로를 포함하지 않는다. 기존 보고서·실패 증거·복원본·합성 사본은 보존한다. 배포 후보 artifact는 변경하지 않았으며 정본·CURRENT·관문 문서 변경과 최종 커밋은 별도 실행기록에 연결한다.

이번 생성 범위의 metadata만 측정한 결과 **4,081파일 / 25,524,331 bytes**다. C등급 후속 증거로 보존하고 삭제는 0이다. 같은 범위의 직전 실측이 없어 증가량은 비교하지 않으며, 전체 볼륨 증감도 아니다. 실제 private 출력은 정기 workspace 감사에서 제외하고 보존했다. root의 최신 서비스 조회에서도 두 서비스 각각 0.5 CPU·512 MB·1 instance·1 GB disk, branch/build pin 유지와 deploy 0을 확인했다.

## 공개 증거 SHA-256

| 증거 | SHA-256 |
|---|---|
| [priorReport](../../coordination/reports/RELEASE-004-MANAGED-BUDGET-LIVE-20261117-RESULT.md) | `1d58133f3ac63846a5fc85b52a0eef5da28b1380c8b20c2f3d42a8ab9cf097fd` |
| [priorEvidence](../../coordination/reports/RELEASE-004-MANAGED-BUDGET-LIVE-20261117-EVIDENCE.json) | `003511a52f34d667cd232f56419f10421da481ef3d6250ec6584ce5dea43920b` |
| [linuxControl](../../artifacts/managed-budget-deployment-control-native-20261117/actual-linux-receipt.json) | `5f4dff26fb145b46832eb7f3b2d1f74a86ef2a5645baa9e6b08b025902343c7d` |
| [linuxControlManifest](../../artifacts/managed-budget-deployment-control-native-20261117/probe-r2-manifest.json) | `c28771eab03d8291db946be9a74b0d3b209548a2f077c5907a24776df5ebc1fb` |
| [ffmpegProvenance](../../artifacts/ffmpeg-debian-provenance-20261117/RESULT.json) | `d7b52ee59894f4071581b05813b3a8361cd5968f5662c31508bd32694c18be43` |
| [ffmpegDecode](../../artifacts/ffmpeg-debian-provenance-20261117/actual-linux-decoder-receipt.json) | `4c5af987fb0132c77cbcdedd082d8acfb3cdf0d0b4065a4cfb7b7ed3e568d38a` |
| [actualMigration](../../artifacts/account-migration-actual-4318b6448b294335a8bff1c063d8901c.json) | `858cde5c9d14d077acca38f0e8ba6dc2126be796376d3efb56d980b76fdf0503` |
| [migrationInitialTests](../../artifacts/account-migration-rehearsal-validation-20261117-r1.json) | `20d26a35edfa0695e818bb9c794278d0b45b3496c637b26eed5b111d100a923c` |
| [migrationFollowup](../../artifacts/account-migration-rehearsal-followup-4318b6448b294335a8bff1c063d8901c.json) | `e9e293220f7e4a1b92a295172c4b2ddaa9b819bc72fa361acca288ecf72d2abc` |
| [artifactBranch](../../artifacts/account-managed-budget-artifact-KvLd36/branch-validation.json) | `5d34e30f4d1a8856f8ecc065c729efe957a73c2f3cb6926e4eb1be354d6317a3` |
| [scopedStorage](../../artifacts/managed-budget-preflight-storage-20261117.json) | `82685bc82ab2b5c5733e4c32eafb12503327a8fd2ab0af79b506312dcb1e2a79` |

현재 wrapper SHA는 `d8d1361e2193795f5334e6817e4f317d1682a8a89905d0644ec659206c0c1b66`, child SHA는 `7fab845d6087304041137fa23304896b992b4ed5c8653564d27766a8e7d093a2`로 검토된 값과 일치한다. JSON에는 테스트 파일 해시와 결과별 신뢰 범위도 기록했다.
