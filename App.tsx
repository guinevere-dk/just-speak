import React,{useState} from 'react';
import {NativeModules,Platform} from 'react-native';
import {SafeAreaProvider,initialWindowMetrics} from 'react-native-safe-area-context';
import {SafeWindow} from './src/ui/primitives';
import {metadataPreviewAllowed,metadataPreviewRequested} from './src/accounts/learningMetadata';
import {OfflineLearningMetadataScreen} from './src/features/settings/OfflineLearningMetadataScreen';

import {getNativeBuildInfo} from './src/config/platformBuildInfo';

export default function App(){
  const native=getNativeBuildInfo();
  const [normal,setNormal]=useState(false);
  const iosAccountMode=Platform.OS==='ios'&&native?.developmentAccountVaultEnabled===true;
  if(native?.transferWorkspaceEnabled===true||iosAccountMode){
    const Workspace=require('./src/features/profile/ProfileApp').ProfileApp;
    return <SafeAreaProvider initialMetrics={initialWindowMetrics}><SafeWindow><Workspace/></SafeWindow></SafeAreaProvider>;
  }
  const bridge=Platform.OS==='android'?NativeModules?.LearningMetadata:null;
  if((metadataPreviewRequested(native)||bridge?.previewEnabled===true)&&!normal){
    return <SafeAreaProvider initialMetrics={initialWindowMetrics}><SafeWindow>
      <OfflineLearningMetadataScreen allowed={metadataPreviewAllowed(native)&&typeof bridge?.inspect==='function'} onContinue={()=>setNormal(true)}/>
    </SafeWindow></SafeAreaProvider>;
  }
  // Do not even evaluate normal app imports until the explicit transition.
  const Main=require('./AppMain').default as typeof import('./AppMain').default;
  return <Main/>;
}
// Keep the existing test/consumer entry point lazy as well.
export function AppContent(props:Parameters<typeof import('./AppMain').AppContent>[0]={}){
  return (require('./AppMain') as typeof import('./AppMain')).AppContent(props);
}
