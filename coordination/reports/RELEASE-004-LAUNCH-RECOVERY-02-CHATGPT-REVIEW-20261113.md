# RELEASE-004-LAUNCH-RECOVERY-02 — ChatGPT REVIEW (2026-11-13)

**출시상태: NO-GO / 11월 11일 납기 초과**

- **판정: PARTIAL_ACCEPTED / OWNER_APPROVAL_REQUIRED.** 검토 기준 원격 SHA `ffbd5aab7783b627b50cecc735b05f37cc1571c6`. L1~L5 BLOCKED, L6 UNKNOWN, 관문 해제 **0/6**.
- **실제 진전:** 검증된 공개 입력/strict graph 실행기와 401개 PASS(독립 재실행 아님). Gradle 프로세스 42.191초 실행·1/1 소진, 남은 자손0·AAB build/sign0. 실행은 Kotlin `kotlin-util-klib-metadata:2.1.20` JAR의 **미등록 checksum**에서 중단. 해시 불일치·변조 발견과 구분하며 probe 진입0, 실제 release graph0, AAB_READY=false.
- **후속 후보:** v4 policy 806artifact·808hash는 이전805policy의 알려진 checksum 빈칸 1개만 추가. 새 JAR101,446B/SHA256 `f2d5e684715b920b6084968e6c33c8bb05b0b6b97919800e2f221d9418240c7d`는 공식 HTTPS·동일 출처 SHA1과 일치한다는 Codex 근거가 있으나 **독립 publisher PGP 서명 미검증, 공식 SHA256/512 sidecar 부재**. 아직 미실행이므로 해결 완료가 아니며, 이후 다른 artifact 누락 가능. 기존 실행 정책·root 보존.
- **출시와 권한:** 실제 Play Internal 서명 앱88 없음. 현재 제한된 graph 실행 권한은 **1/1 전부 소진**, 독립 AAB build/sign **0/1 미사용**. 기존 승인으로 자동 재시도·서명·Play upload/실거래·AI·운영 작업 시작 금지.
- **권고:** 반복 승인 왕복을 줄이려면 사용자가 별도로 범위를 승인하는 조건에서 **동일 비서명 graph 진단 최대 3회 추가**를 한꺼번에 허용하는 방식을 고려. 각 시도는 이전의 strict 검증·공식 입력·보존·관측 한도 유지, 파일별 missing checksum만 확인 후 정책 보완, 실패 원인이 바뀌거나 검증 불충분하면 중단. 시간/호스트 수신/저장량은 3회 합산 한도를 명시하고, weak provenance(독립 서명 없는 Maven 공식 바이트+SHA1 증거) 수용 여부를 소유자가 결정해야 한다. **이 검토는 실행 승인 아님.**
- 다음 상태: **REVIEW 대기 / OWNER_APPROVAL_REQUIRED**. 추가 승인 전에는 Gradle 재실행0, 새 Codex 작업 발행0. 사용자 선택 후 동일 한 문장 목표 작업의 권한 경계만 수정한다.

[Codex 결과](RELEASE-004-LAUNCH-RECOVERY-02-RESULT.md) · [증거색인](RELEASE-004-LAUNCH-RECOVERY-02-EVIDENCE/review-evidence-index.json) · [출시 관문표](../RELEASE-004-LAUNCH-GATES.md)
