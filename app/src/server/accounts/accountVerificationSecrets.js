"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.VERIFICATION_SECRET_PATHS = exports.VERIFICATION_SECRET_DIRECTORY = void 0;
exports.stageManagedVerificationSecrets = stageManagedVerificationSecrets;
const fs = __importStar(require("fs"));
const path_1 = require("path");
const { dirname, join, basename } = path_1.posix;
const crypto_1 = require("crypto");
exports.VERIFICATION_SECRET_DIRECTORY = '/var/data/verory-account-verification/secrets';
exports.VERIFICATION_SECRET_PATHS = Object.freeze({
    auth: exports.VERIFICATION_SECRET_DIRECTORY + '/verory-auth-verifier.json',
    publisher: exports.VERIFICATION_SECRET_DIRECTORY + '/verory-publisher.json',
    subscription: exports.VERIFICATION_SECRET_DIRECTORY + '/verory-subscription.hex',
    reports: exports.VERIFICATION_SECRET_DIRECTORY + '/verory-ai-reports.hex',
    results: exports.VERIFICATION_SECRET_DIRECTORY + '/verory-ai-results.hex',
});
/** Explicit opt-in adapter for Render's root-owned, read-only Kubernetes secret
 * projection. Runtime never consumes that symlink: validated bytes are published
 * without replacement into owner-only regular files. No keys or values logged.
 * Options are dependency injection for offline filesystem tests, never env input. */
