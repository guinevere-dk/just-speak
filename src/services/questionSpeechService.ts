import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import { getVerorySpeech, VerorySpeechNative } from '../../modules/verory-ios-native/src';
import { getSpeechRate, SpeechRatePreset, toNativeTtsSpeechRate } from './speechRatePreference';

type SpeechState = 'idle' | 'speaking' | 'error';
type SpeechStateEvent = { state: SpeechState; message?: string };

interface NativeQuestionSpeech {
  isAvailable(): Promise<boolean>;
  speak(text: string, locale: string): Promise<void>;
  speakWithRate?(text: string, locale: string, rate: number): Promise<void>;
  stop(): Promise<void>;
}

export interface QuestionSpeechController {
  isAvailable(): Promise<boolean>;
  speakQuestion(text: string, options?: { rate?: SpeechRatePreset }): Promise<void>;
  stopQuestionSpeech(): Promise<void>;
  addStateListener(listener: (event: SpeechStateEvent) => void): { remove(): void };
}

function resolveSpeechBridge(): { android?: NativeQuestionSpeech; ios?: VerorySpeechNative } {
  if (Platform?.OS === 'ios') {
    const ios = getVerorySpeech();
    return ios ? { ios } : {};
  }
  return { android: NativeModules?.QuestionSpeech as NativeQuestionSpeech | undefined };
}

class NativeQuestionSpeechService implements QuestionSpeechController {
  private generation = 0;
  private getBridge(): NativeQuestionSpeech | undefined {
    const { ios, android } = resolveSpeechBridge();
    return ios ?? android;
  }

  async isAvailable(): Promise<boolean> {
    const nativeQuestionSpeech = this.getBridge();
    if (!nativeQuestionSpeech) return false;
    try {
      return await nativeQuestionSpeech.isAvailable();
    } catch {
      return false;
    }
  }

  async speakQuestion(text: string, options?: { rate?: SpeechRatePreset }): Promise<void> {
    const nativeQuestionSpeech = this.getBridge();
    if (!nativeQuestionSpeech) throw new Error('LOCAL_ENGLISH_VOICE_UNAVAILABLE');
    const generation = ++this.generation;
    await nativeQuestionSpeech.stop();
    if (generation !== this.generation) return;
    // Native stop invalidates requests waiting for engine readiness; it must do so before recording starts.
    if (typeof nativeQuestionSpeech.speakWithRate === 'function') {
      const preset = options?.rate ?? getSpeechRate();
      const nativeRate = toNativeTtsSpeechRate(preset);
      await nativeQuestionSpeech.speakWithRate(text, 'en-US', nativeRate);
      return;
    }
    await nativeQuestionSpeech.speak(text, 'en-US');
  }

  async stopQuestionSpeech(): Promise<void> {
    this.generation++;
    const nativeQuestionSpeech = this.getBridge();
    if (!nativeQuestionSpeech) return;
    try {
      await nativeQuestionSpeech.stop();
    } catch {
      // Cleanup is best-effort and must never block navigation or recording.
    }
  }

  addStateListener(listener: (event: SpeechStateEvent) => void): { remove(): void } {
    const { ios, android } = resolveSpeechBridge();
    if (ios) {
      return ios.addListener('QuestionSpeechState', listener);
    }
    if (!android) return { remove: () => undefined };
    const emitter = new NativeEventEmitter(NativeModules.QuestionSpeech);
    return emitter.addListener('QuestionSpeechState', listener);
  }
}

export const QuestionSpeechService: QuestionSpeechController = new NativeQuestionSpeechService();
