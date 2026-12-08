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
      { input: { id: '42', op: [[{ url: 'http://example.com' }], 'call_remote_fire.'], from: 'caller', 'ty': [[{ url: 'Text' }]] } },
      { output: { id: '1', op: [[{ url: 'http://example.com' }], 'get.'], to: 'Remote', 'ty': [[{ url: 'Text' }]], from: ':call_remote_fire.' } },
    );
  });

  it('receives response message for DotCallExpr', async () => {
    await expectBehavior(script,
      { input: { id: '42', op: [[{ url: 'http://example.com' }], 'call_remote_receive'], from: 'caller', 'ty': [[{ url: 'Text' }]] } },
      { output: expect.objectContaining({ op: [[{ url: 'http://example.com' }], 'get'], to: 'Remote' }) },
      { input: { id: '1', re: [{ response: 'hello' }], ty: [{ response: 'Text' }] } },
      { output: { id: '42', re: [{ response: 'hello' }], to: 'caller', 'ty': [{ response: 'Text' }] } },
    );
  });
});
