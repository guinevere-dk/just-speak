import { NativeEventEmitter, NativeModules } from 'react-native';

type SpeechState = 'idle' | 'speaking' | 'error';
type SpeechStateEvent = { state: SpeechState; message?: string };

interface NativeQuestionSpeech {
  isAvailable(): Promise<boolean>;
  speak(text: string, locale: string): Promise<void>;
  stop(): Promise<void>;
}

export interface QuestionSpeechController {
  isAvailable(): Promise<boolean>;
  speakQuestion(text: string): Promise<void>;
  stopQuestionSpeech(): Promise<void>;
  addStateListener(listener: (event: SpeechStateEvent) => void): { remove(): void };
}

const nativeQuestionSpeech = NativeModules?.QuestionSpeech as NativeQuestionSpeech | undefined;

class NativeQuestionSpeechService implements QuestionSpeechController {
  async isAvailable(): Promise<boolean> {
    if (!nativeQuestionSpeech) return false;
    try {
      return await nativeQuestionSpeech.isAvailable();
    } catch {
      return false;
    }
  }

  async speakQuestion(text: string): Promise<void> {
    if (!nativeQuestionSpeech) throw new Error('LOCAL_ENGLISH_VOICE_UNAVAILABLE');
    await nativeQuestionSpeech.stop();
    await nativeQuestionSpeech.speak(text, 'en-US');
  }

  async stopQuestionSpeech(): Promise<void> {
    if (!nativeQuestionSpeech) return;
    try {
      await nativeQuestionSpeech.stop();
    } catch {
      // Cleanup is best-effort and must never block navigation or recording.
    }
  }

  addStateListener(listener: (event: SpeechStateEvent) => void): { remove(): void } {
    if (!nativeQuestionSpeech) return { remove: () => undefined };
    const emitter = new NativeEventEmitter(NativeModules.QuestionSpeech);
    return emitter.addListener('QuestionSpeechState', listener);
  }
}

export const QuestionSpeechService: QuestionSpeechController = new NativeQuestionSpeechService();
