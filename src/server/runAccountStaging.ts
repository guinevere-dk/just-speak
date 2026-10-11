import {openStagingFreeOnlyRuntime} from './accounts/freeOnlyStagingRuntime';
import {createGatewayShutdown} from './gracefulShutdown';
/** Separate opt-in staging entrypoint. Import is inert; no .env loader, purge,
 * LIVE/provider/Publisher keys or new resources. Provision only after approval. */
export function runAccountStaging(){
  let runtime:ReturnType<typeof openStagingFreeOnlyRuntime>|undefined;
  try{
    runtime=openStagingFreeOnlyRuntime(process.env);const captured=runtime;
    const shutdown=createGatewayShutdown(captured.server,{close:captured.close});
    process.on('SIGINT',shutdown);process.on('SIGTERM',shutdown);
    captured.server.once('close',()=>{captured.close();process.off('SIGINT',shutdown);process.off('SIGTERM',shutdown);});
    captured.server.on('error',()=>{console.error('Account staging listener unavailable');captured.close();process.exitCode=1;});
    captured.server.listen(captured.port,captured.host,()=>console.log(JSON.stringify({event:'account_staging_listening',mode:'free-only-mock',port:captured.port})));
  }catch{runtime?.close();console.error('Account staging configuration unavailable');process.exitCode=1;}
}
if(require.main===module)runAccountStaging();
