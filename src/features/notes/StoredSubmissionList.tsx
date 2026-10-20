import React from 'react';
import {Text,TouchableOpacity,View} from 'react-native';
import type {SubmissionSummary} from '../../services/submissionJournal';
import {Icon,ui} from '../../ui/primitives';
import {colors,space} from '../../ui/theme';
/** Account-scoped journal entries, separate from completed scripts and practice counts. */
export function StoredSubmissionList({items,onOpen}:{items:SubmissionSummary[];onOpen:(job:string)=>void}){
 if(!items.length)return null;
 return <View testID="notes-stored-recordings" style={{gap:space.sm}}>
  <Text style={[ui.heading,{fontSize:16}]}>보관한 녹음</Text>
  {items.map(item=><TouchableOpacity key={item.jobId} testID={'notes-stored-'+item.jobId} accessibilityRole="button" accessibilityLabel={item.topic+'. '+(item.readyToSave?'결과 저장 대기':'피드백 확인 필요')} onPress={()=>onOpen(item.jobId)} style={[ui.card,{flexDirection:'row',alignItems:'center',gap:space.sm,padding:space.md}]}>
   <Icon name="mic" size={18}/><View style={{flex:1,gap:space.xs}}><Text style={ui.body}>{item.topic}</Text><Text style={ui.muted}>{item.readyToSave?'결과 저장 대기':'피드백 확인 필요'}</Text></View><Icon name="chevron-right" size={18} color={colors.muted}/>
  </TouchableOpacity>)}
 </View>;
}
