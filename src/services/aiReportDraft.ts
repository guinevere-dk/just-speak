import {AiReporter,AiReportReceipt,AiReportRequest,captureAiReport,validAiReportReceipt} from '../config/aiSafety';
/** In-memory only. An uncertain retry reuses the exact request, even after closing the sheet. */
export class AiReportDraft {
 private request:Readonly<AiReportRequest>|null=null;private receipt:AiReportReceipt|null=null;private pending:Promise<AiReportReceipt>|null=null;
 constructor(private readonly id:()=>string=()=>{let s='';for(let i=0;i<8;i++)s+=Math.floor(Math.random()*0x100000000).toString(16).padStart(8,'0');return 'airq_'+s;}){}
 locked(){return this.request!==null;}
 send(reporter:AiReporter,selection:Omit<AiReportRequest,'requestId'>){
  if(this.receipt)return Promise.resolve(this.receipt);if(this.pending)return this.pending;
  if(!this.request)this.request=captureAiReport({requestId:this.id(),...selection});
  const request=this.request;
  const work=Promise.resolve().then(()=>reporter.submitAiReport({...request})).then(receipt=>{if(!validAiReportReceipt(receipt,request.requestId))throw Error('AI_REPORT_UNCONFIRMED');this.receipt={...receipt};return {...receipt};}).finally(()=>{if(this.pending===work)this.pending=null;});
  this.pending=work;return work;
 }
}
