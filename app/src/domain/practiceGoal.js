"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PRACTICE_CLASSES = void 0;
exports.practiceGoal = practiceGoal;
exports.isPracticeGoal = isPracticeGoal;
exports.goalClass = goalClass;
exports.recordingDuration = recordingDuration;
exports.estimateSpokenSentences = estimateSpokenSentences;
exports.practiceGoalPrompt = practiceGoalPrompt;
exports.PRACTICE_CLASSES = [
    { id: 1, name: '기초반', sentences: 6, title: '한 문장씩, 내 이야기부터', description: '짧은 사실을 한 문장씩.\n한국어가 섞여도 이어가요.', hint: '짧은 사실을 한 문장씩 말해봐요.' },
    { id: 2, name: '초급반', sentences: 8, title: '일상에 이유를 더해요', description: '일상을 설명하고 이유를 붙여요.\n막히는 단어는 쉬운 영어로 바꿔봐요.', hint: '일상과 간단한 이유를 말해봐요.' },
    { id: 3, name: '중급반', sentences: 10, title: '경험을 이야기로 연결해요', description: '구체적인 경험을\n시작부터 마무리까지 연결해요.', hint: '상황, 사건, 결과와 느낌을 연결해봐요.' },
    { id: 4, name: '고급반', sentences: 12, title: '자연스럽게, 나답게', description: '자연스러운 흐름과 유창한 톤으로\n이야기를 전해요.', hint: '반복을 줄이고 자연스럽게 이어가요.' },
];
function practiceGoal(classId) {
    const item = exports.PRACTICE_CLASSES.find(value => value.id === classId);
    if (!item)
        throw Error('PRACTICE_GOAL_INVALID');
    return { version: 1, classId, seconds: 90, sentences: item.sentences };
}
function isPracticeGoal(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value))
        return false;
    const goal = value;
    return goal.version === 1 && goal.seconds === 90 && exports.PRACTICE_CLASSES.some(item => item.id === goal.classId && item.sentences === goal.sentences)
        && Object.keys(goal).sort().join('|') === 'classId|seconds|sentences|version';
}
function goalClass(goal) { return exports.PRACTICE_CLASSES[goal.classId - 1]; }
function recordingDuration(ms) {
    if (!Number.isFinite(ms) || !ms || ms < 0)
        return null;
    const seconds = Math.floor(ms / 1000);
    return `${Math.floor(seconds / 60)}분 ${seconds % 60}초`;
}
/** Conservative transcript estimate; never an achievement score or an acoustic claim. */
function estimateSpokenSentences(text) {
    if (!text.trim() || /\[(?:inaudible|unintelligible)\]|알아들을 수 없/i.test(text))
        return null;
    const units = text.split(/(?<=[.!?。？！])\s*|\n+/).map(unit => unit.trim()).filter(Boolean);
    const seen = new Set();
    for (const unit of units) {
        const normalized = unit.toLowerCase().replace(/[^a-z가-힣0-9\s']/g, '').replace(/\s+/g, ' ').trim();
        const words = normalized.split(' ').filter(Boolean);
        if (words.length >= 2 && /[a-z]/.test(normalized) && !/^(um|uh|hmm|er|ah|okay|ok|yes|no)(\s+(um|uh|hmm|er|ah|okay|ok|yes|no))*$/.test(normalized))
            seen.add(normalized);
    }
    return seen.size || null;
}
function practiceGoalPrompt(goal) {
    if (!goal)
        return '';
    if (!isPracticeGoal(goal))
        throw Error('PRACTICE_GOAL_INVALID');
    const focus = [
        'Short, complete, simple factual sentences. Korean sentences in the source are allowed starting material; help express their meaning in easy English.',
        'Everyday communication with simple reasons. Replace occasional Korean words with easy English rather than advanced vocabulary.',
        'Concrete supported experiences, with a clear situation, event, outcome and feeling where the question calls for an experience.',
        'Natural spoken phrasing, varied connections, balanced detail and reduced repetition. Fluency is a practice intention, never an assessed acoustic result.',
    ][goal.classId - 1];
    return `Learner-selected practice goal: ${goalClass(goal).name}, around ${goal.sentences} meaningful sentences in a 90-second practice window. ${focus} Follow the actual question task; do not force a narrative on description, comparison or roleplay. Preserve the learner's facts. Never invent events or pad, repeat, split sentences mechanically, or insert Korean to meet a target. Fewer truthful sentences are preferable when source detail is limited. Coach concisely in Korean: only necessary high-impact corrections and ONE concrete next action. Do not repeat the goal, judge the learner's class, predict a grade, or claim acoustic fluency, pronunciation or intonation.`;
}
