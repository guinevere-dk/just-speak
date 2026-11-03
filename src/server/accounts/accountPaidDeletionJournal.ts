import Database from 'better-sqlite3';
import {createHash,randomUUID} from 'crypto';
import {lstatSync,realpathSync} from 'fs';
import {basename,dirname,isAbsolute,parse,resolve} from 'path';
import {paidDeletionDryRun,sameDeletionBinding,validDeletionBinding,
  type PaidDeletionBinding,type PaidDeletionEvidence,type PaidDeletionApproval} from './accountPaidDeletionSafety';

export const PAID_DELETION_PHASES = [
  'account-fence','watermark','retention','provider','local-erasure','verify',
] as const;
export type PaidDeletionPhase = typeof PAID_DELETION_PHASES[number];
type Receipts = Partial<Record<PaidDeletionPhase,string>>;
export type PaidDeletionStep = PaidDeletionBinding & {
  mode:'synthetic-only';evidenceDigest:string;writerEpoch:string;attempt:number;
  idempotencyKey:string;receipts:Readonly<Receipts>;
};
/** Narrow future adapter contract. assertBoundary must re-read authoritative
 * whole-case prerequisites, writer fence/epoch, external resource availability
 * and receipts before AND after each operation. A published watermark is a
 * permitted successor of the approved baseline, never a missing/older watermark.
 * apply must be idempotent for the key across process crashes and reject stale
 * attempts. verify must check actual absence and independent retention receipts.
 * This interface is not implemented for production or bound to any runtime. */
export interface SyntheticPaidDeletionPorts {
  mode:'synthetic-only';
  readEvidence(binding:PaidDeletionBinding):Promise<PaidDeletionEvidence>;
  assertBoundary(phase:PaidDeletionPhase|'complete',step:PaidDeletionStep):Promise<void>;
  apply(phase:PaidDeletionPhase,step:PaidDeletionStep):Promise<{receiptRef:string}>;
}
type Row={case_id:string;account_ref:string;identity_ref:string;evidence_digest:string;
  phase_index:number;pending_phase:string|null;receipts:string;attempt:number;lease:string|null;lease_until_ms:number|null};
const APP_ID=0x56504452;
const SQL="CREATE TABLE paid_deletion_rehearsal (case_id TEXT PRIMARY KEY NOT NULL,account_ref TEXT UNIQUE NOT NULL,identity_ref TEXT UNIQUE NOT NULL,evidence_digest TEXT NOT NULL,phase_index INTEGER NOT NULL CHECK(phase_index BETWEEN 0 AND 6),pending_phase TEXT,receipts TEXT NOT NULL,attempt INTEGER NOT NULL CHECK(attempt>=0),lease TEXT,lease_until_ms INTEGER)";
const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
const validReceipt=(r:unknown):r is string=>typeof r==='string'&&/^[a-f0-9]{64}$/.test(r);
const bindingOf=(r:Row):PaidDeletionBinding=>({caseId:r.case_id,accountRef:r.account_ref,identityRef:r.identity_ref});

/** Local durable synthetic journal only. It is NOT independent retention or
 * an independent deletion watermark; restoring this DB alone is insufficient.
 * No TTL, destructive purge method, or production completion receipt exists. */
