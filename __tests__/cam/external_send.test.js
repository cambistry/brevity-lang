import { expectBehavior } from '../helpers.js';

describe('external send', () => {
  const script = `
    use Remote = "Remote" as {
      get (url: Text) -> (response: Text)
      get. (url: Text) => .
    }

    @call_remote_fire. = (
      url: Text
    ) -->
      Remote.get(:url)...
    end @call_remote_fire

    @call_remote_receive = (
      url: Text
    ) -->
      :response Text = Remote.get(:url)
      return :response
    end @call_remote_receive
  `;

  it('fires outgoing message for DotCallExpr', async () => {
    await expectBehavior(script,
      { input: { id: '42', op: { 'call_remote_fire.': { url: 'http://example.com' } }, fr: 'caller', 'ty': { url: 'Text' } } },
      { output: { id: '1', op: { 'get.': { url: 'http://example.com' } }, to: 'Remote', 'ty': { url: 'Text' }, fr: ':call_remote_fire.' } },
    );
  });

  it('receives response message for DotCallExpr', async () => {
    await expectBehavior(script,
      { input: { id: '42', op: { call_remote_receive: { url: 'http://example.com' } }, fr: 'caller', 'ty': { url: 'Text' } } },
      { output: expect.objectContaining({ op: { get: { url: 'http://example.com' } }, to: 'Remote' }) },
      { input: { id: '1', re: { response: 'hello' }, ty: { response: 'Text' } } },
      { output: { id: '42', re: { response: 'hello' }, to: 'caller', 'ty': { response: 'Text' } } },
    );
  });
});
