"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.renderCostMonitorHtml = renderCostMonitorHtml;
const escape = (v) => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const show = (v) => v === null || v === undefined ? '미확인' : escape(v);
const usd = (v) => v === null ? '미확인' : '$' + v.toFixed(5);
const clock = (v) => v.slice(11, 16);
const labels = {
    invocation_call_limit_observed: '한 실행에서 4회 초과 관측 · 연결 신뢰 미확인', stage_retry_storm_observed: '한 실행·단계에서 2회 초과 전송 · 재시도 폭주 의심',
    repeated_logical_transport_observed: '동일 논리 시도의 반복 전송', trace_link_unverified: '실행 연결 미확인', missing_start: '시작 로그 없음', missing_terminal: '종료 로그 없음 · 지연/유실 미확인',
    conflicting_terminal_or_identity: '종료 또는 연결 정보 충돌', unplaced_event_time: '기간 귀속 불가능 · 시간 미확인', unidentified_attempt: '전송 ID 없음', unattributed_receipt: '영수증 연결 없음',
    out_of_scope_live_operation: '정상 제출 밖 live 단계', high_live_terminal_failure_rate: '알려진 live 종료 실패율 기준 초과', failure_rate_sample_insufficient: '실패율 표본 부족',
    missing_provider_usage: '공급사 사용량 누락 기준 초과', incomplete_provider_usage_observed: '공급사 사용량 미완료', cost_estimate_incomplete: '일부 사용량·요금 미확인 · 부분 합계',
    api_attempt_without_observed_success_receipt: '영수증 로그 없는 API 시도 · 실제 차감/청구 미확정', live_call_spike_observed: '비교 가능한 이전 시간 대비 호출 급증', spike_baseline_unavailable: '급증 비교 표본 없음',
    disconnected: '운영 데이터 연결 끊김', no_data_or_loss_unverified: '무활동 또는 로그 유실 미확인', stale_snapshot: '이전 데이터만 있음', log_coverage_unverified: '로그 범위/유실 미확인', live_ledger_scope_unverified: '원장의 live 범위 미확인',
};
const stateLabels = { disconnected: '연결 끊김', synthetic: '합성 데모', recent_snapshot: '최근 수동 스냅샷', stale_snapshot: '오래된 스냅샷', no_data_or_loss_unverified: '관측 없음' };
const metric = (name, value, note) => `<article class="metric"><span>${name}</span><strong>${value}</strong><small>${note}</small></article>`;
function chart(r, kind, compact = false) {
    const bs = r.timeline.buckets, W = compact ? 360 : 760, H = compact ? 230 : 270, L = compact ? 51 : 65, T = 26, B = compact ? 188 : 226, R = compact ? 12 : 20, step = (W - L - R) / Math.max(bs.length, 1);
    const values = bs.map(b => kind === 'cost' ? b.knownUsd : kind === 'cumulative' ? b.cumulativeKnownUsd : b.liveCalls);
    const maximum = Math.max(...values.filter((n) => n !== null), 0);
    const ceiling = maximum ? maximum * 1.2 : 1, y = (n) => B - (B - T) * n / ceiling, x = (i) => L + (i + .5) * step;
    const axes = [0, .25, .5, .75, 1].map(n => `<line x1="${L}" y1="${y(ceiling * n)}" x2="${W - R}" y2="${y(ceiling * n)}" class="grid"/><text x="${L - 9}" y="${y(ceiling * n) + 4}" text-anchor="end">${kind === 'calls' ? Math.round(ceiling * n) : '$' + (ceiling * n).toFixed(3)}</text>`).join('');
    const ticks = bs.map((b, i) => i % Math.max(1, Math.ceil(bs.length / (compact ? 4 : 8))) === 0 || i === bs.length - 1 ? `<text x="${x(i)}" y="${B + 25}" text-anchor="middle">${clock(b.from)}</text>` : '').join('');
    let shapes = '';
    if (kind === 'cumulative') {
        // Break the line at missing observations; never interpolate a disconnected/no-data interval.
        let previous = null;
        bs.forEach((b, i) => {
            const v = b.cumulativeKnownUsd;
            if (v === null) {
                previous = null;
                return;
            }
            if (previous)
                shapes += `<line x1="${x(previous.i)}" y1="${y(previous.v)}" x2="${x(i)}" y2="${y(v)}" class="cumulative"/>`;
            shapes += `<circle cx="${x(i)}" cy="${y(v)}" r="4" class="point"><title>${clock(b.from)} UTC · 알려진 누적 ${usd(v)} · 미확인/부분 ${b.cumulativeUnpricedAttempts}건</title></circle>`;
            previous = { i, v };
        });
    }
    else
        bs.forEach((b, i) => {
            if (b.state === 'no_observation') {
                shapes += `<rect x="${L + i * step + 3}" y="${T}" width="${Math.max(step - 6, 1)}" height="${B - T}" class="gap"><title>${clock(b.from)} UTC · 관측 없음 · 비용/정상 미확인</title></rect>`;
                return;
            }
            const bar = (value, offset, width, klass, base = 0) => value === null ? '' : `<rect tabindex="0" x="${x(i) + offset}" y="${y(value + base)}" width="${width}" height="${Math.max(y(base) - y(value + base), value === 0 ? 1 : 0)}" class="${klass}"><title>${clock(b.from)} UTC · live ${b.liveCalls} · 실패 ${b.failures} / 알려진 종료 ${b.knownTerminals} · 재시도 ${b.retries} · ASR ${usd(b.asrKnownUsd)} · 생성 ${usd(b.generationKnownUsd)} · 요금/사용량 미확인 ${b.unpricedAttempts} · 부분 ${b.partialEstimates}</title></rect>`;
            const width = Math.min(step * .7, 48);
            if (kind === 'cost') {
                if (b.knownUsd === null)
                    shapes += `<text x="${x(i)}" y="${B - 12}" text-anchor="middle" class="unknown">?</text>`;
                shapes += bar(b.asrKnownUsd, -width / 2, width, 'asr') + bar(b.generationKnownUsd, -width / 2, width, 'generation', b.asrKnownUsd ?? 0);
                if (b.partialEstimates + b.unpricedAttempts)
                    shapes += `<text x="${x(i)}" y="${y(b.knownUsd ?? 0) - 9}" text-anchor="middle" class="unknown">◇</text>`;
            }
            else
                shapes += bar(b.liveCalls, -width / 2, width / 3, 'calls') + bar(b.failures, -width / 6, width / 3, 'failure') + bar(b.retries, width / 6, width / 3, 'retry');
        });
    const markers = r.timeline.markers.filter(m => m.level === 'suspected').map(m => {
        const i = bs.findIndex(b => m.at >= b.from && m.at < b.until);
        if (i < 0)
            return '';
        const mx = L + i * step + (Date.parse(m.at) - Date.parse(bs[i].from)) / (Date.parse(bs[i].until) - Date.parse(bs[i].from)) * step;
        return `<g><title>${clock(m.at)} UTC · ${escape(labels[m.code] ?? '관측상 의심')} · ${m.count}건</title><line x1="${mx}" y1="${T + 10}" x2="${mx}" y2="${B}" class="anomaly-line"/><path d="M ${mx} ${T - 5} l -6 10 h 12 z" class="anomaly"/></g>`;
    }).join('');
    if (!bs.length)
        return '<p class="note">시간 그래프는 최대 744시간입니다. 구간이 너무 넓어 그래프를 계산하지 않았습니다.</p>';
    const title = kind === 'cost' ? '시간별 ASR·생성 추정 비용' : kind === 'cumulative' ? '구간 내 알려진 누적 추정 비용' : '시간별 호출·실패·재시도';
    return `<div class="chart-scroll ${compact ? 'mobile-chart' : 'desktop-chart'}"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${title}"><title>${title} · UTC · 빈 구간은 관측 없음</title>${axes}${shapes}${markers}${ticks}<text x="${W - R}" y="${H - 3}" text-anchor="end">UTC</text></svg></div>`;
}
/** Static private SVG report: no scripts, remote assets, content, provider IDs or request hashes. */
function renderCostMonitorHtml(r) {
    const t = r.timeline, totalPartial = t.unpricedAttempts + t.buckets.reduce((n, b) => n + b.partialEstimates, 0), known = r.normalSubmission.knownTerminals;
    const demo = r.source === 'synthetic';
    const plots = (kind) => chart(r, kind) + chart(r, kind, true);
    const modeRows = ['live', 'mock', 'unknown'].map(mode => { const m = r.modeCounts[mode]; return `<tr><th>${mode}</th><td>${m.apiCalls}</td><td>${m.observedSuccessReceipts}</td><td>${m.knownTerminalSuccess}/${m.knownTerminalFailure}</td><td>${m.unknownOutcome}</td></tr>`; }).join('');
    const markers = t.markers.map(m => `<li><time>${clock(m.at)} UTC</time><span class="badge ${m.level}">${m.level === 'suspected' ? '관측상 의심' : '미확인'}</span><span>${escape(labels[m.code] ?? '미확인 신호')} <b>${m.count}건</b></span></li>`).join('');
    const rows = t.buckets.map(b => `<tr><th>${clock(b.from)}</th><td>${b.state === 'no_observation' ? '관측 없음' : show(b.liveCalls)}</td><td>${show(b.failures)}</td><td>${show(b.retries)}${b.retryUnknown ? ` (+미확인 ${b.retryUnknown})` : ''}</td><td>${b.failureRate === null ? '미확인' : (100 * b.failureRate).toFixed(1) + '%'}</td><td>${usd(b.asrKnownUsd)}</td><td>${usd(b.generationKnownUsd)}</td><td>${usd(b.cumulativeKnownUsd)}</td><td>${b.state === 'no_observation' ? '관측 없음' : `추정 ${b.completeEstimates} / 부분 ${b.partialEstimates} / 미확인 ${b.unpricedAttempts}`}</td></tr>`).join('');
    const signals = r.signals.map(s => `<li><span class="badge ${s.level}">${s.level === 'suspected' ? '관측상 의심' : '안내'}</span>${escape(labels[s.code] ?? '미확인 신호')} · ${s.count}</li>`).join('');
    const reasonLabels = { rate_date_unverified: '요금 적용 날짜 미확인', model_price_unverified: '모델 요금 미확인', provider_duration_unavailable: '공급사 ASR 길이 미확인', usage_unavailable_or_conflicted: '종료·사용량 미확인 또는 충돌', input_or_context_usage_unavailable: '입력·context 길이 미확인', provider_token_usage_unavailable: '공급사 토큰 미확인', operation_price_unverified: '단계 요금 미확인', partial_provider_units: '일부 공급사 사용량 미확인', unplaced_time: '전송 시간 미확인' };
    const reasons = Object.entries(t.unpricedReasons).map(([k, n]) => `${escape(reasonLabels[k] ?? '미확인')} ${n}건`).join(' · ');
    const fx = t.pricing.fx;
    const fxNote = fx ? `1 USD = ${show(fx.usdKrw)} KRW · 운영자 환율 가정 · 시장 환율/확정 청구액 아님 · 적용 ${show(fx.appliedAt)}` : 'KRW 환율 가정 미설정 · 원화 금액 미확인';
    const krw = t.knownUsd === null || fx === null ? '원화 미확인' : `약 ₩${(t.knownUsd * fx.usdKrw).toFixed(2)} · 환율 가정 적용`;
    const sources = t.pricing.rates.map(p => `<li>${escape(p.model)} · <a href="${escape(p.source)}" rel="noreferrer">${escape(p.source)}</a></li>`).join('');
    const rates = t.pricing.rates.map(p => `<tr><th>${p.model}</th><td>${p.perMinuteUsd === null ? '—' : '$' + p.perMinuteUsd + '/분'}</td><td>${p.inputPerMillionUsd === null ? '—' : '$' + p.inputPerMillionUsd}</td><td>${p.cachedPerMillionUsd === null ? '—' : '$' + p.cachedPerMillionUsd}</td><td>${p.writePerMillionUsd === null ? '—' : '$' + p.writePerMillionUsd}</td><td>${p.outputPerMillionUsd === null ? '—' : '$' + p.outputPerMillionUsd}</td></tr>`).join('');
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>VERORY AI 비용 관측</title><style>
*{box-sizing:border-box}body{margin:0;background:#f4f7fb;color:#17263a;font:15px/1.6 'Malgun Gothic',system-ui,sans-serif}main{max-width:1180px;margin:0 auto;padding:28px}header{display:flex;justify-content:space-between;align-items:center;gap:20px}.brand{font-weight:800;letter-spacing:.12em;color:#405470;font-size:12px}h1{font-size:30px;letter-spacing:-.04em;margin:5px 0}h2{font-size:19px;margin:0 0 12px}h3{font-size:15px}.muted,small{color:#63758d}.status{margin:18px 0;padding:14px 18px;border:1px solid #e4b66b;border-radius:12px;background:#fff5e6;color:#805016}.status strong{font-size:16px}.tag{padding:5px 10px;background:#e5ebf4;border-radius:20px;font-size:12px;white-space:nowrap}.metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}.metric,.panel{min-width:0;background:#fff;border:1px solid #dbe3ed;border-radius:14px;padding:18px}.metric span,.metric small{display:block}.metric strong{display:block;font-size:26px;letter-spacing:-.04em;margin:4px 0}.metric small{font-size:12px}.panels{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:16px}.panel.full{grid-column:1/-1}.chart-scroll{overflow-x:auto}svg{display:block;width:100%}.mobile-chart{display:none}a{color:#3562a8;overflow-wrap:anywhere}svg text{font:12px 'Malgun Gothic',sans-serif;fill:#64778f}.grid{stroke:#e7edf5;stroke-width:1}.asr{fill:#168b91}.generation{fill:#7153cc}.calls{fill:#3188bc}.failure{fill:#df655e}.retry{fill:#d9a237}.cumulative{stroke:#7153cc;stroke-width:3}.point{fill:#7153cc}.gap{fill:#edf1f6;stroke:#c5cfdd;stroke-dasharray:3 4}.unknown{fill:#9a6823;font-weight:bold}.anomaly-line{stroke:#d04e42;stroke-dasharray:3 4;opacity:.5}.anomaly{fill:#d04e42}.legend{display:flex;flex-wrap:wrap;gap:14px;font-size:12px;margin-top:5px}.legend i{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:5px}.legend .asr{background:#168b91}.legend .generation{background:#7153cc}.legend .calls{background:#3188bc}.legend .failure{background:#df655e}.legend .retry{background:#d9a237}.legend .gap{background:#edf1f6;border:1px dashed #8799ae}.legend .anomaly{background:#d04e42}.note{font-size:13px;margin:10px 0 0;color:#63758d}ul{list-style:none;padding:0;margin:0}li{padding:10px 0;border-bottom:1px solid #e8edf4;display:flex;align-items:flex-start;gap:10px}time{font-variant-numeric:tabular-nums;white-space:nowrap;font-size:13px}.badge{font-size:11px;border-radius:5px;padding:2px 7px;white-space:nowrap;background:#e9eff7;color:#586c87}.badge.suspected{background:#ffe7e3;color:#a94237}.table-scroll{overflow:auto}table{border-collapse:collapse;min-width:620px;width:100%;font-size:12px}th,td{text-align:left;padding:10px 8px;border-bottom:1px solid #e3eaf3;white-space:nowrap}th{font-weight:600;color:#536a84}dl{display:grid;grid-template-columns:160px 1fr;gap:7px;font-size:13px}dt{color:#63758d}dd{margin:0;overflow-wrap:anywhere}details{margin-top:16px}summary{cursor:pointer;font-weight:600}footer{font-size:12px;color:#63758d;margin:24px 0}@media(max-width:760px){main{padding:16px}.metrics{grid-template-columns:1fr 1fr}.panels{grid-template-columns:1fr}.metric strong{font-size:24px}h1{font-size:25px}header{align-items:flex-start;flex-direction:column;gap:8px}.desktop-chart{display:none}.mobile-chart{display:block}.panel{padding:14px}li{flex-wrap:wrap;overflow-wrap:anywhere}li>span:last-child{min-width:0}dl{grid-template-columns:1fr;gap:1px}dd{margin-bottom:9px}}@media(prefers-color-scheme:dark){body{background:#101a28;color:#e1e9f5}.metric,.panel{background:#192639;border-color:#304158}.grid{stroke:#304158}.gap{fill:#25344a;stroke:#43546b}.status{background:#382c1c;border-color:#77592e;color:#f4cf96}th,td,li{border-color:#304158}.tag{background:#2a3b52;color:#d6e2f3}.muted,small,.note,dt,footer{color:#9bacc3}svg text{fill:#a8b8ce}}
</style></head><body><main><header><div><div class="brand">VERORY / AI MONITOR</div><h1>비용과 이상을 한눈에</h1><div class="muted">사용량 기반 추정 비용 · 정상 제출 live ASR + 답변 생성</div></div><span class="tag">${demo ? 'SYNTHETIC / 데모' : '비공개 수동 스냅샷'}</span></header>
<div class="status"><strong>${demo ? 'SYNTHETIC / 데모 — 실제 운영 데이터 아님' : r.source === 'disconnected' ? '운영 연결 끊김 — 현재 비용 미확인' : stateLabels[r.dataState] ?? '관측 불완전'}</strong><br>${demo ? '시뮬레이션 시각을 사용한 합성 호출·요금 계산 예시입니다.' : '실제 비용 로그의 지속 연결·정상·회복은 확인되지 않았습니다.'} 공급사 청구서 대사 미완료.</div>
<section class="metrics">${metric('구간 내 알려진 추정 합계', usd(t.knownUsd), `${krw} · 미확인/부분 ${totalPartial}건 · 확정 청구액 아님`)}${metric('live API 시도', r.lastLiveDataAt === null ? '미확인' : String(r.normalSubmission.liveCalls), 'mock·unknown 제외 · 성공 영수증과 별도')}${metric('알려진 종료 실패율', r.normalSubmission.failureRate === null ? '미확인' : (100 * r.normalSubmission.failureRate).toFixed(1) + '%', `분모 ${known}건 · 결과 미확인 ${r.normalSubmission.unknownOutcomes}건 제외`)}${metric('관측상 의심 시각', r.lastLiveDataAt === null ? '미확인' : String(t.markers.filter(m => m.level === 'suspected').length), '아래 ▲ 표식 · 자동 차단 없음')}</section>
<div class="panels"><section class="panel"><h2>시간별 추정 비용 <span class="muted">USD</span></h2>${plots('cost')}<div class="legend"><span><i class="asr"></i>ASR</span><span><i class="generation"></i>답변 생성</span><span>◇ 일부 요금·사용량 미확인</span></div></section><section class="panel"><h2>알려진 누적 추정 비용 <span class="muted">USD</span></h2>${plots('cumulative')}<p class="note">선의 빈 구간은 관측 없음입니다. 이후 값은 알려진 부분의 누적 합계이며 전체 청구액을 뜻하지 않습니다.</p></section><section class="panel"><h2>호출·실패·재시도 추이</h2>${plots('calls')}<div class="legend"><span><i class="calls"></i>live 전송</span><span><i class="failure"></i>알려진 실패</span><span><i class="retry"></i>자동·수동 재시도</span><span><i class="gap"></i>관측 없음</span><span><i class="anomaly"></i>이상 시각</span></div></section><section class="panel"><h2>이상 시각과 이유</h2><ul>${markers || '<li>표식 없음 · 관측 부족/단절 시 정상 증거로 쓰지 않습니다.</li>'}</ul><p class="note">실패율·급증은 해당 시간 구간 시작에 표기합니다. 단계 재전송 초과는 기준을 넘은 전송 시각입니다. 기준: 단계 ${r.thresholds.maxCallsPerStage}회 · 실패율 ${100 * r.thresholds.failureRate}%/종료 ${r.thresholds.minimumKnownTerminals}건.</p></section></div>
<section class="panel full" style="margin-top:16px"><h2>관측의 신선도</h2><dl><dt>마지막 보고 생성</dt><dd>${show(r.lastCheckAt)}${demo ? ' · 시뮬레이션 시계' : ''}</dd><dt>마지막 관측 데이터</dt><dd>${show(r.lastDataAt)}</dd><dt>마지막 live 제출</dt><dd>${show(r.lastLiveDataAt)}</dd><dt>전송 시작 기간 UTC</dt><dd>${show(r.window.from)} ~ ${show(r.window.until)}</dd><dt>출처 / 범위</dt><dd>${show(r.source)} / ${show(r.coverage)} · ${show(r.temporalCoverage)}</dd><dt>관측 성공 영수증 로그</dt><dd>live ${show(r.modeCounts.live.observedSuccessReceipts)} · 원장 차감 확인과 별도</dd><dt>실제 원장 숫자 조회</dt><dd>${r.ledgerObservation ? `${show(r.ledgerObservation.count)}건 · ${show(r.ledgerObservation.modeScope)} · 점검 ${show(r.ledgerObservation.checkedAt)}${r.ledgerObservation.stale ? ' · 오래된 조회' : ''}` : '미확인 · 실제 원장 읽기 증거 없음'}</dd><dt>live 범위 확인 원장</dt><dd>${show(r.liveLedgerReceipts)} · 개별 API 시도와 대사되지 않음</dd></dl><p class="note">빈 구간·오래된 데이터·연결 끊김을 $0 또는 정상으로 채우지 않습니다. legacy client ASR 길이 ${r.normalSubmission.clientDurationOnlyAttempts}건은 비용 계산에서 제외했습니다. 시간 미확인 ${t.unplacedAttempts}건은 그래프 밖에 남습니다.</p><p class="note">미확인 이유: ${reasons || '이 구간에서 별도 미확인 없음 · 관측 부족이면 정상 증거 아님'}.</p></section>
<details class="panel"><summary>시간별 수치와 사용량 상태</summary><div class="table-scroll"><table><thead><tr><th>UTC 시작</th><th>live 시도</th><th>실패</th><th>재시도</th><th>실패율</th><th>ASR USD</th><th>생성 USD</th><th>누적 USD</th><th>비용 상태</th></tr></thead><tbody>${rows}</tbody></table></div><p class="note">사용량 완료 ${r.normalSubmission.unitsStates.complete_units} / 부분 ${r.normalSubmission.unitsStates.partial_units} / 미확인 ${r.normalSubmission.unitsStates.unknown_units} / 무결성 오류 ${r.normalSubmission.unitsStates.invalid} / 충돌 ${r.normalSubmission.unitsStates.conflicted_units}. 사용량 완료도 청구 확정은 아닙니다.</p></details>
<details class="panel"><summary>요금 근거와 적용 가정</summary><p>OpenAI 공식 모델 문서에서 ${t.pricing.verifiedAt}에 확인한 공개 standard 요금 스냅샷입니다. 공식 변경 효력 시작일은 문서에서 확인되지 않았습니다. 로컬 추정 적용 구간 ${t.pricing.applyFrom} ~ ${t.pricing.applyUntil}; 구간 밖은 미확인입니다.</p><div class="table-scroll"><table><thead><tr><th>모델</th><th>ASR</th><th>입력 / 1M</th><th>캐시 입력 / 1M</th><th>캐시 쓰기 / 1M</th><th>출력 / 1M</th></tr></thead><tbody>${rates}</tbody></table></div><p class="note">USD 기준. 272K 초과 입력은 입력 2배·출력 1.5배를 적용합니다. 실제 processing tier·계약 할인·지역 할증·세금·청구서는 대사하지 않았습니다. ${fxNote}. 미확인 모델·사용량·요금은 0으로 바꾸지 않습니다.</p></details>
<section class="panel" style="margin-top:16px"><h2>공식 요금 출처</h2><ul>${sources}</ul><p class="note">${fxNote}.</p></section>
<details class="panel"><summary>모드별 시도·영수증과 기타 관측 신호</summary><div class="table-scroll"><table><thead><tr><th>모드</th><th>API 시도</th><th>성공 영수증 로그</th><th>알려진 성공/실패</th><th>결과 미확인</th></tr></thead><tbody>${modeRows}</tbody></table></div><ul>${signals}</ul><p class="note">정상 제출 ASR+생성 2전송, 단계별 자동 재시도 2/실행별 4는 임시 관측 기준입니다. 클라이언트 trace는 조작 가능하며 위반을 확정하지 않습니다.</p></details><footer>개인 음성·대본·사용자 식별자 없는 숫자 집계 · 공급사 확정 청구액 미확인 · 자동차단 없음</footer></main></body></html>`;
}
