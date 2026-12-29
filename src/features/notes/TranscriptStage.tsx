import React, { useEffect, useRef } from 'react';
import { NativeScrollEvent, NativeSyntheticEvent, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors as designColors, shadows } from '../../theme/tokens';
import { colors, radius, space, type } from '../../ui/theme';
import { TranscriptMatch } from './atomicFeedback';
import { FeedbackAnchorMode } from './feedbackRevealAnchors';
import {
  getAnchoredCardTop,
  getMeasuredAnchorScrollTarget,
  getMeasuredSourceBounds,
  getTranscriptScrollTarget,
  MeasuredTranscriptLine,
} from './feedbackRevealLayout';

export function TranscriptHighlight({ transcript, match, visible }: {
  transcript: string;
  match: TranscriptMatch | null;
  visible: boolean;
}) {
  if (!match || !visible) return <>{transcript}</>;
  return <>
    {transcript.slice(0, match.start)}
    <Text style={styles.highlight} testID="transcript-active-highlight">
      {transcript.slice(match.start, match.end)}
    </Text>
    {transcript.slice(match.end)}
  </>;
}

export function TranscriptStage({
  transcript,
  match,
  highlightVisible,
  activationKey,
  reducedMotion,
  bottomPadding,
  reservedBottom,
  anchorMode,
  cardHeight,
  onAnchorTopChange,
  plain = false,
  footerInset = 0,
}: {
  plain?: boolean; footerInset?: number;
  transcript: string;
  match: TranscriptMatch | null;
  highlightVisible: boolean;
  activationKey: string;
  reducedMotion: boolean;
  bottomPadding: number;
  reservedBottom: number;
  anchorMode: FeedbackAnchorMode;
  cardHeight: number;
  onAnchorTopChange: (top: number | null) => void;
}) {
  const scrollRef = useRef<ScrollView | null>(null);
  const metrics = useRef({
    contentHeight: 0,
    textHeight: 0,
    textY: 0,
    panelY: 0,
    viewportHeight: 0,
    scrollY: 0,
    lines: [] as MeasuredTranscriptLine[],
  });
  const focusedKey = useRef<string | null>(null);
  const lastAnchorTop = useRef<number | null>(null);
  const onAnchorTopChangeRef = useRef(onAnchorTopChange);
  onAnchorTopChangeRef.current = onAnchorTopChange;

  const measuredBounds = () => match ? getMeasuredSourceBounds(
    transcript,
    match.start,
    match.end,
    metrics.current.lines,
  ) : null;

  const updateAnchorTop = () => {
    if (metrics.current.viewportHeight <= 0) return;
    const bounds = measuredBounds();
    const lineBottom = metrics.current.lines.length
      ? Math.max(...metrics.current.lines.map(line => line.y + line.height))
      : metrics.current.textHeight;
    const transcriptBottom = metrics.current.textY + lineBottom;
    const anchoredTop = getAnchoredCardTop({
      mode: anchorMode,
      panelTop: metrics.current.panelY,
      viewportHeight: metrics.current.viewportHeight,
      scrollY: metrics.current.scrollY,
      sourceBottom: bounds ? metrics.current.textY + bounds.bottom : undefined,
      transcriptBottom,
      cardHeight,
      gap: space.md,
    });
    const panelTop = metrics.current.panelY + space.md;
    const lastVisibleTop = metrics.current.panelY + metrics.current.viewportHeight - cardHeight;
    const top = Math.max(panelTop, Math.min(anchoredTop, Math.max(panelTop,lastVisibleTop)));
    if (lastAnchorTop.current === null || Math.abs(lastAnchorTop.current - top) > 0.5) {
      lastAnchorTop.current = top;
      onAnchorTopChangeRef.current(top);
    }
  };

  const focusCurrentAnchor = () => {
    const focusKey = `${activationKey}:${Math.round(cardHeight)}`;
    if (focusedKey.current === focusKey) { updateAnchorTop(); return; }
    if (metrics.current.contentHeight <= 0 || metrics.current.viewportHeight <= 0) return;
    const bounds = measuredBounds();
    let target = getMeasuredAnchorScrollTarget({
      mode: anchorMode,
      contentHeight: metrics.current.contentHeight,
      viewportHeight: metrics.current.viewportHeight,
      scrollY: metrics.current.scrollY,
      sourceTop: bounds ? metrics.current.textY + bounds.top : undefined,
      sourceBottom: bounds ? metrics.current.textY + bounds.bottom : undefined,
      cardHeight,
      gap: space.md,
    });
    if (target === null && anchorMode === 'SOURCE_ANCHORED' && match && highlightVisible && !bounds) {
      target = getTranscriptScrollTarget({
        matchStart: match.start,
        transcriptLength: transcript.length,
        contentHeight: metrics.current.contentHeight,
        textHeight: metrics.current.textHeight,
        viewportHeight: metrics.current.viewportHeight,
        scrollY: metrics.current.scrollY,
        reservedBottom,
      });
    }
    if (target !== null) scrollRef.current?.scrollTo({ y: target, animated: !reducedMotion });
    focusedKey.current = focusKey;
    updateAnchorTop();
  };

  useEffect(() => {
    focusedKey.current = null;
    lastAnchorTop.current = null;
    onAnchorTopChangeRef.current(null);
    focusCurrentAnchor();
  // The activation key intentionally represents one card landing. Layout
  // changes must not replay the card or continually fight manual scrolling.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activationKey, highlightVisible, anchorMode]);

  useEffect(() => {
    focusCurrentAnchor();
  // Card height is measured once per activation and may require one small
  // follow-up scroll so both the active line and its coaching card fit.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardHeight]);

  return <View style={[styles.stage,{bottom:footerInset}]} testID="transcript-persistent-stage">
    <Text style={styles.eyebrow}>내가 이렇게 말했어요</Text>
    <ScrollView
      ref={scrollRef}
      style={[styles.transcriptPanel,plain&&styles.plainPanel]}
      contentContainerStyle={[styles.transcriptContent, { paddingBottom: bottomPadding }]}
      nestedScrollEnabled
      scrollEventThrottle={32}
      onLayout={event => {
        metrics.current.panelY = event.nativeEvent.layout.y;
        metrics.current.viewportHeight = event.nativeEvent.layout.height;
        focusCurrentAnchor();
      }}
      onContentSizeChange={(_width, height) => {
        metrics.current.contentHeight = height;
        focusCurrentAnchor();
      }}
      onScroll={(event: NativeSyntheticEvent<NativeScrollEvent>) => {
        metrics.current.scrollY = event.nativeEvent.contentOffset.y;
        updateAnchorTop();
      }}
      accessibilityLabel={`내가 이렇게 말했어요. AI가 인식한 답변입니다. ${transcript}`}
    >
      <Text style={styles.transcriptText} onLayout={event => {
        metrics.current.textHeight = event.nativeEvent.layout.height;
        metrics.current.textY = event.nativeEvent.layout.y;
        focusCurrentAnchor();
      }} onTextLayout={event => {
        metrics.current.lines = event.nativeEvent.lines.map(line => ({
          text: line.text,
          y: line.y,
          height: line.height,
        }));
        focusCurrentAnchor();
      }}>
        <TranscriptHighlight transcript={transcript} match={match} visible={highlightVisible} />
      </Text>
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  stage: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    gap: space.lg,
    paddingTop: space.xl,
    paddingHorizontal: space.lg,
    paddingBottom: space.lg,
  },
  eyebrow: {
    ...type.heading,
    color: colors.ink,
  },
  transcriptPanel: {
    flex: 1,
    borderWidth: 0,
    borderRadius: radius.xl,
    backgroundColor: designColors.bgSurface,
    ...shadows.card,
  },
  plainPanel: {borderWidth:0,borderRadius:0,backgroundColor: 'transparent'},
  transcriptContent: {
    paddingHorizontal: space.xl,
    paddingTop: space.xl,
  },
  transcriptText: {
    ...type.body,
    color: colors.ink,
    lineHeight: 27,
  },
  highlight: {
    backgroundColor: colors.feedbackHighlight,
    color: colors.ink,
    fontWeight: '600',
  },
});
