export const ABORTED = Symbol("completion-aborted");

export function boundedCompletion(parents: readonly AbortSignal[]) {
  const controller = new AbortController();
  const { signal } = controller;
  const abortFromParent = () => controller.abort();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;
  let onAbort: () => void;
  const aborted = new Promise<typeof ABORTED>(resolve => {
    onAbort = () => resolve(ABORTED);
    signal.addEventListener("abort", onAbort, { once: true });
  });
  for (const parent of parents) {
    parent.addEventListener("abort", abortFromParent, { once: true });
    if (parent.aborted) abortFromParent();
  }

  return {
    signal,
    get timedOut() { return timedOut; },
    start(deadlineMs: number) {
      timer = setTimeout(() => { timedOut = true; controller.abort(); }, deadlineMs);
    },
    race<T>(completion: Promise<T>) {
      return Promise.race([completion, aborted]);
    },
    dispose() {
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
      for (const parent of parents) parent.removeEventListener("abort", abortFromParent);
    },
  };
}
