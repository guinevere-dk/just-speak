import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { isAbsolute, relative, resolve } from 'path';
import { BetaStore } from '../src/server/betaStore';

function csv(value:unknown){const text=value==null?'':String(value);return /[",\n]/.test(text)?`"${text.replace(/"/g,'""')}"`:text;}
export function runQualityExportCommand(argv:string[],clock:()=>Date=()=>new Date()) {
  const value=(name:string)=>{const i=argv.indexOf(name);return i<0?undefined:argv[i+1];};
  const storePath=resolve(value('--store')||process.env.BETA_STORE_PATH||'.local-beta/gateway.sqlite');
  const outputDir=resolve(value('--output')||'.local-beta/quality-export');
  const allowedRoot=resolve('.local-beta'),within=relative(allowedRoot,outputDir);
  if(!within||within.startsWith('..')||isAbsolute(within))throw new Error('Quality export must stay under .local-beta');
  if(!existsSync(storePath))throw new Error('Quality store not found');
  const store=new BetaStore(storePath,clock,Number(process.env.BETA_EVAL_RETENTION_DAYS||180));
  try{
    const cases=store.quality.export();mkdirSync(outputDir,{recursive:true,mode:0o700});
    const jsonl=cases.map(item=>JSON.stringify(item)).join('\n')+(cases.length?'\n':'');
    const columns=['case_id','quality_subject_id','submitted_answer_id','topic_id','family_id','variant_id','helpful','feedback_reason','reading_count','speaking_count','practice_attempt_count','created_at'];
    const rows=cases.map((item:any)=>({case_id:item.case_id,quality_subject_id:item.quality_subject_id,submitted_answer_id:item.submitted_answer_id,
      topic_id:item.question?.topic_id,family_id:item.question?.family_id,variant_id:item.question?.variant_id,helpful:item.helpful,
      feedback_reason:item.feedback_reason,reading_count:item.reading_count,speaking_count:item.speaking_count,
      practice_attempt_count:item.practice_attempt_count,created_at:item.created_at}));
    const csvText=[columns.join(','),...rows.map(row=>columns.map(key=>csv((row as any)[key])).join(','))].join('\n')+'\n';
    writeFileSync(resolve(outputDir,'cases.jsonl'),jsonl,{encoding:'utf8',mode:0o600});
    writeFileSync(resolve(outputDir,'summary.csv'),csvText,{encoding:'utf8',mode:0o600});
    writeFileSync(resolve(outputDir,'manifest.json'),JSON.stringify({dataset_version:'1.0',exported_at:clock().toISOString(),case_count:cases.length,
      consent_filter:'quality_improvement_consent=true',raw_audio_included:false,review_metadata_fields:['selected_for_review','reviewer_status','review_notes']},null,2)+'\n',{encoding:'utf8',mode:0o600});
    return {outputDir,count:cases.length};
  }finally{store.close();}
}
if(require.main===module){const result=runQualityExportCommand(process.argv.slice(2));console.log(`Exported ${result.count} consented quality cases to ${result.outputDir}`);}