export class SqlitePaidDeletionRehearsalJournal {
  private readonly db:Database.Database;
  constructor(path:string,rootPath:string,mode:'synthetic-only',private readonly now=Date.now) {
    if(mode!=='synthetic-only')throw Error('PAID_DELETION_PRODUCTION_DISABLED');
    const root=resolve(rootPath),file=resolve(path);
    const unsafe=(p:string)=>{try{const s=lstatSync(p);return !s.isFile()||s.isSymbolicLink()||s.nlink>1;}
      catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;return false;}};
    if(!isAbsolute(path)||!isAbsolute(rootPath)||root===parse(root).root||basename(file)!=='paid-deletion-rehearsal.sqlite'||
      dirname(file)!==root||realpathSync(root)!==root||['','-wal','-shm','-journal'].some(s=>unsafe(file+s)))throw Error('INVALID_PAID_DELETION_JOURNAL_PATH');
    this.db=new Database(file);
    try {
      this.db.pragma('busy_timeout=5000');
      this.db.transaction(()=>{
        const objects=this.db.prepare("SELECT type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all() as {type:string;sql:string}[];
        const id=this.db.pragma('application_id',{simple:true}),v=this.db.pragma('user_version',{simple:true});
        if(id===0&&v===0&&!objects.length){this.db.exec(SQL);this.db.pragma('application_id='+APP_ID);this.db.pragma('user_version=1');}
        else if(id!==APP_ID||v!==1||objects.length!==1||objects[0].type!=='table'||objects[0].sql!==SQL)throw Error('NOT_PAID_DELETION_JOURNAL');
        if(this.db.pragma('integrity_check',{simple:true})!=='ok')throw Error('PAID_DELETION_JOURNAL_CORRUPT');
      }).immediate();
      this.db.pragma('journal_mode=WAL');this.db.pragma('synchronous=FULL');
    }catch(e){this.db.close();throw e;}
  }
  private time(){const n=this.now();if(!Number.isSafeInteger(n)||n<0||n>Number.MAX_SAFE_INTEGER-60000)throw Error('PAID_DELETION_CLOCK_INVALID');return n;}
  private row(caseId:string){return this.db.prepare('SELECT * FROM paid_deletion_rehearsal WHERE case_id=?').get(caseId) as Row|undefined;}
  private receipts(row:Row):Receipts {
    let data:unknown;try{data=JSON.parse(row.receipts);}catch{throw Error('PAID_DELETION_JOURNAL_CORRUPT');}
    if(!data||typeof data!=='object'||Array.isArray(data))throw Error('PAID_DELETION_JOURNAL_CORRUPT');
    const receipts=data as Receipts,keys=Object.keys(receipts);
    if(keys.length!==row.phase_index||keys.some((k,i)=>!PAID_DELETION_PHASES.slice(0,row.phase_index).includes(k as PaidDeletionPhase)||!validReceipt(receipts[k as PaidDeletionPhase]))||
      PAID_DELETION_PHASES.slice(0,row.phase_index).some(k=>!validReceipt(receipts[k]))||
      (row.pending_phase!==null&&row.pending_phase!==PAID_DELETION_PHASES[row.phase_index]))throw Error('PAID_DELETION_JOURNAL_CORRUPT');
    return receipts;
  }
  status(caseId:string){const r=this.row(caseId);if(!r)return null;return {confirmed:r.phase_index,pending:r.pending_phase,
    locallyConfirmed:r.phase_index===PAID_DELETION_PHASES.length,receipts:this.receipts(r)};}
  claim(binding:PaidDeletionBinding,evidenceDigest:string) {
    if(!validDeletionBinding(binding)||!validReceipt(evidenceDigest))throw Error('PAID_DELETION_CASE_INVALID');
    return this.db.transaction(()=>{
      let r=this.row(binding.caseId);
      if(!r){
        const alias=this.db.prepare('SELECT 1 FROM paid_deletion_rehearsal WHERE account_ref=? OR identity_ref=?').get(binding.accountRef,binding.identityRef);
        if(alias)throw Error('PAID_DELETION_CASE_REPLAY_MISMATCH');
        this.db.prepare('INSERT INTO paid_deletion_rehearsal VALUES(?,?,?,?,0,NULL,?,0,NULL,NULL)').run(binding.caseId,binding.accountRef,binding.identityRef,evidenceDigest,'{}');
        r=this.row(binding.caseId)!;
      }
      if(!sameDeletionBinding(binding,bindingOf(r))||r.evidence_digest!==evidenceDigest)throw Error('PAID_DELETION_CASE_REPLAY_MISMATCH');
      const receipts=this.receipts(r),now=this.time();
      if(r.lease&&r.lease_until_ms!>now)throw Error('PAID_DELETION_CASE_BUSY');
      if(r.phase_index===PAID_DELETION_PHASES.length)return {complete:true as const,receipts,attempt:r.attempt};
      if(!Number.isSafeInteger(r.attempt+1))throw Error('PAID_DELETION_ATTEMPT_OVERFLOW');
      const lease=randomUUID(),attempt=r.attempt+1;
      this.db.prepare('UPDATE paid_deletion_rehearsal SET lease=?,lease_until_ms=?,attempt=? WHERE case_id=?').run(lease,now+60000,attempt,binding.caseId);
      return {complete:false as const,lease,attempt,receipts};
    }).immediate();
  }
  assertLease(caseId:string,lease:string){const r=this.row(caseId);if(!r||r.lease!==lease||r.lease_until_ms!<=this.time())throw Error('PAID_DELETION_LEASE_CHANGED');return r;}
  prepare(caseId:string,lease:string,phase:PaidDeletionPhase){this.db.transaction(()=>{
    const r=this.assertLease(caseId,lease);this.receipts(r);
    if(PAID_DELETION_PHASES[r.phase_index]!==phase)throw Error('PAID_DELETION_PHASE_CHANGED');
    this.db.prepare('UPDATE paid_deletion_rehearsal SET pending_phase=? WHERE case_id=? AND lease=?').run(phase,caseId,lease);
  }).immediate();}
  confirm(caseId:string,lease:string,phase:PaidDeletionPhase,receiptRef:string){this.db.transaction(()=>{
    const r=this.assertLease(caseId,lease),receipts=this.receipts(r);
    if(PAID_DELETION_PHASES[r.phase_index]!==phase||r.pending_phase!==phase||!validReceipt(receiptRef))throw Error('PAID_DELETION_RECEIPT_INVALID');
    receipts[phase]=receiptRef;
    this.db.prepare('UPDATE paid_deletion_rehearsal SET phase_index=phase_index+1,pending_phase=NULL,receipts=? WHERE case_id=? AND lease=?').run(JSON.stringify(receipts),caseId,lease);
  }).immediate();}
  release(caseId:string,lease:string){this.db.prepare('UPDATE paid_deletion_rehearsal SET lease=NULL,lease_until_ms=NULL WHERE case_id=? AND lease=?').run(caseId,lease);}
  close(){this.db.close();}
}

