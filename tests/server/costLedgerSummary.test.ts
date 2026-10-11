import Database from 'better-sqlite3';
import { costLedgerAggregate } from '../../scripts/costLedgerSummary';

test('existing ledger aggregate reads only counts in half-open UTC bounds and never infers live provenance',()=>{
  const db=new Database(':memory:');
  try {
    db.exec('CREATE TABLE beta_feedback_receipts(token_id TEXT, submission_id TEXT, evaluation_id TEXT, completed_at TEXT)');
    const add=db.prepare('INSERT INTO beta_feedback_receipts VALUES(?,?,?,?)');
    for(const [i,date] of ['2026-10-11T00:00:00.000Z','2026-10-11T00:59:59.999Z','2026-10-11T01:00:00.000Z'].entries()) add.run('PRIVATE_TOKEN_'+i,'PRIVATE_SUBMISSION_'+i,'PRIVATE_EVAL_'+i,date);
    db.pragma('query_only = ON');
    const r=costLedgerAggregate(db,'2026-10-11T00:00:00.000Z','2026-10-11T01:00:00.000Z','2026-10-11T01:01:00.000Z');
    expect(r).toMatchObject({count:2,modeScope:'mixed_or_unknown'});
    expect(JSON.stringify(r)).not.toContain('PRIVATE_');
    expect(()=>costLedgerAggregate(db,'invalid','invalid','invalid')).toThrow();
    expect((db.prepare('SELECT COUNT(*) AS n FROM beta_feedback_receipts').get() as any).n).toBe(3);
  } finally {db.close();}
});
