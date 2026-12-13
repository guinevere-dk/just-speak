import { AnswerItem, AnswerSort, filterAnswers, topicLabel } from './answerLearning';
import type { SubmissionSummary } from '../services/submissionJournal';

export interface LegacyFamilyNote {
  id: string;
  family_id: string;
  topic: string;
  title_ko: string;
  updated_at: string;
}

export interface AnswerFamilyGroup {
  familyId: string;
  noteId: string;
  topic: string;
  titleKo: string;
  answers: AnswerItem[];
  pendingSubmissions?: SubmissionSummary[];
  readingCount: number;
  speakingCount: number;
  latestAt: string;
}

/** Family is the browsing unit; every submitted answer and its exact Variant remain separate. */
export function groupAnswerFamilies(items: readonly AnswerItem[], legacy: readonly LegacyFamilyNote[] = []): AnswerFamilyGroup[] {
  const groups = new Map<string, AnswerFamilyGroup>();
  for (const item of items) {
    let group = groups.get(item.family_id);
    if (!group) {
      group = { familyId: item.family_id, noteId: item.note_id, topic: item.topic, titleKo: item.title_ko,
        answers: [], readingCount: 0, speakingCount: 0, latestAt: item.created_at };
      groups.set(item.family_id, group);
    }
    group.answers.push(item);
    group.readingCount += item.reading_count;
    group.speakingCount += item.speaking_count;
    if (item.created_at > group.latestAt) group.latestAt = item.created_at;
  }
  for (const note of legacy) if (!groups.has(note.family_id)) {
    groups.set(note.family_id, { familyId: note.family_id, noteId: note.id, topic: note.topic,
      titleKo: note.title_ko, answers: [], readingCount: 0, speakingCount: 0, latestAt: note.updated_at });
  }
  for (const group of groups.values()) group.answers.sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
  return [...groups.values()];
}

/** Merge standalone pending/failed submissions into AnswerFamilyGroups, deduplicating by sourceRecordId. */
export function mergePendingSubmissions(groups: readonly AnswerFamilyGroup[], submissions: readonly SubmissionSummary[]): AnswerFamilyGroup[] {
  const existingRecordIds = new Set<string>();
  const cloned: AnswerFamilyGroup[] = groups.map(group => {
    for (const answer of group.answers) existingRecordIds.add(answer.id);
    return { ...group, answers: [...group.answers], pendingSubmissions: group.pendingSubmissions ? [...group.pendingSubmissions] : [] };
  });
  const byFamily = new Map<string, AnswerFamilyGroup>(cloned.map(g => [g.familyId, g]));
  for (const sub of submissions) {
    if (sub.sourceRecordId && existingRecordIds.has(sub.sourceRecordId)) continue;
    const key = sub.familyId ?? sub.jobId;
    const existing = sub.familyId ? byFamily.get(sub.familyId) : undefined;
    if (existing) {
      existing.pendingSubmissions!.push(sub);
      if (sub.createdAt > existing.latestAt) existing.latestAt = sub.createdAt;
    } else {
      const created: AnswerFamilyGroup = {
        familyId: key,
        noteId: '',
        topic: sub.topicId ?? 'other',
        titleKo: sub.topic,
        answers: [],
        pendingSubmissions: [sub],
        readingCount: 0,
        speakingCount: 0,
        latestAt: sub.createdAt,
      };
      byFamily.set(key, created);
      cloned.push(created);
    }
  }
  return cloned;
}

export function browseAnswerFamilies(groups: readonly AnswerFamilyGroup[], query: string, topic: string | null, sort: AnswerSort): AnswerFamilyGroup[] {
  const needle = query.trim().toLocaleLowerCase();
  return groups.filter(group => (!topic || group.topic === topic) && (!needle ||
    [group.titleKo, topicLabel(group.topic)].some(text => text.toLocaleLowerCase().includes(needle)) ||
    group.pendingSubmissions?.some(sub => sub.question.toLocaleLowerCase().includes(needle)) ||
    filterAnswers(group.answers, needle, null, 'recent').length > 0)).sort((a, b) => {
    const count = a.readingCount + a.speakingCount - b.readingCount - b.speakingCount;
    return (sort === 'least' ? count : sort === 'most' ? -count : 0) ||
      b.latestAt.localeCompare(a.latestAt) || a.familyId.localeCompare(b.familyId);
  });
}

export function topicSummaries(groups: readonly AnswerFamilyGroup[]) {
  const summaries = new Map<string, { topic: string; answerCount: number; readingCount: number; speakingCount: number; latestAt: string }>();
  for (const group of groups) {
    const summary = summaries.get(group.topic) || { topic: group.topic, answerCount: 0, readingCount: 0, speakingCount: 0, latestAt: group.latestAt };
    summary.answerCount += group.answers.length + (group.pendingSubmissions?.length ?? 0);
    summary.readingCount += group.readingCount;
    summary.speakingCount += group.speakingCount;
    if (group.latestAt > summary.latestAt) summary.latestAt = group.latestAt;
    summaries.set(group.topic, summary);
  }
  return [...summaries.values()].sort((a, b) => b.latestAt.localeCompare(a.latestAt) || a.topic.localeCompare(b.topic));
}

/** Select the newest exact answer hit; retain all sibling answers as navigation context. */
export function answerFamilySelection(group:AnswerFamilyGroup,query:string){
 const hit=query.trim()?filterAnswers(group.answers,query,null,'recent')[0]:undefined;
 return {noteId:hit?.note_id??group.noteId,recordId:hit?.id??group.answers[0]?.id??null,contextIds:group.answers.map(a=>a.id)};
}
