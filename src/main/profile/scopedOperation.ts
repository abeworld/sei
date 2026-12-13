import { AsyncLocalStorage } from 'node:async_hooks';
import { getActiveScope, withProfileScope } from '../paths';
import { accountSwitchingError, beginSessionStart, onScopeSwitchStarted } from './scopeBarrier';

export interface ProfileOperation {
  readonly scope: string;
  readonly signal: AbortSignal;
  assertCurrent(): void;
}

const operations = new AsyncLocalStorage<ProfileOperation>();

/** Check immediately before committing an operation's result. */
export function assertProfileOperationCurrent(): void {
  operations.getStore()?.assertCurrent();
}

/**
 * Detached downloads/generation own an immutable profile and cancellation
 * signal. Switching accounts aborts them without waiting for their network
 * calls. Nested store calls inherit the same owner and destination paths.
 */
export async function withProfileOperation<T>(fn: (operation: ProfileOperation) => Promise<T>): Promise<T> {
  const inherited = operations.getStore();
  if (inherited) {
    inherited.assertCurrent();
    return fn(inherited);
  }
  const start = beginSessionStart();
  const scope = getActiveScope();
  const controller = new AbortController();
  const operation: ProfileOperation = {
    scope,
    signal: controller.signal,
    assertCurrent() {
      if (!start.stillValid() || getActiveScope() !== scope) controller.abort(accountSwitchingError());
      controller.signal.throwIfAborted();
    },
  };
  const unsubscribe = onScopeSwitchStarted(() => controller.abort(accountSwitchingError()));
  let rejectAborted!: () => void;
  try {
    const aborted = new Promise<never>((_resolve, reject) => {
      rejectAborted = () => reject(controller.signal.reason);
      controller.signal.addEventListener('abort', rejectAborted, { once: true });
    });
    return await Promise.race([
      operations.run(operation, () => withProfileScope(scope, () => fn(operation))),
      aborted,
    ]);
  } finally {
    controller.signal.removeEventListener('abort', rejectAborted);
    unsubscribe();
  }
}
