# STORAGE-CLEANUP-P1-PILOT / REVIEW

2026-11-01 KST. **승인된 파일 하나 삭제 성공, 사후검사 통과. 여기서 중단한다.**

## 승인 및 범위

사용자가 이 채팅에서 2026-11-01(KST) STORAGE-AUDIT-02의 P1 중 아래 **파일 하나**에 대한 삭제 및 RAM 상태의 영구 제거를 명시 승인했다. 기존 C등급 AVD 보호 규칙의 수동 예외다. 이 승인으로 일반 자동 삭제, 다른 P1/P2/P3, AVD 전체, 영구 데이터/키/증거 정리가 허용되지는 않는다. 기존 정책 파일은 수정하지 않았다.

`<WORKSPACE>\.local-beta\rc-audit\avd\JustSpeakRcFresh.avd\snapshots\default_boot\ram.img`

## 실행 결과

| 항목 | 실제 결과 |
|---|---|
| 사전검사 | 19:53:57~19:53:58 KST, PRECHECK_PASS |
| 삭제 및 사후검사 | 19:54:32 KST, 승인 파일 부재 확인 |
| 삭제 파일 수 | **1** |
| 삭제 전 논리 크기 | **2,684,420,096bytes (약2.500GiB)** |
| 삭제 전 Win32 저장량 | **2,684,420,096bytes** |
| C: 여유 — 삭제 전 | 53,606,625,280bytes |
| C: 여유 — 삭제 후 | 56,291,663,872bytes |
| C: 여유 관측 증가 | **2,685,038,592bytes** |
| 파일 저장량 대비 차이 | +618,496bytes. OS/다른 프로세스·측정 간격 등의 영향을 포함하므로 전부를 이 파일의 효과로 단정하지 않음 |
| 잔여 P1 RAM 파일 | **4개 / 10,737,680,384bytes (약10.000GiB)**, 삭제 미승인·미실행 |
| AVD 부팅 정상성 | **미검증**. AVD 실행/재생성 없음 |

논리 크기, GetCompressedFileSizeW 저장량, C: 볼륨 여유 변화는 별도 수치로 보존했다. 삭제 핸들을 모두 닫은 뒤 파일 부재와 볼륨 여유를 확인했다. 이 보고서 생성 등 이후 작은 디스크 변화는 위 측정 시점에 포함되지 않는다.

## 사전검사 근거

- workspace:check 통과, 기준 폴더/branch/1.1.9(88)/release82 계보 확인.
- 승인 절대 경로가 workspace 내부의 정확한 파일이며 resolve 결과·2,684,420,096bytes·hardlink수1 일치. 파일과 모든 상위 경로에 reparse/정션/링크 없음.
- STORAGE-AUDIT-02의 AVD122파일 전체 목록·크기·정수 nanosecond mtime·hardlink수를 대조해 변경 없음. RC default_boot의 항목은 해당 RAM 하나뿐이며 새 snapshot metadata 없음. 마지막 실행 인자에 `-no-snapshot` 존재.
- **파일 핸들 미사용 검사:** Windows CreateFileW로 READ|WRITE|DELETE, share mode0, OPEN_EXISTING 배타적 열기 성공. 프로세스 이름만으로 판단하지 않았다. 데이터 쓰기/메모리 내용 열람은 하지 않았다.
- 삭제 직전 PowerShell에서도 FileShare.None 배타적 열기 재검사에 성공했다. 이어 FileShare.Delete의 가드 핸들을 유지해 다른 read/write 접근을 차단하고, 크기/mtime 재대조 후 **단 한 번의 `Remove-Item -LiteralPath`**로 지정 파일만 삭제했다. 재귀/와일드카드/대체 경로/재시도/권한 우회 없음.
- 사용자 명시 예외가 기존 일반 C등급 보호보다 이 파일에 한해서 우선한다. 기존 Git 추적 파일 삭제가 아님을 확인했으며, 그 밖의 정책·출시·QA·TASK-026 제한은 그대로 유지했다.

## 보호 파일 및 다른 AVD 확인

