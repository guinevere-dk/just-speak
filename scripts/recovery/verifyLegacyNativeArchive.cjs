'use strict';
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const fail=c=>{throw Error('NATIVE_ARCHIVE_'+c);};
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function verifyBuffers(archive,integrity,archivedNative,installedNative){
 if(!Buffer.isBuffer(archive)||archive.length>64*1024*1024||!/^sha512-[A-Za-z0-9+/]{86}==$/.test(integrity))fail('INPUT');
 if('sha512-'+crypto.createHash('sha512').update(archive).digest('base64')!==integrity)fail('SRI');
 if(!Buffer.isBuffer(archivedNative)||!Buffer.isBuffer(installedNative)||!archivedNative.length||archivedNative.length>32*1024*1024)fail('BINARY');
 if(!archivedNative.equals(installedNative))fail('BINARY_MISMATCH');
 return {archiveBytes:archive.length,archiveSha256:hash(archive),lockIntegrity:integrity,nativeBytes:installedNative.length,nativeSha256:hash(installedNative),archiveSRI:true,installedBinaryMatchesArchive:true};
}
async function verify({lockPath,installDirectory,cacheDirectory,npmDirectory}){
 const lock=JSON.parse(fs.readFileSync(lockPath,'utf8'));
 const entry=lock.packages?.['node_modules/better-sqlite3'];
 if(entry?.version!=='13.0.3'||entry.resolved!=='https://registry.npmjs.org/better-sqlite3/-/better-sqlite3-13.0.3.tgz')fail('LOCK');
 const cacache=require(path.join(npmDirectory,'node_modules/cacache'));
 const archive=await cacache.get.byDigest(path.join(cacheDirectory,'_cacache'),entry.integrity);
 // SRI before letting the system archive reader parse the public package.
 if('sha512-'+crypto.createHash('sha512').update(archive).digest('base64')!==entry.integrity)fail('SRI');
 const name='package/prebuilds/linux-x64.node';
 const listing=execFileSync('tar',['-tzf','-'],{input:archive,maxBuffer:1024*1024,timeout:15000,env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'}}).toString().split('\n');
 if(listing.filter(n=>n===name).length!==1)fail('ENTRY_COUNT');
 const native=execFileSync('tar',['-xzOf','-',name],{input:archive,maxBuffer:32*1024*1024,timeout:15000,env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'}});
 const file=path.join(installDirectory,'node_modules/better-sqlite3/prebuilds/linux-x64.node'),stat=fs.lstatSync(file);
 if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1)fail('FILE_BOUNDARY');
 return {name:'better-sqlite3',version:'13.0.3',source:entry.resolved,...verifyBuffers(archive,entry.integrity,native,fs.readFileSync(file))};
}
module.exports={verify,verifyBuffers};
if(require.main===module){
 const [lockPath,installDirectory,cacheDirectory,npmDirectory]=process.argv.slice(2);
 verify({lockPath,installDirectory,cacheDirectory,npmDirectory}).then(r=>console.log('NATIVE_ARCHIVE_RECEIPT='+JSON.stringify(r))).catch(e=>{console.error(/^NATIVE_ARCHIVE_[A-Z_]+$/.test(e.message)?e.message:'NATIVE_ARCHIVE_FAILED');process.exitCode=1;});
}
