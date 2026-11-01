import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const {generate}=require('../../scripts/androidPlayPublicManifest.cjs');
const sha=(b:string|Buffer)=>crypto.createHash('sha256').update(b).digest('hex');
const blob=(b:string)=>crypto.createHash('sha1').update('blob '+Buffer.byteLength(b)+'\0'+b).digest('hex');
function fixture(){
 const root=fs.mkdtempSync(path.resolve('artifacts/task-023-fixture-'));
 fs.mkdirSync(path.join(root,'src'));fs.mkdirSync(path.join(root,'node_modules/demo'),{recursive:true});
 fs.writeFileSync(path.join(root,'src/a.ts'),'PUBLIC_SOURCE');
 fs.writeFileSync(path.join(root,'src/b.ts'),'SECOND');
 fs.writeFileSync(path.join(root,'node_modules/demo/package.json'),'{"name":"demo","version":"1.0.0"}');
 fs.writeFileSync(path.join(root,'node_modules/demo/index.js'),'PUBLIC_DEPENDENCY');
 const lock=JSON.stringify({packages:{'node_modules/demo':{version:'1.0.0',integrity:'sha512-SYNTHETIC'}}});
 fs.writeFileSync(path.join(root,'package-lock.json'),lock);
 const selection:any={sourceSha:'a'.repeat(40),lockSha256:sha(lock),entries:[{path:'src/a.ts',kind:'source',gitBlob:blob('PUBLIC_SOURCE')},{path:'node_modules/demo/index.js',kind:'dependency'}]};
 return {root,selection,run:()=>generate(root,JSON.stringify(selection))};
}
test('pins every selected byte with compatible manifest and local-lock provenance; makes no files',()=>{
 const f=fixture(),before=fs.statSync(path.join(f.root,'src/a.ts')),result=f.run();
 expect(result.status).toBe('PUBLIC_MANIFEST_PREPARED_RUNTIME_GATES_OPEN');expect(result.manifest.files).toHaveLength(2);
 expect(result.manifestSha256).toBe(sha(JSON.stringify(result.manifest)));
 expect(result.manifest.files[0]).toMatchObject({bytes:13,sha256:sha('PUBLIC_SOURCE')});
 expect(result.provenance[1]).toMatchObject({packageRoot:'node_modules/demo',registryByteAttestation:'NOT_VERIFIED'});
 expect(result.externalStageAllowed).toBe(false);expect(result.buildAllowed).toBe(false);
 expect(fs.statSync(path.join(f.root,'src/a.ts')).mtimeMs).toBe(before.mtimeMs);
 expect(fs.readdirSync(f.root).sort()).toEqual(['node_modules','package-lock.json','src']);
});
test('unknown distribution and mismatched installed version fail before input content reads',()=>{
 const f=fixture();f.selection.entries[1].path='node_modules/unknown/index.js';expect(f.run().error).toBe('UNKNOWN_DISTRIBUTION');
 f.selection.entries[1].path='node_modules/demo/index.js';fs.writeFileSync(path.join(f.root,'node_modules/demo/package.json'),'{"version":"2.0.0"}');expect(f.run().error).toBe('PACKAGE_PROVENANCE');
});
test('lock and Git source byte drift fail closed and preserve already hashed public prefix',()=>{
 const f=fixture();const bad={...f.selection,lockSha256:'0'.repeat(64)};expect(generate(f.root,JSON.stringify(bad)).error).toBe('LOCK_DRIFT');
 f.selection.entries=[f.selection.entries[0],{path:'src/b.ts',kind:'source',gitBlob:'0'.repeat(40)}];
 const r=f.run();expect(r.error).toBe('SOURCE_BYTES_DRIFT');expect(r.manifest).toBeNull();expect(r.partialFiles).toHaveLength(1);
 expect(fs.readFileSync(path.join(f.root,'src/b.ts'),'utf8')).toBe('SECOND');
});
test('metadata/content mutation during read is rejected',()=>{
 const f=fixture(),original=fs.readFileSync;
 const spy=jest.spyOn(fs,'readFileSync').mockImplementation(((file:any,...args:any[])=>{
  const b=(original as any)(file,...args);if(typeof file==='number'&&Buffer.isBuffer(b)&&b.toString()==='PUBLIC_SOURCE')fs.writeFileSync(path.join(f.root,'src/a.ts'),'CHANGED_SOURCE');return b;
 }) as any);
 try{expect(f.run().error).toBe('READ_DRIFT');}finally{spy.mockRestore();}
});
test.each(['src/.env','../src/a.ts','C:/src/a.ts','src/con.ts','src/'+ 'x'.repeat(181)+'.ts'])('unsafe selection is refused: %s',name=>{
 const f=fixture();f.selection.entries[0].path=name;expect(f.run().status).toBe('BLOCKED_INPUT_CLOSURE');
});
test('shared collision gate rejects case and file-prefix aliases',()=>{
 const f=fixture();for(const name of ['src/A.ts','src/a.ts/b.ts']){
 f.selection.entries=[{path:'src/a.ts',kind:'source',gitBlob:blob('PUBLIC_SOURCE')},{path:name,kind:'source',gitBlob:blob('SECOND')}];expect(f.run().error).toBe('PATH_COLLISION');}
});
test('metadata cap rejects before hashing; no large dummy file required',()=>{
 const f=fixture(),original=fs.lstatSync;
 const spy=jest.spyOn(fs,'lstatSync').mockImplementation(((name:any,...args:any[])=>{
  const s=(original as any)(name,...args);if(name===path.join(f.root,'src/a.ts'))return Object.defineProperty(Object.create(s),'size',{value:16*1024**2+1});return s;
 }) as any);
 try{expect(f.run().error).toBe('BYTE_LIMIT');}finally{spy.mockRestore();}
});
const probe=fixture();const capabilities:Record<string,boolean>={};
for(const kind of ['symlink','hardlink']){try{if(kind==='symlink')fs.symlinkSync(path.join(probe.root,'src/a.ts'),path.join(probe.root,'src/probe.ts'),'file');else fs.linkSync(path.join(probe.root,'src/b.ts'),path.join(probe.root,'src/probe-hard.ts'));capabilities[kind]=true;}catch{capabilities[kind]=false;}}
for(const kind of ['symlink','hardlink'])(capabilities[kind]?test:test.skip)(`actual ${kind} is refused`,()=>{
 const f=fixture();const target=path.join(f.root,'src/a.ts'),alias=path.join(f.root,'src/alias.ts');
 if(kind==='symlink'){fs.renameSync(target,alias);fs.symlinkSync(alias,target,'file');}else fs.linkSync(target,alias);
 expect(f.run().error).toBe('FILE_UNSAFE');
});
