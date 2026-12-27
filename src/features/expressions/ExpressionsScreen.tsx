import React, { useEffect, useRef, useState } from 'react';
import { AppState, FlatList, Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { collectVocabulary, getAnswerItems, topicLabel, VocabularyItem, VocabularySource } from '../../data/answerLearning';
import { getSavedGuideVocabularyItems } from '../../data/guideVocabulary';
import { IDatabase } from '../../data/databaseInterface';
import { createEphemeralShadowingRecorder, EphemeralShadowingController, ShadowingState } from '../../services/ephemeralShadowingRecorder';
import { QuestionSpeechService } from '../../services/questionSpeechService';
import { ActionButton, Icon, ModalSafeAreaProvider, SafeWindow, Screen, ui } from '../../ui/primitives';
import { getVocabularyProgress, newVocabularyExposureId, pickVocabularyCard, saveVocabularyRating, shuffleVocabulary, VocabularyProgressMap, VocabularyRating } from '../../data/vocabularyStudy';
import { VocabularyCard, VocabularyCounts, VocabularyDirection } from './VocabularyCard';
import { colors, layoutForWindow, radius, space, type } from '../../ui/theme';

const IDLE_SHADOW_STATE: ShadowingState = { phase: 'idle', elapsedSec: 0, hasRecording: false, error: null };

export function VocabularyRow({ item, topic, expanded = false, onToggle, onOpenSource, progressNode, footerAction, speaking = false, shadowState = null, onSpeak, onShadowRecord, onShadowPlay }: {
  item: VocabularyItem; topic: string; expanded?: boolean; onToggle?: () => void;
  onOpenSource?: (source: VocabularySource) => void;
  progressNode?: React.ReactNode; footerAction?: React.ReactNode;
  speaking?: boolean; shadowState?: ShadowingState | null;
  onSpeak?: () => void; onShadowRecord?: () => void; onShadowPlay?: () => void;
}) {
  const sources = item.sources.filter(s => topic === 'all' || s.topic === topic);
  const example = sources.find(s => s.example)?.example;
  const isRecording = shadowState?.phase === 'recording';
  const isPlaying = shadowState?.phase === 'playing';
  const hasRecording = Boolean(shadowState?.hasRecording && !isRecording);
  return <View style={styles.vocabCard}>
    <Pressable accessibilityRole="button" accessibilityLabel={item.expression + (expanded ? ' 접기' : ' 자세히 보기')}
      accessibilityState={{ expanded }} onPress={onToggle} testID="vocabulary-expand"
      style={({ pressed }) => [styles.itemToggle, pressed && styles.itemPressed]}>
      <View style={{flex:1,minWidth:0,gap:3}}>
        <Text style={styles.expressionTitle} numberOfLines={expanded ? undefined : 2}>{item.expression}</Text>
        <Text style={styles.meaningLine} numberOfLines={expanded ? undefined : 1}>{item.meaning}</Text>
        {!expanded && example ? <Text style={styles.exampleText} numberOfLines={1}>"{example}"</Text> : null}
        {progressNode ? <View style={styles.rowProgress}>{progressNode}</View> : null}
      </View>
      <Icon name={expanded?'chevron-up':'chevron-down'} size={18} color={colors.muted}/>
    </Pressable>
    {onSpeak || onShadowRecord ? (
      <View style={styles.rowAudioBar}>
        {onSpeak ? (
          <TouchableOpacity
            testID={`vocabulary-row-speak-${item.key}`}
            accessibilityRole="button"
            accessibilityLabel={speaking ? `${item.expression} 듣기 중지` : `${item.expression} 듣기`}
            hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
            onPress={onSpeak}
            style={[styles.rowAudioChip, speaking && styles.rowAudioChipSpeaking]}
          >
            <Icon name={speaking ? 'volume-x' : 'volume-2'} size={14} color={speaking ? colors.surface : colors.ink} />
            <Text numberOfLines={1} style={[styles.rowAudioChipText, speaking && styles.rowAudioChipTextActive]}>
              {speaking ? '중지' : '듣기'}
            </Text>
          </TouchableOpacity>
        ) : null}
        {onShadowRecord ? (
          <TouchableOpacity
            testID={`vocabulary-row-shadow-${item.key}`}
            accessibilityRole="button"
            accessibilityLabel={isRecording ? `${item.expression} 따라 말하기 정지` : hasRecording ? `${item.expression} 다시 따라 말하기` : `${item.expression} 따라 말하기`}
            hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
            onPress={onShadowRecord}
            style={[styles.rowAudioChip, isRecording && styles.rowAudioChipRecording]}
          >
            <Icon name={isRecording ? 'square' : 'mic'} size={13} color={isRecording ? colors.accentButton : colors.ink} />
            <Text numberOfLines={1} style={[styles.rowAudioChipText, isRecording && styles.rowAudioChipTextRecording]}>
              {isRecording
                ? `0:${(shadowState?.elapsedSec ?? 0).toString().padStart(2, '0')}`
                : hasRecording
                  ? '다시'
                  : '따라 말하기'}
            </Text>
          </TouchableOpacity>
        ) : null}
        {hasRecording && onShadowPlay ? (
          <TouchableOpacity
            testID={`vocabulary-row-shadow-play-${item.key}`}
            accessibilityRole="button"
            accessibilityLabel={isPlaying ? '내 발음 중지' : '내 발음 듣기'}
            hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
            onPress={onShadowPlay}
            style={[styles.rowAudioChip, isPlaying && styles.rowAudioChipSpeaking]}
          >
            <Icon name={isPlaying ? 'pause' : 'play'} size={13} color={isPlaying ? colors.surface : colors.ink} />
            <Text numberOfLines={1} style={[styles.rowAudioChipText, isPlaying && styles.rowAudioChipTextActive]}>
              {isPlaying ? '재생 중' : '내 발음'}
            </Text>
          </TouchableOpacity>
        ) : null}
        {shadowState?.error ? <Text testID={`vocabulary-row-shadow-error-${item.key}`} numberOfLines={1} style={styles.rowShadowError}>{shadowState.error}</Text> : null}
      </View>
    ) : null}
    {expanded ? <View style={styles.expandedBody}>
      {sources.map((source, index) => <View key={source.recordId + ':' + source.source_group + ':' + index} style={styles.expandedSource}>
        {source.example ? <Text style={styles.expandedExample}>"{source.example}"</Text> : <Text style={styles.exampleText}>저장된 예문이 없어요.</Text>}
        <Text style={styles.exampleText}>{topicLabel(source.topic)} · {source.date.slice(0, 10)}{source.mock ? ' · 예시 데이터' : ''}</Text>
        <Text style={styles.exampleText}>{source.question}</Text>
        {source.recordId.startsWith('guide:') ? <Text style={[ui.muted, { color: colors.ink }]}>벼락치기 가이드에서 담은 표현</Text> : onOpenSource ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="출처 답변 보기" style={styles.sourceLink} testID={'vocabulary-source-' + index} onPress={() => onOpenSource(source)}><Text style={[ui.muted,{color:colors.ink}]}>출처 답변</Text><Icon name="arrow-up-right" size={18}/></TouchableOpacity> : null}
      </View>)}
    </View> : null}
    {footerAction ? <View style={styles.cardFooter}>{footerAction}</View> : null}
  </View>;
}

export function ExpressionsScreen({ db, userId, active, refresh, onOpenSource, sourceError }: {
  db: IDatabase; userId: string; active: boolean; refresh: number;
  onOpenSource?: (source: VocabularySource) => void; sourceError?: string | null;
}) {
  const [items, setItems] = useState<VocabularyItem[]>([]), [search, setSearch] = useState(''), [topic, setTopic] = useState('all');
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [error, setError] = useState(false), [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<VocabularyProgressMap>({});
  const [mode, setMode] = useState<'list' | 'cards'>('list');
  const [searchOpen, setSearchOpen] = useState(false);
  const [availableHeight, setAvailableHeight] = useState(0), [optionsOpen, setOptionsOpen] = useState(false);
  const topicScroll = useRef<ScrollView>(null);
  const topicBounds = useRef<Record<string, { x: number; width: number }>>({});
  const topicViewport = useRef(0);
  const [direction, setDirection] = useState<VocabularyDirection>('english');
  const [mastered, setMastered] = useState(false), [cardKey, setCardKey] = useState<string | null>(null), [deal, setDeal] = useState(0);
  const [flippedCount, setFlippedCount] = useState(0);
  const [restoring, setRestoring] = useState<string | null>(null);
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const [activeShadowKey, setActiveShadowKey] = useState<string | null>(null);
  const [listShadowState, setListShadowState] = useState<ShadowingState>(IDLE_SHADOW_STATE);
  const listShadowRef = useRef<EphemeralShadowingController | null>(null);
  if (!listShadowRef.current) listShadowRef.current = createEphemeralShadowingRecorder();
  const listShadow = listShadowRef.current;
  const activeShadowKeyRef = useRef<string | null>(null);
  const alive = useRef(true);
  const requests = useRef(0), scope = useRef({ db, userId, active });
  const owner = useRef<{ db: IDatabase; userId: string } | null>({ db, userId });
  const exposure = useRef({ signature: '', id: '' });
  const pendingRestore = useRef<{ key: string; id: string } | null>(null);
  scope.current = { db, userId, active };
  const { width, height = 800, fontScale = 1 } = useWindowDimensions();
  const gutter = layoutForWindow(width).gutter;
  // Measure the screen below the shared header, rather than guessing from the device height.
  const compactCards = mode === 'cards' && !searchOpen && (availableHeight || Math.max(0, height - 180)) < 320 + 64 * fontScale;
  const closeOptions = () => { Keyboard.dismiss(); setOptionsOpen(false); };
  useEffect(() => { setOptionsOpen(false); }, [active, compactCards, db, userId]);

  const load = async () => {
    const request = ++requests.current;
    setLoading(true);
    try {
      const [answers, savedProgress, guideItems] = await Promise.all([getAnswerItems(db, userId), getVocabularyProgress(db, userId), getSavedGuideVocabularyItems(db, userId)]);
      if (request !== requests.current || scope.current.db !== db || scope.current.userId !== userId) return;
      owner.current = { db, userId };
      const merged = new Map<string, VocabularyItem>();
      for (const entry of [...collectVocabulary(answers), ...guideItems]) {
        const previous = merged.get(entry.key);
        if (previous) {
          for (const source of entry.sources) {
            if (!previous.sources.some(s => s.recordId === source.recordId && s.example === source.example)) previous.sources.push(source);
          }
        } else merged.set(entry.key, { ...entry, sources: [...entry.sources] });
      }
      setItems(shuffleVocabulary([...merged.values()]));
      setProgress(savedProgress);
      setError(false);
    } catch {
      if (request === requests.current) setError(true);
    } finally {
      if (request === requests.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (active) void load();
    return () => { requests.current++; };
  }, [db, userId, active, refresh]);
  const stopListAudio = () => {
    setSpeakingKey(null);
    activeShadowKeyRef.current = null;
    setActiveShadowKey(null);
    void QuestionSpeechService?.stopQuestionSpeech?.();
    void listShadow.clear();
  };

  useEffect(() => {
    alive.current = true;
    const speechSub = QuestionSpeechService?.addStateListener?.(event => {
      if (alive.current && event.state !== 'speaking') setSpeakingKey(null);
    });
    const shadowSub = listShadow.subscribe(() => {
      if (alive.current) setListShadowState(listShadow.snapshot());
    });
    const appStateSub = AppState?.addEventListener?.('change', nextState => {
      if (nextState !== 'active') {
        if (alive.current) {
          setSpeakingKey(null);
          setActiveShadowKey(null);
        }
        activeShadowKeyRef.current = null;
        void QuestionSpeechService?.stopQuestionSpeech?.();
        void listShadow.handleBackground();
      }
    });
    return () => {
      alive.current = false;
      speechSub?.remove?.();
      shadowSub();
      appStateSub?.remove?.();
      activeShadowKeyRef.current = null;
      void QuestionSpeechService?.stopQuestionSpeech?.();
      listShadow.dispose();
    };
  }, [listShadow]);

  useEffect(() => {
    if (!active || mode !== 'list') stopListAudio();
  }, [active, mode, listShadow]);

  useEffect(() => {
    setSearch(''); setTopic('all'); setExpandedKey(null); setMastered(false); setCardKey(null);
    setRestoring(null); pendingRestore.current = null;
    stopListAudio();
  }, [db, userId]);
  useEffect(() => {
    stopListAudio();
  }, [mastered]);
  useEffect(() => { if (!active) setCardKey(null); }, [active]);

  const query = search.trim().toLocaleLowerCase();
  const ownedItems = owner.current?.db === db && owner.current.userId === userId ? items : [];
  const matching = ownedItems.filter(item => {
    const sources=item.sources.filter(s=>topic==='all'||s.topic===topic);
    return sources.length>0&&(!query||[item.expression,item.meaning,...sources.flatMap(s=>[s.example,s.exampleKo??'',s.question,topicLabel(s.topic)])].some(text=>text.toLocaleLowerCase().includes(query)));
  });
  const learning = matching.filter(item => !progress[item.key]?.mastered);
  const filtered = mastered ? matching.filter(item => progress[item.key]?.mastered) : learning;
  const activeShadowVisible = !activeShadowKey || filtered.some(item => item.key === activeShadowKey);
  useEffect(() => {
    if (!activeShadowVisible) {
      activeShadowKeyRef.current = null;
      setActiveShadowKey(null);
      void listShadow.clear();
    }
  }, [activeShadowVisible, listShadow]);

  const handleListSpeak = (item: VocabularyItem) => {
    if (speakingKey === item.key) {
      setSpeakingKey(null);
      void QuestionSpeechService?.stopQuestionSpeech?.();
      return;
    }
    const phase = listShadow.snapshot().phase;
    if (phase === 'recording') void listShadow.cancelRecording();
    else if (phase === 'playing') listShadow.stopPlaybackOnly();
    setSpeakingKey(item.key);
    void QuestionSpeechService?.speakQuestion?.(item.expression)?.catch?.(() => {
      if (alive.current) setSpeakingKey(null);
    });
  };

  const handleListShadowRecord = (item: VocabularyItem) => {
    setSpeakingKey(null);
    void QuestionSpeechService?.stopQuestionSpeech?.();
    if (activeShadowKeyRef.current === item.key) {
      if (listShadow.snapshot().phase === 'recording') {
        void listShadow.stopRecordingAndPlay();
        return;
      }
      void listShadow.startRecording();
      return;
    }
    activeShadowKeyRef.current = item.key;
    setActiveShadowKey(item.key);
    void (async () => {
      await listShadow.clear();
      if (!alive.current || activeShadowKeyRef.current !== item.key) return;
      await listShadow.startRecording();
    })();
  };

  const handleListShadowPlay = (item: VocabularyItem) => {
    if (activeShadowKeyRef.current !== item.key) return;
    setSpeakingKey(null);
    void QuestionSpeechService?.stopQuestionSpeech?.();
    void listShadow.togglePlay();
  };
  const current = matching.find(item => item.key === cardKey) ?? learning[0] ?? null;
  const signature = JSON.stringify([userId, topic, query, direction, mode, current?.key, deal, active]);
  if (exposure.current.signature !== signature) exposure.current = { signature, id: newVocabularyExposureId() };
  const exposureId = exposure.current.id;
  const rate = async (rating: VocabularyRating) => {
    if (!current) return;
    const saved = await saveVocabularyRating(db, userId, current.key, exposureId, rating);
    if (scope.current.db !== db || scope.current.userId !== userId) throw Error('VOCABULARY_SCOPE_CHANGED');
    if (scope.current.active && exposure.current.id === exposureId) setCardKey(current.key);
    setProgress(saved);
    // Keep the assessed card until the page turn chooses its successor.
    ratedProgress.current = saved;
  };
  const ratedProgress = useRef(progress);
  const next = () => {
    setCardKey(pickVocabularyCard(matching, ratedProgress.current, current?.key)?.key ?? null);
    setDeal(value => value + 1);
  };
  const showMastered = () => { setMastered(true); setMode('list'); };
  const restore = async (item: VocabularyItem) => {
    if (restoring) return;
    if (!pendingRestore.current || pendingRestore.current.key !== item.key) pendingRestore.current = { key: item.key, id: newVocabularyExposureId() };
    const pending = pendingRestore.current;
    setRestoring(item.key);
    try {
      const saved = await saveVocabularyRating(db, userId, item.key, pending.id, 'restart');
      if (scope.current.db === db && scope.current.userId === userId) { setProgress(saved); setError(false); pendingRestore.current = null; }
    } catch { if (scope.current.db === db && scope.current.userId === userId) setError(true); }
    finally { if (scope.current.db === db && scope.current.userId === userId) setRestoring(null); }
  };

  const availableTopics = [...new Set(ownedItems.flatMap(item => item.sources.map(s => s.topic)))];
  const masteredCount = ownedItems.filter(item => progress[item.key]?.mastered).length;
  const currentPos = current ? Math.max(1, learning.findIndex(item => item.key === current.key) + 1) : 0;
  const cardProgressText = current && learning.length > 0 ? `${currentPos} / ${learning.length}` : undefined;

  const hasCard = mode === 'cards' && active && ownedItems.length > 0 && (matching.length > 0 || (!query && topic === 'all'));
  const searchBox = <View style={styles.searchBox}>
              <Icon name="search" size={18} color={colors.muted} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                accessibilityLabel="단어장 검색"
                placeholder="표현, 뜻, 예문 검색"
                placeholderTextColor={colors.muted}
                style={styles.searchInput}
              />
              {search ? (
                <TouchableOpacity onPress={() => setSearch('')} accessibilityRole="button" accessibilityLabel="검색어 지우기" style={ui.iconButton}>
                  <Icon name="x" size={18} color={colors.muted} />
                </TouchableOpacity>
              ) : null}
            </View>;
  const topicFilters = availableTopics.length > 0 ? (
              <ScrollView ref={topicScroll} horizontal onLayout={event => { topicViewport.current = event.nativeEvent.layout.width; }} showsHorizontalScrollIndicator={false} accessibilityLabel="표현 주제" testID="vocabulary-topic-scroll"
                contentContainerStyle={styles.topics} keyboardShouldPersistTaps="handled">
                {[
                  { value: 'all', label: '전체' },
                  ...availableTopics.map(id => ({ value: id, label: topicLabel(id) })),
                ].map(option => <TouchableOpacity key={option.value} accessibilityRole="tab" accessibilityLabel={option.label}
                  accessibilityState={{ selected: topic === option.value }}
                  onLayout={event => { topicBounds.current[option.value] = event.nativeEvent.layout; }}
                  onPress={() => {
                    setTopic(option.value); setCardKey(null);
                    const bounds = topicBounds.current[option.value];
                    if (bounds) topicScroll.current?.scrollTo({ x: Math.max(0, bounds.x - (topicViewport.current - bounds.width) / 2), animated: true });
                  }}
                  style={[styles.topicButton, topic === option.value && styles.topicSelected]}>
                  <Text style={[styles.topicText, topic === option.value && styles.topicSelectedText]}>{option.label}</Text>
                </TouchableOpacity>)}
              </ScrollView>
            ) : null;
  const directions = <View style={styles.directionRow}>
    {(['english','korean'] as const).map(value => <TouchableOpacity key={value} accessibilityRole="tab"
      accessibilityLabel={value === 'english' ? '영어 먼저' : '한글 먼저'} accessibilityState={{ selected: direction === value }}
      testID={'vocabulary-direction-' + value} style={[styles.directionButton, direction === value && styles.subSegmentSelected]}
      onPress={() => setDirection(value)}><Text style={[styles.subSegmentText, direction === value && styles.subSelectedText]}>
        {value === 'english' ? '영어 먼저' : '한글 먼저'}</Text></TouchableOpacity>)}
  </View>;
  const masteredLink = <TouchableOpacity accessibilityRole="button" accessibilityLabel={mastered ? '공부할 표현 보기' : '외운 표현 보기'}
    onPress={() => { closeOptions(); setMastered(value => !value); setMode('list'); }} style={styles.libraryLink} testID="vocabulary-mastered-toggle">
    <Text style={styles.libraryLinkText}>{mastered ? '공부할 표현' : `외운 표현 ${masteredCount}`}</Text><Icon name="chevron-right" size={14} />
  </TouchableOpacity>;
  const notices = <>
    {sourceError ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" testID="vocabulary-source-error" style={ui.body}>{sourceError}</Text> : null}
    {error ? <ActionButton label="단어장 다시 불러오기" onPress={() => void load()} /> : null}
  </>;
  const header = <View style={styles.header}>
            <View style={styles.titleRow}>
              <Text style={styles.title}>단어장</Text>
              <View style={styles.titleActions}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={searchOpen ? '단어장 검색 닫기' : '단어장 검색 열기'} testID="vocabulary-search-toggle"
                onPress={() => { if (searchOpen) Keyboard.dismiss(); setSearchOpen(value => !value); }} style={styles.searchToggle}>
                <Icon name="search" size={18} color={searchOpen || search ? colors.primary : colors.muted} />
              </TouchableOpacity>
              <View style={styles.segment}>
                {(['list','cards'] as const).map(value => <TouchableOpacity key={value} accessibilityRole="tab"
                  accessibilityState={{ selected: mode === value }} accessibilityLabel={value === 'list' ? '목록' : '단어카드'}
                  testID={'vocabulary-mode-' + value} onPress={() => { setMode(value); setSearchOpen(false); if (value === 'cards') { setMastered(false); setCardKey(null); } }}
                  style={[styles.segmentButton, mode === value && styles.segmentSelected]}>
                  <Text style={[styles.segmentText, mode === value && styles.selectedText]}>{value === 'list' ? '목록' : '카드'}</Text>
                </TouchableOpacity>)}
              </View>
              </View>
            </View>

    {topicFilters}
    {searchOpen || Boolean(search) ? searchBox : null}
    <View style={styles.libraryRow}>
      {mode === 'cards' ? directions : <Text style={styles.libraryText}>{mastered ? `외운 표현 ${filtered.length}개` : `공부할 표현 ${learning.length}개`}</Text>}
      {masteredLink}
    </View>
    {notices}
  </View>;
  const compactHeader = <View style={styles.compactHeader} testID="vocabulary-compact-header">
    <View style={styles.compactToolbar}>
      <TouchableOpacity testID="vocabulary-mode-list" accessibilityRole="button" accessibilityLabel="단어장 목록으로 돌아가기"
        onPress={() => setMode('list')} style={styles.compactIcon}><Icon name="list" size={22} /></TouchableOpacity>
      <TouchableOpacity testID="vocabulary-filter-toggle" accessibilityRole="button" accessibilityLabel="주제 및 카드 설정 열기"
        onPress={() => setOptionsOpen(true)} style={styles.compactTopic}>
        <Text numberOfLines={1} style={styles.compactTopicText}>{topic === 'all' ? '전체 주제' : topicLabel(topic)}</Text>
        {query ? <Icon name="search" size={16} /> : null}<Icon name="chevron-down" size={16} />
      </TouchableOpacity>
      <TouchableOpacity testID="vocabulary-options-toggle" accessibilityRole="button" accessibilityLabel={'카드 설정, ' + (direction === 'english' ? '영어 먼저' : '한글 먼저')}
        onPress={() => setOptionsOpen(true)} style={styles.compactIcon}><Icon name="sliders" size={22} /></TouchableOpacity>
    </View>
    {notices}
  </View>;
  const empty = (
          !loading && !error && (mode === 'list' || matching.length === 0) ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>
                {mastered ? '외운 표현이 아직 없어요.' : !ownedItems.length ? '저장된 표현이 아직 없어요.' : matching.length && !learning.length ? '모두 외웠어요.' : '검색 결과가 없어요.'}
              </Text>
              <Text style={styles.emptySubtitle}>
                {ownedItems.length
                  ? '다른 검색어나 주제를 선택해 보세요.'
                  : '답변에 나온 표현이 여기에 모여요.'}
              </Text>
            </View>
          ) : null
        );
  return <Screen onLayout={event => setAvailableHeight(Math.round(event.nativeEvent.layout.height))}>
    {mode === 'cards' ? <View style={[styles.cardScreen, { paddingHorizontal: gutter }]} testID="vocabulary-card-screen">
      {compactCards ? compactHeader : header}
      {hasCard ? <VocabularyCard key={JSON.stringify([userId,topic,query,direction,active])} item={current} progress={current ? progress[current.key] : undefined}
        topic={topic} direction={direction} active={active} compact={compactCards} progressText={cardProgressText} showFlipHint={flippedCount < 3} onFlipped={() => setFlippedCount(n => n + 1)} exposureId={exposureId} onRate={rate} onNext={next} onShowMastered={showMastered} /> : empty}
    </View> : <FlatList
        data={filtered}
        keyExtractor={item => item.key}
        refreshing={loading}
        onRefresh={() => void load()}
        contentContainerStyle={[styles.listContent, { paddingHorizontal: gutter }]}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        extraData={[expandedKey, progress, mastered, speakingKey, activeShadowKey, listShadowState]}
        renderItem={({ item }) => {
          const itemProgress = progress[item.key];
          const hasProgress = Boolean(itemProgress && (itemProgress.easy > 0 || itemProgress.hard > 0));
          const isShadowItem = activeShadowKey === item.key;
          return <VocabularyRow
            item={item}
            topic={topic}
            expanded={expandedKey === item.key}
            onToggle={() => setExpandedKey(previous => previous === item.key ? null : item.key)}
            onOpenSource={onOpenSource}
            progressNode={hasProgress ? <VocabularyCounts progress={itemProgress} /> : undefined}
            speaking={speakingKey === item.key}
            shadowState={isShadowItem ? listShadowState : null}
            onSpeak={() => handleListSpeak(item)}
            onShadowRecord={() => handleListShadowRecord(item)}
            onShadowPlay={() => handleListShadowPlay(item)}
            footerAction={mastered ? <ActionButton label="다시 공부하기" testID="vocabulary-restart" variant="quiet" busy={restoring === item.key}
              disabled={restoring !== null} onPress={() => void restore(item)} /> : undefined}
          />;
        }}
      />}
    {compactCards && optionsOpen ? <Modal visible animationType="slide" onRequestClose={closeOptions}>
      <ModalSafeAreaProvider><SafeWindow>
        <View style={[styles.optionsScreen, { paddingHorizontal: gutter }]} testID="vocabulary-options">
          <View style={styles.optionsTitleRow}>
            <Text accessibilityRole="header" style={styles.optionsTitle}>카드 설정</Text>
            <TouchableOpacity testID="vocabulary-options-close" accessibilityRole="button" accessibilityLabel="카드 설정 닫기" onPress={closeOptions} style={styles.compactIcon}>
              <Icon name="x" size={22} />
            </TouchableOpacity>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.optionsContent}>
            {searchBox}
            <Text style={styles.optionLabel}>주제</Text>
            {topicFilters}
            <Text style={styles.optionLabel}>문제 언어</Text>
            {directions}
            {masteredLink}
          </ScrollView>
          <ActionButton testID="vocabulary-options-done" label="공부 계속하기" onPress={closeOptions} />
        </View>
      </SafeWindow></ModalSafeAreaProvider>
    </Modal> : null}
    </Screen>;
}

const styles = StyleSheet.create({
  compactHeader: { gap: space.xs, marginBottom: space.sm },
  compactToolbar: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  compactIcon: { minWidth: 44, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  compactTopic: { flex: 1, minWidth: 0, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs },
  compactTopicText: { ...type.subheading, color: colors.ink, flexShrink: 1 },
  optionsScreen: { flex: 1, paddingTop: space.sm, paddingBottom: space.lg, gap: space.md },
  optionsTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  optionsTitle: { ...type.heading, color: colors.ink, flexShrink: 1 },
  optionsContent: { gap: space.md, paddingBottom: space.xl },
  optionLabel: { ...type.small, color: colors.inkSubtle },
  cardScreen: { flex: 1, minHeight: 0, paddingTop: space.sm, paddingBottom: space.sm },
  titleActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  searchToggle: { width: 40, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, paddingVertical: space.xs },
  segment: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.soft, padding: 3, borderRadius: radius.full, gap: 2 },
  segmentButton: { minHeight: 36, paddingHorizontal: 14, paddingVertical: 7, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderRadius: radius.full },
  segmentSelected: { backgroundColor: colors.primary },
  segmentText: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: colors.muted },
  selectedText: { color: colors.surface, fontWeight: '700' },
  topics: { flexDirection: 'row', gap: space.sm, paddingVertical: space.xs, paddingRight: space.xl },
  topicButton: { minHeight: 44, paddingHorizontal: space.lg, paddingVertical: 9, justifyContent: 'center', borderRadius: radius.full,
    borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  topicSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  topicText: { ...type.small, color: colors.muted }, topicSelectedText: { color: colors.surface, fontWeight: '700' },
  libraryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: space.sm, minHeight: 44 },
  libraryText: { ...type.caption }, libraryLink: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 2 },
  libraryLinkText: { ...type.caption, color: colors.inkSubtle },
  directionRow: { flexDirection: 'row', alignSelf: 'flex-start', backgroundColor: colors.soft, borderRadius: radius.full, padding: 3, gap: 2 },
  directionButton: { minHeight: 34, paddingHorizontal: space.sm + 2, justifyContent: 'center', borderRadius: radius.full },
  subSegmentSelected: { backgroundColor: colors.surface },
  subSegmentText: { ...type.caption, fontSize: 12, fontWeight: '500', color: colors.muted },
  subSelectedText: { color: colors.ink, fontWeight: '700' },
  rowProgress: { paddingTop: space.xs },
  listContent: {
    paddingTop: space.sm,
    paddingBottom: space.xxxl,
  },
  header: {
    gap: space.sm,
    marginBottom: space.sm,
  },
  title: {
    ...type.title,
    color: colors.ink,
  },
  subtitle: {
    ...type.small,
    color: colors.muted,
    marginBottom: space.xs,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    minHeight: 48,
    gap: space.sm,
  },
  searchInput: {
    flex: 1,
    color: colors.ink,
    fontSize: 15,
    paddingVertical: space.sm,
  },
  vocabCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    marginVertical: 4,
    shadowColor: colors.ink,
    shadowOpacity: 0.05,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
    overflow: 'hidden',
  },
  itemToggle: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md },
  itemPressed: { backgroundColor: colors.surfaceSubtle },
  rowAudioBar: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: space.md,
    paddingBottom: space.sm,
  },
  rowAudioChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 30,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surfaceSubtle,
    flexShrink: 0,
  },
  rowAudioChipSpeaking: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  rowAudioChipRecording: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
  },
  rowAudioChipText: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '700',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  rowAudioChipTextActive: {
    color: colors.surface,
  },
  rowAudioChipTextRecording: {
    color: colors.accentButton,
  },
  rowShadowError: {
    flexShrink: 1,
    fontSize: 11,
    lineHeight: 15,
    color: colors.danger,
  },
  expandedBody: {
    borderTopWidth: 1,
    borderTopColor: colors.lineSubtle,
    backgroundColor: colors.surfaceSubtle,
    padding: space.md,
    gap: space.sm,
  },
  expandedSource: { gap: space.xs },
  expandedExample: { ...type.small, color: colors.ink, fontWeight: '600' },
  cardFooter: { borderTopWidth: 1, borderTopColor: colors.lineSubtle, paddingHorizontal: space.md, paddingVertical: space.xs },
  sourceLink: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.xs, alignSelf: 'flex-start' },
  expressionTitle: {
    ...type.body,
    fontWeight: '700',
    color: colors.ink,
  },
  meaningLine: {
    ...type.small,
    color: colors.inkSubtle,
  },
  exampleText: {
    ...type.small,
    color: colors.muted,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.xl,
    alignItems: 'center',
    gap: space.xs,
    marginVertical: space.lg,
  },
  emptyTitle: {
    ...type.heading,
    color: colors.ink,
    textAlign: 'center',
  },
  emptySubtitle: {
    ...type.body,
    color: colors.muted,
    textAlign: 'center',
  },
});
