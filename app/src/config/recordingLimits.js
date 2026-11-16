"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_DECODED_RECORDING_SECONDS = exports.RECORDING_AUTO_STOP_SECONDS = void 0;
// The recorder stops at three minutes. The server allows device finalization
// and AAC padding only when a complete decode still fits this separate bound.
exports.RECORDING_AUTO_STOP_SECONDS = 180;
exports.MAX_DECODED_RECORDING_SECONDS = 185;
