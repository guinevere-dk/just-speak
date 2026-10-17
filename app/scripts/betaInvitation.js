"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const fs_1 = require("fs");
const path_1 = require("path");
const betaStore_1 = require("../src/server/betaStore");
const betaActivation_1 = require("../src/config/betaActivation");
const option = (name) => { const i = process.argv.indexOf(name); return i < 0 ? undefined : process.argv[i + 1]; };
function main() {
    const root = (0, path_1.resolve)('.local-beta/secrets'), target = (0, path_1.resolve)(option('--output-file') || '');
    if (!target.startsWith(root + path_1.sep) || !target.endsWith('.invitation'))
        throw new Error('Output path required');
    (0, fs_1.mkdirSync)((0, path_1.dirname)(target), { recursive: true, mode: 0o700 });
    if ((0, fs_1.realpathSync)((0, path_1.dirname)(target)) !== (0, path_1.dirname)(target) || (0, fs_1.realpathSync)(root) !== root)
        throw new Error('Redirected path');
    const dbPath = (0, path_1.resolve)(option('--store') || process.env.BETA_STORE_PATH || '.local-beta/gateway.sqlite');
    (0, fs_1.mkdirSync)((0, path_1.dirname)(dbPath), { recursive: true, mode: 0o700 });
    const store = new betaStore_1.BetaStore(dbPath);
    try {
        const issued = store.createActivation(option('--label') || 'tester');
        try {
            // URL fragment is never sent in a browser GET or HTTP Referer. Do not log/reference-dump it.
            (0, fs_1.writeFileSync)(target, betaActivation_1.ACTIVATION_ORIGIN + '/activate#ref=' + issued.reference + '\n', { flag: 'wx', mode: 0o600 });
            console.log(JSON.stringify({ id: issued.id, expiresAt: issued.expiresAt, status: 'written_once_to_file' }));
        }
        catch {
            store.revokeActivation(issued.id);
            throw new Error('Invitation delivery failed');
        }
    }
    finally {
        store.close();
    }
}
try {
    main();
}
catch {
    console.error('Invitation creation failed. Check the local store and ignored output file path.');
    process.exitCode = 1;
}
