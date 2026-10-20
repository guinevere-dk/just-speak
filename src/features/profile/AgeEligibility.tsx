import React,{useEffect,useRef} from 'react';
import {Modal,Text,TouchableOpacity,View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {ActionButton,Icon,PageScroll,SafeWindow,Screen,ui} from '../../ui/primitives';
import {colors,radius,space,type} from '../../ui/theme';
import {AGE_BANDS,AccountAgeChoice,AccountAgeDeclaration} from '../../config/accountAge';
export function AgeEligibilityFields({value,onChange,disabled=false}:{value:AccountAgeChoice|null;onChange:(value:AccountAgeChoice)=>void;disabled?:boolean}){
 return <View testID="age-eligibility-fields" style={{gap:space.sm}}>
  <View style={{gap:space.xs,marginBottom:space.sm}}><Text style={ui.heading}>연령대를 선택해 주세요</Text><Text style={ui.muted}>연령에 맞는 서비스 제공을 위해 확인해요.</Text></View>
  {AGE_BANDS.map(band=>{const selected=value?.band===band.id;return <TouchableOpacity key={band.id} testID={'age-band-'+band.id} accessibilityLabel={band.label} accessibilityRole="radio" accessibilityState={{checked:selected,disabled}} disabled={disabled} onPress={()=>{if(!disabled)onChange({band:band.id,guardianPermission:false});}} style={[styles.option,selected&&styles.selected,disabled&&{opacity:0.55}]}><Text style={[styles.optionText,selected&&{fontWeight:'600'}]}>{band.label}</Text><Icon name={selected?'check-circle':'circle'} size={20} color={selected?colors.ink:colors.line}/></TouchableOpacity>;})}
 </View>;
}
/** No storage, auth, lookup or network. Cancel invalidates cached continue taps. */
export function LoginAgeDialog({visible,onClose,onContinue}:{visible:boolean;onClose:()=>void;onContinue:(value:AccountAgeDeclaration)=>void}){
 const Form=require('./AccountAgeForm').AccountAgeForm as typeof import('./AccountAgeForm').AccountAgeForm;
 const used=useRef(true);
 useEffect(()=>{used.current=!visible;return()=>{used.current=true;};},[visible]);
 const close=()=>{used.current=true;onClose();};
 return <Modal testID="login-age-dialog" visible={visible} animationType="slide" onRequestClose={close}>
  <SafeAreaProvider><SafeWindow><Screen><PageScroll contentContainerStyle={{gap:space.lg}}>
   {visible?<Form onSubmit={value=>{if(visible&&!used.current){used.current=true;onContinue(value);}}}/>:null}
   <ActionButton testID="login-age-cancel" label="돌아가기" variant="quiet" onPress={close}/>
  </PageScroll></Screen></SafeWindow></SafeAreaProvider>
 </Modal>;
}
const styles={
 label:{...type.small,color:colors.inkSubtle,fontWeight:'600' as const,marginBottom:space.xs},
 option:{minHeight:56,paddingHorizontal:space.lg,paddingVertical:space.md,borderRadius:radius.md,borderWidth:1,borderColor:colors.line,backgroundColor:colors.surface,flexDirection:'row' as const,alignItems:'center' as const,gap:space.md},
 selected:{borderColor:colors.ink,backgroundColor:colors.surfaceSubtle},
 optionText:{...type.body,flex:1},
 hint:{...type.small,padding:space.md,backgroundColor:colors.surfaceSubtle,borderRadius:radius.md},
 guardian:{minHeight:48,flexDirection:'row' as const,alignItems:'center' as const,gap:space.md,paddingVertical:space.md},
};
