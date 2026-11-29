import { jest } from '@jest/globals';

// The router waits up to a minute for one event (src/codegen/erlang/index.js): a test gets
// room for a slow compile and its replies on a loaded machine.
jest.setTimeout(120000);
