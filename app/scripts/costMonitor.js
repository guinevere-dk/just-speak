"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const readline_1 = require("readline");
const fs_1 = require("fs");
const costMonitor_1 = require("../src/server/costMonitor");
const costMonitorReport_1 = require("../src/server/costMonitorReport");
const costMonitorTimelineSynthetic_1 = require("./costMonitorTimelineSynthetic");
async function main() {
    const args = process.argv.slice(2), values = new Map();
    let demo = false;
    for (let i = 0; i < args.length; i++) {
        if (args[i] === '--demo') {
            demo = true;
            continue;
        }
        if (!['--from', '--until', '--html', '--json', '--thresholds', '--baseline', '--coverage', '--now', '--usd-krw'].includes(args[i]) || !args[i + 1])
            throw new Error('Invalid monitor option');
        values.set(args[i], args[++i]);
    }
    const now = values.get('--now') ?? (demo ? '2026-10-11T12:00:00.000Z' : new Date().toISOString());
    const options = { now, from: values.get('--from') ?? new Date(Date.parse(now) - (demo ? 9 : 1) * 60 * 60_000).toISOString(),
        until: values.get('--until') ?? now, source: demo ? 'synthetic' : 'operator_snapshot', coverage: (values.get('--coverage') ?? 'unknown') };
    if (values.has('--usd-krw'))
        options.usdKrw = Number(values.get('--usd-krw'));
    if (values.has('--thresholds'))
        options.thresholds = (0, costMonitor_1.costMonitorThresholds)(JSON.parse((0, fs_1.readFileSync)(values.get('--thresholds'), 'utf8')));
    if (values.has('--baseline')) {
        const r = JSON.parse((0, fs_1.readFileSync)(values.get('--baseline'), 'utf8'));
        options.baseline = { liveCalls: r.normalSubmission?.liveCalls, durationMs: r.window?.durationMs, coverage: r.coverage, source: r.source,
            from: r.window?.from, until: r.window?.until, temporalCoverage: r.temporalCoverage, reportVersion: r.reportVersion };
    }
    const events = [];
    let discardedLines = 0;
    if (demo)
        events.push(...(0, costMonitorTimelineSynthetic_1.syntheticCostTimelineEvents)(now));
    else {
        // In-memory stdin only: no log/DB export file, .env loader or network client.
        for await (const line of (0, readline_1.createInterface)({ input: process.stdin, crlfDelay: Infinity })) {
            if (line.length > 16_384) {
                discardedLines++;
                continue;
            }
            try {
                const e = JSON.parse(line);
                if (e && ['beta_upstream_attempt_started', 'beta_upstream_attempt', 'beta_success_receipt'].includes(e.event)) {
                    if (events.length >= 5_000)
                        throw new Error('Monitor input bound exceeded');
                    events.push(e);
                }
                else if (e?.event === 'cost_monitor_ledger')
                    options.ledger = { count: e.count, from: e.from, until: e.until, checkedAt: e.checkedAt, modeScope: e.modeScope };
                else
                    discardedLines++;
            }
            catch (error) {
                if (error instanceof Error && error.message === 'Monitor input bound exceeded')
                    throw error;
                discardedLines++;
            }
        }
        if (!events.length)
            options.source = 'disconnected';
        if (discardedLines && options.coverage === 'complete')
            options.coverage = 'partial';
    }
    const report = { ...(0, costMonitor_1.monitorCostEvents)(events, options), discardedLines };
    const json = JSON.stringify(report, null, 2) + '\n';
    if (values.has('--json'))
        (0, fs_1.writeFileSync)(values.get('--json'), json, { encoding: 'utf8' });
    if (values.has('--html'))
        (0, fs_1.writeFileSync)(values.get('--html'), (0, costMonitorReport_1.renderCostMonitorHtml)(report), { encoding: 'utf8' });
    process.stdout.write(json);
}
main().catch(() => { process.stderr.write('COST_MONITOR_FAILED: check options, numeric summary inputs and output permissions.\n'); process.exitCode = 1; });
