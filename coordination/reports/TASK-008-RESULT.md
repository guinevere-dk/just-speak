# TASK-008 결과보고서

- 상태: **REVIEW — ChatGPT 검토 대기**
- 구현 커밋: `9416a7809fe5370992db8a230a980eb6c395de39`
- 시작 커밋: `cb960bae6df6178f9da2d1df86b7fc82f306719b`
- 브랜치: `codex/isolated-learning-transfer`
- **PRODUCTION_GO=false**
- 권장 모델: GPT-6 Astra / High. 세션의 실제 모델·추론 수준을 도구로 검증하거나 전환하지 못했으므로 권장 모델을 실제 사용했다고 단정하지 않는다.

## 변경 내용

`LocalDevelopmentApp`의 기존 세 native/development gate와 guest session 이후, 명시적 `QA SYNTHETIC 미리보기` 버튼으로만 진입한다. 실제 `CreditPackMembershipSection`, `AccountDeletionSection`, `LoginAgeDialog`/`AccountAgeForm`, `AiDataDisclosureNotice`를 고정된 개발용 렌더 래퍼에서 재사용했다. 일반 앱 진입점·생산 계정/결제 코드·네이티브 설정·서버는 변경하지 않았다.

개발 래퍼는 원래 화면의 렌더 결과에서 읽기·펼침·닫기만 허용하고, 구매·외부 링크·삭제·백업 이동·연령 등록·AI 확인 저장 버튼은 disabled와 무해한 콜백으로 봉인한다. 실제 AccountExperience를 만들지 않는다. 타입만 참조하는 고정 presentation stub의 connect/loadBilling/reviewCreditPurchase/purchaseCreditPack/requestDeletion/restore/refresh는 모두 거절하며, 자동 호출의 거절 사유도 화면에 표시한다. offers는 빈 배열이며 계정/구매 토큰, ID, 서비스 URL은 생성하지 않는다.

합성 표시와 실제 인증·결제 E2E가 아니라는 안내를 상단에 둔다. 실화면 점검에서 안내가 스크롤 밖으로 사라지는 문제를 발견해 모든 해당 모달의 표시를 고정했다. 가격은 로컬 카탈로그 예시이며, 실제 Play 가격과 판매 가능 여부를 뜻하지 않는다. 최초 S3 예시를 원장의 정의와 대조해 무료 3·구매 0·예약 0·사용 가능 3·환불 부채 4로 보완했다.

변경 파일:

- `src/dev/LocalDevelopmentApp.tsx`
- `src/dev/SyntheticAccountPreview.tsx`
- `src/dev/syntheticPresentation.ts`
- `tests/accounts/syntheticPresentation.test.ts`
- `tests/accounts/syntheticEntryBoundary.test.ts`

## 검증

| 항목 | 결과 |
| --- | --- |
| workspace:check | 지정 경로/브랜치, 1.1.9(88), release82 계보 확인 |
| TypeScript | `npx tsc --noEmit` 종료 0 |
| 최종 관련 Jest | 8파일, 74개 통과 |
| 전체 분할 Jest | 256 고유 파일: 255 통과·온라인 전용 1 제외. 2,924 통과·실패 0·온라인 2 제외 |
| Android | 기존 격리 wrapper `--build`, 오프라인 `assembleDevLocal` 종료 0 |
| 실제 네이티브 | 320/360/600dp, density160·font_scale1.8, S1~S6의 10개 세부 상태 × 3폭 검증 |
| 자료 보존 | 30개 세부 상태 검증 전후 신규 guest SQLite 2파일의 SHA256이 동일했다. 그 후 기존 DEV 예시 버튼을 명시적으로 눌러 이 새 AVD에만 노트 2개·답변 3개·생성 톤 2개를 준비했다(미리보기 진입 시 자동 생성 아님). 세 폭의 닫기/재진입/Back 및 앱 완전 재시작 후 SQLite 2파일과 합성 음원 2파일, 총 4파일의 bytes/SHA256이 모두 동일했다. 기존 개인 자료/다른 AVD는 접근하지 않았다. 재시작 후 guest 화면에서 시작하고 새 미리보기는 목록부터 열리는 것도 확인했다. |

