import { extract, compile } from '../../index.js';
import { createActor, expectBehavior } from '../helpers.js';

// ── Interface extraction ──────────────────────────────────────────────────────

describe('type dependency — interface extraction', () => {
  it('interface is extractable from parse alone, independent of caller', () => {
    const { interface: iface } = extract(`
      @get = (
        url: Text
      ) -->
        return response: "hello" as Text
      end@get
    `);
    expect(iface.service).toEqual({ public: { get: [{ args: [{ url: 'Text' }], re: [{ response: 'Text' }], writes: false }] } });
  });

  it('interface captures multiple ops with full signatures', () => {
    const { interface: iface } = extract(`
      @read = (
        key: Text
      ) -->
        return value: "v" as Text
      end@read

      @write. = (key: Text, value: Text) -> {}
    `);
    expect(iface.service).toEqual(
      {
        public: {
          read: [{ args: [{ key: 'Text' }], re: [{ value: 'Text' }], writes: false }],
          'write.': [{ args: [{ key: 'Text', value: 'Text' }], writes: true }],
        },
      },
    );
  });

  it('interface for silent public function shows -> .', () => {
    const { interface: iface } = extract('@notify. = (msg: Text) -> {}\n');
    expect(iface.service).toEqual({ public: { 'notify.': [{ args: [{ msg: 'Text' }], writes: true }] } });
  });
});

// ── Grounded -> types (valid) ─────────────────────────────────────────────

describe('type dependency — grounded -> types', () => {
  // The two remotes, as one actor.
  const remotes = `
    @get = (
      url: Text
    ) -->
      return response: "hello" as Text
    end@get

    @double = (
      n: Integer
    ) -->
      return result: n * 2
    end@double
  `;

  // Their caller, with explicit types for each.
  const caller = `
    use Remote = "Remote" as {
      get (url: Text) -> (response: Text)
    }
    use Math = "Math" as {
      double (n: Integer) -> (result: Integer)
    }

    @fetch = (
      url: Text
    ) -->
      :response Text = Remote.get(:url)
      return :response
    end@fetch

    @compute = (
      n: Integer
    ) -->
      :result Integer = Math.double(:n)
      return answer: result + 1
    end@compute
  `;

  it('remote replies to get', async () => {
    await expectBehavior(remotes,
      { input: { id: 'R1', op: [[{ url: 'http://example.com' }], 'get'], from: 'Caller', 'ty': [[{ url: 'Text' }]] } },
      { output: expect.objectContaining({ id: 'R1', re: [{ response: 'hello' }], to: 'Caller' }) },
    );
  });

  it('caller fetches from Remote with explicit types', async () => {
    const actor = await createActor(caller);
    // Send the request — it will produce an outbound message to Remote
    await actor.sendAsync({ id: '1', op: [[{ url: 'http://example.com' }], 'fetch'], from: 'Tester', 'ty': [[{ url: 'Text' }]] });
    // Simulate Remote's reply
    await actor.sendAsync({ id: '1', re: [{ response: 'hello' }], ty: [{ response: 'Text' }] });
    expect(actor.posts[0]).toEqual(expect.objectContaining({ op: [[{ url: 'http://example.com' }], 'get'], to: 'Remote' }));
    expect(actor.posts[1]).toEqual(expect.objectContaining({ id: '1', re: [{ response: 'hello' }], to: 'Tester' }));
  });

  it('math actor doubles a number', async () => {
    await expectBehavior(remotes,
      { input: { id: 'M1', op: [[{ n: 5 }], 'double'], from: 'Caller', 'ty': [[{ n: 'Integer' }]] } },
      { output: expect.objectContaining({ id: 'M1', re: [{ result: 10 }], to: 'Caller' }) },
    );
  });

  it('caller computes with explicit -> type, intermediate from remote', async () => {
    const actor = await createActor(caller);
    await actor.sendAsync({ id: '1', op: [[{ n: 5 }], 'compute'], from: 'Tester', 'ty': [[{ n: 'Integer' }]] });
    await actor.sendAsync({ id: '1', re: [{ result: 10 }], ty: [{ result: 'Integer' }] });
    expect(actor.posts[0]).toEqual(expect.objectContaining({ op: [[{ n: 5 }], 'double'], to: 'Math' }));
    expect(actor.posts[1]).toEqual(expect.objectContaining({ id: '1', re: [{ answer: 11 }], to: 'Tester' }));
  });
});

