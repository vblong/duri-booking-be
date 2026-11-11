import { inspect } from "node:util";

const INSTALLED = Symbol.for("duri.unhandledRejectionHandler");

/**
 * Keeps the process running when a promise is rejected and nobody handles it, and logs it.
 *
 * Since Node 15 such a rejection ends the process. For a request/response server that is
 * a heavy price for a failed side effect (an email, a statistic) that already happened
 * after the customer got their answer, and every in-flight request dies with it. The
 * event bus guards its own listeners; this is the safety net for everything that is
 * still fire-and-forget somewhere else.
 *
 * Deliberately NOT covered: `uncaughtException` (a synchronous throw nobody caught leaves
 * the process in an unknown state, so it still stops and the process manager restarts it)
 * and startup (main.js stops explicitly if the server cannot finish starting).
 *
 * Returns a function that removes the handler again. Installing twice is harmless.
 */
export function installUnhandledRejectionHandler(
  proc = process,
  log = console.error,
) {
  if (proc[INSTALLED]) return proc[INSTALLED];

  const handler = (reason) => {
    log(
      "Unhandled promise rejection (the process keeps running):",
      reason instanceof Error ? reason : inspect(reason),
    );
  };
  proc.on("unhandledRejection", handler);

  const uninstall = () => {
    proc.off("unhandledRejection", handler);
    delete proc[INSTALLED];
  };
  proc[INSTALLED] = uninstall;
  return uninstall;
}
