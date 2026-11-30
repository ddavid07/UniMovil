export interface LatestRequestLoader<Args extends unknown[], Result> {
  load(...args: Args): Promise<{ stale: true } | { stale: false; value: Result }>;
  invalidate(): void;
}

/**
 * Tracks a monotonic token and aborts previous in-flight requests so fast
 * list selection changes cannot overwrite the active record with stale data.
 */
export function createLatestRequestLoader<Args extends unknown[], Result>(
  fetcher: (signal: AbortSignal, ...args: Args) => Promise<Result>,
): LatestRequestLoader<Args, Result> {
  let activeRequestId = 0;
  let activeController: AbortController | null = null;

  return {
    async load(...args: Args) {
      activeRequestId += 1;
      const requestId = activeRequestId;
      activeController?.abort();
      const controller =
        typeof AbortController !== 'undefined' ? new AbortController() : null;
      activeController = controller;
      const signal = controller?.signal ?? ({ aborted: false } as AbortSignal);

      const value = await fetcher(signal, ...args);
      if (requestId !== activeRequestId) {
        return { stale: true };
      }
      return { stale: false, value };
    },
    invalidate() {
      activeRequestId += 1;
      activeController?.abort();
      activeController = null;
    },
  };
}
