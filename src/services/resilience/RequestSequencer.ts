export type SequencerResult<T> =
  | { status: 'ok'; data: T }
  | { status: 'superseded' }
  | { status: 'error'; error: unknown };

export class RequestSequencer {
  private latestSeqId = 0;
  private activeController: AbortController | null = null;

  public async run<T>(task: (signal: AbortSignal) => Promise<T>): Promise<SequencerResult<T>> {
    if (this.activeController) {
      this.activeController.abort();
    }

    const controller = new AbortController();
    this.activeController = controller;
    const seqId = ++this.latestSeqId;

    try {
      const data = await task(controller.signal);
      if (seqId !== this.latestSeqId || controller.signal.aborted) {
        return { status: 'superseded' };
      }
      return { status: 'ok', data };
    } catch (error) {
      if (
        seqId !== this.latestSeqId ||
        controller.signal.aborted ||
        (error instanceof DOMException && error.name === 'AbortError')
      ) {
        return { status: 'superseded' };
      }
      return { status: 'error', error };
    }
  }

  public cancelAll(): void {
    this.latestSeqId += 1;
    if (this.activeController) {
      this.activeController.abort();
      this.activeController = null;
    }
  }
}
