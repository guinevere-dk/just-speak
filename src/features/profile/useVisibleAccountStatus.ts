import {useEffect,useRef} from 'react';
import type {AccountExperienceHandle} from '../../accounts/accountExperience';

/** Read the existing signed-in account only when the ordinary tabs are visible.
 * No automatic consent, login, purchase or AI. Error states never auto-retry. */
export function useVisibleAccountStatus(experience:AccountExperienceHandle|undefined,visible:boolean){
  const controller=experience?.controller,state=experience?.state;
  const live=useRef({controller,visible,mounted:true,busy:!!state?.busy});
  live.current.controller=controller;live.current.visible=visible;live.current.busy=!!state?.busy;
  useEffect(()=>{live.current.mounted=true;return()=>{live.current.mounted=false;};},[controller]);
  useEffect(()=>{
    if(!visible||!controller||state?.phase!=='idle'||state.busy)return;
    let current=true;
    void Promise.resolve().then(()=>{if(current)return controller.connect();}).catch(()=>{});
    return()=>{current=false;};
  },[visible,controller,state?.phase,state?.busy]);
  return ()=>{
    const allowed=()=>live.current.mounted&&live.current.visible&&live.current.controller===controller&&!live.current.busy;
    if(!controller||!allowed())return;
    void Promise.resolve().then(()=>{if(allowed())return controller.connect();}).catch(()=>{});
  };
}
