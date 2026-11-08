import {accountAiBudgetConfigFromEnv,SqliteAccountAiBudget} from './accountAiBudget';
import {publicAiGatePolicyFromEnv,SqlitePublicAiGate} from './publicAiGate';
import {publicCostConfig} from './publicCostMode';
import {FencedPublicCostAuthority,IndependentBudgetWitness} from './publicCostAuthority';
import {PublicCostMeter,FullRequestTokenCounter} from './publicCostEnvelope';
import {SubscriptionSales} from '../billing/subscriptionSales';
import {appUpdatePolicy} from '../appUpdatePolicy';
import {AdminMonitor,operationsConfiguration} from '../admin/adminMonitor';
import {OperationsStore} from '../admin/operationsStore';
import {OpenAiCosts} from '../admin/openAiCosts';
import {stageManagedVerificationSecrets} from './accountVerificationSecrets';
import {readFileSync,lstatSync,existsSync} from 'fs';
import {join} from 'path';
import {timingSafeEqual} from 'crypto';
import {GoogleAuth} from 'google-auth-library';
import {BetaStore} from '../betaStore';
import {playIntegrityVerifierFromEnv} from '../playIntegrity';
import {firebaseTokenVerifierFromEnv} from './firebaseTokenVerifier';
import {SqliteAccountStore} from './sqliteAccountStore';
import {SqliteAccountServiceParticipation} from './accountServiceParticipation';
import {SqliteAllowanceLedger} from '../billing/allowanceLedger';
import {SqliteCreditPackLedger} from '../billing/creditPackLedger';
import {SqliteSubscriptionStore} from '../billing/subscriptionStore';
import {SqliteAccountDeletionRequests} from './accountDeletionRequests';
import {SqliteAccountAiResults} from './accountAiResults';
import {GooglePlayPublisher} from '../billing/playPublisher';
import {GooglePubSubPushAuthenticator} from '../billing/billingLifecycle';
import {SqliteAiReports} from './aiReports';
import {readAccountVerificationConfig} from './accountVerificationConfig';
import {createAccountVerificationServer,VerificationDependencies} from './accountVerificationServer';
import {prepareAccountTestStoreDirectory} from './freeOnlyStagingRuntime';
const privateBytes=(path:string,max:number)=>{
 const stat=lstatSync(path);if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||stat.size>max||(typeof process.getuid==='function'&&stat.uid!==process.getuid())||(stat.mode&0o077)!==0)throw Error('VERIFICATION_SECRET_FILE_INVALID');
 return readFileSync(path);
};
const credentialMetadata=(path:string)=>{
 let value:any;const bytes=privateBytes(path,32768);try{value=JSON.parse(bytes.toString('utf8'));}catch{throw Error('VERIFICATION_CREDENTIAL_INVALID');}finally{bytes.fill(0);}
 if(value?.type!=='service_account'||value.project_id!=='verory'||typeof value.client_email!=='string'||!value.private_key?.includes('BEGIN PRIVATE KEY'))throw Error('VERIFICATION_CREDENTIAL_INVALID');
 return {email:String(value.client_email)};
};
const key=(path:string)=>{const raw=privateBytes(path,128);try{const hex=raw.toString('utf8').trim();if(!/^[a-f0-9]{64}$/.test(hex))throw Error('VERIFICATION_KEY_INVALID');const bytes=Buffer.from(hex,'hex');if(bytes.every(v=>v===bytes[0])){bytes.fill(0);throw Error('VERIFICATION_KEY_INVALID');}return bytes;}finally{raw.fill(0);}};
/** The ONLY executable adapter. POSIX storage/privacy checks precede stores.
 * Uses explicitly supplied existing credentials; never creates credentials or
 * auto-enables any API/IAM/resource. PUBLIC additionally needs independent
 * witness + complete-request token counter; legacy Gateway paid mode is closed. */
