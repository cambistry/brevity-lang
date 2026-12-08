import { expectBehavior } from '../helpers.js';

describe('actors', () => {
  const script = `
    @refActor = () -->
      user = User()
      :answer = user.hello()
      return :answer as Text
    end @refActor

    @inlineActor = () -->
      :answer = User().hello()
      return :answer as Text
    end @inlineActor

    @multiActor = () -->
      greeter = Greeter()
      echo = Echo()
      :answer = greeter.hello()
      text = echo.echo(answer)
      return text as Text
    end @multiActor

    User = *() -->
      @hello = () -> answer: "world" as Text
    end User

    Greeter = *() -->
      @hello = () -> answer: "world" as Text
    end Greeter

    Echo = *() -->
      @echo = (text Text) ->(text as Text)
    end Echo
  `;

  it('actor declaration — constructed with ref', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'refActor', from: 'c' } },
      { output: { id: '1', 'ty': [{ answer: 'Text' }], re: [{ answer: 'world' }], to: 'c' } },
    );
  });

  it('actor declaration — constructed inline', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'inlineActor', from: 'c' } },
      { output: { id: '2', 'ty': [{ answer: 'Text' }], re: [{ answer: 'world' }], to: 'c' } },
    );
  });

  it('multiple actor definitions', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'multiActor', from: 'c' } },
      { output: { id: '3', 'ty': ['Text'], re: ['world'], to: 'c' } },
    );
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Actor with optional constructor params
// ═══════════════════════════════════════════════════════════════════════════════

describe('actors — optional constructor args', () => {
  const script = `
    @testWithArg = () -->
      g = Greeter("hey")
      :answer = g.hello()
      return :answer as Text
    end @testWithArg

    @testDefault = () -->
      g = Greeter()
      :answer = g.hello()
      return :answer as Text
    end @testDefault

    Greeter = *(
        greeting Text = "world"
    ) -->
      @hello = () -> answer: greeting as Text
    end Greeter
  `;

  it('actor with provided constructor arg', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testWithArg', from: 'c' } },
      { output: { id: '1', 'ty': [{ answer: 'Text' }], re: [{ answer: 'hey' }], to: 'c' } },
    );
  });

  it('actor with default constructor arg', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'testDefault', from: 'c' } },
      { output: { id: '2', 'ty': [{ answer: 'Text' }], re: [{ answer: 'world' }], to: 'c' } },
    );
  });
});
