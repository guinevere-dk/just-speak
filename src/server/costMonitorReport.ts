import type { CostMonitorReport } from './costMonitor';
const escape = (value: unknown) => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const labels: Record<string, string> = {
  invocation_call_limit_observed: '한 실행에서 4회 초과 관측 · 연결 정보 신뢰 미확인',
  stage_retry_storm_observed: '한 실행·단계에서 2회 초과 관측 · 재시도 폭주 의심',
  repeated_logical_transport_observed: '동일 논리 시도의 반복 전송 관측',
  trace_link_unverified: '단계·실행 연결 미확인', missing_start: '시작 로그 없음', missing_terminal: '종료 로그 없음 · 지연/유실 구분 미확인',
  conflicting_terminal_or_identity: '상충 종료 또는 연결 정보', unplaced_event_time: '시간 미확인 이벤트 · 기간 집계 제외',
  unidentified_attempt: '전송 ID 없음', unattributed_receipt: '영수증 연결 없음', out_of_scope_live_operation: '정상 제출 밖 live 단계 · 별도 관측',
  high_live_terminal_failure_rate: 'known terminal live 실패율 기준 초과', failure_rate_sample_insufficient: '실패율 기준 표본 부족',
  missing_provider_usage: '공급사 사용량 누락 기준 초과', incomplete_provider_usage_observed: '공급사 사용량 미완료 관측',
  api_attempt_without_observed_success_receipt: '차감 영수증 로그 없는 API 시도 · 원장 차감/공급사 청구 미확정',
  live_call_spike_observed: '비교 가능한 기간 대비 호출 급증 관측', spike_baseline_unavailable: '급증 비교 기준 없음 · 안내 수준',
  disconnected: '운영 데이터 연결 끊김', no_data_or_loss_unverified: '무활동 또는 로그 유실 · 확인 필요', stale_snapshot: '이전 데이터만 있음',
  log_coverage_unverified: '로그 범위/유실 미확인', live_ledger_scope_unverified: '원장의 live 범위 미확인',
};
const show = (v: unknown) => v === null || v === undefined ? '미확인' : escape(v);