/** Executes only explicitly injected synthetic effects. Deliberately cannot
 * return AccountDeletionReceipt, bypass AccountDeletionExecutor, or enable it. */
export class PaidAccountDeletionRehearsal {
  constructor(private readonly journal:SqlitePaidDeletionRehearsalJournal,private readonly ports:SyntheticPaidDeletionPorts,
    private readonly now=Date.now) {
    if(ports.mode!=='synthetic-only')throw Error('PAID_DELETION_PRODUCTION_DISABLED');
  }
  async run(bindingInput:PaidDeletionBinding,approvalInput:PaidDeletionApproval) {
    const binding={...bindingInput},approval={...approvalInput};
    let evidence:PaidDeletionEvidence;
    try{evidence=structuredClone(await this.ports.readEvidence(binding));}
    catch{throw Error('PAID_DELETION_PREREQUISITES_PENDING');}
    const dryRun=paidDeletionDryRun(binding,evidence,approval,this.now());
    if(!dryRun.eligible)throw Error(dryRun.status==='BLOCKED_UNTIL_OWNER_RESOURCE'?dryRun.status:'PAID_DELETION_PREREQUISITES_BLOCKED');
    const claim=this.journal.claim(binding,dryRun.evidenceDigest);
    const step=(phase:PaidDeletionPhase|'complete',receipts:Receipts):PaidDeletionStep=>({
      ...binding,mode:'synthetic-only',evidenceDigest:dryRun.evidenceDigest,writerEpoch:evidence.writers.epoch,attempt:claim.attempt,
      idempotencyKey:digest(binding.caseId+':'+dryRun.evidenceDigest+':'+phase),receipts:{...receipts},
    });
    const assertApproval=()=>{
      if(!paidDeletionDryRun(binding,evidence,approval,this.now()).eligible)throw Error('PAID_DELETION_APPROVAL_CHANGED');
    };
    if(claim.complete){
      try {
        assertApproval();await this.ports.assertBoundary('complete',step('complete',claim.receipts));assertApproval();
        return {syntheticComplete:true as const,productionExecution:false as const};
      }catch{throw Error('PAID_DELETION_STAGE_PENDING');}
    }
    const {lease}=claim;
    try {
      const receipts={...claim.receipts};
      for(const phase of PAID_DELETION_PHASES){
        if(receipts[phase])continue;
        assertApproval();this.journal.assertLease(binding.caseId,lease);
        await this.ports.assertBoundary(phase,step(phase,receipts));
        assertApproval();this.journal.assertLease(binding.caseId,lease);
        this.journal.prepare(binding.caseId,lease,phase);
        const result=await this.ports.apply(phase,step(phase,receipts));
        assertApproval();this.journal.assertLease(binding.caseId,lease);
        if(!validReceipt(result?.receiptRef))throw Error('PAID_DELETION_RECEIPT_INVALID');
        const prospective={...receipts,[phase]:result.receiptRef};
        await this.ports.assertBoundary(phase,step(phase,prospective));
        assertApproval();this.journal.assertLease(binding.caseId,lease);
        this.journal.confirm(binding.caseId,lease,phase,result.receiptRef);
        receipts[phase]=result.receiptRef;
      }
      assertApproval();this.journal.assertLease(binding.caseId,lease);
      await this.ports.assertBoundary('complete',step('complete',receipts));
      assertApproval();this.journal.assertLease(binding.caseId,lease);
      return {syntheticComplete:true as const,productionExecution:false as const};
    }catch {
      // No raw provider errors, account data or body is persisted or returned.
      throw Error('PAID_DELETION_STAGE_PENDING');
    }finally{this.journal.release(binding.caseId,lease);}
  }
}