전체 테스트 중 batch002가 JSON 없이 Windows 종료 코드 3221226505로 끝나 12파일을 개별 재실행했다. 초기 신규 테스트 1건은 테스트 harness가 자체 QA 메뉴까지 봉인한 오류를 고쳤다. 별도 관련 실행의 Android 임시 파일 rename EPERM 1건은 같은 소스를 권한 있는 로컬 환경에서 재실행해 통과했다. 최종 고유 집계는 파일별 최신 결과를 사용하며 중복 가산하지 않았다. 표시 고정 후 최종 관련 74개를 다시 통과했다. [기계 판독 집계](TASK-008-TESTS.json)를 참조한다.

APK는 `com.justspeak.app.dev` 1.1.9.local-dev(88), Android Debug 서명, x86_64다. SHA256 `7cc2df4b670493ce71fad64b6cd04bc532c32cf2aa40602a7004ca8c226ee0c5`. 이는 로컬 Metro에서 JS를 읽는 debug 셸이며 APK 해시만으로 UI 소스를 식별하지 않는다. 최종 기기 JS 번들과 소스 파일 해시도 증거 JSON에 기록했다. 인증·계정·AI·결제 native flag는 OFF이고 Firebase app/API/web-client 리소스는 없다.

[실화면 검수](TASK-008-VISUAL-QA.md), [파일별 해시·AVD·보존·종료 증거](TASK-008-EVIDENCE.json), [대표 실제 캡처](evidence/TASK-008/)를 함께 제출한다. 전체 원본 PNG는 Git 제외 격리 산출물에 보관했다. 공개한 6장은 원본을 시각 검수해 실계정·토큰·녹음·이메일·연락처가 없음을 확인했고, 재합성하거나 다시 그리지 않았다.

## 제한과 후속 승인

이번 결과는 합성 상태의 실제 Android 레이아웃/조작 검증이다. 실제 로그인·가격 조회·결제·환불·삭제·AI 성공 E2E가 아니다. 실제 Play 구매 창·운영 응답·삭제 완료 화면·연령 등록 결과는 실행하지 않았으며 NOT_VISUALLY_VERIFIED다. API/Play/DB/Linking/동의 저장 차단은 거절 spy, UI 비활성 상태, capability 부재, 신규 AVD의 외부 네트워크 차단과 자료 해시로 확인했다. 운영 요청 로그나 패킷으로 실제 운영 호출 수를 측정한 것은 아니다.

고정 렌더 래퍼는 개발 전용이며 각 래퍼의 hook 순서를 고정한다. 원래 화면에 새 이벤트/중첩 컴포넌트/효과가 추가되면 봉인 검사와 실제 네이티브 QA를 다시 해야 한다. production UI에 이 래퍼를 연결해서는 안 된다. 작은 화면의 스크롤 경계에서 문장이 일부만 보이는 것은 정상적인 스크롤이며 상단/끝 이동으로 전체 문장과 CTA 도달을 확인했다. 일부 안내 모달의 초기 스크롤 위치는 중간이어서 상단으로 이동해 본문을 별도로 확인했다.

다음 항목은 사람의 명시적 권한/운영 증거가 필요하다. 추가 합성 미리보기로 대체하지 않는다.

1. 실제 Firebase 계정·세션·실기기 로그인 검증 권한과 증거.
2. 실제 Play 상품 가격·구매/환불·RTDN·잔액/AI 정산의 승인된 시험 및 결과.
3. 실제 AI 전송·동의 저장·현재 고지와 개인정보 처리에 관한 운영 검토.
4. 법률 검토, 유료 계정 삭제·법정 보존, 실제 외부 증빙 검증기와 운영 중단 장치.
5. 독립 백업/복원 검증 및 운영 데이터 접근/복구 승인.
6. ARM64 실기기, Firebase/서명 입력, signed AAB·Play 트랙/출시 권한의 별도 승인.

Codex는 최종 PASS/REWORK를 결정하지 않았다. 운영 서비스·실결제·계정 삭제·Play 배포를 수행하지 않았다.
