import { QuestionFamily, QuestionVariant } from '../../domain/types';
import { QuestionSpeechController } from '../../services/questionSpeechService';

export async function playOrStopCurrentQuestion(
  speech: QuestionSpeechController,
  prompt: string,
  speaking: boolean,
): Promise<'speaking' | 'idle'> {
  if (speaking) {
    await speech.stopQuestionSpeech();
    return 'idle';
  }
  await speech.speakQuestion(prompt);
  return 'speaking';
}

export async function stopSpeechThenChangeQuestion(
  speech: QuestionSpeechController,
  change: () => void,
): Promise<void> {
  await speech.stopQuestionSpeech();
  change();
}

export async function stopSpeechThenStartSpeaking(
  speech: QuestionSpeechController,
  family: QuestionFamily,
  variant: QuestionVariant,
  start: (family: QuestionFamily, variant: QuestionVariant) => void | Promise<void>,
): Promise<void> {
  await speech.stopQuestionSpeech();
  await start(family, variant);
}

export async function stopSpeechForHomeExit(speech: QuestionSpeechController): Promise<void> {
  await speech.stopQuestionSpeech();
}
