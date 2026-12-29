import React,{useState} from 'react';
import {Modal,Text,TouchableOpacity,View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {AGE_COPY} from '../../config/accountAge';
import {ACCOUNT_SERVICE_COPY} from '../../config/accountService';
import {Icon,PageScroll,SafeWindow,Screen,ScreenHeader,ui} from '../../ui/primitives';
import {colors as designColors,shadows} from '../../theme/tokens';
import {colors,radius,space,type} from '../../ui/theme';

/** Read-only guidance. Opening or closing it never accepts service terms. */
export function AccountServiceNotice({card=false}:{card?:boolean}={}){
 const [open,setOpen]=useState(false);
 return <>
  <TouchableOpacity testID="account-service-notice-open" accessibilityRole="button" accessibilityLabel="서비스 이용 안내 보기" onPress={()=>setOpen(true)} style={[styles.link,card&&styles.card]}>
   <Icon name="info" size={18} color={colors.muted}/><Text style={[styles.linkText,card&&{color:colors.ink}]}>서비스 이용 안내</Text><Icon name="chevron-right" size={18} color={colors.muted}/>
  </TouchableOpacity>
  <Modal testID="account-service-notice" visible={open} animationType="slide" onRequestClose={()=>setOpen(false)}>
   <SafeAreaProvider><SafeWindow><Screen>
    <ScreenHeader title="서비스 이용 안내" backLabel="이용 안내 닫기" testID="account-service-notice-close" onBack={()=>setOpen(false)}/>
    <PageScroll contentContainerStyle={{gap:space.xl}}>
     <View style={styles.section}><Text style={ui.heading}>AI 코칭 이용</Text><Text style={ui.body}>{ACCOUNT_SERVICE_COPY}</Text></View>
     <View style={styles.section}><Text style={ui.heading}>연령 확인</Text><Text style={ui.body}>{AGE_COPY.explanation}</Text><Text style={ui.body}>{AGE_COPY.child}</Text></View>
     <View style={styles.section}><Text style={ui.heading}>청소년의 AI 이용</Text><Text style={ui.body}>만 16~18세는 보호자와 이용 안내를 함께 읽고 AI 이용 허락을 받은 뒤 이용할 수 있어요.</Text><Text style={ui.body}>{AGE_COPY.teen}</Text></View>
     <View style={styles.section}><Text style={ui.heading}>미성년자 결제</Text><Text style={ui.body}>{AGE_COPY.purchase}</Text></View>
    </PageScroll>
   </Screen></SafeWindow></SafeAreaProvider>
  </Modal>
 </>;
}
const styles={
 link:{minHeight:48,flexDirection:'row' as const,alignItems:'center' as const,gap:space.sm,paddingVertical:space.sm},
 linkText:{...type.small,flex:1},
 card:{paddingHorizontal:space.lg,paddingVertical:space.lg,borderWidth:0,borderRadius:radius.lg,backgroundColor:designColors.bgSurface,marginVertical:space.xs,...shadows.card},
 section:{gap:space.sm},
};
