'use strict';
// Research fixture ONLY. Never imported by the app/server. No real credentials,
// provider calls or production DB. node <file> <installed-packages> <evidence-root>
const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const {Worker,isMainThread,parentPort,workerData}=require('worker_threads');
const http=require('http'),{performance}=require('perf_hooks');
if(!isMainThread){
 const Database=require(path.join(workerData.packages,'better-sqlite3'));
 const db=new Database(workerData.file);db.pragma('busy_timeout=5000');
 const admit=db.transaction(uid=>{const prior=db.prepare('SELECT state FROM admission WHERE uid=?').get(uid);if(prior)return prior.state;
 const count=db.prepare("SELECT count(*) n FROM admission WHERE state='active'").get().n;
 const state=count<500?'active':'pending';db.prepare('INSERT INTO admission VALUES(?,?)').run(uid,state);return state;});
 const server=http.createServer((req,res)=>{if(req.method!=='POST'||!/^\/[a-z0-9-]+$/.test(req.url)){res.writeHead(400);return res.end();}
 try{const state=admit.immediate(req.url.slice(1));res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({state}));}catch{res.writeHead(503);res.end('{"state":"unavailable"}');}});
 server.listen(0,'127.0.0.1',()=>parentPort.postMessage(server.address().port));
 parentPort.on('message',()=>server.close(()=>{db.close();parentPort.close();}));
}else main().catch(e=>{console.error(e.message);process.exitCode=1;});
async function main(){
 const [packagesArg,outArg]=process.argv.slice(2),packages=path.resolve(packagesArg),out=path.resolve(outArg);
 assert(!fs.existsSync(out),'evidence root must be NEW');fs.mkdirSync(out,{recursive:false});
 const Database=require(path.join(packages,'better-sqlite3'));let checks=0;
 const result={kind:'RESEARCH_PROTOTYPE_NOT_PRODUCT_CAPACITY',node:process.versions.node,admission:[],load:[],storage:[]};
 for(const requests of [2,10,100]){
  const file=path.join(out,'admission-'+requests+'.sqlite'),db=new Database(file);db.pragma('journal_mode=WAL');
  db.exec('CREATE TABLE admission(uid TEXT PRIMARY KEY,state TEXT NOT NULL)');db.transaction(()=>{for(let i=0;i<499;i++)db.prepare('INSERT INTO admission VALUES(?,?)').run('old-'+i,'active');})();
  const workers=Array.from({length:2},()=>new Worker(__filename,{workerData:{packages,file}}));
  const ports=await Promise.all(workers.map(w=>new Promise((resolve,reject)=>{w.once('message',resolve);w.once('error',reject);})));let busy=0;
  const responses=await Promise.all(Array.from({length:requests},(_,i)=>fetch('http://127.0.0.1:'+ports[i%2]+'/new-'+i,{method:'POST'}).then(async r=>{if(r.status===503)busy++;return r.json();})));
  assert.equal(db.prepare("SELECT count(*) n FROM admission WHERE state='active'").get().n,500);checks++;
  assert.equal(responses.filter(r=>r.state==='active').length,1);checks++;
  assert(responses.every(r=>Object.keys(r).join()==='state'));checks++;
  const uid=db.prepare("SELECT uid FROM admission WHERE uid LIKE 'new-%' AND state='active'").get().uid;
  for(const port of ports)assert.equal((await fetch('http://127.0.0.1:'+port+'/'+uid,{method:'POST'}).then(r=>r.json())).state,'active');checks++;
  await Promise.all(workers.map(w=>new Promise(resolve=>{w.once('exit',resolve);w.postMessage('stop');})));
  db.close();const reopened=new Database(file);assert.equal(reopened.prepare("SELECT count(*) n FROM admission WHERE state='active'").get().n,500);checks++;reopened.close();
  result.admission.push({requests,writers:2,approved:500,newlyApproved:1,busyResponses:busy,replayAndReopen:true});
 }
 const db=new Database(path.join(out,'load.sqlite'));db.pragma('journal_mode=WAL');db.pragma('synchronous=FULL');db.pragma('wal_autocheckpoint=0');
 db.exec('CREATE TABLE jobs(id TEXT PRIMARY KEY,state TEXT NOT NULL,receipt BLOB); CREATE INDEX job_state ON jobs(state)');
 let busy=0,peakRss=process.memoryUsage().rss,serial=0;
 const server=http.createServer(async(req,res)=>{const id='mock-'+serial++;try{db.prepare('INSERT INTO jobs VALUES(?,?,?)').run(id,'pending',Buffer.alloc(1024));await new Promise(r=>setTimeout(r,25));db.prepare('UPDATE jobs SET state=? WHERE id=?').run('committed',id);res.end('{"ok":true}');}catch{busy++;res.writeHead(503);res.end('{}');}peakRss=Math.max(peakRss,process.memoryUsage().rss);});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 for(const concurrency of [1,5,10,30]){const times=[];let failed=0;const rssStart=process.memoryUsage().rss;
  for(let round=0;round<10;round++)await Promise.all(Array.from({length:concurrency},async()=>{const t=performance.now();const r=await fetch('http://127.0.0.1:'+server.address().port);await r.text();times.push(performance.now()-t);if(!r.ok)failed++;}));
  times.sort((a,b)=>a-b);assert.equal(failed,0);checks++;result.load.push({concurrency,requests:times.length,mockProviderDelayMs:25,p95Ms:times[Math.ceil(times.length*.95)-1],rssStart,peakRss,busyErrors:busy,walBytes:fs.statSync(path.join(out,'load.sqlite-wal')).size});
 }
 await new Promise(r=>server.close(r));db.close();
 // Indexed metadata/journal proxy with explicit 1KiB payload; not a customer DB.
 for(const months of [1,8,12]){const d=new Database(path.join(out,'growth-'+months+'.sqlite'));d.pragma('journal_mode=WAL');d.pragma('wal_autocheckpoint=0');d.exec('CREATE TABLE journal(id TEXT PRIMARY KEY,uid TEXT,state TEXT,payload BLOB);CREATE INDEX journal_uid ON journal(uid)');
 const rows=months*1500;d.transaction(()=>{const q=d.prepare('INSERT INTO journal VALUES(?,?,?,?)');for(let i=0;i<rows;i++)q.run('job-'+i,'uid-'+i%500,'committed',Buffer.alloc(1024));})();d.pragma('wal_checkpoint(TRUNCATE)');result.storage.push({months,rows,bytes:fs.statSync(path.join(out,'growth-'+months+'.sqlite')).size,payloadBytesPerRow:1024});d.close();}
 for(const waiters of [500,2000,10000]){const d=new Database(path.join(out,'waiters-'+waiters+'.sqlite'));d.exec('CREATE TABLE waiting(uid_hash TEXT PRIMARY KEY,state TEXT,created INTEGER,dedupe TEXT);CREATE INDEX waiting_age ON waiting(created,uid_hash)');d.transaction(()=>{const q=d.prepare('INSERT INTO waiting VALUES(?,?,?,?)');for(let i=0;i<waiters;i++)q.run(i.toString(16).padStart(64,'0'),'pending',i,'fixture');})();result.storage.push({waiters,bytes:fs.statSync(path.join(out,'waiters-'+waiters+'.sqlite')).size});d.close();}
 result.checks=checks;result.paidAiCalls=0;result.productionRequests=0;fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(result,null,2));
}
