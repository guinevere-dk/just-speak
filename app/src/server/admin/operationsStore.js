"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.OperationsStore = void 0;
const better_sqlite3_1 = __importDefault(require("better-sqlite3"));
const crypto_1 = require("crypto");
const fs_1 = require("fs");
const path_1 = require("path");
const adminMonitor_1 = require("../../config/adminMonitor");
const ID = 0x564f5053, DAY = 86400000;
const SQL = { meta: 'CREATE TABLE meta (id INTEGER PRIMARY KEY CHECK(id=1),started INTEGER NOT NULL,updated INTEGER)', days: 'CREATE TABLE days (day TEXT PRIMARY KEY,calls INTEGER NOT NULL,success INTEGER NOT NULL,failure INTEGER NOT NULL,unknown INTEGER NOT NULL,retries INTEGER NOT NULL,latency INTEGER NOT NULL)', seen: 'CREATE TABLE seen (id TEXT PRIMARY KEY,created INTEGER NOT NULL)', costs: 'CREATE TABLE costs (id INTEGER PRIMARY KEY CHECK(id=1),payload TEXT NOT NULL)' };
/** Dedicated numerical operations ledger. Never stores email, UID, tokens, audio, prompts, or raw logs. */
class OperationsStore {
    now;
    db;
    degraded = false;
    constructor(path, root, now = Date.now) {
        this.now = now;
        if (!(0, path_1.isAbsolute)(path) || !(0, path_1.isAbsolute)(root) || (0, path_1.resolve)(root) !== root || (0, path_1.resolve)(path) !== path || (0, path_1.dirname)(path) !== root || (0, path_1.basename)(path) !== 'operations.sqlite' || (0, fs_1.realpathSync)(root) !== root || !(0, fs_1.lstatSync)(root).isDirectory())
            throw Error('OPERATIONS_PATH_INVALID');
        for (const suffix of ['', '-wal', '-shm', '-journal']) {
            try {
                const s = (0, fs_1.lstatSync)(path + suffix);
                if (!s.isFile() || s.isSymbolicLink() || s.nlink !== 1 || process.platform !== 'win32' && ((s.mode & 0o777) !== 0o600 || typeof process.getuid === 'function' && s.uid !== process.getuid()))
                    throw Error('OPERATIONS_PATH_INVALID');
            }
            catch (e) {
                if (e.code !== 'ENOENT')
                    throw e;
            }
        }
        try {
            (0, fs_1.lstatSync)(path);
        }
        catch (e) {
            if (e.code !== 'ENOENT')
                throw e;
            (0, fs_1.closeSync)((0, fs_1.openSync)(path, fs_1.constants.O_CREAT | fs_1.constants.O_EXCL | fs_1.constants.O_WRONLY | fs_1.constants.O_NOFOLLOW, 0o600));
        }
        this.db = new better_sqlite3_1.default(path);
        try {
            this.db.pragma('busy_timeout=1000');
            this.db.transaction(() => {
                const objects = this.db.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all();
                const id = this.db.pragma('application_id', { simple: true }), v = this.db.pragma('user_version', { simple: true });
                if (id === 0 && v === 0 && !objects.length) {
                    for (const sql of Object.values(SQL))
                        this.db.exec(sql);
                    this.db.prepare('INSERT INTO meta VALUES(1,?,NULL)').run(this.now());
                    this.db.pragma('application_id=' + ID);
                    this.db.pragma('user_version=1');
                }
                else if (id !== ID || v !== 1 || objects.length !== 4 || objects.some(o => o.type !== 'table' || SQL[o.name] !== o.sql))
                    throw Error('OPERATIONS_DATABASE_INVALID');
                if (this.db.pragma('integrity_check', { simple: true }) !== 'ok')
                    throw Error('OPERATIONS_DATABASE_INVALID');
            }).immediate();
            this.db.pragma('journal_mode=WAL');
            this.db.pragma('synchronous=FULL');
        }
        catch (e) {
            this.db.close();
            throw e;
        }
    }
    observe(line) {
        try {
            if (line.length > 16384)
                return;
            const e = JSON.parse(line), now = this.now();
            if (e.event !== 'beta_upstream_attempt' || e.upstreamMode !== 'live' || !['transcription', 'answer_generation'].includes(e.operation) || !/^gw_[a-f0-9-]{36}$/.test(e.gatewayRequestId) || !['success', 'failure', 'unknown'].includes(e.outcome) || !Number.isSafeInteger(e.latencyMs) || e.latencyMs < 0 || e.latencyMs > 3600000)
                return;
            const start = Date.parse(e.startTimestamp);
            if (!Number.isSafeInteger(start) || start > now || start < now - 32 * DAY)
                return;
            const day = new Date(start).toISOString().slice(0, 10), id = (0, crypto_1.createHash)('sha256').update(JSON.stringify([e.gatewayRequestId, e.operation, start])).digest('hex');
            this.db.transaction(() => {
                if (!this.db.prepare('INSERT OR IGNORE INTO seen VALUES(?,?)').run(id, start).changes)
                    return;
                this.db.prepare('INSERT INTO days VALUES(?,1,?,?,?,?,?) ON CONFLICT(day) DO UPDATE SET calls=calls+1,success=success+excluded.success,failure=failure+excluded.failure,unknown=unknown+excluded.unknown,retries=retries+excluded.retries,latency=latency+excluded.latency').run(day, Number(e.outcome === 'success'), Number(e.outcome === 'failure'), Number(e.outcome === 'unknown'), Number(['automatic', 'manual'].includes(e.retryKind)), e.latencyMs);
                this.db.prepare('UPDATE meta SET updated=? WHERE id=1').run(now);
                this.db.prepare('DELETE FROM seen WHERE created<?').run(now - 32 * DAY);
                this.db.prepare('DELETE FROM days WHERE day<?').run(new Date(now - 31 * DAY).toISOString().slice(0, 10));
            }).immediate();
        }
        catch {
            this.degraded = true;
        }
    }
    read() { const meta = this.db.prepare('SELECT started,updated FROM meta WHERE id=1').get(); const rows = this.db.prepare('SELECT day dateUtc,calls,success,failure,unknown,retries,latency latencyMs FROM days WHERE day>=? ORDER BY day').all(new Date(this.now() - 31 * DAY).toISOString().slice(0, 10)); return { collectionStartedAtMs: meta.started, operationsUpdatedAtMs: meta.updated, operationsDegraded: this.degraded, days: rows }; }
    loadCosts() { const row = this.db.prepare('SELECT payload FROM costs WHERE id=1').get(); if (!row)
        return null; const costs = JSON.parse(row.payload); return (0, adminMonitor_1.captureAdminMonitor)({ version: 1, generatedAtMs: this.now(), ...this.read(), costs }).costs; }
    saveCosts(costs) { const clean = (0, adminMonitor_1.captureAdminMonitor)({ version: 1, generatedAtMs: this.now(), ...this.read(), costs }).costs; this.db.prepare('INSERT INTO costs VALUES(1,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload').run(JSON.stringify(clean)); }
    close() { this.db.close(); }
}
exports.OperationsStore = OperationsStore;
