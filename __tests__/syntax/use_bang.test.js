import { compileSource, createActor, expectBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// `use!` — `use` that also brings the actor into existence
//
//   use! Audit = "./audit"                 a statement: where the actor holding it reaches it
//   Registry.add(use!("./plugin"))         an expression: where it's evaluated, and its value
//
// Otherwise it is `use`. It runs where it is evaluated, as a one-way `$use` to the actor's
// address, and doesn't wait for the actor's body. The host makes the actor if it doesn't
// exist, and delivers the message to no one (opre: __tests__/opre/use_bang). Bringing an actor
// into existence is an effect, so a function holding one writes.
// See notes/a-file-actor-exists-from-its-first-message-2026-12-02.md.
// ═══════════════════════════════════════════════════════════════════════════════

const script = `
  use! Audit = "./audit" as { }
  use Reg = "./reg" as { add. (Anything) => . }

  @wake! = {
    use! Plugin = "./plugin" as { ping () -> (Text) }
    t Text = Plugin.ping()
    return t
  }

  @register. = { Reg.add(use!("./extra") as { })... }
`;

describe('use! — runtime', () => {
  it('in the body, it brings its actor into existence as the body runs', async () => {
    await createActor(script, { expects: [
      { output: { op: '$use', to: './audit' } },
    ] });
  });

  it('in a function, where it runs; the actor answers as any does', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'wake!', from: 'c' } },
      { output: { op: '$use', to: './plugin' } },
      { output: { id: '1', op: 'ping', to: './plugin', from: ':wake!' } },
      { input: { id: '1', re: ['pong'], ty: ['Text'], from: './plugin' } },
      { output: { id: '1', re: ['pong'], ty: ['Text'], to: 'c' } },
    );
  });

  it('as an expression, its value is the dependency', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'register.', from: 'c' } },
      { output: { op: '$use', to: './extra' } },
      { output: { id: '1', op: [['#<./extra>'], 'add.'], to: './reg', ty: [[null]], from: ':register.' } },
    );
  });
});

describe('use! — writes', () => {
  it('a function holding one writes, so it is named for it', () => {
    expect(() => compileSource(`
      @wake = {
        use! Plugin = "./plugin" as { }
        return 1
      }
    `)).toThrow("'@wake' writes (use!), so it must be named '@wake!' or '@wake.'");
  });
});
