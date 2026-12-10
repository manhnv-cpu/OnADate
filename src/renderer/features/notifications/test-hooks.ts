// e2e hook of this feature (compiled out unless BETO_TEST_HOOKS=1): lets a spec raise a toast without a failing flow behind it.
import { registerTestHook } from '../../test-hooks/register-test-hooks';
import { ERROR_CODES } from '@shared/ipc-error-codes';
import { pushError } from './notify-store';

registerTestHook('notifyError', (code) => {
  const known = ERROR_CODES.find((c) => c === code);
  if (known) pushError(known);
});
