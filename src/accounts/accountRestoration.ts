/** SDK initial-user events can supersede the first restore. The controller
 * owns the newer generation and keeps all learning UI revoked meanwhile.
 * Only that normal cancellation is ignored; storage/auth failures still fail closed. */
export async function restoreInitialAccountState(controller: { restore(): Promise<void> }): Promise<void> {
  try { await controller.restore(); }
  catch(error) {
    if (!(error instanceof Error && error.message === 'VAULT_SESSION_STALE')) throw error;
  }
}
