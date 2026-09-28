import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { IDatabase } from '../../data/databaseInterface';
import { QualityConsentState } from '../../config/qualitySignal';
import { getQualityConsent, setQualityConsent } from '../../services/qualitySignalService';
import { Icon, ui } from '../../ui/primitives';
import { colors, radius, space } from '../../ui/theme';

export function QualityImprovementSection({db,userId,active}:{db:IDatabase;userId:string;active?:boolean}) {
  const [state,setState]=useState<QualityConsentState|null>(null),[busy,setBusy]=useState(false);
  const load=()=>void getQualityConsent(db,userId).then(setState).catch(()=>{});
  useEffect(()=>{if(active!==false)load();},[db,userId,active]);
  const change=async(text:boolean,audio:boolean)=>{if(busy)return;setBusy(true);try{setState(await setQualityConsent(db,userId,text,audio,text?'allowed':state?.first_prompt_state));}finally{setBusy(false);}};
  const text=Boolean(state?.text_allowed),audio=Boolean(state?.audio_allowed);
  return <View style={styles.card} testID="quality-improvement-settings">
    <Text style={ui.heading}>VERORY 품질 개선</Text>
    <TouchableOpacity style={styles.option} accessibilityRole="checkbox" accessibilityState={{checked:text,disabled:busy}}
      onPress={()=>void change(!text,false)} disabled={busy} testID="quality-text-consent">
      <View style={styles.copy}><Text style={styles.label}>학습 데이터 사용 허용</Text><Text style={ui.muted}>질문·전사·AI 피드백·평가를 비식별화하여 VERORY의 피드백 품질 개선에 활용합니다.</Text></View>
      <Icon name={text?'check-square':'square'} size={20} color={text?colors.primary:colors.muted}/>
    </TouchableOpacity>
    <TouchableOpacity style={[styles.option,!text&&styles.disabled]} accessibilityRole="checkbox" accessibilityState={{checked:audio,disabled:busy||!text}}
      onPress={()=>void change(true,!audio)} disabled={busy||!text} testID="quality-audio-consent">
      <View style={styles.copy}><Text style={styles.label}>음성 원본도 품질 개선에 사용</Text><Text style={ui.muted}>향후 음성 품질 연구를 위한 선택입니다. 이번 버전은 음성 원본을 서버로 업로드하지 않습니다.</Text></View>
      <Icon name={audio?'check-square':'square'} size={20} color={audio?colors.primary:colors.muted}/>
    </TouchableOpacity>
    <Text style={ui.muted}>선택 사항이며 허용하지 않아도 VERORY의 AI 기능을 그대로 사용할 수 있어요.</Text>
  </View>;
}
const styles=StyleSheet.create({card:{backgroundColor:colors.surface,borderRadius:radius.lg,borderWidth:1,borderColor:colors.line,padding:space.lg,marginVertical:space.xs,gap:space.md},
  option:{minHeight:54,flexDirection:'row',alignItems:'center',gap:space.md},copy:{flex:1,gap:2},label:{fontSize:15,fontWeight:'600',color:colors.ink},disabled:{opacity:.5}});
