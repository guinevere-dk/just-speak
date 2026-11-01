const {precheck}=require('../../scripts/task026PublicStagePrecheck.cjs');
const root='C:\\b\\t025-a217d7f-f240a08d';
const missing=()=>{throw Object.assign(Error('not exposed'),{code:'ENOENT'});};
const noProbe={lstatSync:jest.fn(()=>{throw Error('UNEXPECTED_PROBE');})};
test('missing approved parent stops before leaf, source, creation, key and Gradle',()=>{
 const io={lstatSync:jest.fn(missing)};const r=precheck([],{},io);
 expect(r).toMatchObject({status:'BLOCKED_PRECHECK',reason:'APPROVED_PARENT_MISSING',rootCreated:false,physicalStageInvocations:0,gradleInvocations:0,copiedFiles:0,sourceBytesValidation:'NOT_RUN'});
 expect(io.lstatSync.mock.calls).toEqual([['C:\\b']]);
});
test.each([['--root','C:\\elsewhere'],['--run'],['--manifest','other.json'],['--policy','other.json'],['--lock','other.json'],['--download'],['--firebase','SYNTHETIC'],['--force']])
 ('no root/input/secret/download/execute override: %j',(...args)=>{noProbe.lstatSync.mockClear();const r=precheck(args,{},noProbe);expect(r.reason).toBe('ARGUMENT_REJECTED');expect(noProbe.lstatSync).not.toHaveBeenCalled();});
test('credential environment presence rejects without reading a value',()=>{
 const secret=jest.fn(()=>{throw Error('SECRET_READ');});const env=Object.defineProperty({},'PLAY_UPLOAD_SIGNING_STORE_FILE',{enumerable:true,get:secret});
 noProbe.lstatSync.mockClear();expect(precheck([],env,noProbe).reason).toBe('ENVIRONMENT_REJECTED');expect(secret).not.toHaveBeenCalled();expect(noProbe.lstatSync).not.toHaveBeenCalled();
});
test.each([['APPROVED_PARENT_UNSAFE',false,false],['APPROVED_PARENT_UNSAFE',true,true]])('non-directory/link rejected: %s',(_reason,directory,link)=>{
 expect(precheck([],{}, {lstatSync:()=>({isDirectory:()=>directory,isSymbolicLink:()=>link})}).reason).toBe('APPROVED_PARENT_UNSAFE');
});
test('alias and existing leaf do not obtain staging authority',()=>{
 const stat={isDirectory:()=>true,isSymbolicLink:()=>false};
 expect(precheck([],{}, {lstatSync:()=>stat,realpathSync:{native:()=> 'C:\\alias'}}).reason).toBe('APPROVED_PARENT_ALIAS');
 const io={lstatSync:jest.fn(()=>stat),realpathSync:{native:()=> 'C:\\b'}};
 expect(precheck([],{},io).reason).toBe('APPROVED_ROOT_EXISTS');expect(io.lstatSync.mock.calls).toEqual([['C:\\b'],[root]]);
});
test('ordinary metadata never claims unmeasured Windows ACL/reparse/source-write isolation',()=>{
 const io={lstatSync:(p:string)=>p===root?missing():{isDirectory:()=>true,isSymbolicLink:()=>false},realpathSync:{native:()=> 'C:\\b'}};
 expect(precheck(['--precheck'],{},io)).toMatchObject({reason:'NATIVE_ACL_REPARSE_SOURCE_FENCE_NOT_VERIFIED',externalStageAllowed:false,buildAllowed:false,gradleInvocations:0});
});
