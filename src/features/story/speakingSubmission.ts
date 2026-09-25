/** Keeps one recorded answer from producing more than one completed result. */
export class SpeakingSubmission {
  private running = false;
  private completed = false;

  get isBusy() { return this.running; }
  get isCompleted() { return this.completed; }

  async submit<T>(work: () => Promise<T>, onSaved: (result: T) => void): Promise<boolean> {
    if (this.running || this.completed) return false;
    this.running = true;
    try {
      const result = await work();
      this.completed = true;
      onSaved(result);
      return true;
    } finally {
      this.running = false;
    }
  }
}