function stageManagedVerificationSecrets(env, options = {}) {
    if (env.VERORY_RENDER_SECRET_STAGING_AUTHORIZED !== '1')
        return;
    const fail = () => { throw Error('VERIFICATION_SECRET_STAGING_INVALID'); };
    const ai = env.VERORY_VERIFICATION_PHASE === 'ai-approved';
    if (ai && (env.VERORY_ACCOUNT_AI_EXECUTION_AUTHORIZED !== '1' || env.OPENAI_UPSTREAM_MODE !== 'live' || env.OPENAI_LIVE_AUTHORIZED !== '1' || !env.OPENAI_API_KEY?.trim()))
        fail();
    if (env.RENDER !== 'true' || !['billing-only', 'ai-approved'].includes(env.VERORY_VERIFICATION_PHASE ?? '') || (options.platform ?? process.platform) === 'win32')
        fail();
    const noFollow = options.noFollowFlag ?? fs.constants.O_NOFOLLOW;
    if (!Number.isSafeInteger(noFollow) || noFollow <= 0)
        fail();
    const io = options.io ?? fs, uid = BigInt(options.uid ?? process.getuid?.() ?? -1), sourceUid = BigInt(options.sourceUid ?? 0);
    const managed = options.managedRoot ?? '/etc/secrets', store = options.storeRoot ?? '/var/data/verory-account-verification', target = join(store, 'secrets');
    const defs = [{ role: 'auth', name: 'verory-auth-verifier.json', max: 32768 }, { role: 'publisher', name: 'verory-publisher.json', max: 32768 }, { role: 'subscription', name: 'verory-subscription.hex', max: 128 }, ...(env.VERORY_AI_REPORTS_ENABLED === '1' ? [{ role: 'reports', name: 'verory-ai-reports.hex', max: 128 }] : []), ...(ai ? [{ role: 'results', name: 'verory-ai-results.hex', max: 128 }] : [])];
    if (env.VERORY_AI_REPORTS_ENABLED === '1' && env.VERORY_AI_REPORT_KEY_FILE !== exports.VERIFICATION_SECRET_PATHS.reports)
        fail();
    if (ai && env.VERORY_AI_RESULT_KEY_FILE !== exports.VERIFICATION_SECRET_PATHS.results)
        fail();
    const bytes = [], created = [];
    const stat = (p) => io.lstatSync(p, { bigint: true });
    const privateStat = (s, directory) => {
        if (s.isSymbolicLink() || (directory ? !s.isDirectory() : !s.isFile() || s.nlink !== 1n) || s.uid !== uid || (s.mode & 511n) !== (directory ? 448n : 384n))
            fail();
    };
    const trustedDirectory = (p) => { const s = stat(p); if (!s.isDirectory() || s.isSymbolicLink() || s.uid !== sourceUid || (s.mode & 18n) !== 0n || String(io.realpathSync(p)) !== p)
        fail(); };
    const read = (p, max, managedFile) => {
        const s = stat(p);
        if (managedFile) {
            if (!s.isFile() || s.isSymbolicLink() || s.nlink !== 1n || s.uid !== sourceUid || (s.mode & 23n) !== 0n)
                fail();
        }
        else
            privateStat(s, false);
        if (s.size < 1n || s.size > BigInt(max))
            fail();
        const fd = io.openSync(p, fs.constants.O_RDONLY | noFollow), out = Buffer.alloc(max + 1);
        try {
            const f = io.fstatSync(fd, { bigint: true });
            if (f.ino !== s.ino || f.dev !== s.dev || f.size !== s.size)
                fail();
            let n = 0;
            while (n < out.length) {
                const count = io.readSync(fd, out, n, out.length - n, n);
                if (!count)
                    break;
                n += count;
            }
            const end = io.fstatSync(fd, { bigint: true });
            if (n > max || BigInt(n) !== s.size || end.ino !== s.ino || end.size !== s.size || end.mtimeNs !== s.mtimeNs || end.uid !== s.uid || end.mode !== s.mode || end.nlink !== 1n)
                fail();
            return Buffer.from(out.subarray(0, n));
        }
        finally {
            out.fill(0);
            io.closeSync(fd);
        }
    };
    try {
        if (uid < 0n)
            fail();
        // Render projects a root-owned tmpfs as a read-only bind mount. Its root
        // directory can have 0777 metadata; trust the kernel mount, never that mode.
        const mountInfo = io.readFileSync('/proc/self/mountinfo', 'utf8');
        if (mountInfo.length > 1024 * 1024)
            fail();
        const mounts = mountInfo.split('\n').filter(Boolean).map(line => line.split(' '));
        const projections = mounts.filter(parts => parts[4] === managed);
        if (projections.length !== 1 || !projections[0][5]?.split(',').includes('ro') || projections[0][5].split(',').includes('rw'))
            fail();
        if (mounts.some(parts => parts[4]?.startsWith(managed + '/')))
            fail();
        const managedStat = stat(managed);
        if (!managedStat.isDirectory() || managedStat.isSymbolicLink() || managedStat.uid !== sourceUid || String(io.realpathSync(managed)) !== managed)
            fail();
        // All source bytes and identities must validate before any target is created.
        for (const d of defs) {
            const projected = join(managed, d.name), link = stat(projected), real = String(io.realpathSync(projected)), version = dirname(real);
            if (!link.isSymbolicLink() || link.uid !== sourceUid || dirname(version) !== managed || !/^\.\.[0-9_]+\.[0-9]+$/.test(basename(version)) || basename(real) !== d.name)
                fail();
            trustedDirectory(version);
            bytes.push(read(real, d.max, true));
        }
        const auth = JSON.parse(bytes[0].toString('utf8')), publisher = JSON.parse(bytes[1].toString('utf8')), integrity = JSON.parse(env.GOOGLE_PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON ?? '{}');
        for (const c of [auth, publisher])
            if (c?.type !== 'service_account' || c.project_id !== 'verory' || typeof c.private_key !== 'string' || !c.private_key.includes('BEGIN PRIVATE KEY'))
                fail();
        if (auth.client_email !== 'verory-auth-verifier@verory.iam.gserviceaccount.com' || publisher.client_email !== env.VERORY_PLAY_PUBLISHER_EMAIL
            || typeof integrity.client_email !== 'string' || typeof env.VERORY_RTDN_PUSH_EMAIL !== 'string'
            || new Set([auth.client_email, publisher.client_email, integrity.client_email, env.VERORY_RTDN_PUSH_EMAIL]).size !== 4)
            fail();
        const hex = bytes[2].toString('utf8').trim();
        if (!/^[a-f0-9]{64}$/.test(hex))
            fail();
        const key = Buffer.from(hex, 'hex');
        try {
            if (key.every(v => v === key[0]))
                fail();
        }
        finally {
            key.fill(0);
        }
        const encryptionKeys = [];
        try {
            for (let i = 2; i < defs.length; i++) {
                const value = bytes[i].toString('utf8').trim();
                if (!/^[a-f0-9]{64}$/.test(value))
                    fail();
                const next = Buffer.from(value, 'hex');
                encryptionKeys.push(next);
                if (next.every(v => v === next[0]) || encryptionKeys.slice(0, -1).some(prior => (0, crypto_1.timingSafeEqual)(prior, next)))
                    fail();
            }
        }
        finally {
            for (const value of encryptionKeys)
                value.fill(0);
        }
        const mount = dirname(store);
        if (String(io.realpathSync(mount)) !== mount || !stat(mount).isDirectory() || stat(mount).isSymbolicLink())
            fail();
        for (const p of [store, target]) {
            try {
                io.mkdirSync(p, { mode: 0o700 });
            }
            catch (e) {
                if (e.code !== 'EEXIST')
                    throw e;
            }
            privateStat(stat(p), true);
            if (String(io.realpathSync(p)) !== p)
                fail();
        }
        for (let i = 0; i < defs.length; i++) {
            const d = defs[i], dest = join(target, d.name);
            let exists = false;
            try {
                const prior = read(dest, d.max, false);
                try {
                    if (prior.length !== bytes[i].length || !(0, crypto_1.timingSafeEqual)(prior, bytes[i]))
                        fail();
                    exists = true;
                }
                finally {
                    prior.fill(0);
                }
            }
            catch (e) {
                if (e.code !== 'ENOENT')
                    throw e;
            }
            if (exists)
                continue;
            const temp = join(target, '.' + d.name + '.' + (0, crypto_1.randomUUID)() + '.tmp');
            let fd, tempExists = false;
            try {
                fd = io.openSync(temp, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | noFollow, 0o600);
                tempExists = true;
                let offset = 0;
                while (offset < bytes[i].length) {
                    const n = io.writeSync(fd, bytes[i], offset, bytes[i].length - offset);
                    if (n < 1)
                        fail();
                    offset += n;
                }
                io.fsyncSync(fd);
                privateStat(io.fstatSync(fd, { bigint: true }), false);
                io.closeSync(fd);
                fd = undefined;
                // link is atomic and refuses EEXIST; rename would silently replace a key.
                io.linkSync(temp, dest);
                const linked = stat(dest);
                created.push({ path: dest, ino: linked.ino, dev: linked.dev });
                io.unlinkSync(temp);
                tempExists = false;
                privateStat(stat(dest), false);
            }
            finally {
                if (fd !== undefined)
                    io.closeSync(fd);
                if (tempExists)
                    io.unlinkSync(temp);
            }
        }
    }
    catch {
        // Remove only files created by this attempt, never an existing or replaced key.
        for (const c of created.reverse()) {
            try {
                const s = stat(c.path);
                if (s.ino === c.ino && s.dev === c.dev && s.isFile() && !s.isSymbolicLink() && s.uid === uid && s.nlink === 1n)
                    io.unlinkSync(c.path);
            }
            catch { /* fail closed */ }
        }
        throw Error('VERIFICATION_SECRET_STAGING_INVALID');
    }
    finally {
        for (const b of bytes)
            b.fill(0);
    }
}