사전/사후 보호 파일224개의 **크기·mtime·파일 identity·hardlink수**가 모두 같다. 범위는 다른 AVD 파일 전체와 RC Audit 외부 APK·로그·캡처·증거를 포함한다. userdata base/overlay·암호화 키·설정도 포함한다. RAM/영구 디스크/암호화 키의 내용을 새로 해시하거나 공개하지 않았으며, 전체 byte-level 무결성 또는 부팅 성공을 주장하지 않는다.

| AVD | 파일 수 전→후 | 논리 bytes 전→후 |
|---|---:|---:|
| JustSpeakUiQa | 26→26 | 5,060,703,318→5,060,703,318 |
| JustSpeak07B | 23→23 | 4,947,325,811→4,947,325,811 |
| JustSpeakRcFresh | 25→24 | 4,452,136,140→1,767,716,044 |
| Task008Isolated | 24→24 | 4,076,614,806→4,076,614,806 |
| Task007Isolated | 24→24 | 4,023,530,742→4,023,530,742 |

모든 AVD의 파일 집합과 메타데이터는 승인 RAM 하나의 부재만 제외하고 같다. P2 캐시는 그대로다. P3 Gradle 변환물에는 삭제/수정 작업을 하지 않았다.

## Git 및 기존 변경 보호

HEAD는 전후 **b745b959f0fe51d174671b3647c0c392c3f00461**, branch codex/isolated-learning-transfer로 유지됐다. 이전부터 있던 tracked 수정 AGENTS.md/docs/WORKSPACE.md와 untracked 감사 정책·보고서·스크립트는 사전/사후 SHA256이 같다. 기존 변경을 stash/reset/clean/삭제/수정하지 않았다. 새로 추가한 것은 이번 pilot의 검사/실행 스크립트와 증거/결과보고뿐이다. staged 변경0, 커밋/푸시0회이며 원격 반영을 주장하지 않는다. CURRENT/TASK-026은 변경·재개하지 않았다.

실행 스크립트는 정확한 고정 경로 하나만 지원한다. 기존 BEFORE/AFTER 증거가 있으면 재실행을 차단하며 다른 경로를 받지 않는다. 이 파일들의 존재가 후속 삭제 승인을 뜻하지 않는다.

## 보존 기록

- 사전검사·승인·보호 목록·Git 상태 (`STORAGE-CLEANUP-P1-PILOT-BEFORE.json`, 로컬 전용·Git 제외)
- 삭제 후검사·볼륨 여유·Git 상태 (`STORAGE-CLEANUP-P1-PILOT-AFTER.json`, 로컬 전용·Git 제외)
- 5개 AVD 파일 집합·크기 대조 (`STORAGE-CLEANUP-P1-PILOT-AVD-CHECK.json`, 로컬 전용·Git 제외)
- `scripts/storageCleanupP1Pilot.py` (로컬 전용 보존)
- `scripts/storageCleanupP1Pilot.ps1` (로컬 전용 보존·재실행 금지)

AVD/Gradle/앱 빌드·다운로드·기기 재생성·다른 파일 정리·Git 커밋/푸시는 실행하지 않았다. **시험 정리1건으로 종료하며 나머지 P1 4개 및 P2/P3는 별도 승인 전 실행 금지다.**

## 공개 통합 주석 — 2026-11-01

이 문서의 실행·Git 상태는 각 조사 시점의 역사적 기록이다. 최초 감사와 정밀 조사는 삭제0건이며, 이후 별도 승인된 정리는 STORAGE-CLEANUP-P1-PILOT-RESULT.md의 파일1건뿐이다. 이번 통합에서는 삭제·복원·AVD/빌드를 실행하지 않았다. <WORKSPACE>는 기준 저장소, <OPBUILD>는 기존 격리 빌드 영역이다. 원시 JSON과 pilot 실행 스크립트는 원본 그대로 로컬에 보존하고 개별 Git 제외한다. 공개본의 로컬 증거는 GitHub에서 열 수 없으며 독립 재검증에는 로컬 보존본이 필요하다.
