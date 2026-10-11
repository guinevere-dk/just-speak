// Synthetic SQLite process race only. No network/provider dispatch or real data.
const {SqliteAllowanceLedger}=require('../../src/server/billing/allowanceLedger.ts');
const {principal}=require('../helpers/billingFixtures.ts');
const path=require('path');
const root=process.argv[2],now=Number(process.argv[3]),job=process.argv[4];
const p=principal();p.account.session.expiresAtMs=now+3600000;
const ledger=new SqliteAllowanceLedger(path.join(root,'allowances.sqlite'),root,()=>now);
process.send({ready:true});
process.once('message',()=>{
  try{process.send({result:ledger.reserve(p,job,'a'.repeat(64))});}
  catch(e){process.send({error:e.message});}
  finally{ledger.close();process.disconnect();}
});
