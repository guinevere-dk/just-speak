import fs from 'node:fs';
import path from 'node:path';
import {performance} from 'node:perf_hooks';
const {validatePublicPaths} = require('../../scripts/androidPlayIsolatedStage.cjs');
const entry = (name: string) => ({path: name, kind: 'source'});
const entries = Array.from({length:30000},(_,i)=>entry(`src/batch/file-${String((i*7919)%30000).padStart(5,'0')}.ts`));
test('30000 shuffled public paths use bounded sort comparisons and ancestor lookups without disk files',()=>{
 const before=process.memoryUsage().heapUsed,start=performance.now();
 const result=validatePublicPaths(entries),elapsedMs=performance.now()-start,heapDelta=process.memoryUsage().heapUsed-before;
 expect(result.files).toBe(30000);expect(result.comparisons).toBeLessThan(30000*32);
 expect(result.prefixChecks).toBe(60000);
 const output=fs.mkdtempSync(path.resolve('artifacts/task-021-perf-'));
 fs.writeFileSync(path.join(output,'performance.json'),JSON.stringify({node:process.version,...result,elapsedMs,heapDelta,
  oldPairwiseComparisons:30000*29999/2,scope:'memory paths only; no 30000 disk files'},null,2));
});
test.each([0,15000,29999])('case-fold duplicate at input position %s rejects',(position)=>{
 const changed=entries.slice();changed[position]=entry(entries[(position+1)%entries.length].path.toUpperCase().replace('SRC/','src/').replace('.TS','.ts'));
 expect(()=>validatePublicPaths(changed)).toThrow('PATH_COLLISION');
});
test('prefix collision survives punctuation between parent and child in sorted order',()=>{
 for(const values of [['src/a.ts','src/a.ts-x.ts','src/a.ts/b.ts'],['src/a.ts/b.ts','src/a.ts'],['src/A.ts','src/a.ts/b.ts']])
  expect(()=>validatePublicPaths(values.map(entry))).toThrow('PATH_COLLISION');
 expect(validatePublicPaths(['src/a.ts','src/a.ts-x.ts','src/ab.ts'].map(entry)).files).toBe(3);
});
test.each(['src/.env','src/credentials.json','../src/a.ts','C:/src/a.ts','src/con.ts','src/'+ 'a'.repeat(180)+'.ts'])('path deny remains: %s',name=>{
 expect(()=>validatePublicPaths([entry(name)])).toThrow();
});
