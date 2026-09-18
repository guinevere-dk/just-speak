import { AnswerSourceType, PracticeSummary, SessionType, StoryInputType } from './types';

export function makeReadingIdempotencyKey(sessionId: string, roundNumber: number): string {
  return `read:${sessionId}:round:${roundNumber}`;
}

export function makeSpeakingIdempotencyKey(noteId: string, answerVersionId: string, clientActionId: string): string {
  return `speak:${noteId}:${answerVersionId}:${clientActionId}`;
}

export function resolveScriptSourceType(
  isFixtureLoaded: boolean,
  originalFixtureScript: string | null,
  currentScript: string
): AnswerSourceType {
  if (isFixtureLoaded && originalFixtureScript !== null && currentScript === originalFixtureScript) {
    return 'development_fixture';
  }
  return 'user_written';
}

export function validateSessionTarget(type: SessionType, targetCount: number): boolean {
  if (type === 'reading') {
    return targetCount === 10;
  }
  if (type === 'speaking') {
    return targetCount === 1;
  }
  return false;
}

export function validateRoundNumber(type: SessionType, roundNumber: number): boolean {
  if (type === 'reading') {
    return roundNumber >= 1 && roundNumber <= 10;
  }
  if (type === 'speaking') {
    return roundNumber === 1;
  }
  return false;
}

export function validateStoryPayload(
  inputType: StoryInputType,
  storyText: string | null | undefined,
  audioAssetId: string | null | undefined
): { valid: boolean; reason?: string } {
  const hasText = typeof storyText === 'string' && storyText.trim().length > 0;
  const hasAudio = typeof audioAssetId === 'string' && audioAssetId.trim().length > 0;

  if (inputType === 'text') {
    if (!hasText) return { valid: false, reason: 'Text input requires non-empty storyText.' };
    if (hasAudio) return { valid: false, reason: 'Text-only input cannot have audioAssetId.' };
    return { valid: true };
  }

  if (inputType === 'audio') {
    if (!hasAudio) return { valid: false, reason: 'Audio input requires audioAssetId.' };
    return { valid: true };
  }

  if (inputType === 'both') {
    if (!hasText || !hasAudio) return { valid: false, reason: 'Both input requires both storyText and audioAssetId.' };
    return { valid: true };
  }

  return { valid: false, reason: 'Unknown input type.' };
}

export function computePracticeSummary(
  attempts: Array<{ round_number: number; completed_at: string; session_type?: SessionType }>
): PracticeSummary {
  let readingCount = 0;
  let speakingCount = 0;
  let latestDate: string | null = null;

  for (const att of attempts) {
    if (att.session_type === 'speaking') {
      speakingCount += 1;
    } else {
      readingCount += 1;
    }

    if (!latestDate || att.completed_at > latestDate) {
      latestDate = att.completed_at;
    }
  }

  return {
    total_practice_count: readingCount + speakingCount,
    reading_count: readingCount,
    speaking_count: speakingCount,
    last_practice_date: latestDate,
  };
}