import {execFileSync} from 'child_process';
import {runInNewContext} from 'vm';
import * as ts from 'typescript';
import {GatewayError} from '../../src/ai/contracts/gatewayError';

// Execute the actual frozen v88 decode/error/retry code, not a rewritten model of
// its behavior. Only account-scope dependencies are stubbed; no files are changed
// and no network, native upload, database or device is used.
const APP_SHA='0e632c59d775e072936044d5dce247ae74fb8cc2';
const source=(path:string)=>execFileSync('git',['show',APP_SHA+':'+path],{encoding:'utf8',maxBuffer:1024*1024});
function load(code:string,dependencies:Record<string,unknown>={}){
 const module={exports:{} as any};
 const compiled=ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 runInNewContext(compiled,{exports:module.exports,module,require:(id:string)=>{if(!Object.hasOwn(dependencies,id))throw Error('UNEXPECTED_FROZEN_IMPORT');return dependencies[id];}});
 return module.exports;
}
let frozenErrors:any,transport:any,retry:any;
beforeAll(()=>{
 frozenErrors=load(source('src/ai/contracts/gatewayError.ts'));
 const {GatewayTransport}=load(source('src/ai/adapters/gatewayTransport.ts'),{
  '../../accounts/gatewaySession':{captureGatewayEpoch:()=>0,captureGatewaySession:()=>null,assertGatewayAccountConfigured:()=>{},accountGatewayHeaders:()=>undefined},
  '../contracts/gatewayError':frozenErrors,'../../services/aiDataDisclosure':{},'../../config/networkHost':{},
  '../../config/accountCanaryBoundary':{assertCanaryAiUnavailable:()=>{}},
 });
 transport=new GatewayTransport({gatewayBaseUrl:'https://synthetic.invalid'});
 const text=source('src/services/learningPipelineService.ts'),file=ts.createSourceFile('frozen.ts',text,ts.ScriptTarget.Latest,true);
 const selected=file.statements.filter(node=>(ts.isClassDeclaration(node)||ts.isFunctionDeclaration(node))&&['PipelineError','executeWithSingleRetry'].includes(node.name?.text??''));
 if(selected.length!==2)throw Error('FROZEN_RETRY_SOURCE_CHANGED');
 retry=load("import {GatewayError} from './frozenError';\n"+selected.map(node=>node.getText(file)).join('\n')+'\nexport {executeWithSingleRetry};',{'./frozenError':frozenErrors}).executeWithSingleRetry;
});

test('frozen v88 demonstrates the unknown-code retry hazard even when wire retryable is false',async()=>{
 const error=await transport.decode(429,JSON.stringify({error_code:'PROJECT_SPEND_LIMIT_EXCEEDED',retryable:false})).catch((error:unknown)=>error);
 expect(error).toMatchObject({code:'CONNECTION_ERROR',retryable:true});
});
test.each(['PROJECT_SPEND_LIMIT_EXCEEDED','ORGANIZATION_SPEND_LIMIT_EXCEEDED'] as const)('compatible %s envelope stops actual frozen v88 retry after one attempt',async code=>{
 const requestId='gw_12345678-1234-1234-1234-123456789abc',internal=new GatewayError(code,requestId);
 const operation=jest.fn(()=>transport.decode(internal.status,JSON.stringify(internal.toJSON())));
 const error=await retry('answer_generation',operation,()=>({valid:true})).catch((error:unknown)=>error);
 expect(operation).toHaveBeenCalledTimes(1);
 expect(error.originalError).toMatchObject({code:'SERVICE_NOT_READY',requestId,retryable:false});
 expect(internal.code).toBe(code);expect(internal.status).toBe(429);
 expect(internal.toJSON()).toMatchObject({error_code:'SERVICE_NOT_READY',retryable:false});
});
