import { expectBehavior } from '../helpers.js';

// Each actor of each exchange is a handler of one script; the other side is the test.
const script = String.raw`
  use Remote = "Remote" as {
    get (url: Text) -> (response: Text)
  }
  use Store = "Store" as {
    notify. (msg: Text) => .
  }
  use Backend = "Backend" as {
    compute (n: Integer) -> (result: Integer)
  }
  use Middle = "Middle" as {
    process (n: Integer) -> (result: Integer)
  }
  use Boss = "Boss" as {
    get_secret () -> (secret: Text)
  }
  use Worker = "Worker" as {
    process () -> (result: Text)
  }

  last *Text = ""

  \ ── 1. Two-actor request-reply ──
  @get = (
    url: Text
  ) -->
    return response: "hello from remote"
  end @get

  @call_remote = (
    url: Text
  ) -->
    :response Text = Remote.get(:url)
    return :response
  end @call_remote

  \ ── 2. Cross-call to silent public function ──
  @send_notify! = (
    msg: Text
  ) -->
    Store.notify(:msg)...
    return ack: "ok"
  end @send_notify!

  @notify. = (
    msg: Text
  ) -->
    last <- msg
  end @notify

  @check = () -->
    return last: last
  end @check

  \ ── 3. Three-actor chain ──
  @compute = (
    n: Integer
  ) -->
    return result: (n * 2)
  end @compute

  @process = (
    n: Integer
  ) -->
    :result Integer = Backend.compute(:n)
    return result: (result + 1)
  end @process

  @start = (
    n: Integer
  ) -->
    :result Integer = Middle.process(:n)
    return answer: result
  end @start

  \ ── 4. Callback ──
  @work = () -->
    :secret Text = Boss.get_secret()
    return result: secret
  end @work

  @boss_start = () -->
    :result Text = Worker.process()
    return :result
  end @boss_start

  @get_secret = () -->
    return secret: "s3cret"
  end @get_secret
`;

// ── 1. Two-actor request-reply ───────────────────────────────────────────────

describe('interop — two-actor request-reply', () => {
  it('remote replies to get request', async () => {
    await expectBehavior(script,
      { input: { id: 'R1', op: [[{ url: 'http://example.com' }], 'get'], from: 'Primary', 'ty': [[{ url: 'Text' }]] } },
      { output: expect.objectContaining({ id: 'R1', re: [{ response: 'hello from remote' }], to: 'Primary' }) },
    );
  });

  it('primary sends get to Remote and forwards response', async () => {
    await expectBehavior(script,
      { input: { id: '100', op: [[{ url: 'http://example.com' }], 'call_remote'], from: 'Tester', 'ty': [[{ url: 'Text' }]] } },
      { output: expect.objectContaining({ op: [[{ url: 'http://example.com' }], 'get'], to: 'Remote' }) },
      { input: { id: '1', re: [{ response: 'hello from remote' }], ty: [{ response: 'Text' }] } },
      { output: expect.objectContaining({ id: '100', re: [{ response: 'hello from remote' }], to: 'Tester' }) },
    );
  });
});

// ── 2. Cross-call to silent public function ──────────────────────────────────

describe('interop — cross-call to silent public function', () => {
  it('caller launches notify and replies ack', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[{ msg: 'hello' }], 'send_notify!'], from: 'Tester', 'ty': [[{ msg: 'Text' }]] } },
      { output: expect.objectContaining({ op: [[{ msg: 'hello' }], 'notify.'], to: 'Store' }) },
      { output: expect.objectContaining({ id: '1', re: [{ ack: 'ok' }], to: 'Tester' }) },
    );
  });

  it('store handles silent notify and check', async () => {
    await expectBehavior(script,
      { input: { id: 'N1', op: [[{ msg: 'hello' }], 'notify.'], from: 'Caller', 'ty': [[{ msg: 'Text' }]] } },
      { input: { id: '2', op: 'check', from: 'Tester' } },
      { output: expect.objectContaining({ id: '2', re: [{ last: 'hello' }], to: 'Tester' }) },
    );
  });
});

// ── 3. Three-actor chain ─────────────────────────────────────────────────────

describe('interop — three-actor chain', () => {
  it('backend computes n * 2', async () => {
    await expectBehavior(script,
      { input: { id: 'B1', op: [[{ n: 5 }], 'compute'], from: 'Middle', 'ty': [[{ n: 'Integer' }]] } },
      { output: expect.objectContaining({ id: 'B1', re: [{ result: 10 }], to: 'Middle' }) },
    );
  });

  it('middle sends compute to Backend and adds one', async () => {
    await expectBehavior(script,
      { input: { id: 'M1', op: [[{ n: 5 }], 'process'], from: 'Front', 'ty': [[{ n: 'Integer' }]] } },
      { output: expect.objectContaining({ op: [[{ n: 5 }], 'compute'], to: 'Backend' }) },
      { input: { id: '1', re: [{ result: 10 }], ty: [{ result: 'Integer' }] } },
      { output: expect.objectContaining({ id: 'M1', re: [{ result: 11 }], to: 'Front' }) },
    );
  });

  it('front sends process to Middle and replies answer', async () => {
    await expectBehavior(script,
      { input: { id: 'F1', op: [[{ n: 5 }], 'start'], from: 'Tester', 'ty': [[{ n: 'Integer' }]] } },
      { output: expect.objectContaining({ op: [[{ n: 5 }], 'process'], to: 'Middle' }) },
      { input: { id: '1', re: [{ result: 11 }], ty: [{ result: 'Integer' }] } },
      { output: expect.objectContaining({ id: 'F1', re: [{ answer: 11 }], to: 'Tester' }) },
    );
  });
});

// ── 4. Callback ──────────────────────────────────────────────────────────────

describe('interop — callback', () => {
  it('worker calls back Boss for secret and replies', async () => {
    await expectBehavior(script,
      { input: { id: 'W1', op: 'work', from: 'Boss' } },
      { output: expect.objectContaining({ op: 'get_secret', to: 'Boss' }) },
      { input: { id: '1', re: [{ secret: 's3cret' }], ty: [{ secret: 'Text' }] } },
      { output: expect.objectContaining({ id: 'W1', re: [{ result: 's3cret' }], to: 'Boss' }) },
    );
  });

  it('boss sends process to Worker, handles callback, replies', async () => {
    await expectBehavior(script,
      { input: { id: 'B1', op: 'boss_start', from: 'Tester' } },
      { output: expect.objectContaining({ op: 'process', to: 'Worker' }) },
      { input: { id: 'W1', op: 'get_secret', from: 'Worker' } },
      { output: expect.objectContaining({ id: 'W1', re: [{ secret: 's3cret' }], to: 'Worker' }) },
      { input: { id: '1', re: [{ result: 's3cret' }], ty: [{ result: 'Text' }] } },
      { output: expect.objectContaining({ id: 'B1', re: [{ result: 's3cret' }], to: 'Tester' }) },
    );
  });
});
