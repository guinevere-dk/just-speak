import {openAccountVerificationRuntime} from './accounts/accountVerificationRuntime';
import {createGatewayShutdown} from './gracefulShutdown';
/** Import is inert. A separate, explicit entrypoint is required; it cannot be
 * selected by toggling the existing LIVE runGateway configuration. */
export function runAccountVerification(){
 let runtime:ReturnType<typeof openAccountVerificationRuntime>|undefined;
 try{
  runtime=openAccountVerificationRuntime(process.env);const captured=runtime;
  const shutdown=createGatewayShutdown(captured.server,{close:captured.close});
  process.on('SIGINT',shutdown);process.on('SIGTERM',shutdown);
  captured.server.once('close',()=>{captured.close();process.off('SIGINT',shutdown);process.off('SIGTERM',shutdown);});
  captured.server.on('error',()=>{console.error('Account verification listener unavailable');captured.close();process.exitCode=1;});
  captured.server.listen(captured.port,captured.host,()=>console.log(JSON.stringify({event:'account_verification_listening',phase:captured.phase,port:captured.port})));
 }catch{runtime?.close();console.error('Account verification configuration unavailable');process.exitCode=1;}
}
if(require.main===module)runAccountVerification();
