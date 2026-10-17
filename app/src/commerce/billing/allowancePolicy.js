"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CANDIDATE_ALLOWANCE_POLICY = void 0;
exports.freeAllowancePeriod = freeAllowancePeriod;
exports.allowanceCopy = allowanceCopy;
/** Candidate policy for local validation, not an approved Play product configuration. */
exports.CANDIDATE_ALLOWANCE_POLICY = Object.freeze({ free: 3, paidTotal: 33, proposedPriceKrw: 12900, timezone: 'UTC' });
/** Account enrollment anniversary, clamped from the original day each month.
 * Initial three are the first monthly allowance, never a separate bonus. */
function freeAllowancePeriod(enrolledAtMs, nowMs) {
    if (![enrolledAtMs, nowMs].every(v => Number.isSafeInteger(v) && v >= 0) || nowMs < enrolledAtMs)
        throw Error('ALLOWANCE_CLOCK_INVALID');
    const anchor = new Date(enrolledAtMs), now = new Date(nowMs);
    const boundary = (months) => {
        const first = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + months, 1));
        const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
        return Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(anchor.getUTCDate(), last), anchor.getUTCHours(), anchor.getUTCMinutes(), anchor.getUTCSeconds(), anchor.getUTCMilliseconds());
    };
    let index = (now.getUTCFullYear() - anchor.getUTCFullYear()) * 12 + now.getUTCMonth() - anchor.getUTCMonth();
    if (boundary(index) > nowMs)
        index--;
    return { periodId: `free:${index}`, startsAtMs: boundary(index), expiresAtMs: boundary(index + 1) };
}
function allowanceCopy(view) {
    return { balance: `${view.plan === 'paid' ? '구독' : '무료'} 답변 ${view.remaining}/${view.total}회 남음`,
        renewal: `다음 갱신: ${new Date(view.renewsAtMs).toLocaleString('ko-KR', { timeZone: 'UTC' })} (UTC)`,
        notice: view.exhausted ? '이번 이용 횟수를 모두 사용했어요. 갱신일을 기다리거나 구독을 확인해 주세요. 추가 결제는 자동으로 진행되지 않아요.' :
            '질문노트 열람과 기기 내 반복 연습은 답변 이용 횟수에서 차감하지 않아요.' };
}
