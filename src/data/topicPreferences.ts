import { getVaultLearning, getScopedRecording } from '../accounts/learningAccess';
import { IDatabase } from './databaseInterface';
import { QUESTION_CATALOG } from './questions';
import { ALL_TOPIC_PREFERENCES, normalizeTopicPreferences, TopicPreferences } from '../domain/topicPreferences';
import { loadSurvey } from './opicSurvey';
import { surveyPreferences } from '../domain/opicSurvey';

interface StoredTopicPreference {
  mode: string;
  selected_topic_ids_json: string;
}

export async function saveTopicPreferences(db: IDatabase, userId: string, preference: TopicPreferences): Promise<TopicPreferences> {
  const scoped=getVaultLearning(db,userId);if(scoped)return scoped.saveTopicPreferences(preference);

  const normalized = normalizeTopicPreferences(preference, QUESTION_CATALOG.families);
  await db.runAsync(`INSERT INTO topic_preferences (user_id, mode, selected_topic_ids_json)
    VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET mode = excluded.mode, selected_topic_ids_json = excluded.selected_topic_ids_json;`,
  [userId, normalized.mode, JSON.stringify(normalized.selectedTopicIds)]);
  return normalized;
}

export async function loadTopicPreferences(db: IDatabase, userId: string): Promise<TopicPreferences> {
  const scoped=getVaultLearning(db,userId);if(scoped)return scoped.loadTopicPreferences();

  const survey = await loadSurvey(db, userId);
  if (survey.applied) return surveyPreferences(survey.applied);

  const row = await db.getFirstAsync<StoredTopicPreference>(
    'SELECT mode, selected_topic_ids_json FROM topic_preferences WHERE user_id = ?;', [userId]);
  if (!row) return ALL_TOPIC_PREFERENCES;
  let ids: string[] = [];
  try {
    const parsed: unknown = JSON.parse(row.selected_topic_ids_json);
    if (Array.isArray(parsed)) ids = parsed.filter((value): value is string => typeof value === 'string');
  } catch { /* A damaged row safely falls back to ALL_TOPICS below. */ }
  const normalized = normalizeTopicPreferences({ mode: row.mode, selectedTopicIds: ids }, QUESTION_CATALOG.families);
  if (row.mode !== normalized.mode || row.selected_topic_ids_json !== JSON.stringify(normalized.selectedTopicIds)) {
    await saveTopicPreferences(db, userId, normalized);
  }
  return normalized;
}
