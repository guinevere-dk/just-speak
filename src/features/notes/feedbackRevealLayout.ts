export interface RevealScrollInput {
  matchStart: number;
  transcriptLength: number;
  contentHeight: number;
  textHeight?: number;
  viewportHeight: number;
  scrollY: number;
  reservedBottom: number;
}

export interface MeasuredTranscriptLine {
  text: string;
  y: number;
  height: number;
}

export interface MeasuredSourceBounds {
  top: number;
  bottom: number;
}

/** Maps a source span onto actual native text lines instead of character-count pixels. */
export function getMeasuredSourceBounds(
  transcript: string,
  matchStart: number,
  matchEnd: number,
  lines: MeasuredTranscriptLine[],
): MeasuredSourceBounds | null {
  if (!transcript || matchStart < 0 || matchEnd <= matchStart || !lines.length) return null;
  let searchFrom = 0;
  let top = Number.POSITIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  for (const line of lines) {
    const lineText = line.text || '';
    let start = lineText ? transcript.indexOf(lineText, searchFrom) : searchFrom;
    if (start < 0) start = searchFrom;
    const end = Math.min(transcript.length, start + lineText.length);
    if (matchStart < end && matchEnd > start) {
      top = Math.min(top, line.y);
      bottom = Math.max(bottom, line.y + line.height);
    }
    searchFrom = Math.max(searchFrom, end);
  }
  return Number.isFinite(top) && Number.isFinite(bottom) ? { top, bottom } : null;
}

export type LayoutAnchorMode = 'OVERALL_START' | 'SOURCE_ANCHORED' | 'WRAP_UP_END' | 'SAFE_FLOATING_FALLBACK';

export function getAnchoredCardTop(input: {
  mode: LayoutAnchorMode;
  panelTop: number;
  viewportHeight: number;
  scrollY: number;
  sourceBottom?: number;
  transcriptBottom: number;
  cardHeight: number;
  gap: number;
}): number {
  const { mode, panelTop, viewportHeight, scrollY, sourceBottom, transcriptBottom, cardHeight, gap } = input;
  if (mode === 'OVERALL_START') return panelTop + gap;
  if (mode === 'SOURCE_ANCHORED' && sourceBottom !== undefined) {
    return panelTop + sourceBottom - scrollY + gap;
  }
  if (mode === 'WRAP_UP_END') return panelTop + transcriptBottom - scrollY + gap;
  return panelTop + Math.max(gap, viewportHeight - cardHeight - gap);
}

export function getMeasuredAnchorScrollTarget(input: {
  mode: LayoutAnchorMode;
  contentHeight: number;
  viewportHeight: number;
  scrollY: number;
  sourceTop?: number;
  sourceBottom?: number;
  cardHeight: number;
  gap: number;
}): number | null {
  const { mode, contentHeight, viewportHeight, scrollY, sourceTop, sourceBottom, cardHeight, gap } = input;
  if (contentHeight <= 0 || viewportHeight <= 0) return null;
  const maxScroll = Math.max(0, contentHeight - viewportHeight);
  if (mode === 'OVERALL_START') return scrollY > gap ? 0 : null;
  if (mode === 'WRAP_UP_END') return Math.abs(scrollY - maxScroll) > 2 ? maxScroll : null;
  if (mode !== 'SOURCE_ANCHORED' || sourceTop === undefined || sourceBottom === undefined) return null;

  const safeTop = scrollY + gap;
  const requiredBottom = sourceBottom + gap + cardHeight + gap;
  if (sourceTop < safeTop) return Math.max(0, Math.min(maxScroll, sourceTop - gap));
  if (requiredBottom > scrollY + viewportHeight) {
    return Math.max(0, Math.min(maxScroll, requiredBottom - viewportHeight));
  }
  return null;
}

/**
 * Returns a gentle scroll destination only when the active source is outside
 * the part of the transcript that is not covered by the floating card.
 * The estimate is deterministic and deliberately conservative: a wrong exact
 * pixel is worse than leaving an already visible source alone.
 */
export function getTranscriptScrollTarget(input: RevealScrollInput): number | null {
  const { matchStart, transcriptLength, contentHeight, viewportHeight, scrollY, reservedBottom } = input;
  if (matchStart < 0 || transcriptLength <= 0 || contentHeight <= 0 || viewportHeight <= 0) return null;

  const maximumScroll = Math.max(0, contentHeight - viewportHeight);
  // Scroll content includes bottom padding reserved for the floating card. Use
  // the measured transcript text height for source position estimates so that
  // this padding does not push a highlight too far down.
  const sourceHeight = Math.max(1, Math.min(contentHeight, input.textHeight || contentHeight));
  const estimatedY = Math.max(0, Math.min(sourceHeight, (matchStart / transcriptLength) * sourceHeight));
  const safeTop = scrollY + 24;
  const safeViewportHeight = Math.max(96, viewportHeight - Math.max(0, reservedBottom));
  const safeBottom = scrollY + safeViewportHeight - 28;
  if (estimatedY >= safeTop && estimatedY <= safeBottom) return null;

  const destination = estimatedY - Math.max(40, safeViewportHeight * 0.28);
  return Math.max(0, Math.min(maximumScroll, destination));
}

export function revealStageLayout(windowHeight: number, fontScale: number) {
  // Reserve fixed app chrome (header, answer selector, bottom navigation and
  // insets) so the stage itself fits in the PageScroll viewport after its
  // one-time focus scroll. Larger fonts make that chrome taller.
  const chromeAllowance = fontScale >= 1.3 ? 280 : 220;
  const stageHeight = Math.max(420, Math.min(700, windowHeight - chromeAllowance));
  // Very short/Flip-sized viewports need enough card height for the teaching
  // point and CTA while retaining a useful transcript window above it.
  const cardRatio = windowHeight < 720 ? 0.65 : fontScale >= 1.3 ? 0.6 : 0.48;
  const cardMaxHeight = Math.round(stageHeight * cardRatio);
  return {
    stageHeight,
    cardMaxHeight,
    transcriptBottomPadding: cardMaxHeight + 40,
  };
}

export function speakingRevealModalLayout(
  windowWidth: number,
  windowHeight: number,
  fontScale: number,
  insetTop = 0,
  insetBottom = 0,
) {
  const horizontalMargin = windowWidth <= 340 ? 12 : 20;
  const availableHeight = Math.max(400, windowHeight - insetTop - insetBottom - 92);
  const modalHeight = Math.min(700, availableHeight);
  const cardRatio = fontScale >= 1.3 ? 0.62 : windowHeight < 720 ? 0.58 : 0.5;
  // Keep the heading, original wording and safety footer visible even with large text.
  const footerHeight = fontScale >= 1.3 ? 72 : 52;
  const sourceReserve = fontScale >= 1.3 ? 168 : 148;
  const cardMaxHeight = Math.min(Math.round(modalHeight * cardRatio), Math.max(144, modalHeight - footerHeight - sourceReserve));
  return {
    horizontalMargin,
    modalWidth: Math.min(620, Math.max(0, windowWidth - horizontalMargin * 2)),
    modalHeight,
    cardMaxHeight,
    transcriptBottomPadding: cardMaxHeight + 44,
    previewFooterHeight: fontScale >= 1.3 ? 104 : 86,
    previewBottomPadding: fontScale >= 1.3 ? 124 : 106,
    overlayBottomPadding: Math.max(68, insetBottom + 64),
    overlayTopPadding: Math.max(16, insetTop + 12),
  };
}
