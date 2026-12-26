import React,{useEffect,useState} from 'react';
import {AppUpdateNotice,AppUpdates,useAppUpdates} from './AppUpdateSection';
import {StartupCover} from '../profile/StartupCover';

export const UPDATE_STARTUP_WAIT_MS=1500;
/** One launch check before account/vault/allowance effects mount. The same
 * service survives login, account screens and settings for this app launch. */
export function AppUpdateBoundary({children}:{children:(updates:AppUpdates)=>React.ReactNode}){
 const updates=useAppUpdates(),{service,state}=updates;
 const [released,setReleased]=useState(false);
 const [dismissed,setDismissed]=useState(false);
 const startupNotice=state.notify&&state.presentation==='notice'&&!dismissed;
 useEffect(()=>{
  if(state.phase!=='idle'&&state.phase!=='checking'&&state.presentation!=='required'&&!startupNotice){
   service.beginUse();
   setReleased(true);
  }
 },[service,state.phase,state.presentation,startupNotice]);
 useEffect(()=>{
  if(released||startupNotice||state.presentation==='required')return;
  const timer=setTimeout(()=>{
   // Never wait indefinitely for Play. A late response cannot interrupt use.
   const p=service.snapshot().presentation;
   if(p!=='required'&&p!=='notice'){
    service.beginUse();
    setReleased(true);
   }
  },UPDATE_STARTUP_WAIT_MS);
  return()=>clearTimeout(timer);
 },[service,released,startupNotice,state.presentation]);
 const later=()=>{service.beginUse();setDismissed(true);setReleased(true);};
 if(state.presentation==='required')return <>
  <StartupCover stage="update"/>
  <AppUpdateNotice updates={updates} blocked={false} onUpdate={()=>void service.update()}/>
 </>;
 if(startupNotice)return <>
  <StartupCover stage="update"/>
  <AppUpdateNotice updates={updates} startup blocked={false} onUpdate={()=>void service.update()} onLater={later}/>
 </>;
 if(!released)return <StartupCover stage="update"/>;
 return <>{children(updates)}</>;
}
