import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../opre/host.mjs';

// An actor of one host passes a List to another as it holds it, its cells (`{ head, tail }`), not
// an array: its Text escaped going out, as a message's always is, so one that reads what it's sent
// plain (an opre actor, sizer.mjs) reads it as it was.
const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const host = await start([appOf('app', { root })]);
const [app] = host.roots;

afterAll(() => host.close());

describe('a List of Text sent to another actor of the host', () => {
  // \`a\\\\b\` (two backslashes) and \`\\#<\` (a backslash and #<), on the wire \`a\\\\\\\\b\` and \`\\\\\\#<\`.
  it('keeps each \\ and #< as it was', async () => {
    expect(await host.send(app, { id: '1', op: [['a\\\\\\\\b', '\\\\\\#<'], 'pass!'], ty: [['Text', 'Text']], from: 'c' }))
      .toEqual({ id: '1', re: [[4n, 3n]], ty: [['%t', 'List', ['Integer']]], to: 'c' });
  });
});