/** Standalone private report. No scripts, remote resources, user content, IDs or network endpoints. */
export function renderCostMonitorHtml(r: CostMonitorReport): string {
  const modeRows = ['live', 'mock', 'unknown'].map(mode => {
    const m = r.modeCounts[mode];
    return `<tr><th scope="row">${mode}</th><td>${m.apiCalls}</td><td>${m.observedSuccessReceipts}</td><td>${m.knownTerminalSuccess}/${m.knownTerminalFailure}</td><td>${m.unknownOutcome}</td></tr>`;
  }).join('');
  const signals = r.signals.map(s => `<tr><td>${s.level === 'suspected' ? '관측상 의심' : '안내/미확인'}</td><td>${escape(labels[s.code] ?? '미확인 신호')}</td><td>${s.count}</td></tr>`).join('');
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>VERORY AI 호출 관측</title><style>
:root{color-scheme:light dark;--bg:light-dark(#faf7f2,#191a1c);--fg:light-dark(#242329,#f2f0ec);--line:light-dark(#cec7bd,#4b4945);--mark:light-dark(#eee2c9,#463c25)}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.6 system-ui,sans-serif}main{max-width:1040px;margin:24px auto;padding:0 20px}h1{font-size:28px;margin:10px 0}h2{font-size:20px;margin-top:28px}.status{padding:12px 16px;background:var(--mark)}dl{display:grid;grid-template-columns:160px 1fr;gap:6px 14px}dd{margin:0;overflow-wrap:anywhere}table{border-collapse:collapse;width:100%;margin:12px 0}th,td{text-align:left;border-bottom:1px solid var(--line);padding:10px;vertical-align:top;overflow-wrap:anywhere}td:last-child{font-variant-numeric:tabular-nums}details{margin:20px 0}pre{white-space:pre-wrap;overflow-wrap:anywhere} @media(max-width:560px){main{padding:0 12px}dl{grid-template-columns:1fr;gap:0}dd{margin-bottom:10px}th,td{padding:8px 4px;font-size:14px}}
</style><main><p>VERORY · 비공개 로컬 보고서 · 관측/알림 전용</p><h1>AI 호출 관측</h1>
<p class="status"><strong>${r.source === 'synthetic' ? 'SYNTHETIC / 데모 — 실제 운영 데이터 아님' : r.source === 'disconnected' ? '운영 연결 없음 — 정상/회복 판정 불가' : '운영 로그 수동 스냅샷 — 지속 연결 미확인'}</strong><br>${escape(r.dataState)} · ${escape(r.verdict)}</p>
<dl><dt>마지막 로컬 점검</dt><dd>${show(r.lastCheckAt)}</dd><dt>마지막 데이터</dt><dd>${show(r.lastDataAt)}</dd><dt>마지막 live 제출</dt><dd>${show(r.lastLiveDataAt)}</dd><dt>전송 시작 기간 UTC</dt><dd>${show(r.window.from)} ~ ${show(r.window.until)}</dd><dt>로그 범위</dt><dd>${escape(r.coverage)}</dd><dt>공급사 확정 금액</dt><dd>미확정 · 공급사 청구서 없음</dd><dt>live 성공 원장</dt><dd>${show(r.liveLedgerReceipts)} · 개별 시도 대사 미완료</dd></dl>
<h2>모드별 관측</h2><table><thead><tr><th>모드</th><th>API 시도</th><th>성공 영수증 로그</th><th>종료 성공/실패</th><th>결과 미확인</th></tr></thead><tbody>${modeRows}</tbody></table>
<p>정상 제출은 ASR+생성 2전송. 자동 재시도를 포함해 단계별 최대 ${r.thresholds.maxCallsPerStage}/실행별 최대 ${r.thresholds.maxCallsPerInvocation}를 임시 관측 기준으로 사용합니다. 수동 재시도는 새 실행이며 연결 정보는 클라이언트 신고이므로 위반을 확정하지 않습니다.</p>
<h2>정상 제출 live 범위</h2><dl><dt>알려진 종료 분모</dt><dd>${r.normalSubmission.knownTerminals}</dd><dt>실패율</dt><dd>${r.normalSubmission.failureRate === null ? '미확인' : (100*r.normalSubmission.failureRate).toFixed(1)+'%'}</dd><dt>종료 결과 미확인</dt><dd>${r.normalSubmission.unknownOutcomes} · 실패율 분모 제외</dd><dt>사용량 완료/미완료</dt><dd>${r.normalSubmission.completedUnitAttempts}/${r.normalSubmission.incompleteUnitAttempts} · 사용량은 통화 비용과 다름</dd></dl>
<p>사용량 상태: 완료 ${r.normalSubmission.unitsStates.complete_units} · 부분 ${r.normalSubmission.unitsStates.partial_units} · 미확인 ${r.normalSubmission.unitsStates.unknown_units} · 무결성 오류 ${r.normalSubmission.unitsStates.invalid} · 충돌 ${r.normalSubmission.unitsStates.conflicted_units}. 클라이언트 길이만 있는 ASR ${r.normalSubmission.clientDurationOnlyAttempts}건은 공급사 청구 단위에서 제외합니다.</p>
<h2>관측 신호</h2><table><thead><tr><th>판정</th><th>근거</th><th>건수</th></tr></thead><tbody>${signals || '<tr><td colspan="3">이 스냅샷에서 기준 초과 없음 · 운영 정상/회복 증거 아님</td></tr>'}</tbody></table>
<details><summary>임시 임계값과 live 사용량 집계</summary><pre>${escape(JSON.stringify({thresholds:r.thresholds,liveObservedUnits:r.liveObservedUnits},null,2))}</pre></details>
<p>무활동·지연·로그 누락·모니터 단절은 구분 미확인으로 유지합니다. 급증은 비교 가능한 기준 표본이 있어야 의심으로 표시합니다. API 전송 관측은 공급사 접수·청구 확인이 아닙니다. 자동차단 없음.</p></main></html>`;
}
