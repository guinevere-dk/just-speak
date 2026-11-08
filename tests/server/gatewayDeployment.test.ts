import { createConsentedToken, betaGenerationInput } from '../helpers/closedBeta';
import { execFileSync, spawn, ChildProcess } from 'child_process';
import { createServer } from 'http';
import { mkdtempSync, readFileSync, rmSync, existsSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join, resolve, sep } from 'path';
import { randomUUID } from 'crypto';
import Database from 'better-sqlite3';
import { BetaStore } from '../../src/server/betaStore';
import { mockSafetyConfig } from '../../src/server/betaConfig';
import { GatewayError } from '../../src/ai/contracts/gatewayError';
import { createGatewayShutdown } from '../../src/server/gracefulShutdown';
import { listenLocalHttp } from '../helpers/localHttp';

const { backupStore, verifyStore } = require('../../deploy/gateway/backup.cjs');
const root = resolve(__dirname, '../..');
let artifact: string;
beforeAll(() => {
  const impossibleStore=join(tmpdir(),'just-speak-build-must-not-open-'+randomUUID()+'.sqlite');
  const build = () => JSON.parse(execFileSync(process.execPath, ['scripts/buildBetaGateway.cjs'], {
    cwd: root, encoding: 'utf8', env:{...process.env,BETA_STORE_PATH:impossibleStore},
  }));
  const first = build(), second = build();
  expect(first.artifactId).toBe(second.artifactId);
  expect(existsSync(impossibleStore)).toBe(false);
  artifact = join(root, first.directory);
}, 20000);

test('graceful shutdown stops HTTP admission, closes the store after drain, and has a five-second hard bound', () => {
  let drained: (() => void) | undefined, timeout: (() => void) | undefined;
  const server={close:jest.fn(callback => {drained=callback;})}, store={close:jest.fn()}, exit=jest.fn();
  const shutdown=createGatewayShutdown(server as any,store,exit,(callback,milliseconds) => {
    expect(milliseconds).toBe(5000); timeout=callback; return {unref:jest.fn()};
  });
  shutdown(); shutdown();
  expect(server.close).toHaveBeenCalledTimes(1); expect(store.close).not.toHaveBeenCalled();
  drained!(); expect(store.close).toHaveBeenCalledTimes(1); expect(exit).toHaveBeenCalledWith(0);
  timeout!(); expect(exit).toHaveBeenCalledWith(1);
});

test('deterministic artifact has a locked server-only dependency closure and no verification server/mobile/secret files', () => {
  const manifest = JSON.parse(readFileSync(join(artifact, 'artifact.json'), 'utf8'));
  const lock = JSON.parse(readFileSync(join(artifact, 'package-lock.json'), 'utf8'));
  expect(Object.keys(lock.packages)).toEqual(expect.arrayContaining(['', 'node_modules/better-sqlite3', 'node_modules/node-addon-api', 'node_modules/firebase-admin']));
  expect(lock.packages['node_modules/firebase-admin'].version).toBe('14.5.0');
  expect(Object.keys(lock.packages).some(name => /node_modules\/(?:expo|react-native|react)(?:\/|$)/.test(name))).toBe(false);
  expect(readFileSync(join(artifact, '.npmrc'), 'utf8')).toContain('ignore-scripts=true');
  expect(readFileSync(join(artifact, '.npmrc'), 'utf8')).toContain('omit=optional');
  expect(lock.packages['node_modules/better-sqlite3'].dev).toBeUndefined();
  expect(lock.packages['node_modules/better-sqlite3'].version).toBe('13.0.3');
  const names = Object.keys(manifest.files);
  expect(names).toContain('app/src/server/runGateway.js');
  expect(names).toContain('app/scripts/betaToken.js');
  expect(names).toContain('render.yaml');
  expect(names.some(name => /verificationGateway|android|benchmark|node_modules|\.token$|\.sqlite$|^\.env$/.test(name))).toBe(false);
  for (const name of [...names,'artifact.json']) {
    const contents=readFileSync(join(artifact,name),'utf8');
    expect(contents).not.toMatch(/C:[\\/]|C:\\Users\\|Guiny/i);
  }
  expect(readFileSync(join(artifact,'.node-version'),'utf8').trim()).toBe('24.22.1');
  const blueprint=readFileSync(join(artifact,'render.yaml'),'utf8');
  expect(blueprint).toContain('value: 24.22.1');
  for (const expected of ['type: web','runtime: node','region: singapore','plan: 0.5c-512mb','numInstances: 1',
    'mountPath: /var/data','sizeGB: 1','healthCheckPath: /readiness','BETA_PERSISTENT_ROOT','BETA_STORE_PATH']) expect(blueprint).toContain(expected);
  expect(blueprint).toContain('npm ci --omit=dev --omit=optional --ignore-scripts');
  expect(blueprint).toContain('OPENAI_API_KEY\n        sync: false');
  expect(blueprint).not.toMatch(/sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}|jmb_[A-Za-z0-9_-]{43}/);
  const checked = JSON.parse(execFileSync(process.execPath, ['check.cjs'], { cwd: artifact, encoding: 'utf8' }));
  expect(checked.status).toBe('artifact_runtime_ok');
});

