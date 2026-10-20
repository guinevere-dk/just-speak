jest.mock('expo-sqlite',()=>({}));
import {ExpoDatabaseAdapter} from '../src/data/database';

function deferred(){let resolve!:()=>void;const promise=new Promise<void>(r=>{resolve=r;});return {promise,resolve};}
function nativeFixture(){
 let busy=false,maxActive=0,active=0,calls=0;const events:string[]=[];
 const native={withExclusiveTransactionAsync:async(work:(txn:any)=>Promise<void>)=>{
  calls++;if(busy)throw Error('SQLITE_BUSY');busy=true;active++;maxActive=Math.max(maxActive,active);events.push('begin');
  try{await work({});events.push('commit');}catch(e){events.push('rollback');throw e;}finally{busy=false;active--;}
 }};
 return {adapter:new ExpoDatabaseAdapter(native as any),events,stats:()=>({maxActive,calls})};
}

test('native exclusive work queues post-save inspection before journal completion instead of racing SQLITE_BUSY',async()=>{
 const f=nativeFixture(),hold=deferred(),started=deferred();
 const inspection=f.adapter.withExclusiveTransactionAsync(async()=>{f.events.push('inspect');started.resolve();await hold.promise;return 'inspected';});
 await started.promise;
 const completed=f.adapter.withExclusiveTransactionAsync(async()=>{f.events.push('journal-saved');return 'saved';});
 // Observe rejection immediately so a failing pre-fix run cannot leave an unhandled rejection.
 const observed=completed.then(value=>({value}),error=>({error:error.message}));
 await Promise.resolve();hold.resolve();
 expect(await inspection).toBe('inspected');expect(await observed).toEqual({value:'saved'});
 expect(f.events).toEqual(['begin','inspect','commit','begin','journal-saved','commit']);expect(f.stats().maxActive).toBe(1);
});

test('a rejected native transaction rolls back and does not poison later queued owner work',async()=>{
 const f=nativeFixture(),hold=deferred(),started=deferred();
 const failed=f.adapter.withExclusiveTransactionAsync(async()=>{started.resolve();await hold.promise;throw Error('SYNTHETIC_SAVE_FAILURE');});
 const failure=failed.catch(error=>error.message);await started.promise;
 const next=f.adapter.withExclusiveTransactionAsync(async()=>42);const observed=next.then(value=>({value}),error=>({error:error.message}));
 hold.resolve();expect(await failure).toBe('SYNTHETIC_SAVE_FAILURE');expect(await observed).toEqual({value:42});
 expect(f.events).toEqual(['begin','rollback','begin','commit']);expect(f.stats().maxActive).toBe(1);
});

test('each database retains its independent native transaction queue',async()=>{
 const a=nativeFixture(),b=nativeFixture(),hold=deferred(),started=deferred();
 const pending=a.adapter.withExclusiveTransactionAsync(async()=>{started.resolve();await hold.promise;});await started.promise;
 expect(await b.adapter.withExclusiveTransactionAsync(async()=>7)).toBe(7);hold.resolve();await pending;
});
