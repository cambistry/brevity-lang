import { release } from './__tests__/test_lock.js';

export default async function globalTeardown() {
  release();
}
