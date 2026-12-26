export interface ExamDDayStatus {
  readonly examDate: string;
  readonly diffDays: number;
  readonly label: string;
  readonly tone: 'upcoming' | 'today' | 'passed';
}

export interface DailyStudySummary {
  readonly examDate: string | null;
  readonly dDay: ExamDDayStatus | null;
  readonly streakDays: number;
  readonly completedToday: boolean;
  readonly activeDateKeys: readonly string[];
}

const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseDateKeyParts(value: string): { year: number; month: number; day: number } | null {
  const match = DATE_KEY_RE.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function isValidCalendarDateKey(value: string | null | undefined): value is string {
  return typeof value === 'string' && parseDateKeyParts(value) !== null;
}

/**
 * Converts a timestamp to a local calendar key (YYYY-MM-DD).
 * Pass tzOffsetMinutes (e.g. +540 for KST) in deterministic tests.
 */
export function toLocalDateKey(input: string | Date, tzOffsetMinutes?: number): string | null {
  const date = input instanceof Date ? input : new Date(input);
  const ms = date.getTime();
  if (!Number.isFinite(ms)) return null;
  if (typeof tzOffsetMinutes === 'number' && Number.isFinite(tzOffsetMinutes)) {
    const shifted = new Date(ms + tzOffsetMinutes * 60_000);
    return `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`;
  }
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const parts = parseDateKeyParts(dateKey);
  if (!parts) return dateKey;
  const shifted = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + deltaDays));
  return `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`;
}

export function computeExamDDay(
  examDate: string | null | undefined,
  now: Date = new Date(),
  tzOffsetMinutes?: number,
): ExamDDayStatus | null {
  if (!isValidCalendarDateKey(examDate)) return null;
  const targetParts = parseDateKeyParts(examDate)!;
  const todayKey = toLocalDateKey(now, tzOffsetMinutes);
  if (!todayKey) return null;
  const todayParts = parseDateKeyParts(todayKey)!;
  const targetUtc = Date.UTC(targetParts.year, targetParts.month - 1, targetParts.day);
  const todayUtc = Date.UTC(todayParts.year, todayParts.month - 1, todayParts.day);
  const diffDays = Math.round((targetUtc - todayUtc) / MS_PER_DAY);
  if (diffDays > 0) {
    return { examDate, diffDays, label: `D-${diffDays}`, tone: 'upcoming' };
  }
  if (diffDays === 0) {
    return { examDate, diffDays: 0, label: 'D-Day', tone: 'today' };
  }
  return { examDate, diffDays, label: `D+${Math.abs(diffDays)}`, tone: 'passed' };
}

export function computeDailyStreak(
  timestamps: readonly (string | null | undefined)[],
  now: Date = new Date(),
  tzOffsetMinutes?: number,
): { streakDays: number; completedToday: boolean; activeDateKeys: string[] } {
  const uniqueDates = new Set<string>();
  for (const raw of timestamps) {
    if (!raw) continue;
    const key = toLocalDateKey(raw, tzOffsetMinutes);
    if (key) uniqueDates.add(key);
  }
  const activeDateKeys = [...uniqueDates].sort();
  const todayKey = toLocalDateKey(now, tzOffsetMinutes);
  if (!todayKey) {
    return { streakDays: 0, completedToday: false, activeDateKeys };
  }
  const completedToday = uniqueDates.has(todayKey);
  const yesterdayKey = shiftDateKey(todayKey, -1);
  let cursor = completedToday ? todayKey : uniqueDates.has(yesterdayKey) ? yesterdayKey : null;
  let streakDays = 0;
  while (cursor && uniqueDates.has(cursor)) {
    streakDays++;
    cursor = shiftDateKey(cursor, -1);
  }
  return { streakDays, completedToday, activeDateKeys };
}

export function getReadingMilestoneCopy(completed: number, target = 10): string {
  if (completed <= 0) return '3회 완료 시 입이 풀려요';
  if (completed < 3) return `3회까지 ${3 - completed}회 남았어요`;
  if (completed < 7) return '3회 이상 달성! 이제 안 보고 말하기에 도전해 보세요';
  if (completed < target) return `거의 다 왔어요! ${target - completed}회만 더 읽으면 완주예요`;
  return '10회 완주! 대본 없이 자연스럽게 말해 보세요';
}
