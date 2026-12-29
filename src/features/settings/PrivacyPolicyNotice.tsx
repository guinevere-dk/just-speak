import React,{useState} from 'react';
import {Modal,Text,TouchableOpacity,View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {ChevronRight} from 'lucide-react-native';
import {DocumentHeader} from '../../components/ui';
import {colors as designColors,iconSpec,spacing,typography} from '../../theme/tokens';
import {ActionButton,PageScroll,SafeWindow,Screen,ui} from '../../ui/primitives';
import {space} from '../../ui/theme';
import {privacyPolicySections} from '../../config/privacyPolicy';
/** Local read-only copy of the public policy. Opening it never records consent. */
export function PrivacyPolicyNotice({listRow=false}:{listRow?:boolean}={}){const [visible,setVisible]=useState(false);return <>
 {listRow?(
  <TouchableOpacity testID="privacy-policy-open" accessibilityRole="button" accessibilityLabel="개인정보처리방침" onPress={()=>setVisible(true)} style={rowStyles.row}>
   <Text style={rowStyles.label}>개인정보처리방침</Text>
   <ChevronRight size={18} strokeWidth={iconSpec.strokeWidth} color={designColors.textMuted} accessible={false}/>
  </TouchableOpacity>
 ):(
  <ActionButton testID="privacy-policy-open" label="개인정보처리방침" variant="quiet" onPress={()=>setVisible(true)}/>
 )}
 <Modal testID="privacy-policy-dialog" visible={visible} animationType="slide" onRequestClose={()=>setVisible(false)}>
  <SafeAreaProvider><SafeWindow><Screen><DocumentHeader safeAreaTop={false} title="개인정보처리방침" onBack={()=>setVisible(false)} testID="privacy-policy-close"/>
   <PageScroll contentContainerStyle={{gap:space.xl}}>{privacyPolicySections().map(s=><View key={s.title} style={{gap:space.sm}}><Text style={ui.heading} accessibilityRole="header">{s.title}</Text><Text style={ui.body}>{s.body}</Text></View>)}</PageScroll>
  </Screen></SafeWindow></SafeAreaProvider>
 </Modal>
 </>;}
const rowStyles={
 row:{minHeight:56,paddingHorizontal:spacing.lg,paddingVertical:spacing.md,flexDirection:'row' as const,alignItems:'center' as const,justifyContent:'space-between' as const,gap:spacing.sm},
 label:{...typography.cardTitle,color:designColors.textPrimary,flex:1},
};