// ── Ungrounded -> types (invalid) ─────────────────────────────────────────

// A name a remote's reply gives, bound untyped, takes the type the remote's document gives it,
// and a reply of it carries that type.
describe('type dependency — a remote\'s reply typed by its document', () => {
  const remoteIface = extract(`
    @get = (
      url: Text
    ) -->
      return response: "hello" as Text
    end@get
  `).interface.service;

  it('the reply of a name a remote gave carries its documented type', async () => {
    await createActor(`
      use Remote

      @fetch = (
        url: Text
      ) -->
        :response = Remote.get(:url)
        return :response
      end@fetch
    `, {
      compileOptions: { remotes: [{ path: 'Remote', service: remoteIface }] },
      expects: [
        { input: { id: '1', op: [[{ url: 'x' }], 'fetch'], ty: [[{ url: 'Text' }]], from: 'Tester' } },
        { output: expect.objectContaining({ op: [[{ url: 'x' }], 'get'], ty: [[{ url: 'Text' }]], to: 'Remote' }) },
        { input: { id: '1', re: [{ response: 'hello' }], ty: [{ response: 'Text' }] } },
        { output: { id: '1', re: [{ response: 'hello' }], ty: [{ response: 'Text' }], to: 'Tester' } },
      ],
    });
  });
});

// ── Remote interface inference ────────────────────────────────────────────────

describe('type dependency — remote interface inference', () => {
  const remoteIface = extract(`
    @get = (
      url: Text
    ) -->
      return response: "hello" as Text
    end@get
  `).interface.service;

  it('caller compiles and runs with remote interface inference', async () => {
    const actor = await createActor(`
      use Remote

      @fetch = (
        url: Text
      ) -->
        :response = Remote.get(:url)
        return :response as Text
      end@fetch
    `, { compileOptions: { remotes: [{ path: 'Remote', service: remoteIface }] } });
    await actor.sendAsync({ id: '1', op: [[{ url: 'http://example.com' }], 'fetch'], from: 'Tester', 'ty': [[{ url: 'Text' }]] });
    await actor.sendAsync({ id: '1', re: [{ response: 'hello' }], ty: [{ response: 'Text' }] });
    expect(actor.posts[0]).toEqual(expect.objectContaining({ op: [[{ url: 'http://example.com' }], 'get'], to: 'Remote' }));
    expect(actor.posts[1]).toEqual(expect.objectContaining({ id: '1', re: [{ response: 'hello' }], to: 'Tester' }));
  });

  it('circular use statements both compile when -> types are grounded', () => {
    const sourceA = `
      use B = "B" as {
        compute (n: Integer) -> (result: Integer)
      }

      @ask = (
        n: Integer
      ) -->
        :result Integer = B.compute(:n)
        return answer: result
      end@ask

      @get_start = () -->
        return start: 10 as Integer
      end@get_start
    `;
    const sourceB = `
      use A = "A" as {
        get_start () -> (start: Integer)
      }

      @compute = (
        n: Integer
      ) -->
        :start Integer = A.get_start()
        return result: n + start
      end@compute
    `;

    const ifaceA = extract(sourceA).interface.service;
    const ifaceB = extract(sourceB).interface.service;

    const { ast: astA } = extract(sourceA);
    const { ast: astB } = extract(sourceB);
    expect(() => compile(astA, { remotes: [{ path: 'B', service: ifaceB }] })).not.toThrow();
    expect(() => compile(astB, { remotes: [{ path: 'A', service: ifaceA }] })).not.toThrow();
  });
});
