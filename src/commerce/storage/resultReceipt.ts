import type { CreditJob } from '../foundation/credits';

/** Trusted server metadata only. Opaque random identifier and SHA-256; no result payload, URL, transcript or audio. */
export interface ResultReceiptInput { resultId: string; resultSha256: string }
export interface ResultReceipt extends ResultReceiptInput {
  accountId: string; jobId: string;
  /** acknowledged means the client reported receipt, not proof of learning or a billing trigger. */
  status: 'processed' | 'acknowledged' | 'withdrawn';
  processedAtMs: number; acknowledgedAtMs: number | null;
}
export interface ResultReconciliation {
  job: CreditJob;
  receipt: ResultReceipt | null;
  /** pending_result never authorizes provider redispatch; ambiguous external attempts need reconciliation. */
  state: 'pending_result' | 'recover_processed' | 'acknowledged' | 'released' | 'refunded' | 'legacy_reconciliation';
}
