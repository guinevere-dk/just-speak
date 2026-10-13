import {mkdtempSync,rmSync} from 'fs';import {tmpdir} from 'os';import {join} from 'path';import {execFileSync} from 'child_process';
test('restart scratch sweep is bounded, explicit, owner-local and preserves original Audio and unknown files',()=>{
 const out=mkdtempSync(join(tmpdir(),'verory-scratch-jvm-'));try{
  execFileSync('javac',['-encoding','UTF-8','-d',out,'android/app/src/main/java/com/justspeak/app/LearningTransferScratch.java','tests/native/LearningTransferScratchCheck.java'],{timeout:30000});
  const result=JSON.parse(execFileSync('java',['-cp',out,'com.justspeak.app.LearningTransferScratchCheck'],{encoding:'utf8',timeout:30000}));expect(result).toEqual({passed:12,actualAndroidProcessKill:false});
 }finally{rmSync(out,{recursive:true,force:true});}
});
