// RELEASE-003: deny network exits and process escapes in synthetic suites.
// This is an in-process test boundary, not an OS firewall or production fence.
const net = require('node:net');
const tls = require('node:tls');
const dns = require('node:dns');
const dgram = require('node:dgram');
const cp = require('node:child_process');
const loopback = host => ['127.0.0.1','::1','localhost'].includes(host);
const blocked = () => { throw Error('SYNTHETIC_EXTERNAL_IO_BLOCKED'); };
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const first = Array.isArray(args[0]) ? args[0][0] : args[0];
  const host = typeof first === 'object' && first ? first.host : (typeof args[1] === 'string' ? args[1] : 'localhost');
  if ((typeof first === 'object' && first?.path) || typeof first === 'string' || !loopback(host || 'localhost')) return blocked();
  return connect.apply(this,args);
};
const tlsConnect = tls.connect;
tls.connect = function (...args) {
  const options = args.find(v => v && typeof v === 'object') || {};
  const host = options.host || (typeof args[1] === 'string' ? args[1] : 'localhost');
  if (options.path || !loopback(host)) return blocked();
  return tlsConnect.apply(this,args);
};
const lookup = dns.lookup;
dns.lookup = function (host,...args) { if (!loopback(host)) return blocked(); return lookup.call(this,host,...args); };
for (const name of Object.keys(dns)) if (name.startsWith('resolve') || name === 'reverse') dns[name] = blocked;
if (dns.promises) { dns.promises.lookup = async function(host,options) { if (!loopback(host)) return blocked(); return {address:host === '::1' ? '::1' : '127.0.0.1',family:host === '::1' ? 6 : 4}; }; for(const name of Object.keys(dns.promises)) if(name.startsWith('resolve')||name==='reverse') dns.promises[name]=blocked; }
dgram.createSocket = blocked;
for (const name of ['exec','execSync','execFile','spawn','spawnSync','fork']) cp[name] = blocked;
const execFileSync = cp.execFileSync;
cp.execFileSync = function(file,args,options) {
  if(file !== 'git' || !Array.isArray(args) || args.length!==4 || args[0]!=='-C' || args[2]!=='show' || !/^6065f6f70f7ed2fc2fa522e65d90dfdcb5315044:src\/server\/(accounts\/accountAiResults|billing\/creditPackLedger)\.ts$/.test(args[3])) return blocked();
  return execFileSync.call(this,file,args,options);
};
