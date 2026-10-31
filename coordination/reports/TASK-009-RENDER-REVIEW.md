# TASK-009 — ChatGPT 독립 Render 읽기 전용 확인

- 확인일: **2026-10-31 (Asia/Seoul)**.
- 확인 주체: **ChatGPT**. TASK-009 Codex 결과보고 `8f372bfeebc954ecc1f3d02b9fd49572f1cafe0d` 이후 별도 검토. Codex의 10:47~10:48 Render 미조회 기록을 덮거나 소급해 수정하지 않는다.
- 범위: 기존 연결된 Render MCP의 `get_service` 1회, `list_deploys` 1회 (`limit=2`). **환경변수 값, Secret Files, 로그 본문, DB/디스크 파일, 설정 변경, 배포/재시작, 인증/결제 정보 접근 없음**. `PRODUCTION_GO=false`.
- workspace: `tea-dapqba8473hc73bt7u30` (과거 사용자 승인된 VERORY workspace, 새 선택/설정 변경 없음). 이번 조회 결과의 `ownerId`도 일치.
- 대상 서비스: `srv-db9j7ndg1s2s738ts8mg` = **`just-speak-account-verification`**, 별개 LIVE `just-speak-beta-gateway`가 아님.

## 현재 제공자 메타데이터에서 확인된 것

| 항목 | 직접 관찰 | 증거/한계 |
| --- | --- | --- |
| 서비스 ID·이름·workspace | 모두 일치 | Render `get_service` (서비스 메타데이터) |
| 소스 저장소 | `guinevere-dk/just-speak`, branch `codex/account-verification-20261017` | 현재 운영 코드가 `codex/isolated-learning-transfer`와 같은 브랜치라고 오인하지 않음 |
| Auto Deploy | `no` / `off` | GitHub 협업 문서 push 자체로 자동 배포되지 않는 설정으로 표시됨; 실제 배포 실행하지 않음 |
| 서비스 형식·지역 | web_service / Singapore, instance 1 | live 상태/가용성 지속성/기기 E2E 증명 아님 |
| persistent disk | 서비스에 disk 설정 존재, mount `/var/data`, configured size 1 GB | **디스크 여유/DB 내용/독립 보관/복구 검증 아님** |
| readiness 설정 | `/readiness` | 이 경로에 직접 HTTP 호출하지 않았으며 200을 새로 확인하지 않음 |
| 최신 배포 ID | `dep-dbfu8uh42hec73d11e2g` | Render `list_deploys` |
| 최신 배포 상태·시각 | `live`; 완료 **2026-10-27 08:39:15 KST** (UTC 2026-10-26 23:39:15) | 2026-10-31 현재 읽기 전용 메타데이터, 신규 health/readiness 검증 없음 |
| 최신 배포 Git commit | `4e1b54c6ebf53bd7ef6f347be3e65441c829563e` | build command에도 해당 Git hash 고정 조건이 존재; 10/25~27 역사 문서와 일치 |
| 이전 배포 ID | `dep-dbermtrrjlhs738m2i5g`, `deactivated` | 현재 LIVE 상태로 혼동하지 않음 |
| 실행 Node 패치 버전 | **NOT_VERIFIED** | Render 서비스/배포 메타데이터에서 현재 Node 프로세스 버전을 직접 반환하지 않음. 10/27 Node24.22.1은 과거 기록 |
| 실제 sourceRevision / artifact | **NOT_VERIFIED** | 제공자 응답에는 내부 빌드 artifact의 source hash 식별자가 직접 노출되지 않음; 과거 매핑은 10/25~27 기록으로 구분 |

## 출시 영향

- **소스-운영 배포 격차 직접 확인**: 현재 Live commit `4e1b54c...`는 TASK-001/002/003의 신규 credit 회복/AI 정산/유료 계정 삭제 구현 커밋보다 앞선 구세대 배포다. 이를 근거로 신규 안전장치가 운영에 반영되었다고 선언할 수 없다. sourceRevision 별도 확인이 남지만, 현재 제공자가 노출한 배포 commit과 build hash pin은 구세대임을 직접 지지한다.
- `autoDeploy=off`이며 GitHub 문서 변경은 서비스 배포 명령이 아니다. 운영 DB에는 과거 실거래/계정 상태가 존재할 수 있으므로 임의 재배포·구형 바이너리 롤백·DB 마이그레이션·개별 파일 복원을 하지 않는다.
- `PRODUCTION_GO=false`. 외부 Play 결제 계정 긴급 경고의 영향, 독립 백업/동일 키·writer fence, 실제 데이터 migration, Linux Node 및 Play/RTDN/AI E2E, 법률·유료 탈퇴 처리와 실제 앱 signed AAB는 별개 P0다.
- 원 TASK-009의 Render `BLOCKED_ACCESS`는 **ChatGPT의 별도 현재 확인으로 대상 선택/서비스 배포 메타데이터 범위에서 해소**됐지만, 그 이후의 환경/운영 무결성·릴리스 승인이 완료됐다는 뜻은 아니다. 이 사실은 원 Codex 보고서의 '당시 사용자 답변 대기'와 모순되지 않으며 재현 기록을 보존한다.

## 검토 출처

Render MCP `get_service(serviceId=srv-db9j7ndg1s2s738ts8mg, workspaceId=tea-dapqba8473hc73bt7u30)`와 `list_deploys(serviceId, workspaceId, limit=2)`. 독립 확인에 사용된 기존 워크스페이스 승인은 이전 VERORY staging 기록에 따라 재질문 불필요. 사용자/고객/테스터 개인정보, 구매 토큰, 비밀 URL, 인증 계정 표시 등은 본 문서에 포함하지 않는다.
