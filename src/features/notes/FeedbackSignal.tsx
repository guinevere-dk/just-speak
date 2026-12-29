import {qualityConsentStatusCopy} from '../../config/qualitySignal';
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AnswerGenerationOutput } from '../../ai/contracts';
import { IDatabase } from '../../data/databaseInterface';
import { QUALITY_SIGNAL_REASONS, QualitySignalReason } from '../../config/qualitySignal';
import { dismissQualityConsentPrompt, getQualityConsent, getQualitySignal, isRealAiResult, saveQualitySignal,
  setQualityConsent, uploadQualityCaseIfConsented } from '../../services/qualitySignalService';
import { ActionButton, Icon, ModalSafeAreaProvider, SafeWindow, ui } from '../../ui/primitives';
import { colors as designColors, shadows } from '../../theme/tokens';
import { colors, radius, space, type } from '../../ui/theme';

function SavedSignalSummary({ helpful, reason, animateKey }: { helpful: boolean; reason: QualitySignalReason | null; animateKey: number }) {
  const fullText = helpful ? '도움됐어요' : `아쉬워요${reason ? ` · ${QUALITY_SIGNAL_REASONS[reason]}` : ''}`;
  const [visibleText, setVisibleText] = useState(animateKey ? '' : fullText);
  const [reducedMotion, setReducedMotion] = useState<boolean | null>(null);
  const scale = useRef(new Animated.Value(1)).current;
  const accent = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReducedMotion(value); }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener?.('reduceMotionChanged', setReducedMotion);
    return () => { mounted = false; subscription?.remove(); };
  }, []);
  useEffect(() => {
    if (reducedMotion === null) return;
    setVisibleText(fullText);
    if (!animateKey || reducedMotion) return;
    const totalMs = Math.min(420, Math.max(250, fullText.length * 13));
    const stepMs = Math.max(12, Math.floor(totalMs / Math.max(1, fullText.length)));
    let count = 0;
    setVisibleText('');
    const timer = setInterval(() => {
      count += Math.max(1, Math.ceil(fullText.length / 24));
      setVisibleText(fullText.slice(0, count));
      if (count >= fullText.length) clearInterval(timer);
    }, stepMs);
    scale.setValue(0.94); accent.setValue(0);
    Animated.parallel([
      Animated.sequence([
        Animated.timing(scale, { toValue: 1.08, duration: 150, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: 150, useNativeDriver: true }),
      ]),
      Animated.sequence([
        Animated.timing(accent, { toValue: 1, duration: 120, useNativeDriver: true }),
        Animated.timing(accent, { toValue: 0, duration: 180, useNativeDriver: true }),
      ]),
    ]).start();
    return () => clearInterval(timer);
  }, [accent, animateKey, fullText, reducedMotion, scale]);
  return <View style={styles.savedRow} testID="quality-saved-summary">
    <Animated.View style={{ transform: [{ scale }] }}>
      <Icon name={helpful ? 'thumbs-up' : 'thumbs-down'} size={19} color={colors.ink} />
      <Animated.View style={[styles.shine, { opacity: accent }]} />
    </Animated.View>
    <Text style={styles.savedText}>{visibleText}</Text>
  </View>;
}

