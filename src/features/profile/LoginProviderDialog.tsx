import React from 'react';
import {Modal,ScrollView,Text,TouchableOpacity,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Icon,ModalSafeAreaProvider,ui} from '../../ui/primitives';
import {colors,radius,space} from '../../ui/theme';

export type LoginProviderOption={id:string;label:string;disabled?:boolean;icon:()=>React.ReactNode;onPress:()=>void};
/** Provider choices are presentation only. The parent retains auth/generation guards. */
export function LoginProviderDialog({visible,providers,onClose}:{visible:boolean;providers:readonly LoginProviderOption[];onClose:()=>void}){
  return <Modal testID="profile-login-dialog" visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <ModalSafeAreaProvider><View style={styles.overlay}><SafeAreaView edges={['left','right']} style={styles.bounds}>
      <View style={styles.dialog}>
        <View style={styles.header}><Text style={[ui.heading,{flex:1,minWidth:0}]}>로그인</Text>
          <TouchableOpacity testID="profile-login-close" accessibilityRole="button" accessibilityLabel="로그인 선택 닫기" onPress={onClose} style={ui.iconButton}><Icon name="x" color={colors.ink}/></TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={styles.providers}>
          {providers.map(provider=><TouchableOpacity key={provider.id} testID={'profile-provider-'+provider.id} accessibilityRole="button" accessibilityLabel={provider.label}
            accessibilityState={{disabled:!!provider.disabled}} disabled={provider.disabled} style={styles.provider} onPress={provider.onPress}>{provider.icon()}</TouchableOpacity>)}
        </ScrollView>
      </View>
    </SafeAreaView></View></ModalSafeAreaProvider>
  </Modal>;
}
const styles={
  overlay:{flex:1,backgroundColor:'#00000055',justifyContent:'center' as const,padding:space.xl},
  bounds:{width:'100%' as const,maxWidth:400,maxHeight:'90%' as const,alignSelf:'center' as const},
  dialog:{backgroundColor:colors.surface,borderRadius:radius.xl,padding:space.xl,gap:space.lg},
  header:{flexDirection:'row' as const,alignItems:'center' as const,gap:space.sm},
  providers:{flexDirection:'row' as const,flexWrap:'wrap' as const,justifyContent:'center' as const,gap:space.xl,paddingVertical:space.lg},
  provider:{width:64,height:64,borderRadius:radius.full,borderWidth:1,borderColor:colors.line,backgroundColor:colors.surface,alignItems:'center' as const,justifyContent:'center' as const},
};
