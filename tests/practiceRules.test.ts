import {
  computePracticeSummary,
  makeReadingIdempotencyKey,
  makeSpeakingIdempotencyKey,
  validateRoundNumber,
  validateSessionTarget,
  validateStoryPayload,
} from '../src/domain/practiceRules';

describe('Domain Rules & Invariants', () => {
  test('T01: Initial story without attempts has 0 practice count', () => {
    const summary = computePracticeSummary([]);
    expect(summary.total_practice_count).toBe(0);
    expect(summary.reading_count).toBe(0);
    expect(summary.speaking_count).toBe(0);
    expect(summary.last_practice_date).toBeNull();
  });

  test('T03: 10 reading rounds + 1 speaking round equals 11 total practice count', () => {
    const attempts = [
      { round_number: 1, completed_at: '2026-09-18T10:00:00Z', session_type: 'reading' as const },
      { round_number: 2, completed_at: '2026-09-18T10:01:00Z', session_type: 'reading' as const },
      { round_number: 3, completed_at: '2026-09-18T10:02:00Z', session_type: 'reading' as const },
      { round_number: 4, completed_at: '2026-09-18T10:03:00Z', session_type: 'reading' as const },
      { round_number: 5, completed_at: '2026-09-18T10:04:00Z', session_type: 'reading' as const },
      { round_number: 6, completed_at: '2026-09-18T10:05:00Z', session_type: 'reading' as const },
      { round_number: 7, completed_at: '2026-09-18T10:06:00Z', session_type: 'reading' as const },
      { round_number: 8, completed_at: '2026-09-18T10:07:00Z', session_type: 'reading' as const },
      { round_number: 9, completed_at: '2026-09-18T10:08:00Z', session_type: 'reading' as const },
      { round_number: 10, completed_at: '2026-09-18T10:09:00Z', session_type: 'reading' as const },
      { round_number: 1, completed_at: '2026-09-18T10:15:00Z', session_type: 'speaking' as const },
    ];

    const summary = computePracticeSummary(attempts);
    expect(summary.total_practice_count).toBe(11);
    expect(summary.reading_count).toBe(10);
    expect(summary.speaking_count).toBe(1);
    expect(summary.last_practice_date).toBe('2026-09-18T10:15:00Z');
  });

  test('Session target validation enforces 10 for reading and 1 for speaking', () => {
    expect(validateSessionTarget('reading', 10)).toBe(true);
    expect(validateSessionTarget('reading', 5)).toBe(false);
    expect(validateSessionTarget('speaking', 1)).toBe(true);
    expect(validateSessionTarget('speaking', 2)).toBe(false);
  });

  test('Round number validation enforces 1..10 for reading and 1 for speaking', () => {
    expect(validateRoundNumber('reading', 1)).toBe(true);
    expect(validateRoundNumber('reading', 10)).toBe(true);
    expect(validateRoundNumber('reading', 0)).toBe(false);
    expect(validateRoundNumber('reading', 11)).toBe(false);

    expect(validateRoundNumber('speaking', 1)).toBe(true);
    expect(validateRoundNumber('speaking', 2)).toBe(false);
  });

  test('Idempotency keys are deterministic and distinguishable', () => {
    const k1 = makeReadingIdempotencyKey('sess_1', 4);
    const k2 = makeReadingIdempotencyKey('sess_1', 4);
    const k3 = makeReadingIdempotencyKey('sess_1', 5);
    expect(k1).toBe(k2);
    expect(k1).not.toBe(k3);
    expect(k1).toBe('read:sess_1:round:4');

    const spk = makeSpeakingIdempotencyKey('note_10', 'av_2', 'act_1');
    expect(spk).toBe('speak:note_10:av_2:act_1');
  });

  test('Script source type transitions preserve fixture provenance until script is edited', () => {
    const { resolveScriptSourceType } = require('../src/domain/practiceRules');
    const fixtureScript = 'Hello this is fixture script';

    // When fixture is loaded and unedited -> development_fixture
    expect(resolveScriptSourceType(true, fixtureScript, fixtureScript)).toBe('development_fixture');

    // When fixture was loaded but script was edited -> user_written
    expect(resolveScriptSourceType(true, fixtureScript, 'Hello this is edited script')).toBe('user_written');

    // When user reverts text back to fixture exact text -> development_fixture
    expect(resolveScriptSourceType(true, fixtureScript, fixtureScript)).toBe('development_fixture');

    // When fixture was never loaded -> user_written
    expect(resolveScriptSourceType(false, null, 'Custom text')).toBe('user_written');
  });

  test('InitialStory payload validation enforces data integrity', () => {
    expect(validateStoryPayload('text', 'My story', null).valid).toBe(true);
    expect(validateStoryPayload('text', '', null).valid).toBe(false);
    expect(validateStoryPayload('text', 'My story', 'aud_1').valid).toBe(false);

    expect(validateStoryPayload('audio', null, 'aud_1').valid).toBe(true);
    expect(validateStoryPayload('audio', null, null).valid).toBe(false);

    expect(validateStoryPayload('both', 'Story', 'aud_1').valid).toBe(true);
    expect(validateStoryPayload('both', null, 'aud_1').valid).toBe(false);
    expect(validateStoryPayload('both', 'Story', null).valid).toBe(false);
  });
});