export function openAccountVerificationRuntime(env:Readonly<Record<string,string|undefined>>,publicDependencies?:{witness:IndependentBudgetWitness;counter:FullRequestTokenCounter}){
 const publicConfig=publicCostConfig(env);
 // No local fallback witness/token estimator. The executable currently supplies
 // neither dependency: PUBLIC therefore stops BEFORE secret or DB access.
 if(publicConfig&&(!publicDependencies?.witness||typeof publicDependencies.witness.transact!=='function'))throw Error('PUBLIC_INDEPENDENT_WITNESS_REQUIRED');
 const publicMeter=publicConfig?new PublicCostMeter(publicConfig.meter,publicDependencies!.counter):undefined;
 const config=readAccountVerificationConfig(env),operationsConfig=operationsConfiguration(env),updatePolicy=appUpdatePolicy(env);
 if(env.VERORY_BILLING_MODEL!==undefined&&!['subscription','credit-packs'].includes(env.VERORY_BILLING_MODEL))throw Error('BILLING_CONFIGURATION_INVALID');
 if(env.VERORY_CREDIT_PACK_SALES_ENABLED!==undefined&&!['0','1'].includes(env.VERORY_CREDIT_PACK_SALES_ENABLED))throw Error('BILLING_CONFIGURATION_INVALID');
 if(operationsConfig&&config.phase==='bootstrap')throw Error('OPERATIONS_CONFIG_INVALID');
 const budgetConfig=config.phase==='ai-approved'?accountAiBudgetConfigFromEnv(env):undefined;
 const publicGatePolicy=publicAiGatePolicyFromEnv(env);
 if(publicConfig&&(config.phase!=='ai-approved'||budgetConfig?.currency!=='USD'))throw Error('PUBLIC_BUDGET_REQUIRED');
 if(publicGatePolicy&&(config.phase!=='ai-approved'||publicGatePolicy.currency!==budgetConfig?.currency))throw Error('PUBLIC_AI_POLICY_INVALID');
 if(process.platform==='win32')throw Error('VERIFICATION_PLATFORM_UNSUPPORTED');
 if(env.VERORY_BILLING_MODEL!=='credit-packs'&&existsSync(join(config.root,'credit-packs.sqlite')))throw Error('BILLING_MODEL_ROLLBACK_REVIEW_REQUIRED');
 const opened:{close():void}[]=[],keys:Buffer[]=[];let closed=false;
 const close=()=>{if(closed)return;closed=true;for(const store of opened.reverse())store.close();for(const bytes of keys)bytes.fill(0);};
 try{
  const integrity=playIntegrityVerifierFromEnv({...env});if(!integrity)throw Error('VERIFICATION_INTEGRITY_REQUIRED');
  // Validate credential separation and secret metadata before creating data files.
  let subscriptionKey:Buffer|undefined,resultKey:Buffer|undefined,reportKey:Buffer|undefined;
  if(config.phase!=='bootstrap'){
   if(env.GOOGLE_APPLICATION_CREDENTIALS!==process.env.GOOGLE_APPLICATION_CREDENTIALS)throw Error('VERIFICATION_ADC_MISMATCH');
   if(config.stagedSecrets)stageManagedVerificationSecrets(env);
   const auth=credentialMetadata(env.GOOGLE_APPLICATION_CREDENTIALS!),publisher=credentialMetadata(env.VERORY_PLAY_PUBLISHER_CREDENTIALS_FILE!);
   const integrityIdentity=JSON.parse(env.GOOGLE_PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON!).client_email;
   if(auth.email!=='verory-auth-verifier@verory.iam.gserviceaccount.com'||publisher.email!==env.VERORY_PLAY_PUBLISHER_EMAIL
     ||new Set([auth.email,publisher.email,integrityIdentity,env.VERORY_RTDN_PUSH_EMAIL]).size!==4)throw Error('VERIFICATION_CREDENTIAL_SEPARATION_REQUIRED');
   subscriptionKey=key(env.VERORY_SUBSCRIPTION_KEY_FILE!);keys.push(subscriptionKey);
   if(config.phase==='ai-approved'){resultKey=key(env.VERORY_AI_RESULT_KEY_FILE!);keys.push(resultKey);if(timingSafeEqual(subscriptionKey,resultKey))throw Error('VERIFICATION_KEY_REUSE_DENIED');}
  }
  if(config.reports){reportKey=key(env.VERORY_AI_REPORT_KEY_FILE!);const reused=keys.some(existing=>timingSafeEqual(existing,reportKey!));keys.push(reportKey);if(reused)throw Error('VERIFICATION_KEY_REUSE_DENIED');}
  process.umask(0o077);prepareAccountTestStoreDirectory('/var/data','verory-account-verification');
  const store=new BetaStore(config.safety.storePath);opened.push(store);
  const publicGate=publicGatePolicy?new SqlitePublicAiGate(join(config.root,'public-ai-gate.sqlite'),config.root,publicGatePolicy):undefined;if(publicGate)opened.push(publicGate);
  const publicAuthority=publicConfig?new FencedPublicCostAuthority(publicGate!,publicDependencies!.witness):undefined;
  let authority:VerificationDependencies['authority'],ai:VerificationDependencies['ai'];
  if(config.phase!=='bootstrap'){
   const verifier=firebaseTokenVerifierFromEnv(env);if(!verifier)throw Error('VERIFICATION_AUTH_REQUIRED');
   const accounts=new SqliteAccountStore(join(config.root,'accounts.sqlite'),config.root,Date.now,publicAuthority?()=>publicAuthority.admitSignup(publicConfig!.meter.signupsPerHour,publicConfig!.meter.signupsPerDay):undefined);opened.push(accounts);
   const deletions=new SqliteAccountDeletionRequests(join(config.root,'account-deletions.sqlite'),config.root);opened.push(deletions);
   const participation=new SqliteAccountServiceParticipation(join(config.root,'account-service.sqlite'),config.root);opened.push(participation);
   const allowances=new SqliteAllowanceLedger(join(config.root,'allowances.sqlite'),config.root);opened.push(allowances);
   const subscriptions=new SqliteSubscriptionStore(join(config.root,'subscriptions.sqlite'),config.root,subscriptionKey!);opened.push(subscriptions);
   const access=new GoogleAuth({keyFile:env.VERORY_PLAY_PUBLISHER_CREDENTIALS_FILE!,scopes:['https://www.googleapis.com/auth/androidpublisher']});
   const publisher=new GooglePlayPublisher(async()=>{const token=await access.getAccessToken();if(!token)throw Error('PLAY_AUTH_UNAVAILABLE');return token;});
   let creditPacks:import('../billing/creditPackService').CreditPackDependencies|undefined;
   if(env.VERORY_BILLING_MODEL==='credit-packs'){
    const ledger=new SqliteCreditPackLedger(join(config.root,'credit-packs.sqlite'),config.root,subscriptionKey!,Date.now,allowances,env.VERORY_CREDIT_PACK_EXPIRED_LEGACY_MIGRATION==='1');opened.push(ledger);
    creditPacks={ledger,publisher,salesEnabled:env.VERORY_CREDIT_PACK_SALES_ENABLED==='1',allowTestPurchases:true};
   }
   const sales=env.VERORY_SUBSCRIPTION_SALES_ENABLED==='1'?new SubscriptionSales(join(config.root,'subscription-sales.sqlite'),config.root,subscriptionKey!):undefined;if(sales)opened.push(sales);
   authority={creditPacks,sales,deletions,accounts,verifier,participation,allowances,subscriptions,publisher,identities:config.identities,installs:config.installs,
    notification:{subscription:env.VERORY_RTDN_SUBSCRIPTION!,authenticate:new GooglePubSubPushAuthenticator(env.VERORY_RTDN_AUDIENCE!,env.VERORY_RTDN_PUSH_EMAIL!)}};
   if(config.reports){const reports=new SqliteAiReports(join(config.root,'ai-reports.sqlite'),config.root,reportKey!,Number(env.VERORY_AI_REPORT_TTL_MS));opened.push(reports);authority.reports=reports;}
   if(config.phase==='ai-approved'){
    const results=new SqliteAccountAiResults(join(config.root,'account-ai.sqlite'),config.root,resultKey!,Number(env.VERORY_AI_RESULT_TTL_MS));opened.push(results);
    const budget=new SqliteAccountAiBudget(join(config.root,'ai-budget.sqlite'),config.root,budgetConfig!,Date.now,publicAuthority??publicGate,publicMeter);opened.push(budget);
    ai={budget,results,upstream:{upstreamMode:'live',openAiKey:env.OPENAI_API_KEY,isLiveCallAuthorized:true}};
   }
  }
  let operations:OperationsStore|undefined;
  if(operationsConfig&&authority){
   operations=new OperationsStore(join(config.root,'operations.sqlite'),config.root);opened.push(operations);const ledger=operations;
   const costs=new OpenAiCosts(operationsConfig.costs?{...operationsConfig.costs,load:()=>ledger.loadCosts(),save:v=>ledger.saveCosts(v)}:null);
   authority.operations=new AdminMonitor(operationsConfig.identities,ledger,costs);
  }
  const onLog=operations?(line:string)=>{operations!.observe(line);console.log(line);}:undefined;
  const server=createAccountVerificationServer({publicMode:!!publicConfig,publicCostMeter:publicMeter,appUpdatePolicy:updatePolicy,onLog,phase:config.phase,admissionPolicy:config.admissionPolicy,adaptiveAiLimits:config.adaptiveAiLimits,aiExecutionUntilMs:config.aiExecutionUntilMs,store,safety:config.safety,playIntegrityVerifier:integrity,isReady:()=>!closed&&store.ready(),authority,ai,acknowledgementRetries:true});
  for(const bytes of keys)bytes.fill(0);
  return {server,close,host:config.host,port:config.port,phase:config.phase};
 }catch(error){close();throw error;}
}
