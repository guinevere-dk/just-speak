import React from 'react';
import {Text,TouchableOpacity,View} from 'react-native';
import {ChevronRight} from 'lucide-react-native';
import {Icon,IconName} from '../../ui/primitives';
import {BrandLoader} from '../../components/ui';
import {colors as designColors,iconSpec,radius as designRadius,shadows,spacing} from '../../theme/tokens';
import {colors,type} from '../../ui/theme';

export function SettingsMenu({children,testID}:{children:React.ReactNode;testID?:string}){
 return <View testID={testID} style={{backgroundColor:designColors.bgSurface,borderWidth:0,borderRadius:designRadius.lg,overflow:'hidden',...shadows.card}}>{children}</View>;
}
/** One visual rhythm for settings navigation and account actions. */
export function SettingsMenuRow({label,icon,onPress,testID,disabled=false,busy=false,last=false,showChevron=true}:{label:string;icon:IconName;onPress:()=>void;testID?:string;disabled?:boolean;busy?:boolean;last?:boolean;showChevron?:boolean}){
 const inactive=disabled||busy;
 return <TouchableOpacity testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled:inactive,busy}} disabled={inactive} onPress={onPress}
  style={{minHeight:60,paddingHorizontal:spacing.lg,paddingVertical:spacing.md,flexDirection:'row',alignItems:'center',gap:spacing.md,borderBottomWidth:last?0:1,borderBottomColor:designColors.divider,opacity:inactive?0.55:1}}>
  <Icon name={icon} size={20} color={colors.ink}/>
  <Text style={{...type.body,fontSize:16,fontWeight:'500',color:colors.ink,flex:1,minWidth:0}}>{label}</Text>
  {busy?<BrandLoader size="small" color={designColors.brandPrimary}/>:showChevron?<ChevronRight size={18} strokeWidth={iconSpec.strokeWidth} color={designColors.textMuted} accessible={false}/>:null}
 </TouchableOpacity>;
}
