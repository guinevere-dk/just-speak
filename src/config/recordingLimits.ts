// The recorder stops at three minutes. The server allows device finalization
// and AAC padding only when a complete decode still fits this separate bound.
export const RECORDING_AUTO_STOP_SECONDS = 180;
export const MAX_DECODED_RECORDING_SECONDS = 185;
