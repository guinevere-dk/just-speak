import React from 'react';
import {ActivityIndicator,Text,TouchableOpacity,View} from 'react-native';
import {Icon,IconName} from '../../ui/primitives';
import {colors,radius,space,type} from '../../ui/theme';

export function SettingsMenu({children,testID}:{children:React.ReactNode;testID?:string}){
 return <View testID={testID} style={{backgroundColor:colors.surface,borderWidth:1,borderColor:colors.line,borderRadius:radius.lg,overflow:'hidden'}}>{children}</View>;
}
/** One visual rhythm for settings navigation and account actions. */
export function SettingsMenuRow({label,icon,onPress,testID,disabled=false,busy=false,last=false}:{label:string;icon:IconName;onPress:()=>void;testID?:string;disabled?:boolean;busy?:boolean;last?:boolean}){
 const inactive=disabled||busy;
 return <TouchableOpacity testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled:inactive,busy}} disabled={inactive} onPress={onPress}
  style={{minHeight:64,paddingHorizontal:space.lg,paddingVertical:space.md,flexDirection:'row',alignItems:'center',gap:space.md,borderBottomWidth:last?0:1,borderBottomColor:colors.lineSubtle,opacity:inactive?0.55:1}}>
  <Icon name={icon} size={20} color={colors.ink}/>
  <Text style={{...type.body,fontSize:16,fontWeight:'500',color:colors.ink,flex:1,minWidth:0}}>{label}</Text>
  {busy?<ActivityIndicator size="small" color={colors.muted}/>:<Icon name="chevron-right" size={18} color={colors.muted}/>}
 </TouchableOpacity>;
}
