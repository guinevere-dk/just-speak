import React,{useState} from 'react';
import {Modal,Text,View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {ActionButton,PageScroll,SafeWindow,Screen,ScreenHeader,ui} from '../../ui/primitives';
import {space} from '../../ui/theme';
import {privacyPolicySections} from '../../config/privacyPolicy';
/** Local read-only copy of the public policy. Opening it never records consent. */
export function PrivacyPolicyNotice(){const [visible,setVisible]=useState(false);return <>
 <ActionButton testID="privacy-policy-open" label="개인정보처리방침" variant="quiet" onPress={()=>setVisible(true)}/>
 <Modal testID="privacy-policy-dialog" visible={visible} animationType="slide" onRequestClose={()=>setVisible(false)}>
  <SafeAreaProvider><SafeWindow><Screen><ScreenHeader title="개인정보처리방침" onBack={()=>setVisible(false)} testID="privacy-policy-close"/>
   <PageScroll contentContainerStyle={{gap:space.xl}}>{privacyPolicySections().map(s=><View key={s.title} style={{gap:space.sm}}><Text style={ui.heading} accessibilityRole="header">{s.title}</Text><Text style={ui.body}>{s.body}</Text></View>)}</PageScroll>
  </Screen></SafeWindow></SafeAreaProvider>
 </Modal>
 </>;}
