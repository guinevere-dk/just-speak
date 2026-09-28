import React, { useEffect, useRef } from 'react';
import { NativeScrollEvent, NativeSyntheticEvent, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, radius, space, type } from '../../ui/theme';
import { TranscriptMatch } from './atomicFeedback';
import { getTranscriptScrollTarget } from './feedbackRevealLayout';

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
}: {
  transcript: string;
  match: TranscriptMatch | null;
  highlightVisible: boolean;
  activationKey: string;
  reducedMotion: boolean;
  bottomPadding: number;
  reservedBottom: number;
}) {
  const scrollRef = useRef<ScrollView | null>(null);
  const metrics = useRef({ contentHeight: 0, textHeight: 0, viewportHeight: 0, scrollY: 0 });
  const focusedKey = useRef<string | null>(null);

  const focusCurrentMatch = () => {
    if (!match || !highlightVisible || focusedKey.current === activationKey) return;
    const target = getTranscriptScrollTarget({
      matchStart: match.start,
      transcriptLength: transcript.length,
      contentHeight: metrics.current.contentHeight,
      textHeight: metrics.current.textHeight,
      viewportHeight: metrics.current.viewportHeight,
      scrollY: metrics.current.scrollY,
      reservedBottom,
    });
    if (metrics.current.contentHeight <= 0 || metrics.current.viewportHeight <= 0) return;
    if (target !== null) scrollRef.current?.scrollTo({ y: target, animated: !reducedMotion });
    focusedKey.current = activationKey;
  };

  useEffect(() => {
    focusedKey.current = null;
    focusCurrentMatch();
  // The activation key intentionally represents one card landing. Layout
  // changes must not replay the card or continually fight manual scrolling.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activationKey, highlightVisible]);

  return <View style={styles.stage} testID="transcript-persistent-stage">
    <Text style={styles.eyebrow}>내가 이렇게 말했어요</Text>
    <ScrollView
      ref={scrollRef}
      style={styles.transcriptPanel}
      contentContainerStyle={[styles.transcriptContent, { paddingBottom: bottomPadding }]}
      nestedScrollEnabled
      scrollEventThrottle={32}
      onLayout={event => {
        metrics.current.viewportHeight = event.nativeEvent.layout.height;
        focusCurrentMatch();
      }}
      onContentSizeChange={(_width, height) => {
        metrics.current.contentHeight = height;
        focusCurrentMatch();
      }}
      onScroll={(event: NativeSyntheticEvent<NativeScrollEvent>) => {
        metrics.current.scrollY = event.nativeEvent.contentOffset.y;
      }}
      accessibilityLabel={`내가 말한 내용. ${transcript}`}
    >
      <Text style={styles.transcriptText} onLayout={event => {
        metrics.current.textHeight = event.nativeEvent.layout.height;
        focusCurrentMatch();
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
    gap: space.sm,
  },
  eyebrow: {
    ...type.heading,
    fontSize: 16,
    color: colors.ink,
  },
  transcriptPanel: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  transcriptContent: {
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
  },
  transcriptText: {
    ...type.body,
    color: colors.ink,
    lineHeight: 27,
  },
  highlight: {
    backgroundColor: colors.soft,
    color: colors.ink,
    fontWeight: '600',
    textDecorationLine: 'underline',
    textDecorationColor: colors.muted,
  },
});
