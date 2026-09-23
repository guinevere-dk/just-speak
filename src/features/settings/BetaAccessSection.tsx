import React, { useEffect, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View, StyleSheet } from 'react-native';
import { betaCredentialStore, BetaAccessStatus } from '../../services/betaCredentialStore';
import { validateAndSaveBetaAccess } from '../../services/betaAccessService';
import { findGatewayError } from '../../ai/contracts/gatewayError';

export const BetaAccessSection = () => {
  const [status,setStatus]=useState<BetaAccessStatus>('not_configured');
  const [input,setInput]=useState(''), [busy,setBusy]=useState(false), [message,setMessage]=useState<string|null>(null);
  useEffect(() => { void betaCredentialStore.getStatus().then(setStatus); },[]);
  const save=async () => {
    if (busy || !input.trim()) return;
    setBusy(true); setMessage(null);
    try {
      const mode=await validateAndSaveBetaAccess(input);
      setStatus('configured');
      setMessage(mode==='mock'?'접속 코드를 저장했어요. 현재는 예시 응답으로 연결을 확인합니다.':'접속 코드를 저장했어요.');
    } catch (error) { setMessage(findGatewayError(error)?.message || '접속 코드를 저장하지 못했어요. 다시 시도해 주세요.'); }
    finally { setInput(''); setBusy(false); }
  };
  const clear=async () => {
    setBusy(true);
    try { await betaCredentialStore.clearToken(); setStatus('not_configured'); setInput(''); setMessage('접속 코드만 지웠어요. 학습 기록은 그대로예요.'); }
    catch { setMessage('접속 코드를 지우지 못했어요.'); } finally { setBusy(false); }
  };
  return <View style={styles.section}>
    <Text style={styles.title}>베타 접속</Text>
    <Text style={styles.text} testID="beta-access-status">{status==='configured'?'접속 코드가 저장되어 있어요.':status==='revoked'?'사용이 종료된 접속 코드예요.':status==='invalid'?'접속 코드를 다시 확인해 주세요.':'접속 코드가 필요해요.'}</Text>
    <Text style={styles.text}>AI 연습을 이용하려면 전달받은 코드를 입력하세요. 답변노트와 기기에 저장된 연습은 코드 없이도 이용할 수 있어요.</Text>
    <TextInput style={styles.input} value={input} onChangeText={setInput} secureTextEntry autoCapitalize="none"
      autoCorrect={false} autoComplete="off" importantForAutofill="noExcludeDescendants" textContentType="none"
      maxLength={64} editable={!busy} placeholder="베타 접속 코드" accessibilityLabel="베타 접속 코드 입력" testID="beta-access-input" />
    <TouchableOpacity style={styles.button} onPress={() => void save()} disabled={busy||!input.trim()}
      accessibilityRole="button" accessibilityLabel="접속 코드 확인하고 저장" accessibilityState={{disabled:busy||!input.trim(),busy}} testID="beta-access-save">
      <Text style={styles.buttonText}>{busy?'확인 중...':'확인하고 저장'}</Text>
    </TouchableOpacity>
    {status!=='not_configured'?<TouchableOpacity onPress={() => void clear()} disabled={busy} accessibilityRole="button" accessibilityLabel="저장된 접속 코드 지우기" testID="beta-access-clear"><Text style={styles.clear}>접속 코드 지우기</Text></TouchableOpacity>:null}
    {message?<Text style={styles.text} accessibilityLiveRegion="polite">{message}</Text>:null}
  </View>;
};
const styles=StyleSheet.create({
  section:{backgroundColor:'#FFFFFF',borderRadius:12,padding:18,marginBottom:16},title:{fontSize:16,fontWeight:'700',color:'#111827',marginBottom:8},
  text:{color:'#4B5563',fontSize:14,lineHeight:22,marginBottom:8},input:{borderWidth:1,borderColor:'#D1D5DB',borderRadius:8,minHeight:48,padding:12,color:'#111827',marginVertical:8},
  button:{backgroundColor:'#4F46E5',padding:14,borderRadius:8,minHeight:48},buttonText:{color:'#FFFFFF',fontWeight:'600',textAlign:'center'},clear:{color:'#4F46E5',paddingVertical:16},
});
