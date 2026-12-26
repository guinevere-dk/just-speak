import { useSyncExternalStore } from 'react';

export const SPEECH_RATE_PRESETS = [0.8, 1.0, 1.2] as const;
export type SpeechRatePreset = (typeof SPEECH_RATE_PRESETS)[number];
export const DEFAULT_SPEECH_RATE: SpeechRatePreset = 1.0;
export const SPEECH_RATE_STORAGE_KEY = 'maeil-opic:speech-rate:v1';

export interface SpeechRateStorage {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
}

const NATIVE_TTS_RATE_MAP: Record<SpeechRatePreset, number> = {
  0.8: 0.7,
  1.0: 0.86,
  1.2: 1.05,
};

let currentRate: SpeechRatePreset = DEFAULT_SPEECH_RATE;
let mutationVersion = 0;
const listeners = new Set<() => void>();

function defaultStorage(): SpeechRateStorage | null {
  try {
    const kv = require('expo-sqlite/kv-store')?.default as SpeechRateStorage | undefined;
    if (kv && typeof kv.getItemAsync === 'function' && typeof kv.setItemAsync === 'function') {
      return kv;
    }
  } catch {
    // Non-native test/Node environment falls back to in-memory preference.
  }
  return null;
}

export function normalizeSpeechRate(value: unknown): SpeechRatePreset {
  const num = typeof value === 'string' ? Number(value) : value;
  if (num === 0.8 || num === 1.0 || num === 1.2) return num;
  return DEFAULT_SPEECH_RATE;
}

export function formatSpeechRate(rate: SpeechRatePreset): string {
  return `${rate.toFixed(1)}x`;
}

export function nextSpeechRate(rate: SpeechRatePreset): SpeechRatePreset {
  if (rate === 1.0) return 1.2;
  if (rate === 1.2) return 0.8;
  return 1.0;
}

export function toNativeTtsSpeechRate(preset: SpeechRatePreset): number {
  return NATIVE_TTS_RATE_MAP[preset] ?? NATIVE_TTS_RATE_MAP[DEFAULT_SPEECH_RATE];
}

export function getSpeechRate(): SpeechRatePreset {
  return currentRate;
}

export function subscribeSpeechRate(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function publishRate(rate: SpeechRatePreset) {
  if (currentRate === rate) return;
  currentRate = rate;
  listeners.forEach(listener => listener());
}

export async function hydrateSpeechRate(storage?: SpeechRateStorage | null): Promise<SpeechRatePreset> {
  const capturedVersion = mutationVersion;
  const resolved = storage === undefined ? defaultStorage() : storage;
  if (!resolved) return currentRate;
  try {
    const raw = await resolved.getItemAsync(SPEECH_RATE_STORAGE_KEY);
    if (capturedVersion !== mutationVersion) return currentRate;
    if (raw !== null && raw !== undefined) {
      publishRate(normalizeSpeechRate(raw));
    }
  } catch {
    // Keep default/current in-memory rate if kv-store read fails.
  }
  return currentRate;
}

export function setSpeechRate(rate: SpeechRatePreset, storage?: SpeechRateStorage | null): SpeechRatePreset {
  const normalized = normalizeSpeechRate(rate);
  mutationVersion++;
  publishRate(normalized);
  const resolved = storage === undefined ? defaultStorage() : storage;
  if (resolved) {
    void resolved.setItemAsync(SPEECH_RATE_STORAGE_KEY, String(normalized)).catch(() => {});
  }
  return normalized;
}

export function useSpeechRate(): SpeechRatePreset {
  return useSyncExternalStore(subscribeSpeechRate, getSpeechRate, getSpeechRate);
}

export function resetSpeechRateForTest(): void {
  mutationVersion++;
  currentRate = DEFAULT_SPEECH_RATE;
  listeners.clear();
}
