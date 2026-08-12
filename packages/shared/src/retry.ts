export type RetryOptions = {
  attempts: number;
  delayMs: number;
  /** Total wall-clock budget; wins over attempts when hit first. */
  timeoutMs?: number;
  onError?: (err: unknown, attempt: number) => void;
};

/**
 * Retry an async operation until it succeeds, attempts are exhausted, or timeout hits.
 */
export async function retryAsync<T>(
  fn: () => Promise<T>,
  options: RetryOptions,
): Promise<T> {
  const started = Date.now();
  let lastError: unknown;
  for (let attempt = 1; attempt <= options.attempts; attempt += 1) {
    if (
      options.timeoutMs !== undefined &&
      Date.now() - started >= options.timeoutMs
    ) {
      break;
    }
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      options.onError?.(err, attempt);
      if (attempt >= options.attempts) {
        break;
      }
      const remaining =
        options.timeoutMs === undefined
          ? options.delayMs
          : Math.min(options.delayMs, options.timeoutMs - (Date.now() - started));
      if (remaining <= 0) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, remaining));
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error(String(lastError ?? "retryAsync failed"));
}
