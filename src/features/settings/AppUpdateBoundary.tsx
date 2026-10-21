import React,{useEffect,useState} from 'react';
import {AppUpdateNotice,AppUpdates,useAppUpdates} from './AppUpdateSection';
import {StartupCover} from '../profile/StartupCover';

export const UPDATE_STARTUP_WAIT_MS=3000;
/** One launch check before account/vault/allowance effects mount. The same
 * service survives login, account screens and settings for this app launch. */
export function AppUpdateBoundary({children}:{children:(updates:AppUpdates)=>React.ReactNode}){
 const updates=useAppUpdates(),{service,state}=updates;
 const [released,setReleased]=useState(false);
 useEffect(()=>{
  if(state.phase!=='idle'&&state.phase!=='checking'){service.beginUse();setReleased(true);}
 },[service,state.phase]);
 useEffect(()=>{
  if(released)return;
  const timer=setTimeout(()=>{
   // Never wait indefinitely for Play. A late response cannot interrupt use.
   if(service.snapshot().presentation!=='required')service.beginUse();
   setReleased(true);
  },UPDATE_STARTUP_WAIT_MS);
  return()=>clearTimeout(timer);
 },[service,released]);
 if(state.presentation==='required')return <>
  <StartupCover stage="update"/>
  <AppUpdateNotice updates={updates} blocked={false} onUpdate={()=>void service.update()}/>
 </>;
 if(!released)return <StartupCover stage="update"/>;
 return <>{children(updates)}</>;
}