export function FeedbackSignal({db,userId,recordId,answer}:{db:IDatabase;userId:string;recordId:string;answer:AnswerGenerationOutput|null}) {
  const [vote,setVote]=useState<boolean|null>(null),[reason,setReason]=useState<QualitySignalReason|null>(null);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[showConsent,setShowConsent]=useState(false);
  const [hydrated,setHydrated]=useState(false),[editing,setEditing]=useState(false),[reasonPicker,setReasonPicker]=useState(false);
  const [animationKey,setAnimationKey]=useState(0);
  useEffect(()=>{
    let mounted=true;setVote(null);setReason(null);setMessage('');setShowConsent(false);setHydrated(false);setEditing(false);setReasonPicker(false);setAnimationKey(0);
    void Promise.all([getQualitySignal(db,recordId),getQualityConsent(db,userId)]).then(([signal,consent])=>{
      if(!mounted)return;
      setVote(signal?Boolean(signal.helpful):null);setReason(signal?.reason_code??null);
      setShowConsent(isRealAiResult(answer)&&consent.first_prompt_state==='pending');setHydrated(true);
    }).catch(()=>{if(mounted)setHydrated(true);});
    return()=>{mounted=false;};
  },[db,userId,recordId,answer?.provider_metadata?.provider]);
  if(!answer||answer.status!=='ready')return null;
  const save=async(helpful:boolean,selected:QualitySignalReason|null=null)=>{
    if(busy)return;setBusy(true);setMessage('');
    try{
      await saveQualitySignal(db,userId,recordId,helpful,selected);
      setVote(helpful);setReason(helpful?null:selected);setEditing(false);setReasonPicker(false);setAnimationKey(value=>value+1);
      setMessage('의견을 저장했어요.');
    } catch { setMessage('의견을 저장하지 못했어요. 학습 기록은 그대로예요.'); }
    finally{setBusy(false);}
  };
  const allow=async()=>{if(busy)return;setBusy(true);try{const consent=await setQualityConsent(db,userId,true,false,'allowed');setMessage(qualityConsentStatusCopy(consent));setShowConsent(false);void uploadQualityCaseIfConsented(db,userId,recordId).catch(()=>{});}catch{setMessage('선택을 저장하지 못했어요. 학습 기록은 그대로예요.');}finally{setBusy(false);}};
  const later=async()=>{if(busy)return;setBusy(true);try{await dismissQualityConsentPrompt(db,userId);setShowConsent(false);}catch{setMessage('선택을 저장하지 못했어요. 학습 기록은 그대로예요.');}finally{setBusy(false);}};
  const saved=hydrated&&vote!==null&&!editing;
  const accessibilitySummary=vote===true?'코칭 도움됐어요. 코칭 평가 바꾸기.':
    `코칭 아쉬워요.${reason?` 이유: ${QUALITY_SIGNAL_REASONS[reason]}.`:''} 코칭 평가 바꾸기.`;
  return <View style={styles.wrap} testID="feedback-helpfulness">
    {saved?<View style={styles.lockedCard} accessible accessibilityLabel={accessibilitySummary}>
      <SavedSignalSummary helpful={vote===true} reason={reason} animateKey={animationKey} />
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="코칭 평가 바꾸기" onPress={()=>{setEditing(true);setMessage('');}}
        style={styles.changeButton} testID="quality-change-feedback"><Text style={styles.changeText}>코칭 평가 바꾸기</Text></TouchableOpacity>
    </View>:<>
      <Text style={ui.muted}>이 코칭 어땠나요?</Text>
      <View style={styles.actions} testID={editing?'quality-edit-actions':'quality-initial-actions'}>
        <ActionButton label="도움됐어요" icon="thumbs-up" variant="secondary" disabled={busy} onPress={()=>void save(true)} />
        <ActionButton label="아쉬워요" icon="thumbs-down" variant="secondary" disabled={busy} onPress={()=>setReasonPicker(true)} />
      </View>
      {editing?<ActionButton label="변경 취소" variant="quiet" disabled={busy} onPress={()=>{setEditing(false);setReasonPicker(false);setMessage('');}}
        testID="quality-edit-cancel" />:null}
    </>}
    {message?<Text style={ui.muted} accessibilityLiveRegion="polite">{message}</Text>:null}
    {showConsent?<View style={styles.consentCard} testID="quality-first-use-consent">
      <Text style={ui.heading}>매일 오픽 개선에 도움을 주시겠어요?</Text>
      <Text style={ui.muted}>질문·전사·피드백·평가 사본을 품질 개선에 활용할 수 있어요. 내용에 개인정보가 남을 수 있습니다. 선택 사항이며 나중에 설정에서 바꿀 수 있어요. 연결된 베타의 평가 사본은 기본 180일 보관하며 서버가 철회를 확인하면 정리합니다.</Text>
      <View style={styles.actions}><ActionButton label="나중에" variant="quiet" disabled={busy} onPress={()=>void later()} /><ActionButton label="허용" variant="primary" disabled={busy} onPress={()=>void allow()} /></View>
    </View>:null}
    <Modal visible={reasonPicker} transparent animationType="fade" onRequestClose={()=>setReasonPicker(false)}>
      <ModalSafeAreaProvider><SafeWindow><View style={styles.modalBackdrop}>
        <View style={styles.reasonSheet} testID="quality-reason-picker">
          <View style={styles.reasonHeader}><Text style={styles.reasonTitle}>어떤 점이 아쉬웠나요?</Text>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="사유 선택 닫기" onPress={()=>setReasonPicker(false)} style={styles.closeButton}>
              <Icon name="x" size={20} color={colors.ink} />
            </TouchableOpacity></View>
          <ScrollView style={styles.reasonScroll} contentContainerStyle={styles.reasonList}>
            {Object.entries(QUALITY_SIGNAL_REASONS).map(([key,label])=><TouchableOpacity key={key} disabled={busy}
              accessibilityRole="button" accessibilityLabel={label} onPress={()=>void save(false,key as QualitySignalReason)}
              style={styles.reasonOption} testID={`quality-reason-${key}`}><Text style={styles.reasonOptionText}>{label}</Text></TouchableOpacity>)}
          </ScrollView>
        </View>
      </View></SafeWindow></ModalSafeAreaProvider>
    </Modal>
  </View>;
}

const styles=StyleSheet.create({
  wrap:{gap:space.sm},actions:{flexDirection:'row',flexWrap:'wrap',gap:space.sm},
  lockedCard:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:space.sm,borderWidth:0,
    borderRadius:radius.md,paddingHorizontal:space.md,paddingVertical:space.sm,backgroundColor:designColors.bgSurface,...shadows.card},
  savedRow:{flex:1,flexDirection:'row',alignItems:'center',gap:space.sm,minHeight:32},savedText:{...type.small,color:colors.ink,flexShrink:1},
  changeButton:{minHeight:44,justifyContent:'center',paddingHorizontal:space.xs},changeText:{...type.caption,fontWeight:'700',color:colors.ink,textDecorationLine:'underline'},
  shine:{position:'absolute',width:5,height:5,borderRadius:3,backgroundColor:colors.muted,top:-2,right:-3},
  consentCard:{gap:space.sm,borderWidth:0,borderRadius:radius.md,padding:space.md,backgroundColor:designColors.bgSurface,...shadows.card},
  modalBackdrop:{flex:1,backgroundColor:'rgba(0,0,0,0.28)',justifyContent:'flex-end',padding:space.md},
  reasonSheet:{maxHeight:'78%',gap:space.sm,backgroundColor:designColors.bgSurface,borderRadius:radius.lg,padding:space.lg,borderWidth:0,...shadows.sheet},
  reasonHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:space.sm},reasonTitle:{...type.subheading,color:colors.ink},
  closeButton:{width:44,height:44,alignItems:'center',justifyContent:'center'},reasonScroll:{flexGrow:0},reasonList:{gap:space.xs,paddingBottom:space.sm},
  reasonOption:{minHeight:48,justifyContent:'center',paddingHorizontal:space.md,paddingVertical:space.sm,borderRadius:radius.md,backgroundColor:colors.surfaceSubtle},
  reasonOptionText:{...type.body,fontSize:15,color:colors.ink},
});
