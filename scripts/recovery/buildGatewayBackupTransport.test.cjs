'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm'),zlib=require('node:zlib');
const {EventEmitter}=require('node:events');
const {MODULE_NAMES,buildServerProgram}=require('./buildGatewayBackupTransport.cjs');
const expectedSha256=Object.fromEntries(MODULE_NAMES.map(n=>[n,crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,n+'.ts'))).digest('hex')]));
const built=buildServerProgram({expectedSha256});
async function simulate(input,options={}){
 const stdin=new EventEmitter();stdin.resume=()=>{};stdin.destroy=()=>{};let output='',fsCalls=0,nativeCalls=0,timerCallback;
 const proc={platform:'linux',getuid:()=>1000,env:{RENDER:'true',RENDER_SERVICE_ID:'srv-dapr62s9v7es739l8ejg',RENDER_GIT_COMMIT:'2c7e5c970cdf95a587178ed988dee1d6b2ada609',RENDER_INSTANCE_ID:'synthetic-instance',BETA_STORE_PATH:'/var/data/just-speak/gateway.sqlite',BETA_PERSISTENT_ROOT:'/var/data',...options.env},versions:{node:options.node||'24.21.0'},stdin,stdout:{write:t=>{output+=t;}},exitCode:0,exit:n=>{proc.exitCode=n;}};
 const mockFs={lstatSync:()=>{fsCalls++;if(options.throwMessage)throw Error(options.throwMessage);return{isDirectory:()=>true,isSymbolicLink:()=>false,uid:1000,mode:0o700}},readdirSync:()=>[]};
 vm.runInNewContext(built.program,{Buffer,Error,process:proc,setTimeout:fn=>{timerCallback=fn;return{unref(){}};},clearTimeout(){},require:spec=>{
  if(spec==='node:fs')return mockFs;if(spec==='node:path')return path.posix;if(spec==='node:crypto')return crypto;if(spec==='node:zlib')return zlib;
  if(spec==='node:module')return{createRequire:()=>()=>{nativeCalls++;throw Error('SYNTHETIC_NATIVE_SHOULD_NOT_LOAD')}};throw Error('unexpected require');
 }});
 if(options.timeout)timerCallback();else if(input!==undefined){stdin.emit('data',Buffer.isBuffer(input)?Buffer.from(input):Buffer.from(input));for(const end of stdin.listeners('end'))await end();}
 return{receipt:JSON.parse(output.trim()),output,fsCalls,nativeCalls,exit:proc.exitCode};
}
test('builder pins Gateway runtime and only three reviewed public modules',()=>{
 assert.equal(built.manifest.nodeVersion,'24.21.0');assert.equal(built.manifest.sourceSha,'2c7e5c970cdf95a587178ed988dee1d6b2ada609');assert.equal(built.manifest.applicationImports,0);
 assert.deepEqual(built.manifest.modules.map(m=>m.name),['quietWindowSqliteCapture','encryptedSnapshot','gatewaySnapshotPackage']);assert.equal(built.manifest.stdinMaximumBytes,4096);
 assert.equal(crypto.createHash('sha256').update(built.program).digest('hex'),built.sha256);
});
test('source pin mismatch and runtime override reject locally before program execution',()=>{
 assert.throws(()=>buildServerProgram({expectedSha256:{...expectedSha256,gatewaySnapshotPackage:'0'.repeat(64)}}),/SOURCE_PIN/);
 assert.throws(()=>buildServerProgram({expectedSha256,nodeVersion:'24.22.1'}),/BUILD_INPUT/);
});
for(const [name,input,code]of[
 ['invalid JSON','{"PRIVATE":"SYNTHETIC_SECRET"','GATEWAY_TRANSPORT_OPERATION_FAILED'],
 ['extra wrapping key',JSON.stringify({generation:'pc-test',snapshotKeyBase64:Buffer.alloc(32,7).toString('base64'),workingDirectory:'/tmp/synthetic',wrappingKeyBase64:'PRIVATE'}),'GATEWAY_TRANSPORT_INPUT'],
 ['bad key',JSON.stringify({generation:'pc-test',snapshotKeyBase64:'SYNTHETIC_SECRET',workingDirectory:'/tmp/synthetic'}),'GATEWAY_TRANSPORT_KEY_FORMAT'],
 ['oversize',Buffer.alloc(4097,65),'GATEWAY_TRANSPORT_INPUT_LIMIT'],
])test(name+' fails before filesystem or native modules',async()=>{const r=await simulate(input);assert.equal(r.receipt.code,code);assert.equal(r.exit,1);assert.equal(r.fsCalls,0);assert.equal(r.nativeCalls,0);assert.ok(!r.output.includes('SYNTHETIC_SECRET'));});
test('service and Node version mismatches precede stdin and native loads',async()=>{
 for(const options of[{env:{RENDER_GIT_COMMIT:'0'.repeat(40)}},{node:'24.22.1'}]){const r=await simulate(undefined,options);assert.equal(r.exit,1);assert.equal(r.fsCalls,0);assert.equal(r.nativeCalls,0);}
});
test('forged-prefix native exception cannot disclose secret text',async()=>{
 const r=await simulate(JSON.stringify({generation:'pc-test',snapshotKeyBase64:Buffer.alloc(32,7).toString('base64'),workingDirectory:'/tmp/synthetic'}),{throwMessage:'GATEWAY_PACKAGE_SECRET_SHOULD_NEVER_APPEAR'});
 assert.equal(r.receipt.code,'GATEWAY_TRANSPORT_OPERATION_FAILED');assert.ok(!r.output.includes('SECRET_SHOULD'));assert.equal(r.nativeCalls,0);
});
test('deadline returns only finite STOP receipt without protected operations',async()=>{const r=await simulate(undefined,{timeout:true});assert.equal(r.receipt.code,'GATEWAY_TRANSPORT_TIME_LIMIT');assert.equal(r.fsCalls,0);assert.equal(r.nativeCalls,0);});
