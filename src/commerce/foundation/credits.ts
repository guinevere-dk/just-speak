export type CreditStatus = 'reserved' | 'committed' | 'released' | 'refunded';
export interface CreditAllocation { allocationId: string; accountId: string; periodId: string; credits: number }
export interface CreditJob {
  allocationId: string;
  accountId: string;
  jobId: string;
  /** Server-derived operation/input identity; never store raw learning content here. */
  fingerprint: string;
  credits: number;
  status: CreditStatus;
}
const validId = (value: string) => typeof value === 'string' && value.trim().length > 0 && value.length <= 256;
const positive = (value: number) => Number.isSafeInteger(value) && value > 0;

/** Synchronous, process-local model. No durable ledger, crash recovery or cross-process atomicity.
 * Allocations are test/server-policy inputs, NOT client claims or purchase verification.
 * Production must persist transitions atomically and couple result retention to credit commit. */
export class MemoryCreditLedger {
  private allocations = new Map<string, CreditAllocation>();
  private jobs = new Map<string, CreditJob>();
  constructor(allocations: readonly CreditAllocation[]) {
    const periods = new Set<string>();
    for (const raw of allocations) {
      const allocation: CreditAllocation = { allocationId: raw.allocationId, accountId: raw.accountId,
        periodId: raw.periodId, credits: raw.credits };
      const key = JSON.stringify([allocation.accountId, allocation.periodId]);
      if (![allocation.allocationId, allocation.accountId, allocation.periodId].every(validId) || !positive(allocation.credits)
        || this.allocations.has(allocation.allocationId) || periods.has(key)) throw new Error('INVALID_ALLOCATION');
      this.allocations.set(allocation.allocationId, allocation); periods.add(key);
    }
  }
  private key(accountId: string, jobId: string) { return JSON.stringify([accountId, jobId]); }
  balance(allocationId: string) {
    const allocation = this.allocations.get(allocationId);
    if (!allocation) throw new Error('UNKNOWN_ALLOCATION');
    let reserved = 0, committed = 0;
    for (const job of this.jobs.values()) if (job.allocationId === allocationId) {
      if (job.status === 'reserved') reserved += job.credits;
      if (job.status === 'committed') committed += job.credits;
    }
    return { available: allocation.credits - reserved - committed, reserved, committed };
  }
  reserve(raw: Omit<CreditJob, 'status'>): CreditJob {
    // Validate and store the same captured primitives, never reread caller getters.
    const input: Omit<CreditJob, 'status'> = { allocationId: raw.allocationId, accountId: raw.accountId,
      jobId: raw.jobId, fingerprint: raw.fingerprint, credits: raw.credits };
    if (![input.allocationId, input.accountId, input.jobId, input.fingerprint].every(validId) || !positive(input.credits))
      throw new Error('INVALID_JOB');
    const allocation = this.allocations.get(input.allocationId);
    if (!allocation || allocation.accountId !== input.accountId) throw new Error('ALLOCATION_OWNER_MISMATCH');
    const key = this.key(input.accountId, input.jobId), existing = this.jobs.get(key);
    if (existing) {
      if (existing.allocationId !== input.allocationId || existing.fingerprint !== input.fingerprint || existing.credits !== input.credits)
        throw new Error('IDEMPOTENCY_CONFLICT');
      return { ...existing };
    }
    if (this.balance(input.allocationId).available < input.credits) throw new Error('INSUFFICIENT_CREDITS');
    const job: CreditJob = { ...input, status: 'reserved' };
    this.jobs.set(key, job);
    return { ...job };
  }
  /** Caller must have validated and retained the result; this model cannot prove that condition. */
  commit(accountId: string, jobId: string): CreditJob { return this.transition(accountId, jobId, 'committed'); }
  release(accountId: string, jobId: string): CreditJob { return this.transition(accountId, jobId, 'released'); }
  refund(accountId: string, jobId: string): CreditJob { return this.transition(accountId, jobId, 'refunded'); }
  private transition(accountId: string, jobId: string, next: CreditStatus): CreditJob {
    const job = this.jobs.get(this.key(accountId, jobId));
    if (!job) throw new Error('UNKNOWN_JOB');
    if (job.status === next) return { ...job };
    if (!((job.status === 'reserved' && ['committed','released'].includes(next))
      || (job.status === 'committed' && next === 'refunded'))) throw new Error('INVALID_CREDIT_TRANSITION');
    job.status = next;
    return { ...job };
  }
}
