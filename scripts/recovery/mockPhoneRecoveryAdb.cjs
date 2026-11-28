'use strict';
// No ADB/network invocation. Emulates only this helper's fixed command surface.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const area=process.argv[2],args=process.argv.slice(3),fixture=fs.readFileSync(path.join(area,'case.txt'),'utf8');
assert.match(path.basename(area),/^phone-key-test-[a-f0-9]{32}$/);assert.deepEqual(args.slice(0,2),['-s','R3CW70K1F9N']);
const a=args.slice(2),operation=a[0];
fs.appendFileSync(path.join(area,'public-calls.jsonl'),JSON.stringify({operation,metadata:a[1]==='getprop'||a[1]==='am'})+'\n');
if(operation==='shell'&&a[1]==='getprop'){
 assert.equal(a.length,3);assert.ok(['ro.crypto.state','ro.crypto.type'].includes(a[2]));
 process.stdout.write(a[2]==='ro.crypto.state'?(fixture==='fbe-disabled'?'unencrypted':'encrypted'):'file');
}else if(operation==='shell'&&a[1]==='am'){
 assert.deepEqual(a,['shell','am','get-current-user']);process.stdout.write(fixture==='wrong-user'?'10':'0');
}else if(operation==='shell'&&a[1]==='-T'){
 assert.equal(a.length,3);const command=a[2];assert.match(command,/^set -eu; set -C; umask 077; /);
 const match=command.match(/mkdir (\/storage\/emulated\/0\/MyOPIcRecovery-pc-20261116t020530-451a828b-[a-f0-9]{32}); cat > (\S+); sync (\S+)$/);
 assert.ok(match);assert.equal(match[2],match[1]+'/recovery-keys.json');assert.equal(match[3],match[2]);
 const chunks=[];let size=0;process.stdin.on('data',b=>{size+=b.length;assert.ok(size<=2048);chunks.push(b);});
 process.stdin.on('end',()=>{const body=Buffer.concat(chunks);assert.ok(body.length>=100);for(const value of [...process.argv,...Object.values(process.env)])assert.ok(!value.includes(body.toString('utf8')));
  const directory=path.join(area,'phone');if(fixture==='collision'&&!fs.existsSync(directory)){fs.mkdirSync(directory);fs.writeFileSync(path.join(directory,'recovery-keys.json'),'KEEP',{flag:'wx'});}
  try{fs.mkdirSync(directory);fs.writeFileSync(path.join(directory,'recovery-keys.json'),body,{flag:'wx'});if(fixture==='write-noise')process.stdout.write('SYNTHETIC_SECRET_STDOUT');}
  catch{process.exitCode=1;}finally{body.fill(0);for(const c of chunks)c.fill(0);}
 });
}else if(operation==='exec-out'){
 assert.equal(a.length,2);assert.match(a[1],/^set -eu; test ! -L \/storage\/emulated\/0\/MyOPIcRecovery-/);
 const ends=a[1].match(/; cat (\/storage\/emulated\/0\/MyOPIcRecovery-pc-20261116t020530-451a828b-[a-f0-9]{32}\/recovery-keys.json)$/);assert.ok(ends);
 const body=fs.readFileSync(path.join(area,'phone','recovery-keys.json'));
 if(fixture==='readback-mismatch')body[0]^=1;
 if(fixture==='readback-overflow')process.stdout.write(Buffer.alloc(2049,65));else process.stdout.write(body);
 if(fixture==='readback-stderr')process.stderr.write('SYNTHETIC_SECRET_STDERR');body.fill(0);
}else throw Error('MOCK_COMMAND_SCOPE');
