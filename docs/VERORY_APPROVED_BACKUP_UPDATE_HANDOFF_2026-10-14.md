# 승인된 Flip5 백업 전용 업데이트와 사용자 입력 인계

사용자는 기존 Flip5 앱을 지우지 않는 새 백업 전용 APK 업데이트1회, 기존 본인 계정 인증·필요한 local 기록 연결·녹음 읽기·새 로컬 암호화 파일 생성·재열기 비교를 승인했습니다. 월12,900원, 첫 달 무료3회/이후 월무료3회, 유료월총33회(무료3 별도가산 없음) 출시안을 확정했습니다. 신규 grant/권한 확대·실제 판매활성/게시·결제·유료AI·개인자료 외부업로드·원본삭제/초기화·실제복원·서버변경은 승인된 이번 실행에 포함하지 않습니다. Fold8 제외입니다.

## 실제 완료와 확인 범위

- runtime9b4e49f APK SHA256 **6a9daacb2ca58d021ef524296618e994680db85321bf75fdea6a0d2782c72f5d**,60,781,995bytes 재확인. 연결 기기는 Flip5 SM-F731N 한 대입니다.
- 기존 설치 APK 바이너리와 후보의 certificate SHA256 모두 **fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c**입니다. 기존 설치 APK 바이너리만 C:/Temp로 대조했으며 DB·녹음·계정 자료를 PC로 복사하지 않았습니다.
- `adb install -r` **1회 Success**. 전32/dev.canary.1 → 후32/**1.0.0-beta.5-dev.canary.1.transfer-preview**. 최초 설치시각 **2026-09-18 14:50:41** 유지; lastUpdateTime **2026-10-14 07:01:51**(device 출력값). 삭제·초기화·권한 추가 옵션은 사용하지 않았습니다.
- launcher MainActivity cold start **Status:ok**, 이후 앱 프로세스 존재 확인. PNG 응답이 유효하지 않아 파일로 저장하지 않고 중단했습니다. 시작 화면의 세 공개 label만 확인하려던 hierarchy 검사도 예상 label을 확인하지 못했습니다. 원본 XML·다른 text·계정 목록을 저장/출력하지 않았습니다. UI가 정상 표시된 것으로 보고하지 않으며 좌표 추측·추가 tap·인증 action을 하지 않았습니다.
- 현재 노트7/참조21 보존을 다시 읽어 증명한 것은 아닙니다. 설치 방식·서명·최초 설치시각은 데이터 보존 update 증거이며, owner별 실제 건수 확인은 사용자 기존 계정 확인 후 준비 단계에서 합니다. 다르면 자동합치기/초기화 없이 중단합니다.

## 현재 중단 지점과 사용자 직접 조작

기기/화면/계층/키입력 수집을 멈췄습니다. 비밀번호·백업 암호·token·UID를 채팅으로 보내지 않습니다. 사용자가 Flip5의 앱 표시를 직접 확인합니다. ‘백업·복원 전용 준비’가 보일 때만 ‘원본 유지 백업·재열기 검증 준비’를 누릅니다. 다른 화면/오류가 보이면 인증이나 자료 준비를 하지 않고 표시 여부/오류 발생만 알립니다.

빈 인증 준비 화면에서 ‘기존 계정 인증·토큰 갱신을 허용’ 후, 이미 로그인된 **본인** 계정이 유지돼 있다고 알고 있는 경우 ‘이미 로그인된 기존 SDK 계정 확인’을 사용자가 직접 누릅니다. 표시된 계정 이메일과 인증 완료 상태가 본인이 의도한 기존 Firebase 계정인지 사용자만 확인합니다. 다른 계정/미인증/SDK계정 없음이면 진행하지 않습니다. email/password를 쓰면 기존 본인 email과 password를 앱에 직접 입력합니다. agent는 이 구간을 캡처하거나 키입력을 수집하지 않습니다.

기존 기록: v28에서 설정을 검증하고 Google 공식 선택기를 사용자에게 넘겼고, v29는 사용자가 직접 연결했으며 v30 기록에 기존 Google/Firebase 로그인 유지가 있습니다. 이는 **현재** cached SDK identity나 앞으로 선택할 Google 계정의 Firebase 등록 여부를 증명하지 않습니다. 해당 기존 계정의 실제 UID/email을 이번에 읽지 않았습니다. 이미 승인된 Google 계정 필터는 ‘Firebase 기존 사용자’ 필터가 아니므로 알려지지 않은 계정을 agent가 고르거나 최초 Firebase 생성/새grant로 우회하지 않습니다. 본인 기존 Firebase 계정임을 사용자가 확인하지 못하면 Google 인증 버튼을 진행하지 않습니다.

인증 확인 후 local metadata 준비/소유 선택 단계로 진행할 수 있습니다. 기존 binding이면 해당 owner만, 원본 guest 연결이 필요하면 실제 변경 범위를 확인합니다. 표시가 노트7/참조21과 다르면 멈춥니다. 아직 DB/registry 준비·새 연결·녹음 읽기·파일 생성/재열기·실제복원을 실행하지 않았습니다. 사용자만 12~128자 백업 암호와 새 local Download 파일명을 직접 선택합니다. 이 단계의 전체 순서·중단 조건은 [전체 가이드](VERORY_USER_ACTION_GUIDE_0530KST_2026-10-14.md)에 있습니다.

## 확정 출시안과 다음 별도 Console 단계

금액/횟수 출시안은 이제 확정입니다. local 정책 `{free:3,paidTotal:33,proposedPriceKrw:12900}`의 값은 승인안과 일치합니다. 변수/주석의 candidate/proposed 명칭은 기존 검증 구현의 이름이며 실제 상품 등록 완료 의미가 아닙니다. 실행 설정의 상품 기본값은 빈 배열이고 purchase-closed canary/commerce off를 유지합니다. 승인만으로 유료 권한이나 실제 판매를 켜지 않았습니다. free 주기는 현재 코드의 UTC enrollment 월기념일이며 한국 달력월1일 지급으로 바꾸지 않았습니다.

기존 Console은 과거 Play24 내부 게시에서 접근 성공 기록이 있습니다. **현재 세션 접근은 이번 turn에서 확인하지 않았습니다.** 기기 작업과 Console 등록을 동시에 제어하지 않았습니다. 다음 Console 단계에서 기존 항목부터 확인하고 재사용합니다. 아직 없는 경우의 정확한 **초안 후보**는 package `com.justspeak.app`, subscription product ID **`verory_monthly_33`**, auto-renewing monthly base-plan ID **`monthly`**, KRW **12,900**, paid total **33**입니다. 두 ID는 local validation 문법에 맞으며 실제 Console 존재/사용 가능 여부는 미확인입니다. 이 후보를 runtime whitelist에 적용하거나 등록/판매활성화하지 않았습니다. trials/discount/prepaid/installment를 추가하지 않습니다.

다음 단계는 기존 Console 접근/기존 SKU·base-plan·license tester·provider/signer·기존 Publisher/RTDN 권한을 읽어 확인하고 필요한 초안을 구체화하는 일입니다. 실제판매활성·게시·새권한은 별도 구체적 범위 확인 전 보류합니다. 기존 Firebase provider403·계정 삭제/보존 제한·거절된 worktree 접근은 재시도하지 않았습니다. LIVE 변경은 없습니다.
