import { acquire, release } from './__tests__/test_lock.js';

// One test run per machine (__tests__/test_lock.js). An interrupted run gives the lock back
// as its process exits.
export default async function globalSetup() {
  await acquire();
  process.once('exit', () => release());
}
