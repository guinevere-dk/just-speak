import {openAccountVerificationRuntime} from './accounts/accountVerificationRuntime';
import {createGatewayShutdown} from './gracefulShutdown';
import {prepareBudgetDeploymentLaunch} from './accounts/managedBudgetDeploymentControl';
/** Import is inert. A separate, explicit entrypoint is required; it cannot be
 * selected by toggling the existing LIVE runGateway configuration. */
export async function runAccountVerification(){
 let runtime:ReturnType<typeof openAccountVerificationRuntime>|undefined;
 try{
  const deployment=prepareBudgetDeploymentLaunch(process.env);
  runtime=openAccountVerificationRuntime(process.env);const captured=runtime;
  const control=deployment?await captured.openBudgetDeploymentControl(deployment):undefined;
  const shutdown=createGatewayShutdown(captured.server,{close:captured.close});
  process.on('SIGINT',shutdown);process.on('SIGTERM',shutdown);
  captured.server.once('close',()=>{captured.close();process.off('SIGINT',shutdown);process.off('SIGTERM',shutdown);});
  captured.server.on('error',()=>{console.error('Account verification listener unavailable');captured.close();process.exitCode=1;});
  captured.server.listen(captured.port,captured.host,()=>console.log(JSON.stringify({event:'account_verification_listening',phase:captured.phase,port:captured.port,
   ...(control?{budgetDeploymentDescriptor:control.descriptorPath,budgetDeploymentAuthority:'SAME_OS_UID_DEPLOYMENT_ADMIN'}:{})})));
 }catch{runtime?.close();console.error('Account verification configuration unavailable');process.exitCode=1;}
}
if(require.main===module)void runAccountVerification();