describe('SQLite deployment backups', () => {
  let dir: string;
  beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'just-speak-deploy-backup-')); });
  afterEach(() => {
    // Delete only this test's uniquely created directory, within the system temp root.
    if (!dir.startsWith(resolve(tmpdir()) + sep)) throw new Error('Unsafe test cleanup');
    rmSync(dir, { recursive: true, force: true });
  });
  test('online snapshot includes committed WAL, preserves revocations/quotas and can reopen independently', async () => {
    const file = join(dir, 'source.sqlite'), target = join(dir, 'snapshot.sqlite');
    const store = new BetaStore(file), config = mockSafetyConfig(file);
    const a = createConsentedToken(store,'A'), b = createConsentedToken(store,'B');
    try {
      store.reserve(a.record.id, 'transcription', 'attempt-a', config);
      store.reserve(b.record.id, 'answer_generation', 'attempt-b', config);
      store.revoke(b.record.id);
      const schemaCheck=new Database(file,{readonly:true});
      try { expect(schemaCheck.pragma('user_version',{simple:true})).toBe(0); }
      finally { schemaCheck.close(); }
      expect(existsSync(file + '-wal')).toBe(true);
      const result = await backupStore(file, target);
      expect(result.status).toBe('backed_up');
      expect(result.sha256).toMatch(/^[a-f0-9]{64}$/);
      const restored = new BetaStore(target);
      try {
        expect(restored.authenticate('Bearer ' + a.token).id).toBe(a.record.id);
        expect(() => restored.authenticate('Bearer ' + b.token)).toThrow(new GatewayError('AUTH_REVOKED'));
        expect(restored.usage(a.record.id).asr).toBe(1);
        expect(restored.usage(b.record.id).llm).toBe(1);
        expect(restored.globalUsage()).toBe(2);
        expect(readFileSync(target).includes(Buffer.from(a.token))).toBe(false);
      } finally { restored.close(); }
      expect(verifyStore(file)).toEqual({ status: 'verified' });
    } finally { store.close(); }
  });
  test('backup refuses missing/unrelated/corrupt sources and never overwrites an existing destination', async () => {
    const missing = join(dir, 'missing.sqlite'), output = join(dir, 'output.sqlite');
    await expect(backupStore(missing, output)).rejects.toThrow();
    expect(existsSync(missing)).toBe(false);
    const wrong = join(dir, 'wrong.sqlite'), db = new Database(wrong);
    db.exec('CREATE TABLE user_learning(id TEXT)'); db.close();
    await expect(backupStore(wrong, output)).rejects.toThrow();
    const corrupt = join(dir, 'corrupt.sqlite'); writeFileSync(corrupt, 'not sqlite');
    await expect(backupStore(corrupt, output)).rejects.toThrow();
    const valid = join(dir, 'valid.sqlite'), store = new BetaStore(valid); store.close();
    writeFileSync(output, 'preserve this file');
    await expect(backupStore(valid, output)).rejects.toThrow();
    expect(readFileSync(output, 'utf8')).toBe('preserve this file');
    await expect(backupStore(valid, valid)).rejects.toThrow();
    expect(verifyStore(valid).status).toBe('verified');
  });
});

