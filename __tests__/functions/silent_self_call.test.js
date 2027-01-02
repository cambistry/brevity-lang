import { expectBehavior } from '../helpers.js';

// A silent call of the actor's own function (`f(x)...`) runs, and its caller goes on: its fault
// ends it and doesn't reach the caller, what it did before the fault kept
// (notes/local-calls-go-direct-2026-12-31.md decision 3), whether the call goes direct or as a
// message.
describe('a silent call of an own function', () => {
  const script = `
    log *Text = ""
    note. = (t Text) -> { log <- log + t }
    bad. = (t Anything) -> {
      log <- log + "x"
      y Integer = t as Integer
      log <- log + "never"
    }
    @quiet! = {
      log <- ""
      note("a")...
      log <- log + "c"
      return log
    }
    @faulty! = {
      log <- ""
      bad("x")...
      log <- log + "d"
      return log
    }
  `;

  it('runs before its caller goes on', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'quiet!', fr: 'c' } },
      { output: { id: '1', re: 'ac', ty: 'Text', to: 'c' } });
  });

  it('ends at its fault, and its caller goes on', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'faulty!', fr: 'c' } },
      { output: { id: '1', re: 'xd', ty: 'Text', to: 'c' } });
  });
});
