'use strict';
// Read-only, metadata only. Never reads credential bytes, a DB or token values.
const BASELINE='2c7e5c970cdf95a587178ed988dee1d6b2ada609';
function inspect({env,fs,platform,nodeMajor,source,expectedSource}) {
  const adc='/etc/secrets/verory-auth-verifier.json',root='/var/data';
  const single=raw=>{try{const v=JSON.parse(raw??'');return Array.isArray(v)&&v.length===1&&/^[a-f0-9]{64}$/.test(v[0]);}catch{return false;}};
  const checks={approvedService:env.RENDER_SERVICE_ID==='srv-dapr62s9v7es739l8ejg',linux:platform==='linux',node24OrNewer:nodeMajor>=24,
    exactSource:source===expectedSource,approvedAdcPointer:env.GOOGLE_APPLICATION_CREDENTIALS===adc,
    liveMode:env.OPENAI_UPSTREAM_MODE==='live'&&env.OPENAI_LIVE_AUTHORIZED==='1',globalCapacityAtLeastTwo:Number(env.BETA_GLOBAL_CONCURRENCY)>=2,
    generalAccountGateClosed:env.VERORY_ACCOUNT_AUTH_ENABLED!=='1',canaryInactive:env.VERORY_ACCOUNT_CANARY_ENABLED===undefined||env.VERORY_ACCOUNT_CANARY_ENABLED==='0',
    emulatorAbsent:env.FIREBASE_AUTH_EMULATOR_HOST===undefined,credentialReadable:false,credentialRegularFile:false,persistentMount:false};
  let disk=null;
  // No credential/disk inspection on a different host, pointer or platform.
  if(checks.approvedService&&checks.linux&&checks.approvedAdcPointer){
    try{fs.accessSync(adc,fs.constants.R_OK);checks.credentialReadable=true;checks.credentialRegularFile=fs.statSync(adc).isFile();}catch{}
    try{checks.persistentMount=fs.readFileSync('/proc/self/mountinfo','utf8').split('\n').some(line=>line.split(' ')[4]===root);
      if(checks.persistentMount){const s=fs.statfsSync(root);const totalBytes=Number(s.blocks)*Number(s.bsize),availableBytes=Number(s.bavail)*Number(s.bsize);
        if(Number.isSafeInteger(totalBytes)&&totalBytes>0&&Number.isSafeInteger(availableBytes)&&availableBytes>=0&&availableBytes<=totalBytes)
          disk={totalBytes,availableBytes,usedOrReservedBytes:totalBytes-availableBytes,renderQuotaUsageStillNeedsComparison:true};}
    }catch{}
  }
  return {checks,disk,hostReady:Object.values(checks).every(Boolean)&&!!disk&&disk.availableBytes>0,
    singleTargetAllowlistFormat:single(env.VERORY_ACCOUNT_CANARY_IDENTITIES_SHA256_JSON)&&single(env.VERORY_ACCOUNT_CANARY_INSTALLS_SHA256_JSON),
    ownedIdentityAndStrictInstallProofVerified:false,credentialBytesRead:false,databaseOpened:false,networkCalled:false,
    note:'Host metadata only; allowlist ownership/strict proof and Google credential validity remain separate required evidence.'};
}
function main(){
  const args=process.argv.slice(2),expectedSource=args.find(v=>/^[a-f0-9]{40}$/.test(v))??BASELINE;
  if(args.includes('--print-shell-check')){
    // One owner-pasteable command, runnable on the current old source without upload.
    console.log("node <<'VERORY_HOST_CHECK'\nconst fs=require('fs'),cp=require('child_process');\nconst inspect="+inspect.toString()+";\nlet source=process.env.RENDER_GIT_COMMIT??'';if(!/^[a-f0-9]{40}$/.test(source)){try{source=cp.execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch{}}\nconst r=inspect({env:process.env,fs,platform:process.platform,nodeMajor:+process.versions.node.split('.')[0],source,expectedSource:'"+expectedSource+"'});console.log(JSON.stringify(r));process.exitCode=r.hostReady?0:1;\nVERORY_HOST_CHECK");return;
  }
  let source=process.env.RENDER_GIT_COMMIT??'';if(!/^[a-f0-9]{40}$/.test(source)){try{source=require('child_process').execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch{}}
  const result=inspect({env:process.env,fs:require('fs'),platform:process.platform,nodeMajor:+process.versions.node.split('.')[0],source,expectedSource});
  console.log(JSON.stringify(result));process.exitCode=result.hostReady?0:1;
}
module.exports={inspect};if(require.main===module)main();