test('compiled entry point MOCK requests survive process restart with persistent quotas/revocation; live without secret stays closed', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'just-speak-deploy-process-')), file = join(dir, 'gateway.sqlite');
  let child: ChildProcess | undefined;
  const portProbe = createServer();
  const url = await listenLocalHttp(portProbe), port = new URL(url).port;
  await new Promise<void>(done => portProbe.close(() => done()));
  const store = new BetaStore(file), a = createConsentedToken(store,'process-A'), b = createConsentedToken(store,'process-B');
  const stop = async () => {
    if (!child || child.exitCode !== null) return child?.exitCode;
    const stopped = new Promise<number|null>(done => child!.once('exit', code => done(code)));
    child.kill('SIGTERM'); const code=await stopped; child = undefined; return code;
  };
  const start = async (live = false, host?: string) => {
    const env: NodeJS.ProcessEnv = { ...process.env, BETA_ENV: live ? 'production' : 'test',
      OPENAI_UPSTREAM_MODE: live ? 'live' : 'mock', BETA_PERSISTENT_ROOT:dir, BETA_STORE_PATH: file, PORT: port };
    if (host) env.BETA_BIND_HOST=host; else delete env.BETA_BIND_HOST;
    delete env.OPENAI_API_KEY; delete env.OPENAI_LIVE_AUTHORIZED;
    // Any upstream fetch in this child is a hard failure. Only parent->loopback HTTP is allowed.
    child = spawn(process.execPath, ['-e', "global.fetch=()=>{throw new Error('OUTBOUND_FORBIDDEN')};require(process.argv[1])", join(artifact, 'app/src/server/runGateway.js')],
      { cwd: artifact, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    return new Promise<{host:string;port:number}>((done, reject) => {
      const timer = setTimeout(() => reject(new Error('Local gateway did not start')), 5000);
      child!.once('exit', () => { clearTimeout(timer); reject(new Error('Local gateway exited')); });
      let pending=''; child!.stdout!.on('data', data => {
        pending+=data.toString();
        for (const line of pending.split(/\r?\n/)) if (line.includes('gateway_listening')) {
          clearTimeout(timer); const event=JSON.parse(line); done({host:event.host,port:event.port});
        }
      });
    });
  };
  const generate = (token: string) => fetch(url + '/api/v1/generate-answer', {
    method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(betaGenerationInput()),
  });
  try {
    expect(await start()).toEqual({host:'127.0.0.1',port:Number(port)});
    expect((await fetch(url + '/readiness')).status).toBe(200);
    expect((await generate(a.token)).status).toBe(200);
    store.revoke(b.record.id); expect([0,null]).toContain(await stop());
    const rebuilt=JSON.parse(execFileSync(process.execPath,['scripts/buildBetaGateway.cjs'],{cwd:root,encoding:'utf8'}));
    expect(join(root,rebuilt.directory)).toBe(artifact);
    expect(await start(false,'127.0.0.1')).toEqual({host:'127.0.0.1',port:Number(port)});
    expect((await generate(b.token)).status).toBe(403);
    expect(store.usage(a.record.id).llm).toBe(1);
    expect(store.globalUsage()).toBe(1);
    expect((await generate(a.token)).status).toBe(200);
    expect(store.globalUsage()).toBe(2);
    expect([0,null]).toContain(await stop());
    // PUBLIC-COST-08 closes the independent live Gateway before opening its
    // listener/store, even if a key is later configured. Do not restore the old
    // live-but-unready behavior merely to satisfy a stale deployment test.
    await expect(start(true,'127.0.0.1')).rejects.toThrow('Local gateway exited');
    expect(child?.exitCode).toBe(1);
    expect(store.globalUsage()).toBe(2);
    expect(await stop()).toBe(1);
    const reopened=new BetaStore(file); try {
      expect(reopened.authenticate('Bearer '+a.token).id).toBe(a.record.id);
      expect(() => reopened.authenticate('Bearer '+b.token)).toThrow(new GatewayError('AUTH_REVOKED'));
      expect(reopened.usage(a.record.id).llm).toBe(2); expect(reopened.globalUsage()).toBe(2);
    } finally { reopened.close(); }
  } finally {
    await stop(); store.close();
    if (!dir.startsWith(resolve(tmpdir()) + sep)) throw new Error('Unsafe test cleanup');
    rmSync(dir, { recursive: true, force: true });
  }
}, 20000);


test('verification artifact defaults to its separate entrypoint, preserves opt-in=0 and cannot start or fetch with absent configuration',()=>{
 const built=JSON.parse(execFileSync(process.execPath,['scripts/buildBetaGateway.cjs','--profile','account-verification'],{cwd:root,encoding:'utf8'}));
 const directory=join(root,built.directory),manifest=JSON.parse(readFileSync(join(directory,'artifact.json'),'utf8')),pkg=JSON.parse(readFileSync(join(directory,'package.json'),'utf8'));
 expect(directory).not.toBe(artifact);expect(manifest.deploymentProfile).toBe('account-verification');expect(pkg.scripts.start).toBe('node app/src/server/runAccountVerification.js');
 expect(readFileSync(join(directory,'render.yaml'),'utf8')).toContain('name: just-speak-account-verification');
 expect(readFileSync(join(directory,'render.yaml'),'utf8')).toContain('VERORY_ACCOUNT_VERIFICATION_AUTHORIZED\n        value: "0"');
 expect(readFileSync(join(directory,'render.yaml'),'utf8')).not.toContain('OPENAI_API_KEY');
 expect(JSON.parse(execFileSync(process.execPath,['check.cjs'],{cwd:directory,encoding:'utf8'})).status).toBe('artifact_runtime_ok');
 const entry=join(directory,'app/src/server/runAccountVerification.js');
 expect(execFileSync(process.execPath,['-e',"global.fetch=()=>{throw Error('OUTBOUND_FORBIDDEN')};require(process.argv[1]);console.log('inert')",entry],{cwd:directory,encoding:'utf8',timeout:5000})).toContain('inert');
 const isolatedEnv={...process.env};delete isolatedEnv.VERORY_ACCOUNT_VERIFICATION_AUTHORIZED;
 let exit:any;try{execFileSync(process.execPath,[entry],{cwd:directory,env:isolatedEnv,encoding:'utf8',timeout:5000,stdio:['ignore','pipe','pipe']});}catch(error){exit=error;}
 expect(exit?.status).toBe(1);expect(String(exit?.stderr)).toContain('Account verification configuration unavailable');expect(String(exit?.stderr)).not.toMatch(/private_key|Bearer /);
},20000);
