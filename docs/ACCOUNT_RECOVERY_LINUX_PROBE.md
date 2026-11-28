# 새 복구 연결의 Linux 합성 실행안

현재 상태는 **실제 Linux 합성 실행1회 성공 / 운영 실행0**이다. [2026-11-16 수동 run1/attempt1](https://github.com/guinevere-dk/just-speak/actions/runs/43772997188)은 준비·실행 두 job 모두 성공했다. workflow SHA `15e70ef0869d001838d7219dedb1da8004735e33`, 후보 SHA `ce64a6e1373bb25799ed70a5a81f24fa30a55f57`다. 기존 Linux 영수증을 바꾸지 않으며, 새 패키지 helper 기준은 `c5c8c3cd79c98d97d5dcebb804d680d05a3c92d5`다.

[실제 영수증](../coordination/reports/RELEASE-004-OVERNIGHT-20261116-LINUX-EVIDENCE.json)은 Account cold HOLD8항목·Gateway 원본 mock runtime12항목, 실제 합성 SQLite backup, 잘못된 권한4건 거부, 키 round-trip/zeroing, PC 사본 합성 drill 및 변조 거부를 기록한다. runtime 외부 요청0이다. 운영 writer 정지·독립 키 보관·인증된 PC 전송·실제 복원은 여전히 미검증이다. 기존 Windows Jest 제외5건을 소급 PASS한 수량은 아니다. 실제 보존 manifest는198파일/2,045,281bytes이며 전체 네트워크와 디스크 peak는 계측하지 않았다.

`buildLegacyRecoveryWorkflow.cjs`는 후보 커밋 SHA를 받아 신규 `account-recovery-linux-controls.yml`만 생성하는 함수다. 실제 workflow 등록·dispatch는 하지 않는다. 수동 run1/attempt1 및 별도 비용 확인이 필요하며, prepare/execute 각각10분, runtime namespace180초 제한이다. checkout은 prepare job에만 있고 `persist-credentials:false`, execute job은 `permissions:{}`로 같은 run의 공개 artifact 하나만 받는다. 준비 job이 낸 SHA와 정확한 파일 allowlist·내용 hash를 검사한 뒤 실행하며 artifact 보존은1일이다. Node/compiler/npm의 공개 준비 네트워크는 열려 있고, 그 단계까지 OS 네트워크가 차단됐다고 주장하지 않는다. 실제 runtime만 기존 chroot/network namespace 경계를 사용한다.

- Account artifact: `f063ace1e422b48b5db9b221b424cf083b297e47f91e240d73f75e4f6c6ed50f`
- Gateway artifact: `db8c2b2c3e82a998463084929ff57c82e2dd61cf0f5c72fcec59b12bbfe54668`
- 원래 Linux runner SHA256: `c909c4d57290f31f5c1c4667afe3bf3ea9019ffa64061d2c8ca0cf54f4e98390`

`prepareLegacyRecoveryLinux.cjs`는 두 공개 소스 패키지와 고정 커밋의 7개 toolkit 입력만 컴파일한다. Node/npm 설치, CI 등록, 외부 요청, 원본 runtime 시작은 하지 않는다. 모든 원본 파일 SHA·정확한 목록·artifact ID를 manifest로 결속하고, 비어 있는 **새** 준비 디렉터리만 만든다. 기존 결과·실패·캐시를 지우지 않는다.

검증 범위는 실제 Linux private UNIX socket과 같은 uid 경계, 부팅/restart HOLD, 오래된 boot 명령 거부, Gateway 원본 mock runtime의 activate/drain/resume·중복 거부다. Account는 새 launcher의 cold HOLD까지만 확인하며 billing runtime은 열지 않는다. 실제 SQLite backup과 key-envelope는 `linux-private`에서 정상/약한 mode 거부를 시험하고, 기존 PC drill의 성공과 변조 거부를 실행한다. 키는 이 과정에서 새로 만든 비개인 합성 값뿐이다. 같은 uid는 사람 운영자 인증이 아니며, 합성 `ALL_WRITERS` port가 운영 전체 writer fence를 증명하지 않는다.

이 파일은 별도 standalone harness다. 실제 성공해도 Windows에서 제외된 Jest5건 자체를 실행했다고 표기하지 않는다. native 항목별 실행 근거를 별도로 기록한다. 로컬 준비기 회귀9건·TypeScript·Node 구문 검사는 통과했으며, 이번 단계에서는 실제 Linux socket/권한 시험을 통과로 바꾸지 않는다.

실행은 기존 승인된 일회용 Linux 경로에서만 검토한다. 고정 Node24.15.0 공식 배포 SHA, TypeScript6.0.3 SRI, `npm ci --ignore-scripts`의 공개 lock, 기존 `verifyLegacyNativeArchive.cjs`의 archive SRI와 native byte 일치 검증을 **먼저** 통과해야 한다. 런타임 harness가 기록한 native SHA 자체를 독립 무결성 근거로 바꾸지 않는다. 비용/무료 제공량과 신규 원격 실행 여부는 별도 검토한다.

검토된 준비 코드 커밋 SHA를 `candidate_sha`로 고정하고, 기존 경로가 제공하는 새 `work`, 검증된 `nodehome`, 공용 compiler 경로를 사용한다. 아래는 준비/실행 계약이며 이 문서 작성 중 실행하지 않았다.

```bash
env -i PATH="$nodehome/bin:/usr/bin:/bin" HOME="$work/home" NODE_PATH="$work/compiler" \
  "$nodehome/bin/node" scripts/recovery/prepareLegacyRecoveryLinux.cjs \
  --repo "$PWD" --revision "$candidate_sha" --output "$work/prepared"

# 기존 공개 lock 설치 + archive/native 무결성 검증을 유지한 뒤에만 진행.
bash -n "$work/prepared/run-legacy-recovery-linux.sh"
timeout --signal=TERM --kill-after=5s 180s sudo -n \
  unshare --mount --net --pid --fork --kill-child=KILL \
  env -i PATH=/usr/sbin:/usr/bin:/sbin:/bin LANG=C.UTF-8 \
  /bin/bash "$work/prepared/run-legacy-recovery-linux.sh" \
  "$work" "$nodehome" "$(id -u)" "$(id -g)"
```

새 shell은 기존 runner의 정확한 SHA를 검사하고 진단 호출 부분만 치환한 파생본이다. `/input`·`/deps`·`/node`는 읽기 전용, `/var/data`·`/etc/secrets`·`/out`·`/home`·`/tmp`는 빈 일회용 root다. 원본 저장소·호스트 홈·운영 키/DB는 들어가지 않는다. network namespace는 loopback만 존재하며 외부 route가 없다. 하위 실행은 비root uid, 권한 재상승 차단, 빈 환경에서180초 제한으로 실행한다. 같은 OS 환경이라고 주장하는 Windows 대체 시험은 없다.

`$work/runtime-result.json`의 안전 collector는 O_NOFOLLOW·정확한 owner·단일 링크·512KiB·민감정보 패턴을 검사한다. 시험 프로세스는 실패 fixture를 삭제하지 않지만, tmpfs fixture의 수명은 일회용 VM에 한정되며 collector는 안전한 결과 JSON만 보존한다. 실행 결과에는 정확한 input manifest SHA, 두 artifact ID, Node/ABI/uid/native SHA, 실제 시험 결과와 Account 미실행 한계를 기록한다. 의도적인 네트워크 거부 시험1회 외에 추가 외부 접근 시도가 있으면 실패로 기록한다. `productionApproval=false`와 `actualAccountRuntime=false`는 그대로 유지한다.
