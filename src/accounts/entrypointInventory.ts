import type { ScopedLearningRepository } from '../data/scopedLearningRepository';
type Target=keyof ScopedLearningRepository|'pure'|'blocked_admin'|'blocked_remote'|'session_lifecycle';
/** Every exported storage/service callable has an explicit disposition.
 * This is an integration audit, not permission to feed raw DB handles to UI.
 * blocked_* functions are intentionally absent from the account foundation.
 */
export const VAULT_ENTRYPOINT_INVENTORY:Record<string,Record<string,Target>>={
  'src/data/repository.ts':{
    getOrCreateLocalProfile:'getLocalProfile',getQuestionFamilies:'getQuestionFamilies',getQuestionVariantsByFamily:'getQuestionVariantsByFamily',
    getUserNoteByFamily:'getUserNoteByFamily',getNoteCurrentAnswer:'getNoteCurrentAnswer',getAnswerVersionsByNote:'getAnswerVersionsByNote',
    getInitialStoryByNote:'getInitialStoryByNote',getPracticeSummaryByNote:'getPracticeSummaryByNote',getNotePracticeAttempts:'getNotePracticeAttempts',
    getAllUserNotesWithSummary:'getAllUserNotesWithSummary',saveInitialStoryAndNote:'saveInitialStoryAndNote',createAnswerVersion:'createAnswerVersion',
    switchCurrentAnswerVersion:'switchCurrentAnswerVersion',getOrCreateReadingSession:'getOrCreateReadingSession',getSessionAttempts:'getSessionAttempts',
    getActiveReadingSession:'getActiveReadingSession',completeReadingRound:'completeReadingRound',completeSpeakingAttempt:'completeSpeakingAttempt',
    reconcileAudioAssets:'blocked_admin',getAudioAssetById:'getAudioAssetById',createAudioAsset:'blocked_admin',
    saveQuestionLearningRecord:'saveQuestionLearningRecord',getLatestLearningRecordByNote:'getLatestLearningRecordByNote',
    getLearningRecordForNote:'getLearningRecordForNote',getLearningRecordsByNote:'getLearningRecordsByNote',getLearningRecordById:'getLearningRecordById',
    savePracticeAttemptAnalysis:'savePracticeAttemptAnalysis',getPracticeAttemptAnalysis:'getPracticeAttemptAnalysis',
    getPracticeAttemptAnalysesForNote:'getPracticeAttemptAnalysesForNote',updatePracticeAttemptAnalysisStatus:'updatePracticeAttemptAnalysisStatus',
  },
  'src/data/answerLearning.ts':{
    topicLabel:'pure',getAnswerItems:'getAnswerItems',filterAnswers:'pure',registerAnswerScript:'registerAnswerScript',
    getSelectedAnswerScript:'getSelectedAnswerScript',getDefaultPracticeScript:'getDefaultPracticeScript',selectAnswerScript:'selectAnswerScript',
    addAnswerScript:'addAnswerScript',getAnswerAttempts:'getAnswerAttempts',saveAnswerPractice:'saveAnswerPractice',
    getLearningExpressions:'pure',structuredExpressions:'pure',collectVocabulary:'pure',
    getReadingProgress:'getReadingProgress',getAnswerTaskContext:'getAnswerTaskContext',discardUncoachedAnswerRecord:'discardUncoachedRecord',
  },
  'src/data/localSpokenAnswer.ts':{persistLocalSpokenAnswer:'blocked_admin'},
  'src/data/practiceGoals.ts':{getPracticeGoal:'getPracticeGoal',setPracticeClass:'setPracticeClass',getAudioPracticeGoal:'getAudioPracticeGoal',getAnswerPracticeGoal:'getAnswerPracticeGoal',getRecentClassPerformance:'getRecentClassPerformance',readGoalSnapshot:'blocked_admin',saveGoalSnapshot:'blocked_admin'},
  'src/data/vocabularyStudy.ts':{getVocabularyProgress:'getVocabularyProgress',saveVocabularyRating:'saveVocabularyRating',
    emptyVocabularyProgress:'pure',newVocabularyExposureId:'pure',pickVocabularyCard:'pure',shuffleVocabulary:'pure'},
  'src/data/guideVocabulary.ts':{getSavedGuideExpressionIds:'getSavedGuideExpressionIds',toggleSavedGuideExpression:'toggleSavedGuideExpression',getSavedGuideVocabularyItems:'getSavedGuideVocabularyItems'},
  'src/data/noteIndicators.ts':{getUnreadCoachedRecordIds:'getUnreadCoachedRecordIds',markAnswerUnread:'markAnswerUnread',markAnswerSeen:'markAnswerSeen'},
  'src/data/dailyStudy.ts':{getExamTargetDate:'getExamTargetDate',setExamTargetDate:'setExamTargetDate',getDailyStudyActivityTimestamps:'getDailyStudyActivityTimestamps',getDailyStudySummary:'getDailyStudySummary'},
  'src/data/mockExams.ts':{createMockExamSession:'createMockExamSession',getActiveMockExamSession:'getActiveMockExamSession',listMockExamSessions:'listMockExamSessions',getMockExamSessionDetail:'getMockExamSessionDetail',updateMockExamProgress:'updateMockExamProgress',updateMockExamItem:'updateMockExamItem',ensureMockExamAssessmentColumns:'blocked_admin'},
  'src/data/topicPreferences.ts':{saveTopicPreferences:'saveTopicPreferences',loadTopicPreferences:'loadTopicPreferences'},
  'src/data/questionDiscovery.ts':{getSubmittedQuestions:'getSubmittedQuestions'},
  'src/services/feedbackRevealService.ts':{
    resolveFeedbackRevealPhase:'pure',startFeedbackReveal:'startFeedbackReveal',getFeedbackRevealState:'getFeedbackRevealState',
    getPendingFeedbackRevealAnswer:'getPendingFeedbackRevealAnswer',getFeedbackRevealAnswerData:'getFeedbackRevealAnswerData',
    saveFeedbackRevealProgress:'saveFeedbackRevealProgress',completeFeedbackReveal:'completeFeedbackReveal',
  },
  'src/services/qualitySignalService.ts':{
    getQualityConsent:'getQualityConsent',setQualityConsent:'setQualityConsent',dismissQualityConsentPrompt:'setQualityConsent',
    getQualitySignal:'getQualitySignal',uploadQualityCaseIfConsented:'prepareQualityCase',saveQualitySignal:'saveQualitySignal',
    reportQualityPractice:'getPracticeReportingData',deleteRemoteQualityCase:'blocked_remote',isRealAiResult:'pure',
  },
  'src/services/betaParticipationService.ts':{
    notifyBetaChange:'session_lifecycle',onBetaChange:'session_lifecycle',getBetaParticipation:'blocked_remote',acceptBetaParticipation:'blocked_remote',
    ensureBetaParticipation:'blocked_remote',withdrawBetaParticipation:'blocked_remote',completeBetaAnswer:'acknowledgeBetaCompletion',
    syncBetaCompletions:'getPendingBetaCompletions',sendBetaSignal:'blocked_remote',getBetaVote:'blocked_remote',reportBetaPractice:'getPracticeReportingData',
  },
  'src/services/recallAnalysisService.ts':{getRecallAnalysisContext:'getRecallAnalysisContext',executeRecallAnalysisPipeline:'blocked_remote'},
  'src/services/learningPipelineService.ts':{executeLearningPipeline:'executeNewAnswer'},
};
