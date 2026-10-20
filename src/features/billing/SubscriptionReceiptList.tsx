import React,{useEffect,useRef,useState} from 'react';
import {Text,View} from 'react-native';
import type {AccountExperienceHandle} from '../../accounts/accountExperience';
import type {SubscriptionReceipt} from '../../config/subscriptionReceipts';
import {ActionButton,ui} from '../../ui/primitives';
import {space} from '../../ui/theme';
export function SubscriptionReceiptList({experience}:{experience:AccountExperienceHandle}){
 const [receipts,setReceipts]=useState<SubscriptionReceipt[]|null>(null),[failed,setFailed]=useState(false),[busy,setBusy]=useState(false);
 const generation=useRef(0);useEffect(()=>{generation.current++;setReceipts(null);setFailed(false);setBusy(false);return()=>{generation.current++;};},[experience.controller]);
 const load=async()=>{if(busy)return;const ticket=generation.current;setBusy(true);setFailed(false);try{const data=await experience.controller.subscriptionReceipts();if(ticket===generation.current)setReceipts(data);}catch{if(ticket===generation.current)setFailed(true);}finally{if(ticket===generation.current)setBusy(false);}};
 return <View style={{gap:space.sm}}><ActionButton testID="subscription-receipts" label="계약·거래기록" variant="secondary" busy={busy} disabled={busy||experience.state.busy} onPress={()=>void load()}/>
 {failed?<Text accessibilityRole="alert" style={ui.body}>거래기록을 확인하지 못했어요. 다시 확인해 주세요.</Text>:null}
 {receipts?.length===0?<Text style={ui.muted}>확인된 구독 거래기록이 없어요.</Text>:null}
 {receipts?.map(r=><View key={r.id} style={{gap:space.sm}}><Text style={ui.body}>구독 확인 {new Date(r.recordedAtMs).toLocaleDateString('ko-KR')} · 이용 종료 {new Date(r.serviceUntilMs).toLocaleDateString('ko-KR')}</Text><Text selectable style={ui.body}>{r.document}</Text></View>)}</View>;
}
