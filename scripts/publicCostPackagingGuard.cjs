'use strict';
// Packaging tests only. In-process guard for reviewed local code, NOT an OS
// sandbox. Every permitted Node child loads this guard; no package install.
const path=require('node:path'),fs=require('node:fs'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..'),packages=process.env.VERORY_BUILD_PACKAGES;
const blocked=()=>{throw Error('PACKAGING_EXTERNAL_IO_BLOCKED');};
const same=(a,b)=>path.resolve(a).toLowerCase()===path.resolve(b).toLowerCase();
const local=h=>['127.0.0.1','localhost','::1','[::1]'].includes(h);
const net=require('node:net'),tls=require('node:tls'),dns=require('node:dns');
const connect=net.Socket.prototype.connect;
net.Socket.prototype.connect=function(...args){
 const first=Array.isArray(args[0])?args[0][0]:args[0];
 const host=typeof first==='object'&&first?first.host:typeof args[1]==='string'?args[1]:'localhost';
 if(typeof first==='string'||first?.path||!local(host||'localhost'))return blocked();
 return connect.apply(this,args);
};
tls.connect=blocked;require('node:dgram').createSocket=blocked;
const lookup=dns.lookup;
dns.lookup=function(host,...args){if(!local(host))return blocked();return lookup.call(this,host,...args);};
for(const name of Object.keys(dns))if(name.startsWith('resolve')||name==='reverse')dns[name]=blocked;
for(const name of Object.keys(dns.promises))dns.promises[name]=blocked;
const fetch=global.fetch;
global.fetch=(input,...rest)=>{const u=new URL(typeof input==='string'?input:input.url);if(u.protocol!=='http:'||!local(u.hostname))return blocked();return fetch(input,...rest);};
// Deny accidental credentials/config reads; generated example files are public.
for(const name of ['readFileSync','readFile','openSync','open']){
 const original=fs[name];fs[name]=function(file,...args){
  if(typeof file==='string'&&(/(?:^|[\\/])\.env(?:$|\.(?!example$))/i.test(file)||/\.(?:p12|pfx|jks|keystore)$/i.test(file)||/(?:service.?account|google-services|password|dpapi)/i.test(path.basename(file))))return blocked();
  return original.call(this,file,...args);
 };
}
const allowedEnv=/^(PATH|PATHEXT|SYSTEMROOT|WINDIR|COMSPEC|TEMP|TMP|NUMBER_OF_PROCESSORS|PROCESSOR_ARCHITECTURE|NODE_PATH|VERORY_BUILD_PACKAGES|RUN_ONLINE_PROVIDER_CAPABILITY|BETA_ENV|BETA_PERSISTENT_ROOT|BETA_STORE_PATH|PORT|BETA_BIND_HOST|OPENAI_UPSTREAM_MODE)$/i;
function options(input={}){
 if(input.shell||input.detached)return blocked();
 const env=Object.fromEntries(Object.entries(input.env||process.env).filter(([k])=>allowedEnv.test(k)));
 return {...input,env,windowsHide:true,timeout:input.timeout||25000,maxBuffer:2*1024*1024};
}
function authorize(file,args,input={}){
 if(!Array.isArray(args))return blocked();
 const cwd=path.resolve(input.cwd||process.cwd()),relative=path.relative(root,cwd).replace(/\\/g,'/');
 if(file==='git'&&JSON.stringify(args)==='["rev-parse","HEAD"]'&&same(cwd,root))return {args,opts:options(input)};
 if(!same(file,process.execPath))return blocked();
 const build=same(cwd,root)&&(JSON.stringify(args)==='["scripts/buildBetaGateway.cjs"]'||JSON.stringify(args)==='["scripts/buildBetaGateway.cjs","--profile","account-verification"]');
 const artifact=/^dist\/(beta-gateway|account-verification)\/[a-f0-9]{64}$/.test(relative);
 const entry=args.at(-1),target=typeof entry==='string'?path.resolve(cwd,entry):'';
 const entryAllowed=artifact&&['runGateway.js','runAccountVerification.js'].some(n=>same(target,path.join(cwd,'app/src/server',n)));
 const knownEval=["global.fetch=()=>{throw new Error('OUTBOUND_FORBIDDEN')};require(process.argv[1])","global.fetch=()=>{throw Error('OUTBOUND_FORBIDDEN')};require(process.argv[1]);console.log('inert')"];
 const allowed=build||(artifact&&args.length===1&&args[0]==='check.cjs')||(entryAllowed&&(args.length===1||(args.length===3&&args[0]==='-e'&&knownEval.includes(args[1]))));
 if(!allowed||!packages)return blocked();
 return {args:['--require',__filename,...args],opts:options(input)};
}
for(const name of ['exec','execSync','execFile','spawnSync','fork'])cp[name]=blocked;
for(const name of ['spawn','execFileSync']){
 const original=cp[name];cp[name]=function(file,args,input){const a=authorize(file,args,input);return original.call(this,file,a.args,a.opts);};
}
