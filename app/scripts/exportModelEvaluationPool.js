"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runEvaluationPoolCommand = runEvaluationPoolCommand;
const fs_1 = require("fs");
const path_1 = require("path");
const betaStore_1 = require("../src/server/betaStore");
/** Explicit local operator content access. No network/provider imports or automatic evaluation. */
function runEvaluationPoolCommand(args) {
    const [command, ...options] = args;
    const value = (name) => { const i = options.indexOf(name); return i < 0 ? undefined : options[i + 1]; };
    const path = (0, path_1.resolve)(value('--store') || process.env.BETA_STORE_PATH || '.local-beta/gateway.sqlite');
    if (!(0, fs_1.existsSync)(path))
        throw new Error('Existing operational store required');
    const store = new betaStore_1.BetaStore(path, undefined, Number(process.env.BETA_EVAL_RETENTION_DAYS || 180));
    try {
        if (command === 'purge')
            return { purged: store.participation.purge() };
        if (command === 'summary')
            return store.list();
        if (command !== 'export')
            throw new Error('Use export, purge, or summary');
        const output = value('--output');
        if (!output)
            throw new Error('Output required');
        const root = (0, path_1.resolve)('.local-beta/evaluation-exports'), target = (0, path_1.resolve)(output);
        if (!target.startsWith(root + path_1.sep) || !target.endsWith('.jsonl'))
            throw new Error('Use ignored .local-beta/evaluation-exports/*.jsonl');
        (0, fs_1.mkdirSync)((0, path_1.dirname)(target), { recursive: true, mode: 0o700 });
        if ((0, fs_1.realpathSync)((0, path_1.dirname)(target)) !== (0, path_1.dirname)(target) || (0, fs_1.realpathSync)(root) !== root)
            throw new Error('Redirected export path');
        const rows = store.participation.export({ since: value('--since'), until: value('--until'), limit: Number(value('--limit') || 100),
            thumbsDown: options.includes('--thumbs-down'), reason: value('--reason'), family: value('--family'), topic: value('--topic') });
        (0, fs_1.writeFileSync)(target, rows.map(r => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : ''), { flag: 'wx', mode: 0o600 });
        return { exported: rows.length };
    }
    finally {
        store.close();
    }
}
if (require.main === module) {
    try {
        console.log(JSON.stringify(runEvaluationPoolCommand(process.argv.slice(2))));
    }
    catch {
        console.error('Evaluation operation failed. Check local store, filters and ignored output path.');
        process.exitCode = 1;
    }
}
