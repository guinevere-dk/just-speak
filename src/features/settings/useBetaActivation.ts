import { useEffect } from 'react';
import { Alert, Linking } from 'react-native';
import { parseActivationReference } from '../../config/betaActivation';
import { activateBetaLink } from '../../services/betaActivationService';
import { findGatewayError } from '../../ai/contracts/gatewayError';

export function useBetaActivation() {
  useEffect(() => {
    let busy = false, mounted = true;
    const handled = new Set<string>();
    const accept = async (url: string | null) => {
      if (!url || busy || handled.has(url) || !parseActivationReference(url)) return;
      busy = true; handled.add(url);
      try { await activateBetaLink(url); if (mounted) Alert.alert('베타 이용 준비가 됐어요', '이제 질문에 답해 보세요.'); }
      catch (e) { if (mounted) Alert.alert('베타 이용 권한을 확인할 수 없어요', findGatewayError(e)?.message || '초대 담당자에게 새 링크를 요청해 주세요.'); }
      finally { busy = false; }
    };
    void Linking.getInitialURL().then(accept).catch(() => {});
    const listener = Linking.addEventListener('url', event => { void accept(event.url); });
    return () => { mounted = false; handled.clear(); listener.remove(); };
  }, []);
}
