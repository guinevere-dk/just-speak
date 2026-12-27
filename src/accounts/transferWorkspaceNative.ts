import {createNativeFirebaseAuthProvider} from './firebaseAuthProvider';
import {TransferWorkspaceController,TransferMode} from './transferWorkspaceController';
export function transferWorkspaceAllowed(value:unknown, ios:boolean=false){
  const n=value&&typeof value==='object'?value as Record<string,unknown>:{};
  if(ios)return n.developmentAccountVaultEnabled===true;
  return n.transferWorkspaceEnabled===true&&(n.isDebugBuild===true||n.internalPlayAccountCanaryEnabled===true)&&n.developmentAccountVaultEnabled===true&&n.developmentGoogleAuthEnabled===true;
}
/** Factory itself does not initialize SDKs, open DB/registry, or subscribe. */
export function createTransferWorkspace(mode:TransferMode){
  const rn=require('react-native') as typeof import('react-native');
  if(rn.Platform.OS!=='android'||!transferWorkspaceAllowed(rn.NativeModules?.AppBuildInfo))throw Error('TRANSFER_UNAVAILABLE');
  return new TransferWorkspaceController({
    auth:()=>createNativeFirebaseAuthProvider({observe:false}),
    storage:async()=>{
      const {getDatabase}=require('../data/database') as typeof import('../data/database');
      const {openNativeVaultRegistry}=require('./nativeVaultStorage') as typeof import('./nativeVaultStorage');
      const {LocalVaultCoordinator}=require('./localVaultCoordinator') as typeof import('./localVaultCoordinator');
      const db=await getDatabase();const storage=await openNativeVaultRegistry(db,()=>Date.now().toString(36)+'_'+Math.random().toString(36).slice(2));
      return {registry:storage.registry,coordinator:new LocalVaultCoordinator(storage.registry,storage.audio),close:storage.close};
    },
    observe:async changed=>{
      const native=rn.NativeModules.AccountAuth;if(typeof native?.startTransferObservation!=='function'||typeof native?.stopTransferObservation!=='function')throw Error('TRANSFER_UNAVAILABLE');
      const subscription=rn.DeviceEventEmitter.addListener('AccountTransferIdentityChanged',changed);
      try{if(await native.startTransferObservation()!==true)throw Error('TRANSFER_UNAVAILABLE');}catch{subscription.remove();throw Error('TRANSFER_UNAVAILABLE');}
      return ()=>{subscription.remove();void native.stopTransferObservation().catch(()=>{});};
    }
  },mode);
}
