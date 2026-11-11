/**
 * Wraps an event listener so it can neither break the code that emitted the event nor take
 * the process down.
 *
 * Listeners are fire-and-forget side effects (emails, statistics, tags). Without a guard
 * a synchronous throw reaches the emitter (a request that already did its work), and a
 * rejected promise that nobody awaits is an unhandled rejection, which ends the Node
 * process. A listener must therefore return its promise (`return this.doWork(data)`) so
 * the failure can be reported here, with the event it belongs to.
 *
 * @param listener function(data) that may return a promise
 * @param onError called with every error the listener throws or rejects with
 */
export function guardListener(listener, onError) {
  const report = (err) => {
    try {
      onError(err);
    } catch {
      // reporting must never throw either
    }
  };
  return (data) => {
    try {
      const result = listener(data);
      if (result && typeof result.then === "function") {
        result.then(undefined, report);
      }
    } catch (err) {
      report(err);
    }
  };
}
